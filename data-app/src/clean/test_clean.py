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


if __name__ == "__main__":
    unittest.main()
