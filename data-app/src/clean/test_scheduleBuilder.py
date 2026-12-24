import unittest
from unittest.mock import Mock, patch

import pandas as pd

from scheduleBuilder import ScheduleBuilderCleaner


def response(status_code, payload=None):
    return Mock(status_code=status_code, json=Mock(return_value=payload))


def missing_instructor_rows():
    return pd.DataFrame(
        {
            "TERM": [1175, 1175],
            "INSTITUTION": ["UMNTC", "UMNTC"],
            "CAMPUS": ["UMNTC", "UMNTC"],
            "SUBJECT": ["CSCI", "CSCI"],
            "CATALOG_NBR": ["1133", "1133"],
            "CLASS_SECTION": ["001", "001"],
            "GRADE_HDCNT": [20, 10],
            "NAME": [None, None],
        }
    )


class FetchUnknownProfTest(unittest.TestCase):
    def assert_unknown_instructor(self, responses):
        with patch("scheduleBuilder.requests.get", side_effect=responses):
            result = ScheduleBuilderCleaner().fetch_unknown_prof(missing_instructor_rows())

        self.assertEqual(result["NAME"].tolist(), ["Unknown Instructor"] * 2)
        self.assertEqual(result["GRADE_HDCNT"].sum(), 30)

    def test_rejected_course_request_keeps_rows_as_unknown_instructor(self):
        self.assert_unknown_instructor([response(400)])

    def test_rejected_sections_request_keeps_rows_as_unknown_instructor(self):
        self.assert_unknown_instructor([response(200, {"sections": [12345]}), response(500)])

    def test_course_without_sections_keeps_rows_as_unknown_instructor(self):
        self.assert_unknown_instructor([response(200, {"sections": []})])


if __name__ == "__main__":
    unittest.main()
