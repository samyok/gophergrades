"""Repair repeated words and stray spaces in class descriptions

Revision ID: d7b3e9f24a61
Revises: a7d3c5e92f14
Create Date: 2026-12-30 00:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'd7b3e9f24a61'
down_revision = 'a7d3c5e92f14'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('onestop_desc', sa.VARCHAR),
)

# Slips in the catalog's own wording, which Schedule Builder serves too, except for GEOG 3401, which it has since corrected.
# A repeated word can be meant ("engage in in-depth learning", "What makes these states states?"), so only listed phrases are rewritten.
CATALOG_SLIPS = {
    # a repeated word
    "6 credits of of COMM 3190H": "6 credits of COMM 3190H",  # COMM 3999W
    "a class to to the Mesoamerican Reef": "a class to the Mesoamerican Reef",  # FW 1901
    "analytical, and and concern-based": "analytical, and concern-based",  # HSEX 6014, HSEX 6311
    "and the the distribution": "and the distribution",  # GEOG 3401
    "exposure to and an an opportunity": "exposure to and an opportunity",  # YOST 4316
    "highlight the the Immigration Act": "highlight the Immigration Act",  # LAW 6719
    "[C- or S] in in 3011": "[C- or S] in 3011",  # HEBR 3012
    "Integrates Integrates EB data": "Integrates EB data",  # NURS 5200
    "It show show these nonlinear models": "It shows how these nonlinear models",  # APEC 8213
    "Knowledge and and skills": "Knowledge and skills",  # HSM 4561
    "learn the the pathophysiology": "learn the pathophysiology",  # PHAR 6754
    "professional practice practice, and": "professional practice, and",  # MORT 3384
    "publicly insured insured populations": "publicly insured populations",  # MILI 6963
    "Readings may include include comics": "Readings may include comics",  # ENGL 1918
    "understanding of of the equity": "understanding of the equity",  # PUBH 8801
    "what it says about about human": "what it says about human",  # GCC 1907, GCC 3025
    # a space before a comma or a full stop
    "EngW 1101 , 1101W": "EngW 1101, 1101W",  # ENGW 3102W, ENGW 3104W, ENGW 3106W
    "Math 2374 , Chem 1062": "Math 2374, Chem 1062",  # CHEM 2920
    "MATH 2263 or equivalent , MATH 2373": "MATH 2263 or equivalent, MATH 2373",  # CEGE 4219
    "MATH 2373 or equivalent , 3521": "MATH 2373 or equivalent, 3521",  # IE 3522
    "PHYS 1302W , CHEM 2301": "PHYS 1302W, CHEM 2301",  # BBE 4301
    "regarding placement .": "regarding placement.",  # MUS 1152
    "the drug court movement , and": "the drug court movement, and",  # SOC 3243W
}


def repair_catalog_slips(text: str) -> str:
    for slip, repaired in CATALOG_SLIPS.items():
        text = text.replace(slip, repaired)
    return text


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.onestop_desc).where(
            classdistribution.c.onestop_desc.is_not(None)
        )
    )
    for class_id, description in classes.fetchall():
        repaired = repair_catalog_slips(description)
        if repaired != description:
            connection.execute(
                classdistribution.update().where(classdistribution.c.id == class_id).values(onestop_desc=repaired)
            )


def downgrade() -> None:
    # The slips are not kept, so there is nothing to restore.
    pass
