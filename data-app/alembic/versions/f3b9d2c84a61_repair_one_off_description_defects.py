"""Repair one-off defects in class descriptions

Revision ID: f3b9d2c84a61
Revises: e1b6d4a82c57
Create Date: 2026-12-30 13:00:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'f3b9d2c84a61'
down_revision = 'e1b6d4a82c57'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('onestop_desc', sa.VARCHAR),
)

# Characters the catalog lost, matched as whole words so that a repaired description is left alone.
LOST_WORDS = {
    # a dash served as "?", and the hyphen its pair was typed as
    "signal ?speech production -": "signal \u2013 speech production \u2013",  # SLHS 3305W
    "into language? speech perception": "into language \u2013 speech perception",  # SLHS 3305W
    # a letter cut off the start or the end of the description
    "echniques for design and development of software using Java": "Techniques for design and development of software using Java",  # CSCI 2081
    "chemfaq@umn.ed": "chemfaq@umn.edu",  # CHEM 1015
    # nothing where two sentences meet
    "markets.Topics vary": "markets. Topics vary",  # ACCT 5320
    "sector.They learn": "sector. They learn",  # MGMT 4018
}
LOST_WORD = re.compile(r"(?<!\w)(?:" + "|".join(map(re.escape, sorted(LOST_WORDS, key=len, reverse=True))) + r")(?!\w)")

# Slips in the catalog's own wording. Only listed phrases are rewritten.
CATALOG_SLIPS = {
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
REPEATED_LINE = re.compile("^((?:" + "|".join(map(re.escape, REPEATED_LINES)) + r")[^\n]*)(?:\n[ \t]*)+\1$", re.MULTILINE)


def repair_description(text: str) -> str:
    text = LOST_WORD.sub(lambda word: LOST_WORDS[word[0]], text)
    for slip, repaired in CATALOG_SLIPS.items():
        text = text.replace(slip, repaired)
    return REPEATED_LINE.sub(r"\1", text)


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.onestop_desc).where(
            classdistribution.c.onestop_desc.is_not(None)
        )
    )
    for class_id, description in classes.fetchall():
        repaired = repair_description(description)
        if repaired != description:
            connection.execute(
                classdistribution.update().where(classdistribution.c.id == class_id).values(onestop_desc=repaired)
            )


def downgrade() -> None:
    # The defects are not kept, so there is nothing to restore.
    pass
