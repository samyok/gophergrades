"""Repair paired question marks that stand for lost quotation marks in class titles and descriptions

Revision ID: c9d27e5a4f18
Revises: b6e4d10c7a29
Create Date: 2026-12-24 23:30:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c9d27e5a4f18'
down_revision = 'b6e4d10c7a29'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('class_desc', sa.VARCHAR),
    sa.column('onestop_desc', sa.VARCHAR),
)

# Same rules as the paired "?" part of db.Models.repair_punctuation.
LOST_CHARACTERS = {
    "Oceti ?akowi?": "Oceti \u0160akowi\u014b",  # AMIN 3312, not a quoted word
    "?galit?": "\u00e9galit\u00e9",  # AHS 3003, not a quoted word
}

# ?drug war?, ?tribalism,? as a pair on one line; a lone "?" or the one ending a quoted "?How does it work?" may be a real question
LOST_QUOTATION_MARKS = re.compile(
    r"(?<![\w?!.])\?(?!(?:How|What|Why|Who|Whose|When|Where|Which|Is|Are|Do|Does|Did|Can|Should|Will)\b)(\w[^?\n]{0,60}[\w,.!])\?(?![\w?])"
)


def repair_quotation_marks(text: str) -> str:
    for broken, repaired in LOST_CHARACTERS.items():
        text = text.replace(broken, repaired)
    return LOST_QUOTATION_MARKS.sub("\u201c\\1\u201d", text)


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.class_desc, classdistribution.c.onestop_desc)
    )
    for class_id, title, description in classes.fetchall():
        repaired = {"class_desc": repair_quotation_marks(title)}
        if description is not None:
            repaired["onestop_desc"] = repair_quotation_marks(description)
        if repaired["class_desc"] != title or repaired.get("onestop_desc") != description:
            connection.execute(
                classdistribution.update().where(classdistribution.c.id == class_id).values(**repaired)
            )


def downgrade() -> None:
    # The question marks are not kept, so there is nothing to restore.
    pass
