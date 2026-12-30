"""Name professors stored by a Roman numeral

Revision ID: b2f7c4a9d1e6
Revises: b4e7c1a93d58
Create Date: 2026-12-30 13:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b2f7c4a9d1e6'
down_revision = 'b4e7c1a93d58'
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


def upgrade() -> None:
    for old_name, new_name in FULL_NAMES.items():
        # A full name stored already is another row, which is left as it is.
        op.execute(
            professor.update()
            .where(sa.func.lower(professor.c.name) == old_name.lower())
            .where(~sa.exists().where(sa.func.lower(sa.alias(professor, 'other').c.name) == new_name.lower()))
            .values(name=new_name)
        )


def downgrade() -> None:
    # A full name stored before the upgrade cannot be told from a renamed one, so there is nothing to restore.
    pass
