"""Spell Evaluation in two YOST titles

Revision ID: c5e2a7f918b4
Revises: d3b8f6a41c92
Create Date: 2026-12-30 19:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c5e2a7f918b4'
down_revision = 'd3b8f6a41c92'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('class_desc', sa.VARCHAR),
)

# The registrar and the catalog misspell a word, which Schedule Builder serves too.
CORRECTED_TITLES = {
    "Ways of Knowing in Youth Development Leadership: Using Research and Evlauation to Support Community": "Ways of Knowing in Youth Development Leadership: Using Research and Evaluation to Support Community",  # YOST 5950, YOST 5951
}


def upgrade() -> None:
    for stored, corrected in CORRECTED_TITLES.items():
        op.execute(classdistribution.update().where(classdistribution.c.class_desc == stored).values(class_desc=corrected))


def downgrade() -> None:
    pass
