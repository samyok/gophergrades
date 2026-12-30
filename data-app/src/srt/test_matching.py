import io
import unittest
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from db.Models import Base, ClassDistribution, DepartmentDistribution
from src.srt.srt import SRT

HEADER = "Subject,Number,Title,Term,DEEP_UND,STIM_INT,TECH_EFF,ACC_SUP,EFFORT,GRAD_STAND,RECC,RESP"


class SRTCourseMatchingTest(unittest.TestCase):
    def setUp(self):
        self.addCleanup(setattr, SRT, "dataframe", None)
        engine = create_engine("sqlite://", poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.Session = sessionmaker(bind=engine)

    def responses_after_import(self, classes, *rows):
        """Imports the rows and returns the number of responses stored on each class."""
        with self.Session() as session:
            session.add_all(
                DepartmentDistribution(campus="UMNTC", dept_abbr=dept_abbr, dept_name=dept_abbr)
                for dept_abbr in {name.split()[0] for name in classes}
            )
            for name in classes:
                dept_abbr, course_num = name.split()
                session.add(ClassDistribution(
                    campus="UMNTC", dept_abbr=dept_abbr, course_num=course_num,
                    class_desc=name, total_students=0, total_grades={},
                ))
            session.commit()

        SRT.initialize(io.StringIO("\n".join([HEADER, *rows])))
        with patch("src.srt.srt.Session", self.Session), patch("builtins.print"):
            SRT.insertReviews()
        with self.Session() as session:
            return {
                f"{classDist.dept_abbr} {classDist.course_num}": classDist.srt_vals and classDist.srt_vals["RESP"]
                for classDist in session.query(ClassDistribution)
            }

    def test_ratings_without_the_w_reach_the_writing_intensive_class(self):
        responses = self.responses_after_import(
            ["MKTG 4080W", "MKTG 4082W"],
            "MKTG,4080,Marketing Strategy,Fall 2023,5,5,5,5,5,5,5,40",
            "MKTG,4082W,Brand Management,Fall 2023,3,3,3,3,3,3,3,15",
        )
        self.assertEqual(responses, {"MKTG 4080W": 40, "MKTG 4082W": 15})

    def test_ratings_with_the_w_reach_the_class_stored_without_it(self):
        responses = self.responses_after_import(
            ["EE 1701"],
            "EE,1701W,Climate Crisis: Solutions,Fall 2023,5,5,5,5,5,5,5,67",
        )
        self.assertEqual(responses, {"EE 1701": 67})

    def test_separate_plain_and_w_classes_keep_their_own_ratings(self):
        responses = self.responses_after_import(
            ["CSCI 3081", "CSCI 3081W"],
            "CSCI,3081,Program Design,Fall 2023,5,5,5,5,5,5,5,10",
            "CSCI,3081W,Program Design,Fall 2023,3,3,3,3,3,3,3,20",
        )
        self.assertEqual(responses, {"CSCI 3081": 10, "CSCI 3081W": 20})

    def test_class_rated_under_its_own_number_ignores_the_other_spelling(self):
        responses = self.responses_after_import(
            ["SPAN 3015W"],
            "SPAN,3015,Spanish Comp and Communication,Fall 2020,5,5,5,5,5,5,5,870",
            "SPAN,3015W,Spanish Comp and Communication,Fall 2023,3,3,3,3,3,3,3,25",
        )
        self.assertEqual(responses, {"SPAN 3015W": 25})

    def test_honors_course_does_not_take_the_regular_course_ratings(self):
        responses = self.responses_after_import(
            ["ECON 4611H", "MATH 1571H"],
            "ECON,4611,Econ Development,Fall 2023,5,5,5,5,5,5,5,30",
            "MATH,1571W,Honors Calculus I,Fall 2023,5,5,5,5,5,5,5,30",
        )
        self.assertEqual(responses, {"ECON 4611H": None, "MATH 1571H": None})

    def test_ratings_under_a_retired_subject_code_reach_the_class(self):
        responses = self.responses_after_import(
            ["SCO 4065W", "IDES 1602"],
            "OMS,4065W,Supply Chain & Ops Strategy,Fall 2023,5,5,5,5,5,5,5,263",
            "DHA,1602,ID Studio II,Fall 2023,5,5,5,5,5,5,5,77",
        )
        self.assertEqual(responses, {"SCO 4065W": 263, "IDES 1602": 77})

    def test_ratings_under_both_subject_codes_are_averaged_together(self):
        self.responses_after_import(
            ["SCO 4065W"],
            "OMS,4065W,Supply Chain & Ops Strategy,Fall 2020,3,3,3,3,3,3,3,30",
            "SCO,4065W,Supply Chain & Ops Strategy,Spr 2024,6,6,6,6,6,6,6,10",
        )
        with self.Session() as session:
            srt_vals = session.query(ClassDistribution).one().srt_vals
        self.assertEqual((srt_vals["RECC"], srt_vals["RESP"]), (3.75, 40))

    def test_unlisted_course_of_a_retired_subject_code_stays_unmatched(self):
        responses = self.responses_after_import(
            ["RM 4117W", "OLPD 5011"],
            "DHA,4117W,Retail Env & Human Behavior,Fall 2023,5,5,5,5,5,5,5,110",
            "BIE,5011,Foundations-ComputerAps Bus&Ed,Fall 2023,5,5,5,5,5,5,5,224",
        )
        self.assertEqual(responses, {"RM 4117W": 110, "OLPD 5011": None})

    def test_duplicate_class_rows_give_the_ratings_to_the_first_row(self):
        self.responses_after_import(
            ["CSCI 3081W", "CSCI 3081W"],
            "CSCI,3081W,Program Design,Fall 2023,5,5,5,5,5,5,5,120",
        )
        with self.Session() as session:
            first, second = session.query(ClassDistribution).order_by(ClassDistribution.id)
        self.assertEqual((first.srt_vals["RESP"], second.srt_vals), (120, None))


if __name__ == "__main__":
    unittest.main()
