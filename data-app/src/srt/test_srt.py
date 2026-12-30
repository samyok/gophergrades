import io
import unittest
from unittest.mock import patch

import pandas as pd
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from db.Models import Base, ClassDistribution, DepartmentDistribution
from src.srt.srt import SRT

HEADER = "Subject,Number,Title,Term,DEEP_UND,STIM_INT,TECH_EFF,ACC_SUP,EFFORT,GRAD_STAND,RECC,RESP"


class SRTAverageTest(unittest.TestCase):
    def setUp(self):
        self.addCleanup(setattr, SRT, "dataframe", None)

    def course(self, name, *rows):
        SRT.initialize(io.StringIO("\n".join([HEADER, *rows])))
        return SRT.dataframe.loc[name].to_dict()

    def test_terms_are_weighted_by_responses(self):
        scores = self.course(
            "EE 4951W",
            "EE,4951W,Senior Design,Fall 2021,3,2,3,2,2,2,1,99",
            "EE,4951W,Senior Design,Sum 2022,6,6,6,6,6,6,6,1",
        )
        self.assertAlmostEqual(scores["DEEP_UND"], 3.03)
        self.assertAlmostEqual(scores["EFFORT"], 2.04)
        self.assertAlmostEqual(scores["RECC"], 1.05)
        self.assertEqual(scores["RESP"], 100)

    def test_missing_score_does_not_count_its_responses(self):
        scores = self.course(
            "EE 4951W",
            "EE,4951W,Senior Design,Fall 2021,3,2,3,2,,2,1,50",
            "EE,4951W,Senior Design,Fall 2022,5,4,5,4,4,4,3,30",
            "EE,4951W,Senior Design,Fall 2023,5,4,5,4,5,4,3,10",
        )
        self.assertAlmostEqual(scores["EFFORT"], 4.25)
        self.assertEqual(scores["RESP"], 90)

    def test_zero_score_does_not_count_its_responses(self):
        scores = self.course(
            "EE 4951W",
            "EE,4951W,Senior Design,Fall 2021,6,5,4,5,4,4,5,3",
            "EE,4951W,Senior Design,Spr 2022,3,3,,2,0.00,1,3,1",
        )
        self.assertEqual(scores["EFFORT"], 4)
        self.assertEqual(scores["DEEP_UND"], 5.25)
        self.assertEqual(scores["RESP"], 4)

    def test_score_of_zero_in_every_rated_term_is_missing(self):
        scores = self.course(
            "EE 4951W",
            "EE,4951W,Senior Design,Fall 2021,5,5,5,5,,5,5,28",
            "EE,4951W,Senior Design,Spr 2022,5,5,5,5,0.00,5,5,11",
        )
        self.assertTrue(pd.isna(scores["EFFORT"]))
        self.assertEqual(scores["RECC"], 5)

    def test_courses_are_averaged_separately(self):
        scores = self.course(
            "EE 4951W",
            "EE,4951W,Senior Design,Fall 2021,3,3,3,3,3,3,3,10",
            "EE,4952W,Senior Design Lab,Fall 2021,6,6,6,6,6,6,6,500",
        )
        self.assertEqual(scores["RECC"], 3)
        self.assertEqual(scores["RESP"], 10)

    def test_score_missing_in_every_term_is_stored_as_null(self):
        engine = create_engine("sqlite://", poolclass=StaticPool)
        Base.metadata.create_all(engine)
        Session = sessionmaker(bind=engine)
        with Session() as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="EE", dept_name="Electrical"))
            session.add(ClassDistribution(
                campus="UMNTC", dept_abbr="EE", course_num="4951W",
                class_desc="Senior Design", total_students=0, total_grades={},
            ))
            session.commit()

        self.course(
            "EE 4951W",
            "EE,4951W,Senior Design,Fall 2021,3,2,3,2,,2,1,3",
            "EE,4951W,Senior Design,Fall 2022,5,4,5,4,,4,3,1",
        )
        with patch("src.srt.srt.Session", Session), patch("builtins.print"):
            SRT.insertReviews()
        with Session() as session:
            srt_vals = session.query(ClassDistribution).one().srt_vals
        self.assertIsNone(srt_vals["EFFORT"])
        self.assertEqual(srt_vals["RECC"], 1.5)
        self.assertEqual(srt_vals["RESP"], 4)


if __name__ == "__main__":
    unittest.main()
