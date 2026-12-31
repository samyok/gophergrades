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
        default=[],
        help="Cleaned grade files with an INTERNET_ID column. An instructor is linked to a professor only when they list that professor under the same x500 and no other.",
    )
    args = parser.parse_args()

    Base.metadata.create_all(engine)
    grades = pd.concat(
        [load_grades(grades_filename)[["NAME", "INTERNET_ID"]] for grades_filename in args.grades]
        or [pd.DataFrame(columns=["NAME", "INTERNET_ID"])]
    )
    for clean_filename in args.clean_filenames:
        df = pd.read_csv(clean_filename, dtype={"CATALOG_NBR": str})
        Process.process_small_sections(df, grades)
        print(f"[MAIN] Loaded the small sections in {clean_filename}")
