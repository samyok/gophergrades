import tempfile
import unittest

from main import load_grades


class LoadGradesTest(unittest.TestCase):
    def test_a_file_cleaned_before_spring_2025_has_its_instructors_under_name(self):
        with tempfile.NamedTemporaryFile("w", suffix=".csv") as cleaned:
            cleaned.write("TERM,CLASS_SECTION,HR_NAME\n1239,001,Ada Ames\n")
            cleaned.flush()

            rows = load_grades(cleaned.name)

        self.assertEqual(rows["NAME"].tolist(), ["Ada Ames"])
        self.assertEqual(rows["CLASS_SECTION"].tolist(), ["001"])

    def test_a_file_with_only_digit_course_numbers_keeps_them_as_text(self):
        with tempfile.NamedTemporaryFile("w", suffix=".csv") as cleaned:
            cleaned.write("TERM,CATALOG_NBR,CLASS_SECTION,NAME\n1259,1133,001,Ada Ames\n")
            cleaned.flush()

            rows = load_grades(cleaned.name)

        self.assertEqual(rows["CATALOG_NBR"].tolist(), ["1133"])

    def test_a_file_from_before_spring_2023_without_a_campus_is_twin_cities(self):
        with tempfile.NamedTemporaryFile("w", suffix=".csv") as cleaned:
            cleaned.write("TERM,CLASS_SECTION,HR_NAME\n1225,001,Ada Ames\n1229,001,Ada Ames\n")
            cleaned.flush()

            rows = load_grades(cleaned.name)

        self.assertEqual(rows["CAMPUS"].tolist(), ["UMNTC", "UMNTC"])

    def test_a_later_file_without_a_campus_is_not_given_one(self):
        with tempfile.NamedTemporaryFile("w", suffix=".csv") as cleaned:
            cleaned.write("TERM,CLASS_SECTION,NAME\n1233,001,Ada Ames\n")
            cleaned.flush()

            rows = load_grades(cleaned.name)

        self.assertNotIn("CAMPUS", rows)
