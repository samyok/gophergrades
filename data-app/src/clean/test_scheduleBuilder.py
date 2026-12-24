import unittest
from unittest.mock import Mock, patch

import pandas as pd
import requests

from scheduleBuilder import API_URL, ScheduleBuilderCleaner


def response(status_code, payload=None):
    resp = requests.Response()
    resp.status_code = status_code
    resp.json = Mock(return_value=payload)
    return resp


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
    def fetch_unknown_prof(self, responses):
        cleaner = ScheduleBuilderCleaner()
        with patch.object(cleaner.session, "get", side_effect=responses):
            return cleaner.fetch_unknown_prof(missing_instructor_rows())

    def assert_unknown_instructor(self, responses):
        result = self.fetch_unknown_prof(responses)

        self.assertEqual(result["NAME"].tolist(), ["Unknown Instructor"] * 2)
        self.assertEqual(result["GRADE_HDCNT"].sum(), 30)

    def test_rejected_course_request_keeps_rows_as_unknown_instructor(self):
        self.assert_unknown_instructor([response(400)])

    def test_rejected_sections_request_keeps_rows_as_unknown_instructor(self):
        self.assert_unknown_instructor([response(200, {"sections": [12345]}), response(400)])

    def test_course_without_sections_keeps_rows_as_unknown_instructor(self):
        self.assert_unknown_instructor([response(200, {"sections": []})])

    def test_course_request_outage_stops_the_import(self):
        with self.assertRaises(requests.HTTPError):
            self.fetch_unknown_prof([response(503)])

    def test_sections_request_outage_stops_the_import(self):
        with self.assertRaises(requests.HTTPError):
            self.fetch_unknown_prof([response(200, {"sections": [12345]}), response(500)])

    def test_not_found_stops_the_import(self):
        with self.assertRaises(requests.HTTPError):
            self.fetch_unknown_prof([response(404)])

    def test_network_error_stops_the_import(self):
        with self.assertRaises(requests.ConnectionError):
            self.fetch_unknown_prof([requests.ConnectionError("unreachable")])

    def test_outages_are_retried(self):
        retries = ScheduleBuilderCleaner().session.get_adapter(API_URL).max_retries

        self.assertEqual(retries.total, 3)
        self.assertTrue({500, 502, 503, 504} <= set(retries.status_forcelist))


class FormatNameTest(unittest.TestCase):
    def test_names_in_one_letter_case_get_name_case(self):
        format_name = ScheduleBuilderCleaner().format_name

        self.assertEqual(
            [format_name(name) for name in ["PATRICIA LORCIN", "liz thomson", "NEIL MCKAY", "MARÍA MUÑIZ PhD"]],
            ["Patricia Lorcin", "Liz Thomson", "Neil McKay", "María Muñiz"],
        )

    def test_mixed_case_names_keep_their_capitals(self):
        format_name = ScheduleBuilderCleaner().format_name

        self.assertEqual(
            [format_name(name) for name in ["David LaPorte", "Linda de Jong", "Unknown Instructor"]],
            ["David LaPorte", "Linda de Jong", "Unknown Instructor"],
        )


if __name__ == "__main__":
    unittest.main()
