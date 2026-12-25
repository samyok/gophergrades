"""Give name case to words of professor names stored wholly in capitals or lowercase

Revision ID: b7e3f9a12c64
Revises: d8a52f6c1b37
Create Date: 2026-12-25 06:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b7e3f9a12c64'
down_revision = 'd8a52f6c1b37'
branch_labels = None
depends_on = None

professor = sa.table(
    'professor',
    sa.column('name', sa.VARCHAR),
)

# Every stored name that Process.name_case now spells differently.
RECASED_NAMES = {
    "Abdennour ABBAS": "Abdennour Abbas",
    "Sasha CHOI": "Sasha Choi",
    "Sheng-Fang FU": "Sheng-Fang Fu",
    "RUBY Nancy": "Ruby Nancy",
    "Alice kang": "Alice Kang",
    "Jack O'connell": "Jack O'Connell",
    "Kathryn O'donnell": "Kathryn O'Donnell",
}


def rename(names: dict[str, str]) -> None:
    for stored, wanted in names.items():
        op.execute(professor.update().where(professor.c.name == stored).values(name=wanted))


def upgrade() -> None:
    rename(RECASED_NAMES)


def downgrade() -> None:
    rename({wanted: stored for stored, wanted in RECASED_NAMES.items()})
