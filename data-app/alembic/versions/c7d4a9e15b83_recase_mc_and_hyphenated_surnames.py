"""Give the capital back to "Mc" names and hyphenated surnames the source files flattened

Revision ID: c7d4a9e15b83
Revises: a2f6c8e41b73
Create Date: 2026-12-30 06:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c7d4a9e15b83'
down_revision = 'a2f6c8e41b73'
branch_labels = None
depends_on = None

professor = sa.table(
    'professor',
    sa.column('name', sa.VARCHAR),
)

# Every stored name that Process.name_case now spells differently, and the given name the source
# files spell "McKenzie" in some terms (mapping.mappings.professor_name_corrections).
RECASED_NAMES = {
    "Amanda Mccann": "Amanda McCann",
    "Amee Mcdonald": "Amee McDonald",
    "James Mcconnell": "James McConnell",
    "James Mcelroy": "James McElroy",
    "Joseph Mcdonough": "Joseph McDonough",
    "Katelyn Mccarthy": "Katelyn McCarthy",
    "Kyle Mcculloch": "Kyle McCulloch",
    "Marcus Mcconico": "Marcus McConico",
    "Megan Mcgrath": "Megan McGrath",
    "Myra Mcconnell": "Myra McConnell",
    "Patrick Mccormick": "Patrick McCormick",
    "Patrick Mcgonagle": "Patrick McGonagle",
    "Rachel Mclaughlin": "Rachel McLaughlin",
    "Shannon Mccullough": "Shannon McCullough",
    "Nada Sarraf-knowles": "Nada Sarraf-Knowles",
    "Samuel Ero-phillips": "Samuel Ero-Phillips",
    "Mckenzie Kaubrys": "McKenzie Kaubrys",
}


def upgrade() -> None:
    for stored, wanted in RECASED_NAMES.items():
        op.execute(professor.update().where(professor.c.name == stored).values(name=wanted))


def downgrade() -> None:
    # Which rows this renamed is not kept, and a name imported since is stored in name case, so there is nothing to restore.
    pass
