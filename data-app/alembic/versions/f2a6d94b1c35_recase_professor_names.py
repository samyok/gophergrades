"""Give name case to professor names stored wholly in capitals or lowercase

Revision ID: f2a6d94b1c35
Revises: e8c13f7a2b90
Create Date: 2026-12-24 21:00:00.000000

"""
from alembic import op
from nameparser import HumanName
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'f2a6d94b1c35'
down_revision = 'e8c13f7a2b90'
branch_labels = None
depends_on = None

professor = sa.table(
    'professor',
    sa.column('id', sa.Integer),
    sa.column('name', sa.VARCHAR),
)


def name_case(name: str) -> str:
    # Same rule as Process.name_case.
    # "MT MT" may be how that instructor is known, so initials stay as the source spells them.
    if all(len(word) <= 2 for word in name.split()):
        return name
    parsed = HumanName(name)
    parsed.capitalize()
    recased = str(parsed)
    # Anything but a change of letter case means the parser rearranged the name.
    return recased if recased.casefold() == name.casefold() else name


def upgrade() -> None:
    connection = op.get_bind()

    for prof_id, name in connection.execute(sa.select(professor.c.id, professor.c.name)).fetchall():
        recased = name_case(name)
        if recased != name:
            connection.execute(professor.update().where(professor.c.id == prof_id).values(name=recased))


def downgrade() -> None:
    # Which names were stored in one letter case is not kept, so there is nothing to restore.
    pass
