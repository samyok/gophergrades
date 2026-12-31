import argparse

import pandas as pd

from db.Models import Base, engine
from main import load_grades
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
