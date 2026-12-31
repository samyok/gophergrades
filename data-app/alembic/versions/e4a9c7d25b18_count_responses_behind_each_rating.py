"""Store how many responses each student rating is the average of

Revision ID: e4a9c7d25b18
Revises: b2f7c4a9d1e6
Create Date: 2026-12-31 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'e4a9c7d25b18'
down_revision = 'b2f7c4a9d1e6'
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

SCORES = ["DEEP_UND", "STIM_INT", "TECH_EFF", "ACC_SUP", "EFFORT", "GRAD_STAND", "RECC"]

# The scores of Twin Cities classes that a term of SRT_DATA/main.csv left out, with the responses of the terms that
# did rate them. Every other stored score is the average of all the class's responses.
PARTLY_COLLECTED = {
    ("ADDS", "5031"): {"EFFORT": 53},
    ("ADES", "3227"): {"EFFORT": 31},
    ("AEM", "8400"): {"ACC_SUP": 23, "EFFORT": 23, "GRAD_STAND": 23},
    ("ALL", "5866"): {"TECH_EFF": 3},
    ("AMES", "4901W"): {"STIM_INT": 4},
    ("AMST", "8920"): {"TECH_EFF": 28},
    ("ANTH", "4003W"): {"TECH_EFF": 2, "ACC_SUP": 2, "GRAD_STAND": 2},
    ("ANTH", "4007"): {"TECH_EFF": 19},
    ("ANTH", "8001"): {"TECH_EFF": 7},
    ("APEC", "3480"): {"DEEP_UND": 22, "STIM_INT": 22, "TECH_EFF": 22},
    ("APS", "6312"): {"DEEP_UND": 7},
    ("ARCH", "5650"): {"STIM_INT": 10, "ACC_SUP": 10, "EFFORT": 10},
    ("ARTS", "3740"): {"GRAD_STAND": 15},
    ("ARTS", "8410"): {"TECH_EFF": 9, "GRAD_STAND": 9},
    ("BA", "3996"): {"DEEP_UND": 32, "STIM_INT": 32},
    ("BIOC", "4225"): {"ACC_SUP": 1},
    ("BIOL", "4994"): {"DEEP_UND": 27, "STIM_INT": 27, "TECH_EFF": 27, "ACC_SUP": 27},
    ("BTHX", "5000"): {"TECH_EFF": 19},
    ("CEGE", "5411"): {"TECH_EFF": 20},
    ("CHEM", "1911W"): {"TECH_EFF": 17},
    ("CHEM", "4511W"): {"ACC_SUP": 40, "EFFORT": 40},
    ("CHEM", "8011"): {"RECC": 56},
    ("CHEM", "8352"): {"TECH_EFF": 36},
    ("CHEM", "8412"): {"ACC_SUP": 19},
    ("CI", "1124"): {"GRAD_STAND": 853},
    ("CI", "5163"): {"DEEP_UND": 37},
    ("CI", "5483"): {"TECH_EFF": 10},
    ("CI", "5535"): {"TECH_EFF": 4},
    ("CI", "5551"): {"TECH_EFF": 9},
    ("CI", "5631"): {"RECC": 59},
    ("COMM", "8000"): {"DEEP_UND": 34, "STIM_INT": 34, "TECH_EFF": 34, "ACC_SUP": 34, "EFFORT": 34, "RECC": 34},
    ("COMM", "8210"): {"GRAD_STAND": 7},
    ("CPSY", "8101"): {"STIM_INT": 20, "TECH_EFF": 20, "GRAD_STAND": 20},
    ("CSCI", "4950"): {"DEEP_UND": 22, "STIM_INT": 22, "TECH_EFF": 22, "ACC_SUP": 22, "EFFORT": 22, "GRAD_STAND": 22},
    ("DNCE", "1202"): {"TECH_EFF": 13},
    ("DNCE", "4602"): {"TECH_EFF": 9},
    ("DNCE", "4901"): {"DEEP_UND": 10, "STIM_INT": 10, "ACC_SUP": 10, "RECC": 10},
    ("DNCE", "5010"): {"TECH_EFF": 11},
    ("DNCE", "5040"): {"TECH_EFF": 8},
    ("ECON", "8185"): {"ACC_SUP": 37},
    ("EE", "8660"): {"GRAD_STAND": 32},
    ("EEB", "8100"): {"TECH_EFF": 14, "EFFORT": 14, "GRAD_STAND": 12},
    ("EEB", "8150"): {"TECH_EFF": 8, "GRAD_STAND": 9},
    ("EEB", "8202"): {"TECH_EFF": 9, "ACC_SUP": 9, "GRAD_STAND": 9},
    ("EEB", "8301"): {"GRAD_STAND": 18},
    ("EPSY", "5415"): {"ACC_SUP": 17},
    ("EPSY", "5645"): {"RECC": 12},
    ("EPSY", "5699"): {"RECC": 36},
    ("ESL", "3102"): {"STIM_INT": 30},
    ("FIN", "1004"): {"ACC_SUP": 17},
    ("FSCN", "4349"): {"TECH_EFF": 39, "RECC": 39},
    ("FSCN", "5131"): {"TECH_EFF": 17},
    ("GCD", "8003"): {"DEEP_UND": 4, "STIM_INT": 4, "GRAD_STAND": 4, "RECC": 4},
    ("GLOS", "3981W"): {"DEEP_UND": 55},
    ("HINF", "8440"): {"GRAD_STAND": 17},
    ("HIST", "3271"): {"GRAD_STAND": 72},
    ("HIST", "3416"): {"TECH_EFF": 43},
    ("HIST", "3767"): {"TECH_EFF": 10},
    ("HSCI", "3242"): {"GRAD_STAND": 9},
    ("HSM", "4583"): {"RECC": 5},
    ("HSM", "4593"): {"TECH_EFF": 2},
    ("HSM", "4596"): {"DEEP_UND": 57, "STIM_INT": 57},
    ("HSPH", "8005"): {"ACC_SUP": 39},
    ("IBH", "6996"): {"RECC": 42},
    ("INET", "3101"): {"STIM_INT": 20},
    ("INS", "4200"): {"STIM_INT": 55},
    ("ITAL", "3837"): {"TECH_EFF": 41},
    ("JOUR", "8200"): {"RECC": 66},
    ("JOUR", "8201"): {"RECC": 64},
    ("LA", "8302"): {"TECH_EFF": 21},
    ("LAW", "5026"): {"GRAD_STAND": 22, "RECC": 22},
    ("LAW", "6053"): {"TECH_EFF": 9},
    ("LAW", "6841"): {"TECH_EFF": 2, "ACC_SUP": 2},
    ("LAW", "6854"): {"TECH_EFF": 10},
    ("LAW", "7035"): {"TECH_EFF": 24},
    ("LING", "4901W"): {"STIM_INT": 16, "RECC": 16},
    ("LING", "5900"): {"ACC_SUP": 8, "EFFORT": 8, "GRAD_STAND": 8},
    ("MATH", "1031"): {"STIM_INT": 572},
    ("MATH", "1142"): {"TECH_EFF": 1097},
    ("MATH", "8202"): {"TECH_EFF": 22, "ACC_SUP": 22},
    ("MATH", "8212"): {"TECH_EFF": 13, "ACC_SUP": 13, "GRAD_STAND": 13},
    ("MATH", "8365"): {"TECH_EFF": 7},
    ("MATH", "8801"): {"TECH_EFF": 17},
    ("MATH", "8802"): {"TECH_EFF": 13},
    ("MATS", "8211"): {"TECH_EFF": 18},
    ("ME", "8774"): {"DEEP_UND": 58},
    ("MICB", "3303"): {"ACC_SUP": 49},
    ("MOT", "8234"): {"DEEP_UND": 85, "STIM_INT": 85, "GRAD_STAND": 85},
    ("MUED", "5350"): {"TECH_EFF": 3},
    ("NAV", "3302"): {"TECH_EFF": 4},
    ("NURS", "5448"): {"TECH_EFF": 10},
    ("NURS", "6603"): {"DEEP_UND": 18},
    ("NURS", "7109"): {"GRAD_STAND": 11},
    ("NURS", "8361"): {"TECH_EFF": 32, "EFFORT": 32},
    ("OJIB", "5250"): {"GRAD_STAND": 10},
    ("OLPD", "1303"): {"RECC": 604},
    ("OLPD", "5095"): {"STIM_INT": 37, "TECH_EFF": 37, "ACC_SUP": 37, "EFFORT": 37, "GRAD_STAND": 37, "RECC": 37},
    ("OLPD", "5322"): {"STIM_INT": 11},
    ("OLPD", "8095"): {"STIM_INT": 18, "TECH_EFF": 17, "ACC_SUP": 18, "EFFORT": 18, "GRAD_STAND": 18},
    ("OT", "7852"): {"TECH_EFF": 13},
    ("OT", "7891"): {"TECH_EFF": 18},
    ("PA", "5976"): {"RECC": 13},
    ("PA", "5984"): {"RECC": 3},
    ("PHIL", "1001"): {"STIM_INT": 839},
    ("PHIL", "5415"): {"ACC_SUP": 9},
    ("PHYS", "4960H"): {"TECH_EFF": 4},
    ("PHYS", "8501"): {"TECH_EFF": 13, "ACC_SUP": 13},
    ("POL", "3080"): {"EFFORT": 84},
    ("PUBH", "7570"): {"GRAD_STAND": 8},
    ("PUBH", "8452"): {"ACC_SUP": 7, "EFFORT": 7, "GRAD_STAND": 7},
    ("SCAN", "5701"): {"TECH_EFF": 4},
    ("SCO", "3048"): {"ACC_SUP": 308},
    ("SLHS", "5830"): {"TECH_EFF": 15},
    ("SLHS", "8720"): {"GRAD_STAND": 116},
    ("SLHS", "8994"): {"TECH_EFF": 19, "ACC_SUP": 19},
    ("SMLI", "3227"): {"TECH_EFF": 14},
    ("STAT", "4101"): {"EFFORT": 331},
    ("STAT", "8931"): {"GRAD_STAND": 35},
    ("SWAH", "1221"): {"TECH_EFF": 14},
    ("TH", "3330"): {"TECH_EFF": 43},
    ("TH", "4380"): {"TECH_EFF": 42, "GRAD_STAND": 42},
    ("TH", "4391"): {"TECH_EFF": 2},
    ("TH", "4399"): {"GRAD_STAND": 1, "RECC": 1},
    ("TH", "5570"): {"STIM_INT": 41},
    ("TH", "8510"): {"RECC": 24},
    ("URBS", "3896"): {"DEEP_UND": 8},
    ("URBS", "3955W"): {"DEEP_UND": 26, "STIM_INT": 26, "TECH_EFF": 26, "RECC": 26},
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
        responses = {score: 0 if row.srt_vals.get(score) is None else int(row.srt_vals["RESP"]) for score in SCORES}
        if row.campus == "UMNTC":
            responses.update(PARTLY_COLLECTED.get((row.dept_abbr, row.course_num), {}))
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
