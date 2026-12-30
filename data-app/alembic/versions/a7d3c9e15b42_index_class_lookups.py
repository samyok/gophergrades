"""Index class lookups by campus, department and number

Revision ID: a7d3c9e15b42
Revises: c5f2e8a37d41
Create Date: 2026-12-30 08:05:00.000000

"""
from alembic import op


# revision identifiers, used by Alembic.
revision = 'a7d3c9e15b42'
down_revision = 'c5f2e8a37d41'
branch_labels = None
depends_on = None

INDEX_NAME = 'ix_classdistribution_campus_dept_abbr_course_num'


def upgrade() -> None:
    op.create_index(INDEX_NAME, 'classdistribution', ['campus', 'dept_abbr', 'course_num'], unique=False)


def downgrade() -> None:
    op.drop_index(INDEX_NAME, table_name='classdistribution')
