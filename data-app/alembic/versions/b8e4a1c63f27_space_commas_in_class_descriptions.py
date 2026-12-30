"""Add the space after commas class descriptions run into the next word

Revision ID: b8e4a1c63f27
Revises: e6c1b9a47f32
Create Date: 2026-12-30 10:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b8e4a1c63f27'
down_revision = 'e6c1b9a47f32'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('onestop_desc', sa.VARCHAR),
)

# Commas the catalog serves with no space after them, one inside its word ("problem,s") and three with the space before instead.
# A comma can be meant to stand alone ("prereq:soph,jr,sr", "10,000"), so a phrase that is not listed is left alone.
UNSPACED_COMMAS = {
    "(DME,VOR,ILS)": "(DME, VOR, ILS)",  # AEM 8442
    "(GPS,GLDNASS)": "(GPS, GLDNASS)",  # AEM 8442
    "affect health?\u201d ,we will": "affect health?\u201d, we will",  # BIOL 1012
    "and experiences,quality care": "and experiences, quality care",  # EDUC 1002 (Duluth)
    "at the community level,and the": "at the community level, and the",  # PUBH 3102
    "Brazil ,and Portuguese-speaking": "Brazil, and Portuguese-speaking",  # PORT 3920
    "cultural specificities,problems, and": "cultural specificities, problems, and",  # HORT 4112
    "economic development,environmental concerns": "economic development, environmental concerns",  # SOC 4171, GLOS 4406
    "military officer ,or other": "military officer, or other",  # PA 5827
    "odometry, inertial,laser scan": "odometry, inertial, laser scan",  # CSCI 5552
    "processes, problem,s and resources": "processes, problems, and resources",  # PA 5927
    "theoretical papers,we will": "theoretical papers, we will",  # ANTH 4009W
}


def space_commas(text: str) -> str:
    for unspaced, spaced in UNSPACED_COMMAS.items():
        text = text.replace(unspaced, spaced)
    return text


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.onestop_desc).where(
            classdistribution.c.onestop_desc.is_not(None)
        )
    )
    for class_id, description in classes.fetchall():
        spaced = space_commas(description)
        if spaced != description:
            connection.execute(
                classdistribution.update().where(classdistribution.c.id == class_id).values(onestop_desc=spaced)
            )


def downgrade() -> None:
    # A spaced comma is correct either way, so there is nothing to restore.
    pass
