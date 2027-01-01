import argparse

import pandas as pd

from db.Models import Base, DepartmentDistribution, Session, compact, engine
from main import load_grades
from src.enhance.courseInfo import CourseInfoEnhance
from src.generation.process import Process

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Loads the sections with fewer than ten students, which have no grades.")
    parser.add_argument("clean_filenames", nargs="+", help="The CSV files written by src/clean/small_sections.py.")
    parser.add_argument(
        "--grades",
        nargs="+",
        required=True,
        help="Every cleaned grade file with an INTERNET_ID column, not only the term being loaded. An instructor is linked to a professor only when they list that professor under the same x500 and no other, and every stored row is linked again from them.",
    )
    parser.add_argument('-dc', '--disableCI', dest='DisableCI', action='store_true', help='Disables CourseInfo Updating for the classes without grades.')
    args = parser.parse_args()

    Base.metadata.create_all(engine)
    grades = pd.concat([load_grades(grades_filename)[["NAME", "INTERNET_ID"]] for grades_filename in args.grades])
    # Every file is stored as one, so that a class without grades takes its title from its latest term in them, and
    # the rows a stopped run did store are still linked.
    sections = pd.concat([pd.read_csv(clean_filename, dtype={"CATALOG_NBR": str}) for clean_filename in args.clean_filenames])
    try:
        Process.process_small_sections(sections)
        print(f"[MAIN] Loaded the small sections in {', '.join(args.clean_filenames)}")
    finally:
        Process.link_small_sections(grades)

    if not args.DisableCI:
        print("[MAIN] Beginning CourseInfo Updating")
        # The update tags classes with libeds, which only `main.py` has stored until now.
        Process.process_libeds()
        with Session() as session:
            dept_dists = session.query(DepartmentDistribution).all()
        # Only the classes without grades, which no run of `main.py` is sure to follow; it updates the others.
        CourseInfoEnhance(without_grades_only=True).enhance(dept_dists)
        print("[MAIN] Finished CourseInfo Updating")

        # The rewritten rows leave empty pages in the file.
        compact(engine)
