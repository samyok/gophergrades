"""Restore the Dakota word for wild rice in the ESCI 1909 title and description

Revision ID: c7d3a9e5b214
Revises: b6e1f4a92c57
Create Date: 2026-12-30 16:30:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c7d3a9e5b214'
down_revision = 'b6e1f4a92c57'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('class_desc', sa.VARCHAR),
    sa.column('onestop_desc', sa.VARCHAR),
)

# The catalog and Schedule Builder both serve "Psi?" for "Psiŋ" (ESCI 1909), so the spelling is the one the university's own pages use.
# Matched as a whole word, so the repaired text and a real question ending in "Psi?" are left alone.
LOST_WORDS = {
    "Manoomin/Psi?": "Manoomin/Psi\u014b",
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
