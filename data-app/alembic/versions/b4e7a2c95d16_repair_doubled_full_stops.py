"""Repair doubled full stops in class descriptions

Revision ID: b4e7a2c95d16
Revises: a6d3f9b25c84
Create Date: 2026-12-30 10:30:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b4e7a2c95d16'
down_revision = 'a6d3f9b25c84'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('onestop_desc', sa.VARCHAR),
)

# Sentences the catalog ends with two full stops, which Schedule Builder serves too.
# Two full stops can be a pause ("like, well.. like nothing else" in HSEM 2074H), so a sentence that is not listed is left alone.
DOUBLED_FULL_STOPS = (
    "Chan/Zen, etc",  # ALL 3377, AMES 3377
    "classroom exercises/experiences",  # OUE 1086
    "influences on behavior",  # PSY 1511 (Rochester)
    "or instr consent",  # CSPH 5318, as ". ."
    "research paper, project",  # ANTH 5405
    "two interconnected parts",  # HECU 3573
)
DOUBLED_FULL_STOP = re.compile("(" + "|".join(map(re.escape, DOUBLED_FULL_STOPS)) + r")\. ?\.(?!\.)")


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.onestop_desc).where(
            classdistribution.c.onestop_desc.is_not(None)
        )
    )
    for class_id, description in classes.fetchall():
        repaired = DOUBLED_FULL_STOP.sub(r"\1.", description)
        if repaired != description:
            connection.execute(
                classdistribution.update().where(classdistribution.c.id == class_id).values(onestop_desc=repaired)
            )


def downgrade() -> None:
    # The doubled full stops are not kept, so there is nothing to restore.
    pass
