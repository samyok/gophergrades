"""Name professors stored by a Roman numeral

Revision ID: b2f7c4a9d1e6
Revises: b5d9e3a7c241
Create Date: 2026-12-30 13:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b2f7c4a9d1e6'
down_revision = 'b5d9e3a7c241'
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


def rename(names: dict[str, str]) -> None:
    """Gives each stored name its new one, unless the new one is stored already as another row."""
    for old_name, new_name in names.items():
        op.execute(
            professor.update()
            .where(sa.func.lower(professor.c.name) == old_name.lower())
            .where(~sa.exists().where(sa.func.lower(sa.alias(professor, 'other').c.name) == new_name.lower()))
            .values(name=new_name)
        )


def upgrade() -> None:
    rename(FULL_NAMES)


def downgrade() -> None:
    rename({full_name: stored_name for stored_name, full_name in FULL_NAMES.items()})
