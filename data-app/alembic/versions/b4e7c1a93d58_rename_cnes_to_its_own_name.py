"""Give CNES its own name instead of the name of its successor CNRC

Revision ID: b4e7c1a93d58
Revises: a3c7e9d15f48
Create Date: 2026-12-30 14:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b4e7c1a93d58'
down_revision = 'a3c7e9d15f48'
branch_labels = None
depends_on = None

departmentdistribution = sa.table(
    'departmentdistribution',
    sa.column('campus', sa.VARCHAR),
    sa.column('dept_abbr', sa.VARCHAR),
    sa.column('dept_name', sa.VARCHAR),
)

# CNES holds the classes of Fall 2017 to Spring 2022, when the department was Classical and Near Eastern Studies
# (https://web.archive.org/web/20200305060917/https://cla.umn.edu/cnes; the subject list of
# https://web.archive.org/web/20200204013252/http://classinfo.umn.edu/ has "CNES - Classical and Near Eastern Std").
# Classical and Near Eastern Religions and Cultures is the name of CNRC, the subject that replaced it in Fall 2022.
SUCCESSOR_NAME = "Classical and Near Eastern Religions and Cultures"
OWN_NAME = "Classical and Near Eastern Studies"


def rename(old: str, new: str) -> None:
    op.execute(
        departmentdistribution.update()
        .where(
            departmentdistribution.c.campus == "UMNTC",
            departmentdistribution.c.dept_abbr == "CNES",
            departmentdistribution.c.dept_name == old,
        )
        .values(dept_name=new)
    )


def upgrade() -> None:
    rename(SUCCESSOR_NAME, OWN_NAME)


def downgrade() -> None:
    rename(OWN_NAME, SUCCESSOR_NAME)
