"""Remove no-break spaces and soft hyphens from class descriptions

Revision ID: a7d3c5e92f14
Revises: d2b7f4a9c613
Create Date: 2026-12-30 08:00:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a7d3c5e92f14'
down_revision = 'd2b7f4a9c613'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('onestop_desc', sa.VARCHAR),
)

# A soft hyphen is dropped, and spaces around a no-break space become one plain space, or none before a closing bracket or the end of a line.
INVISIBLE_CHARACTERS = (
    (re.compile("\u00ad"), ""),
    (re.compile(r"[ \u00a0]*\u00a0[ \u00a0]*(?=[)\]\n]|\Z)"), ""),
    (re.compile(r"[ \u00a0]*\u00a0[ \u00a0]*"), " "),
)


def repair_invisible_characters(text: str) -> str:
    for invisible, repaired in INVISIBLE_CHARACTERS:
        text = invisible.sub(repaired, text)
    return text


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.onestop_desc).where(
            sa.or_(
                classdistribution.c.onestop_desc.contains("\u00ad"),
                classdistribution.c.onestop_desc.contains("\u00a0"),
            )
        )
    )
    for class_id, description in classes.fetchall():
        connection.execute(
            classdistribution.update().where(classdistribution.c.id == class_id).values(onestop_desc=repair_invisible_characters(description))
        )


def downgrade() -> None:
    # The removed characters are not kept, so there is nothing to restore.
    pass
