import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from db.Models import Base, ClassDistribution, DepartmentDistribution, compact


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

    def test_a_link_to_a_retired_catalog_page_is_not_stored(self):
        retired = "https://umtc.catalog.prod.coursedog.com/courses/7976141"  # CHEM 1015
        current = "https://umtc.catalog.prod.coursedog.com/courses/0131181"  # FINA 3001
        self.assertIsNone(ClassDistribution(onestop=retired).onestop)
        self.assertEqual(ClassDistribution(onestop=current).onestop, current)
        self.assertIsNone(ClassDistribution(onestop=None).onestop)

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

    def test_paired_question_marks_around_a_phrase_become_quotation_marks(self):
        descriptions = {
            "the effects of the ?drug war? on populations": "the effects of the \u201cdrug war\u201d on populations",
            "highlight famines, ?tribalism,? failed states": "highlight famines, \u201ctribalism,\u201d failed states",
            "?hicks,? ?geeks,? and ?preps? are\n?Dare to Think? is the motto": (
                "\u201chicks,\u201d \u201cgeeks,\u201d and \u201cpreps\u201d are\n\u201cDare to Think\u201d is the motto"
            ),
            "the question of ?why?!": "the question of \u201cwhy\u201d!",
            "anti-money laundering (?AML?) laws": "anti-money laundering (\u201cAML\u201d) laws",
            # Only the pair is certain: the quote opened before it stays as served.
            "set out to ?lead you through the ?why? and ?how? of": "set out to ?lead you through the \u201cwhy\u201d and \u201chow\u201d of",
        }
        for served, expected in descriptions.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)

    def test_a_phrase_between_one_question_mark_and_two_gets_both_quotation_marks(self):
        descriptions = {
            # A quoted question keeps its own question mark inside the quotation marks.
            "In ?What makes humans unique??, we will consider": "In \u201cWhat makes humans unique?\u201d, we will consider",
            "answering the question, ?What should I do?? While descriptive": "answering the question, \u201cWhat should I do?\u201d While descriptive",
            "?how are urban communities policed??": "\u201chow are urban communities policed?\u201d",
            # A quoted phrase that ends a question leaves the question mark outside.
            "for whom was this a ?Golden Age?? In this class": "for whom was this a \u201cGolden Age\u201d? In this class",
            "in an age of ?artificial intelligence?? \u201cReligion, Technology": "in an age of \u201cartificial intelligence\u201d? \u201cReligion, Technology",
            "lead to attaining the ?good life??": "lead to attaining the \u201cgood life\u201d?",
            # A quoted phrase run into the next word lost the dash that followed it.
            "reminded that ?stuff??food, medicines": "reminded that \u201cstuff\u201d\u2014food, medicines",
        }
        for served, expected in descriptions.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)

    def test_listed_phrases_get_the_punctuation_schedule_builder_has(self):
        descriptions = {
            "The goals of ?Experimental Planning, Rigor and Reproducibility in Basic Biomedical Research? are to": (
                "The goals of \u201cExperimental Planning, Rigor and Reproducibility in Basic Biomedical Research\u201d are to"
            ),
            "interested in the field, ?What Art Historians Do? serves as": "interested in the field, \u201cWhat Art Historians Do\u201d serves as",
            "Lastly, in ?How does a unique individual develop from a single cell?, we will examine": (
                "Lastly, in \u201cHow does a unique individual develop from a single cell\u201d, we will examine"
            ),
            "?What do we mean by ?religion???": "\u201cWhat do we mean by \u2018religion\u2019?\u201d",
            "Emily Dickinson wrote, ?If I feel physically as if the top of my head were taken off, I know that is poetry.? While": (
                "Emily Dickinson wrote, \u201cIf I feel physically as if the top of my head were taken off, I know that is poetry.\u201d While"
            ),
            "the world of Film Noir??black cinema??that distinctive": "the world of Film Noir\u2014\u201cblack cinema\u201d\u2014that distinctive",
            "disrupt the virus? pathways of diffusion": "disrupt the virus\u2019 pathways of diffusion",
            "are we polarized?issues? identity??and how": "are we polarized\u2014issues? identity?\u2014and how",
            # A fresh import still has both words in "?", the shipped database already has their quotation marks.
            "?tyranny?, ?authority?? and indeed ?politics? itself? derive from ancient sources": (
                "\u201ctyranny\u201d, \u201cauthority\u201d\u2014 and indeed \u201cpolitics\u201d itself\u2014 derive from ancient sources"
            ),
            "\u201cauthority\u201d\u2014 and indeed \u201cpolitics\u201d itself? derive from ancient sources": (
                "\u201cauthority\u201d\u2014 and indeed \u201cpolitics\u201d itself\u2014 derive from ancient sources"
            ),
            # The catalog never closed these two quotations: they end where the question and the cited definition do.
            "address the question ?What is the history of higher education, and what are the reasons for pursuing a degree? Unit II explores:": (
                "address the question \u201cWhat is the history of higher education, and what are the reasons for pursuing a degree?\u201d Unit II explores:"
            ),
            "locates family as, ?a group of individuals. Society relies on the family group, especially children and the elderly (1984, 2003).": (
                "locates family as, \u201ca group of individuals. Society relies on the family group, especially children and the elderly\u201d (1984, 2003)."
            ),
        }
        for served, expected in descriptions.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)

    def test_question_marks_that_are_not_a_pair_on_one_line_are_kept(self):
        texts = [
            "What might be called ?merchants of life",
            "Is it fair?\nWho decides? Students debate.",
            "terms such as ?liberty?? and indeed politics itself? come from",
            "that of ?pla?t? in French",
            "to be fran?aise?",
            # The closing mark of a quoted question may be the question's own.
            "Lastly, in ?How does one cell become a person?, we will examine",
            "?a long quotation, far too long to be sure that both of its ends are quotation marks.?",
        ]
        for text in texts:
            with self.subTest(text=text):
                self.assertEqual(ClassDistribution(onestop_desc=text).onestop_desc, text)

    def test_words_between_two_lost_letters_are_not_quoted(self):
        descriptions = {
            "home to the Dakota peoples, Oceti ?akowi?, and Ojibwe": "home to the Dakota peoples, Oceti \u0160akowi\u014b, and Ojibwe",
            "The French believe in ?galit?, which means equality": "The French believe in \u00e9galit\u00e9, which means equality",
        }
        for served, expected in descriptions.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)

    def test_words_that_lost_a_letter_are_not_given_an_apostrophe(self):
        descriptions = {
            "for the nonpro?t sector": "for the nonprofit sector",
            "the history of Al-Andal?s": "the history of Al-Andal\u00fas",
            "Visionary, Na?ve: Outsiders": "Visionary, Na\u00efve: Outsiders",
            # Lost accents with no rule to restore them stay as served.
            "un caf?, s?il vous pla?t": "un caf?, s?il vous pla?t",
        }
        for served, expected in descriptions.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)

    def test_listed_words_get_their_lost_letter_or_dash_back(self):
        descriptions = {
            "based on physicians? working experience": "based on physicians\u2019 working experience",
            "the Internet meme ?#MeToo.? The power": "the Internet meme \u201c#MeToo.\u201d The power",
            "systemic disparities?including social determinants": "systemic disparities\u2014including social determinants",
            "2nd-?and 3rd-generation Holocaust literature": "2nd- and 3rd-generation Holocaust literature",
            "le troisi?me semestre de fran?ais": "le troisi\u00e8me semestre de fran\u00e7ais",
            "crisis of faith (S?ren Kierkegaard)": "crisis of faith (S\u00f8ren Kierkegaard)",
            "the Qur?an\u2019s revelation and Qur?anic interpretation": "the Qur\u2019an\u2019s revelation and Qur\u2019anic interpretation",
            "crime novels (Ren? Fr?gni and Michel de Roy)": "crime novels (Ren\u00e9 Fr\u00e9gni and Michel de Roy)",
            "the ideals of ?la raza c?smica? (Jos? Vasconcelos, in Mexico)": "the ideals of \u201cla raza c\u00f3smica\u201d (Jos\u00e9 Vasconcelos, in Mexico)",
            "review ?tting garments for di?erent bodies": "review fitting garments for different bodies",
            "hands?on experience with state?of?the?art tools": "hands-on experience with state-of-the-art tools",
            "to reach 6?8 mile runs": "to reach 6\u20138 mile runs",
            "defuse, and?if necessary?physically react": "defuse, and\u2014if necessary\u2014physically react",
            "modeling the?water and carbon dynamics": "modeling the water and carbon dynamics",
            "blood purity\n?gender: what did it mean to be espa?ola?\n?the Spanish colonies": "blood purity\n\u2014gender: what did it mean to be espa\u00f1ola?\n\u2014the Spanish colonies",
            "or user experience (UX)?design process": "or user experience (UX)\u2014design process",
            "the late Baroque period (approximately 1700?1750)": "the late Baroque period (approximately 1700\u20131750)",
            "the center of Baroque culture?Rome?as a city": "the center of Baroque culture\u2014Rome\u2014as a city",
            "family law topics?such as custody": "family law topics\u2014such as custody",
        }
        for served, expected in descriptions.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)
        self.assertEqual(
            ClassDistribution(class_desc="Victor Hugo's Les Mis?rables from 1862 to Today").class_desc,
            "Victor Hugo's Les Mis\u00e9rables from 1862 to Today",
        )

    def test_listed_plural_possessives_get_their_apostrophe_back(self):
        descriptions = {
            "to convert inputs into the firms? primary products": "to convert inputs into the firms\u2019 primary products",
            "Students? work is evaluated on students? backgrounds": "Students\u2019 work is evaluated on students\u2019 backgrounds",
            "support their clients? or patients? journeys toward healing": "support their clients\u2019 or patients\u2019 journeys toward healing",
            "examine historians? and theorists? arguments about": "examine historians\u2019 and theorists\u2019 arguments about",
            "designed to enhance students? understanding of": "designed to enhance students\u2019 understanding of",
            "the Brothers Grimms? tales": "the Brothers Grimms\u2019 tales",
        }
        for served, expected in descriptions.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)

    def test_plurals_before_a_question_mark_that_are_not_listed_are_kept(self):
        texts = [
            "What do we owe our clients? or our patients? journeys differ",
            "How do we read historians? and why?",
            # Schedule Builder has "?" in these too, so the apostrophe is not confirmed.
            "We will build students? understanding of the writings",
            "to explore students? relations as viewers",
            "in support of politicians? efforts to win",
        ]
        for text in texts:
            with self.subTest(text=text):
                self.assertEqual(ClassDistribution(onestop_desc=text).onestop_desc, text)

    def test_question_marks_inside_words_that_are_not_listed_are_kept(self):
        texts = [
            "the late Baroque period (approximately 1650?1700)",
            "throughout the American past?and shaped policy",
            "Why do children?and adults?learn?",
            "the roles of corporate counsel?astute technician, wise counselor",
        ]
        for text in texts:
            with self.subTest(text=text):
                self.assertEqual(ClassDistribution(onestop_desc=text).onestop_desc, text)

    def test_listed_run_together_sentences_are_separated(self):
        repaired = {
            "for this class.English majors": "for this class. English majors",
            "But, do we do nothing?In this course, we will explore": "But, do we do nothing?\n\nIn this course, we will explore",
            "climate changes.The solutions": "climate changes.\nThe solutions",
        }
        for served, expected in repaired.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)
                self.assertEqual(ClassDistribution(onestop_desc=expected).onestop_desc, expected)

    def test_a_lost_fraction_is_not_given_a_dash(self):
        served = "About ? of the final grade will be based on exams."
        self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, served)

    def test_listed_symbols_letters_and_spaces_are_restored(self):
        descriptions = {
            "About ? of the course grade will be based on exams.": "About \u2153 of the course grade will be based on exams.",
            "to evaluate firms? M&A choices": "to evaluate firms\u2019 M&A choices",
            # The catalog serves the quotation marks as "?" too, and they are repaired after the listed phrases.
            "assignment for the benefit of creditors? (?ABC?) law": "assignment for the benefit of creditors\u2019 (\u201cABC\u201d) law",
            "biochemistry, or any sport? related areas.": "biochemistry, or any sport-related areas.",
            "the latest Cisco? Certified Network Associate (CCNA?) exam": "the latest Cisco\u00ae Certified Network Associate (CCNA\u00ae) exam",
            "dictatorship vis-?-vis Japanese": "dictatorship vis-\u00e0-vis Japanese",
            "UV-VIS, ESR, M[?]ssbauer and magnetism": "UV-VIS, ESR, M[\u00f6]ssbauer and magnetism",
            "credit was received for BA 3000.?)\n\nprereq: Carlson": "credit was received for BA 3000.)\n\nprereq: Carlson",
            "They explain things!?Technical communicators": "They explain things! Technical communicators",
            "historical research.??\n\nprereq: Grad": "historical research.\n\nprereq: Grad",
            "certificate student (cohort program).?5051-5052 must be taken": "certificate student (cohort program). 5051-5052 must be taken",
            "planning course not regularly offered. ?Topics and prerequisites specified in Class Schedule. ?Students must": (
                "planning course not regularly offered. Topics and prerequisites specified in Class Schedule. Students must"
            ),
        }
        for served, expected in descriptions.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)

    def test_no_break_spaces_and_soft_hyphens_leave_no_gap(self):
        descriptions = {
            "credit was received for BA 3000.\u00a0)\n\nprereq: Carlson": "credit was received for BA 3000.)\n\nprereq: Carlson",
            "certificate student (cohort program).\u00a05051-5052 must be taken": "certificate student (cohort program). 5051-5052 must be taken",
            "course not regularly offered. \u00a0Topics and prerequisites": "course not regularly offered. Topics and prerequisites",
            "historical research.\u00a0\u00a0\n\n\nprereq: Grad": "historical research.\n\n\nprereq: Grad",
            "and preparing for NAVLE.\u00a0": "and preparing for NAVLE.",
            "a lattice-\u00adbased algorithm to discover the ideal-\u00adgas law": "a lattice-based algorithm to discover the ideal-gas law",
            "taught in English&nbsp;[and Spanish&nbsp;]": "taught in English [and Spanish]",
        }
        for served, expected in descriptions.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)

    def test_stray_characters_are_removed_and_the_same_characters_in_use_are_kept(self):
        descriptions = {
            "They explain things!\u2029Technical communicators use various means.\u2029 Students will": "They explain things! Technical communicators use various means. Students will",
            "learned in JPN1011).\u3000\n\nprereq: JPN1011": "learned in JPN1011).\n\nprereq: JPN1011",
            "the concepts of al\u00acgorithm, representation": "the concepts of algorithm, representation",
            "the history of \u201eEurope\u201f as a cultural idea": "the history of \u201cEurope\u201d as a cultural idea",
            "biochemistry, or any sport\u2011 related areas.": "biochemistry, or any sport-related areas.",
            "Designing the material world?whether apparel or interior design?invites a fusion": "Designing the material world\u2014whether apparel or interior design\u2014invites a fusion",
            "the connectives \u00acp and p \u2228 q": "the connectives \u00acp and p \u2228 q",
            "Goethes \u201eFaust\u201c in translation": "Goethes \u201eFaust\u201c in translation",
            "pre\u2011 and post\u2011test design": "pre\u2011 and post\u2011test design",
        }
        for served, expected in descriptions.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)

    def test_the_topics_sentence_schedule_builder_serves_without_its_character_is_kept(self):
        # JOUR 4790, which Schedule Builder serves with a replacement character where JOUR 4890 had a no-break space.
        served = "Strategic Communication professional skills courses are not regularly offered. ?Topics and prerequisites are specified in the class schedule."
        self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, served)

    def test_the_yoga_sentence_schedule_builder_serves_with_a_question_mark_is_kept(self):
        # CSPH 5322, which differs from CSPH 4311 only in the two spaces after "qualified".
        served = (
            "This course is the first course in a sequence of three (3) courses in the University of Minnesota Yoga Teachers? Education & Training Sequence. "
            "Students who complete the three courses A-F or S/N may be qualified  to register with Yoga Alliance"
        )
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

    def test_listed_catalog_slips_are_repaired(self):
        descriptions = {
            "Students will also learn the the pathophysiology of metabolic syndrome": "Students will also learn the pathophysiology of metabolic syndrome",
            "It show show these nonlinear models can be used": "It shows how these nonlinear models can be used",
            "from the drug war to the drug court movement , and from": "from the drug war to the drug court movement, and from",
            "for information regarding placement .\n\nprereq: MUS 1151": "for information regarding placement.\n\nprereq: MUS 1151",
        }
        for served, expected in descriptions.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)

    def test_listed_doubled_full_stops_are_repaired(self):
        descriptions = {
            "classroom exercises/experiences..\n\nprereq: 1st-yr student athletes": "classroom exercises/experiences.\n\nprereq: 1st-yr student athletes",
            'Major "schools": Tiantai, Huayan, Chan/Zen, etc.. Cultural activities': 'Major "schools": Tiantai, Huayan, Chan/Zen, etc. Cultural activities',
            "jr or sr or grad; or instr consent. .": "jr or sr or grad; or instr consent.",
        }
        for served, expected in descriptions.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)

    def test_ellipses_and_full_stops_that_are_not_listed_are_kept(self):
        descriptions = [
            "a world and its story, like, well.. like nothing else.",
            "biological and environmental influences on behavior... and more",
            "See the syllabus.. Ethics, logic, etc.",
        ]
        for description in descriptions:
            with self.subTest(description=description):
                self.assertEqual(ClassDistribution(onestop_desc=description).onestop_desc, description)

    def test_repeated_words_and_spaces_that_are_not_listed_are_kept(self):
        descriptions = [
            "This course provides an opportunity to engage in in-depth learning",
            "What makes these states states?  What are the social needs of development?",
            "Prereq: Food Science Grad Student\nStudent may select grading basis",
            "the the syllabus , see below .",
        ]
        for description in descriptions:
            with self.subTest(description=description):
                self.assertEqual(ClassDistribution(onestop_desc=description).onestop_desc, description)

    def test_listed_commas_get_the_space_after_them(self):
        descriptions = {
            "motion estimation (odometry, inertial,laser scan matching, vision-based)": "motion estimation (odometry, inertial, laser scan matching, vision-based)",
            "Grantwriting skills, processes, problem,s and resources": "Grantwriting skills, processes, problems, and resources",
            "to bring Portugal, Brazil ,and Portuguese-speaking Africa": "to bring Portugal, Brazil, and Portuguese-speaking Africa",
            "exercise affect health?\u201d ,we will consider": "exercise affect health?\u201d, we will consider",
        }
        for served, expected in descriptions.items():
            with self.subTest(served=served):
                self.assertEqual(ClassDistribution(onestop_desc=served).onestop_desc, expected)
                self.assertEqual(ClassDistribution(onestop_desc=expected).onestop_desc, expected)

    def test_commas_that_are_not_listed_are_kept(self):
        descriptions = [
            "empower a community to take action. prereq:soph,jr,sr",
            "more than 10,000 years of history",
            "called the \u201cFinal Frontier,\u201d has always been",
            "[Phys 1401V or 1501V] , &Math 2374",
        ]
        for description in descriptions:
            with self.subTest(description=description):
                self.assertEqual(ClassDistribution(onestop_desc=description).onestop_desc, description)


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


class StoredDataTest(unittest.TestCase):
    def test_running_or_importing_the_module_keeps_the_stored_rows(self):
        data_app = Path(__file__).resolve().parents[1]
        for arguments in (["-m", "db.Models"], ["-c", "import db.Models"]):
            with self.subTest(arguments=arguments), tempfile.TemporaryDirectory() as root:
                # The module opens ../ProcessedData.db, so it runs from a folder beside a database of its own.
                engine = create_engine(f"sqlite:///{root}/ProcessedData.db")
                Base.metadata.create_all(engine)
                with Session(engine) as session:
                    session.add(DepartmentDistribution(campus="UMNTC", dept_abbr="ACCT", dept_name="Accounting"))
                    session.add(ClassDistribution(campus="UMNTC", dept_abbr="ACCT", course_num="2050", class_desc="Financial Accounting", total_students=0, total_grades={}))
                    session.commit()
                engine.dispose()

                working_directory = Path(root, "data-app")
                working_directory.mkdir()
                subprocess.run(
                    [sys.executable, *arguments],
                    cwd=working_directory,
                    env={**os.environ, "PYTHONPATH": str(data_app)},
                    check=True,
                )

                engine = create_engine(f"sqlite:///{root}/ProcessedData.db")
                with Session(engine) as session:
                    stored = [session.scalar(select(func.count()).select_from(model)) for model in (DepartmentDistribution, ClassDistribution)]
                engine.dispose()
                self.assertEqual(stored, [1, 1])


class CompactTest(unittest.TestCase):
    def test_emptied_pages_leave_the_file_and_rows_stay(self):
        with tempfile.TemporaryDirectory() as root:
            database = Path(root, "ProcessedData.db")
            engine = create_engine(f"sqlite:///{database}")
            self.addCleanup(engine.dispose)
            Base.metadata.create_all(engine)
            with Session(engine) as session:
                session.add_all(DepartmentDistribution(campus="UMNTC", dept_abbr=f"D{number}", dept_name="Department " * 100) for number in range(500))
                session.commit()
                session.query(DepartmentDistribution).filter(DepartmentDistribution.dept_abbr != "D7").delete()
                session.commit()
            size_with_emptied_pages = database.stat().st_size

            with engine.connect() as connection:
                self.assertGreater(connection.exec_driver_sql("PRAGMA freelist_count").scalar(), 0)
            compact(engine)

            with engine.connect() as connection:
                self.assertEqual(connection.exec_driver_sql("PRAGMA freelist_count").scalar(), 0)
            self.assertLess(database.stat().st_size, size_with_emptied_pages)
            with Session(engine) as session:
                self.assertEqual(session.scalars(select(DepartmentDistribution.dept_abbr)).all(), ["D7"])


if __name__ == "__main__":
    unittest.main()
