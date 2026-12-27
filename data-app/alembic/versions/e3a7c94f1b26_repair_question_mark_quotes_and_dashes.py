"""Repair quotation marks and dashes still stored as question marks in class descriptions

Revision ID: e3a7c94f1b26
Revises: e5a9c2d7f416
Create Date: 2026-12-26 17:30:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'e3a7c94f1b26'
down_revision = 'e5a9c2d7f416'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('onestop_desc', sa.VARCHAR),
)

# The phrases, words and rules db.Models.repair_punctuation gained when this migration was written.
LOST_CHARACTERS = {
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

LOST_WORDS = {
    # "?" for an em dash
    **{word: word.replace("?", "\u2014") for word in (
        "capital?are civilizations?and competence?a counsel?acute culture?Rome?as divisions?in flows?both futures?of "
        "historiography?how history?and humans?or mail?our merits?both Mexico?and others?about philosophies?from today?good "
        "topics?such wellbeing?are "
    ).split()},
    # "?" for an en dash
    **{word: word.replace("?", "\u2013") for word in "1700?1750 8000?ca.".split()},
    # "?" for a space
    **{word: word.replace("?", " ") for word in "-?Learn Holocaust.?We".split()},
}
LOST_WORD = re.compile(r"(?<!\w)(?:" + "|".join(map(re.escape, sorted(LOST_WORDS, key=len, reverse=True))) + r")(?!\w)")

QUESTION_WORD = r"(?:How|What|Why|Who|Whose|When|Where|Which|Is|Are|Do|Does|Did|Can|Should|Will)\b"

# A phrase between "?" and "??" on one line lost both quotation marks.
LOST_QUOTATION_MARKS = (
    (re.compile(r"(?<![\w?!.])\?((?i:" + QUESTION_WORD + r")[^?\n]{0,120}\w)\?\?(?![\w?])"), "\u201c\\1?\u201d"),  # a quoted question
    (re.compile(r"(?<![\w?!.])\?(\w[^?\n]{0,120}\w)\?\?(?=\s+[A-Z\u201c]|\s*\Z)"), "\u201c\\1\u201d?"),  # a quoted phrase ending a question
    (re.compile(r"(?<![\w?!.])\?(\w[^?\n]{0,60}\w)\?\?(?=\w)"), "\u201c\\1\u201d\u2014"),  # a quoted phrase before a dash
)


def repair_question_marks(text: str) -> str:
    for broken, repaired in LOST_CHARACTERS.items():
        text = text.replace(broken, repaired)
    text = LOST_WORD.sub(lambda word: LOST_WORDS[word[0]], text)
    for lost, repaired in LOST_QUOTATION_MARKS:
        text = lost.sub(repaired, text)
    return text


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.onestop_desc).where(classdistribution.c.onestop_desc.is_not(None))
    )
    for class_id, description in classes.fetchall():
        repaired = repair_question_marks(description)
        if repaired != description:
            connection.execute(
                classdistribution.update().where(classdistribution.c.id == class_id).values(onestop_desc=repaired)
            )


def downgrade() -> None:
    # The question marks are not kept, so there is nothing to restore.
    pass
