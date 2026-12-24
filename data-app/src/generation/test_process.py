import unittest
from unittest.mock import patch

import pandas as pd
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from db.Models import Base, ClassDistribution, DepartmentDistribution, Distribution, Professor
from src.generation.process import Process


def class_rows(name, term):
    return pd.DataFrame(
        {
            "TERM": [term, term],
            "NAME": [name, name],
            "FULL_NAME": ["DAKO 3123", "DAKO 3123"],
            "CAMPUS": ["UMNTC", "UMNTC"],
            "SUBJECT": ["DAKO", "DAKO"],
            "CATALOG_NBR": ["3123", "3123"],
            "DESCR": ["Intermediate Dakota", "Intermediate Dakota"],
            "CRSE_GRADE_OFF": ["A", "B"],
            "GRADE_HDCNT": [8, 4],
        }
    )


class ProfessorTestCase(unittest.TestCase):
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


class ProfessorLetterCaseTest(ProfessorTestCase):
    def test_a_name_in_another_letter_case_is_the_same_professor(self):
        names = ["Neil McKay", "Neil Mckay", "NEIL MCKAY", "Neil Mackay", "María Muñiz", "MARÍA MUÑIZ"]

        spellings = Process.process_profs(names)

        self.assertEqual(self.professor_names(), ["Neil McKay", "Neil Mackay", "María Muñiz"])
        self.assertEqual(
            spellings,
            {
                "Neil McKay": "Neil McKay",
                "Neil Mckay": "Neil McKay",
                "NEIL MCKAY": "Neil McKay",
                "Neil Mackay": "Neil Mackay",
                "María Muñiz": "María Muñiz",
                "MARÍA MUÑIZ": "María Muñiz",
            },
        )

    def test_a_later_file_keeps_the_stored_spelling(self):
        Process.process_profs(["Neil McKay"])

        self.assertEqual(Process.process_profs(["Neil Mckay"]), {"Neil Mckay": "Neil McKay"})
        self.assertEqual(self.professor_names(), ["Neil McKay"])

    def test_a_new_name_in_one_letter_case_is_stored_in_name_case(self):
        names = ["PATRICIA LORCIN", "liz thomson", "NEIL MCKAY", "MARÍA MUÑIZ", "Sasha CHOI", "Linda de Jong", "MT MT", "BO HU", "JÖRG BÖHM", "Unknown Instructor"]

        spellings = Process.process_profs(names)

        stored = ["Patricia Lorcin", "Liz Thomson", "Neil McKay", "María Muñiz", "Sasha CHOI", "Linda de Jong", "MT MT", "Bo Hu", "Jörg Böhm", "Unknown Instructor"]
        self.assertEqual(self.professor_names(), stored)
        self.assertEqual(spellings, dict(zip(names, stored)))

    def test_punctuation_before_a_name_is_not_stored(self):
        names = ["* Meixi", "Meixi", "*Neil McKay", "- . Linda de Jong", "'t Hooft", "J. Smith Jr.", "*"]

        spellings = Process.process_profs(names)

        self.assertEqual(self.professor_names(), ["Meixi", "Neil McKay", "Linda de Jong", "'t Hooft", "J. Smith Jr.", "*"])
        self.assertEqual(spellings, {**dict(zip(names, names)), "* Meixi": "Meixi", "*Neil McKay": "Neil McKay", "- . Linda de Jong": "Linda de Jong"})

    def test_a_name_with_punctuation_before_it_is_the_stored_professor(self):
        Process.process_profs(["Meixi"])

        self.assertEqual(Process.process_profs(["* Meixi"]), {"* Meixi": "Meixi"})
        self.assertEqual(self.professor_names(), ["Meixi"])

    def test_grades_under_two_spellings_in_one_term_are_all_kept(self):
        rows = pd.concat([class_rows("Neil McKay", 1239), class_rows("Neil Mckay", 1239)])
        rows["NAME"] = rows["NAME"].map(Process.process_profs(rows["NAME"].unique()))

        for _, group in rows.groupby(["TERM", "NAME", "FULL_NAME", "CAMPUS"]):
            Process.process_dist(group)

        with self.Session() as session:
            dist = session.query(Distribution).one()
            self.assertEqual(dist.prof.name, "Neil McKay")
            self.assertEqual([(term_dist.term, term_dist.students) for term_dist in dist.term_dists], [(1239, 24)])
            self.assertEqual(dist.term_dists[0].grades, {"A": 16, "B": 8})


class ProfessorMiddleNameTest(ProfessorTestCase):
    DAKO3123 = ("UMNTC", "DAKO", "3123")
    DAKO1101 = ("UMNTC", "DAKO", "1101")

    def store(self, name, subject, catalog_nbr):
        with self.Session() as session:
            class_dist = ClassDistribution(campus="UMNTC", dept_abbr=subject, course_num=catalog_nbr, class_desc="Class", total_students=0, total_grades={})
            session.add(Professor(name=name, dists=[Distribution(classdist=class_dist)]))
            session.commit()

    def test_a_name_without_the_middle_name_of_a_professor_of_the_same_class_is_that_professor(self):
        self.store("David Cram Helwich", "DAKO", "3123")

        spellings = Process.process_profs(["DAVID HELWICH"], {"DAVID HELWICH": {self.DAKO3123}})

        self.assertEqual(spellings, {"DAVID HELWICH": "David Cram Helwich"})
        self.assertEqual(self.professor_names(), ["David Cram Helwich"])

    def test_a_name_with_a_middle_name_added_is_the_stored_professor_of_the_same_class(self):
        self.store("Laura de Oliveira", "DAKO", "3123")

        spellings = Process.process_profs(["Laura Batista de Oliveira"], {"Laura Batista de Oliveira": {self.DAKO3123, self.DAKO1101}})

        self.assertEqual(spellings, {"Laura Batista de Oliveira": "Laura de Oliveira"})
        self.assertEqual(self.professor_names(), ["Laura de Oliveira"])

    def test_a_name_that_shares_no_class_is_another_professor(self):
        self.store("Matthew Sikkink Johnson", "DAKO", "3123")

        spellings = Process.process_profs(["Matthew Johnson"], {"Matthew Johnson": {self.DAKO1101}})

        self.assertEqual(spellings, {"Matthew Johnson": "Matthew Johnson"})
        self.assertEqual(self.professor_names(), ["Matthew Sikkink Johnson", "Matthew Johnson"])

    def test_another_middle_name_or_last_name_is_another_professor(self):
        self.store("David Cram Helwich", "DAKO", "3123")
        names = ["David Lee Helwich", "David Cram", "Cram Helwich", "Helwich David"]

        spellings = Process.process_profs(names, dict.fromkeys(names, {self.DAKO3123}))

        self.assertEqual(spellings, dict(zip(names, names)))

    def test_a_name_that_fits_two_professors_of_the_same_class_is_another_professor(self):
        self.store("Ana Maria Rodriguez", "DAKO", "3123")
        self.store("Ana Dalla Rodriguez", "DAKO", "3123")

        spellings = Process.process_profs(["Ana Rodriguez"], {"Ana Rodriguez": {self.DAKO3123}})

        self.assertEqual(spellings, {"Ana Rodriguez": "Ana Rodriguez"})

    def test_a_new_name_that_fits_two_new_names_of_the_same_class_is_another_professor(self):
        names = ["Ana Rodriguez", "Ana Maria Rodriguez", "Ana Dalla Rodriguez"]

        spellings = Process.process_profs(names, dict.fromkeys(names, {self.DAKO3123}))

        self.assertEqual(spellings, dict(zip(names, names)))
        self.assertEqual(self.professor_names(), names)

    def test_a_fuller_name_that_fits_two_stored_professors_is_another_professor(self):
        self.store("Ana Dalla Rodriguez", "DAKO", "3123")
        self.store("Ana Martha Rodriguez", "DAKO", "3123")
        name = "Ana Dalla Martha Rodriguez"

        spellings = Process.process_profs([name], {name: {self.DAKO3123}})

        self.assertEqual(spellings, {name: name})

    def test_two_stored_professors_stay_apart(self):
        self.store("Gloria Raheja", "DAKO", "3123")
        self.store("Gloria Goodwin Raheja", "DAKO", "1101")
        names = ["Gloria Raheja", "Gloria Goodwin Raheja"]

        spellings = Process.process_profs(names, dict.fromkeys(names, {self.DAKO3123}))

        self.assertEqual(spellings, dict(zip(names, names)))

    def test_two_new_names_that_share_a_class_in_one_file_are_one_professor(self):
        names = ["Gloria Goodwin Raheja", "Gloria Raheja", "Neil McKay"]

        spellings = Process.process_profs(names, dict.fromkeys(names, {self.DAKO3123}))

        self.assertEqual(spellings, {"Gloria Goodwin Raheja": "Gloria Goodwin Raheja", "Gloria Raheja": "Gloria Goodwin Raheja", "Neil McKay": "Neil McKay"})
        self.assertEqual(self.professor_names(), ["Gloria Goodwin Raheja", "Neil McKay"])

    def test_a_stored_professor_teaching_a_new_class_in_the_file_is_matched_on_it(self):
        self.store("David Cram Helwich", "DAKO", "3123")
        classes_taught = {"David Helwich": {self.DAKO1101}, "David Cram Helwich": {self.DAKO1101}}

        spellings = Process.process_profs(["David Helwich", "David Cram Helwich"], classes_taught)

        self.assertEqual(spellings, {"David Helwich": "David Cram Helwich", "David Cram Helwich": "David Cram Helwich"})
        self.assertEqual(self.professor_names(), ["David Cram Helwich"])


if __name__ == "__main__":
    unittest.main()
