"""Cover class search with the class index

Revision ID: e1b6d4a82c57
Revises: c8f4a2e61d93
Create Date: 2026-12-30 12:00:00.000000

"""
from alembic import op


# revision identifiers, used by Alembic.
revision = 'e1b6d4a82c57'
down_revision = 'c8f4a2e61d93'
branch_labels = None
depends_on = None

LOOKUP_INDEX_NAME = 'ix_classdistribution_campus_dept_abbr_course_num'
LOOKUP_COLUMNS = ['campus', 'dept_abbr', 'course_num']

# Class search reads these columns of every class of a campus and no others, so
# with all of them in the index it never opens the class rows. The index starts
# with the lookup columns, so it serves the lookups the old one did.
SEARCH_INDEX_NAME = 'ix_classdistribution_search'
SEARCH_COLUMNS = LOOKUP_COLUMNS + ['class_desc', 'total_students']


def upgrade() -> None:
    op.drop_index(LOOKUP_INDEX_NAME, table_name='classdistribution')
    op.create_index(SEARCH_INDEX_NAME, 'classdistribution', SEARCH_COLUMNS, unique=False)


def downgrade() -> None:
    op.drop_index(SEARCH_INDEX_NAME, table_name='classdistribution')
    op.create_index(LOOKUP_INDEX_NAME, 'classdistribution', LOOKUP_COLUMNS, unique=False)
