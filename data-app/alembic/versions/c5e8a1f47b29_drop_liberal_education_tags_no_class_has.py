"""Drop liberal education tags no class has

Revision ID: c5e8a1f47b29
Revises: e4c9a7b2d518
Create Date: 2026-12-30 11:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c5e8a1f47b29'
down_revision = 'e4c9a7b2d518'
branch_labels = None
depends_on = None

libed = sa.table('libed', sa.column('id', sa.Integer), sa.column('name', sa.VARCHAR))
libed_association = sa.table('libedAssociationTable', sa.column('left_id', sa.Integer), sa.column('right_id', sa.Integer))

# Tags the catalog has no attribute for, so no class was ever given them; libed_mapping no longer lists them.
# "Historical Perspective" is not "Historical Perspectives", which classes do have.
UNUSED_TAGS = ("International Perspective Theme", "Historical Perspective")


def upgrade() -> None:
    op.execute(
        libed.delete().where(
            libed.c.name.in_(UNUSED_TAGS),
            libed.c.id.not_in(sa.select(libed_association.c.left_id)),
        )
    )


def downgrade() -> None:
    # The tags had no classes, and the import no longer creates them.
    pass
