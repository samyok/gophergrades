"""Add the Morris Dance and German departments

Revision ID: e5a9c2d7f416
Revises: d4b8e2f61a37
Create Date: 2026-12-26 16:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'e5a9c2d7f416'
down_revision = 'd4b8e2f61a37'
branch_labels = None
depends_on = None

departmentdistribution = sa.table(
    'departmentdistribution',
    sa.column('campus', sa.VARCHAR),
    sa.column('dept_abbr', sa.VARCHAR),
    sa.column('dept_name', sa.VARCHAR),
)

# Departments of stored classes (DNCE 2011, GER 1002) that had no row of their own,
# named as mapping.mappings.dept_mapping names them for new imports.
DEPARTMENTS = [
    {"campus": "UMNMO", "dept_abbr": "DNCE", "dept_name": "Dance"},
    {"campus": "UMNMO", "dept_abbr": "GER", "dept_name": "German"},
]


def upgrade() -> None:
    connection = op.get_bind()
    stored = set(connection.execute(sa.select(departmentdistribution.c.campus, departmentdistribution.c.dept_abbr)).tuples())
    missing = [dept for dept in DEPARTMENTS if (dept["campus"], dept["dept_abbr"]) not in stored]
    if missing:
        op.bulk_insert(departmentdistribution, missing)


def downgrade() -> None:
    for dept in DEPARTMENTS:
        op.execute(
            departmentdistribution.delete()
            .where(departmentdistribution.c.campus == dept["campus"])
            .where(departmentdistribution.c.dept_abbr == dept["dept_abbr"])
        )
