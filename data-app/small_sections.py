import argparse

import pandas as pd

from db.Models import Base, engine
from src.generation.process import Process

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Loads the sections with fewer than ten students, which have no grades.")
    parser.add_argument("clean_filenames", nargs="+", help="The CSV files written by src/clean/small_sections.py.")
    args = parser.parse_args()

    Base.metadata.create_all(engine)
    for clean_filename in args.clean_filenames:
        df = pd.read_csv(clean_filename, dtype={"CLASS_SECTION": str, "CATALOG_NBR": str})
        Process.process_small_sections(df)
        print(f"[MAIN] Loaded the small sections in {clean_filename}")
