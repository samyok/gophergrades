import unittest
from unittest.mock import patch

import pandas as pd
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from db.Models import Base, DepartmentDistribution, Distribution, Professor
from src.generation.process import Process


def class_rows(name, term):
    return pd.DataFrame(
        {
            "TERM": [term, term],
            "NAME": [name, name],
            "CAMPUS": ["UMNTC", "UMNTC"],
            "SUBJECT": ["DAKO", "DAKO"],
            "CATALOG_NBR": ["3123", "3123"],
            "DESCR": ["Intermediate Dakota", "Intermediate Dakota"],
            "CRSE_GRADE_OFF": ["A", "B"],
            "GRADE_HDCNT": [8, 4],
        }
    )


class ProfessorLetterCaseTest(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.Session = sessionmaker(bind=engine, autoflush=False)
        patcher = patch("src.generation.process.Session", self.Session)
        patcher.start()
        self.addCleanup(patcher.stop)

        with self.Session() as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="DAKO", dept_name="Dakota"))
            session.commit()

    def professor_names(self):
        with self.Session() as session:
            return [prof.name for prof in session.query(Professor).order_by(Professor.id)]

    def test_a_name_in_another_letter_case_is_the_same_professor(self):
        added = [Process.process_prof(name) for name in ["Neil McKay", "Neil Mckay", "NEIL MCKAY", "Neil Mackay"]]

        self.assertEqual(added, [True, False, False, True])
        self.assertEqual(self.professor_names(), ["Neil McKay", "Neil Mackay"])

    def test_grades_under_another_letter_case_join_the_stored_professor(self):
        for name in ["Neil McKay", "Unknown Instructor"]:
            Process.process_prof(name)

        Process.process_dist(class_rows("Neil McKay", 1229))
        Process.process_dist(class_rows("Neil Mckay", 1239))

        with self.Session() as session:
            dists = session.query(Distribution).all()
            self.assertEqual([dist.prof.name for dist in dists], ["Neil McKay"])
            self.assertEqual(sorted(term_dist.term for term_dist in dists[0].term_dists), [1229, 1239])


if __name__ == "__main__":
    unittest.main()
