"""Clear RMP values on professors sharing an RMP link

Revision ID: e7b41c0a95d3
Revises: c3a9e5d17b42
Create Date: 2026-12-24 04:40:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'e7b41c0a95d3'
down_revision = 'c3a9e5d17b42'
branch_labels = None
depends_on = None

professor = sa.table(
    'professor',
    sa.column('RMP_score', sa.Float),
    sa.column('RMP_diff', sa.Float),
    sa.column('RMP_link', sa.VARCHAR),
)


def upgrade() -> None:
    # One RMP profile is one person, so a link held by several professors
    # was matched on part of a name and is wrong for all but at most one.
    shared_links = (
        sa.select(professor.c.RMP_link)
        .where(professor.c.RMP_link.is_not(None))
        .group_by(professor.c.RMP_link)
        .having(sa.func.count() > 1)
    )
    op.execute(
        professor.update()
        .where(professor.c.RMP_link.in_(shared_links))
        .values(RMP_score=None, RMP_diff=None, RMP_link=None)
    )


def downgrade() -> None:
    # The cleared values were wrong, so there is nothing to restore.
    pass
