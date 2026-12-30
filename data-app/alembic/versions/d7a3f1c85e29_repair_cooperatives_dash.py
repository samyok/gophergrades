"""Repair the dash LAW 6807's description lost to "?"

Revision ID: d7a3f1c85e29
Revises: a7d3c9e15b42
Create Date: 2026-12-30 00:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'd7a3f1c85e29'
down_revision = 'a7d3c9e15b42'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('onestop_desc', sa.VARCHAR),
)

# The course catalog has "social\u2014f coops", with the dash and without the "o" of "of".
LOST_DASH = "economic and social?f coops"
REPAIRED = "economic and social\u2014f coops"


def upgrade() -> None:
    op.execute(
        classdistribution.update()
        .where(classdistribution.c.onestop_desc.contains(LOST_DASH, autoescape=True))
        .values(onestop_desc=sa.func.replace(classdistribution.c.onestop_desc, LOST_DASH, REPAIRED))
    )


def downgrade() -> None:
    # The question mark is not kept, so there is nothing to restore.
    pass
