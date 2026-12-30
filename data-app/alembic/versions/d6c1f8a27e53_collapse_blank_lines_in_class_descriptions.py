"""Collapse runs of blank lines in class descriptions

Revision ID: d6c1f8a27e53
Revises: c5f2e8a37d41
Create Date: 2026-12-30 00:30:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'd6c1f8a27e53'
down_revision = 'c5f2e8a37d41'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('onestop_desc', sa.VARCHAR),
)

# Same rule as collapse_blank_lines in db/Models.py: a run of blank lines between two paragraphs.
BLANK_LINES = re.compile(r"\n(?:[^\S\n]*\n){2,}(?=[^\S\n]*\S)")


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.onestop_desc).where(
            classdistribution.c.onestop_desc.is_not(None)
        )
    )
    for class_id, description in classes.fetchall():
        collapsed = BLANK_LINES.sub("\n\n", description)
        if collapsed != description:
            connection.execute(
                classdistribution.update().where(classdistribution.c.id == class_id).values(onestop_desc=collapsed)
            )


def downgrade() -> None:
    # The extra blank lines are not kept, so there is nothing to restore.
    pass
