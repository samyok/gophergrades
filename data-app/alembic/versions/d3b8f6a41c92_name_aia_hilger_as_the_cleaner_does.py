"""Name AIA Hilger as the cleaner does

Revision ID: d3b8f6a41c92
Revises: c7d4a9e15b83
Create Date: 2026-12-30 17:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'd3b8f6a41c92'
down_revision = 'c7d4a9e15b83'
branch_labels = None
depends_on = None

# "Hilger,AIA,A Peter" in the registrar files was stored with the degree in place of the first
# name. The cleaner gives the name without the degree now, so the next cleaned file would add that
# name as a second professor. This is the pair added to mapping.mappings.professor_name_variants
# with this migration, kept here so that a change there later does not change what this migration does.
STORED_NAME = "AIA Hilger"
CLEANED_NAME = "A Hilger"

professor = sa.table(
    'professor',
    sa.column('name', sa.VARCHAR),
)


def rename(old: str, new: str) -> None:
    # The new name stored already is another row, which is left as it is.
    op.execute(
        professor.update()
        .where(professor.c.name == old)
        .where(~sa.exists().where(sa.alias(professor, 'other').c.name == new))
        .values(name=new)
    )


def upgrade() -> None:
    rename(STORED_NAME, CLEANED_NAME)


def downgrade() -> None:
    rename(CLEANED_NAME, STORED_NAME)
