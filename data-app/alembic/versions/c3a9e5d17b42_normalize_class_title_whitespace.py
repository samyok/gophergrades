"""Normalize class title whitespace

Revision ID: c3a9e5d17b42
Revises: f40d72f91c49
Create Date: 2026-12-24 03:40:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c3a9e5d17b42'
down_revision = 'f40d72f91c49'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('class_desc', sa.VARCHAR),
)


def upgrade() -> None:
    connection = op.get_bind()

    # Same rule as ClassDistribution.normalize_class_desc.
    titles = connection.execute(sa.select(classdistribution.c.id, classdistribution.c.class_desc))
    for class_id, title in titles.fetchall():
        normalized = " ".join(title.split())
        if normalized != title:
            connection.execute(
                classdistribution.update()
                .where(classdistribution.c.id == class_id)
                .values(class_desc=normalized)
            )


def downgrade() -> None:
    # The original spacing is not kept, so there is nothing to restore.
    pass
