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


class ClassPunctuationTest(unittest.TestCase):
    def test_windows_1252_punctuation_and_html_entities_are_repaired_when_stored(self):
        class_dist = ClassDistribution(
            class_desc="Global Climate Challenge \x96 Creating an Empowered Movement for Change",
            onestop_desc="China\x92s economy \x93legalized\x94 the complexity&#32;of orgs &amp; teams\x85",
        )
        self.assertEqual(class_dist.class_desc, "Global Climate Challenge \u2013 Creating an Empowered Movement for Change")
        self.assertEqual(class_dist.onestop_desc, "China\u2019s economy \u201clegalized\u201d the complexity of orgs & teams\u2026")

    def test_known_lost_characters_are_restored_when_the_catalog_serves_them_again(self):
        descriptions = {
            "working mothers, \u00e2\u00bf\u00bfchildfree\u00e2\u00bf\x9d advocates.": "working mothers, \u201cchildfree\u201d advocates.",
            "dentistry - a dental clinic\u00e2\x80\u00a6) You will": "dentistry - a dental clinic\u2026) You will",
            "focuses on the far\u00e2\x80'reaching impacts": "focuses on the far-reaching impacts",
            "are part of the Am\ufffdricas.": "are part of the Am\u00e9ricas.",
            "are part of the Am?ricas.": "are part of the Am\u00e9ricas.",
        }
        for served, expected in descriptions.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)

    def test_text_without_broken_punctuation_is_stored_as_is(self):
        description = "Les Am\u00e9ricas \u2013 R&D, caf\u00e9s & \u201cquotes\u201d;\nsecond line"
        self.assertEqual(ClassDistribution(onestop_desc=description).onestop_desc, description)
        self.assertIsNone(ClassDistribution(onestop_desc=None).onestop_desc)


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
