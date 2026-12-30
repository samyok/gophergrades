"""Complete the GCC 1909 title

Revision ID: b9e4d1f7a362
Revises: c7d4a9e15b83
Create Date: 2026-12-30 16:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b9e4d1f7a362'
down_revision = 'c7d4a9e15b83'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('class_desc', sa.VARCHAR),
)

# The registrar and the catalog keep 100 characters of a title; the department's own page (gcc.umn.edu) has the rest.
CORRECTED_TITLES = {
    "Introduction to Ecosystem Health: Challenges at the Intersection of Human, Animal, and Environmental": "Introduction to Ecosystem Health: Challenges at the Intersection of Human, Animal, and Environmental Health",  # GCC 1909
}


def upgrade() -> None:
    for stored, corrected in CORRECTED_TITLES.items():
        op.execute(classdistribution.update().where(classdistribution.c.class_desc == stored).values(class_desc=corrected))


def downgrade() -> None:
    for stored, corrected in CORRECTED_TITLES.items():
        op.execute(classdistribution.update().where(classdistribution.c.class_desc == corrected).values(class_desc=stored))
