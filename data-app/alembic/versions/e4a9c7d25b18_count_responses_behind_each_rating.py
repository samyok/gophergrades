"""Store how many responses each student rating is the average of

Revision ID: e4a9c7d25b18
Revises: a4e7c2d9b638
Create Date: 2026-12-31 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'e4a9c7d25b18'
down_revision = 'a4e7c2d9b638'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('campus', sa.VARCHAR),
    sa.column('dept_abbr', sa.VARCHAR),
    sa.column('course_num', sa.VARCHAR),
    sa.column('srt_vals', sa.JSON),
)

# The scores a class page shows.
SCORES = ["RECC", "EFFORT", "DEEP_UND", "STIM_INT", "ACC_SUP"]

# The scores of Twin Cities classes that a term of SRT_DATA/main.csv left out, with the responses of the terms that
# did rate them. Every other stored score is the average of all the class's responses.
PARTLY_COLLECTED = {
    ("ADDS", "5031"): {"EFFORT": 53},
    ("ADES", "3227"): {"EFFORT": 31},
    ("AEM", "8400"): {"ACC_SUP": 23, "EFFORT": 23},
    ("AMES", "4901W"): {"STIM_INT": 4},
    ("ANTH", "4003W"): {"ACC_SUP": 2},
    ("APEC", "3480"): {"DEEP_UND": 22, "STIM_INT": 22},
    ("APS", "6312"): {"DEEP_UND": 7},
    ("ARCH", "5650"): {"STIM_INT": 10, "ACC_SUP": 10, "EFFORT": 10},
    ("BA", "3996"): {"DEEP_UND": 32, "STIM_INT": 32},
    ("BIOC", "4225"): {"ACC_SUP": 1},
    ("BIOL", "4994"): {"DEEP_UND": 27, "STIM_INT": 27, "ACC_SUP": 27},
    ("CHEM", "4511W"): {"ACC_SUP": 40, "EFFORT": 40},
    ("CHEM", "8011"): {"RECC": 56},
    ("CHEM", "8412"): {"ACC_SUP": 19},
    ("CI", "5163"): {"DEEP_UND": 37},
    ("CI", "5631"): {"RECC": 59},
    ("COMM", "8000"): {"DEEP_UND": 34, "STIM_INT": 34, "ACC_SUP": 34, "EFFORT": 34, "RECC": 34},
    ("CPSY", "8101"): {"STIM_INT": 20},
    ("CSCI", "4950"): {"DEEP_UND": 22, "STIM_INT": 22, "ACC_SUP": 22, "EFFORT": 22},
    ("DNCE", "4901"): {"DEEP_UND": 10, "STIM_INT": 10, "ACC_SUP": 10, "RECC": 10},
    ("ECON", "8185"): {"ACC_SUP": 37},
    ("EEB", "8100"): {"EFFORT": 14},
    ("EEB", "8202"): {"ACC_SUP": 9},
    ("EPSY", "5415"): {"ACC_SUP": 17},
    ("EPSY", "5645"): {"RECC": 12},
    ("EPSY", "5699"): {"RECC": 36},
    ("ESL", "3102"): {"STIM_INT": 30},
    ("FIN", "1004"): {"ACC_SUP": 17},
    ("FSCN", "4349"): {"RECC": 39},
    ("GCD", "8003"): {"DEEP_UND": 4, "STIM_INT": 4, "RECC": 4},
    ("GLOS", "3981W"): {"DEEP_UND": 55},
    ("HSM", "4583"): {"RECC": 5},
    ("HSM", "4596"): {"DEEP_UND": 57, "STIM_INT": 57},
    ("HSPH", "8005"): {"ACC_SUP": 39},
    ("IBH", "6996"): {"RECC": 42},
    ("INET", "3101"): {"STIM_INT": 20},
    ("INS", "4200"): {"STIM_INT": 55},
    ("JOUR", "8200"): {"RECC": 66},
    ("JOUR", "8201"): {"RECC": 64},
    ("LAW", "5026"): {"RECC": 22},
    ("LAW", "6841"): {"ACC_SUP": 2},
    ("LING", "4901W"): {"STIM_INT": 16, "RECC": 16},
    ("LING", "5900"): {"ACC_SUP": 8, "EFFORT": 8},
    ("MATH", "1031"): {"STIM_INT": 572},
    ("MATH", "8202"): {"ACC_SUP": 22},
    ("MATH", "8212"): {"ACC_SUP": 13},
    ("ME", "8774"): {"DEEP_UND": 58},
    ("MICB", "3303"): {"ACC_SUP": 49},
    ("MOT", "8234"): {"DEEP_UND": 85, "STIM_INT": 85},
    ("NURS", "6603"): {"DEEP_UND": 18},
    ("NURS", "8361"): {"EFFORT": 32},
    ("OLPD", "1303"): {"RECC": 604},
    ("OLPD", "5095"): {"STIM_INT": 37, "ACC_SUP": 37, "EFFORT": 37, "RECC": 37},
    ("OLPD", "5322"): {"STIM_INT": 11},
    ("OLPD", "8095"): {"STIM_INT": 18, "ACC_SUP": 18, "EFFORT": 18},
    ("PA", "5976"): {"RECC": 13},
    ("PA", "5984"): {"RECC": 3},
    ("PHIL", "1001"): {"STIM_INT": 839},
    ("PHIL", "5415"): {"ACC_SUP": 9},
    ("PHYS", "8501"): {"ACC_SUP": 13},
    ("POL", "3080"): {"EFFORT": 84},
    ("PUBH", "8452"): {"ACC_SUP": 7, "EFFORT": 7},
    ("SCO", "3048"): {"ACC_SUP": 308},
    ("SLHS", "8994"): {"ACC_SUP": 19},
    ("STAT", "4101"): {"EFFORT": 331},
    ("TH", "4399"): {"RECC": 1},
    ("TH", "5570"): {"STIM_INT": 41},
    ("TH", "8510"): {"RECC": 24},
    ("URBS", "3896"): {"DEEP_UND": 8},
    ("URBS", "3955W"): {"DEEP_UND": 26, "STIM_INT": 26, "RECC": 26},
    ("VPM", "1550"): {"RECC": 42},
    ("WRIT", "4662W"): {"EFFORT": 88},
    ("YOST", "3325W"): {"DEEP_UND": 30},
}


def rated_classes():
    rows = op.get_bind().execute(sa.select(classdistribution)).all()
    return [row for row in rows if row.srt_vals]


def upgrade() -> None:
    for row in rated_classes():
        # A class an import has rated since already holds its counts.
        if "RESPONSES" in row.srt_vals:
            continue
        total = int(row.srt_vals["RESP"])
        partly_collected = PARTLY_COLLECTED.get((row.dept_abbr, row.course_num), {}) if row.campus == "UMNTC" else {}
        # If the class's ratings have changed since without their counts kept, the exact counts are gone: the lower of
        # the two never shows a card on more responses than it has, and the next import stores the exact counts.
        responses = {
            score: 0 if row.srt_vals.get(score) is None else min(total, partly_collected.get(score, total))
            for score in SCORES
        }
        op.execute(
            classdistribution.update()
            .where(classdistribution.c.id == row.id)
            .values(srt_vals={**row.srt_vals, "RESPONSES": responses})
        )


def downgrade() -> None:
    for row in rated_classes():
        if "RESPONSES" not in row.srt_vals:
            continue
        srt_vals = {score: value for score, value in row.srt_vals.items() if score != "RESPONSES"}
        op.execute(classdistribution.update().where(classdistribution.c.id == row.id).values(srt_vals=srt_vals))
