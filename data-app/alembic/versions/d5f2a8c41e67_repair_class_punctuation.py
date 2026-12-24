"""Repair broken punctuation in class titles and descriptions

Revision ID: d5f2a8c41e67
Revises: a94c1e6d2f80
Create Date: 2026-12-24 19:00:00.000000

"""
import html

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'd5f2a8c41e67'
down_revision = 'a94c1e6d2f80'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('class_desc', sa.VARCHAR),
    sa.column('onestop_desc', sa.VARCHAR),
)

# Same rule as db.Models.repair_punctuation.
C1_CONTROL_TO_WINDOWS_1252 = {
    code: char for code in range(0x80, 0xA0) if (char := bytes([code]).decode("cp1252", errors="ignore"))
}

LOST_CHARACTERS = {
    "\u00e2\u00bf\u00bfchildfree\u00e2\u00bf\x9d advocates": "\u201cchildfree\u201d advocates",  # POL 4495
    "a dental clinic\u00e2\x80\u00a6)": "a dental clinic\u2026)",  # AHS 1602
    "the far\u00e2\x80'reaching impacts": "the far-reaching impacts",  # HIST 3514
    "part of the Am\ufffdricas": "part of the Am\u00e9ricas",  # CHIC 1112
    "part of the Am?ricas": "part of the Am\u00e9ricas",  # CHIC 1112, as the catalog serves it now
}


def repair_punctuation(text: str) -> str:
    for broken, repaired in LOST_CHARACTERS.items():
        text = text.replace(broken, repaired)
    return html.unescape(text).translate(C1_CONTROL_TO_WINDOWS_1252)


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.class_desc, classdistribution.c.onestop_desc)
    )
    for class_id, title, description in classes.fetchall():
        repaired = {"class_desc": repair_punctuation(title)}
        if description is not None:
            repaired["onestop_desc"] = repair_punctuation(description)
        if repaired["class_desc"] != title or repaired.get("onestop_desc") != description:
            connection.execute(
                classdistribution.update().where(classdistribution.c.id == class_id).values(**repaired)
            )


def downgrade() -> None:
    # The broken characters are not kept, so there is nothing to restore.
    pass
