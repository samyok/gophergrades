"""restore the colon in the SOC 4451 description

The catalog feed serves "thinking about sport? how it is socially organized" for
SOC 4451; the College of Liberal Arts quotes the description with a colon there.

Revision ID: d8f2b6c4a371
Revises: c7d3a9e5b214
Create Date: 2026-12-30 17:30:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


revision = 'd8f2b6c4a371'
down_revision = 'c7d3a9e5b214'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('class_desc', sa.VARCHAR),
    sa.column('onestop_desc', sa.VARCHAR),
)

LOST_WORD = "thinking about sport? how"
REPAIRED = "thinking about sport: how"
WHOLE_LOST_WORD = re.compile(r"(?<!\w)" + re.escape(LOST_WORD) + r"(?!\w)")


def repair_lost_word(text: str | None) -> str | None:
    return text and WHOLE_LOST_WORD.sub(REPAIRED, text)


def upgrade() -> None:
    connection = op.get_bind()
    title, description = classdistribution.c.class_desc, classdistribution.c.onestop_desc

    classes = connection.execute(
        sa.select(classdistribution.c.id, title, description).where(
            sa.or_(title.contains(LOST_WORD, autoescape=True), description.contains(LOST_WORD, autoescape=True))
        )
    ).fetchall()
    for class_id, class_desc, onestop_desc in classes:
        connection.execute(
            classdistribution.update()
            .where(classdistribution.c.id == class_id)
            .values(class_desc=repair_lost_word(class_desc), onestop_desc=repair_lost_word(onestop_desc))
        )


def downgrade() -> None:
    pass
