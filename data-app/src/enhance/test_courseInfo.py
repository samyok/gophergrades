import socket
import time
import unittest
from unittest.mock import MagicMock, patch

import requests
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from db.Models import Base, ClassDistribution, DepartmentDistribution
from src.enhance.courseInfo import CourseInfoEnhance
from src.generation.process import Process


def catalog_course(catalog_number, attributes, course_id="000000"):
    """A course as courses.umn.edu lists it, with each attribute as (family, attribute_id)."""
    return {
        "catalog_number": catalog_number,
        "course_id": course_id,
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

    def tags_after_import(self, courses, dept_abbr="HIST"):
        """The tags of each stored class once the catalog lists these courses for the current term."""
        self.import_catalog(courses, dept_abbr)
        return self.stored_tags()

    def import_catalog(self, courses, dept_abbr="HIST"):
        response = MagicMock()
        response.__enter__.return_value.json.return_value = {"courses": courses}

        with patch("src.enhance.courseInfo.requests.get", return_value=response):
            CourseInfoEnhance().enhance_helper(self.department(dept_abbr))

    def department(self, dept_abbr="HIST"):
        with self.Session() as session:
            return session.query(DepartmentDistribution).filter_by(dept_abbr=dept_abbr).one()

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
            # listed without the writing intensive attribute by an earlier import; the catalog page of the second has since been retired
            session.add_all(
                ClassDistribution(
                    campus="UMNTC", dept_abbr="HIST", course_num=course_num, class_desc="History", total_students=0, total_grades={},
                    cred_min=3, cred_max=3, onestop=onestop,
                )
                for course_num, onestop in (("3215W", "https://umtc.catalog.prod.coursedog.com/courses/0000001"), ("3216W", None))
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
                "3216W": [],
            },
        )

    def test_the_small_section_load_skips_the_catalog_of_a_department_with_grades_for_every_class(self):
        with self.Session() as session:
            session.add(ClassDistribution(campus="UMNTC", dept_abbr="GEOG", course_num="3001", class_desc="Geog Graded", total_students=12, total_grades={"A": 12}))
            session.commit()

        with patch("src.enhance.courseInfo.requests.get") as get:
            CourseInfoEnhance(without_grades_only=True).enhance_helper(DepartmentDistribution(campus="UMNTC", dept_abbr="GEOG", dept_name="Geography"))

        get.assert_not_called()

    def test_the_small_section_load_details_only_the_classes_without_grades(self):
        with self.Session() as session:
            session.add(ClassDistribution(campus="UMNTC", dept_abbr="HIST", course_num="3001", class_desc="Hist Graded", total_students=12, total_grades={"A": 12}))
            session.add(ClassDistribution(campus="UMNTC", dept_abbr="HIST", course_num="8777", class_desc="Thesis Credit:Mast*", total_students=0, total_grades={}))
            session.commit()
        response = MagicMock()
        response.__enter__.return_value.json.return_value = {
            "courses": [
                catalog_course("3001", [("CLE", "HIS")], course_id="000001"),
                {**catalog_course("8777", [], course_id="000002"), "title": "Thesis Credits: Master's", "description": "Thesis credits.", "credits_minimum": 1, "credits_maximum": 18},
            ]
        }

        with patch("src.enhance.courseInfo.requests.get", return_value=response):
            CourseInfoEnhance(without_grades_only=True).enhance_helper(self.department())

        with self.Session() as session:
            stored = {
                c.course_num: (c.class_desc, c.onestop_desc, c.cred_min, c.cred_max, c.onestop, [libed.name for libed in c.libeds])
                for c in session.query(ClassDistribution).filter(ClassDistribution.course_num.in_(["3001", "8777"]))
            }
        self.assertEqual(
            stored,
            {
                "3001": ("Hist Graded", None, None, None, None, []),
                "8777": ("Thesis Credits: Master's", "Thesis credits.", 1, 18, "https://umtc.catalog.prod.coursedog.com/courses/0000021", []),
            },
        )

    def test_a_listed_class_whose_catalog_page_is_retired_gets_no_link(self):
        # The registrar lists both for the current term; the catalog answers 404 for HRIR 6301 (course 010485).
        with self.Session() as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="HRIR", dept_name="Human Resources and Industrial Relations"))
            session.add_all(
                ClassDistribution(campus="UMNTC", dept_abbr="HRIR", course_num=course_num, class_desc="", total_students=0, total_grades={})
                for course_num in ("3021", "6301")
            )
            session.commit()

        self.import_catalog([catalog_course("3021", [], course_id="013134"), catalog_course("6301", [], course_id="010485")], "HRIR")

        with self.Session() as session:
            stored = {c.course_num: (c.onestop, c.cred_min) for c in session.query(ClassDistribution).filter_by(dept_abbr="HRIR")}
        self.assertEqual(stored, {"3021": ("https://umtc.catalog.prod.coursedog.com/courses/0131341", 3), "6301": (None, 3)})

    def test_tagging_a_class_does_not_load_the_other_classes_with_that_tag(self):
        with self.Session() as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="MATH", dept_name="Mathematics"))
            session.add(ClassDistribution(campus="UMNTC", dept_abbr="MATH", course_num="1571H", class_desc="Calculus", total_students=0, total_grades={}))
            session.commit()
        self.tags_after_import([], dept_abbr="MATH")  # never listed, so tagged Honors by its suffix

        loaded = set()
        listener = lambda class_dist, _: loaded.add(f"{class_dist.dept_abbr} {class_dist.course_num}")
        event.listen(ClassDistribution, "load", listener)
        try:
            self.import_catalog([catalog_course("3011H", [("HON", "HON")])])
        finally:
            event.remove(ClassDistribution, "load", listener)

        self.assertNotIn("MATH 1571H", loaded)
        tags = self.stored_tags()
        self.assertEqual((tags["3011H"], tags["1571H"]), (["Honors"], ["Honors"]))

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
