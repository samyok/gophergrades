"""Match credits to the current catalog

Revision ID: a9c4e7d25f13
Revises: c7d4a9e15b83
Create Date: 2026-12-30 18:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a9c4e7d25f13'
down_revision = 'c7d4a9e15b83'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('campus', sa.VARCHAR),
    sa.column('dept_abbr', sa.VARCHAR),
    sa.column('course_num', sa.VARCHAR),
    sa.column('cred_min', sa.Float),
    sa.column('cred_max', sa.Float),
)

# Twin Cities classes whose credits the catalog (courses.umn.edu) changed in Fall 2026 (term 1269) and lists
# the same way in Spring 2027 (term 1273). They were stored with the credits of the terms up to Summer 2026,
# which is what an import run today replaces.
# (department, course number) -> ((stored minimum, stored maximum), (catalog minimum, catalog maximum))
CATALOG_CREDITS = {
    ("IDSC", "8721"): ((3, 3), (2, 2)),
    ("MSBA", "6335"): ((0.5, 0.5), (1, 1)),
    ("MSMK", "6901"): ((0, 2), (2, 2)),
    ("PA", "5631"): ((1.5, 1.5), (3, 3)),
    ("PSY", "8881"): ((3, 3), (1, 1)),
}


def set_credits(dept_abbr, course_num, stored, wanted) -> None:
    # Only a class still holding the credits this replaces, so credits imported since are kept.
    op.execute(
        classdistribution.update()
        .where(
            classdistribution.c.campus == "UMNTC",
            classdistribution.c.dept_abbr == dept_abbr,
            classdistribution.c.course_num == course_num,
            classdistribution.c.cred_min == stored[0],
            classdistribution.c.cred_max == stored[1],
        )
        .values(cred_min=wanted[0], cred_max=wanted[1])
    )


def upgrade() -> None:
    for (dept_abbr, course_num), (stored, catalog) in CATALOG_CREDITS.items():
        set_credits(dept_abbr, course_num, stored, catalog)


def downgrade() -> None:
    for (dept_abbr, course_num), (stored, catalog) in CATALOG_CREDITS.items():
        set_credits(dept_abbr, course_num, catalog, stored)
