import io
import json
import socket
import time
import unittest
from unittest.mock import patch

import requests
import urllib3
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from db.Models import Base, ClassDistribution, DepartmentDistribution
from src.enhance.courseInfo import CourseInfoEnhance
from src.generation.process import Process


def catalog_course(catalog_number, attributes):
    """A course as courses.umn.edu lists it, with each attribute as (family, attribute_id)."""
    return {
        "catalog_number": catalog_number,
        "course_id": "000000",
        "title": "History",
        "description": "",
        "credits_minimum": 3,
        "credits_maximum": 3,
        "course_attributes": [
            {"type": "attribute", "attribute_id": attribute_id, "id": "0", "family": family}
            for family, attribute_id in attributes
        ],
    }


class CourseAttributeTagsTest(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.Session = sessionmaker(bind=engine, autoflush=False)
        for module in ("src.enhance.courseInfo", "src.generation.process"):
            patcher = patch(f"{module}.Session", self.Session)
            patcher.start()
            self.addCleanup(patcher.stop)

        with self.Session() as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="HIST", dept_name="History"))
            session.add_all(
                ClassDistribution(campus="UMNTC", dept_abbr="HIST", course_num=course_num, class_desc="History", total_students=0, total_grades={})
                for course_num in ("1911", "3000", "3011H", "3101")
            )
            session.commit()
        Process.process_libeds()

    def tags_after_import(self, courses):
        """The tags of each stored class once the catalog lists these courses for the current term."""
        response = requests.Response()
        response.raw = urllib3.HTTPResponse(body=io.BytesIO(json.dumps({"courses": courses}).encode()), preload_content=False)

        with patch("src.enhance.courseInfo.requests.get", return_value=response):
            CourseInfoEnhance().enhance_helper(self.department())
        return self.stored_tags()

    def department(self):
        with self.Session() as session:
            return session.query(DepartmentDistribution).one()

    def stored_tags(self):
        with self.Session() as session:
            return {
                class_dist.course_num: sorted(libed.name for libed in class_dist.libeds)
                for class_dist in session.query(ClassDistribution)
            }

    def test_topics_and_freshman_seminar_attributes_tag_the_class(self):
        courses = [
            catalog_course("1911", [("FSEM", "FR SEMINAR")]),
            catalog_course("3000", [("TOP", "TOPICS"), ("DELM", "08")]),
            catalog_course("3011H", [("HON", "HON"), ("CLE", "HIS"), ("CLE", "WI")]),
            catalog_course("3101", [("ONL", "ONLINE")]),
        ]
        tags = self.tags_after_import(courses)

        self.assertEqual(
            tags,
            {
                "1911": ["Freshman Seminar"],
                "3000": ["Topics Course"],
                "3011H": ["Historical Perspectives", "Honors", "Writing Intensive"],
                "3101": [],
            },
        )

    def test_classes_the_catalog_has_never_listed_are_tagged_by_their_suffix(self):
        with self.Session() as session:
            session.add_all(
                ClassDistribution(campus="UMNTC", dept_abbr="HIST", course_num=course_num, class_desc="History", total_students=0, total_grades={})
                for course_num in ("3211W", "3212H", "3213V", "3214W")
            )
            # listed without the writing intensive attribute by an earlier import
            session.add(
                ClassDistribution(
                    campus="UMNTC", dept_abbr="HIST", course_num="3215W", class_desc="History", total_students=0, total_grades={},
                    onestop="https://umtc.catalog.prod.coursedog.com/courses/0000001",
                )
            )
            session.commit()

        courses = [catalog_course("3214W", [("CLE", "HIS")])]
        self.tags_after_import(courses)
        tags = self.tags_after_import(courses)  # a second import keeps them

        self.assertEqual(
            tags,
            {
                "1911": [],
                "3000": [],
                "3011H": ["Honors"],
                "3101": [],
                "3211W": ["Writing Intensive"],
                "3212H": ["Honors"],
                "3213V": ["Honors", "Writing Intensive"],
                "3214W": ["Historical Perspectives"],  # listed, so it has what the catalog says
                "3215W": [],
            },
        )

    def test_a_failed_catalog_request_tags_nothing_by_suffix(self):
        """Unread, the catalog may list the class without the attribute, so the import fails without guessing."""
        with patch("src.enhance.courseInfo.requests.get", side_effect=requests.ConnectTimeout("timed out")):
            with self.assertRaises(requests.ConnectTimeout):
                CourseInfoEnhance().enhance_helper(self.department())

        self.assertEqual(self.stored_tags(), {"1911": [], "3000": [], "3011H": [], "3101": []})

    def test_a_stalled_catalog_stops_the_import_instead_of_hanging(self):
        # A listening socket that never answers: the connection opens, then nothing comes back.
        with socket.create_server(("127.0.0.1", 0)) as stalled:
            url = f"http://127.0.0.1:{stalled.getsockname()[1]}"
            started = time.monotonic()
            with patch("src.enhance.courseInfo.API_URL", url), patch("src.enhance.courseInfo.TIMEOUT_SECONDS", 0.2):
                with self.assertRaises(requests.Timeout):
                    CourseInfoEnhance().enhance_helper(self.department())

        self.assertLess(time.monotonic() - started, 5)
        self.assertEqual(self.stored_tags(), {"1911": [], "3000": [], "3011H": [], "3101": []})


if __name__ == "__main__":
    unittest.main()
