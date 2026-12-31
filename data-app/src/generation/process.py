import re
import unicodedata

import pandas as pd
from sqlalchemy import func, text
from db.Models import Session, ClassDistribution, DepartmentDistribution, Professor, Distribution, Libed, SmallSectionTerm, TermDistribution, and_
from collections import Counter
from collections.abc import Iterable
from nameparser import HumanName
from nameparser.config import CONSTANTS
from mapping.mappings import term_to_name, dept_mapping, libed_mapping, professor_name_corrections, professor_name_variants

# An apostrophe can open a name ("'t Hooft"); other punctuation cannot.
LEADING_PUNCTUATION = re.compile(r"^[^\w'’]+")
# The letter after the apostrophe of a one-letter prefix ("O'connell"); "Chang'aa" is spelled that way.
LETTER_AFTER_PREFIX = re.compile(r"^([A-Z]['’])([a-z])")
VOWELS = set("aeiouy")
# Lowercase words that belong in a name ("Linda de Jong", "Sandra van den Bosse").
PARTICLES = set(CONSTANTS.prefixes) | set(CONSTANTS.conjunctions) | {"den", "ten", "ter"}
# Capitals that are not a name: degrees and generational suffixes ("Larson DDS", "III Berini"),
# and the registrar's "first name unknown".
NOT_NAMES = set(CONSTANTS.suffix_acronyms) | set(CONSTANTS.suffix_not_acronyms) | {"fnu", "licsw"}
KEPT_NAMES = {
    variant.casefold(): kept_name for variant, kept_name in {**professor_name_variants, **professor_name_corrections}.items()
}
class Process:
    @staticmethod
    def process_new_terms(df: pd.DataFrame) -> None:
        """
        Stores the grades of every term in `df` that the database has no grades for yet.
        A term is stored whole or not at all, so a term cut short by a run that stopped is loaded by the next run.
        """
        for term, term_rows in df.groupby("TERM"):
            with Session() as session, session.begin():
                # Takes the write lock before looking, so an import running at the same time cannot store the term in between.
                session.execute(text("BEGIN IMMEDIATE"))
                if session.query(TermDistribution).filter(TermDistribution.term == int(term)).first():
                    continue
                for _, class_rows in term_rows.groupby(["NAME", "FULL_NAME", "CAMPUS"]):
                    Process.process_dist(class_rows, session)

    @staticmethod
    def stored_professors(session) -> dict:
        """The stored professors by name, as `process_small_sections` and `link_small_sections` look them up."""
        professors = {}
        for professor in session.query(Professor).order_by(Professor.id):
            professors.setdefault(professor.name.casefold(), professor)
        return professors

    @staticmethod
    def process_small_sections(df: pd.DataFrame) -> None:
        """
        Stores the sections with fewer than ten students in `df` as one row per class, instructor and term; a row
        that is already stored is left as it is. A class that has never had grades is stored first, with no
        students and the title of its latest term in `df`, so that it has a page that lists these sections; the
        grades of a later term are added to that same class. A stored class without grades takes the title of each
        term that is later than the ones it has stored, together with the sections of that term. A department that
        is not stored is stored with its class, by its name in `dept_mapping`, or by its code until it has one there.

        An instructor is one person by x500, whatever the spelling of the name, and by name without one. A row
        keeps the name the registrar lists and no professor: `link_small_sections` says whose page it links to.
        """
        with Session() as session:
            professor_names = {name: professor.name for name, professor in Process.stored_professors(session).items()}

        df = df.assign(CODE=list(zip(df["CAMPUS"], df["SUBJECT"], df["CATALOG_NBR"])))
        # In the stored spelling of a professor of that name, so that it reads the same here as on the cards above.
        df["INSTRUCTOR"] = [
            professor_names.get(Process.listed_name(name).casefold()) or Process.name_case(Process.listed_name(name))
            for name in df["NAME"]
        ]
        df["PERSON"] = df["INTERNET_ID"].fillna(df["INSTRUCTOR"])
        # The terms from the earliest, each stored whole with the titles it gives, so a stopped run leaves no class
        # with nothing to show or with the title of sections it does not list.
        for term, term_rows in df.groupby("TERM"):
            with Session() as session, session.begin():
                # Takes the write lock before looking, as process_new_terms does.
                session.execute(text("BEGIN IMMEDIATE"))
                classes = list(session.query(ClassDistribution))
                class_ids = {
                    (class_dist.campus, class_dist.dept_abbr, class_dist.course_num): class_dist.id for class_dist in classes
                }
                without_grades = {class_dist.id: class_dist for class_dist in classes if class_dist.total_students == 0}
                latest_terms = dict(
                    session.query(SmallSectionTerm.class_id, func.max(SmallSectionTerm.term)).group_by(SmallSectionTerm.class_id)
                )
                titles = dict(zip(term_rows["CODE"], term_rows["DESCR"]))
                departments = {(dept.campus, dept.dept_abbr): dept for dept in session.query(DepartmentDistribution)}
                stored = {
                    (row.class_id, row.x500 or row.instructor)
                    for row in session.query(SmallSectionTerm).filter(SmallSectionTerm.term == int(term))
                }
                for (code, person), sections in term_rows.groupby(["CODE", "PERSON"]):
                    campus, dept_abbr, course_num = code
                    if (campus, dept_abbr) not in departments:
                        # A department `main.py` has not added has no grades. One without a known name is stored
                        # under its code, which is all that is certain of it.
                        departments[campus, dept_abbr] = DepartmentDistribution(campus=campus, dept_abbr=dept_abbr, dept_name=dept_abbr)
                        session.add(departments[campus, dept_abbr])
                    if departments[campus, dept_abbr].dept_name == dept_abbr:
                        # It takes its name once `dept_mapping` has one.
                        departments[campus, dept_abbr].dept_name = dept_mapping.get(campus, {}).get(dept_abbr, dept_abbr)
                    if code not in class_ids:
                        class_dist = ClassDistribution(
                            campus=campus, dept_abbr=dept_abbr, course_num=course_num,
                            class_desc=titles[code], total_students=0, total_grades={},
                        )
                        session.add(class_dist)
                        session.flush()
                        class_ids[code] = class_dist.id
                    elif class_ids[code] in without_grades and int(term) > latest_terms.get(class_ids[code], 0):
                        # A class without grades has no title but that of its sections, so it takes the title of a
                        # later term than the ones it has stored, in the same step as the sections of that term.
                        # It keeps its title for the terms it has, and the one the catalog has spelled out, which
                        # the registrar's abbreviation would shorten.
                        if not without_grades[class_ids[code]].onestop:
                            without_grades[class_ids[code]].class_desc = titles[code]
                        latest_terms[class_ids[code]] = int(term)
                    if (class_ids[code], person) in stored:
                        continue
                    first = sections.iloc[0]
                    session.add(SmallSectionTerm(
                        class_id=class_ids[code],
                        instructor=first["INSTRUCTOR"],
                        x500=None if pd.isna(first["INTERNET_ID"]) else first["INTERNET_ID"],
                        term=int(term),
                        sections=len(sections),
                        students=int(sections["CLASS_HDCNT"].sum()),
                    ))

    @staticmethod
    def link_small_sections(grades: pd.DataFrame) -> None:
        """
        Links every stored small section, of every term, to the professor who taught it, or to none. No professor
        is added. A row is linked only when `grades`, all the registrar's graded rows that carry an x500, list that
        professor with the row's x500 and no other: two people share a name often enough that the name alone would
        link some sections to another person's page. Grades loaded since the last run may prove who taught a row,
        or show its professor to be two people, so every row is decided again.
        """
        with Session() as session, session.begin():
            session.execute(text("BEGIN IMMEDIATE"))
            professors = Process.stored_professors(session)

            def stored_professor(prof_name):
                return professors.get(Process.listed_name(prof_name).casefold())

            graded = grades.dropna(subset=["NAME", "INTERNET_ID"]).drop_duplicates(["NAME", "INTERNET_ID"])
            graded_x500s = {}
            for professor, x500 in zip(graded["NAME"].map(stored_professor), graded["INTERNET_ID"]):
                if professor is not None:
                    graded_x500s.setdefault(professor.id, set()).add(x500)
            # A professor graded under two x500s may be two people stored as one, so is linked from neither.
            professors_of = {}
            for professor in professors.values():
                if len(graded_x500s.get(professor.id, ())) == 1:
                    professors_of.setdefault(*graded_x500s[professor.id], []).append(professor)

            for row in session.query(SmallSectionTerm):
                # One person stored under two spellings is two professors, and the one spelled as the row is taken;
                # a name the grades never used (a changed name) links to the only one.
                candidates = professors_of.get(row.x500, [])
                named = professors.get(row.instructor.casefold())
                professor = named if named in candidates else candidates[0] if len(candidates) == 1 else None
                row.professor_id = getattr(professor, "id", None)

    @staticmethod
    def process_dist(x: pd.DataFrame, session) -> None:
        """
        On a grouped element by FULL_NAME, TERM, and NAME (individual class taught by a specific professor) it will generate
        a distribution and associate it with the appropriate class distribution and professor. Should neither of those two exist
        then it will create them as well. The caller commits `session`.

        :type x: pd.DataFrame
        """
        prof_name = x["NAME"].iloc[0]
        dept_abbr = x["SUBJECT"].iloc[0]
        catalog_num = x["CATALOG_NBR"].iloc[0]
        class_descr = x["DESCR"].iloc[0]
        term = x["TERM"].iloc[0]
        campus = x["CAMPUS"].iloc[0]
        grade_hash = x.groupby("CRSE_GRADE_OFF")["GRADE_HDCNT"].sum().to_dict()
        num_students = sum(grade_hash.values())
        # Begin Insertion
        class_dist = session.query(ClassDistribution).filter(and_(ClassDistribution.dept_abbr == dept_abbr, ClassDistribution.course_num == catalog_num, ClassDistribution.campus == campus)).first()
        prof = session.query(Professor).filter(Professor.name == prof_name).first() or session.query(Professor).filter(Professor.name == "Unknown Instructor").first()
        if class_dist == None:
            class_dist = ClassDistribution(campus=campus,dept_abbr=dept_abbr,course_num=catalog_num,class_desc=class_descr,total_students=num_students,total_grades=grade_hash)
            session.add(class_dist)
            session.flush()
            print(f"[DIST Create] Created New Class Distribution {class_dist.dept_abbr} {class_dist.course_num}")
        else:
            if class_dist.total_students == 0:
                # A class stored for its small sections alone is titled as its first grades are.
                class_dist.class_desc = class_descr
            class_dist.total_grades = Counter(class_dist.total_grades) + Counter(grade_hash)
            class_dist.total_students += num_students
            print(f"[DIST Update] Updated Class Distribution {class_dist.dept_abbr} {class_dist.course_num}")

        dist = session.query(Distribution).filter(Distribution.class_id == class_dist.id, Distribution.professor_id == prof.id).first()
        
        if dist == None:
            dist = Distribution(class_id = class_dist.id, professor_id = prof.id)
            session.add(dist)
            session.flush()
            print(f"[DIST Create] Created New Distribution Linking {class_dist.dept_abbr} {class_dist.course_num} to {prof.name}")

        term_dist = TermDistribution(students=num_students,grades=grade_hash,dist_id=dist.id, term=int(term))
        session.add(term_dist)
        print(f"[TERM DIST Create] Added Term Distribution for {prof.name}'s {class_dist.dept_abbr} {class_dist.course_num} for {term_to_name(term)} with {term_dist.students} students.")

    @staticmethod
    def word_case(word: str) -> str:
        """
        Gives name case to a word the source files wrote wholly in capitals or lowercase inside a name
        in mixed case ("Abdennour ABBAS", "Alice kang"), and to the letter after "O'" ("Jack O'connell").
        """
        if not word.isalpha():
            return LETTER_AFTER_PREFIX.sub(lambda prefixed: prefixed[1] + prefixed[2].upper(), word)
        folded = word.casefold()
        if word.islower():
            return word if folded in PARTICLES else word.capitalize()
        # Decomposed, so an accented vowel ("JÖRG") counts as its base letter.
        letters = unicodedata.normalize("NFD", folded)
        # Capitals without a vowel ("JB Shank") or two that open with one ("AK Wright") are initials.
        initials = not VOWELS & set(letters) or (len(word) == 2 and letters[0] in VOWELS)
        if word.isupper() and len(word) > 1 and not initials and folded not in NOT_NAMES:
            return word.capitalize()
        return word

    @staticmethod
    def surname_case(surname: str) -> str:
        """
        Gives a capital to the parts of a surname the source files flattened: the letter after "Mc"
        ("Mcdonald") and the name after a hyphen ("Sarraf-knowles"). A particle after a hyphen stays lowercase.
        """
        first, *rest = surname.split("-")
        parts = [first, *(part if part in PARTICLES else part[:1].upper() + part[1:] for part in rest)]
        # "Mc" before two letters or fewer ("Mcx") is not read as the prefix.
        return "-".join(
            "Mc" + part[2:].capitalize() if part.startswith("Mc") and len(part) > 4 and part[2:].islower() else part
            for part in parts
        )

    @staticmethod
    def name_case(prof_name: str) -> str:
        """
        Gives name case to a name, or a word of it, that the source files wrote wholly in capitals or
        lowercase ("PATRICIA LORCIN", "liz thomson", "Sasha CHOI"), and to a flattened surname
        ("Amee Mcdonald", "Nada Sarraf-knowles"); other words are kept as given. Only the last word is
        read as the surname: a given name is spelled both ways ("Mckenzie", "Ru-yu").
        """
        # A name without a vowel ("MT MT") is initials, which stay as the source spells them.
        # Decomposed, so an accented vowel ("JÖRG") counts as its base letter.
        if not set(unicodedata.normalize("NFD", prof_name.casefold())) & VOWELS:
            return prof_name
        parsed = HumanName(prof_name)
        parsed.capitalize()
        recased = str(parsed)
        # Anything but a change of letter case means the parser rearranged the name.
        if recased.casefold() != prof_name.casefold():
            recased = prof_name
        *given, surname = re.sub(r"\S+", lambda word: Process.word_case(word[0]), recased).rsplit(" ", 1)
        return " ".join([*given, Process.surname_case(surname)])

    @staticmethod
    def without_leading_punctuation(prof_name: str) -> str:
        """
        Drops punctuation the source files put before a name: a person with a single name is listed
        as "Meixi,*", which the clean step turns into "* Meixi".
        """
        return LEADING_PUNCTUATION.sub("", prof_name) or prof_name

    @staticmethod
    def listed_name(prof_name: str) -> str:
        """
        The name a professor is looked up by: without punctuation before it, and the name
        `professor_name_variants` or `professor_name_corrections` maps it to when it is listed there.
        """
        name = Process.without_leading_punctuation(prof_name)
        return KEPT_NAMES.get(name.casefold(), name)

    @staticmethod
    def process_profs(prof_names: Iterable[str]) -> dict[str, str]:
        """
        Adds the professors that are not stored yet and returns the stored spelling of every name.
        Names are compared ignoring letter case: the source files spell the same person differently
        from term to term ("Neil McKay", "Neil Mckay"), and the first spelling stored is kept.
        A name in `professor_name_variants` or `professor_name_corrections` is the professor it is mapped to there.
        A new name is stored in name case and without punctuation before it.
        """
        session = Session()
        stored_spellings = {}
        for professor in session.query(Professor).order_by(Professor.id):
            stored_spellings.setdefault(professor.name.casefold(), professor.name)

        spellings = {}
        for prof_name in prof_names:
            name = Process.listed_name(prof_name)
            if name.casefold() not in stored_spellings:
                stored_name = Process.name_case(name)
                session.add(Professor(name=stored_name))
                stored_spellings[name.casefold()] = stored_name
                print(f"[PROF Create] Added New Professor {stored_name}.")
            spellings[prof_name] = stored_spellings[name.casefold()]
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
        # The department may be stored under its code, by small sections loaded when it had no name.
        dept = session.get(DepartmentDistribution, (campus, dept_abbr)) or DepartmentDistribution(campus=campus, dept_abbr=dept_abbr)
        dept.dept_name = dept_mapping[campus][dept_abbr]
        session.add(dept)
        session.commit()
        print(f"[DEPT Create] Added New Department {dept.dept_name} ({dept.dept_abbr}) for {dept.campus}.")
        session.close()
    
    @staticmethod
    def process_libeds() -> None:
        """ Adds all libeds as defined in libed_mapping to the database if they do not already exist."""
        session = Session()
        stored = {libed.name for libed in session.query(Libed)}
        session.add_all([Libed(name=libed) for libed in sorted(set(libed_mapping.values()) - stored)])
        session.commit()
        session.close()