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
# Matched as a whole word, as the importer does, so a question mark that is followed by a letter is kept.
LOST_WORD = "Manoomin/Psi?"
REPAIRED = "Manoomin/Psi\u014b"
WHOLE_LOST_WORD = re.compile(r"(?<!\w)" + re.escape(LOST_WORD) + r"(?!\w)")


def repair_lost_word(text: str | None) -> str | None:
    return text and WHOLE_LOST_WORD.sub(REPAIRED, text)


def upgrade() -> None:
    connection = op.get_bind()
    title, description = classdistribution.c.class_desc, classdistribution.c.onestop_desc

    # Only the classes that have the phrase are read.
    classes = connection.execute(
        sa.select(classdistribution.c.id, title, description).where(
            sa.or_(title.contains(LOST_WORD, autoescape=True), description.contains(LOST_WORD, autoescape=True))
        )
    ).fetchall()
    for class_id, class_desc, onestop_desc in classes:
        connection.execute(
            classdistribution.update()
            .where(classdistribution.c.id == class_id)
            .values(class_desc=repair_lost_word(class_desc), onestop_desc=repair_lost_word(onestop_desc))
        )


def downgrade() -> None:
    # The question marks are not kept, so there is nothing to restore.
    pass
