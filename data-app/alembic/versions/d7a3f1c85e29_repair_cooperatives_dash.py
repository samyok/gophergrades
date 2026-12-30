"""Repair the dash LAW 6807's description lost to "?"

Revision ID: d7a3f1c85e29
Revises: c5f2e8a37d41
Create Date: 2026-12-30 00:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'd7a3f1c85e29'
down_revision = 'c5f2e8a37d41'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('onestop_desc', sa.VARCHAR),
)

# The course catalog has "social\u2014f coops", with the dash and without the "o" of "of".
LOST_DASH = "economic and social?f coops"
REPAIRED = "economic and social\u2014f coops"


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.onestop_desc).where(
            classdistribution.c.onestop_desc.contains(LOST_DASH, autoescape=True)
        )
    )
    for class_id, description in classes.fetchall():
        connection.execute(
            classdistribution.update()
            .where(classdistribution.c.id == class_id)
            .values(onestop_desc=description.replace(LOST_DASH, REPAIRED))
        )


def downgrade() -> None:
    # The question mark is not kept, so there is nothing to restore.
    pass
