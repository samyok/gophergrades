"""Correct misspelled and badly spaced department names

Revision ID: b6e4d10c7a29
Revises: a7d3c58e0b14
Create Date: 2026-12-24 23:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b6e4d10c7a29'
down_revision = 'a7d3c58e0b14'
branch_labels = None
depends_on = None

departmentdistribution = sa.table(
    'departmentdistribution',
    sa.column('dept_name', sa.VARCHAR),
)

# Stored name -> the name mapping.mappings.dept_mapping now gives new imports.
CORRECTED_NAMES = {
    "English:  Literature": "English: Literature",
    "German,Scandinavian, and Dutch": "German, Scandinavian, and Dutch",
    "Interdepartamental Study": "Interdepartmental Study",
    "Industry Master of Buisness Administration": "Industry Master of Business Administration",
    "Earth &amp; Environmental Sciences": "Earth & Environmental Sciences",
}


def upgrade() -> None:
    for stored, corrected in CORRECTED_NAMES.items():
        op.execute(
            departmentdistribution.update()
            .where(departmentdistribution.c.dept_name == stored)
            .values(dept_name=corrected)
        )


def downgrade() -> None:
    # A corrected name can be another department's own name (Morris ESCI is "Earth & Environmental Sciences"),
    # so there is nothing safe to restore.
    pass
