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
