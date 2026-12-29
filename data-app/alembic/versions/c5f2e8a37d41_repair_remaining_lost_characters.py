"""Repair the remaining characters class descriptions lost to "?"

Revision ID: c5f2e8a37d41
Revises: b3e7a1d94c62
Create Date: 2026-12-29 03:00:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c5f2e8a37d41'
down_revision = 'b3e7a1d94c62'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('onestop_desc', sa.VARCHAR),
)

# Each phrase is stored with "?" where Schedule Builder's description has the character on the right.
LOST_CHARACTERS = {
    # the apostrophe of a plural possessive
    "Cervantes? Don Quijote": "Cervantes\u2019 Don Quijote",
    "creditors? (\u201cABC\u201d)": "creditors\u2019 (\u201cABC\u201d)",
    "firms? M&A": "firms\u2019 M&A",
    "Sophocles? Oedipus": "Sophocles\u2019 Oedipus",
    "Stockholders? Equity": "Stockholders\u2019 Equity",
    "the students?  international": "the students\u2019  international",
    # CSPH 5322 has the "first course" sentence too, but Schedule Builder serves it with "?", so only CSPH 4311's wording is listed.
    "first course in a sequence of three (3) courses in the University of Minnesota Yoga Teachers? Education & Training Sequence. Students who complete the three courses A-F or S/N may be qualified to register":
        "first course in a sequence of three (3) courses in the University of Minnesota Yoga Teachers\u2019 Education & Training Sequence. Students who complete the three courses A-F or S/N may be qualified to register",
    "second course in a sequence of three (3) courses in the University of Minnesota Yoga Teachers? Education":
        "second course in a sequence of three (3) courses in the University of Minnesota Yoga Teachers\u2019 Education",
    "third course in a sequence of three (3) courses in the University of Minnesota Yoga Teachers? Education":
        "third course in a sequence of three (3) courses in the University of Minnesota Yoga Teachers\u2019 Education",
    # a symbol or a letter
    "About ? of the course grade": "About \u2153 of the course grade",
    "any sport? related": "any sport\u2011 related",
    "Cisco? Certified": "Cisco\u00ae Certified",
    "(CCNA?) exam": "(CCNA\u00ae) exam",
    "DC: 0-5? framework": "DC: 0-5\u2122 framework",
    "describe ?[s]peculative": "describe \u201c[s]peculative",
    "M[?]ssbauer": "M[\u00f6]ssbauer",
    "vis-?-vis": "vis-\u00e0-vis",
    "years ago (? 500 million": "years ago (\u00b1 500 million",
    "your car mechanic?\n-Why": "your car mechanic\u2026\n-Why",
    # a no-break space, an ideographic space or a paragraph separator
    "(cohort program).?5051-5052": "(cohort program).\u00a05051-5052",
    "(cohort program).?5053-5054": "(cohort program).\u00a05053-5054",
    "(cohort program).?5055-5056": "(cohort program).\u00a05055-5056",
    "BA 3000.?)": "BA 3000.\u00a0)",
    "explain things!?Technical": "explain things!\u2029Technical",
    "historical research.??": "historical research.\u00a0\u00a0",
    "JPN1011).?": "JPN1011).\u3000",
    "preparing for NAVLE.?": "preparing for NAVLE.\u00a0",
    "various means.? Students": "various means.\u2029 Students",
    "various means.?Students": "various means.\u2029Students",
}
LOST_CHARACTER = re.compile(
    r"(?<!\w)(?:" + "|".join(map(re.escape, sorted(LOST_CHARACTERS, key=len, reverse=True))) + r")(?!\w)"
)


def repair_lost_characters(text: str) -> str:
    return LOST_CHARACTER.sub(lambda phrase: LOST_CHARACTERS[phrase[0]], text)


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.onestop_desc).where(
            classdistribution.c.onestop_desc.is_not(None)
        )
    )
    for class_id, description in classes.fetchall():
        repaired = repair_lost_characters(description)
        if repaired != description:
            connection.execute(
                classdistribution.update().where(classdistribution.c.id == class_id).values(onestop_desc=repaired)
            )


def downgrade() -> None:
    # The question marks are not kept, so there is nothing to restore.
    pass
