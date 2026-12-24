import re
import unicodedata

import pandas as pd
from db.Models import Session, ClassDistribution, DepartmentDistribution, Professor, Distribution, Libed, TermDistribution, and_
from collections import Counter, defaultdict
from collections.abc import Iterable, Mapping, Set
from nameparser import HumanName
from mapping.mappings import term_to_name, dept_mapping, libed_mapping

# An apostrophe can open a name ("'t Hooft"); other punctuation cannot.
LEADING_PUNCTUATION = re.compile(r"^[^\w'’]+")

class Process:
    @staticmethod
    def process_dist(x: pd.DataFrame) -> pd.DataFrame:
        """
        On a grouped element by FULL_NAME, TERM, and NAME (individual class taught by a specific professor) it will generate
        a distribution and associate it with the appropriate class distribution and professor. Should neither of those two exist
        then it will create them as well. If the department of the class doesn't exist then that will be created.

        :type x: pd.DataFrame
        """
        session = Session()
        prof_name = x["NAME"].iloc[0]
        dept_abbr = x["SUBJECT"].iloc[0]
        catalog_num = x["CATALOG_NBR"].iloc[0]
        class_descr = x["DESCR"].iloc[0]
        term = x["TERM"].iloc[0]
        campus = x["CAMPUS"].iloc[0]
        grade_hash = {
            'A':0, 
            'A+':0,
            'A-':0,
            'B': 0, 
            'B+': 0, 
            'B-': 0, 
            'C': 0, 
            'C+': 0, 
            'C-':0, 
            'D':0,
            'D+': 0, 
            'D-':0,
            'F':0,
            'N': 0, 
            'S': 0, 
            'P':0,
            'W': 0
        }
        grade_hash = x.groupby("CRSE_GRADE_OFF")["GRADE_HDCNT"].sum().to_dict()
        num_students = sum(grade_hash.values())
        # Begin Insertion
        class_dist = session.query(ClassDistribution).filter(and_(ClassDistribution.dept_abbr == dept_abbr, ClassDistribution.course_num == catalog_num, ClassDistribution.campus == campus)).first()
        # dept = session.query(DepartmentDistribution).filter(and_(DepartmentDistribution.dept_abbr == dept_abbr, DepartmentDistribution.campus == campus)).first()
        prof = session.query(Professor).filter(Professor.name == prof_name).first() or session.query(Professor).filter(Professor.name == "Unknown Instructor").first()
        if class_dist == None:
            class_dist = ClassDistribution(campus=campus,dept_abbr=dept_abbr,course_num=catalog_num,class_desc=class_descr,total_students=num_students,total_grades=grade_hash)
            session.add(class_dist)
            session.flush()
            print(f"[DIST Create] Created New Class Distribution {class_dist.dept_abbr} {class_dist.course_num}")
        else:
            class_dist.total_grades = Counter(class_dist.total_grades) + Counter(grade_hash)
            class_dist.total_students += num_students
            print(f"[DIST Update] Updated Class Distribution {class_dist.dept_abbr} {class_dist.course_num}")

        dist = session.query(Distribution).filter(Distribution.class_id == class_dist.id, Distribution.professor_id == prof.id).first()
        
        if dist == None:
            dist = Distribution(class_id = class_dist.id, professor_id = prof.id)
            session.add(dist)
            session.flush()
            print(f"[DIST Create] Created New Distribution Linking {class_dist.dept_abbr} {class_dist.course_num} to {prof.name}")

        if session.query(TermDistribution).filter(TermDistribution.term == term, TermDistribution.dist_id==dist.id).first() == None:
            term_dist = TermDistribution(students=num_students,grades=grade_hash,dist_id=dist.id, term=int(term))
            session.add(term_dist)
            session.commit()
            print(f"[TERM DIST Create] Added Term Distribution for {prof.name}'s {class_dist.dept_abbr} {class_dist.course_num} for {term_to_name(term)} with {term_dist.students} students.")

        session.close()
        return x
    
    @staticmethod
    def name_case(prof_name: str) -> str:
        """
        Gives name case to a name the source files wrote wholly in capitals or lowercase
        ("PATRICIA LORCIN", "liz thomson"); a name in mixed case is kept as given.
        """
        # A name without a vowel ("MT MT") is initials, which stay as the source spells them.
        # Decomposed, so an accented vowel ("JÖRG") counts as its base letter.
        if not set(unicodedata.normalize("NFD", prof_name.casefold())) & set("aeiouy"):
            return prof_name
        parsed = HumanName(prof_name)
        parsed.capitalize()
        recased = str(parsed)
        # Anything but a change of letter case means the parser rearranged the name.
        return recased if recased.casefold() == prof_name.casefold() else prof_name

    @staticmethod
    def without_leading_punctuation(prof_name: str) -> str:
        """
        Drops punctuation the source files put before a name: a person with a single name is listed
        as "Meixi,*", which the clean step turns into "* Meixi".
        """
        return LEADING_PUNCTUATION.sub("", prof_name) or prof_name

    @staticmethod
    def name_ends(name: str) -> tuple[str, ...]:
        """ The first and last word of a name, ignoring letter case. """
        words = name.casefold().split()
        return (*words[:1], *words[-1:])

    @staticmethod
    def differ_by_middle_name(name: str, other: str) -> bool:
        """
        Whether one name is the other without one or more of its middle names
        ("David Helwich", "David Cram Helwich"), ignoring letter case.
        """
        words, more_words = sorted((name.casefold().split(), other.casefold().split()), key=len)
        if len(words) < 2 or len(words) == len(more_words) or Process.name_ends(name) != Process.name_ends(other):
            return False
        remaining = iter(more_words)
        return all(word in remaining for word in words)

    @staticmethod
    def process_profs(prof_names: Iterable[str], classes_taught: Mapping[str, Set[tuple[str, str, str]]] | None = None) -> dict[str, str]:
        """
        Adds the professors that are not stored yet and returns the stored spelling of every name.
        Names are compared ignoring letter case: the source files spell the same person differently
        from term to term ("Neil McKay", "Neil Mckay"), and the first spelling stored is kept.
        The files also leave out a middle name in some terms ("David Helwich", "David Cram Helwich"):
        a name is the professor with the fuller name when the two differ only by a middle name and
        have taught the same class, exactly one fuller name fits, and at least one of the two is new.
        A stored professor then takes the fuller name. `classes_taught` gives the classes of each
        name in the file as (campus, subject, catalog number).
        A new name is stored in name case and without punctuation before it.
        """
        classes_taught = classes_taught or {}
        session = Session()
        stored_spellings = {}
        for professor in session.query(Professor).order_by(Professor.id):
            stored_spellings.setdefault(professor.name.casefold(), professor.name)

        # The classes of each stored professor, in the database and in this file.
        classes = defaultdict(set)
        stored_classes = (
            session.query(Professor.name, ClassDistribution.campus, ClassDistribution.dept_abbr, ClassDistribution.course_num)
            .join(Professor.dists)
            .join(Distribution.classdist)
        )
        for stored_name, *class_key in stored_classes:
            classes[stored_name].add(tuple(class_key))
        names = {prof_name: Process.without_leading_punctuation(prof_name) for prof_name in prof_names}
        spellings = dict(stored_spellings)
        for name in names.values():
            spellings.setdefault(name.casefold(), Process.name_case(name))
        for prof_name, name in names.items():
            classes[spellings[name.casefold()]] |= classes_taught.get(prof_name, set())

        same_ends = defaultdict(list)
        for spelling in spellings.values():
            same_ends[Process.name_ends(spelling)].append(spelling)

        def word_count(spelling: str) -> int:
            return len(spelling.split())

        stored = set(stored_spellings.values())
        fuller_names = {}
        # Shortest first, so a stored professor is renamed before a name that joins it is looked up.
        for spelling in sorted(spellings.values(), key=word_count):
            fuller = [
                other
                for other in same_ends[Process.name_ends(spelling)]
                if word_count(other) > word_count(spelling)
                and Process.differ_by_middle_name(spelling, other)
                and classes[spelling] & classes[other]
            ]
            if len(fuller) != 1 or (spelling in stored and fuller[0] in stored):
                continue
            fuller_names[spelling] = fuller[0]
            if spelling in stored:
                session.query(Professor).filter(Professor.name == spelling).update({Professor.name: fuller[0]})
                stored.add(fuller[0])
                print(f"[PROF Rename] Professor {spelling} is now {fuller[0]}.")

        def fullest_name(spelling: str) -> str:
            while spelling in fuller_names:
                spelling = fuller_names[spelling]
            return spelling

        for spelling in spellings.values():
            if spelling not in stored and spelling not in fuller_names:
                session.add(Professor(name=spelling))
                print(f"[PROF Create] Added New Professor {spelling}.")
        spellings = {prof_name: fullest_name(spellings[name.casefold()]) for prof_name, name in names.items()}
        session.commit()
        session.close()
        return spellings

    @staticmethod
    def process_dept(dept_tuple: tuple[str, str]) -> None:
        campus, dept_abbr = dept_tuple
        if campus not in dept_mapping:
            raise ValueError(f"[DEPT Error] Campus {campus} not found in department mapping.")
        if dept_abbr not in dept_mapping[campus]:
            raise ValueError(f"[DEPT Error] Department {dept_abbr} not found for campus {campus} in department mapping.")
        session = Session()
        dept = DepartmentDistribution(campus=campus, dept_abbr=dept_abbr,dept_name=dept_mapping[campus][dept_abbr])
        session.add(dept)
        session.commit()
        print(f"[DEPT Create] Added New Department {dept.dept_name} ({dept.dept_abbr}) for {dept.campus}.")
        session.close()
    
    @staticmethod
    def process_libeds() -> None:
        """ Adds all libeds as defined in libed_mapping to the database if they do not already exist."""
        session = Session()
        if len(session.query(Libed).all()) == 0:
            session.add_all([Libed(name=libed) for libed in set(libed_mapping.values())])
            session.commit()
        session.close()