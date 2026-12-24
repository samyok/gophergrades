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

    def test_question_marks_the_catalog_serves_for_lost_punctuation_are_repaired_when_stored(self):
        class_dist = ClassDistribution(
            class_desc="Financing over a Firm?s Lifecycle",
            onestop_desc=(
                "Students show what they?ve learned; you?ll see it isn?t hard, and we?re sure it?s the 1950?s.\n"
                "? Basic pitfalls ? names, definitions\n"
                "?\tThe U.S.?s role"
            ),
        )
        self.assertEqual(class_dist.class_desc, "Financing over a Firm\u2019s Lifecycle")
        self.assertEqual(
            class_dist.onestop_desc,
            "Students show what they\u2019ve learned; you\u2019ll see it isn\u2019t hard, and we\u2019re sure it\u2019s the 1950\u2019s.\n"
            "\u2022 Basic pitfalls \u2013 names, definitions\n"
            "\u2022\tThe U.S.\u2019s role",
        )
        self.assertEqual(
            ClassDistribution(class_desc="The Talking Dead ? Using the human body as forensic evidence").class_desc,
            "The Talking Dead \u2013 Using the human body as forensic evidence",
        )
        self.assertEqual(
            ClassDistribution(onestop_desc="critical analysis ? drawing on rhetorical principles ?  and document design").onestop_desc,
            "critical analysis \u2013 drawing on rhetorical principles \u2013  and document design",
        )

    def test_words_that_lost_a_letter_are_not_given_an_apostrophe(self):
        descriptions = {
            "for the nonpro?t sector": "for the nonprofit sector",
            "the history of Al-Andal?s": "the history of Al-Andal\u00fas",
            "Visionary, Na?ve: Outsiders": "Visionary, Na\u00efve: Outsiders",
            # Lost accents with no rule to restore them stay as served.
            "une bi?re, s?il vous pla?t": "une bi?re, s?il vous pla?t",
        }
        for served, expected in descriptions.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)

    def test_a_lost_fraction_is_not_given_a_dash(self):
        served = "About ? of the course grade will be based on exams."
        self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, served)

    def test_real_question_marks_are_kept(self):
        texts = [
            "What is Public Health?",
            "Are corporations persons? Can they pray? Controversial Supreme Court Cases",
            "Welcome to America?: American Immigration History",
            "This Is Art!? Art & Ourselves",
            "Who is to blame?\nWhy? See the syllabus.",
        ]
        for text in texts:
            with self.subTest(text=text):
                self.assertEqual(ClassDistribution(class_desc=text).class_desc, " ".join(text.split()))
                self.assertEqual(ClassDistribution(onestop_desc=text).onestop_desc, text)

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
