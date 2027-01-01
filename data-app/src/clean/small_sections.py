"""Cleans the registrar's list of sections with fewer than ten students, which it sends without grades."""
import sys

import pandas as pd

from scheduleBuilder import ScheduleBuilderCleaner

# One row per section, with what the load step reads; the raw file keeps the rest.
KEPT_COLUMNS = ["TERM", "CAMPUS", "SUBJECT", "CATALOG_NBR", "DESCR", "CLASS_HDCNT", "NAME", "INTERNET_ID"]


def clean(raw: pd.DataFrame, term: int) -> pd.DataFrame:
    # The registrar pads a few three-digit numbers, which would make a second class of the same code.
    cleaned = raw.assign(TERM=term, CATALOG_NBR=raw["CATALOG_NBR"].str.strip())
    # Schedule Builder no longer serves these terms, so a section listed without an instructor stays without one.
    cleaned["NAME"] = cleaned["NAME"].fillna("Unknown Instructor").apply(ScheduleBuilderCleaner().format_name)
    return cleaned[KEPT_COLUMNS]


def main():
    if len(sys.argv) != 4:
        print("Usage (from data-app): python src/clean/small_sections.py <file_name> <output_file> <term>")
        return 1
    file_name, output_file, term = sys.argv[1], sys.argv[2], int(sys.argv[3])
    raw = pd.read_csv(file_name, dtype={"CATALOG_NBR": str})
    clean(raw, term).to_csv(output_file, index=False)
    print(f"Output written to: {output_file}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
