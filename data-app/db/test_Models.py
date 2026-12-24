import unittest

from db.Models import ClassDistribution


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


if __name__ == "__main__":
    unittest.main()
