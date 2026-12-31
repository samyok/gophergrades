"""Rename RM to Retail and Consumer Studies, the name the catalog gives it

Revision ID: f5a1c9d27b46
Revises: a4d7c1e95b38
Create Date: 2026-12-30 15:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'f5a1c9d27b46'
down_revision = 'a4d7c1e95b38'
branch_labels = None
depends_on = None

departmentdistribution = sa.table(
    'departmentdistribution',
    sa.column('campus', sa.VARCHAR),
    sa.column('dept_abbr', sa.VARCHAR),
    sa.column('dept_name', sa.VARCHAR),
)

# The catalog names the RM subject "Retail & Consumer Studies" in Fall 2026 and Spring 2027
# (https://courses.umn.edu/campuses/umntc/terms/1269/courses.json?q=subject_id=RM, field subject.description; same with
# terms/1273), and RM 2215 is "Introduction to Retail and Consumer Studies". Stored with "and", as the other names are.
FORMER_NAME = "Retail Merchandising"
CURRENT_NAME = "Retail and Consumer Studies"


def rename(old: str, new: str) -> None:
    op.execute(
        departmentdistribution.update()
        .where(
            departmentdistribution.c.campus == "UMNTC",
            departmentdistribution.c.dept_abbr == "RM",
            departmentdistribution.c.dept_name == old,
        )
        .values(dept_name=new)
    )


def upgrade() -> None:
    rename(FORMER_NAME, CURRENT_NAME)


def downgrade() -> None:
    rename(CURRENT_NAME, FORMER_NAME)
