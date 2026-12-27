"""Keep professor first names that were read as titles

Revision ID: f7c2b9e41d08
Revises: e3a7c94f1b26
Create Date: 2026-12-26 20:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'f7c2b9e41d08'
down_revision = 'e3a7c94f1b26'
branch_labels = None
depends_on = None

# Names stored with the second given name in place of a first name the cleaner read as a title
# ("Suen,King Yiu" in the registrar files), each mapped to the name the cleaner gives that person
# now. These are the pairs added to mapping.mappings.professor_name_variants with this migration,
# kept here so that a pair added there later does not change what this migration does.
FIRST_NAMES = {
    "Yiu Suen": "King Suen",
    "Ki Cheung": "Hon Cheung",
    "Yuon Kim": "Do Kim",
    "Momen Bhuiyan": "Md Bhuiyan",
    "Nurul Amin": "Md Amin",
    "Wahidul Hasan": "Md Hasan",
}

professor = sa.table(
    'professor',
    sa.column('id', sa.Integer),
    sa.column('name', sa.VARCHAR),
)


def upgrade() -> None:
    connection = op.get_bind()
    stored = set(connection.execute(sa.select(professor.c.name)).scalars())

    for stored_name, name in FIRST_NAMES.items():
        # A database imported with these pairs already holds the person under the name with the first name.
        if name not in stored:
            connection.execute(professor.update().where(professor.c.name == stored_name).values(name=name))


def downgrade() -> None:
    connection = op.get_bind()

    for stored_name, name in FIRST_NAMES.items():
        connection.execute(professor.update().where(professor.c.name == name).values(name=stored_name))
