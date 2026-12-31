"""Clear links to retired catalog pages

Revision ID: d6f3b9e28a57
Revises: d8f2b6c4a371
Create Date: 2026-12-30 22:00:00.000000

"""
from alembic import op
import sqlalchemy as sa

from mapping.retired_catalog_links import retired_catalog_links


# revision identifiers, used by Alembic.
revision = 'd6f3b9e28a57'
down_revision = 'd8f2b6c4a371'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('onestop', sa.VARCHAR),
)


def upgrade() -> None:
    op.execute(classdistribution.update().where(classdistribution.c.onestop.in_(sorted(retired_catalog_links))).values(onestop=None))


def downgrade() -> None:
    pass
