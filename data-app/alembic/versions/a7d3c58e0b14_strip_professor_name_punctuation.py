"""Remove punctuation stored before professor names

Revision ID: a7d3c58e0b14
Revises: f2a6d94b1c35
Create Date: 2026-12-24 22:00:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a7d3c58e0b14'
down_revision = 'f2a6d94b1c35'
branch_labels = None
depends_on = None

professor = sa.table(
    'professor',
    sa.column('id', sa.Integer),
    sa.column('name', sa.VARCHAR),
)

# Same rule as Process.without_leading_punctuation.
LEADING_PUNCTUATION = re.compile(r"^[^\w'’]+")


def upgrade() -> None:
    connection = op.get_bind()

    names = dict(connection.execute(sa.select(professor.c.id, professor.c.name)).tuples().all())
    taken = {name.casefold() for name in names.values()}
    for prof_id, name in names.items():
        stripped = LEADING_PUNCTUATION.sub("", name)
        # A name another professor already has is left alone: renaming would make two rows for one person.
        if stripped and stripped != name and stripped.casefold() not in taken:
            connection.execute(professor.update().where(professor.c.id == prof_id).values(name=stripped))
            taken.add(stripped.casefold())


def downgrade() -> None:
    # Which names had punctuation before them is not kept, so there is nothing to restore.
    pass
