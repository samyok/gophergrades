import importlib.util
import json
import os
import re
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import pandas as pd
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from db.Models import CATALOG_SLIPS, CORRECTED_TITLES, DOUBLED_FULL_STOPS, LOST_WORDS, REPEATED_LINES, TITLE_SLIPS, Base, ClassDistribution, DepartmentDistribution, Distribution, Libed, Professor, TermDistribution, repair_catalog_slips, repair_lost_words, repair_punctuation
from mapping.retired_catalog_links import retired_catalog_links
from mapping.mappings import dept_mapping, libed_mapping, professor_name_corrections, professor_name_variants, srt_retired_subject_codes
from src.generation.process import Process
from src.srt.srt import CARD_SCORES, SCORES, SRT

VERSIONS = Path(__file__).parent.parent / "alembic" / "versions"
SHIPPED_DATABASE = Path(__file__).parent.parent.parent / "ProcessedData.db"
SRT_DATA = Path(__file__).parent.parent / "SRT_DATA" / "main.csv"


def load_migration(filename):
    spec = importlib.util.spec_from_file_location(Path(filename).stem, VERSIONS / filename)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    return migration


def upgrade(engine, filename):
    migration = load_migration(filename)
    with engine.begin() as connection, Operations.context(MigrationContext.configure(connection)):
        migration.upgrade()


class MergeProfessorsSplitByLetterCaseTest(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)

        def taught(class_dist, terms):
            return Distribution(
                classdist=class_dist,
                term_dists=[TermDistribution(term=term, students=sum(grades.values()), grades=grades) for term, grades in terms.items()],
            )

        def new_class(course_num):
            return ClassDistribution(campus="UMNTC", dept_abbr="BIOC", course_num=course_num, class_desc="Biochemistry", total_students=0, total_grades={})

        with Session(self.engine) as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="BIOC", dept_name="Biochemistry"))
            shared, only_first, only_second = new_class("1010"), new_class("2011"), new_class("5002")
            session.add_all(
                [
                    Professor(
                        id=1,
                        name="David Laporte",
                        RMP_score=0.0,
                        RMP_diff=0.0,
                        RMP_link="https://www.ratemyprofessors.com/professor/1",
                        dists=[taught(shared, {1183: {"A": 10, "B": 5}, 1193: {"A": 7}}), taught(only_first, {1179: {"A": 3}})],
                    ),
                    Professor(
                        id=2,
                        name="David LaPorte",
                        RMP_score=2.7,
                        RMP_diff=4.2,
                        RMP_link="https://www.ratemyprofessors.com/professor/2",
                        dists=[taught(shared, {1193: {"A": 1, "F": 2}, 1203: {"B": 9}}), taught(only_second, {1203: {"A": 21}})],
                    ),
                    Professor(id=3, name="YITING LI", dists=[taught(only_first, {1259: {"A": 50}})]),
                    Professor(id=4, name="Yiting Li"),
                    Professor(id=5, name="David Laport", dists=[taught(shared, {1183: {"C": 4}})]),
                ]
            )
            session.commit()

    def test_spellings_become_one_professor_with_every_term(self):
        upgrade(self.engine, "a94c1e6d2f80_merge_professors_split_by_letter_case.py")

        with Session(self.engine) as session:
            professors = {
                prof.id: (
                    prof.name,
                    prof.RMP_score,
                    prof.RMP_link,
                    {
                        dist.classdist.course_num: {term_dist.term: (term_dist.students, term_dist.grades) for term_dist in dist.term_dists}
                        for dist in prof.dists
                    },
                )
                for prof in session.query(Professor)
            }
            self.assertEqual(
                professors,
                {
                    1: (
                        "David LaPorte",
                        2.7,
                        "https://www.ratemyprofessors.com/professor/2",
                        {
                            "1010": {1183: (15, {"A": 10, "B": 5}), 1193: (10, {"A": 8, "F": 2}), 1203: (9, {"B": 9})},
                            "2011": {1179: (3, {"A": 3})},
                            "5002": {1203: (21, {"A": 21})},
                        },
                    ),
                    3: ("Yiting Li", None, None, {"2011": {1259: (50, {"A": 50})}}),
                    5: ("David Laport", None, None, {"1010": {1183: (4, {"C": 4})}}),
                },
            )
            self.assertEqual(session.query(Distribution).count(), 5)
            self.assertEqual(session.query(TermDistribution).count(), 7)


class RepairClassPunctuationTest(unittest.TestCase):
    def test_broken_punctuation_is_repaired_and_other_text_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        classes = {
            ("GCC", "3010"): ("Global Climate Challenge \x96 Creating Change", None),
            ("GDBA", "7203"): ("Global Business", "China\x92s economy is the world\x92s second largest."),
            ("CMBA", "5812"): ("Managing Orgs", "the complexity&#32;of orgs"),
            ("POL", "4495"): ("Politics of Family", "working mothers, \u00e2\u00bf\u00bfchildfree\u00e2\u00bf\x9d advocates."),
            ("AHS", "1602"): ("Health Careers", "dentistry - a dental clinic\u00e2\x80\u00a6) You will"),
            ("HIST", "3514"): ("Water and Oil", "the far\u00e2\x80'reaching impacts"),
            ("CHIC", "1112"): ("Chicana/o/x Studies", "part of the Am\ufffdricas."),
            # The same damage as the catalog serves it now, in case an import ran before this migration.
            ("CHIC", "1112H"): ("Chicana/o/x Studies", "part of the Am?ricas."),
            ("SPAN", "1001"): ("Beginning Spanish \u2013 Caf\u00e9", "R&D in the Am\u00e9ricas:\n\u2022 \u201cquotes\u201d"),
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": title, "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), (title, desc) in classes.items()
                ],
            )

        upgrade(engine, "d5f2a8c41e67_repair_class_punctuation.py")

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): (c.class_desc, c.onestop_desc) for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                ("GCC", "3010"): ("Global Climate Challenge \u2013 Creating Change", None),
                ("GDBA", "7203"): ("Global Business", "China\u2019s economy is the world\u2019s second largest."),
                ("CMBA", "5812"): ("Managing Orgs", "the complexity of orgs"),
                ("POL", "4495"): ("Politics of Family", "working mothers, \u201cchildfree\u201d advocates."),
                ("AHS", "1602"): ("Health Careers", "dentistry - a dental clinic\u2026) You will"),
                ("HIST", "3514"): ("Water and Oil", "the far-reaching impacts"),
                ("CHIC", "1112"): ("Chicana/o/x Studies", "part of the Am\u00e9ricas."),
                ("CHIC", "1112H"): ("Chicana/o/x Studies", "part of the Am\u00e9ricas."),
                ("SPAN", "1001"): classes[("SPAN", "1001")],
            },
        )


class RepairQuestionMarkPunctuationTest(unittest.TestCase):
    def test_lost_punctuation_is_repaired_and_real_question_marks_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        classes = {
            ("FINA", "6111"): ("Financing over a Firm?s Lifecycle", "Capital over a firm?s life; it isn?t fixed."),
            ("PE", "1007"): ("Beginning Swimming", "Students show what they?ve learned and you?ll improve."),
            ("ANAT", "1905"): ("The Talking Dead ? Using the human body as forensic evidence", None),
            ("PA", "5933"): ("Survey Methods", "Topics:\n? Basic pitfalls ? names, definitions\n?\tSampling"),
            ("BIOL", "5701"): ("Science Communication", "for the nonpro?t sector"),
            ("ARTH", "5576"): ("Folk, Self-Taught, Visionary, Na?ve: Outsiders in American Art", "the history of Al-Andal?s"),
            ("FREN", "3015"): ("Advanced French", "Voil?, une bi?re"),
            ("BIOL", "1012"): ("Human Biology", "About ? of the course grade is exams ? the rest ?  labs."),
            ("PUBH", "3202"): ("What is Public Health?", "Who is to blame?\nWhy? Can we fix it?"),
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": title, "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), (title, desc) in classes.items()
                ],
            )

        upgrade(engine, "e8c13f7a2b90_repair_question_mark_punctuation.py")

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): (c.class_desc, c.onestop_desc) for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                ("FINA", "6111"): ("Financing over a Firm\u2019s Lifecycle", "Capital over a firm\u2019s life; it isn\u2019t fixed."),
                ("PE", "1007"): ("Beginning Swimming", "Students show what they\u2019ve learned and you\u2019ll improve."),
                ("ANAT", "1905"): ("The Talking Dead \u2013 Using the human body as forensic evidence", None),
                ("PA", "5933"): ("Survey Methods", "Topics:\n\u2022 Basic pitfalls \u2013 names, definitions\n\u2022\tSampling"),
                ("BIOL", "5701"): ("Science Communication", "for the nonprofit sector"),
                ("ARTH", "5576"): ("Folk, Self-Taught, Visionary, Na\u00efve: Outsiders in American Art", "the history of Al-Andal\u00fas"),
                ("FREN", "3015"): classes[("FREN", "3015")],
                ("BIOL", "1012"): ("Human Biology", "About ? of the course grade is exams \u2013 the rest \u2013  labs."),
                ("PUBH", "3202"): classes[("PUBH", "3202")],
            },
        )


class RepairPairedQuestionMarkQuotesTest(unittest.TestCase):
    def test_paired_question_marks_become_quotation_marks_and_other_question_marks_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        classes = {
            ("HIST", "1911"): ("Drugs in the Americas", "the effects of the ?drug war? on populations"),
            ("HIST", "3436"): ("Africa", "famines, ?tribalism,? failed states in the ?Dark Continent.?  This course"),
            ("KIN", "3131W"): ("Sport History", "What constitutes a ?level playing field? and is it possible?"),
            ("AMIN", "3312"): ("American Indian Environmental Issues", "the Dakota peoples, Oceti ?akowi?, and Ojibwe"),
            ("AHS", "3003"): ("Global Health", "The French believe in ?galit?, which means equality"),
            ("HSEM", "3414H"): ("Merchants of Death?", "what might be called ?merchants of life"),
            ("PUBH", "3202"): ("What is Public Health?", "Who is to blame?\nWhy? Can we fix it?"),
            ("BIOL", "1012"): ("Human Biology", "Lastly, in ?How does an individual develop from a single cell?, we will examine"),
            ("STAT", "3011"): ("Statistics", None),
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": title, "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), (title, desc) in classes.items()
                ],
            )

        upgrade(engine, "c9d27e5a4f18_repair_paired_question_mark_quotes.py")

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): (c.class_desc, c.onestop_desc) for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                ("HIST", "1911"): ("Drugs in the Americas", "the effects of the \u201cdrug war\u201d on populations"),
                ("HIST", "3436"): ("Africa", "famines, \u201ctribalism,\u201d failed states in the \u201cDark Continent.\u201d  This course"),
                ("KIN", "3131W"): ("Sport History", "What constitutes a \u201clevel playing field\u201d and is it possible?"),
                ("AMIN", "3312"): ("American Indian Environmental Issues", "the Dakota peoples, Oceti \u0160akowi\u014b, and Ojibwe"),
                ("AHS", "3003"): ("Global Health", "The French believe in \u00e9galit\u00e9, which means equality"),
                ("HSEM", "3414H"): classes[("HSEM", "3414H")],
                ("PUBH", "3202"): classes[("PUBH", "3202")],
                ("BIOL", "1012"): classes[("BIOL", "1012")],
                ("STAT", "3011"): classes[("STAT", "3011")],
            },
        )


class RepairLostLettersAndDashesTest(unittest.TestCase):
    def test_listed_words_get_their_lost_letter_or_dash_back_and_other_question_marks_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        classes = {
            ("FREN", "1003"): ("Intermediate French I", "le troisi?me semestre de fran?ais"),
            ("FRIT", "1912W"): ("Victor Hugo's Les Mis?rables from 1862 to Today", "a telenovela from Mexico?and of course"),
            ("RELS", "3704"): ("Exploring the Quran", "the Qur?an\u2019s revelation and Qur?anic interpretation"),
            ("SPPT", "3601"): ("Race in Latin America", "the ideals of ?la raza c?smica? (Jos? Vasconcelos, in Mexico)"),
            ("IDSC", "4210"): ("Interactive Data Visualization", "hands?on experience with state?of?the?art tools"),
            ("PE", "1044"): ("Self-Defense", "defuse, and?if necessary?physically react"),
            ("PE", "1262"): ("Marathon Training", "to reach 6?8 mile runs"),
            ("SW", "3601"): ("Social Work", "But, do we do nothing?In this course"),
            ("MUS", "4502"): ("Keyboard Skills", "the late Baroque period (approximately 1700?1750)"),
            ("PUBH", "3202"): ("What is Public Health?", "Who is to blame?\nWhy? Can we fix it?"),
            ("STAT", "3011"): ("Statistics", None),
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": title, "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), (title, desc) in classes.items()
                ],
            )

        upgrade(engine, "d4b8e2f61a37_repair_lost_letters_and_dashes.py")

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): (c.class_desc, c.onestop_desc) for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                ("FREN", "1003"): ("Intermediate French I", "le troisi\u00e8me semestre de fran\u00e7ais"),
                ("FRIT", "1912W"): ("Victor Hugo's Les Mis\u00e9rables from 1862 to Today", "a telenovela from Mexico?and of course"),
                ("RELS", "3704"): ("Exploring the Quran", "the Qur\u2019an\u2019s revelation and Qur\u2019anic interpretation"),
                ("SPPT", "3601"): ("Race in Latin America", "the ideals of \u201cla raza c\u00f3smica\u201d (Jos\u00e9 Vasconcelos, in Mexico)"),
                ("IDSC", "4210"): ("Interactive Data Visualization", "hands-on experience with state-of-the-art tools"),
                ("PE", "1044"): ("Self-Defense", "defuse, and\u2014if necessary\u2014physically react"),
                ("PE", "1262"): ("Marathon Training", "to reach 6\u20138 mile runs"),
                ("SW", "3601"): classes[("SW", "3601")],
                ("MUS", "4502"): classes[("MUS", "4502")],
                ("PUBH", "3202"): classes[("PUBH", "3202")],
                ("STAT", "3011"): classes[("STAT", "3011")],
            },
        )


class RepairPluralPossessivesTest(unittest.TestCase):
    def test_listed_plural_possessives_get_their_apostrophe_and_other_question_marks_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        classes = {
            ("SCO", "3001"): ("Sustainable Supply Chain and Operations", "to convert inputs into the firms? primary products"),
            ("CSPH", "5708"): ("Mind-Body Science", "support their clients? or patients? journeys toward healing"),
            ("CNRC", "1203"): ("Jesus in History", "We will build students? understanding of the writings"),
            ("POL", "3786"): ("Media and Politics", "in support of politicians? efforts to win"),
            ("PUBH", "3202"): ("What is Public Health?", "Who helps clients? or do they help themselves?"),
            ("STAT", "3011"): ("Statistics", None),
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": title, "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), (title, desc) in classes.items()
                ],
            )

        upgrade(engine, "b3e7a1d94c62_repair_plural_possessives.py")

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): (c.class_desc, c.onestop_desc) for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                **classes,
                ("SCO", "3001"): ("Sustainable Supply Chain and Operations", "to convert inputs into the firms\u2019 primary products"),
                ("CSPH", "5708"): ("Mind-Body Science", "support their clients\u2019 or patients\u2019 journeys toward healing"),
            },
        )


class RepairRemainingLostCharactersTest(unittest.TestCase):
    def test_listed_characters_are_restored_and_other_question_marks_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        yoga = "course in a sequence of three (3) courses in the University of Minnesota Yoga Teachers? Education & Training Sequence. Students who complete the three courses A-F or S/N may be qualified"
        classes = {
            ("BIOL", "1012"): ("Human Biology", "About ? of the course grade will be based on exams."),
            ("MGMT", "4035"): ("Mergers and Acquisitions", "to evaluate firms? M&A choices"),
            ("INET", "4041"): ("Networking", "the latest Cisco? Certified Network Associate (CCNA?) exam"),
            ("BA", "2021"): ("Internship", "credit was received for BA 3000.?)\n\nprereq: Carlson"),
            ("WRIT", "1001"): ("Technical Communication", "They explain things!?Technical communicators use various means.? Students will"),
            ("CSPH", "4311"): ("Yoga I", f"This course is the first {yoga} to register"),
            ("CSPH", "5322"): ("Yoga Anatomy", f"This course is the first {yoga}  to register"),
            ("CSCL", "3212W"): ("Documentary Cinema", "to explore students? relations as viewers"),
            ("STAT", "3021"): ("Statistics", "About ? of the final grade is homework. Is this BA 3000?"),
            ("STAT", "3011"): ("Statistics", None),
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": title, "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), (title, desc) in classes.items()
                ],
            )

        upgrade(engine, "c5f2e8a37d41_repair_remaining_lost_characters.py")

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): (c.class_desc, c.onestop_desc) for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                **classes,
                ("BIOL", "1012"): ("Human Biology", "About \u2153 of the course grade will be based on exams."),
                ("MGMT", "4035"): ("Mergers and Acquisitions", "to evaluate firms\u2019 M&A choices"),
                ("INET", "4041"): ("Networking", "the latest Cisco\u00ae Certified Network Associate (CCNA\u00ae) exam"),
                ("BA", "2021"): ("Internship", "credit was received for BA 3000.\u00a0)\n\nprereq: Carlson"),
                ("WRIT", "1001"): ("Technical Communication", "They explain things!\u2029Technical communicators use various means.\u2029 Students will"),
                ("CSPH", "4311"): ("Yoga I", f"This course is the first {yoga.replace('?', chr(0x2019))} to register"),
            },
        )


class SeparateRunTogetherSentencesTest(unittest.TestCase):
    def test_listed_sentences_are_separated_and_other_full_stops_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        classes = {
            ("ENGL", "3007"): ("Shakespeare", "disability, and class.English majors/minors must take this course A-F."),
            ("CHIC", "1915"): ("Freshman Seminar", "in U.S. society?Understanding that the process is contested?Indeed, scholars ask about U.S. society?Indeed, a number do."),
            ("PHAR", "3800"): ("Pharmacotherapy", "quizzes and exams.This is a completely online course. Contact phar3800@umn.edu or 612-624-7976.Prereq: Anatomy"),
            ("GEOG", "1913"): ("Freshman Seminar", "coming to terms with climate changes.The solutions will be threefold."),
            ("AST", "1045"): ("Astronomy", "credit already received for AST 1040.Students who are science majors should take AST 1045."),
            ("MGMT", "4018"): ("Nonprofit Consulting", "the nonprofit field.They study the best practices"),
            ("PUBH", "7485"): ("Methods", "PubH 8485 is appropriate for Ph.D students. See z.umn.edu/Methods.This or page 3.5.The U.S.Congress"),
            ("STAT", "3011"): ("Statistics", None),
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": title, "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), (title, desc) in classes.items()
                ],
            )

        upgrade(engine, "a6d3f9b25c84_separate_run_together_sentences.py")

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): (c.class_desc, c.onestop_desc) for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                **classes,
                ("ENGL", "3007"): ("Shakespeare", "disability, and class. English majors/minors must take this course A-F."),
                ("CHIC", "1915"): ("Freshman Seminar", "in U.S. society? Understanding that the process is contested?Indeed, scholars ask about U.S. society?\n\nIndeed, a number do."),
                ("PHAR", "3800"): ("Pharmacotherapy", "quizzes and exams.\n\nThis is a completely online course. Contact phar3800@umn.edu or 612-624-7976.\n\nPrereq: Anatomy"),
                ("GEOG", "1913"): ("Freshman Seminar", "coming to terms with climate changes.\nThe solutions will be threefold."),
                ("AST", "1045"): ("Astronomy", "credit already received for AST 1040. Students who are science majors should take AST 1045."),
            },
        )
        self.assertEqual({desc: repair_punctuation(desc) for _, desc in stored.values() if desc}, {desc: desc for _, desc in stored.values() if desc})


class RepairCooperativesDashTest(unittest.TestCase):
    def test_the_listed_dash_is_restored_and_other_question_marks_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        classes = {
            ("LAW", "6807"): ("Cooperatives", "debate the merits\u2014both economic and social?f coops as a business form."),
            ("DES", "3151"): ("Italian Design Studio", "Designing the material world?whether apparel or interior design?invites a fusion"),
            ("SOC", "1001"): ("Sociology", "Is it social?forces shape us. Is it social?f"),
            ("SOC", "1002"): ("Sociology", None),
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": title, "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), (title, desc) in classes.items()
                ],
            )

        upgrade(engine, "d7a3f1c85e29_repair_cooperatives_dash.py")

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): (c.class_desc, c.onestop_desc) for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                **classes,
                ("LAW", "6807"): ("Cooperatives", "debate the merits\u2014both economic and social\u2014f coops as a business form."),
            },
        )


class RepairRepeatedWordsAndStraySpacesTest(unittest.TestCase):
    def test_listed_slips_are_repaired_and_meant_repetitions_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        classes = {
            ("GEOG", "3401"): ("Weather and Climate", "fronts, cyclonic storms, and the the distribution and classification of climates."),
            ("APEC", "8213"): ("Econometric Analysis II", "non-random data samples.  It show show these nonlinear models can be used"),
            ("GCC", "3025"): ("Seeking the Good Life", "both what it says about about human and natural systems"),
            ("MUS", "1152"): ("Piano: Class Lessons II", "for information regarding placement .\n\nprereq: MUS 1151 "),
            ("ENGW", "3102W"): ("Fiction Writing", "prereq: [EngW 1101 , 1101W, 1102]"),
            ("EPSY", "5681"): ("Education of Multilingual Learners", "an opportunity to engage in in-depth learning"),
            ("HIST", "2515"): ("Precolonial Africa", "What makes these states states?  What are the social needs"),
            ("FSCN", "5131"): ("Food Quality", "Prereq: Food Science Grad Student\nStudent may select grading basis"),
            ("PHIL", "1001"): ("Logic", "the the syllabus , see below ."),
            ("PHIL", "1002"): ("Ethics", None),
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": title, "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), (title, desc) in classes.items()
                ],
            )

        upgrade(engine, "d7b3e9f24a61_repair_repeated_words_and_stray_spaces.py")

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): (c.class_desc, c.onestop_desc) for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                **classes,
                ("GEOG", "3401"): ("Weather and Climate", "fronts, cyclonic storms, and the distribution and classification of climates."),
                ("APEC", "8213"): ("Econometric Analysis II", "non-random data samples.  It shows how these nonlinear models can be used"),
                ("GCC", "3025"): ("Seeking the Good Life", "both what it says about human and natural systems"),
                ("MUS", "1152"): ("Piano: Class Lessons II", "for information regarding placement.\n\nprereq: MUS 1151 "),
                ("ENGW", "3102W"): ("Fiction Writing", "prereq: [EngW 1101, 1101W, 1102]"),
            },
        )

    def test_the_migrations_and_the_importer_repair_the_same_slips(self):
        slips = load_migration("d7b3e9f24a61_repair_repeated_words_and_stray_spaces.py").CATALOG_SLIPS
        commas = load_migration("b8e4a1c63f27_space_commas_in_class_descriptions.py").UNSPACED_COMMAS
        one_offs = load_migration("f3b9d2c84a61_repair_one_off_description_defects.py").CATALOG_SLIPS
        punctuation = load_migration("a4d7c1e95b38_repair_punctuation_slips_in_three_descriptions.py").CATALOG_SLIPS
        self.assertEqual(slips | commas | one_offs | punctuation, CATALOG_SLIPS)


class RepairPunctuationSlipsInThreeDescriptionsTest(unittest.TestCase):
    MIGRATION = "a4d7c1e95b38_repair_punctuation_slips_in_three_descriptions.py"

    def test_listed_slips_are_repaired_and_other_descriptions_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        descriptions = {
            ("MUS", "3021"): "Survey of European and American .art. and .popular. music in the context of those cultures; aural analyses of musical styles and forms.  ",
            ("NSCI", "6110"): "Lectures, reading assignments.\n\nprereq: Credit will not be granted if credit has been received for: : 5110; Dental student",
            ("PUBH", "6535"): "Developing financial statements. Ration analysis. \n.\nprereq: MHA student or instr consent",
            # Left alone: the quotation marks MUS 1021 has, a single colon, a full stop ending a line and one on a line of another class.
            ("MUS", "1021"): 'Survey of European/American "art," "popular" music in context of those cultures.',
            ("ITAL", "1001"): "Credit will not be granted if credit has been received for: FLOR 1001, ITAL 4001",
            ("PUBH", "6541"): "Ratio analysis.\n\nprereq: MHA student or instr consent",
            ("MATH", "1001"): "See the syllabus.\n.\nprereq: 1031",
            ("PHIL", "1002"): None,
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": "Class", "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), desc in descriptions.items()
                ],
            )

        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): c.onestop_desc for c in session.query(ClassDistribution)}
        repaired = {
            **descriptions,
            ("MUS", "3021"): "Survey of European and American \u201cart\u201d and \u201cpopular\u201d music in the context of those cultures; aural analyses of musical styles and forms.  ",
            ("NSCI", "6110"): "Lectures, reading assignments.\n\nprereq: Credit will not be granted if credit has been received for: 5110; Dental student",
            ("PUBH", "6535"): "Developing financial statements. Ration analysis.\n\nprereq: MHA student or instr consent",
        }
        self.assertEqual(stored, repaired)

        # The importer stores the catalog's text the same way, and stores it again unchanged.
        for served, expected in zip(descriptions.values(), repaired.values()):
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)
                self.assertEqual(ClassDistribution(onestop_desc=expected).onestop_desc, expected)

    def test_the_shipped_database_holds_none_of_the_listed_slips(self):
        slips = load_migration(self.MIGRATION).CATALOG_SLIPS
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            descriptions = [description for (description,) in connection.execute("SELECT onestop_desc FROM classdistribution WHERE onestop_desc IS NOT NULL")]
        self.assertEqual([slip for slip in slips if any(slip in description for description in descriptions)], [])


class SpaceCommasInDescriptionsTest(unittest.TestCase):
    MIGRATION = "b8e4a1c63f27_space_commas_in_class_descriptions.py"

    def test_listed_commas_get_the_space_after_them_and_other_commas_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        descriptions = {
            ("CSCI", "5552"): "motion estimation (odometry, inertial,laser scan matching, vision-based)",
            ("AEM", "8442"): "Radio-navigation systems (DME,VOR,ILS). Satellite navigation ysstems (GPS,GLDNASS).",
            ("PA", "5927"): "Grantwriting skills, processes, problem,s and resources for nonprofit organizations.",
            ("PA", "5827"): "a retired diplomat, military officer ,or other experienced volunteer",
            ("GCC", "3010"): "empower a community to take action. prereq:soph,jr,sr",
            ("HIST", "1011"): "more than 10,000 years of \u201chistory,\u201d told",
            ("PHIL", "1002"): None,
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": "Title", "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), desc in descriptions.items()
                ],
            )

        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): c.onestop_desc for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                **descriptions,
                ("CSCI", "5552"): "motion estimation (odometry, inertial, laser scan matching, vision-based)",
                ("AEM", "8442"): "Radio-navigation systems (DME, VOR, ILS). Satellite navigation ysstems (GPS, GLDNASS).",
                ("PA", "5927"): "Grantwriting skills, processes, problems, and resources for nonprofit organizations.",
                ("PA", "5827"): "a retired diplomat, military officer, or other experienced volunteer",
            },
        )


class AddMissingSpacesToClassTitlesTest(unittest.TestCase):
    MIGRATION = "e4c9a7b2d518_add_missing_spaces_to_class_titles.py"

    def test_listed_titles_get_their_space_and_other_titles_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        titles = {
            ("CNES", "1201"): "Bible:Context & Interpretation",
            ("SAFE", "6201"): "Fire Prevention,Emergency Prep",
            ("CNES", "3061"): '"Bread and Circuses:" Spectacles and Mass Culture in Antiquity',
            ("PSY", "1926"): "Our Innovating Minds:Introducing the Cognitive and Brain Sciences of Individual and Group Creativity",
            ("MATH", "1001"): "Excursions in Mathematics",
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [{"dept_abbr": dept, "course_num": num, "class_desc": title, "total_students": 0, "total_grades": {}} for (dept, num), title in titles.items()],
            )

        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): c.class_desc for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                **titles,
                ("CNES", "1201"): "Bible: Context & Interpretation",
                ("SAFE", "6201"): "Fire Prevention, Emergency Prep",
            },
        )

    def test_the_migration_and_the_importer_repair_the_same_titles(self):
        self.assertEqual(load_migration(self.MIGRATION).TITLE_SLIPS, TITLE_SLIPS)

    def test_the_importer_repairs_a_listed_title(self):
        imported = ClassDistribution(class_desc="Honors:Principles of Marketing")
        self.assertEqual(imported.class_desc, "Honors: Principles of Marketing")


class CorrectSixClassTitlesTest(unittest.TestCase):
    MIGRATION = "a2f6c8e41b73_correct_six_class_titles.py"

    def test_listed_titles_are_corrected_and_other_titles_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        titles = {
            ("IBUS", "4325"): "IBUS 4325 - Behavioral Finance",
            ("BLAW", "6158"): "The study of laws affecting private business and publicly-traded companies.",
            ("SEA", "3029"): "Leadership in a Dynamic Envir.",
            ("MADR", "3014"): "Corporate Soc Responsibility",
            ("MADR", "3031"): "Intro Sensation and Perception",
            ("ESCI", "1912"): "Glaciers, Global Warming...",
            ("FINA", "4325"): "Behavioral Finance",
            ("FORS", "3313"): "HIST 3313 Global Surf Culture - Study Abroad",
            ("PSY", "3031"): "Introduction to Sensation and Perception",
            ("SCO", "3048"): "Corporate Responsibility",
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [{"dept_abbr": dept, "course_num": num, "class_desc": title, "total_students": 0, "total_grades": {}} for (dept, num), title in titles.items()],
            )

        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): c.class_desc for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                **titles,
                ("IBUS", "4325"): "Behavioral Finance",
                ("BLAW", "6158"): "American Business Law",
                ("SEA", "3029"): "Leadership in a Dynamic Environment",
                ("MADR", "3014"): "Corporate Social Responsibility",
                ("MADR", "3031"): "Introduction to Sensation and Perception",
                ("ESCI", "1912"): "Glaciers, Global Warming, and the Future",
            },
        )

    def test_the_migrations_and_the_importer_correct_the_same_titles(self):
        migrated = {
            **load_migration(self.MIGRATION).CORRECTED_TITLES,
            **load_migration(CompleteTheGcc1909TitleTest.MIGRATION).CORRECTED_TITLES,
            **load_migration(SpellEvaluationInTwoYostTitlesTest.MIGRATION).CORRECTED_TITLES,
        }
        self.assertEqual(migrated, CORRECTED_TITLES)

    def test_the_importer_corrects_the_title_the_registrar_and_the_catalog_send(self):
        imported = ClassDistribution(class_desc="Leadership in a Dynamic Envir.")
        self.assertEqual(imported.class_desc, "Leadership in a Dynamic Environment")
        # The catalog step of an import writes its own title over the stored one.
        imported = ClassDistribution(class_desc="American Business Law")
        imported.class_desc = "The study of laws affecting private business and publicly-traded companies."
        self.assertEqual(imported.class_desc, "American Business Law")

    def test_the_shipped_database_holds_no_listed_title(self):
        with sqlite3.connect(SHIPPED_DATABASE) as connection:
            stored = {title for (title,) in connection.execute("SELECT class_desc FROM classdistribution")}
        self.assertEqual([title for title in CORRECTED_TITLES if title in stored], [])


class CompleteTheGcc1909TitleTest(unittest.TestCase):
    MIGRATION = "b9e4d1f7a362_complete_the_gcc_1909_title.py"
    CUT = "Introduction to Ecosystem Health: Challenges at the Intersection of Human, Animal, and Environmental"

    def test_the_cut_title_is_completed_and_other_100_character_titles_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        titles = {
            ("GCC", "1909"): self.CUT,
            # 100 characters too, and whole
            ("AFRO", "3125W"): "Black Visions of Liberation: Ella, Martin, Malcolm, and the Radical Transformation of U.S. Democracy",
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [{"dept_abbr": dept, "course_num": num, "class_desc": title, "total_students": 0, "total_grades": {}} for (dept, num), title in titles.items()],
            )

        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): c.class_desc for c in session.query(ClassDistribution)}
        self.assertEqual(stored, {**titles, ("GCC", "1909"): self.CUT + " Health"})


class SpellEvaluationInTwoYostTitlesTest(unittest.TestCase):
    MIGRATION = "c5e2a7f918b4_spell_evaluation_in_two_yost_titles.py"
    MISSPELLED = "Ways of Knowing in Youth Development Leadership: Using Research and Evlauation to Support Community"
    CORRECTED = "Ways of Knowing in Youth Development Leadership: Using Research and Evaluation to Support Community"

    def test_both_classes_are_respelled_and_other_titles_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        titles = {
            ("YOST", "5950"): self.MISSPELLED,
            ("YOST", "5951"): self.MISSPELLED,
            ("YOST", "5958"): "Community: Context for Youth Development Leadership",
            ("OLPD", "5501"): "Principles and Methods of Evaluation",
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [{"dept_abbr": dept, "course_num": num, "class_desc": title, "total_students": 0, "total_grades": {}} for (dept, num), title in titles.items()],
            )

        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): c.class_desc for c in session.query(ClassDistribution)}
        self.assertEqual(stored, {**titles, ("YOST", "5950"): self.CORRECTED, ("YOST", "5951"): self.CORRECTED})

    def test_the_importer_respells_the_title_the_registrar_and_the_catalog_send(self):
        # The catalog sends two spaces after the colon.
        imported = ClassDistribution(class_desc=self.MISSPELLED.replace(": ", ":  "))
        self.assertEqual(imported.class_desc, self.CORRECTED)


class ClearLinksToRetiredCatalogPagesTest(unittest.TestCase):
    MIGRATION = "d6f3b9e28a57_clear_links_to_retired_catalog_pages.py"
    RETIRED = "https://umtc.catalog.prod.coursedog.com/courses/7976141"
    CURRENT = "https://umtc.catalog.prod.coursedog.com/courses/0131181"

    def test_only_links_to_retired_pages_are_cleared(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        links = {("CHEM", "1015"): self.RETIRED, ("FINA", "3001"): self.CURRENT, ("FINA", "3002"): None}
        # Written with SQL so the model does not drop the link on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": "", "total_students": 0, "total_grades": {}, "onestop": link, "onestop_desc": "Kept", "cred_min": 3, "cred_max": 3}
                    for (dept, num), link in links.items()
                ],
            )

        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): (c.onestop, c.onestop_desc, c.cred_min, c.cred_max) for c in session.query(ClassDistribution)}
        self.assertEqual(stored, {class_: (link if link != self.RETIRED else None, "Kept", 3, 3) for class_, link in links.items()})

    def test_the_shipped_database_links_no_retired_page(self):
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            linked = {onestop for (onestop,) in connection.execute("SELECT onestop FROM classdistribution WHERE onestop IS NOT NULL")}
        self.assertEqual(linked & retired_catalog_links, set())


class RepairDoubledFullStopsTest(unittest.TestCase):
    def test_listed_full_stops_are_repaired_and_ellipses_and_pauses_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        descriptions = {
            ("OUE", "1086"): "reading/writing assignments, classroom exercises/experiences..\n\nprereq: 1st-yr student athletes",
            ("HECU", "3573"): "comprised of two interconnected parts.. The internship is concentrated practice",
            ("AMES", "3377"): 'Major "schools": Tiantai, Huayan, Chan/Zen, etc.. Cultural activities of monks',
            ("ANTH", "5405"): "Quizzes, exams, research paper, project..",
            ("PSY", "1511"): "biological and environmental influences on behavior..",
            ("CSPH", "5318"): "jr or sr or grad; or instr consent. .",
            ("HSEM", "2074H"): "a world and its story, like, well.. like nothing else.",
            ("ENGL", "1001"): "influences on behavior... and more. Papers, a project...",
            ("PHIL", "1001"): "See the syllabus.. Ethics, logic, etc.",
            ("PHIL", "1002"): None,
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": "Class", "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), desc in descriptions.items()
                ],
            )

        upgrade(engine, "b4e7a2c95d16_repair_doubled_full_stops.py")

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): c.onestop_desc for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                **descriptions,
                ("OUE", "1086"): "reading/writing assignments, classroom exercises/experiences.\n\nprereq: 1st-yr student athletes",
                ("HECU", "3573"): "comprised of two interconnected parts. The internship is concentrated practice",
                ("AMES", "3377"): 'Major "schools": Tiantai, Huayan, Chan/Zen, etc. Cultural activities of monks',
                ("ANTH", "5405"): "Quizzes, exams, research paper, project.",
                ("PSY", "1511"): "biological and environmental influences on behavior.",
                ("CSPH", "5318"): "jr or sr or grad; or instr consent.",
            },
        )

    def test_the_importer_repairs_every_full_stop_the_migration_repairs(self):
        migration = load_migration("b4e7a2c95d16_repair_doubled_full_stops.py")
        self.assertEqual(migration.DOUBLED_FULL_STOPS, DOUBLED_FULL_STOPS)


class RemoveInvisibleCharactersFromDescriptionsTest(unittest.TestCase):
    def test_no_break_spaces_and_soft_hyphens_are_removed_and_other_descriptions_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        descriptions = {
            ("BA", "2021"): "credit was received for BA 3000.\u00a0)\n\nprereq: Carlson",
            ("PA", "5051"): "certificate student (cohort program).\u00a05051-5052 must be taken",
            ("JOUR", "4890"): "course not regularly offered. \u00a0Topics and prerequisites specified in Class Schedule. \u00a0Students must",
            ("JOUR", "8503"): "historical research.\u00a0\u00a0\n\n\nprereq: Grad",
            ("CVM", "6739"): "and preparing for NAVLE.\u00a0",
            ("CHEM", "1906"): "a lattice-\u00adbased algorithm to discover the ideal-\u00adgas law",
            ("JPN", "1012"): "learned in JPN1011).\u3000\n\nprereq: JPN1011",
            ("WRIT", "1001"): "They explain things!\u2029Technical communicators",
            ("TH", "3711"): "the following:\n\n\u2022\tDefining the role  \n\u2022\tStaging",
            ("STAT", "3011"): None,
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": "Class", "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), desc in descriptions.items()
                ],
            )

        upgrade(engine, "a7d3c5e92f14_remove_invisible_characters_from_descriptions.py")

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): c.onestop_desc for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                **descriptions,
                ("BA", "2021"): "credit was received for BA 3000.)\n\nprereq: Carlson",
                ("PA", "5051"): "certificate student (cohort program). 5051-5052 must be taken",
                ("JOUR", "4890"): "course not regularly offered. Topics and prerequisites specified in Class Schedule. Students must",
                ("JOUR", "8503"): "historical research.\n\n\nprereq: Grad",
                ("CVM", "6739"): "and preparing for NAVLE.",
                ("CHEM", "1906"): "a lattice-based algorithm to discover the ideal-gas law",
            },
        )


class RepairOneOffDescriptionDefectsTest(unittest.TestCase):
    MIGRATION = "f3b9d2c84a61_repair_one_off_description_defects.py"

    def test_listed_defects_are_repaired_and_other_descriptions_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        paragraph = "Learn how ordinary individuals and communities can inspire, mobilize, and engage with others."
        descriptions = {
            ("CHEM", "1015"): "contact the Chemistry department at chemfaq@umn.ed",
            ("CSCI", "2081"): "echniques for design and development of software using Java. Introduction to object-oriented programming",
            ("SLHS", "3305W"): "the time varying acoustic signal ?speech production - and the reception, separation and decoding of this signal into language? speech perception.  For this class",
            ("ACCT", "5320"): "financial reporting and capital markets.Topics vary.",
            ("MGMT", "4018"): "the strategic landscape of the nonprofit sector.They learn the best practices",
            ("FNRM", "4232W"): "objectives are to:\n\n1)compare and contrast federal policies,\n2)develop and demonstrate an understanding,\n3)evaluate visitor caused impacts,\n4)understand and apply management tools, and\n5)demonstrate an understanding of course material",
            ("IBUS", "2021"): "(Credit will not be granted if credit was received for BA 3000 or BA 2021. )\n\nprereq: Carlson School undergraduate student\n",
            ("EE", "4541"): "Quantization effects.\n\nprereq: [3015, 3025] or instr consent\n\nprereq: [3015, 3025] or instr consent",
            ("NURS", "5011"): "patients with diabetes.\n\nprereq: 2nd or 3rd year in nursing curriculum\n\nprereq: 2nd or 3rd year in nursing curriculum",
            ("PSY", "3021"): "reporting experiments.\n\nprereq: 2003, 3020, Psychology major\nprereq: 2003, 3020, Psychology major",
            ("LA", "3004"): "for a defined locale.\n\nprereq: prereq FR 3131 or Concurrent registration is required (or allowed) in FR 3131",
            ("HRIR", "5662"): "Applications/limitations.\n\nprereq: Prereq-HRIR MA student must register A-F, ECON 1101",
            ("LEAD", "4481"): f"{paragraph}\n \n{paragraph}\n \nIn addition to analyzing leadership\n",
            ("ESPM", "1425"): "pre-calculus introduction to the nature of the atmosphere and its behavior.",
            # Left alone: repaired text, a prerequisite the catalog words as "prereq or coreq", lines repeated on purpose, and a line listed for another class that is not doubled.
            ("CHEM", "1017"): "contact the Chemistry department at chemfaq@umn.edu",
            ("CSCI", "4041"): "Techniques for design and development of software using Java.",
            ("CHEM", "1075H"): "hazardous wastes. \n\nprereq: prereq or coreq 1071H; honors student",
            ("PUBH", "8888"): "Biostatistics PhD:\nEnroll in sec 001.\n\nEpidemiology PhD students:\nEnroll in sec 001.",
            ("MATH", "1001"): "1)compute, 2)prove. See the syllabus.See also below. )",
            ("EE", "4542"): "Filters.\n\nprereq: [3015, 3025] or instr consent\n\nprereq: 4541",
            ("PHIL", "1002"): None,
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": "Class", "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), desc in descriptions.items()
                ],
            )

        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): c.onestop_desc for c in session.query(ClassDistribution)}
        repaired = {
            **descriptions,
            ("CHEM", "1015"): "contact the Chemistry department at chemfaq@umn.edu",
            ("CSCI", "2081"): "Techniques for design and development of software using Java. Introduction to object-oriented programming",
            ("SLHS", "3305W"): "the time varying acoustic signal \u2013 speech production \u2013 and the reception, separation and decoding of this signal into language \u2013 speech perception.  For this class",
            ("ACCT", "5320"): "financial reporting and capital markets. Topics vary.",
            ("MGMT", "4018"): "the strategic landscape of the nonprofit sector. They learn the best practices",
            ("FNRM", "4232W"): "objectives are to:\n\n1) compare and contrast federal policies,\n2) develop and demonstrate an understanding,\n3) evaluate visitor caused impacts,\n4) understand and apply management tools, and\n5) demonstrate an understanding of course material",
            ("IBUS", "2021"): "(Credit will not be granted if credit was received for BA 3000 or BA 2021.)\n\nprereq: Carlson School undergraduate student\n",
            ("EE", "4541"): "Quantization effects.\n\nprereq: [3015, 3025] or instr consent",
            ("NURS", "5011"): "patients with diabetes.\n\nprereq: 2nd or 3rd year in nursing curriculum",
            ("PSY", "3021"): "reporting experiments.\n\nprereq: 2003, 3020, Psychology major",
            ("LA", "3004"): "for a defined locale.\n\nprereq: FR 3131 or Concurrent registration is required (or allowed) in FR 3131",
            ("HRIR", "5662"): "Applications/limitations.\n\nprereq: HRIR MA student must register A-F, ECON 1101",
            ("LEAD", "4481"): f"{paragraph}\n \nIn addition to analyzing leadership\n",
            ("ESPM", "1425"): "Pre-calculus introduction to the nature of the atmosphere and its behavior.",
        }
        self.assertEqual(stored, repaired)

        # The importer stores the catalog's text the same way, and stores it again unchanged.
        for served, expected in zip(descriptions.values(), repaired.values()):
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)
                self.assertEqual(ClassDistribution(onestop_desc=expected).onestop_desc, expected)

    def test_the_migration_and_the_importer_repair_the_same_defects(self):
        migration = load_migration(self.MIGRATION)
        self.assertEqual(migration.LOST_WORDS, {lost: LOST_WORDS[lost] for lost in migration.LOST_WORDS})
        self.assertEqual(migration.REPEATED_LINES, REPEATED_LINES)

    def test_the_shipped_database_holds_the_repaired_descriptions(self):
        repaired = {
            ("UMNTC", "ACCT", "5320"): "capital markets. Topics vary.",
            ("UMNTC", "CHEM", "1015"): "chemfaq@umn.edu",
            ("UMNTC", "CSCI", "2081"): "Techniques for design",
            ("UMNTC", "EE", "4541"): "Quantization effects.\n\nprereq: [3015, 3025] or instr consent",
            ("UMNTC", "ESPM", "1425"): "Pre-calculus introduction",
            ("UMNTC", "FNRM", "4232W"): "\n5) demonstrate an understanding",
            ("UMNTC", "HRIR", "5662"): "prereq: HRIR MA student",
            ("UMNTC", "IBUS", "2021"): "BA 2021.)",
            ("UMNTC", "LA", "3004"): "prereq: FR 3131",
            ("UMNTC", "LEAD", "4481"): "Protestants and Catholics.\n \nIn addition to",
            ("UMNTC", "MGMT", "4018"): "nonprofit sector. They learn",
            ("UMNTC", "NURS", "5011"): "patients with diabetes.\n\nprereq: 2nd or 3rd year in nursing curriculum",
            ("UMNTC", "SLHS", "3305W"): "signal \u2013 speech production \u2013 and",
            ("UMNDL", "PSY", "3021"): "experiments.\n\nprereq: 2003, 3020, Psychology major",
            ("UMNDL", "PSY", "3022"): "psychology.\n\nprereq: psychology major, PSY 3020, 3021 or instructor consent",
        }
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            stored = {tuple(key): description for *key, description in connection.execute("SELECT campus, dept_abbr, course_num, onestop_desc FROM classdistribution")}

        for class_key, phrase in repaired.items():
            with self.subTest(class_key=class_key):
                self.assertEqual(stored[class_key].count(phrase), 1)
        for line in REPEATED_LINES:
            with self.subTest(line=line):
                self.assertEqual([key for key, description in stored.items() if description and description.count(line) > 1], [])


class RemoveStrayCharactersFromDescriptionsTest(unittest.TestCase):
    def test_stray_characters_are_removed_and_other_descriptions_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        descriptions = {
            ("WRIT", "1001"): "They explain things!\u2029Technical communicators use various means.\u2029 Students will",
            ("JPN", "1012"): "learned in JPN1011).\u3000\n\nprereq: JPN1011",
            ("NSCI", "3505"): "the concepts of al\u00acgorithm, representation",
            ("LNDN", "3432"): "the history of \u201eEurope\u201f as a cultural idea",
            ("KIN", "4385"): "biochemistry, or any sport\u2011 related areas.",
            ("DES", "3151"): "Designing the material world?whether apparel or interior design?invites a fusion",
            ("PHIL", "1001"): "the connectives \u00acp and p \u2228 q",
            ("GER", "3011"): "Goethes \u201eFaust\u201c in translation. Is this the real world?",
            ("STAT", "3011"): None,
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": "Class", "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), desc in descriptions.items()
                ],
            )

        upgrade(engine, "c8f4a2e61d93_remove_stray_characters_from_descriptions.py")

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): c.onestop_desc for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                **descriptions,
                ("WRIT", "1001"): "They explain things! Technical communicators use various means. Students will",
                ("JPN", "1012"): "learned in JPN1011).\n\nprereq: JPN1011",
                ("NSCI", "3505"): "the concepts of algorithm, representation",
                ("LNDN", "3432"): "the history of \u201cEurope\u201d as a cultural idea",
                ("KIN", "4385"): "biochemistry, or any sport-related areas.",
                ("DES", "3151"): "Designing the material world\u2014whether apparel or interior design\u2014invites a fusion",
            },
        )


class RepairQuestionMarkQuotesAndDashesTest(unittest.TestCase):
    def test_quotation_marks_and_dashes_are_restored_and_other_question_marks_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        descriptions = {
            ("BIOL", "1012"): (
                "In ?What makes humans unique??, we will consider\nLastly, in ?How does a unique individual develop from a single cell?, we will examine\n"
                "About ? of the course grade will be based on exams."
            ),
            ("SPAN", "3211"): "But, for whom was this a ?Golden Age?? In this class",
            ("GEOG", "3331"): "reminded that ?stuff??food, medicines; disrupt the virus? pathways of diffusion",
            ("ARTH", "3933"): "interested in the field, ?What Art Historians Do? serves as",
            ("ARTH", "3335"): "the center of Baroque culture?Rome?as a city",
            ("MUS", "4502"): "the late Baroque period (approximately 1700?1750)",
            ("SW", "3601"): "But, do we do nothing?In this course",
            ("PUBH", "3202"): "Who is to blame?\nWhy? Can we fix it?",
            ("STAT", "3011"): None,
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": "Class", "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), desc in descriptions.items()
                ],
            )

        upgrade(engine, "e3a7c94f1b26_repair_question_mark_quotes_and_dashes.py")

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): c.onestop_desc for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                ("BIOL", "1012"): (
                    "In \u201cWhat makes humans unique?\u201d, we will consider\n"
                    "Lastly, in \u201cHow does a unique individual develop from a single cell\u201d, we will examine\n"
                    "About ? of the course grade will be based on exams."
                ),
                ("SPAN", "3211"): "But, for whom was this a \u201cGolden Age\u201d? In this class",
                ("GEOG", "3331"): "reminded that \u201cstuff\u201d\u2014food, medicines; disrupt the virus\u2019 pathways of diffusion",
                ("ARTH", "3933"): "interested in the field, \u201cWhat Art Historians Do\u201d serves as",
                ("ARTH", "3335"): "the center of Baroque culture\u2014Rome\u2014as a city",
                ("MUS", "4502"): "the late Baroque period (approximately 1700\u20131750)",
                ("SW", "3601"): descriptions[("SW", "3601")],
                ("PUBH", "3202"): descriptions[("PUBH", "3202")],
                ("STAT", "3011"): None,
            },
        )


class RestoreTheDakotaWordForWildRiceTest(unittest.TestCase):
    MIGRATION = "c7d3a9e5b214_restore_the_dakota_word_for_wild_rice.py"
    TITLE = "Manoomin/Psi? (Wild Rice) and Its Environment"
    DESCRIPTION = "Manoomin/Psi? (Ojibwe/Dakota for wild rice) plays a central role. Understanding what supports Manoomin/Psi? requires a look"

    def test_the_word_gets_its_last_letter_back_and_other_question_marks_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        classes = {
            ("ESCI", "1909"): (self.TITLE, self.DESCRIPTION),
            ("PSY", "3011"): ("What is Psi?", "Is it Manoomin/Psi?or neither? Ask Psi?"),
            ("STAT", "3011"): ("Statistics", None),
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": title, "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), (title, desc) in classes.items()
                ],
            )

        upgrade(engine, self.MIGRATION)
        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): (c.class_desc, c.onestop_desc) for c in session.query(ClassDistribution)}
        self.assertEqual(
            stored,
            {
                ("ESCI", "1909"): (
                    "Manoomin/Psi\u014b (Wild Rice) and Its Environment",
                    "Manoomin/Psi\u014b (Ojibwe/Dakota for wild rice) plays a central role. Understanding what supports Manoomin/Psi\u014b requires a look",
                ),
                ("PSY", "3011"): classes[("PSY", "3011")],
                ("STAT", "3011"): classes[("STAT", "3011")],
            },
        )

    def test_the_importer_stores_the_catalog_text_the_same_way(self):
        migration = load_migration(self.MIGRATION)
        self.assertEqual(LOST_WORDS[migration.LOST_WORD], migration.REPAIRED)

        imported = ClassDistribution(class_desc=self.TITLE, onestop_desc=self.DESCRIPTION)
        self.assertEqual(imported.class_desc, migration.repair_lost_word(self.TITLE))
        self.assertEqual(imported.onestop_desc, migration.repair_lost_word(self.DESCRIPTION))
        kept = "Is it Manoomin/Psi?or neither?"
        self.assertEqual(ClassDistribution(class_desc="Wild Rice", onestop_desc=kept).onestop_desc, migration.repair_lost_word(kept))
        # Stored again, the repaired text is unchanged.
        self.assertEqual(ClassDistribution(class_desc=imported.class_desc).class_desc, imported.class_desc)

    def test_the_shipped_database_names_the_class_with_the_word(self):
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            title, description = connection.execute(
                "SELECT class_desc, onestop_desc FROM classdistribution WHERE campus = 'UMNTC' AND dept_abbr = 'ESCI' AND course_num = '1909'"
            ).fetchone()
            left = connection.execute("SELECT COUNT(*) FROM classdistribution WHERE class_desc LIKE '%Psi?%' OR onestop_desc LIKE '%Psi?%'").fetchone()[0]

        self.assertEqual(title, "Manoomin/Psi\u014b (Wild Rice) and Its Environment")
        self.assertEqual(description.count("Manoomin/Psi\u014b"), 5)
        self.assertEqual(left, 0)


class RestoreTheColonInTheSoc4451DescriptionTest(unittest.TestCase):
    MIGRATION = "d8f2b6c4a371_restore_the_colon_in_the_soc_4451_description.py"
    DESCRIPTION = "This course is intended to stimulate critical, sociological thinking about sport? how it is socially organized, who participates in what and why"
    REPAIRED = "This course is intended to stimulate critical, sociological thinking about sport: how it is socially organized, who participates in what and why"

    def test_the_colon_comes_back_and_other_question_marks_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        classes = {
            ("SOC", "4451"): ("Sport, Culture & Society", self.DESCRIPTION),
            ("HSEM", "3247H"): ("Is climbing sport? How?", "Is climbing sport? Play? Both? What does it take to be a sport? How do we define play?"),
            ("STAT", "3011"): ("Statistics", None),
        }
        # Written with SQL so the model's own repair does not run on the way in.
        with engine.begin() as connection:
            connection.execute(
                ClassDistribution.__table__.insert(),
                [
                    {"dept_abbr": dept, "course_num": num, "class_desc": title, "onestop_desc": desc, "total_students": 0, "total_grades": {}}
                    for (dept, num), (title, desc) in classes.items()
                ],
            )

        upgrade(engine, self.MIGRATION)
        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            stored = {(c.dept_abbr, c.course_num): (c.class_desc, c.onestop_desc) for c in session.query(ClassDistribution)}
        self.assertEqual(stored, {**classes, ("SOC", "4451"): ("Sport, Culture & Society", self.REPAIRED)})

    def test_the_importer_stores_the_catalog_text_the_same_way(self):
        migration = load_migration(self.MIGRATION)
        self.assertEqual(LOST_WORDS[migration.LOST_WORD], migration.REPAIRED)

        imported = ClassDistribution(class_desc="Sport, Culture & Society", onestop_desc=self.DESCRIPTION)
        self.assertEqual(imported.onestop_desc, self.REPAIRED)
        self.assertEqual(imported.onestop_desc, migration.repair_lost_word(self.DESCRIPTION))
        kept = "Is climbing sport? How do we define play?"
        self.assertEqual(ClassDistribution(class_desc="Philosophy on the Rocks", onestop_desc=kept).onestop_desc, kept)

    def test_the_shipped_database_holds_the_repaired_description(self):
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            description = connection.execute(
                "SELECT onestop_desc FROM classdistribution WHERE campus = 'UMNTC' AND dept_abbr = 'SOC' AND course_num = '4451'"
            ).fetchone()[0]
            left = connection.execute("SELECT COUNT(*) FROM classdistribution WHERE onestop_desc LIKE '%thinking about sport? how%'").fetchone()[0]

        self.assertTrue(description.startswith(self.REPAIRED))
        self.assertEqual(left, 0)


class RecaseProfessorNamesTest(unittest.TestCase):
    def test_names_in_one_letter_case_get_name_case_and_others_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        names = {
            1: "PATRICIA LORCIN",
            2: "liz thomson",
            3: "NEIL MCKAY",
            4: "MARÍA MUÑIZ",
            5: "David LaPorte",
            6: "Sasha CHOI",
            7: "MT MT",
            8: "Unknown Instructor",
            9: "BO HU",
            10: "JÖRG BÖHM",
        }
        with Session(engine) as session:
            session.add_all([Professor(id=prof_id, name=name) for prof_id, name in names.items()])
            session.commit()

        upgrade(engine, "f2a6d94b1c35_recase_professor_names.py")

        with Session(engine) as session:
            stored = {prof.id: prof.name for prof in session.query(Professor)}
        self.assertEqual(
            stored,
            {**names, 1: "Patricia Lorcin", 2: "Liz Thomson", 3: "Neil McKay", 4: "María Muñiz", 9: "Bo Hu", 10: "Jörg Böhm"},
        )



class RecaseWordsInProfessorNamesTest(unittest.TestCase):
    def test_words_in_one_letter_case_get_name_case_and_other_names_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        names = {
            1: "Abdennour ABBAS",
            2: "Sasha CHOI",
            3: "Sheng-Fang FU",
            4: "RUBY Nancy",
            5: "Alice kang",
            6: "Jack O'connell",
            7: "Kathryn O'donnell",
            8: "Amanda Mccann",
            9: "Chang'aa Mweti",
            10: "Sandra van den Bosse",
            11: "MA Healy",
            12: "Unknown Instructor",
        }
        with Session(engine) as session:
            session.add_all([Professor(id=prof_id, name=name) for prof_id, name in names.items()])
            session.commit()

        upgrade(engine, "b7e3f9a12c64_recase_words_in_professor_names.py")

        with Session(engine) as session:
            stored = {prof.id: prof.name for prof in session.query(Professor)}
        self.assertEqual(
            stored,
            {
                **names,
                1: "Abdennour Abbas",
                2: "Sasha Choi",
                3: "Sheng-Fang Fu",
                4: "Ruby Nancy",
                5: "Alice Kang",
                6: "Jack O'Connell",
                7: "Kathryn O'Donnell",
            },
        )


class RecaseMcAndHyphenatedSurnamesTest(unittest.TestCase):
    def test_flattened_surnames_get_their_capital_and_doubtful_names_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        migration = load_migration("c7d4a9e15b83_recase_mc_and_hyphenated_surnames.py")
        kept = ["Mckenzie Arbeiter", "Ru-yu Lai", "Qurat-ul-ain G", "Deborah Mackay", "Matt Mc Gue", "Neil McKay", "Unknown Instructor"]
        with Session(engine) as session:
            session.add_all([Professor(name=name) for name in [*migration.RECASED_NAMES, *kept]])
            session.commit()

        upgrade(engine, "c7d4a9e15b83_recase_mc_and_hyphenated_surnames.py")

        with Session(engine) as session:
            stored = [prof.name for prof in session.query(Professor).order_by(Professor.id)]
        self.assertEqual(stored, [*migration.RECASED_NAMES.values(), *kept])
        self.assertEqual(len(migration.RECASED_NAMES), 17)
        self.assertEqual(
            [stored for stored, wanted in migration.RECASED_NAMES.items() if stored.casefold() != wanted.casefold()], []
        )

    def test_the_importer_spells_every_stored_name_as_it_is_stored(self):
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            stored = [name for (name,) in connection.execute("SELECT name FROM professor")]

        self.assertEqual([name for name in stored if Process.name_case(name) != name], [])


class StripProfessorNamePunctuationTest(unittest.TestCase):
    def test_the_asterisk_before_meixi_is_removed_and_other_names_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        names = {1: "* Meixi", 2: "Meixi Li", 3: "Unknown Instructor"}
        with Session(engine) as session:
            session.add_all([Professor(id=prof_id, name=name) for prof_id, name in names.items()])
            session.commit()

        upgrade(engine, "a7d3c58e0b14_strip_professor_name_punctuation.py")

        with Session(engine) as session:
            stored = {prof.id: prof.name for prof in session.query(Professor)}
        self.assertEqual(stored, {**names, 1: "Meixi"})


class ClearRmpScoresOfUnratedProfilesTest(unittest.TestCase):
    def test_scores_of_zero_are_cleared_and_links_and_other_scores_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        link = "https://www.ratemyprofessors.com/professor/%d"
        values = {
            39: (0.0, 0.0, link % 2066361),  # Abby Conover, whose profile has no ratings
            40: (1.0, 5.0, link % 1),
            41: (4.5, 3.1, link % 2),
            42: (None, None, None),
        }
        with Session(engine) as session:
            session.add_all([
                Professor(id=prof_id, name=f"Professor {prof_id}", RMP_score=score, RMP_diff=diff, RMP_link=rmp_link)
                for prof_id, (score, diff, rmp_link) in values.items()
            ])
            session.commit()

        upgrade(engine, "c6f1d8b3a927_clear_rmp_scores_of_unrated_profiles.py")

        with Session(engine) as session:
            stored = {prof.id: (prof.RMP_score, prof.RMP_diff, prof.RMP_link) for prof in session.query(Professor)}
        self.assertEqual(stored, {**values, 39: (None, None, link % 2066361)})


class KeepFirstNamesReadAsTitlesTest(unittest.TestCase):
    def test_the_first_name_replaces_the_second_given_name_with_every_term_and_the_rating(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        link = "https://www.ratemyprofessors.com/professor/3160266"

        def taught(class_dist, terms):
            return Distribution(
                classdist=class_dist,
                term_dists=[TermDistribution(term=term, students=sum(grades.values()), grades=grades) for term, grades in terms.items()],
            )

        with Session(engine) as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="MATH", dept_name="Mathematics"))
            calculus = ClassDistribution(campus="UMNTC", dept_abbr="MATH", course_num="1271", class_desc="Calculus I", total_students=0, total_grades={})
            session.add_all(
                [
                    Professor(id=1, name="Yiu Suen", RMP_score=2.5, RMP_link=link, dists=[taught(calculus, {1213: {"A": 4}})]),
                    # Both names are stored: the terms and the rating join the name with the first name.
                    Professor(id=2, name="Ki Cheung", RMP_score=2.5, RMP_link=link, dists=[taught(calculus, {1213: {"A": 2}, 1219: {"B": 3}})]),
                    Professor(id=3, name="Hon Cheung", dists=[taught(calculus, {1213: {"A": 5}})]),
                    # "Md" is written before the name the person goes by, so this name is right as it is.
                    Professor(id=4, name="Wahidul Hasan", RMP_score=2.5, RMP_link=link),
                ]
            )
            session.commit()

        upgrade(engine, "f7c2b9e41d08_keep_first_names_read_as_titles.py")

        with Session(engine) as session:
            stored = {
                prof.id: (
                    prof.name,
                    prof.RMP_score,
                    prof.RMP_link,
                    {term_dist.term: (term_dist.students, term_dist.grades) for dist in prof.dists for term_dist in dist.term_dists},
                )
                for prof in session.query(Professor)
            }
        self.assertEqual(
            stored,
            {
                1: ("King Suen", 2.5, link, {1213: (4, {"A": 4})}),
                3: ("Hon Cheung", 2.5, link, {1213: (7, {"A": 7}), 1219: (3, {"B": 3})}),
                4: ("Wahidul Hasan", 2.5, link, {}),
            },
        )


class CorrectDepartmentNamesTest(unittest.TestCase):
    def test_misspelled_names_are_corrected_and_other_names_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        names = {
            ("UMNTC", "ENGL"): "English:  Literature",
            ("UMNRO", "ENGL"): "English:  Literature",
            ("UMNTC", "GSD"): "German,Scandinavian, and Dutch",
            ("UMNTC", "ID"): "Interdepartamental Study",
            ("UMNTC", "IMBA"): "Industry Master of Buisness Administration",
            ("UMNDL", "EES"): "Earth &amp; Environmental Sciences",
            ("UMNMO", "ESCI"): "Earth & Environmental Sciences",
            ("UMNDL", "ENGL"): "English",
            ("UMNTC", "ENGW"): "English: Creative Writing",
        }
        with Session(engine) as session:
            session.add_all(
                [DepartmentDistribution(campus=campus, dept_abbr=dept_abbr, dept_name=name) for (campus, dept_abbr), name in names.items()]
            )
            session.commit()

        upgrade(engine, "b6e4d10c7a29_correct_department_names.py")

        with Session(engine) as session:
            stored = {(dept.campus, dept.dept_abbr): dept.dept_name for dept in session.query(DepartmentDistribution)}
        self.assertEqual(
            stored,
            {
                **names,
                ("UMNTC", "ENGL"): "English: Literature",
                ("UMNRO", "ENGL"): "English: Literature",
                ("UMNTC", "GSD"): "German, Scandinavian, and Dutch",
                ("UMNTC", "ID"): "Interdepartmental Study",
                ("UMNTC", "IMBA"): "Industry Master of Business Administration",
                ("UMNDL", "EES"): "Earth & Environmental Sciences",
            },
        )


class TagTopicsCoursesAndFreshmanSeminarsTest(unittest.TestCase):
    def test_catalog_topics_courses_and_freshman_seminars_get_their_tag(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)

        def new_class(campus, dept_abbr, course_num, libeds=()):
            return ClassDistribution(
                campus=campus, dept_abbr=dept_abbr, course_num=course_num, class_desc="Class", total_students=0, total_grades={}, libeds=list(libeds)
            )

        with Session(engine) as session:
            honors, topics = Libed(name="Honors"), Libed(name="Topics Course")
            session.add_all(
                [
                    DepartmentDistribution(campus=campus, dept_abbr=dept_abbr, dept_name=dept_abbr)
                    for campus, dept_abbr in (("UMNTC", "HIST"), ("UMNTC", "POL"), ("UMNRO", "HIST"), ("UMNDL", "HIST"))
                ]
            )
            session.add_all(
                [
                    new_class("UMNTC", "HIST", "3000"),
                    new_class("UMNTC", "HIST", "1911"),
                    new_class("UMNTC", "HIST", "3011H", [honors]),
                    new_class("UMNTC", "HIST", "5900", [topics]),  # already tagged, and in the catalog list
                    new_class("UMNTC", "POL", "4910", [topics]),  # tagged by an earlier import, no longer in the catalog
                    new_class("UMNRO", "HIST", "3000"),  # the catalog lists HIST 3000 as a topics course on UMNTC only
                    new_class("UMNDL", "HIST", "1911"),
                ]
            )
            session.commit()

        upgrade(engine, "c9f1a47d3e58_tag_topics_courses_and_freshman_seminars.py")
        upgrade(engine, "c9f1a47d3e58_tag_topics_courses_and_freshman_seminars.py")

        with Session(engine) as session:
            tags = {
                (class_dist.campus, class_dist.dept_abbr, class_dist.course_num): [libed.name for libed in class_dist.libeds]
                for class_dist in session.query(ClassDistribution)
            }
            libed_names = sorted(libed.name for libed in session.query(Libed))
        self.assertEqual(libed_names, ["Freshman Seminar", "Honors", "Topics Course"])
        self.assertEqual(
            tags,
            {
                ("UMNTC", "HIST", "3000"): ["Topics Course"],
                ("UMNTC", "HIST", "1911"): ["Freshman Seminar"],
                ("UMNTC", "HIST", "3011H"): ["Honors"],
                ("UMNTC", "HIST", "5900"): ["Topics Course"],
                ("UMNTC", "POL", "4910"): ["Topics Course"],
                ("UMNRO", "HIST", "3000"): [],
                ("UMNDL", "HIST", "1911"): [],
            },
        )


class MergeProfessorsSplitByMiddleNameTest(unittest.TestCase):
    def test_the_listed_name_variants_become_the_kept_name_with_every_term(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)

        def new_class(course_num):
            return ClassDistribution(campus="UMNTC", dept_abbr="ANTH", course_num=course_num, class_desc="Anthropology", total_students=0, total_grades={})

        def taught(class_dist, terms):
            return Distribution(
                classdist=class_dist,
                term_dists=[TermDistribution(term=term, students=sum(grades.values()), grades=grades) for term, grades in terms.items()],
            )

        rmp = "https://www.ratemyprofessors.com/professor/"
        with Session(engine) as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="ANTH", dept_name="Anthropology"))
            shared, seminar, survey, methods = new_class("1914W"), new_class("8001"), new_class("1001"), new_class("3002")
            session.add_all(
                [
                    Professor(id=1, name="Eva Zuniga", RMP_score=1.9, RMP_link=rmp + "1", dists=[taught(shared, {1179: {"A": 10}, 1183: {"A": 2}})]),
                    Professor(
                        id=2,
                        name="Eva Palma Zuniga",
                        RMP_score=0.0,
                        RMP_link=rmp + "2",
                        dists=[taught(shared, {1183: {"A": 7, "B": 1}}), taught(seminar, {1203: {"A": 5}})],
                    ),
                    # Not in the list, so they stay two professors even with a class in common.
                    Professor(id=3, name="Gloria Raheja", dists=[taught(survey, {1183: {"B": 30}})]),
                    Professor(id=4, name="Gloria Goodwin Raheja", dists=[taught(survey, {1183: {"A": 9}})]),
                    # The kept name is not stored yet, so the professor takes it.
                    Professor(id=5, name="Curtis Chamblee", dists=[taught(survey, {1193: {"A": 4}})]),
                    Professor(id=9, name="laura de oliveira", RMP_score=3.5, RMP_link=rmp + "9", dists=[taught(methods, {1213: {"A": 1}})]),
                    Professor(id=10, name="Laura Batista de Oliveira", RMP_score=4.1, RMP_link=rmp + "10", dists=[taught(methods, {1223: {"A": 2}})]),
                ]
            )
            session.commit()

        upgrade(engine, "b6e2f4a81d93_merge_professors_split_by_middle_name.py")

        with Session(engine) as session:
            professors = {
                prof.id: (
                    prof.name,
                    prof.RMP_score,
                    prof.RMP_link,
                    {
                        dist.classdist.course_num: {term_dist.term: (term_dist.students, term_dist.grades) for term_dist in dist.term_dists}
                        for dist in prof.dists
                    },
                )
                for prof in session.query(Professor)
            }
            self.assertEqual(
                professors,
                {
                    2: (
                        "Eva Palma Zuniga",
                        1.9,
                        rmp + "1",
                        {"1914W": {1179: (10, {"A": 10}), 1183: (10, {"A": 9, "B": 1})}, "8001": {1203: (5, {"A": 5})}},
                    ),
                    3: ("Gloria Raheja", None, None, {"1001": {1183: (30, {"B": 30})}}),
                    4: ("Gloria Goodwin Raheja", None, None, {"1001": {1183: (9, {"A": 9})}}),
                    5: ("Curtis Ladrillo Chamblee", None, None, {"1001": {1193: (4, {"A": 4})}}),
                    10: ("Laura Batista de Oliveira", 4.1, rmp + "10", {"3002": {1213: (1, {"A": 1}), 1223: (2, {"A": 2})}}),
                },
            )
            self.assertEqual(session.query(Distribution).count(), 6)
            self.assertEqual(session.query(TermDistribution).count(), 8)


class KeepCorrectionsMadeInTheDatabaseTest(unittest.TestCase):
    MIGRATION = "e5a9c2d7f416_keep_corrections_made_in_the_database.py"

    def test_the_departments_are_added_once_and_others_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        with Session(engine) as session:
            session.add_all(
                [
                    DepartmentDistribution(campus="UMNMO", dept_abbr="FREN", dept_name="French"),
                    DepartmentDistribution(campus="UMNMO", dept_abbr="GER", dept_name="German"),
                    DepartmentDistribution(campus="UMNTC", dept_abbr="DNCE", dept_name="Dance"),
                ]
            )
            session.commit()

        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            stored = sorted((dept.campus, dept.dept_abbr, dept.dept_name) for dept in session.query(DepartmentDistribution))
        self.assertEqual(
            stored,
            [("UMNMO", "DNCE", "Dance"), ("UMNMO", "FREN", "French"), ("UMNMO", "GER", "German"), ("UMNTC", "DNCE", "Dance")],
        )

    def test_names_as_the_source_files_spell_them_become_the_corrected_names(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)

        def new_class(course_num):
            return ClassDistribution(campus="UMNTC", dept_abbr="CSCI", course_num=course_num, class_desc="Computing", total_students=0, total_grades={})

        def taught(class_dist, terms):
            return Distribution(
                classdist=class_dist,
                term_dists=[TermDistribution(term=term, students=sum(grades.values()), grades=grades) for term, grades in terms.items()],
            )

        with Session(engine) as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="CSCI", dept_name="Computer Science"))
            shared, other = new_class("1133"), new_class("5801")
            session.add_all(
                [
                    Professor(id=1, name="Challou", RMP_score=4.5, RMP_diff=2.0, RMP_link="challou", dists=[taught(shared, {1179: {"A": 10}, 1229: {"A": 2}})]),
                    Professor(id=2, name="Dan Challou", dists=[taught(shared, {1229: {"A": 7, "B": 1}})]),
                    # The corrected name is not stored yet, so the row is renamed.
                    Professor(id=3, name="John Lapine", dists=[taught(other, {1229: {"A": 4}})]),
                    # Already corrected: only the flattened spelling joins it.
                    Professor(id=4, name="McKinley Green", dists=[taught(other, {1215: {"A": 5}})]),
                    Professor(id=5, name="Mckinley Green", dists=[taught(other, {1203: {"B": 6}})]),
                    Professor(id=6, name="Unknown Instructor", dists=[taught(shared, {1203: {"A": 20}})]),
                    Professor(id=7, name="Nick Biondich", RMP_score=3.0, RMP_diff=3.0, RMP_link="biondich", dists=[taught(shared, {1203: {"A": 3, "B": 1}}), taught(other, {1209: {"A": 8}})]),
                    # Not corrected: another person.
                    Professor(id=8, name="Chelli Smith", dists=[taught(other, {1213: {"A": 9}})]),
                ]
            )
            session.commit()

        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            professors = {
                prof.id: (
                    prof.name,
                    prof.RMP_link,
                    {
                        dist.classdist.course_num: {term_dist.term: (term_dist.students, term_dist.grades) for term_dist in dist.term_dists}
                        for dist in prof.dists
                    },
                )
                for prof in session.query(Professor)
            }
        self.assertEqual(
            professors,
            {
                2: ("Dan Challou", "challou", {"1133": {1179: (10, {"A": 10}), 1229: (10, {"A": 9, "B": 1})}}),
                3: ("John LaPine", None, {"5801": {1229: (4, {"A": 4})}}),
                4: ("McKinley Green", None, {"5801": {1215: (5, {"A": 5}), 1203: (6, {"B": 6})}}),
                6: ("Unknown Instructor", None, {"1133": {1203: (24, {"A": 23, "B": 1})}, "5801": {1209: (8, {"A": 8})}}),
                8: ("Chelli Smith", None, {"5801": {1213: (9, {"A": 9})}}),
            },
        )

    def test_grades_of_a_removed_instructor_are_kept_when_no_unknown_instructor_is_stored(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        with Session(engine) as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="ENGW", dept_name="English: Creative Writing"))
            class_dist = ClassDistribution(campus="UMNTC", dept_abbr="ENGW", course_num="1102", class_desc="Fiction", total_students=0, total_grades={})
            dist = Distribution(classdist=class_dist, term_dists=[TermDistribution(term=1203, students=12, grades={"A": 12})])
            session.add(Professor(name="Chelli Riddiough", RMP_link="riddiough", dists=[dist]))
            session.commit()

        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            prof = session.query(Professor).one()
            self.assertEqual((prof.name, prof.RMP_link), ("Unknown Instructor", None))
            self.assertEqual([(term_dist.term, term_dist.students) for dist in prof.dists for term_dist in dist.term_dists], [(1203, 12)])


class GiveSurnameOnlyProfessorsTheirFirstNameTest(unittest.TestCase):
    def test_the_listed_names_become_the_full_name_with_every_term(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)

        def new_class(course_num):
            return ClassDistribution(campus="UMNTC", dept_abbr="KIN", course_num=course_num, class_desc="Kinesiology", total_students=0, total_grades={})

        def taught(class_dist, terms):
            return Distribution(
                classdist=class_dist,
                term_dists=[TermDistribution(term=term, students=sum(grades.values()), grades=grades) for term, grades in terms.items()],
            )

        with Session(engine) as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="KIN", dept_name="Kinesiology"))
            shared, seminar, survey = new_class("3126W"), new_class("8001"), new_class("1001")
            session.add_all(
                [
                    Professor(id=1, name="Thul", dists=[taught(shared, {1179: {"A": 10}, 1229: {"A": 2}}), taught(seminar, {1183: {"B": 3}})]),
                    Professor(id=2, name="Chelsey Thul", dists=[taught(shared, {1229: {"A": 7, "B": 1}})]),
                    # The full name is not stored yet, so the first of the two takes it and the second joins it.
                    Professor(id=3, name="Sutherland", dists=[taught(survey, {1183: {"A": 4}})]),
                    Professor(id=4, name="Sutherland PhD", dists=[taught(survey, {1193: {"A": 5}})]),
                    Professor(id=5, name="PharmD Berkner", dists=[taught(survey, {1203: {"A": 6}})]),
                    # Not in the list: the registrar files name two people for the classes stored under it.
                    Professor(id=6, name="Anderson", dists=[taught(survey, {1213: {"B": 30}})]),
                    Professor(id=7, name="Lisa Anderson", dists=[taught(survey, {1213: {"A": 9}})]),
                ]
            )
            session.commit()

        upgrade(engine, "c4d8e1f7a2b5_give_surname_only_professors_their_first_name.py")

        with Session(engine) as session:
            professors = {
                prof.id: (
                    prof.name,
                    {
                        dist.classdist.course_num: {term_dist.term: (term_dist.students, term_dist.grades) for term_dist in dist.term_dists}
                        for dist in prof.dists
                    },
                )
                for prof in session.query(Professor)
            }
            self.assertEqual(
                professors,
                {
                    2: (
                        "Chelsey Thul",
                        {"3126W": {1179: (10, {"A": 10}), 1229: (10, {"A": 9, "B": 1})}, "8001": {1183: (3, {"B": 3})}},
                    ),
                    3: ("Roy Sutherland", {"1001": {1183: (4, {"A": 4}), 1193: (5, {"A": 5})}}),
                    5: ("Dan Berkner", {"1001": {1203: (6, {"A": 6})}}),
                    6: ("Anderson", {"1001": {1213: (30, {"B": 30})}}),
                    7: ("Lisa Anderson", {"1001": {1213: (9, {"A": 9})}}),
                },
            )
            self.assertEqual(session.query(Distribution).count(), 6)
            self.assertEqual(session.query(TermDistribution).count(), 8)


class MergeProfessorsSplitByAccentsOrPunctuationTest(unittest.TestCase):
    def test_the_listed_spellings_become_the_kept_name_with_every_term(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)

        def new_class(course_num):
            return ClassDistribution(campus="UMNTC", dept_abbr="SPAN", course_num=course_num, class_desc="Spanish", total_students=0, total_grades={})

        def taught(class_dist, terms):
            return Distribution(
                classdist=class_dist,
                term_dists=[TermDistribution(term=term, students=sum(grades.values()), grades=grades) for term, grades in terms.items()],
            )

        rmp = "https://www.ratemyprofessors.com/professor/"
        with Session(engine) as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="SPAN", dept_name="Spanish"))
            shared, composition, survey = new_class("1003"), new_class("3015W"), new_class("1001")
            session.add_all(
                [
                    Professor(
                        id=1,
                        name="Vivian Franco Diaz",
                        RMP_score=4.8,
                        RMP_diff=4.0,
                        RMP_link=rmp + "1",
                        dists=[taught(shared, {1179: {"A": 10}, 1233: {"A": 2}}), taught(composition, {1189: {"B": 6}})],
                    ),
                    Professor(id=2, name="Vivian Franco Díaz", dists=[taught(shared, {1233: {"A": 7, "B": 1}})]),
                    # The rated page is the kept one, so it keeps its own rating.
                    Professor(id=3, name="Milagros Gómez", RMP_score=1.5, RMP_link=rmp + "3", dists=[taught(survey, {1243: {"A": 3}})]),
                    Professor(id=4, name="Milagros Gomez", RMP_score=4.0, RMP_link=rmp + "4", dists=[taught(survey, {1253: {"A": 5}})]),
                    # Not in the list, so they stay two professors even with a class in common.
                    Professor(id=5, name="Maria Sanchez Muniz", dists=[taught(survey, {1189: {"B": 30}})]),
                    Professor(id=6, name="María Sánchez Muñiz", dists=[taught(survey, {1229: {"A": 9}})]),
                    # The kept name is not stored yet, so the professor takes it.
                    Professor(id=7, name="CJ Sinner", dists=[taught(survey, {1193: {"A": 4}})]),
                ]
            )
            session.commit()

        upgrade(engine, "f1c6a8d93e27_merge_professors_split_by_accents_or_punctuation.py")

        with Session(engine) as session:
            professors = {
                prof.id: (
                    prof.name,
                    prof.RMP_score,
                    prof.RMP_link,
                    {
                        dist.classdist.course_num: {term_dist.term: (term_dist.students, term_dist.grades) for term_dist in dist.term_dists}
                        for dist in prof.dists
                    },
                )
                for prof in session.query(Professor)
            }
            self.assertEqual(
                professors,
                {
                    2: (
                        "Vivian Franco Díaz",
                        4.8,
                        rmp + "1",
                        {"1003": {1179: (10, {"A": 10}), 1233: (10, {"A": 9, "B": 1})}, "3015W": {1189: (6, {"B": 6})}},
                    ),
                    4: ("Milagros Gomez", 4.0, rmp + "4", {"1001": {1243: (3, {"A": 3}), 1253: (5, {"A": 5})}}),
                    5: ("Maria Sanchez Muniz", None, None, {"1001": {1189: (30, {"B": 30})}}),
                    6: ("María Sánchez Muñiz", None, None, {"1001": {1229: (9, {"A": 9})}}),
                    7: ("C.J. Sinner", None, None, {"1001": {1193: (4, {"A": 4})}}),
                },
            )
            self.assertEqual(session.query(Distribution).count(), 6)
            self.assertEqual(session.query(TermDistribution).count(), 8)


class MergeProfessorsSplitByNicknameOrChangedSurnameTest(unittest.TestCase):
    def test_the_listed_names_become_the_kept_name_with_every_term(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)

        def new_class(course_num):
            return ClassDistribution(campus="UMNTC", dept_abbr="ANSC", course_num=course_num, class_desc="Animal Science", total_students=0, total_grades={})

        def taught(class_dist, terms):
            return Distribution(
                classdist=class_dist,
                term_dists=[TermDistribution(term=term, students=sum(grades.values()), grades=grades) for term, grades in terms.items()],
            )

        rmp = "https://www.ratemyprofessors.com/professor/"
        with Session(engine) as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="ANSC", dept_name="Animal Science"))
            shared, seminar, survey = new_class("2015"), new_class("3007"), new_class("1101")
            session.add_all(
                [
                    # A nickname: the rating of the page that goes moves to the unrated page that stays.
                    Professor(
                        id=1,
                        name="Geoffrey Maas",
                        RMP_score=4.8,
                        RMP_diff=4.0,
                        RMP_link=rmp + "1",
                        dists=[taught(shared, {1179: {"A": 10}, 1233: {"A": 2}}), taught(seminar, {1189: {"B": 6}})],
                    ),
                    Professor(id=2, name="Geoff Maas", dists=[taught(shared, {1233: {"A": 7, "B": 1}})]),
                    # A changed surname: the rated page is the kept one, so it keeps its own rating.
                    Professor(id=3, name="Paul Rouzer", RMP_score=1.5, RMP_link=rmp + "3", dists=[taught(survey, {1243: {"A": 3}})]),
                    Professor(id=4, name="Morgan Rouzer", RMP_score=4.0, RMP_link=rmp + "4", dists=[taught(survey, {1253: {"A": 5}})]),
                    # Not in the list, so they stay two professors even with a class in common.
                    Professor(id=5, name="Rielle Swanson", dists=[taught(survey, {1189: {"B": 30}})]),
                    Professor(id=6, name="Rielle Perttu", dists=[taught(survey, {1229: {"A": 9}})]),
                    # The kept name is not stored yet, so the professor takes it.
                    Professor(id=7, name="Christine Schilling", dists=[taught(survey, {1193: {"A": 4}})]),
                ]
            )
            session.commit()

        upgrade(engine, "a3d9f6c17e42_merge_professors_split_by_nickname_or_changed_surname.py")

        with Session(engine) as session:
            professors = {
                prof.id: (
                    prof.name,
                    prof.RMP_score,
                    prof.RMP_link,
                    {
                        dist.classdist.course_num: {term_dist.term: (term_dist.students, term_dist.grades) for term_dist in dist.term_dists}
                        for dist in prof.dists
                    },
                )
                for prof in session.query(Professor)
            }
            self.assertEqual(
                professors,
                {
                    2: (
                        "Geoff Maas",
                        4.8,
                        rmp + "1",
                        {"2015": {1179: (10, {"A": 10}), 1233: (10, {"A": 9, "B": 1})}, "3007": {1189: (6, {"B": 6})}},
                    ),
                    4: ("Morgan Rouzer", 4.0, rmp + "4", {"1101": {1243: (3, {"A": 3}), 1253: (5, {"A": 5})}}),
                    5: ("Rielle Swanson", None, None, {"1101": {1189: (30, {"B": 30})}}),
                    6: ("Rielle Perttu", None, None, {"1101": {1229: (9, {"A": 9})}}),
                    7: ("Christine Schilling-Louzek", None, None, {"1101": {1193: (4, {"A": 4})}}),
                },
            )
            self.assertEqual(session.query(Distribution).count(), 6)
            self.assertEqual(session.query(TermDistribution).count(), 8)

    def test_every_merged_pair_is_listed_for_the_import(self):
        merged = load_migration("a3d9f6c17e42_merge_professors_split_by_nickname_or_changed_surname.py").NAME_VARIANTS

        self.assertEqual(len(merged), 39)
        self.assertEqual({variant: professor_name_variants.get(variant) for variant in merged}, merged)


class NameProfessorsStoredByARomanNumeralTest(unittest.TestCase):
    MIGRATION = "b2f7c4a9d1e6_name_professors_stored_by_a_roman_numeral.py"

    def test_the_listed_names_get_their_first_name_and_keep_their_terms(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)

        def taught(class_dist, terms):
            return Distribution(
                classdist=class_dist,
                term_dists=[TermDistribution(term=term, students=sum(grades.values()), grades=grades) for term, grades in terms.items()],
            )

        with Session(engine) as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="COMM", dept_name="Communication Studies"))
            speaking = ClassDistribution(campus="UMNTC", dept_abbr="COMM", course_num="1101", class_desc="Public Speaking", total_students=0, total_grades={})
            session.add_all(
                [
                    Professor(id=1, name="IV Lassiter", dists=[taught(speaking, {1199: {"A": 25}})]),
                    # The row of the terms imported since stays apart: it is not merged.
                    Professor(id=2, name="Jack Lassiter", RMP_score=5.0, dists=[taught(speaking, {1229: {"A": 13}})]),
                    Professor(id=3, name="II Woods", dists=[taught(speaking, {1213: {"B": 118}})]),
                    Professor(id=4, name="III Tanaka", dists=[taught(speaking, {1203: {"A": 6}})]),  # not listed
                ]
            )
            session.commit()

        upgrade(engine, self.MIGRATION)
        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            professors = {
                prof.id: (
                    prof.name,
                    prof.RMP_score,
                    {dist.classdist.course_num: {term_dist.term: (term_dist.students, term_dist.grades) for term_dist in dist.term_dists} for dist in prof.dists},
                )
                for prof in session.query(Professor)
            }
        self.assertEqual(
            professors,
            {
                1: ("Jack Lassiter IV", None, {"1101": {1199: (25, {"A": 25})}}),
                2: ("Jack Lassiter", 5.0, {"1101": {1229: (13, {"A": 13})}}),
                3: ("Timothy Woods", None, {"1101": {1213: (118, {"B": 118})}}),
                4: ("III Tanaka", None, {"1101": {1203: (6, {"A": 6})}}),
            },
        )

    def test_every_renamed_name_is_listed_for_the_import(self):
        renamed = load_migration(self.MIGRATION).FULL_NAMES

        self.assertEqual(len(renamed), 4)
        self.assertEqual({stored_name: professor_name_variants.get(stored_name) for stored_name in renamed}, renamed)


class TagWritingIntensiveAndHonorsClassesBySuffixTest(unittest.TestCase):
    def test_the_listed_classes_get_the_tag_of_their_suffix(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)

        def new_class(campus, dept_abbr, course_num, libeds=()):
            return ClassDistribution(
                campus=campus, dept_abbr=dept_abbr, course_num=course_num, class_desc="Class", total_students=0, total_grades={}, libeds=list(libeds)
            )

        with Session(engine) as session:
            writing_intensive, literature = Libed(name="Writing Intensive"), Libed(name="Literature")
            session.add_all(
                [
                    DepartmentDistribution(campus=campus, dept_abbr=dept_abbr, dept_name=dept_abbr)
                    for campus, dept_abbr in (("UMNTC", "MGMT"), ("UMNTC", "JOUR"), ("UMNTC", "ALL"), ("UMNMO", "MGMT"))
                ]
            )
            session.add_all(
                [
                    new_class("UMNTC", "MGMT", "3033W"),
                    new_class("UMNTC", "MGMT", "1005H"),
                    new_class("UMNTC", "JOUR", "3004V", [writing_intensive]),  # already tagged as writing intensive
                    new_class("UMNTC", "ALL", "3441W", [literature]),
                    new_class("UMNTC", "MGMT", "3001"),
                    new_class("UMNTC", "MGMT", "3010W"),  # not listed
                    new_class("UMNMO", "MGMT", "3033W"),  # listed on UMNTC only
                ]
            )
            session.commit()

        upgrade(engine, "f7c2b8d14e96_tag_writing_intensive_and_honors_classes_by_suffix.py")
        upgrade(engine, "f7c2b8d14e96_tag_writing_intensive_and_honors_classes_by_suffix.py")

        with Session(engine) as session:
            tags = {
                (class_dist.campus, class_dist.dept_abbr, class_dist.course_num): sorted(libed.name for libed in class_dist.libeds)
                for class_dist in session.query(ClassDistribution)
            }
            libed_names = sorted(libed.name for libed in session.query(Libed))
        self.assertEqual(libed_names, ["Honors", "Literature", "Writing Intensive"])
        self.assertEqual(
            tags,
            {
                ("UMNTC", "MGMT", "3033W"): ["Writing Intensive"],
                ("UMNTC", "MGMT", "1005H"): ["Honors"],
                ("UMNTC", "JOUR", "3004V"): ["Honors", "Writing Intensive"],
                ("UMNTC", "ALL", "3441W"): ["Literature", "Writing Intensive"],
                ("UMNTC", "MGMT", "3001"): [],
                ("UMNTC", "MGMT", "3010W"): [],
                ("UMNMO", "MGMT", "3033W"): [],
            },
        )


class RestoreTagsFromEarlierCatalogTermsTest(unittest.TestCase):
    MIGRATION = "b5d9e3a7c241_restore_tags_from_earlier_catalog_terms.py"

    def test_listed_classes_get_the_tags_of_their_last_catalog_term(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)

        def new_class(campus, dept_abbr, course_num, libeds=()):
            return ClassDistribution(
                campus=campus, dept_abbr=dept_abbr, course_num=course_num, class_desc="Class", total_students=0, total_grades={}, libeds=list(libeds)
            )

        with Session(engine) as session:
            literature, topics = Libed(name="Literature"), Libed(name="Topics Course")
            session.add_all(
                [
                    DepartmentDistribution(campus=campus, dept_abbr=dept_abbr, dept_name=dept_abbr)
                    for campus, dept_abbr in (("UMNTC", "BIOL"), ("UMNTC", "CI"), ("UMNTC", "HIST"), ("UMNDL", "BIOL"))
                ]
            )
            session.add_all(
                [
                    new_class("UMNTC", "BIOL", "1915"),
                    new_class("UMNTC", "BIOL", "1901"),  # listed with two tags
                    new_class("UMNTC", "CI", "1124", [literature]),  # already has one of its two tags
                    new_class("UMNTC", "HIST", "3020", [topics]),  # tagged since
                    new_class("UMNTC", "HIST", "1001"),  # not listed
                    new_class("UMNDL", "BIOL", "1915"),  # listed on UMNTC only
                ]
            )
            session.commit()

        upgrade(engine, self.MIGRATION)
        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            tags = {
                (class_dist.campus, class_dist.dept_abbr, class_dist.course_num): sorted(libed.name for libed in class_dist.libeds)
                for class_dist in session.query(ClassDistribution)
            }
        self.assertEqual(
            tags,
            {
                ("UMNTC", "BIOL", "1915"): ["Freshman Seminar"],
                ("UMNTC", "BIOL", "1901"): ["Freshman Seminar", "Topics Course"],
                ("UMNTC", "CI", "1124"): ["Global Perspectives", "Literature"],
                ("UMNTC", "HIST", "3020"): ["Topics Course"],
                ("UMNTC", "HIST", "1001"): [],
                ("UMNDL", "BIOL", "1915"): [],
            },
        )

    def test_every_listed_tag_is_one_the_import_gives_and_each_class_has_one_last_term(self):
        listed = load_migration(self.MIGRATION).TAGGED_CLASSES
        terms_of_class = {}
        for term, tags in listed.items():
            for name, classes in tags.items():
                self.assertIn(name, libed_mapping.values())
                for dept_abbr, course_nums in classes.items():
                    for course_num in course_nums.split():
                        terms_of_class.setdefault((dept_abbr, course_num), set()).add(term)
        self.assertEqual({class_: terms for class_, terms in terms_of_class.items() if len(terms) > 1}, {})


class NewDatabaseTest(unittest.TestCase):
    def test_upgrading_an_empty_database_builds_the_shipped_tables_and_indexes(self):
        data_app = Path(__file__).resolve().parents[1]
        upgrade_to_head = (
            "import sys; from alembic import command; from alembic.config import Config;"
            " config = Config(sys.argv[1]); config.set_main_option('script_location', sys.argv[2]); command.upgrade(config, 'head')"
        )
        with tempfile.TemporaryDirectory() as root:
            # alembic.ini and db.Models open ../ProcessedData.db, so the upgrade runs from a folder beside no database.
            working_directory = Path(root, "data-app")
            working_directory.mkdir()
            subprocess.run(
                [sys.executable, "-c", upgrade_to_head, str(data_app / "alembic.ini"), str(data_app / "alembic")],
                cwd=working_directory,
                env={**os.environ, "PYTHONPATH": str(data_app)},
                check=True,
                capture_output=True,
            )
            built, shipped = (
                self.schema_and_revision(database) for database in (Path(root, "ProcessedData.db"), SHIPPED_DATABASE)
            )
        self.assertEqual(built, shipped)

    @staticmethod
    def schema_and_revision(database):
        with sqlite3.connect(f"file:{database}?mode=ro", uri=True) as connection:
            schema = connection.execute("SELECT type, name, tbl_name, sql FROM sqlite_master ORDER BY name").fetchall()
            return schema, connection.execute("SELECT version_num FROM alembic_version").fetchall()


class MatchCreditsToTheCurrentCatalogTest(unittest.TestCase):
    MIGRATION = "a9c4e7d25f13_match_credits_to_the_current_catalog.py"

    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)

        def new_class(campus, dept_abbr, course_num, cred_min, cred_max):
            return ClassDistribution(
                campus=campus, dept_abbr=dept_abbr, course_num=course_num, class_desc="Class", total_students=0, total_grades={}, cred_min=cred_min, cred_max=cred_max
            )

        with Session(self.engine) as session:
            session.add_all(
                [DepartmentDistribution(campus=campus, dept_abbr=dept_abbr, dept_name=dept_abbr) for campus in ("UMNTC", "UMNDL") for dept_abbr in ("MSMK", "PA", "PSY")]
            )
            session.add_all(
                [
                    new_class("UMNTC", "PA", "5631", 1.5, 1.5),
                    new_class("UMNTC", "MSMK", "6901", 0, 2),
                    new_class("UMNTC", "PSY", "8881", 4, 4),  # imported since with other credits
                    new_class("UMNTC", "PA", "5632", 1.5, 1.5),  # not listed
                    new_class("UMNDL", "PA", "5631", 1.5, 1.5),  # listed on UMNTC only
                ]
            )
            session.commit()

    def stored_credits(self):
        with self.engine.connect() as connection:
            return {
                (campus, dept_abbr, course_num): (cred_min, cred_max)
                for campus, dept_abbr, course_num, cred_min, cred_max in connection.exec_driver_sql(
                    "SELECT campus, dept_abbr, course_num, cred_min, cred_max FROM classdistribution"
                )
            }

    def test_listed_classes_holding_the_old_credits_get_the_catalog_credits(self):
        upgrade(self.engine, self.MIGRATION)
        upgrade(self.engine, self.MIGRATION)

        self.assertEqual(
            self.stored_credits(),
            {
                ("UMNTC", "PA", "5631"): (3, 3),
                ("UMNTC", "MSMK", "6901"): (2, 2),
                ("UMNTC", "PSY", "8881"): (4, 4),
                ("UMNTC", "PA", "5632"): (1.5, 1.5),
                ("UMNDL", "PA", "5631"): (1.5, 1.5),
            },
        )

        after = self.stored_credits()
        migration = load_migration(self.MIGRATION)
        with self.engine.begin() as connection, Operations.context(MigrationContext.configure(connection)):
            migration.downgrade()
        self.assertEqual(self.stored_credits(), after)

    def test_every_listed_class_changes_credits(self):
        listed = load_migration(self.MIGRATION).CATALOG_CREDITS
        self.assertEqual([class_ for class_, (stored, catalog) in listed.items() if stored == catalog], [])


class MatchTitlesAndDescriptionsToTheCurrentCatalogTest(unittest.TestCase):
    MIGRATION = "b6e1f4a92c57_match_titles_and_descriptions_to_the_current_catalog.py"
    OLD_TITLE = "Information Technology Governance and Assurance"

    def setUp(self):
        self.migration = load_migration(self.MIGRATION)
        self.old_ger_description = f"Intro. {self.migration.CATALOG_DESCRIPTIONS[('GER', '3633')][0]} Outro."
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)

        def new_class(campus, dept_abbr, course_num, class_desc, onestop_desc):
            return ClassDistribution(
                campus=campus, dept_abbr=dept_abbr, course_num=course_num, class_desc=class_desc, onestop_desc=onestop_desc, total_students=0, total_grades={}
            )

        with Session(self.engine) as session:
            session.add_all(
                [DepartmentDistribution(campus=campus, dept_abbr=dept_abbr, dept_name=dept_abbr) for campus in ("UMNTC", "UMNDL") for dept_abbr in ("GER", "IDSC", "MSBA")]
            )
            session.add_all(
                [
                    new_class("UMNTC", "IDSC", "4411", self.OLD_TITLE, f"{self.migration.CATALOG_DESCRIPTIONS[('IDSC', '4411')][0]}."),
                    new_class("UMNTC", "GER", "3633", "The Holocaust: Memory, Narrative, History", self.old_ger_description),
                    new_class("UMNTC", "MSBA", "6321", "Databases Today", "Imported since."),  # imported since with another title and description
                    new_class("UMNTC", "IDSC", "4412", self.OLD_TITLE, self.old_ger_description),  # not listed
                    new_class("UMNDL", "IDSC", "4411", self.OLD_TITLE, self.old_ger_description),  # listed on UMNTC only
                    new_class("UMNTC", "GER", "3634", "No Description", None),
                ]
            )
            session.commit()

    def stored_texts(self):
        with self.engine.connect() as connection:
            return {
                (campus, dept_abbr, course_num): (class_desc, onestop_desc)
                for campus, dept_abbr, course_num, class_desc, onestop_desc in connection.exec_driver_sql(
                    "SELECT campus, dept_abbr, course_num, class_desc, onestop_desc FROM classdistribution"
                )
            }

    def test_listed_classes_holding_the_old_text_get_the_catalog_text(self):
        before = self.stored_texts()
        upgrade(self.engine, self.MIGRATION)
        upgrade(self.engine, self.MIGRATION)

        after = self.stored_texts()
        self.assertEqual(
            after.pop(("UMNTC", "IDSC", "4411")),
            ("Accounting Information Systems & IT Governance", self.migration.CATALOG_DESCRIPTIONS[("IDSC", "4411")][1]),
        )
        self.assertEqual(
            after.pop(("UMNTC", "GER", "3633")), ("The Holocaust: Memory, Narrative, History", self.migration.CATALOG_DESCRIPTIONS[("GER", "3633")][1])
        )
        self.assertEqual(after, {class_: texts for class_, texts in before.items() if class_ in after})

        after = self.stored_texts()
        with self.engine.begin() as connection, Operations.context(MigrationContext.configure(connection)):
            self.migration.downgrade()
        self.assertEqual(self.stored_texts(), after)

    def test_every_listed_text_is_what_an_import_stores(self):
        for class_, (stored, catalog) in self.migration.CATALOG_TITLES.items():
            with self.subTest(class_=class_):
                self.assertNotEqual(stored, catalog)
                self.assertEqual(ClassDistribution(class_desc=catalog).class_desc, catalog)
        for class_, (stored_phrase, catalog) in self.migration.CATALOG_DESCRIPTIONS.items():
            with self.subTest(class_=class_):
                self.assertNotIn(stored_phrase.lower(), catalog.lower())  # SQLite's LIKE matches whatever the case
                self.assertEqual(ClassDistribution(onestop_desc=catalog).onestop_desc, catalog)

    def test_every_question_mark_in_a_listed_description_ends_a_question(self):
        descriptions = {class_: catalog for class_, (_, catalog) in self.migration.CATALOG_DESCRIPTIONS.items()}

        # Schedule Builder serves the same 18 question marks for these four classes, and none for the other 24.
        self.assertEqual(
            {class_: catalog.count("?") for class_, catalog in descriptions.items() if "?" in catalog},
            {("ANTH", "3043"): 10, ("ANTH", "4019"): 6, ("GER", "3104W"): 1, ("GER", "3655"): 1},
        )
        for class_, catalog in descriptions.items():
            with self.subTest(class_=class_):
                self.assertEqual(re.findall(r".{0,20}(?:(?<!\w)\?|\?(?![\s\u201d]|\Z)).{0,20}", catalog), [])


class ShippedDatabaseTest(unittest.TestCase):
    def test_every_class_listed_with_catalog_credits_has_them(self):
        listed = load_migration(MatchCreditsToTheCurrentCatalogTest.MIGRATION).CATALOG_CREDITS
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            stored = {
                (dept_abbr, course_num): (cred_min, cred_max)
                for dept_abbr, course_num, cred_min, cred_max in connection.execute(
                    "SELECT dept_abbr, course_num, cred_min, cred_max FROM classdistribution WHERE campus = 'UMNTC'"
                )
            }

        self.assertEqual({class_: stored.get(class_) for class_ in listed}, {class_: catalog for class_, (_, catalog) in listed.items()})

    def test_every_class_listed_with_a_catalog_title_or_description_has_it(self):
        migration = load_migration(MatchTitlesAndDescriptionsToTheCurrentCatalogTest.MIGRATION)
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            stored = {
                (dept_abbr, course_num): (class_desc, onestop_desc)
                for dept_abbr, course_num, class_desc, onestop_desc in connection.execute(
                    "SELECT dept_abbr, course_num, class_desc, onestop_desc FROM classdistribution WHERE campus = 'UMNTC'"
                )
            }

        self.assertEqual(
            {class_: stored[class_][0] for class_ in migration.CATALOG_TITLES}, {class_: catalog for class_, (_, catalog) in migration.CATALOG_TITLES.items()}
        )
        self.assertEqual(
            {class_: stored[class_][1] for class_ in migration.CATALOG_DESCRIPTIONS},
            {class_: catalog for class_, (_, catalog) in migration.CATALOG_DESCRIPTIONS.items()},
        )

    def test_every_class_listed_with_a_tag_of_an_earlier_catalog_term_has_it(self):
        listed = load_migration(RestoreTagsFromEarlierCatalogTermsTest.MIGRATION).TAGGED_CLASSES
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            tagged = set(
                connection.execute(
                    "SELECT libed.name, dept_abbr, course_num FROM classdistribution"
                    " JOIN libedAssociationTable ON right_id = classdistribution.id JOIN libed ON libed.id = left_id"
                    " WHERE campus = 'UMNTC'"
                )
            )

        untagged = [
            (name, dept_abbr, course_num)
            for tags in listed.values()
            for name, classes in tags.items()
            for dept_abbr, course_nums in classes.items()
            for course_num in course_nums.split()
            if (name, dept_abbr, course_num) not in tagged
        ]
        self.assertEqual(untagged, [])

    def test_every_class_listed_for_a_suffix_tag_has_it(self):
        listed = load_migration("f7c2b8d14e96_tag_writing_intensive_and_honors_classes_by_suffix.py").TAGGED_CLASSES
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            tagged = set(
                connection.execute(
                    "SELECT libed.name, dept_abbr, course_num FROM classdistribution"
                    " JOIN libedAssociationTable ON right_id = classdistribution.id JOIN libed ON libed.id = left_id"
                    " WHERE campus = 'UMNTC'"
                )
            )

        untagged = [
            (name, dept_abbr, course_num)
            for name, classes in listed.items()
            for dept_abbr, course_nums in classes.items()
            for course_num in course_nums.split()
            if (name, dept_abbr, course_num) not in tagged
        ]
        self.assertEqual(untagged, [])

    def test_no_listed_name_variant_is_stored_next_to_the_kept_name(self):
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            stored = {name.casefold() for (name,) in connection.execute("SELECT name FROM professor")}

        self.assertEqual([variant for variant in professor_name_variants if variant.casefold() in stored], [])
        self.assertEqual([kept_name for kept_name in professor_name_variants.values() if kept_name.casefold() not in stored], [])

    def test_no_corrected_name_is_stored_as_the_source_files_spell_it(self):
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            stored = {name for (name,) in connection.execute("SELECT name FROM professor")}

        self.assertEqual([name for name in professor_name_corrections if name in stored], [])
        self.assertEqual([name for name in professor_name_corrections.values() if name not in stored], [])

    def test_no_class_stores_a_rating_of_zero(self):
        scores = " OR ".join(f"json_extract(srt_vals, '$.{score}') = 0" for score in SCORES)
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            zero_rated = connection.execute(f"SELECT campus, dept_abbr, course_num FROM classdistribution WHERE {scores}").fetchall()
        self.assertEqual(zero_rated, [])

    def test_every_class_has_a_department_the_import_knows(self):
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            of_classes = set(connection.execute("SELECT DISTINCT campus, dept_abbr FROM classdistribution"))
            stored = set(connection.execute("SELECT campus, dept_abbr FROM departmentdistribution"))

            with_grades = set(connection.execute("SELECT DISTINCT campus, dept_abbr FROM classdistribution WHERE total_students > 0"))
            named_by_code = set(connection.execute("SELECT campus, dept_abbr FROM departmentdistribution WHERE dept_name = dept_abbr"))

        self.assertEqual(sorted(of_classes - stored), [])
        # A class without grades may be in a department the import has no name for, stored under its code.
        self.assertEqual(sorted(dept for dept in with_grades if dept[1] not in dept_mapping.get(dept[0], {})), [])
        self.assertEqual(sorted(dept for dept in named_by_code if dept[1] in dept_mapping.get(dept[0], {})), [])

    def test_no_listed_word_is_stored_with_its_question_mark(self):
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            texts = [text for row in connection.execute("SELECT class_desc, onestop_desc FROM classdistribution") for text in row if text]

        self.assertEqual([text for text in texts if repair_lost_words(text) != text], [])

    def test_no_description_is_stored_with_punctuation_the_importer_repairs(self):
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            descriptions = [text for (text,) in connection.execute("SELECT onestop_desc FROM classdistribution WHERE onestop_desc IS NOT NULL")]

        self.assertEqual([text for text in descriptions if repair_punctuation(text) != text], [])

    def test_no_description_is_stored_with_a_slip_the_importer_repairs(self):
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            descriptions = [text for (text,) in connection.execute("SELECT onestop_desc FROM classdistribution WHERE onestop_desc IS NOT NULL")]

        self.assertEqual([text for text in descriptions if repair_catalog_slips(text) != text], [])


class UseFullDepartmentNamesTest(unittest.TestCase):
    def test_truncated_twin_cities_names_are_completed_and_other_names_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        names = {
            ("UMNTC", "CSCL"): "Cultural Stdy/Comparative Lit",
            ("UMNTC", "CNRC"): "Classical/Near Eastern Rel/Cul",
            ("UMNTC", "CNES"): "Classical and Near Eastern Religions and Cultures",
            ("UMNTC", "MBA"): "Master of Business Admin",
            ("UMNDL", "MBA"): "Master of Business Admin",
            ("UMNCR", "HSCI"): "Health Science",
        }
        with Session(engine) as session:
            session.add_all(
                [DepartmentDistribution(campus=campus, dept_abbr=dept_abbr, dept_name=name) for (campus, dept_abbr), name in names.items()]
            )
            session.commit()

        upgrade(engine, "a1f7c3e92d54_use_full_department_names.py")

        with Session(engine) as session:
            stored = {(dept.campus, dept.dept_abbr): dept.dept_name for dept in session.query(DepartmentDistribution)}
        self.assertEqual(
            stored,
            {
                **names,
                ("UMNTC", "CSCL"): "Cultural Studies and Comparative Literature",
                ("UMNTC", "CNRC"): "Classical and Near Eastern Religions and Cultures",
                ("UMNTC", "MBA"): "Master of Business Administration",
            },
        )


class UseFullNamesForSixMoreDepartmentsTest(unittest.TestCase):
    MIGRATION = "a8d4f2c61b93_use_full_names_for_six_more_departments.py"

    def test_cut_off_twin_cities_names_are_completed_and_other_names_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        names = {
            ("UMNTC", "CFAN"): "Col of Food, Agr & Nat Res Sci",
            ("UMNTC", "EDHD"): "Educational/Human Development",
            ("UMNTC", "MLK"): "Martin Luther King, Jr Program",
            ("UMNTC", "MSID"): "MN Studies in Intl Devel Prog",
            ("UMNTC", "SAPH"): "Social and Administrative Pharmacy",
            ("UMNDL", "EDHD"): "Educational/Human Development",
        }
        with Session(engine) as session:
            session.add_all(
                DepartmentDistribution(campus=campus, dept_abbr=dept_abbr, dept_name=dept_name) for (campus, dept_abbr), dept_name in names.items()
            )
            session.commit()

        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            stored = {(dept.campus, dept.dept_abbr): dept.dept_name for dept in session.query(DepartmentDistribution)}
        self.assertEqual(
            stored,
            {
                **names,
                ("UMNTC", "CFAN"): "College of Food, Agricultural and Natural Resource Sciences",
                ("UMNTC", "EDHD"): "Education and Human Development",
                ("UMNTC", "MLK"): "Rev. Dr. Martin Luther King, Jr. Program",
            },
        )

    def test_the_shipped_database_and_new_imports_use_the_full_names(self):
        spec = importlib.util.spec_from_file_location(Path(self.MIGRATION).stem, VERSIONS / self.MIGRATION)
        migration = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(migration)
        full_names = {dept_abbr: full for dept_abbr, (_, full) in migration.FULL_NAMES.items()}

        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            stored = dict(connection.execute("SELECT dept_abbr, dept_name FROM departmentdistribution WHERE campus = 'UMNTC'"))

        self.assertEqual({dept_abbr: stored[dept_abbr] for dept_abbr in full_names}, full_names)
        self.assertEqual({dept_abbr: dept_mapping["UMNTC"][dept_abbr] for dept_abbr in full_names}, full_names)



class UseFullNamesForThreeMoreDepartmentsTest(unittest.TestCase):
    MIGRATION = "e6c1b9a47f32_use_full_names_for_three_more_departments.py"

    def test_abbreviated_names_are_completed_and_other_names_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        names = {
            ("UMNDL", "MBA"): "Master of Business Admin",
            ("UMNCR", "ITM"): "Information Technology Mgmt",
            ("UMNTC", "MBA"): "Master of Business Administration",
            ("UMNTC", "MSID"): "MN Studies in Intl Devel Prog",
            ("UMNDL", "ITM"): "Information Technology Mgmt",
            ("UMNCR", "MGMT"): "Management",
        }
        with Session(engine) as session:
            session.add_all(
                DepartmentDistribution(campus=campus, dept_abbr=dept_abbr, dept_name=dept_name) for (campus, dept_abbr), dept_name in names.items()
            )
            session.commit()

        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            stored = {(dept.campus, dept.dept_abbr): dept.dept_name for dept in session.query(DepartmentDistribution)}
        self.assertEqual(
            stored,
            {
                **names,
                ("UMNDL", "MBA"): "Master of Business Administration",
                ("UMNCR", "ITM"): "Information Technology Management",
                ("UMNTC", "MSID"): "Minnesota Studies in International Development Program",
            },
        )

    def test_the_shipped_database_and_new_imports_use_the_full_names(self):
        full_names = {dept: full for dept, (_, full) in load_migration(self.MIGRATION).FULL_NAMES.items()}

        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            stored = {(campus, dept_abbr): dept_name for campus, dept_abbr, dept_name in connection.execute("SELECT campus, dept_abbr, dept_name FROM departmentdistribution")}

        self.assertEqual({dept: stored[dept] for dept in full_names}, full_names)
        self.assertEqual({(campus, dept_abbr): dept_mapping[campus][dept_abbr] for campus, dept_abbr in full_names}, full_names)



class RenameCnesToItsOwnNameTest(unittest.TestCase):
    MIGRATION = "b4e7c1a93d58_rename_cnes_to_its_own_name.py"

    def test_only_cnes_is_renamed(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        names = {
            ("UMNTC", "CNES"): "Classical and Near Eastern Religions and Cultures",
            ("UMNTC", "CNRC"): "Classical and Near Eastern Religions and Cultures",
            ("UMNTC", "CLAS"): "Classics",
        }
        with Session(engine) as session:
            session.add_all(
                DepartmentDistribution(campus=campus, dept_abbr=dept_abbr, dept_name=dept_name) for (campus, dept_abbr), dept_name in names.items()
            )
            session.commit()

        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            stored = {(dept.campus, dept.dept_abbr): dept.dept_name for dept in session.query(DepartmentDistribution)}
        self.assertEqual(stored, {**names, ("UMNTC", "CNES"): "Classical and Near Eastern Studies"})

    def test_the_shipped_database_and_new_imports_use_the_name(self):
        own_name = load_migration(self.MIGRATION).OWN_NAME

        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            stored = connection.execute("SELECT dept_name FROM departmentdistribution WHERE campus = 'UMNTC' AND dept_abbr = 'CNES'").fetchone()[0]

        self.assertEqual(stored, own_name)
        self.assertEqual(dept_mapping["UMNTC"]["CNES"], own_name)


class RenameRmToRetailAndConsumerStudiesTest(unittest.TestCase):
    MIGRATION = "f5a1c9d27b46_rename_rm_to_retail_and_consumer_studies.py"

    def test_only_rm_is_renamed(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        names = {
            ("UMNTC", "RM"): "Retail Merchandising",
            ("UMNDL", "RM"): "Retail Merchandising",
            ("UMNTC", "ADES"): "Apparel Design",
        }
        with Session(engine) as session:
            session.add_all(
                DepartmentDistribution(campus=campus, dept_abbr=dept_abbr, dept_name=dept_name) for (campus, dept_abbr), dept_name in names.items()
            )
            session.commit()

        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            stored = {(dept.campus, dept.dept_abbr): dept.dept_name for dept in session.query(DepartmentDistribution)}
        self.assertEqual(stored, {**names, ("UMNTC", "RM"): "Retail and Consumer Studies"})

    def test_the_shipped_database_and_new_imports_use_the_name(self):
        current_name = load_migration(self.MIGRATION).CURRENT_NAME

        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            stored = connection.execute("SELECT dept_name FROM departmentdistribution WHERE campus = 'UMNTC' AND dept_abbr = 'RM'").fetchone()[0]

        self.assertEqual(stored, current_name)
        self.assertEqual(dept_mapping["UMNTC"]["RM"], current_name)


class NameAiaHilgerAsTheCleanerDoesTest(unittest.TestCase):
    MIGRATION = "d3b8f6a41c92_name_aia_hilger_as_the_cleaner_does.py"

    def professors_after_upgrade(self, names):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        with Session(engine) as session:
            session.add_all(Professor(id=prof_id, name=name) for prof_id, name in names.items())
            session.commit()

        upgrade(engine, self.MIGRATION)
        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            return {prof.id: prof.name for prof in session.query(Professor)}

    def test_only_aia_hilger_is_renamed_and_keeps_his_row(self):
        names = {4: "AIA Hilger", 5: "Sarah Hilger", 6: "AIA Larson", 7: "A Adams"}

        self.assertEqual(self.professors_after_upgrade(names), {**names, 4: "A Hilger"})

    def test_a_row_an_import_added_under_the_name_since_is_merged_into_his(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        with Session(engine) as session:
            session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="CMGT", dept_name="Construction Management"))
            taught_before, taught_since = (
                ClassDistribution(campus="UMNTC", dept_abbr="CMGT", course_num=course_num, class_desc="", total_students=0, total_grades={})
                for course_num in ("4011", "4031")
            )
            stored, added = Professor(id=4, name="AIA Hilger"), Professor(id=9, name="A Hilger")
            session.add_all(
                [
                    Distribution(classdist=taught_before, prof=stored, term_dists=[TermDistribution(term=1265, students=30, grades={"A": 30})]),
                    Distribution(classdist=taught_before, prof=added, term_dists=[TermDistribution(term=1269, students=20, grades={"A": 20})]),
                    Distribution(classdist=taught_since, prof=added, term_dists=[TermDistribution(term=1269, students=10, grades={"B": 10})]),
                ]
            )
            session.commit()

        upgrade(engine, self.MIGRATION)
        upgrade(engine, self.MIGRATION)

        with Session(engine) as session:
            self.assertEqual([(prof.id, prof.name) for prof in session.query(Professor)], [(4, "A Hilger")])
            terms = sorted(
                (dist.professor_id, dist.classdist.course_num, term_dist.term, term_dist.students)
                for dist in session.query(Distribution)
                for term_dist in dist.term_dists
            )
        self.assertEqual(terms, [(4, "4011", 1265, 30), (4, "4011", 1269, 20), (4, "4031", 1269, 10)])

    def test_downgrade_changes_no_name(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        with Session(engine) as session:
            session.add(Professor(id=9, name="A Hilger"))
            session.commit()

        with engine.begin() as connection, Operations.context(MigrationContext.configure(connection)):
            load_migration(self.MIGRATION).downgrade()

        with Session(engine) as session:
            self.assertEqual([prof.name for prof in session.query(Professor)], ["A Hilger"])

    def test_the_shipped_database_and_new_imports_use_the_name(self):
        migration = load_migration(self.MIGRATION)

        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            stored = connection.execute("SELECT id, name FROM professor WHERE name LIKE '% Hilger' AND name NOT IN ('Sarah Hilger', 'Ryan Hilger')").fetchall()

        self.assertEqual(stored, [(4, migration.CLEANED_NAME)])
        self.assertEqual(professor_name_variants[migration.STORED_NAME], migration.CLEANED_NAME)


class AddRatingsFiledWithoutTheWTest(unittest.TestCase):
    def test_unrated_classes_get_their_ratings_and_rated_ones_are_kept(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)

        def new_class(campus, course_num, **rated):
            return ClassDistribution(campus=campus, dept_abbr="MKTG", course_num=course_num, class_desc="", total_students=0, total_grades={}, **rated)

        with Session(engine) as session:
            session.add_all(DepartmentDistribution(campus=campus, dept_abbr="MKTG", dept_name="Marketing") for campus in ("UMNTC", "UMNDL"))
            session.add_all(
                [
                    new_class("UMNTC", "4080W"),
                    new_class("UMNDL", "4080W"),
                    new_class("UMNTC", "4082W", srt_vals={"RECC": 5.5, "RESP": 271.0}),
                ]
            )
            session.commit()

        upgrade(engine, "d8a52f6c1b37_add_ratings_filed_without_the_w.py")

        with Session(engine) as session:
            srt_vals = {(c.campus, c.course_num): c.srt_vals for c in session.query(ClassDistribution)}
        self.assertEqual(srt_vals[("UMNTC", "4080W")]["RESP"], 1035.0)
        self.assertEqual(srt_vals[("UMNTC", "4080W")]["RECC"], 5.408666666666666)
        self.assertIsNone(srt_vals[("UMNDL", "4080W")])
        self.assertEqual(srt_vals[("UMNTC", "4082W")], {"RECC": 5.5, "RESP": 271.0})


class AddRatingsFiledUnderRetiredSubjectCodesTest(unittest.TestCase):
    MIGRATION = "c2e8f5b7a914_add_ratings_filed_under_retired_subject_codes.py"
    IMPORTED_SINCE = {"RECC": 5.5, "RESP": 4000.0}

    def setUp(self):
        self.migration = load_migration(self.MIGRATION)
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)

        def new_class(campus, dept_abbr, course_num, **rated):
            return ClassDistribution(campus=campus, dept_abbr=dept_abbr, course_num=course_num, class_desc="", total_students=0, total_grades={}, **rated)

        partial = self.migration.PREVIOUS_SRT_VALS
        with Session(self.engine) as session:
            session.add_all(
                DepartmentDistribution(campus=campus, dept_abbr=dept_abbr, dept_name=dept_abbr)
                for campus, dept_abbr in (("UMNTC", "SCO"), ("UMNDL", "SCO"), ("UMNTC", "OLPD"))
            )
            session.add_all(
                [
                    new_class("UMNTC", "SCO", "2550"),
                    new_class("UMNTC", "SCO", "3001", srt_vals=partial[("SCO", "3001")]),
                    new_class("UMNDL", "SCO", "3001", srt_vals={"RECC": 5.5, "RESP": 12.0}),
                    new_class("UMNTC", "SCO", "3045", srt_vals=self.IMPORTED_SINCE),
                    new_class("UMNTC", "SCO", "3041", srt_vals={"RECC": 5.5, "RESP": 271.0}),
                    new_class("UMNTC", "OLPD", "5011"),
                ]
            )
            session.commit()

    def srt_vals(self):
        with Session(self.engine) as session:
            return {(c.campus, c.dept_abbr, c.course_num): c.srt_vals for c in session.query(ClassDistribution)}

    def test_listed_classes_get_the_ratings_of_every_term_and_others_are_kept(self):
        upgrade(self.engine, self.MIGRATION)

        srt_vals = self.srt_vals()
        self.assertEqual(srt_vals[("UMNTC", "SCO", "2550")]["RESP"], 2497.0)
        self.assertEqual(srt_vals[("UMNTC", "SCO", "3001")]["RESP"], 3143.0)
        self.assertEqual(srt_vals[("UMNDL", "SCO", "3001")], {"RECC": 5.5, "RESP": 12.0})
        self.assertEqual(srt_vals[("UMNTC", "SCO", "3041")], {"RECC": 5.5, "RESP": 271.0})
        self.assertIsNone(srt_vals[("UMNTC", "OLPD", "5011")])

    def test_ratings_imported_since_are_kept(self):
        upgrade(self.engine, self.MIGRATION)

        self.assertEqual(self.srt_vals()[("UMNTC", "SCO", "3045")], self.IMPORTED_SINCE)

    def test_downgrade_restores_what_the_classes_held(self):
        before = self.srt_vals()
        upgrade(self.engine, self.MIGRATION)

        with self.engine.begin() as connection, Operations.context(MigrationContext.configure(connection)):
            self.migration.downgrade()

        self.assertEqual(self.srt_vals(), before)

    def test_migration_covers_exactly_the_listed_classes(self):
        listed = {
            (current, crse_nbr)
            for (_, current), crse_nbrs in srt_retired_subject_codes.items()
            for crse_nbr in crse_nbrs
        }
        self.assertEqual(set(self.migration.SRT_VALS), listed)
        self.assertLessEqual(set(self.migration.PREVIOUS_SRT_VALS), listed)


class TreatZeroEffortRatingsAsMissingTest(unittest.TestCase):
    MIGRATION = "d2b7f4a9c613_treat_zero_effort_ratings_as_missing.py"
    IMPORTED_SINCE = {"EFFORT": 0.0, "RECC": 5.5, "RESP": 4000.0}

    def setUp(self):
        self.migration = load_migration(self.MIGRATION)
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)

        def new_class(campus, dept_abbr, course_num, srt_vals):
            return ClassDistribution(campus=campus, dept_abbr=dept_abbr, course_num=course_num, class_desc="", total_students=0, total_grades={}, srt_vals=srt_vals)

        counted = self.migration.PREVIOUS_SRT_VALS
        with Session(self.engine) as session:
            session.add_all(
                DepartmentDistribution(campus=campus, dept_abbr=dept_abbr, dept_name=dept_abbr)
                for campus, dept_abbr in (("UMNTC", "NURS"), ("UMNTC", "PUBH"), ("UMNDL", "PUBH"))
            )
            session.add_all(
                [
                    new_class("UMNTC", "NURS", "8361", counted[("NURS", "8361")]),
                    new_class("UMNTC", "PUBH", "1003", counted[("PUBH", "1003")]),
                    new_class("UMNDL", "PUBH", "1003", counted[("PUBH", "1003")]),
                    new_class("UMNTC", "PUBH", "1004", self.IMPORTED_SINCE),
                    new_class("UMNTC", "PUBH", "3001", {"EFFORT": 0.0, "RECC": 5.5, "RESP": 12.0}),
                ]
            )
            session.commit()

    def srt_vals(self):
        with Session(self.engine) as session:
            return {(c.campus, c.dept_abbr, c.course_num): c.srt_vals for c in session.query(ClassDistribution)}

    def test_listed_classes_lose_the_zero_and_keep_their_other_ratings(self):
        before = self.srt_vals()
        upgrade(self.engine, self.MIGRATION)

        srt_vals = self.srt_vals()
        self.assertEqual(srt_vals[("UMNTC", "NURS", "8361")], {**before[("UMNTC", "NURS", "8361")], "EFFORT": 5.2828125})
        self.assertEqual(srt_vals[("UMNTC", "PUBH", "1003")], {**before[("UMNTC", "PUBH", "1003")], "EFFORT": None})

    def test_other_classes_and_ratings_imported_since_are_kept(self):
        before = self.srt_vals()
        upgrade(self.engine, self.MIGRATION)

        srt_vals = self.srt_vals()
        for unlisted in (("UMNDL", "PUBH", "1003"), ("UMNTC", "PUBH", "1004"), ("UMNTC", "PUBH", "3001")):
            self.assertEqual(srt_vals[unlisted], before[unlisted])

    def test_downgrade_restores_what_the_classes_held(self):
        before = self.srt_vals()
        upgrade(self.engine, self.MIGRATION)

        with self.engine.begin() as connection, Operations.context(MigrationContext.configure(connection)):
            self.migration.downgrade()

        self.assertEqual(self.srt_vals(), before)

    def test_migration_stores_what_the_import_stores(self):
        self.addCleanup(setattr, SRT, "dataframe", None)
        SRT.initialize(SRT_DATA)

        imported = {
            (dept_abbr, course_num): {score: None if pd.isna(value) else value for score, value in SRT.dataframe.loc[f"{dept_abbr} {course_num}"].items()}
            for dept_abbr, course_num in self.migration.SRT_VALS
        }
        self.assertEqual(self.migration.SRT_VALS, imported)


class RestoreRmpValuesOfExactlyNamedProfessorsTest(unittest.TestCase):
    MIGRATION = "d9a4c7e2b615_restore_rmp_values_of_exactly_named_professors.py"
    MILONE = (4.7, 1.8, "https://www.ratemyprofessors.com/professor/2441006")
    OTHER_PROFILE = (3.1, 2.2, "https://www.ratemyprofessors.com/professor/1")

    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as session:
            session.add_all(
                [
                    Professor(id=7, name="Anna Milone"),
                    Professor(id=1655, name="Corey Nelson", RMP_score=3.1, RMP_diff=2.2, RMP_link=self.OTHER_PROFILE[2]),
                    Professor(id=685, name="Renamed Since"),
                    Professor(id=2, name="Unknown Instructor"),
                ]
            )
            session.commit()

    def rmp_values(self):
        with Session(self.engine) as session:
            return {prof.id: (prof.RMP_score, prof.RMP_diff, prof.RMP_link) for prof in session.query(Professor)}

    def test_a_listed_professor_without_a_profile_gets_the_listed_one_under_any_id(self):
        upgrade(self.engine, self.MIGRATION)

        self.assertEqual(self.rmp_values()[7], self.MILONE)

    def test_a_profile_stored_since_another_name_and_unlisted_professors_are_kept(self):
        upgrade(self.engine, self.MIGRATION)

        rmp_values = self.rmp_values()
        self.assertEqual(rmp_values[1655], self.OTHER_PROFILE)
        self.assertEqual([rmp_values[prof_id] for prof_id in (685, 2)], [(None, None, None)] * 2)

    def test_no_profile_is_listed_for_two_professors(self):
        listed = load_migration(self.MIGRATION).RESTORED_PROFILES

        self.assertEqual(len({name for name, *_ in listed}), len(listed))
        self.assertEqual(len({profile_id for *_, profile_id in listed}), len(listed))

    def test_downgrade_keeps_every_profile(self):
        upgrade(self.engine, self.MIGRATION)
        upgraded = self.rmp_values()

        migration = load_migration(self.MIGRATION)
        with self.engine.begin() as connection, Operations.context(MigrationContext.configure(connection)):
            migration.downgrade()

        self.assertEqual(self.rmp_values(), upgraded)


class ClearRmpValuesOfDifferentlyNamedPeopleTest(unittest.TestCase):
    MIGRATION = "a4d7e1c93b58_clear_rmp_values_of_differently_named_people.py"

    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)

    def rmp_values(self, professors):
        with Session(self.engine) as session:
            session.add_all(professors)
            session.commit()
        upgrade(self.engine, self.MIGRATION)
        with Session(self.engine) as session:
            return {p.name: (p.RMP_score, p.RMP_diff, p.RMP_link) for p in session.query(Professor)}

    def test_listed_professors_lose_the_other_persons_profile_and_others_are_kept(self):
        adriana_bradford = "https://www.ratemyprofessors.com/professor/709844"
        own_profile = "https://www.ratemyprofessors.com/professor/2543210"

        values = self.rmp_values(
            [
                Professor(name="Bradford Delapena", RMP_score=4.9, RMP_diff=2.3, RMP_link=adriana_bradford),
                Professor(name="Gregory Pawloski", RMP_score=5.0, RMP_diff=1.4, RMP_link=own_profile),
                Professor(name="Jung Kim", RMP_score=3.0, RMP_diff=3.0, RMP_link="https://www.ratemyprofessors.com/professor/2411797"),
            ]
        )

        self.assertEqual(values["Bradford Delapena"], (None, None, None))
        self.assertEqual(values["Gregory Pawloski"], (5.0, 1.4, own_profile))
        self.assertEqual(values["Jung Kim"], (3.0, 3.0, "https://www.ratemyprofessors.com/professor/2411797"))

    def test_a_listed_professor_matched_to_another_profile_since_keeps_it(self):
        own_profile = "https://www.ratemyprofessors.com/professor/2543210"

        values = self.rmp_values([Professor(name="Bradford Delapena", RMP_score=4.1, RMP_diff=3.0, RMP_link=own_profile)])

        self.assertEqual(values["Bradford Delapena"], (4.1, 3.0, own_profile))

    def test_the_shipped_database_holds_none_of_the_listed_profiles(self):
        migration = load_migration(self.MIGRATION)
        connection = sqlite3.connect(SHIPPED_DATABASE)
        self.addCleanup(connection.close)

        for name, profile in migration.OTHER_PEOPLES_PROFILES:
            with self.subTest(name=name):
                stored = connection.execute("SELECT RMP_link FROM professor WHERE name = ?", (name,)).fetchall()
                self.assertNotIn((f"https://www.ratemyprofessors.com/professor/{profile}",), stored)


class DropLiberalEducationTagsNoClassHasTest(unittest.TestCase):
    def test_only_the_unused_tags_are_dropped(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        with Session(engine) as session:
            tagged_class = ClassDistribution(
                campus="UMNTC", dept_abbr="HIST", course_num="1011", class_desc="Class", total_students=0, total_grades={},
                libeds=[Libed(name="Historical Perspectives")],
            )
            session.add_all(
                [
                    DepartmentDistribution(campus="UMNTC", dept_abbr="HIST", dept_name="History"),
                    tagged_class,
                    Libed(name="Historical Perspective"),
                    Libed(name="International Perspective Theme"),
                    Libed(name="Literature"),  # no class here has it, but the catalog does
                ]
            )
            session.commit()

        upgrade(engine, "c5e8a1f47b29_drop_liberal_education_tags_no_class_has.py")
        upgrade(engine, "c5e8a1f47b29_drop_liberal_education_tags_no_class_has.py")

        with Session(engine) as session:
            self.assertEqual(sorted(libed.name for libed in session.query(Libed)), ["Historical Perspectives", "Literature"])
            self.assertEqual([libed.name for libed in session.query(ClassDistribution).one().libeds], ["Historical Perspectives"])

    def test_the_shipped_database_has_the_tags_the_import_creates(self):
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            names = [name for (name,) in connection.execute("SELECT name FROM libed")]
        self.assertCountEqual(names, set(libed_mapping.values()))



class DropRatingsRowsOfOtherClassesTest(unittest.TestCase):
    MIGRATION = "a3c7e9d15f48_drop_ratings_rows_of_other_classes.py"
    IMPORTED_SINCE = {"RECC": 5.5, "RESP": 12.0}

    def setUp(self):
        self.migration = load_migration(self.MIGRATION)
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)

        def new_class(campus, dept_abbr, course_num, srt_vals):
            return ClassDistribution(campus=campus, dept_abbr=dept_abbr, course_num=course_num, class_desc="", total_students=0, total_grades={}, srt_vals=srt_vals)

        mixed = self.migration.PREVIOUS_SRT_VALS
        with Session(self.engine) as session:
            session.add_all(
                DepartmentDistribution(campus=campus, dept_abbr=dept_abbr, dept_name=dept_abbr)
                for campus, dept_abbr in (("UMNTC", "MKTG"), ("UMNTC", "MICB"), ("UMNTC", "SPAN"), ("UMNDL", "MKTG"))
            )
            session.add_all(
                [
                    *(new_class("UMNTC", dept_abbr, course_num, mixed[(dept_abbr, course_num)]) for dept_abbr, course_num in (("MKTG", "6082"), ("MICB", "4235"), ("SPAN", "3972W"))),
                    new_class("UMNDL", "MKTG", "6082", mixed[("MKTG", "6082")]),
                    new_class("UMNTC", "MKTG", "6075", self.IMPORTED_SINCE),
                    new_class("UMNTC", "MKTG", "4080", mixed[("MKTG", "6082")]),
                ]
            )
            session.commit()

    def srt_vals(self):
        with Session(self.engine) as session:
            return {(c.campus, c.dept_abbr, c.course_num): c.srt_vals for c in session.query(ClassDistribution)}

    def test_listed_classes_get_the_ratings_of_their_single_row_terms(self):
        upgrade(self.engine, self.MIGRATION)

        srt_vals = self.srt_vals()
        for dept_abbr, course_num in (("MKTG", "6082"), ("MICB", "4235"), ("SPAN", "3972W")):
            self.assertEqual(srt_vals[("UMNTC", dept_abbr, course_num)], self.migration.SRT_VALS[(dept_abbr, course_num)])
        self.assertEqual(srt_vals[("UMNTC", "MKTG", "6082")]["RESP"], 139)

    def test_other_classes_and_ratings_imported_since_are_kept(self):
        before = self.srt_vals()
        upgrade(self.engine, self.MIGRATION)

        srt_vals = self.srt_vals()
        for unlisted in (("UMNDL", "MKTG", "6082"), ("UMNTC", "MKTG", "6075"), ("UMNTC", "MKTG", "4080")):
            self.assertEqual(srt_vals[unlisted], before[unlisted])

    def test_downgrade_restores_what_the_classes_held(self):
        before = self.srt_vals()
        upgrade(self.engine, self.MIGRATION)

        with self.engine.begin() as connection, Operations.context(MigrationContext.configure(connection)):
            self.migration.downgrade()

        self.assertEqual(self.srt_vals(), before)

    def test_ratings_file_has_one_row_a_term_for_the_listed_classes(self):
        ratings = pd.read_csv(SRT_DATA, usecols=[0, 1, 3], names=["SUBJECT", "CATALOG_NBR", "TERM"], header=0)
        for dept_abbr, course_num in self.migration.SRT_VALS:
            rows_a_term = ratings[(ratings["SUBJECT"] == dept_abbr) & (ratings["CATALOG_NBR"] == course_num)].groupby("TERM").size()
            self.assertFalse(rows_a_term.empty)
            self.assertEqual(rows_a_term[rows_a_term > 1].to_dict(), {}, f"{dept_abbr} {course_num}")

    def test_migration_stores_what_the_import_stores(self):
        self.addCleanup(setattr, SRT, "dataframe", None)
        SRT.initialize(SRT_DATA)

        imported = {(dept_abbr, course_num): SRT.dataframe.loc[f"{dept_abbr} {course_num}"].to_dict() for dept_abbr, course_num in self.migration.SRT_VALS}
        self.assertEqual(self.migration.SRT_VALS, imported)

    def test_the_shipped_database_holds_what_the_import_stores(self):
        with sqlite3.connect(SHIPPED_DATABASE) as connection:
            for (dept_abbr, course_num), srt_vals in self.migration.SRT_VALS.items():
                (stored,) = connection.execute(
                    "SELECT srt_vals FROM classdistribution WHERE campus = 'UMNTC' AND dept_abbr = ? AND course_num = ?", (dept_abbr, course_num)
                ).fetchone()
                # A later migration adds the responses behind each score.
                stored = {score: value for score, value in json.loads(stored).items() if score != "RESPONSES"}
                self.assertEqual(stored, srt_vals)


class CompactTheDatabaseFileTest(unittest.TestCase):
    MIGRATION = "a7d3c9e1f528_compact_the_database_file.py"

    def test_emptied_pages_leave_the_file_and_rows_stay(self):
        with tempfile.TemporaryDirectory() as root:
            database = Path(root, "ProcessedData.db")
            engine = create_engine(f"sqlite:///{database}")
            self.addCleanup(engine.dispose)
            Base.metadata.create_all(engine)
            with Session(engine) as session:
                session.add_all(Professor(name=f"Professor {number}", RMP_link="https://www.ratemyprofessors.com/professor/" * 50) for number in range(500))
                session.commit()
                session.query(Professor).filter(Professor.name != "Professor 7").delete()
                session.commit()
            size_with_emptied_pages = database.stat().st_size

            # Alembic's own run opens no transaction around a SQLite migration, and VACUUM cannot run inside one.
            with engine.connect() as connection, Operations.context(MigrationContext.configure(connection)):
                load_migration(self.MIGRATION).upgrade()

            with engine.connect() as connection:
                self.assertEqual(connection.exec_driver_sql("PRAGMA freelist_count").scalar(), 0)
            self.assertLess(database.stat().st_size, size_with_emptied_pages)
            with Session(engine) as session:
                self.assertEqual([professor.name for professor in session.query(Professor)], ["Professor 7"])

    def test_the_shipped_database_is_not_mostly_emptied_pages(self):
        # A migration that rebuilds or empties a table leaves its old pages in the file: end it with VACUUM as this one does.
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            (pages,) = connection.execute("PRAGMA page_count").fetchone()
            (emptied_pages,) = connection.execute("PRAGMA freelist_count").fetchone()
        self.assertLess(emptied_pages * 20, pages)


class CountResponsesBehindEachRatingTest(unittest.TestCase):
    MIGRATION = "e4a9c7d25b18_count_responses_behind_each_rating.py"
    RATED = {"DEEP_UND": 5.0, "STIM_INT": 5.0, "TECH_EFF": 5.0, "ACC_SUP": 5.0, "EFFORT": 5.0, "GRAD_STAND": 5.0, "RECC": 5.0, "RESP": 5.0}
    IMPORTED_SINCE = {**RATED, "RESPONSES": dict.fromkeys(CARD_SCORES, 3)}

    def setUp(self):
        self.migration = load_migration(self.MIGRATION)
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)

        def new_class(campus, course_num, srt_vals):
            return ClassDistribution(campus=campus, dept_abbr="AMES", course_num=course_num, class_desc="", total_students=0, total_grades={}, srt_vals=srt_vals)

        with Session(self.engine) as session:
            session.add_all(DepartmentDistribution(campus=campus, dept_abbr="AMES", dept_name="AMES") for campus in ("UMNTC", "UMNDL"))
            session.add_all(
                [
                    new_class("UMNTC", "4901W", self.RATED),
                    new_class("UMNDL", "4901W", self.RATED),
                    new_class("UMNTC", "1001", {**self.RATED, "EFFORT": None}),
                    new_class("UMNTC", "1002", self.IMPORTED_SINCE),
                    new_class("UMNTC", "1003", None),
                ]
            )
            session.commit()

    def srt_vals(self):
        with Session(self.engine) as session:
            return {(c.campus, c.course_num): c.srt_vals for c in session.query(ClassDistribution)}

    def test_each_score_gets_its_own_responses(self):
        upgrade(self.engine, self.MIGRATION)

        srt_vals = self.srt_vals()
        every = dict.fromkeys(CARD_SCORES, 5)
        self.assertEqual(srt_vals[("UMNTC", "4901W")], {**self.RATED, "RESPONSES": {**every, "STIM_INT": 4}})
        self.assertEqual(srt_vals[("UMNDL", "4901W")], {**self.RATED, "RESPONSES": every})
        self.assertEqual(srt_vals[("UMNTC", "1001")]["RESPONSES"], {**every, "EFFORT": 0})
        self.assertEqual(srt_vals[("UMNTC", "1002")], self.IMPORTED_SINCE)
        self.assertIsNone(srt_vals[("UMNTC", "1003")])

    def test_downgrade_restores_what_the_classes_held(self):
        before = self.srt_vals()
        upgrade(self.engine, self.MIGRATION)

        with self.engine.begin() as connection, Operations.context(MigrationContext.configure(connection)):
            self.migration.downgrade()

        self.assertEqual(self.srt_vals(), {**before, ("UMNTC", "1002"): self.RATED})

    def test_shipped_classes_hold_the_responses_the_import_counts(self):
        self.addCleanup(setattr, SRT, "dataframe", None)
        self.addCleanup(setattr, SRT, "responses", None)
        SRT.initialize(SRT_DATA)
        with sqlite3.connect(f"file:{SHIPPED_DATABASE}?mode=ro", uri=True) as connection:
            stored = {
                f"{dept_abbr} {course_num}": json.loads(responses)
                for dept_abbr, course_num, responses in connection.execute(
                    "SELECT dept_abbr, course_num, json_extract(srt_vals, '$.RESPONSES') FROM classdistribution WHERE json_type(srt_vals) = 'object'"
                )
            }

        named_as_filed = stored.keys() & set(SRT.responses.index)
        self.assertGreater(len(named_as_filed), 6000)
        self.assertEqual([name for name in named_as_filed if stored[name] != SRT.responses.loc[name].to_dict()], [])


if __name__ == "__main__":
    unittest.main()
