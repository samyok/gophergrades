"""Remove stray characters from class descriptions

Revision ID: c8f4a2e61d93
Revises: b8e4a1c63f27
Create Date: 2026-12-30 11:00:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c8f4a2e61d93'
down_revision = 'b8e4a1c63f27'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('onestop_desc', sa.VARCHAR),
)

# The "\u00ac" a line-break hyphen became inside a word is dropped.
# Spaces around an ideographic space or a paragraph separator become one plain space, or none before a closing bracket or the end of a line.
# A phrase between a low and a reversed quotation mark gets the usual pair.
STRAY_CHARACTERS = (
    (re.compile("(?<=[a-z])\u00ac(?=[a-z])"), ""),
    (re.compile(r"[ \u2029\u3000]*[\u2029\u3000][ \u2029\u3000]*(?=[)\]\n]|\Z)"), ""),
    (re.compile(r"[ \u2029\u3000]*[\u2029\u3000][ \u2029\u3000]*"), " "),
    (re.compile("\u201e([^\u201e\u201f\n]*)\u201f"), "\u201c\\1\u201d"),
    (re.compile("(?<=any sport)\u2011 (?=related)"), "-"),  # KIN 4385
    (re.compile(r"(?<=the material world)\?(?=whether)|(?<=interior design)\?(?=invites)"), "\u2014"),  # DES 3151, dashes the catalog serves as "?"
)


def repair_stray_characters(text: str) -> str:
    for stray, repaired in STRAY_CHARACTERS:
        text = stray.sub(repaired, text)
    return text


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.onestop_desc).where(
            sa.or_(*(classdistribution.c.onestop_desc.contains(stray) for stray in ("\u00ac", "\u2029", "\u3000", "\u201e", "sport\u2011 related", "world?whether", "design?invites")))
        )
    )
    for class_id, description in classes.fetchall():
        connection.execute(
            classdistribution.update().where(classdistribution.c.id == class_id).values(onestop_desc=repair_stray_characters(description))
        )


def downgrade() -> None:
    # The removed characters are not kept, so there is nothing to restore.
    pass
