"""Repair punctuation slips in three descriptions

Revision ID: a4d7c1e95b38
Revises: c5e2a7f918b4
Create Date: 2026-12-30 22:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a4d7c1e95b38'
down_revision = 'c5e2a7f918b4'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('onestop_desc', sa.VARCHAR),
)

# Slips in the catalog's own wording, which Schedule Builder serves too. Only listed phrases are rewritten.
CATALOG_SLIPS = {
    # full stops where the quotation marks belong; MUS 1021 has the same sentence with them
    ".art. and .popular. music": "\u201cart\u201d and \u201cpopular\u201d music",  # MUS 3021
    # a colon twice
    "credit has been received for: : 5110": "credit has been received for: 5110",  # NSCI 6110
    # a line holding only a full stop
    "Ration analysis. \n.\nprereq: MHA student": "Ration analysis.\n\nprereq: MHA student",  # PUBH 6535
}


def upgrade() -> None:
    connection = op.get_bind()

    for slip, repaired in CATALOG_SLIPS.items():
        classes = connection.execute(
            sa.select(classdistribution.c.id, classdistribution.c.onestop_desc).where(
                classdistribution.c.onestop_desc.contains(slip, autoescape=True)
            )
        )
        for class_id, description in classes.fetchall():
            connection.execute(
                classdistribution.update()
                .where(classdistribution.c.id == class_id)
                .values(onestop_desc=description.replace(slip, repaired))
            )


def downgrade() -> None:
    # The slips are not kept, so there is nothing to restore.
    pass
