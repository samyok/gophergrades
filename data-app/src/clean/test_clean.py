import runpy
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import pandas as pd

CLEAN = str(Path(__file__).parent)

RAW = """TERM,INSTITUTION,CAMPUS,SUBJECT,CATALOG_NBR,CLASS_SECTION,DESCR,CRSE_GRADE_OFF,GRADE_HDCNT,NAME
1259,UMNTC,UMNTC,CSCI,1133,001,Intro to Programming,A,7,"Doe,Jane"
1259,UMNTC,UMNTC,MATH,1271,001,Calculus I,B,3,"Roe,Sam"
"""


class AllDigitCourseNumbersTest(unittest.TestCase):
    def test_file_with_only_digit_course_numbers_is_cleaned(self):
        with TemporaryDirectory() as folder:
            raw, cleaned = Path(folder, "raw.csv"), Path(folder, "cleaned.csv")
            raw.write_text(RAW)
            with patch.object(sys, "argv", ["clean", str(raw), str(cleaned), "1259"]):
                with self.assertRaises(SystemExit) as exit:
                    runpy.run_path(CLEAN, run_name="__main__")
            self.assertEqual(exit.exception.code, 0)
            self.assertEqual(
                pd.read_csv(cleaned, dtype=str)["FULL_NAME"].tolist(),
                ["CSCI 1133", "MATH 1271"],
            )


EXCLUDED = """TERM_DESCR,INSTITUTION,CAMPUS,SUBJECT,CATALOG_NBR,CLASS_SECTION,COMPONENT_MAIN,DESCR,CLASS_HDCNT,INSTR_ROLE,NAME,JOBCODE_DESCR,INTERNET_ID
Fall 2025,UMNTC,UMNTC,CSCI, 4041,2,LEC,Algorithms,8,PI,"Doe,Jane Q",Professor,jdoe
Fall 2025,UMNTC,UMNTC,MATH,4997W,001,IND,Senior project,1,,,,
"""


class SmallSectionsTest(unittest.TestCase):
    def test_sections_keep_their_title_and_head_count_without_padding_and_a_missing_instructor_is_unknown(self):
        with TemporaryDirectory() as folder:
            raw, cleaned = Path(folder, "raw.csv"), Path(folder, "cleaned.csv")
            raw.write_text(EXCLUDED)
            with patch.object(sys, "argv", ["small_sections.py", str(raw), str(cleaned), "1259"]):
                with self.assertRaises(SystemExit) as exit:
                    runpy.run_path(str(Path(CLEAN, "small_sections.py")), run_name="__main__")
            self.assertEqual(exit.exception.code, 0)
            self.assertEqual(
                pd.read_csv(cleaned, dtype=str, keep_default_na=False).values.tolist(),
                [
                    ["1259", "UMNTC", "CSCI", "4041", "Algorithms", "8", "Jane Doe", "jdoe"],
                    ["1259", "UMNTC", "MATH", "4997W", "Senior project", "1", "Unknown Instructor", ""],
                ],
            )


if __name__ == "__main__":
    unittest.main()
