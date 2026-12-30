"""Use the full names of three more departments stored abbreviated

Revision ID: e6c1b9a47f32
Revises: d7a3f1c85e29
Create Date: 2026-12-30 02:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'e6c1b9a47f32'
down_revision = 'd7a3f1c85e29'
branch_labels = None
depends_on = None

departmentdistribution = sa.table(
    'departmentdistribution',
    sa.column('campus', sa.VARCHAR),
    sa.column('dept_abbr', sa.VARCHAR),
    sa.column('dept_name', sa.VARCHAR),
)

# Campus, department: stored name, full name. The full names are from the subject list in https://schedulebuilder.umn.edu/,
# except MSID, which that list cuts off at 50 characters ("Minnesota Studies in International Developmnt Prog"); the
# University Archives name the program in full (https://archives.lib.umn.edu/repositories/14/resources/1299).
FULL_NAMES = {
    ("UMNTC", "MSID"): ("MN Studies in Intl Devel Prog", "Minnesota Studies in International Development Program"),
    ("UMNDL", "MBA"): ("Master of Business Admin", "Master of Business Administration"),
    ("UMNCR", "ITM"): ("Information Technology Mgmt", "Information Technology Management"),
}


def rename(campus: str, dept_abbr: str, old: str, new: str) -> None:
    op.execute(
        departmentdistribution.update()
        .where(
            departmentdistribution.c.campus == campus,
            departmentdistribution.c.dept_abbr == dept_abbr,
            departmentdistribution.c.dept_name == old,
        )
        .values(dept_name=new)
    )


def upgrade() -> None:
    for (campus, dept_abbr), (stored, full) in FULL_NAMES.items():
        rename(campus, dept_abbr, stored, full)


def downgrade() -> None:
    for (campus, dept_abbr), (stored, full) in FULL_NAMES.items():
        rename(campus, dept_abbr, full, stored)
