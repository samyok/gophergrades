import unittest

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from db.Models import Base, ClassDistribution, DepartmentDistribution


class ClassTitleTest(unittest.TestCase):
    def test_title_whitespace_is_normalized_when_stored(self):
        titles = {
            "Teaching Critical Media Analysis in\nSchools": "Teaching Critical Media Analysis in Schools",
            "\tCLA First-Year Experience II": "CLA First-Year Experience II",
            " Energy Systems and Policy": "Energy Systems and Policy",
            "Evaluation I:  Concepts": "Evaluation I: Concepts",
            "Intermediate Spanish": "Intermediate Spanish",
        }
        for stored, expected in titles.items():
            with self.subTest(stored=stored):
                self.assertEqual(ClassDistribution(class_desc=stored).class_desc, expected)

        class_dist = ClassDistribution(class_desc="Statistics")
        class_dist.class_desc = "Biliteracy Development in Dual Language/Immersion\nClassrooms"
        self.assertEqual(class_dist.class_desc, "Biliteracy Development in Dual Language/Immersion Classrooms")


class DepartmentCampusTest(unittest.TestCase):
    def test_fresh_database_accepts_a_department_code_on_two_campuses(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        with Session(engine) as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="ACCT", dept_name="Accounting"))
            session.add(DepartmentDistribution(campus="UMNDL", dept_abbr="ACCT", dept_name="Accounting"))
            session.commit()
            campuses = [dept.campus for dept in session.query(DepartmentDistribution).order_by(DepartmentDistribution.campus)]
        self.assertEqual(campuses, ["UMNDL", "UMNTC"])


if __name__ == "__main__":
    unittest.main()
