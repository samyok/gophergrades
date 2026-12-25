"""Repair question marks that stand for lost punctuation in class titles and descriptions

Revision ID: e8c13f7a2b90
Revises: d5f2a8c41e67
Create Date: 2026-12-24 20:00:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'e8c13f7a2b90'
down_revision = 'd5f2a8c41e67'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('class_desc', sa.VARCHAR),
    sa.column('onestop_desc', sa.VARCHAR),
)

# Same rules as the "?" part of db.Models.repair_punctuation.
LOST_CHARACTERS = {
    "Al-Andal?s": "Al-Andal\u00fas",  # SPAN 3703, not a possessive
    "Na?ve": "Na\u00efve",  # ARTH 5576
    "na?ve": "na\u00efve",  # ESPM 3921 and others
    "nonpro?t": "nonprofit",  # BIOL 5701, a lost "fi" ligature
}

LOST_PUNCTUATION = (
    (re.compile(r"(?<=[\w.])\?(?=s\b)|(?<=n)\?(?=t\b)", re.IGNORECASE), "\u2019"),  # Firm?s, isn?t
    (
        re.compile(r"\b(I|you|we|they|he|she|it|who|that|there|what)\?(?=(?:ll|ve|re|d|m)\b)", re.IGNORECASE),
        "\\1\u2019",
    ),  # they?ve, but not bi?re
    (re.compile(r"(?<=\S) \?(?= +(?!of\b)\S)"), " \u2013"),  # between words on one line; "about ? of" lost a fraction
    (re.compile(r"^([ \t]*)\?(?=[ \t])", re.MULTILINE), "\\1\u2022"),  # at the start of a line
)


def repair_question_marks(text: str) -> str:
    for broken, repaired in LOST_CHARACTERS.items():
        text = text.replace(broken, repaired)
    for lost, repaired in LOST_PUNCTUATION:
        text = lost.sub(repaired, text)
    return text


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.class_desc, classdistribution.c.onestop_desc)
    )
    for class_id, title, description in classes.fetchall():
        repaired = {"class_desc": repair_question_marks(title)}
        if description is not None:
            repaired["onestop_desc"] = repair_question_marks(description)
        if repaired["class_desc"] != title or repaired.get("onestop_desc") != description:
            connection.execute(
                classdistribution.update().where(classdistribution.c.id == class_id).values(**repaired)
            )


def downgrade() -> None:
    # The question marks are not kept, so there is nothing to restore.
    pass
