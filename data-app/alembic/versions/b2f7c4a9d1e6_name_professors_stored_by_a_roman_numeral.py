"""Name professors stored by a Roman numeral

Revision ID: b2f7c4a9d1e6
Revises: a3c7e9d15f48
Create Date: 2026-12-30 13:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b2f7c4a9d1e6'
down_revision = 'a3c7e9d15f48'
branch_labels = None
depends_on = None

# Names stored with the generational numeral in place of the first name, each mapped to the one
# person the registrar files give that surname and numeral ("Lassiter IV,Jack Dempsey"). The rows
# are renamed, not merged: the registrar file gives some class sections stored under each of them
# to someone else, so their terms stay where they are. Three keep the numeral because the name
# without it is the row of the terms imported since. These are the pairs added to
# mapping.mappings.professor_name_variants with this migration, kept here so that a pair added
# there later does not change what this migration does.
FULL_NAMES = {
    "III Evans": "Robert Evans III",
    "IV Lassiter": "Jack Lassiter IV",
    "III Stratton": "Robert Stratton III",
    "II Woods": "Timothy Woods",
}

professor = sa.table(
    'professor',
    sa.column('id', sa.Integer),
    sa.column('name', sa.VARCHAR),
)


def rename(connection, names: dict[str, str]) -> None:
    """Gives each stored name its new one, unless the new one is stored already as another row."""
    stored_names = {name.casefold(): name for (name,) in connection.execute(sa.select(professor.c.name)).fetchall()}
    for old_name, new_name in names.items():
        if old_name.casefold() in stored_names and new_name.casefold() not in stored_names:
            connection.execute(professor.update().where(professor.c.name == stored_names[old_name.casefold()]).values(name=new_name))


def upgrade() -> None:
    rename(op.get_bind(), FULL_NAMES)


def downgrade() -> None:
    rename(op.get_bind(), {full_name: stored_name for stored_name, full_name in FULL_NAMES.items()})
