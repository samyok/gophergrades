import io
import json
import socket
import time
import unittest
from unittest.mock import patch

import pandas as pd
import requests
import urllib3

from scheduleBuilder import API_URL, ScheduleBuilderCleaner


def response(status_code, payload=None):
    resp = requests.Response()
    resp.status_code = status_code
    resp.raw = urllib3.HTTPResponse(body=io.BytesIO(json.dumps(payload).encode()), preload_content=False)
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


def section(section_id, section_number, instructor, lecture_id=None):
    name, internet_id = instructor
    return {
        "id": section_id,
        "section_number": section_number,
        "auto_enroll_sections?": lecture_id is not None,
        "auto_enroll_sections": [] if lecture_id is None else [lecture_id],
        "meetings": [{"instructors": [{"label_name": name, "internet_id": internet_id}]}],
    }


TAYLOR = ("Nathan Taylor", "taylo740")
FOUNTAIN = ("Samuel Fountain", "fount032")
# CSCI 1133 as Schedule Builder serves it: each lecture has labs that enroll with it.
LECTURES_WITH_LABS = [
    section(23556, "001", TAYLOR),
    section(23557, "002", TAYLOR, lecture_id=23556),
    section(24030, "030", FOUNTAIN),
    section(24031, "031", FOUNTAIN, lecture_id=24030),
]


def rows_without_instructor(sections):
    return pd.DataFrame(
        {
            "TERM": 1269,
            "INSTITUTION": "UMNTC",
            "CAMPUS": "UMNTC",
            "SUBJECT": "CSCI",
            "CATALOG_NBR": "1133",
            "CLASS_SECTION": sections,
            "GRADE_HDCNT": 30,
            "NAME": None,
            "INTERNET_ID": None,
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

    def test_lectures_and_their_labs_get_the_lecture_instructor(self):
        cleaner = ScheduleBuilderCleaner()
        responses = [
            response(200, {"sections": [item["id"] for item in LECTURES_WITH_LABS]}),
            response(200, LECTURES_WITH_LABS),
        ]
        with patch.object(cleaner.session, "get", side_effect=responses):
            result = cleaner.fetch_unknown_prof(rows_without_instructor(["001", "002", "030", "031", "099"]))

        self.assertEqual(
            result[["CLASS_SECTION", "NAME", "INTERNET_ID"]].fillna("").values.tolist(),
            [
                ["001", "Nathan Taylor", "taylo740"],
                ["002", "Nathan Taylor", "taylo740"],
                ["030", "Samuel Fountain", "fount032"],
                ["031", "Samuel Fountain", "fount032"],
                ["099", "Unknown Instructor", ""],
            ],
        )
        self.assertEqual(result["GRADE_HDCNT"].sum(), 150)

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

    def test_a_stalled_server_stops_the_import_instead_of_hanging(self):
        # A listening socket that never answers: the connection opens, then nothing comes back.
        with socket.create_server(("127.0.0.1", 0)) as stalled:
            url = f"http://127.0.0.1:{stalled.getsockname()[1]}/api.php"
            cleaner = ScheduleBuilderCleaner()
            started = time.monotonic()
            with patch("scheduleBuilder.API_URL", url), patch("scheduleBuilder.TIMEOUT_SECONDS", 0.2):
                with self.assertRaises(requests.Timeout):
                    cleaner.fetch_unknown_prof(missing_instructor_rows())

        self.assertLess(time.monotonic() - started, 5)

    def test_outages_are_retried(self):
        retries = ScheduleBuilderCleaner().session.get_adapter(API_URL).max_retries

        self.assertEqual(retries.total, 3)
        self.assertTrue({500, 502, 503, 504} <= set(retries.status_forcelist))


class FormatNameTest(unittest.TestCase):
    def test_the_first_name_is_kept_and_degrees_are_dropped(self):
        cleaner = ScheduleBuilderCleaner()
        names = {
            "Thul PhD,Chelsey": "Chelsey Thul",
            "Warren,PhD,Clinton": "Clinton Warren",
            "Snow MD,PhD,LeAnn M": "LeAnn Snow",
            "Sutherland PhD,LP,Roy John": "Roy Sutherland",
            "Nelson DVM,MD,Matthew Scott": "Matthew Nelson",
            "Gaston MSW,LICSW,Rosie": "Rosie Gaston",
            "Washabau,VMD, PhD,Robert James": "Robert Washabau",
            "Hilger,AIA,A Peter": "A Hilger",
            "Avalos,Junior": "Junior Avalos",
            "Toprak Oker,Sultan": "Sultan Toprak Oker",
            "Mayo Jr,J.B.": "J.B. Mayo",
            "Chang (he,his, ʻoia),David Aiona Aiona": "David Chang",
            "Unknown Instructor": "Unknown Instructor",
        }
        self.assertEqual({name: cleaner.format_name(name) for name in names}, names)

    def test_md_before_a_given_name_is_dropped(self):
        cleaner = ScheduleBuilderCleaner()
        names = {
            "Bhuiyan,Md Momen": "Momen Bhuiyan",
            "Amin,Md Nurul": "Nurul Amin",
            "Hasan,Md Wahidul": "Wahidul Hasan",
            "Khan,Md": "Md Khan",
        }
        self.assertEqual({name: cleaner.format_name(name) for name in names}, names)

    def test_a_first_name_that_is_also_a_title_is_kept(self):
        cleaner = ScheduleBuilderCleaner()
        names = {
            "Suen,King Yiu": "King Suen",
            "Cheung,Hon Ki": "Hon Cheung",
            "Kim,Do Yuon": "Do Kim",
            "Taylor,Marquis Demetrius": "Marquis Taylor",
            "Lee,King": "King Lee",
            "Avalos,Junior": "Junior Avalos",
            "Smaller,Jr.,Gayle": "Gayle Smaller",
            "Allen,Professor B": "B Allen",
            "Hastings,Dr. Angie": "Angie Hastings",
            "Taylor": "Taylor",
        }
        self.assertEqual({name: cleaner.format_name(name) for name in names}, names)


if __name__ == "__main__":
    unittest.main()
