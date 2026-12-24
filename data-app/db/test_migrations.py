import importlib.util
import unittest
from pathlib import Path

from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from db.Models import Base, ClassDistribution, DepartmentDistribution, Distribution, Professor, TermDistribution

VERSIONS = Path(__file__).parent.parent / "alembic" / "versions"


def upgrade(engine, filename):
    spec = importlib.util.spec_from_file_location(Path(filename).stem, VERSIONS / filename)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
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


if __name__ == "__main__":
    unittest.main()
