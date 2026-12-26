"""Repair words that lost an accented letter or a dash to a question mark in class titles and descriptions

Revision ID: d4b8e2f61a37
Revises: b6e2f4a81d93
Create Date: 2026-12-25 22:30:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'd4b8e2f61a37'
down_revision = 'b6e2f4a81d93'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('class_desc', sa.VARCHAR),
    sa.column('onestop_desc', sa.VARCHAR),
)

# The words db.Models.repair_punctuation restored when this migration was written.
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
        "courses?and craft?a Cybersecurity?also day?as decolonization?exploring democracy?through department?hence development?as "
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
        "woman?that women?farmers women?gets works?his works?the world?from world?racial written?and "
    ).split()},
    # "?" for an en dash
    **{word: word.replace("?", "\u2013") for word in (
        "1700?1880 19th?21st 5th?4th 6?8 7405?7406 chain?centric coming?of?age cultures?of definition?across Prereq?[3101 "
    ).split()},
    # "?" for a hyphen
    **{word: word.replace("?", "-") for word in (
        "3rd?generation evidence?based far?reaching food?related hands?on in?depth multi?media real?world state?of?the?art "
    ).split()},
    # "?" for a space
    **{word: word.replace("?", " ") for word in (
        "of?randomness of?sustainable representation.?Additional?topics the?water "
    ).split()},
}
LOST_WORD = re.compile(r"(?<!\w)(?:" + "|".join(map(re.escape, sorted(LOST_WORDS, key=len, reverse=True))) + r")(?!\w)")


def repair_lost_words(text: str) -> str:
    return LOST_WORD.sub(lambda word: LOST_WORDS[word[0]], text)


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.class_desc, classdistribution.c.onestop_desc)
    )
    for class_id, title, description in classes.fetchall():
        repaired = {"class_desc": repair_lost_words(title)}
        if description is not None:
            repaired["onestop_desc"] = repair_lost_words(description)
        if repaired["class_desc"] != title or repaired.get("onestop_desc") != description:
            connection.execute(
                classdistribution.update().where(classdistribution.c.id == class_id).values(**repaired)
            )


def downgrade() -> None:
    # The question marks are not kept, so there is nothing to restore.
    pass
