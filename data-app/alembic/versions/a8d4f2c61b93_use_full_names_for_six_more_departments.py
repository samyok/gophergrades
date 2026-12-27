"""Use the full names of six more Twin Cities departments stored cut off or with a slash

Revision ID: a8d4f2c61b93
Revises: f1c6a8d93e27
Create Date: 2026-12-27 09:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a8d4f2c61b93'
down_revision = 'f1c6a8d93e27'
branch_labels = None
depends_on = None

departmentdistribution = sa.table(
    'departmentdistribution',
    sa.column('campus', sa.VARCHAR),
    sa.column('dept_abbr', sa.VARCHAR),
    sa.column('dept_name', sa.VARCHAR),
)

# Stored name, full name. The full names are from the subject list in https://schedulebuilder.umn.edu/, except
# CFAN (https://cfans.umn.edu/) and MCDG (https://cbs.umn.edu/gcd/graduate-programs), which that list abbreviates.
FULL_NAMES = {
    "CFAN": ("Col of Food, Agr & Nat Res Sci", "College of Food, Agricultural and Natural Resource Sciences"),
    "COP": ("Cellular/Organismal Physiology", "Cellular and Organismal Physiology"),
    "EDHD": ("Educational/Human Development", "Education and Human Development"),
    "MCDG": ("Mol Cell Devlpmental Biol/Gene", "Molecular, Cellular, Developmental Biology and Genetics"),
    "MLK": ("Martin Luther King, Jr Program", "Rev. Dr. Martin Luther King, Jr. Program"),
    "SAPH": ("Social/Administrative Pharmacy", "Social and Administrative Pharmacy"),
}


def rename(dept_abbr: str, old: str, new: str) -> None:
    op.execute(
        departmentdistribution.update()
        .where(
            departmentdistribution.c.campus == "UMNTC",
            departmentdistribution.c.dept_abbr == dept_abbr,
            departmentdistribution.c.dept_name == old,
        )
        .values(dept_name=new)
    )


def upgrade() -> None:
    for dept_abbr, (stored, full) in FULL_NAMES.items():
        rename(dept_abbr, stored, full)


def downgrade() -> None:
    for dept_abbr, (stored, full) in FULL_NAMES.items():
        rename(dept_abbr, full, stored)
