"""Clear RMP scores of profiles without ratings

Revision ID: c6f1d8b3a927
Revises: c5e8a1f47b29
Create Date: 2026-12-30 03:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c6f1d8b3a927'
down_revision = 'c5e8a1f47b29'
branch_labels = None
depends_on = None

professor = sa.table(
    'professor',
    sa.column('RMP_score', sa.Float),
    sa.column('RMP_diff', sa.Float),
)


def upgrade() -> None:
    # RMP rates from 1 to 5 and reports the averages of a profile nobody has rated as 0,
    # so a stored 0 is a missing score. The link to the profile stays.
    op.execute(
        professor.update()
        .where(professor.c.RMP_score == 0, professor.c.RMP_diff == 0)
        .values(RMP_score=None, RMP_diff=None)
    )


def downgrade() -> None:
    # The cleared values were never scores, so there is nothing to restore.
    pass
