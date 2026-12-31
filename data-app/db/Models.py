import html
import re

from sqlalchemy import Column, ForeignKeyConstraint, Index, Integer, PrimaryKeyConstraint, SmallInteger, ForeignKey, VARCHAR, JSON, Float, Table, create_engine, and_
from sqlalchemy.orm import declarative_base, relationship, sessionmaker, validates
from mapping.mappings import term_to_name
from mapping.retired_catalog_links import retired_catalog_links

"""
This file establishes the ORM for SqlAlchemy.

Has definitions for Libeds, Distributions, Class Distributions, Professors, and Department Distributions.
"""


Base = declarative_base()

# Windows-1252 punctuation (curly quotes, dashes, bullets) that arrives as the C1 control character with the same byte value.
C1_CONTROL_TO_WINDOWS_1252 = {
    code: char for code in range(0x80, 0xA0) if (char := bytes([code]).decode("cp1252", errors="ignore"))
}


# Catalog text whose original character was lost at the source, so no rule can restore it.
LOST_CHARACTERS = {
    "\u00e2\u00bf\u00bfchildfree\u00e2\u00bf\x9d advocates": "\u201cchildfree\u201d advocates",  # POL 4495
    "a dental clinic\u00e2\x80\u00a6)": "a dental clinic\u2026)",  # AHS 1602
    "the far\u00e2\x80'reaching impacts": "the far-reaching impacts",  # HIST 3514
    "part of the Am\ufffdricas": "part of the Am\u00e9ricas",  # CHIC 1112
    "part of the Am?ricas": "part of the Am\u00e9ricas",  # CHIC 1112, as the catalog serves it now
    "Al-Andal?s": "Al-Andal\u00fas",  # SPAN 3703, not a possessive
    "Na?ve": "Na\u00efve",  # ARTH 5576
    "na?ve": "na\u00efve",  # ESPM 3921 and others
    "nonpro?t": "nonprofit",  # BIOL 5701, a lost "fi" ligature
    "Oceti ?akowi?": "Oceti \u0160akowi\u014b",  # AMIN 3312, not a quoted word
    "?galit?": "\u00e9galit\u00e9",  # AHS 3003, not a quoted word
    # Quotation marks, dashes and apostrophes placed as in Schedule Builder's copy of the same description.
    "said: ??the problem": "said: \u201c\u2026the problem",
    "the only story.? The": "the only story.\u201d The",
    "?What do we mean by ?religion???": "\u201cWhat do we mean by \u2018religion\u2019?\u201d",
    "aim to ?guide": "aim to \u201cguide",
    "disciplines? and to ?equip": "disciplines\u201d and to \u201cequip",
    "your world.? This": "your world.\u201d This",
    "Paris are,? ?how did": "Paris are,\u201d \u201chow did",
    "and people? or": "and people\u201d or",
    '?the people"?': '\u201cthe people"?',
    "?authority?? and indeed": "\u201cauthority\u201d\u2014 and indeed",
    "itself? derive from ancient sources": "itself\u2014 derive from ancient sources",
    "?How does a unique individual develop from a single cell?,": "\u201cHow does a unique individual develop from a single cell\u201d,",
    "?People are more": "\u201cPeople are more",
    "any other way.? This": "any other way.\u201d This",
    "and ?70s": "and \u201870s",
    "question ?What is the history": "question \u201cWhat is the history",
    "pursuing a degree? Unit II": "pursuing a degree?\u201d Unit II",
    "?Experimental Planning": "\u201cExperimental Planning",
    "Biomedical Research? are": "Biomedical Research\u201d are",
    "that ?the number": "that \u201cthe number",
    "before 1801.? Looking": "before 1801.\u201d Looking",
    "practice??because": "practice\u201d\u2014because",
    "?In the popular": "\u201cIn the popular",
    "?No.?? Are": "\u2018No.\u2019\u201d Are",
    "?medically necessary;?": "\u201cmedically necessary;\u201d",
    "?The lived experience": "\u201cThe lived experience",
    "racial dimension.? The": "racial dimension.\u201d The",
    "?Climate change is": "\u201cClimate change is",
    "ever faced,? (Amitav": "ever faced,\u201d (Amitav",
    "family as, ?a group": "family as, \u201ca group",
    "and the elderly (1984, 2003)": "and the elderly\u201d (1984, 2003)",
    "?Completing the Integrated": "\u201cCompleting the Integrated",
    "Data Analysis? which": "Data Analysis\u201d which",
    "?What Art Historians Do? serves": "\u201cWhat Art Historians Do\u201d serves",
    "?If I feel": "\u201cIf I feel",
    "is poetry.? While": "is poetry.\u201d While",
    "?Skills will include": "\u201cSkills will include",
    "timing the stones.?": "timing the stones.\u201d",
    '?Renaissance humanism"': '\u201cRenaissance humanism"',
    "is ?the fastest-growing": "is \u201cthe fastest-growing",
    "the environment.? In": "the environment.\u201d In",
    "?Evaluation is a": "\u201cEvaluation is a",
    "or significance?) and": "or significance\u201d) and",
    "?any event to": "\u201cany event to",
    "or perceived,? (see": "or perceived,\u201d (see",
    "?Advertising is telling": "\u201cAdvertising is telling",
    "about you.? So": "about you.\u201d So",
    "Noir??black cinema??that": "Noir\u2014\u201cblack cinema\u201d\u2014that",
    "?understand/ that": "\u201cunderstand/ that",
    "the land.?  The": "the land.\u201d  The",
    "??canon?? and": "\u2018\u2018canon\u2019\u2019 and",
    "?artist;? copyright": "\u201cartist;\u201d copyright",
    "Zimmerman, ?The culture": "Zimmerman, \u201cThe culture",
    "in the motto.?  We": "in the motto.\u201d  We",
    "Libert?, Egalit?, Fraternit?": "Libert\xe9, Egalit\xe9, Fraternit\xe9",
    "Ka??pua": "Ka\u2019\u014dpua",
    "virus? pathways": "virus\u2019 pathways",
    "students? capacities": "students\u2019 capacities",
    "Twin Cities? local": "Twin Cities\u2019 local",
    "Veena Das? work": "Veena Das\u2019 work",
    "Orson Welles? Touch": "Orson Welles\u2019 Touch",
    "Clinic???s": "Clinic\u2019s",
    "BWRC???s": "BWRC\u2019s",
    "service-?learning": "service-learning",
    "avant ?garde": "avant-garde",
    "small? gauge": "small-gauge",
    "2nd?and 3rd": "2nd- and 3rd",
    "made them sacred??": "made them sacred?",
    "\n?contemporary theories": "\n\u2022 contemporary theories",
    "\n?psychological and": "\n\u2022 psychological and",
    "\n?an overview of": "\n\u2022 an overview of",
    "questions? In what way(s)": "questions: In what way(s)",
    "polarized?issues? identity??and": "polarized\u2014issues? identity?\u2014and",
}

# The catalog serves "?" where it lost an apostrophe, a quotation mark, a dash or a bullet. Only the forms a real question mark cannot take are rewritten.
# Words the catalog serves with "?" for a letter or a dash, each with the spelling Schedule Builder serves for the same class.
# The lost character cannot be derived ("fran?ais", "hands?on", "history?a"), so a word that is not listed is left alone.
LOST_WORDS = {
    "3? SEMESTRE": "3\u00ba SEMESTRE",
    "al?gorithm": "algorithm",
    "autorreflexi?n": "autorreflexi\u00f3n",
    "bi?re": "bi\u00e8re",
    "Bu?uel": "Bu\u00f1uel",
    "bu?uuraalee": "bu\u2019uuraalee",
    "Chra?bi": "Chra\u00efbi",
    "Coerci?n": "Coerci\u00f3n",
    "Col?n": "Col\u00f3n",
    "Competence ?(5": "Competence \u2014(5",
    "course? just": "course\u2014 just",
    "Cultura ?lite": "Cultura \u00e9lite",
    "C?saire": "C\u00e9saire",
    "de?nitions": "definitions",
    "DevSecOps? has": "DevSecOps\u2014 has",
    "di?erent": "different",
    "disasters? has": "disasters\u2014 has",
    "disparities?including": "disparities\u2014including",
    "dr?ben": "dr\u00fcben",
    "dva? in Sanscript": "dva\u00fa in Sanscript",
    "D?rer": "D\u00fcrer",
    "d?Orsay": "d\u2019Orsay",
    "d?outre": "d\u2019outre",
    "e?ectively": "effectively",
    "esp?a": "esp\u00eda",
    "frame?work": "framework",
    "(francit?)": "(francit\u00e9)",
    "fran?ais": "fran\u00e7ais",
    "Fran?ois": "Fran\u00e7ois",
    "?#MeToo.?": "\u201c#MeToo.\u201d",
    "?Garbage in?Garbage out?": "\u201cGarbage in\u2014Garbage out\u201d",
    "?gender: what did it mean to be espa?ola?": "\u2014gender: what did it mean to be espa\u00f1ola?",
    "Gl?ck": "Gl\u00fcck",
    "gro?e": "gro\u00dfe",
    "Guti?rrez": "Guti\u00e9rrez",
    "Healing? but": "Healing\u2013 but",
    "hisp?nico": "hisp\u00e1nico",
    "ho?olomilomi": "ho\u2018olomilomi",
    "ho?opoonopono": "ho\u2018opoonopono",
    "H?lias": "H\u00e9lias",
    "H?l?ne": "H\u00e9l\u00e8ne",
    "including ?but": "including \u2014but",
    "Isma?l": "Isma\u00ebl",
    "Jos? Vasconcelos": "Jos\u00e9 Vasconcelos",
    "Journal T?l?vis?": "Journal T\u00e9l\u00e9vis\u00e9",
    "Kaurism?ki": "Kaurism\u00e4ki",
    "K?sebier": "K\u00e4sebier",
    "?la raza c?smica?": "\u201cla raza c\u00f3smica\u201d",
    "lapa?au": "lapa\u2018au",
    "la?au": "la\u2018au",
    "l?gende": "l\u00e9gende",
    "l?histoire": "l\u2019histoire",
    "l?impact": "l\u2019impact",
    "Manoomin/Psi?": "Manoomin/Psi\u014b",  # ESCI 1909; Schedule Builder serves "?" too, the spelling is the one the university's own pages use
    "Mart?n": "Mart\u00edn",
    "media? from": "media\u2014 from",
    "mesti?agem": "mesti\u00e7agem",
    "?mesti?o?": "\u201cmesti\u00e7o\u201d",
    "Min? Okubo": "Min\u00e9 Okubo",
    "Mis?rables": "Mis\u00e9rables",
    "Mus?e": "Mus\u00e9e",
    "Nah?a": "Nah\u1e0da",
    "occur?ring": "occurring",
    "ojal? from": "ojal\u00e1 from",
    "O?Hara": "O\u2019Hara",
    "O?Hare": "O\u2019Hare",
    "Ph?dre": "Ph\u00e8dre",
    "physicians? working": "physicians\u2019 working",
    "players of Giday?": "players of Giday\u00fb",
    "Pol?tica": "Pol\u00edtica",
    "Qur?an": "Qur\u2019an",
    "Qur?anic": "Qur\u2019anic",
    "Qu?ran": "Qu\u2019ran",
    "Ram?rez": "Ram\u00edrez",
    "redacci?n": "redacci\u00f3n",
    "Ren? Fr?gni": "Ren\u00e9 Fr\u00e9gni",
    "review ?tting": "review fitting",
    "?rhetoric of difference": "\u2014rhetoric of difference",
    "R?da": "R\u00e9da",
    "r?sum? writing": "r\u00e9sum\u00e9 writing",
    "Schl?ndorff": "Schl\u00f6ndorff",
    "Schr?dinger": "Schr\u00f6dinger",
    "sc?ne": "sc\u00e8ne",
    "Shind? Kaneto": "Shind\u014d Kaneto",
    "subversi?n": "subversi\u00f3n",
    "?systems of power": "\u2014systems of power",
    "S?bastien": "S\u00e9bastien",
    "S?ren": "S\u00f8ren",
    "Ta?a": "Ta\u00efa",
    "thinking about sport? how": "thinking about sport: how",  # SOC 4451; the colon is the one the College of Liberal Arts prints when it quotes the description
    "?the institutionalization": "\u2014the institutionalization",
    "?the Spanish colonies": "\u2014the Spanish colonies",
    "?the subversive concept": "\u2014the subversive concept",
    "troisi?me": "troisi\u00e8me",
    "Voil?, c'est": "Voil\u00e0, c'est",
    "Vous ?tes": "Vous \u00eates",
    "waa?ee": "waa\u2019ee",
    "Yasujir? Ozu": "Yasujir\u014d Ozu",
    "Zafer ?enocak": "Zafer \u015eenocak",
    "?douard Manet": "\u00c9douard Manet",
    "Gender/sexual?violence?to?poststructural,?anti?racist?theories/debates?about?social?construction?of?sexuality. How?intimacy/violence?are?co?-constituted?within?normative frameworks?of?U.S.?governmentality.?Writings?by?black feminist?criminologists?who?have?linked?incarceration,?welfare?reform,?other?forms?of?state?regulation?to?deeply?\nsystemic?forms?of?violence?against?people?of?color": "Gender/sexual violence to poststructural, antiracist theories/debates about social construction of sexuality. How intimacy/violence are co-constituted within normative frameworks of U.S. governmentality. Writings by black feminist criminologists who have linked incarceration, welfare reform, other forms of state regulation to deeply\nsystemic forms of violence against people of color",
    # "?" for an em dash
    **{word: word.replace("?", "\u2014") for word in (
        "1969?and 1970s?for 3011?Biomechanics academic?making accessibility?all ads?as advancements?specifically agents?patients "
        "Agonistes?are AI?its Americans?are Americans?if analytics?description analytics?descriptive Analytics?Turn analyze?all and?if "
        'and?through answer?though anthropologist"?which areas?patents art?from art?how artworks?masterpieces assignments?you '
        'audiences?academic authority?in Automation?Slash be"?how be"?with beginners?no being"?but beings?the business?whether '
        'businesses?mostly capitals?Rome care?from cartography?the centered?or century?to challenges?inequity change?that character"?are '
        "choices?but Christ?would cinema?and citizens?using class?are class?go class?it clearer?and Code?among Communication?Work "
        "communities?including communities?play companies?from companies?require components?strategy conflicts?both consolidated?from "
        "constructions?participles content?and context?agency Control?Integrated coronavirus?forced course?in course?near course?so "
        "courses?and craft?a Cybersecurity?also day?as decolonization?exploring democracy?through department?hence design?invites development?as "
        "development?both development?in developments?with difference?including discourse?and discussions?race disruption?all doing?in "
        'dwellings"?inside earlier?and economics?reparations economy?fixity economy?sometimes Education?Inclusive element?compassion '
        "entity?the environment?as environment?from etc.?and etc.?as Europe?as evaluated?reliability evaluators?the events?colonialism "
        "everyday?even evolution?coupled Existentialists?Fyodor experience?from experiences?contexts explained?workout family?maybe "
        "fencing?one fiction?character figures?ghosts films?as flows?of food?in for?critically forces?from generally?and genre?and "
        "genre?film Germany?from gesture?which goals?that government?the grand?and grow?no growth?and growth?the guide?family guided?and "
        "habits?whatever historians?were history?a history?Delacroix Humanitarianism?the imagine?and indecency?one industries)?among "
        "inequalities?between inequities?why initiatives?placed innovation?for interactions?preparing internal?sometimes invisible?some "
        "issues?a issues?food issues?from judgment?affecting kinds?academic known?the landscape?including language?it large?and law?and "
        "Learning?Harness line?People lives?emotional London?the major?a making?relies making?the Management?Build management?including "
        "Management?Integrated Management?Lead Manifestos?statements map?it materials?from materials?reading materials?specifically "
        "meaning?as means?for measurements?the medications?is medium?graphic medium?one Minnesota?not mobility?immigration?remains "
        "modality?in models?and models?small models?students models?that modules?with monoprinting?and more?to music?and necessary?all "
        "necessary?physically neighborhood?can novel?which novices?no of?and operations?commonly Othering?from others?parents Others?the "
        "ourselves?is over?more pandas?two paper?reaches Paris?construct partners?specific people?and people?members people?what "
        "peoplehood?from peoples?meaning peoples?tentatively personal?vision perspectives?legal pharmacology?the Pharmacotherapy?the "
        "philosophers?basic pilgrims?a Plan?a Planning?Plan poems?Paradise politics?as politics?given populations?live position?that "
        "practices?generically present?both procedures?that production?and production?character Profit?and public?and public?think "
        "rage?BIPOC reasoning?guides reasoning?versus rebellious?aim regions?in relationships?ranging representations?that required?by "
        'required?just reshaped?the rules?to samurai?nominalized scholarship?embarking science?from sector?i serve")?came '
        "settings?including sexuality?including shaped?and shift?according shogunate?was shots?along slaves?helped society?in society?past "
        "something?this Sonnets?recently space?Naturalism spaces?architect spirt?from spot?or States?which steel?that stimulating?raising "
        "stories?seeking strokes?including student?an study?in success?and such?an tactics?but take?from technologies?from technology?which "
        "telemedicine?for television?the territories?the testing?soil theme?and themselves?from theories?such theory?as times?from "
        "to?childhood today?in today?showing today?which tool?and tools?which topics?cognitive toward?an transformations?from use?including "
        'UX)?design validity?as valued?they vernacular"?in Vietnam?Tet view?but view?to violence?which visualization?its with?art '
        "woman?that women?farmers women?gets works?his works?the world?from world?racial world?whether written?and "
        "capital?are civilizations?and competence?a counsel?acute culture?Rome?as divisions?in flows?both futures?of "
        "historiography?how history?and humans?or mail?our merits?both Mexico?and others?about philosophies?from today?good "
        "topics?such wellbeing?are social?f "
    ).split()},
    # "?" for an en dash
    **{word: word.replace("?", "\u2013") for word in (
        "1700?1750 1700?1880 8000?ca. 19th?21st 5th?4th 6?8 7405?7406 chain?centric coming?of?age cultures?of definition?across Prereq?[3101 "
    ).split()},
    # "?" for a hyphen
    **{word: word.replace("?", "-") for word in (
        "3rd?generation evidence?based far?reaching food?related hands?on in?depth multi?media real?world state?of?the?art "
    ).split()},
    # "?" for a space
    **{word: word.replace("?", " ") for word in (
        "-?Learn Holocaust.?We of?randomness of?sustainable representation.?Additional?topics the?water "
    ).split()},
    # "?" for the apostrophe after a plural, where Schedule Builder has one in that sentence
    **{phrase: phrase.replace("?", "\u2019") for phrase in (
        "Americans? attitudes", "animals? anatomy", "areas? boundaries", "artists? responses", "artists? video", "audiences? social",
        "businesses? responses", "by students? writing", "Cervantes? fiction", "Cervantes? text", "citizens? access", "classes? kanji",
        "classmates? work", "clients? ability", "clients? or patients? journeys", "consumers? digital", "couples? use",
        "develops students? skills", "develops students? understanding", "Dietetics? code", "educators? talk", "enhance students? ability",
        "enhance students? understanding", "enhances students? ability", "extend students? understanding", "farmers? mobilizations",
        "firms? business", "firms? primary", "founders? new", "Frobenius? theorem", "governments? substantive", "Grimms? tales",
        "historians? and theorists? arguments", "improve students? ability", "in students? ability", "individuals? needs",
        "individuals? participation", "individuals? perspectives", "institutions? global", "judges? ethics", "judges? needs",
        "K12 students? cognitive", "laborers? movements", "learners? synthesis", "measure students? understanding", "museums? ambitions",
        "on workers? rights", "owners? equity", "parents? house", "participants? confidence", "participants? understanding",
        "patients? medication", "patients? psychosocial", "peoples? lives", "refugees? right", "Rollins? science", "societies? social",
        "States? population", "students? academic", "students? areas", "students? assets", "students? awareness", "students? backgrounds",
        "students? behavioral", "students? business", "students? cultural", "students? everyday", "students? historical",
        "students? insights", "students? interests", "students? internship", "students? judgments", "students? knowledge",
        "students? language", "students? learning", "students? liberal", "students? mental", "students? personal", "students? prior",
        "students? production", "students? proficiency", "students? remote", "Students? research", "students? theoretical", "students? use",
        "students? well", "Students? work", "students? work", "the students? ability", "the students? understanding",
        "upon students? skills", "Wells? coverage", "workers? collective", "workers? compensation", "works? cultural", "works? musical",
        # CSPH 5322 has the "first course" sentence too, but Schedule Builder serves it with "?", so only CSPH 4311's wording is listed.
        "Cervantes? Don Quijote", "creditors? (\u201cABC\u201d)", "firms? M&A", "Sophocles? Oedipus", "Stockholders? Equity", "the students?  international",
        "first course in a sequence of three (3) courses in the University of Minnesota Yoga Teachers? Education & Training Sequence. Students who complete the three courses A-F or S/N may be qualified to register",
        "second course in a sequence of three (3) courses in the University of Minnesota Yoga Teachers? Education",
        "third course in a sequence of three (3) courses in the University of Minnesota Yoga Teachers? Education",
    )},
    "creditors? (?ABC?)": "creditors\u2019 (\u201cABC\u201d)",  # LAW 6902 as the catalog serves it, quotation marks lost too
    # "?" for a symbol or a letter
    "About ? of the course grade": "About \u2153 of the course grade",
    "any sport? related": "any sport-related",
    "Cisco? Certified": "Cisco\u00ae Certified",
    "(CCNA?) exam": "(CCNA\u00ae) exam",
    "DC: 0-5? framework": "DC: 0-5\u2122 framework",
    "describe ?[s]peculative": "describe \u201c[s]peculative",
    "M[?]ssbauer": "M[\u00f6]ssbauer",
    "vis-?-vis": "vis-\u00e0-vis",
    "years ago (? 500 million": "years ago (\u00b1 500 million",
    "your car mechanic?\n-Why": "your car mechanic\u2026\n-Why",
    # "?" for a no-break space, an ideographic space or a paragraph separator, which is stored as a plain space or not at all, as STRAY_CHARACTERS would leave it
    "(cohort program).?5051-5052": "(cohort program). 5051-5052",
    "(cohort program).?5053-5054": "(cohort program). 5053-5054",
    "(cohort program).?5055-5056": "(cohort program). 5055-5056",
    "2nd-?and 3rd-generation": "2nd- and 3rd-generation",
    "BA 3000.?)": "BA 3000.)",
    "historical research.??": "historical research.",
    "planning course not regularly offered. ?Topics": "planning course not regularly offered. Topics",  # JOUR 4890; JOUR 4790 has "?" at the source
    "preparing for NAVLE.?": "preparing for NAVLE.",
    "specified in Class Schedule. ?Students": "specified in Class Schedule. Students",
    "explain things!?Technical": "explain things! Technical",
    "JPN1011).?": "JPN1011).",
    "various means.? Students": "various means. Students",
    "various means.?Students": "various means. Students",
    # a dash served as "?", and the hyphen its pair was typed as
    "signal ?speech production -": "signal \u2013 speech production \u2013",  # SLHS 3305W
    "into language? speech perception": "into language \u2013 speech perception",  # SLHS 3305W
    # a letter cut off the start or the end of the description
    "echniques for design and development of software using Java": "Techniques for design and development of software using Java",  # CSCI 2081
    "chemfaq@umn.ed": "chemfaq@umn.edu",  # CHEM 1015
    # Nothing where two sentences meet. Each gets the separator its class has in the catalog or Schedule Builder, or a space where they run it together too.
    # Only listed phrases change, so abbreviations, URLs, decimals and course codes are never split.
    **{
        phrase: re.sub(r"(?<=[.?])", lambda _: separator, phrase, count=1)
        for separator, phrases in {
            " ": (
                "1040.Students who", "3015?Congratulations", "3101.Team participation", "addiction.Credit for", "algorithms.Credit for",
                "category.Maximum credits", "class.English majors", "communities.The purpose", "competencies.IBH 6121", "concurrently.Credit will",
                "context.Impact of", "credit.Prerequisites", "Department.Students registering", "developments.For each", "healthy.This course",
                "ideas.Pre-req", "language.Prereqs", "markets.Topics vary", "practice.Taught utilizing", "problem.This is", "properties.Recommended prereq",
                "sector.They learn", "setting.This course", "society.To apply", "society?In particular", "society?Understanding that", "solutions.Prerequisites",
                "system.This course", "universe.This course",
            ),
            "\n": ("changes.The solutions", "impacts.Risk management"),
            "\n\n": (
                "7976.Prereq", "exams.This is", "nothing?In this", "resources.This is", "society?Indeed", "Steinem.To arrive", "them.Some of",
                "well.Specifically", "Zealand.An island",
            ),
        }.items()
        for phrase in phrases
    },
}
# Slips in the catalog's own wording, which Schedule Builder serves too: a repeated word, a space before a comma, a full stop or a bracket, or none after a comma or a bracket.
# A repeated word can be meant ("engage in in-depth learning", "What makes these states states?") and so can an unspaced comma ("prereq:soph,jr,sr", "10,000"), so a phrase that is not listed is left alone.
CATALOG_SLIPS = {
    # a repeated word
    "6 credits of of COMM 3190H": "6 credits of COMM 3190H",  # COMM 3999W
    "a class to to the Mesoamerican Reef": "a class to the Mesoamerican Reef",  # FW 1901
    "analytical, and and concern-based": "analytical, and concern-based",  # HSEX 6014, HSEX 6311
    "and the the distribution": "and the distribution",  # GEOG 3401
    "exposure to and an an opportunity": "exposure to and an opportunity",  # YOST 4316
    "highlight the the Immigration Act": "highlight the Immigration Act",  # LAW 6719
    "[C- or S] in in 3011": "[C- or S] in 3011",  # HEBR 3012
    "Integrates Integrates EB data": "Integrates EB data",  # NURS 5200
    "It show show these nonlinear models": "It shows how these nonlinear models",  # APEC 8213
    "Knowledge and and skills": "Knowledge and skills",  # HSM 4561
    "learn the the pathophysiology": "learn the pathophysiology",  # PHAR 6754
    "professional practice practice, and": "professional practice, and",  # MORT 3384
    "publicly insured insured populations": "publicly insured populations",  # MILI 6963
    "Readings may include include comics": "Readings may include comics",  # ENGL 1918
    "understanding of of the equity": "understanding of the equity",  # PUBH 8801
    "what it says about about human": "what it says about human",  # GCC 1907, GCC 3025
    # a space before a comma or a full stop
    "EngW 1101 , 1101W": "EngW 1101, 1101W",  # ENGW 3102W, ENGW 3104W, ENGW 3106W
    "Math 2374 , Chem 1062": "Math 2374, Chem 1062",  # CHEM 2920
    "MATH 2263 or equivalent , MATH 2373": "MATH 2263 or equivalent, MATH 2373",  # CEGE 4219
    "MATH 2373 or equivalent , 3521": "MATH 2373 or equivalent, 3521",  # IE 3522
    "PHYS 1302W , CHEM 2301": "PHYS 1302W, CHEM 2301",  # BBE 4301
    "regarding placement .": "regarding placement.",  # MUS 1152
    "the drug court movement , and": "the drug court movement, and",  # SOC 3243W
    # a comma with no space after it, one inside its word ("problem,s") and three with the space before instead
    "(DME,VOR,ILS)": "(DME, VOR, ILS)",  # AEM 8442
    "(GPS,GLDNASS)": "(GPS, GLDNASS)",  # AEM 8442
    "affect health?\u201d ,we will": "affect health?\u201d, we will",  # BIOL 1012
    "and experiences,quality care": "and experiences, quality care",  # EDUC 1002 (Duluth)
    "at the community level,and the": "at the community level, and the",  # PUBH 3102
    "Brazil ,and Portuguese-speaking": "Brazil, and Portuguese-speaking",  # PORT 3920
    "cultural specificities,problems, and": "cultural specificities, problems, and",  # HORT 4112
    "economic development,environmental concerns": "economic development, environmental concerns",  # SOC 4171, GLOS 4406
    "military officer ,or other": "military officer, or other",  # PA 5827
    "odometry, inertial,laser scan": "odometry, inertial, laser scan",  # CSCI 5552
    "processes, problem,s and resources": "processes, problems, and resources",  # PA 5927
    "theoretical papers,we will": "theoretical papers, we will",  # ANTH 4009W
    # a space before a closing bracket, or none after one
    "BA 3000 or BA 2021. )": "BA 3000 or BA 2021.)",  # IBUS 2021
    "1)compare and contrast": "1) compare and contrast",  # FNRM 4232W, as are the next four
    "2)develop and demonstrate": "2) develop and demonstrate",
    "3)evaluate visitor caused": "3) evaluate visitor caused",
    "4)understand and apply": "4) understand and apply",
    "5)demonstrate an understanding": "5) demonstrate an understanding",
    # "prereq" twice at the start of the prerequisites
    "prereq: prereq FR 3131": "prereq: FR 3131",  # LA 3004
    "prereq: Prereq-HRIR MA student": "prereq: HRIR MA student",  # HRIR 5662
    # a small first letter
    "pre-calculus introduction to the nature of the atmosphere": "Pre-calculus introduction to the nature of the atmosphere",  # ESPM 1425
    # full stops where the quotation marks belong; MUS 1021 has the same sentence with them
    ".art. and .popular. music": "\u201cart\u201d and \u201cpopular\u201d music",  # MUS 3021
    # a colon twice
    "credit has been received for: : 5110": "credit has been received for: 5110",  # NSCI 6110
    # a line holding only a full stop
    "Ration analysis. \n.\nprereq: MHA student": "Ration analysis.\n\nprereq: MHA student",  # PUBH 6535
}
# Lines the catalog has twice in a row, each listed by how it starts.
# A line can be repeated on purpose (the sign-up sentence under each programme in PUBH 8888), so a line that is not listed is left alone.
REPEATED_LINES = (
    "Learn how ordinary individuals and communities can inspire",  # LEAD 4481
    "prereq: 2003, 3020, Psychology major",  # PSY 3021 (Duluth)
    "prereq: 2nd or 3rd year in nursing curriculum",  # NURS 5011
    "prereq: [3015, 3025] or instr consent",  # EE 4541
    "prereq: psychology major, PSY 3020, 3021 or instructor consent",  # PSY 3022 (Duluth)
)
# Titles with no space after a colon or a comma, listed whole so that a time, a ratio or a number in another title is left alone.
TITLE_SLIPS = {
    # the catalog's own wording, which Schedule Builder serves too
    "Architecture Studio 03:Program": "Architecture Studio 03: Program",  # ARCH 4283
    "Fighting for History:Historical Roots of Contemporary Crises in Africa": "Fighting for History: Historical Roots of Contemporary Crises in Africa",  # AFRO 3436, HIST 3436
    "Healthcare Delivery Innovations:Optimizing Cost and Quality": "Healthcare Delivery Innovations: Optimizing Cost and Quality",  # MILI 6992
    "Honors:Principles of Marketing": "Honors: Principles of Marketing",  # MKTG 3001H
    "Marketing Analytics:Decision Making": "Marketing Analytics: Decision Making",  # MSMK 6052
    "Marketing Analytics:Insights": "Marketing Analytics: Insights",  # MSMK 6053
    "Resilience in Children & Youth:Global Perspectives": "Resilience in Children & Youth: Global Perspectives",  # MONT 4312
    # the registrar's short titles, of classes whose catalog title has the space
    "Bible:Context & Interpretation": "Bible: Context & Interpretation",  # CNES 1201
    "Fire Prevention,Emergency Prep": "Fire Prevention, Emergency Prep",  # Duluth SAFE 6201
    "US History:From Nixon to Trump": "US History: From Nixon to Trump",  # Morris HIST 3467
    "VSNM:Digitally Assisted Design": "VSNM: Digitally Assisted Design",  # Morris ARTS 1002
}
# Titles that are not the name of the class, each with the name the catalog (app.coursedog.com) gives it.
# Listed whole: the same words are another class's correct title, and no rule tells an abbreviation from a name.
CORRECTED_TITLES = {
    # the registrar's short titles, of classes the catalog search does not list; the catalog's long title, which Schedule Builder serves too
    "Corporate Soc Responsibility": "Corporate Social Responsibility",  # MADR 3014
    "Glaciers, Global Warming...": "Glaciers, Global Warming, and the Future",  # ESCI 1912
    "Intro Sensation and Perception": "Introduction to Sensation and Perception",  # MADR 3031
    "Leadership in a Dynamic Envir.": "Leadership in a Dynamic Environment",  # SEA 3029
    # the catalog's long title is a sentence about the class; its short title is the registrar's in every term
    "The study of laws affecting private business and publicly-traded companies.": "American Business Law",  # BLAW 6158
    # the catalog and the registrar repeat the class code in the title
    "IBUS 4325 - Behavioral Finance": "Behavioral Finance",  # IBUS 4325
    # the registrar and the catalog keep 100 characters of the title; the department's own page (gcc.umn.edu) has the rest
    "Introduction to Ecosystem Health: Challenges at the Intersection of Human, Animal, and Environmental": "Introduction to Ecosystem Health: Challenges at the Intersection of Human, Animal, and Environmental Health",  # GCC 1909
    # the registrar and the catalog misspell a word, which Schedule Builder serves too
    "Ways of Knowing in Youth Development Leadership: Using Research and Evlauation to Support Community": "Ways of Knowing in Youth Development Leadership: Using Research and Evaluation to Support Community",  # YOST 5950, YOST 5951
}
# Sentences the catalog ends with two full stops, which Schedule Builder serves too.
# Two full stops can be a pause ("like, well.. like nothing else" in HSEM 2074H), so a sentence that is not listed is left alone.
DOUBLED_FULL_STOPS = (
    "Chan/Zen, etc",  # ALL 3377, AMES 3377
    "classroom exercises/experiences",  # OUE 1086
    "influences on behavior",  # PSY 1511 (Rochester)
    "or instr consent",  # CSPH 5318, as ". ."
    "research paper, project",  # ANTH 5405
    "two interconnected parts",  # HECU 3573
)
DOUBLED_FULL_STOP = re.compile("(" + "|".join(map(re.escape, DOUBLED_FULL_STOPS)) + r")\. ?\.(?!\.)")
REPEATED_LINE = re.compile("^((?:" + "|".join(map(re.escape, REPEATED_LINES)) + r")[^\n]*)(?:\n[ \t]*)+\1$", re.MULTILINE)

LOST_WORD = re.compile(r"(?<!\w)(?:" + "|".join(map(re.escape, sorted(LOST_WORDS, key=len, reverse=True))) + r")(?!\w)")

QUESTION_WORD = r"(?:How|What|Why|Who|Whose|When|Where|Which|Is|Are|Do|Does|Did|Can|Should|Will)\b"

LOST_PUNCTUATION = (
    (re.compile(r"(?<=[\w.])\?(?=s\b)|(?<=n)\?(?=t\b)", re.IGNORECASE), "\u2019"),  # Firm?s, isn?t
    (
        re.compile(r"\b(I|you|we|they|he|she|it|who|that|there|what)\?(?=(?:ll|ve|re|d|m)\b)", re.IGNORECASE),
        "\\1\u2019",
    ),  # they?ve, but not bi?re
    # A phrase between "?" and "??" on one line lost both quotation marks; which side of the closing one the remaining mark is on depends on what is quoted.
    (
        re.compile(r"(?<![\w?!.])\?((?i:" + QUESTION_WORD + r")[^?\n]{0,120}\w)\?\?(?![\w?])"),
        "\u201c\\1?\u201d",
    ),  # ?What makes humans unique??, a quoted question
    (
        re.compile(r"(?<![\w?!.])\?(\w[^?\n]{0,120}\w)\?\?(?=\s+[A-Z\u201c]|\s*\Z)"),
        "\u201c\\1\u201d?",
    ),  # the ?good life?? In this, a quoted phrase ending a question
    (re.compile(r"(?<![\w?!.])\?(\w[^?\n]{0,60}\w)\?\?(?=\w)"), "\u201c\\1\u201d\u2014"),  # ?stuff??food, a quoted phrase before a dash
    (
        re.compile(r"(?<![\w?!.])\?(?!" + QUESTION_WORD + r")(\w[^?\n]{0,60}[\w,.!])\?(?![\w?])"),
        "\u201c\\1\u201d",
    ),  # ?drug war?, ?tribalism,? as a pair on one line; a lone "?" or the one ending a quoted "?How does it work?" may be a real question
    (re.compile(r"(?<=\S) \?(?= +(?!of\b)\S)"), " \u2013"),  # between words on one line; "about ? of" lost a fraction
    (re.compile(r"^([ \t]*)\?(?=[ \t])", re.MULTILINE), "\\1\u2022"),  # at the start of a line
)


# Characters the catalog leaves in from a word processor. A soft hyphen, or the "¬" a line-break hyphen became inside a word, is dropped.
# Spaces around a no-break space, an ideographic space or a paragraph separator become one plain space, or none before a closing bracket or the end of a line.
# A phrase between a low and a reversed quotation mark gets the usual pair.
STRAY_CHARACTERS = (
    (re.compile("\u00ad|(?<=[a-z])\u00ac(?=[a-z])"), ""),
    (re.compile(r"[ \u00a0\u2029\u3000]*[\u00a0\u2029\u3000][ \u00a0\u2029\u3000]*(?=[)\]\n]|\Z)"), ""),
    (re.compile(r"[ \u00a0\u2029\u3000]*[\u00a0\u2029\u3000][ \u00a0\u2029\u3000]*"), " "),
    (re.compile("\u201e([^\u201e\u201f\n]*)\u201f"), "\u201c\\1\u201d"),
    (re.compile("(?<=any sport)\u2011 (?=related)"), "-"),  # KIN 4385
)


def repair_stray_characters(text: str) -> str:
    for stray, repaired in STRAY_CHARACTERS:
        text = stray.sub(repaired, text)
    return text


def repair_lost_words(text: str) -> str:
    return LOST_WORD.sub(lambda word: LOST_WORDS[word[0]], text)


def repair_punctuation(text: str) -> str:
    """Restores punctuation the catalog lost: HTML entities, mis-decoded Windows-1252 characters, "?" placeholders and the break between two sentences, and drops stray characters."""
    for broken, repaired in LOST_CHARACTERS.items():
        text = text.replace(broken, repaired)
    text = repair_lost_words(text)
    for lost, repaired in LOST_PUNCTUATION:
        text = lost.sub(repaired, text)
    return repair_stray_characters(html.unescape(text).translate(C1_CONTROL_TO_WINDOWS_1252))


def repair_catalog_slips(text: str) -> str:
    for slip, repaired in CATALOG_SLIPS.items():
        text = text.replace(slip, repaired)
    return REPEATED_LINE.sub(r"\1", DOUBLED_FULL_STOP.sub(r"\1.", text))

libedAssociationTable = Table(
    "libedAssociationTable",
    Base.metadata,
    Column("left_id", ForeignKey("libed.id"),primary_key=True),
    Column("right_id", ForeignKey("classdistribution.id"),primary_key=True),
)

class Libed(Base):
    __tablename__ = "libed"
    id = Column(Integer,primary_key=True)
    name = Column(VARCHAR(128),nullable=False,unique=True)
    class_dists = relationship('ClassDistribution',secondary=libedAssociationTable,back_populates="libeds",lazy='selectin')
    def __str__(self) -> str:
        retVal = f"Libed: {self.name}"
        for class_dist in self.class_dists:
            retVal += "\n" + str(class_dist)
        return retVal       
    def __repr__(self) -> str:
        return f"Libed: {self.name}"

class TermDistribution(Base):
    __tablename__ = "termdistribution"
    id = Column(Integer,primary_key=True)
    dist_id = Column(Integer,ForeignKey('distribution.id',ondelete='CASCADE'),nullable=False,index=True)
    students = Column(Integer,nullable=False)
    term = Column(SmallInteger,nullable=False)
    grades = Column(JSON,nullable=False)

    def __str__(self) -> str:
        return f"{self.classdist.dept_abbr} {self.classdist.course_num} taught by {self.dist.prof.name} in {term_to_name(self.term)} for {self.students} students with a grade distribution of {self.grades}"
    def __repr__(self) -> str:
        return f"{self.classdist.dept_abbr} {self.classdist.course_num} taught by {self.dist.prof.name} in {term_to_name(self.term)} for {self.students} students with a grade distribution of {self.grades}"


class Distribution(Base):
    __tablename__ = "distribution"
    id = Column(Integer,primary_key=True)
    class_id = Column(Integer,ForeignKey('classdistribution.id',ondelete='CASCADE'),nullable=False,index=True)
    professor_id = Column(Integer,ForeignKey('professor.id',ondelete='CASCADE'),nullable=True,index=True)
    # There are ocassionally classes that do not have a professor listed, hence why this is nullable
    # It will be displayed as unlisted professor in class distributions.
    term_dists = relationship('TermDistribution',backref="dist")
    def __str__(self) -> str:
        return f"{self.classdist.dept_abbr} {self.classdist.course_num} taught by {self.prof.name} over {len(self.term_dists)} terms."
    def __repr__(self) -> str:
        return f"{self.classdist.dept_abbr} {self.classdist.course_num} taught by {self.prof.name} over {len(self.term_dists)} terms."
        

class SmallSectionTerm(Base):
    """
    The sections of a class that one instructor taught in one term to fewer than ten students each.
    The registrar withholds the grades of such a section, so it has no place in a grade distribution.
    The instructor is kept by name and x500 as the registrar lists them; `professor_id` is set only
    when graded rows show that professor under the same x500, so that it never names another person.
    """
    __tablename__ = "smallsectionterm"
    id = Column(Integer,primary_key=True)
    class_id = Column(Integer,ForeignKey('classdistribution.id',ondelete='CASCADE'),nullable=False,index=True)
    professor_id = Column(Integer,ForeignKey('professor.id',ondelete='SET NULL'),nullable=True)
    instructor = Column(VARCHAR(255),nullable=False)
    x500 = Column(VARCHAR(16),nullable=True)
    term = Column(SmallInteger,nullable=False)
    sections = Column(SmallInteger,nullable=False)
    students = Column(SmallInteger,nullable=False)


class Professor(Base):
    __tablename__ = "professor"
    id = Column(Integer,primary_key=True)
    name = Column(VARCHAR(255),nullable=False)
    RMP_score = Column(Float,nullable=True)
    RMP_diff = Column(Float,nullable=True)
    RMP_link = Column(VARCHAR(512),nullable=True)
    x500 = Column(VARCHAR(16),nullable=True)

    dists = relationship('Distribution',backref="prof")

    def __repr__(self) -> str:
        retVal = f"{self.name} has a RMP of {self.RMP_score} and has the following distributions\n"
        for dist in self.dists:
            retVal += f"{repr(dist)}\n"
        return retVal


class ClassDistribution(Base):
    __tablename__ = "classdistribution"
    id = Column(Integer,primary_key=True)

    campus = Column(VARCHAR(8),nullable=True)
    dept_abbr = Column(VARCHAR(4),nullable=True)
    course_num = Column(VARCHAR(8),nullable=True)

    class_desc = Column(VARCHAR(255),nullable=False)
    total_students = Column(Integer,nullable=False)
    total_grades = Column(JSON,nullable=False)
    # ASR VALS
    onestop = Column(VARCHAR(512),nullable=True)
    onestop_desc = Column(VARCHAR(2048),nullable=True)
    cred_min = Column(SmallInteger,nullable=True)
    cred_max = Column(SmallInteger,nullable=True)
    # SRT VALS: Deep Understanding, Stimulated Interest, Technical Effectiveness, Activities Supported Learning, Effort Reasonable, Grading Standards, Recommend, Number Responses
    srt_vals = Column(JSON,nullable=True)

    dists = relationship('Distribution',backref="classdist")
    libeds = relationship('Libed',secondary=libedAssociationTable,back_populates="class_dists",lazy='selectin')

    __table_args__ = (
        ForeignKeyConstraint(['campus','dept_abbr'], ['departmentdistribution.campus','departmentdistribution.dept_abbr']),
        # Class lookups use the first three columns. Class search reads all five
        # and nothing else, so it never opens the class rows.
        Index('ix_classdistribution_search','campus','dept_abbr','course_num','class_desc','total_students'),
    )

    @validates("class_desc")
    def normalize_class_desc(self, key: str, class_desc: str) -> str:
        # Source titles arrive with line breaks, tabs and padding, which search cannot match.
        title = " ".join(repair_punctuation(class_desc).split())
        title = TITLE_SLIPS.get(title, title)
        return CORRECTED_TITLES.get(title, title)

    @validates("onestop")
    def drop_retired_catalog_link(self, key: str, onestop: str | None) -> str | None:
        # The registrar still lists some classes whose catalog page is gone, so the importer would link them again.
        return None if onestop in retired_catalog_links else onestop

    @validates("onestop_desc")
    def repair_onestop_desc(self, key: str, onestop_desc: str | None) -> str | None:
        return onestop_desc and repair_catalog_slips(repair_punctuation(onestop_desc))

    def __str__(self) -> str:
        return f"{self.dept_abbr} {self.course_num}: {self.total_grades}"

    def __repr__(self) -> str:
        retVal = f"{self.campus} {self.dept_abbr} {self.course_num} ({self.class_desc}) has been taught to {self.total_students} with an overall distribution of {self.total_grades} comprised of the following:\n"
        for dist in self.dists:
            retVal += f"{repr(dist)}\n"
        return retVal

class DepartmentDistribution(Base):
    __tablename__ = "departmentdistribution"
    campus = Column(VARCHAR(8),nullable=True)
    dept_abbr = Column(VARCHAR(4),nullable=False)
    
    dept_name = Column(VARCHAR(255),nullable=False)
    class_dists = relationship('ClassDistribution',backref="dept",lazy="selectin")

    __table_args__ = (
        PrimaryKeyConstraint('campus','dept_abbr'),
    )

    def __repr__(self) -> str:
        retVal = f"The department of {self.dept_abbr} - {self.dept_name} has the following distributions:\n"
        for dist in self.class_dists:
            retVal += f"{str(dist)}\n"
        return retVal


# An import waits up to ten minutes for another to finish storing a term, which takes about half a minute.
engine = create_engine("sqlite:///../ProcessedData.db",echo=False,future=True,connect_args={"timeout": 600})
Session = sessionmaker(bind=engine, autoflush=False)


def compact(engine):
    """Rewrites the database file without the pages emptied by replaced or deleted rows, which SQLite otherwise keeps."""
    with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as connection:
        connection.exec_driver_sql("VACUUM")
