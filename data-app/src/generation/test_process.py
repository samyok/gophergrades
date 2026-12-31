import tempfile
import threading
import time
import unittest
from unittest.mock import patch

import pandas as pd
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from db.Models import Base, ClassDistribution, DepartmentDistribution, Distribution, Libed, Professor, SmallSectionTerm, TermDistribution
from mapping.mappings import dept_mapping, libed_mapping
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

    def test_a_name_with_a_numeral_for_a_first_name_is_stored_under_the_full_name(self):
        spellings = Process.process_profs(["IV Lassiter", "Jack Lassiter", "II Woods"])

        self.assertEqual(spellings, {"IV Lassiter": "Jack Lassiter IV", "Jack Lassiter": "Jack Lassiter", "II Woods": "Timothy Woods"})
        self.assertEqual(self.professor_names(), ["Jack Lassiter IV", "Jack Lassiter", "Timothy Woods"])

    def test_a_later_file_keeps_the_stored_spelling(self):
        Process.process_profs(["Neil McKay"])

        self.assertEqual(Process.process_profs(["Neil Mckay"]), {"Neil Mckay": "Neil McKay"})
        self.assertEqual(self.professor_names(), ["Neil McKay"])

    def test_a_new_name_in_one_letter_case_is_stored_in_name_case(self):
        names = ["PATRICIA LORCIN", "liz thomson", "NEIL MCKAY", "MARÍA MUÑIZ", "David LaPorte", "Linda de Jong", "MT MT", "BO HU", "JÖRG BÖHM", "Unknown Instructor"]

        spellings = Process.process_profs(names)

        stored = ["Patricia Lorcin", "Liz Thomson", "Neil McKay", "María Muñiz", "David LaPorte", "Linda de Jong", "MT MT", "Bo Hu", "Jörg Böhm", "Unknown Instructor"]
        self.assertEqual(self.professor_names(), stored)
        self.assertEqual(spellings, dict(zip(names, stored)))

    def test_a_word_in_one_letter_case_is_stored_in_name_case(self):
        recased = {
            "Abdennour ABBAS": "Abdennour Abbas",
            "Sasha CHOI": "Sasha Choi",
            "Sheng-Fang FU": "Sheng-Fang Fu",
            "RUBY Nancy": "Ruby Nancy",
            "Alice kang": "Alice Kang",
            "Jack O'connell": "Jack O'Connell",
            "Kathryn O’donnell": "Kathryn O’Donnell",
            "Amanda Mccann": "Amanda McCann",
            "AMEE Mcdonald": "Amee McDonald",
            "Nada Sarraf-knowles": "Nada Sarraf-Knowles",
            "Ana Lopez-mcgrath": "Ana Lopez-McGrath",
        }
        kept = [
            "Linda de Jong", "Jennifer van de Ligt", "Sandra van den Bosse", "Eva von Dassow", "Sarah da Silva Benevenute",
            "MA Healy", "MPH Taneja", "RN Alexander", "DNP Moore", "III Tanaka", "II Olson", "FNU Zeenat", "JD Erickson",
            "AK Wright", "EK Lu", "JB Shank", "J.B. Mayo", "MT MT", "PharmD Swanoski", "Neil McKay", "Deborah Mackay",
            "Robert delMas", "Chang'aa Mweti", "Frederick Bw'ombongi", "'t Hooft", "Ru-yu Lai", "Unknown Instructor",
            "Mckenzie Arbeiter", "Qurat-ul-ain G", "Matt Mc Gue", "Ines Ruiz-de la Torre", "Mcx",
        ]

        spellings = Process.process_profs([*recased, *kept])

        self.assertEqual(spellings, {**recased, **dict(zip(kept, kept))})
        self.assertEqual(self.professor_names(), [*recased.values(), *kept])

    def test_punctuation_before_a_name_is_not_stored(self):
        names = ["* Meixi", "Meixi", "*Neil McKay", "- . Linda de Jong", "'t Hooft", "J. Smith Jr.", "*"]

        spellings = Process.process_profs(names)

        self.assertEqual(self.professor_names(), ["Meixi", "Neil McKay", "Linda de Jong", "'t Hooft", "J. Smith Jr.", "*"])
        self.assertEqual(spellings, {**dict(zip(names, names)), "* Meixi": "Meixi", "*Neil McKay": "Neil McKay", "- . Linda de Jong": "Linda de Jong"})

    def test_a_name_with_punctuation_before_it_is_the_stored_professor(self):
        Process.process_profs(["Meixi"])

        self.assertEqual(Process.process_profs(["* Meixi"]), {"* Meixi": "Meixi"})
        self.assertEqual(self.professor_names(), ["Meixi"])

    def test_a_name_without_its_middle_name_is_the_professor_it_is_listed_under(self):
        Process.process_profs(["Eva Palma Zuniga", "Gloria Goodwin Raheja"])
        names = ["EVA ZUNIGA", "Curtis Chamblee", "Gloria Raheja"]

        spellings = Process.process_profs(names)

        self.assertEqual(spellings, {"EVA ZUNIGA": "Eva Palma Zuniga", "Curtis Chamblee": "Curtis Ladrillo Chamblee", "Gloria Raheja": "Gloria Raheja"})
        self.assertEqual(self.professor_names(), ["Eva Palma Zuniga", "Gloria Goodwin Raheja", "Curtis Ladrillo Chamblee", "Gloria Raheja"])

    def test_a_name_in_other_accents_or_punctuation_is_the_professor_it_is_listed_under(self):
        Process.process_profs(["Vivian Franco Díaz", "Milagros Gomez", "María Sánchez Muñiz"])
        names = ["Vivian Franco Diaz", "CJ Sinner", "Milagros Gómez", "Jehangir", "Maria Sanchez Muniz"]

        spellings = Process.process_profs(names)

        self.assertEqual(
            spellings,
            {
                "Vivian Franco Diaz": "Vivian Franco Díaz",
                "CJ Sinner": "C.J. Sinner",
                "Milagros Gómez": "Milagros Gomez",
                "Jehangir": "Rashné Jehangir",
                "Maria Sanchez Muniz": "Maria Sanchez Muniz",
            },
        )
        self.assertEqual(
            self.professor_names(),
            ["Vivian Franco Díaz", "Milagros Gomez", "María Sánchez Muñiz", "C.J. Sinner", "Rashné Jehangir", "Maria Sanchez Muniz"],
        )

    def test_a_name_with_or_without_the_degree_before_it_is_one_professor(self):
        Process.process_profs(["A Hilger"])

        spellings = Process.process_profs(["AIA Hilger", "A Hilger"])

        self.assertEqual(spellings, {"AIA Hilger": "A Hilger", "A Hilger": "A Hilger"})
        self.assertEqual(self.professor_names(), ["A Hilger"])

    def test_a_nickname_or_earlier_surname_is_the_professor_it_is_listed_under(self):
        Process.process_profs(["Geoff Maas", "Rielle Perttu"])
        names = ["Geoffrey Maas", "PAUL ROUZER", "Christine Schilling", "Rielle Swanson"]

        spellings = Process.process_profs(names)

        self.assertEqual(
            spellings,
            {
                "Geoffrey Maas": "Geoff Maas",
                "PAUL ROUZER": "Morgan Rouzer",
                "Christine Schilling": "Christine Schilling-Louzek",
                "Rielle Swanson": "Rielle Swanson",
            },
        )
        self.assertEqual(self.professor_names(), ["Geoff Maas", "Rielle Perttu", "Morgan Rouzer", "Christine Schilling-Louzek", "Rielle Swanson"])

    def test_a_name_corrected_in_the_database_is_stored_corrected(self):
        names = ["Challou", "Mckinley Green", "McKinley Green", "John Lapine", "Nick Biondich", "Chelli Riddiough", "Neil Mackay"]

        spellings = Process.process_profs(names)

        self.assertEqual(self.professor_names(), ["Dan Challou", "McKinley Green", "John LaPine", "Unknown Instructor", "Neil Mackay"])
        self.assertEqual(
            spellings,
            {
                "Challou": "Dan Challou",
                "Mckinley Green": "McKinley Green",
                "McKinley Green": "McKinley Green",
                "John Lapine": "John LaPine",
                "Nick Biondich": "Unknown Instructor",
                "Chelli Riddiough": "Unknown Instructor",
                "Neil Mackay": "Neil Mackay",
            },
        )

    def test_grades_of_a_removed_instructor_join_the_unknown_instructor(self):
        rows = pd.concat([class_rows("Chelli Riddiough", 1203), class_rows("Unknown Instructor", 1203)])
        rows["NAME"] = rows["NAME"].map(Process.process_profs(rows["NAME"].unique()))

        Process.process_new_terms(rows)

        with self.Session() as session:
            dist = session.query(Distribution).one()
            self.assertEqual(dist.prof.name, "Unknown Instructor")
            self.assertEqual([(term_dist.term, term_dist.students) for term_dist in dist.term_dists], [(1203, 24)])

    def test_grades_under_two_spellings_in_one_term_are_all_kept(self):
        rows = pd.concat([class_rows("Neil McKay", 1239), class_rows("Neil Mckay", 1239)])
        rows["NAME"] = rows["NAME"].map(Process.process_profs(rows["NAME"].unique()))

        Process.process_new_terms(rows)

        with self.Session() as session:
            dist = session.query(Distribution).one()
            self.assertEqual(dist.prof.name, "Neil McKay")
            self.assertEqual([(term_dist.term, term_dist.students) for term_dist in dist.term_dists], [(1239, 24)])
            self.assertEqual(dist.term_dists[0].grades, {"A": 16, "B": 8})


class InterruptedTermTest(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.Session = sessionmaker(bind=engine, autoflush=False)
        patcher = patch("src.generation.process.Session", self.Session)
        patcher.start()
        self.addCleanup(patcher.stop)

        self.rows = pd.concat([class_rows(name, 1263) for name in ["Ada Ames", "Bo Berg", "Cy Cole"]])
        self.rows["NAME"] = self.rows["NAME"].map(Process.process_profs(self.rows["NAME"].unique()))

    def stored(self):
        with self.Session() as session:
            class_dist = session.query(ClassDistribution).one_or_none()
            students = {dist.prof.name: term_dist.students for dist in session.query(Distribution) for term_dist in dist.term_dists}
            return students, class_dist and class_dist.total_students

    def test_a_term_cut_short_by_a_stopped_run_is_loaded_by_the_next_run(self):
        process_dist = Process.process_dist

        def stop_at_the_third_class(class_rows, *args):
            if class_rows["NAME"].iloc[0] == "Cy Cole":
                raise KeyboardInterrupt
            process_dist(class_rows, *args)

        with patch.object(Process, "process_dist", stop_at_the_third_class), self.assertRaises(KeyboardInterrupt):
            Process.process_new_terms(self.rows)
        Process.process_new_terms(self.rows)

        self.assertEqual(self.stored(), ({"Ada Ames": 12, "Bo Berg": 12, "Cy Cole": 12}, 36))

    def test_a_term_already_loaded_is_not_counted_twice(self):
        Process.process_new_terms(self.rows)
        Process.process_new_terms(self.rows)

        self.assertEqual(self.stored(), ({"Ada Ames": 12, "Bo Berg": 12, "Cy Cole": 12}, 36))


class OverlappingImportTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        engine = create_engine(f"sqlite:///{folder.name}/grades.db")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.Session = sessionmaker(bind=engine, autoflush=False)
        patcher = patch("src.generation.process.Session", self.Session)
        patcher.start()
        self.addCleanup(patcher.stop)

        with self.Session() as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="DAKO", dept_name="Dakota"))
            session.commit()
        self.rows = pd.concat([class_rows(name, 1263) for name in ["Ada Ames", "Bo Berg"]])
        self.rows["NAME"] = self.rows["NAME"].map(Process.process_profs(self.rows["NAME"].unique()))

    def test_a_term_being_loaded_by_another_import_is_not_stored_twice(self):
        process_dist = Process.process_dist
        second_import = threading.Thread(target=Process.process_new_terms, args=(self.rows,))

        def start_a_second_import_midway(class_rows, *args):
            process_dist(class_rows, *args)
            if not second_import.ident:
                second_import.start()
                time.sleep(0.5)

        with patch.object(Process, "process_dist", start_a_second_import_midway):
            Process.process_new_terms(self.rows)
            second_import.join()

        with self.Session() as session:
            self.assertEqual(session.query(ClassDistribution).one().total_students, 24)
            self.assertEqual(session.query(TermDistribution).count(), 2)


class DepartmentTest(unittest.TestCase):
    def test_the_morris_departments_in_the_source_files_are_imported(self):
        engine = create_engine("sqlite://", poolclass=StaticPool)
        Base.metadata.create_all(engine)
        Session = sessionmaker(bind=engine, autoflush=False)

        with patch("src.generation.process.Session", Session):
            Process.process_dept(("UMNMO", "DNCE"))
            Process.process_dept(("UMNMO", "GER"))

        with Session() as session:
            names = {dept.dept_abbr: dept.dept_name for dept in session.query(DepartmentDistribution)}
        self.assertEqual(names, {"DNCE": "Dance", "GER": "German"})


class SmallSectionsTest(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.Session = sessionmaker(bind=engine, autoflush=False)
        patcher = patch("src.generation.process.Session", self.Session)
        patcher.start()
        self.addCleanup(patcher.stop)

        with self.Session() as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="DAKO", dept_name="Dakota"))
            session.add(ClassDistribution(id=1, campus="UMNTC", dept_abbr="DAKO", course_num="3123", class_desc="Intermediate Dakota", total_students=12, total_grades={"A": 12}))
            session.add(Professor(id=1, name="Ella Deloria"))
            session.commit()

    @staticmethod
    def sections(*rows):
        columns = ["TERM", "CAMPUS", "SUBJECT", "CATALOG_NBR", "DESCR", "CLASS_HDCNT", "NAME", "INTERNET_ID"]
        return pd.DataFrame([dict(zip(columns, (term, "UMNTC", "DAKO", number, f"Dakota {number}", students, name, x500))) for term, number, students, name, x500 in rows])

    @staticmethod
    def grades(*rows):
        return pd.DataFrame(rows, columns=["NAME", "INTERNET_ID"])

    @staticmethod
    def load(sections, grades):
        Process.process_small_sections(sections)
        Process.link_small_sections(grades)

    def stored(self):
        with self.Session() as session:
            return [
                (row.term, row.class_id, row.instructor, row.x500, row.professor_id, row.sections, row.students)
                for row in session.query(SmallSectionTerm).order_by(SmallSectionTerm.term, SmallSectionTerm.id)
            ]

    def test_the_sections_of_one_instructor_in_one_term_are_one_row(self):
        self.load(
            self.sections(
                (1259, "3123", 6, "Ella Deloria", "delor001"),
                (1259, "3123", 7, "ELLA DELORIA", "delor001"),
                (1259, "3123", 2, "Unknown Instructor", None),
                (1253, "3123", 9, "Ella Deloria", "delor001"),
            ),
            self.grades(("Ella Deloria", "delor001")),
        )

        self.assertEqual(self.stored(), [
            (1253, 1, "Ella Deloria", "delor001", 1, 1, 9),
            (1259, 1, "Unknown Instructor", None, None, 1, 2),
            (1259, 1, "Ella Deloria", "delor001", 1, 2, 13),
        ])

    def test_a_professor_is_linked_only_when_graded_under_the_same_x500(self):
        cases = {
            "graded under the same x500": ([("Ella Deloria", "delor001")], 1),
            "graded under another x500": ([("Ella Deloria", "delor999")], None),
            "graded under two x500s": ([("Ella Deloria", "delor001"), ("Ella Deloria", "delor999")], None),
            "graded without an x500": ([("Ella Deloria", None)], None),
            "not graded": ([], None),
        }
        for term, (case, (graded, professor_id)) in enumerate(cases.items(), start=1):
            with self.subTest(case):
                self.load(self.sections((term, "3123", 6, "Ella Deloria", "delor001")), self.grades(*graded))

                self.assertEqual(self.stored()[-1], (term, 1, "Ella Deloria", "delor001", professor_id, 1, 6))

    def test_a_changed_name_is_linked_by_x500_and_keeps_the_name_the_registrar_lists(self):
        self.load(self.sections((1259, "3123", 6, "Ella Cara Deloria", "delor001")), self.grades(("Ella Deloria", "delor001")))

        self.assertEqual(self.stored(), [(1259, 1, "Ella Cara Deloria", "delor001", 1, 1, 6)])

    def test_a_changed_name_goes_to_the_professor_of_that_name_once_graded(self):
        sections = self.sections((1259, "3123", 6, "Ella Cara Deloria", "delor001"))
        self.load(sections, self.grades(("Ella Deloria", "delor001")))
        with self.Session() as session:
            session.add(Professor(id=2, name="Ella Cara Deloria"))
            session.commit()

        self.load(sections, self.grades(("Ella Deloria", "delor001"), ("Ella Cara Deloria", "delor001")))

        self.assertEqual(self.stored(), [(1259, 1, "Ella Cara Deloria", "delor001", 2, 1, 6)])

    def test_a_changed_name_is_unlinked_once_two_other_professors_are_graded_under_its_x500(self):
        sections = self.sections((1259, "3123", 6, "Ella Cara Deloria", "delor001"))
        self.load(sections, self.grades(("Ella Deloria", "delor001")))
        with self.Session() as session:
            session.add(Professor(id=2, name="Ellie Deloria"))
            session.commit()

        self.load(sections, self.grades(("Ella Deloria", "delor001"), ("Ellie Deloria", "delor001")))

        self.assertEqual(self.stored(), [(1259, 1, "Ella Cara Deloria", "delor001", None, 1, 6)])

    def test_one_person_stored_under_two_spellings_is_linked_by_the_spelling_used(self):
        with self.Session() as session:
            session.add(Professor(id=2, name="Ellie Deloria"))
            session.commit()
        grades = self.grades(("Ella Deloria", "delor001"), ("Ellie Deloria", "delor001"))

        self.load(
            self.sections((1253, "3123", 6, "Ellie Deloria", "delor001"), (1259, "3123", 6, "E Deloria", "delor001")), grades
        )

        self.assertEqual(self.stored(), [
            (1253, 1, "Ellie Deloria", "delor001", 2, 1, 6),
            (1259, 1, "E Deloria", "delor001", None, 1, 6),
        ])

    def test_a_stored_row_is_linked_once_its_instructor_is_graded(self):
        sections = self.sections((1259, "3123", 6, "Ella Deloria", "delor001"))
        self.load(sections, self.grades())

        self.load(sections, self.grades(("Ella Deloria", "delor001")))

        self.assertEqual(self.stored(), [(1259, 1, "Ella Deloria", "delor001", 1, 1, 6)])

    def test_a_stored_row_is_unlinked_once_its_professor_is_graded_under_a_second_x500(self):
        sections = self.sections((1259, "3123", 6, "Ella Deloria", "delor001"))
        self.load(sections, self.grades(("Ella Deloria", "delor001")))

        self.load(sections, self.grades(("Ella Deloria", "delor001"), ("Ella Deloria", "delor002")))

        self.assertEqual(self.stored(), [(1259, 1, "Ella Deloria", "delor001", None, 1, 6)])

    def test_the_stored_rows_of_other_terms_are_unlinked_too(self):
        earlier = self.sections((1253, "3123", 6, "Ella Deloria", "delor001"))
        self.load(earlier, self.grades(("Ella Deloria", "delor001")))

        self.load(
            self.sections((1259, "3123", 4, "Ella Deloria", "delor002")),
            self.grades(("Ella Deloria", "delor001"), ("Ella Deloria", "delor002")),
        )

        self.assertEqual(self.stored(), [
            (1253, 1, "Ella Deloria", "delor001", None, 1, 6),
            (1259, 1, "Ella Deloria", "delor002", None, 1, 4),
        ])

    def test_an_instructor_without_an_x500_is_not_linked(self):
        self.load(self.sections((1259, "3123", 6, "Ella Deloria", None)), self.grades(("Ella Deloria", "delor001")))

        self.assertEqual(self.stored(), [(1259, 1, "Ella Deloria", None, None, 1, 6)])

    def test_two_people_with_one_name_are_two_rows(self):
        self.load(
            self.sections((1259, "3123", 6, "Ella Deloria", "delor001"), (1259, "3123", 3, "Ella Deloria", "delor999")),
            self.grades(("Ella Deloria", "delor001")),
        )

        self.assertEqual(self.stored(), [
            (1259, 1, "Ella Deloria", "delor001", 1, 1, 6),
            (1259, 1, "Ella Deloria", "delor999", None, 1, 3),
        ])

    def test_no_professor_is_added(self):
        self.load(self.sections((1259, "3123", 6, "CHARLES EASTMAN", "eastm001")), self.grades())

        self.assertEqual(self.stored(), [(1259, 1, "Charles Eastman", "eastm001", None, 1, 6)])
        with self.Session() as session:
            self.assertEqual([prof.name for prof in session.query(Professor)], ["Ella Deloria"])

    def classes(self):
        with self.Session() as session:
            return [
                (row.id, row.campus, row.dept_abbr, row.course_num, row.class_desc, row.total_students, row.total_grades)
                for row in session.query(ClassDistribution).order_by(ClassDistribution.id)
            ]

    def test_a_class_without_grades_is_stored_with_no_students(self):
        self.load(
            self.sections((1259, "3123", 6, "Ella Deloria", "delor001"), (1259, "8994", 1, "Charles Eastman", "eastm001")),
            self.grades(),
        )

        self.assertEqual(self.classes(), [
            (1, "UMNTC", "DAKO", "3123", "Intermediate Dakota", 12, {"A": 12}),
            (2, "UMNTC", "DAKO", "8994", "Dakota 8994", 0, {}),
        ])
        self.assertEqual(self.stored(), [
            (1259, 1, "Ella Deloria", "delor001", None, 1, 6),
            (1259, 2, "Charles Eastman", "eastm001", None, 1, 1),
        ])

    def test_a_class_without_grades_is_stored_once_and_titled_as_in_its_latest_term(self):
        sections = self.sections(
            (1259, "8994", 1, "Charles Eastman", "eastm001"),
            (1253, "8994", 2, "Charles Eastman", "eastm001"),
        )
        sections["DESCR"] = ["Directed Research", "Directed Rsrch"]

        self.load(sections, self.grades())
        self.load(sections, self.grades())

        self.assertEqual(self.classes()[1:], [(2, "UMNTC", "DAKO", "8994", "Directed Research", 0, {})])
        self.assertEqual(self.stored(), [
            (1253, 2, "Charles Eastman", "eastm001", None, 1, 2),
            (1259, 2, "Charles Eastman", "eastm001", None, 1, 1),
        ])

    def test_a_class_without_grades_takes_the_title_of_a_later_term_and_keeps_it_from_an_earlier_one(self):
        def titled(term, title):
            sections = self.sections((term, "8994", 1, "Charles Eastman", "eastm001"))
            sections["DESCR"] = title
            return sections

        self.load(titled(1253, "Directed Rsrch"), self.grades())
        self.load(titled(1259, "Directed Research"), self.grades())
        self.assertEqual(self.classes()[1][4], "Directed Research")

        self.load(titled(1249, "Dir Rsrch"), self.grades())
        self.assertEqual(self.classes()[1][4], "Directed Research")
        # The catalog may have spelled the title out since: the terms the class has stored do not title it again.
        with self.Session() as session, session.begin():
            session.get(ClassDistribution, self.classes()[1][0]).class_desc = "Directed Research in Dakota"
        self.load(titled(1259, "Directed Research"), self.grades())
        self.assertEqual(self.classes()[1][4], "Directed Research in Dakota")
        # A later term that is not stored does not title it either.
        with self.assertRaises(ValueError):
            self.load(titled(1263, "Dir Research").assign(CLASS_HDCNT="few"), self.grades())
        self.assertEqual(self.classes()[1][4], "Directed Research in Dakota")
        # A later term does not shorten the title the catalog has spelled out.
        with self.Session() as session, session.begin():
            session.get(ClassDistribution, self.classes()[1][0]).onestop = "https://catalog.example/courses/8994"
        self.load(titled(1263, "Dir Research"), self.grades())
        self.assertEqual(self.classes()[1][4], "Directed Research in Dakota")
        # A class with grades keeps the title of its grades.
        self.load(titled(1263, "Directed Research").assign(CATALOG_NBR="3123"), self.grades())
        self.assertEqual(self.classes()[0][4], "Intermediate Dakota")

    def test_a_class_of_a_department_that_is_not_stored_is_stored_with_its_department(self):
        sections = self.sections((1259, "8994", 1, "Charles Eastman", "eastm001"))
        named = sections.assign(SUBJECT="OJIB")
        # No department of this code is in `dept_mapping`.
        unnamed = sections.assign(SUBJECT="ZZZZ")

        self.load(pd.concat([named, unnamed]), self.grades())
        self.load(pd.concat([named, unnamed]), self.grades())

        with self.Session() as session:
            names = {
                dept.dept_abbr: dept.dept_name
                for dept in session.query(DepartmentDistribution).filter(DepartmentDistribution.dept_abbr != "DAKO")
            }
        self.assertEqual(names, {"OJIB": dept_mapping["UMNTC"]["OJIB"], "ZZZZ": "ZZZZ"})
        self.assertEqual(sorted(row[2:4] for row in self.classes()[1:]), [("OJIB", "8994"), ("ZZZZ", "8994")])
        self.assertEqual(len(self.stored()), 2)

    def test_a_department_stored_under_its_code_takes_its_name_when_the_import_has_one(self):
        self.load(self.sections((1259, "8994", 1, "Charles Eastman", "eastm001")).assign(SUBJECT="ZZZZ"), self.grades())

        with patch("src.generation.process.Session", self.Session):
            with self.assertRaises(ValueError):
                Process.process_dept(("UMNTC", "ZZZZ"))
            with patch.dict(dept_mapping["UMNTC"], {"ZZZZ": "Sleep Studies"}):
                Process.process_dept(("UMNTC", "ZZZZ"))

        with self.Session() as session:
            self.assertEqual(session.get(DepartmentDistribution, ("UMNTC", "ZZZZ")).dept_name, "Sleep Studies")

    def test_a_department_stored_under_its_code_takes_its_name_when_its_small_sections_are_loaded_again(self):
        sections = self.sections((1259, "8994", 1, "Charles Eastman", "eastm001")).assign(SUBJECT="ZZZZ")
        self.load(sections, self.grades())
        with patch.dict(dept_mapping["UMNTC"], {"ZZZZ": "Sleep Studies"}):
            self.load(sections, self.grades())

        with self.Session() as session:
            self.assertEqual(session.get(DepartmentDistribution, ("UMNTC", "ZZZZ")).dept_name, "Sleep Studies")

    def test_the_first_grades_of_a_class_are_added_to_the_class_its_small_sections_stored_and_title_it(self):
        self.load(self.sections((1253, "8994", 1, "Ella Deloria", "delor001")), self.grades())
        grades = pd.DataFrame([{
            "TERM": 1259, "CAMPUS": "UMNTC", "SUBJECT": "DAKO", "CATALOG_NBR": "8994", "DESCR": "Dakota Research",
            "NAME": "Ella Deloria", "CRSE_GRADE_OFF": "A", "GRADE_HDCNT": 11,
        }])

        with self.Session() as session:
            Process.process_dist(grades, session)
            session.commit()

        self.assertEqual(self.classes()[1:], [(2, "UMNTC", "DAKO", "8994", "Dakota Research", 11, {"A": 11})])
        self.assertEqual(self.stored(), [(1253, 2, "Ella Deloria", "delor001", None, 1, 1)])


class LibedNamesTest(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.Session = sessionmaker(bind=engine, autoflush=False)
        patcher = patch("src.generation.process.Session", self.Session)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_a_name_added_to_the_mapping_reaches_a_database_that_already_has_libeds(self):
        with self.Session() as session:
            session.add_all([Libed(name="Honors"), Libed(name="Topics Course")])
            session.commit()

        Process.process_libeds()
        Process.process_libeds()

        with self.Session() as session:
            names = [libed.name for libed in session.query(Libed)]
        self.assertEqual(names[:2], ["Honors", "Topics Course"])
        self.assertCountEqual(names, set(libed_mapping.values()))


if __name__ == "__main__":
    unittest.main()
