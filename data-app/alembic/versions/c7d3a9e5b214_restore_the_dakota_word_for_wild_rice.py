"""Restore the Dakota word for wild rice in the ESCI 1909 title and description

Revision ID: c7d3a9e5b214
Revises: b6e1f4a92c57
Create Date: 2026-12-30 16:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c7d3a9e5b214'
down_revision = 'b6e1f4a92c57'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('class_desc', sa.VARCHAR),
    sa.column('onestop_desc', sa.VARCHAR),
)

# The catalog and Schedule Builder both serve "Psi?" for "Psiŋ" (ESCI 1909), so the spelling is the one the university's own pages use.
LOST_WORD = "Manoomin/Psi?"
REPAIRED = "Manoomin/Psi\u014b"


def upgrade() -> None:
    title, description = classdistribution.c.class_desc, classdistribution.c.onestop_desc
    op.execute(
        classdistribution.update()
        .where(sa.or_(title.contains(LOST_WORD, autoescape=True), description.contains(LOST_WORD, autoescape=True)))
        .values(
            class_desc=sa.func.replace(title, LOST_WORD, REPAIRED),
            onestop_desc=sa.func.replace(description, LOST_WORD, REPAIRED),
        )
    )


def downgrade() -> None:
    # The question marks are not kept, so there is nothing to restore.
    pass
