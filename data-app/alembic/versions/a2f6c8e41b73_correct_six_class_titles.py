"""Correct six class titles

Revision ID: a2f6c8e41b73
Revises: a3c7e9d15f48
Create Date: 2026-12-30 05:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a2f6c8e41b73'
down_revision = 'a3c7e9d15f48'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('class_desc', sa.VARCHAR),
)

# Titles that are not the name of the class, each with the name the catalog (app.coursedog.com) gives it.
# Listed whole: the same words are another class's correct title, and no rule tells an abbreviation from a name.
CORRECTED_TITLES = {
    # the registrar's short titles, of classes the catalog search does not list; the catalog's long title, which Schedule Builder serves too
    "Corporate Soc Responsibility": "Corporate Social Responsibility",  # MADR 3014
    "Glaciers, Global Warming...": "Glaciers, Global Warming, and the Future",  # ESCI 1912
    "Intro Sensation and Perception": "Introduction to Sensation and Perception",  # MADR 3031
    "Leadership in a Dynamic Envir.": "Leadership in a Dynamic Environment",  # SEA 3029
    # the catalog's long title is a sentence about the class; its short title is the registrar's in every term
    "The study of laws affecting private business and publicly-traded companies.": "American Business Law",  # BLAW 6158
    # the catalog and the registrar repeat the class code in the title
    "IBUS 4325 - Behavioral Finance": "Behavioral Finance",  # IBUS 4325
}


def upgrade() -> None:
    for stored, corrected in CORRECTED_TITLES.items():
        op.execute(classdistribution.update().where(classdistribution.c.class_desc == stored).values(class_desc=corrected))


def downgrade() -> None:
    # A corrected title is also the title of another class (FINA 4325, PSY 3031), so nothing is restored.
    pass
