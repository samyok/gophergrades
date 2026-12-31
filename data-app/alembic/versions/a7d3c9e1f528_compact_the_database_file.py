"""Compact the database file

Revision ID: a7d3c9e1f528
Revises: d6f3b9e28a57
Create Date: 2026-12-31 04:30:00.000000

"""
from alembic import op


# revision identifiers, used by Alembic.
revision = 'a7d3c9e1f528'
down_revision = 'd6f3b9e28a57'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # A quarter of the file was pages left empty by earlier imports. SQLite refuses VACUUM inside a transaction.
    with op.get_context().autocommit_block():
        op.execute("VACUUM")


def downgrade() -> None:
    # No row changed, so there is nothing to put back.
    pass
