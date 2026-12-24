"""Remove the asterisk stored before the professor name Meixi

Revision ID: a7d3c58e0b14
Revises: f2a6d94b1c35
Create Date: 2026-12-24 22:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a7d3c58e0b14'
down_revision = 'f2a6d94b1c35'
branch_labels = None
depends_on = None

professor = sa.table(
    'professor',
    sa.column('name', sa.VARCHAR),
)


def upgrade() -> None:
    # The only name stored with punctuation before it; imports no longer store one (Process.process_profs).
    op.execute(professor.update().where(professor.c.name == "* Meixi").values(name="Meixi"))


def downgrade() -> None:
    # A stored "Meixi" may never have had the asterisk, so there is nothing safe to restore.
    pass
