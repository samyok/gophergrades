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

# The scores a class page shows.
SCORES = ["RECC", "EFFORT", "DEEP_UND", "STIM_INT", "ACC_SUP"]

# The Twin Cities classes where a term of SRT_DATA/main.csv left a score out: the class's responses, then the responses
# of the terms that did rate each such score. Every other stored score is the average of all the class's responses.
PARTLY_COLLECTED = {
    ("ADDS", "5031"): (54, {"EFFORT": 53}),
    ("ADES", "3227"): (32, {"EFFORT": 31}),
    ("AEM", "8400"): (24, {"ACC_SUP": 23, "EFFORT": 23}),
    ("AMES", "4901W"): (5, {"STIM_INT": 4}),
    ("ANTH", "4003W"): (3, {"ACC_SUP": 2}),
    ("APEC", "3480"): (23, {"DEEP_UND": 22, "STIM_INT": 22}),
    ("APS", "6312"): (8, {"DEEP_UND": 7}),
    ("ARCH", "5650"): (11, {"STIM_INT": 10, "ACC_SUP": 10, "EFFORT": 10}),
    ("BA", "3996"): (33, {"DEEP_UND": 32, "STIM_INT": 32}),
    ("BIOC", "4225"): (3, {"ACC_SUP": 1}),
    ("BIOL", "4994"): (28, {"DEEP_UND": 27, "STIM_INT": 27, "ACC_SUP": 27}),
    ("CHEM", "4511W"): (57, {"ACC_SUP": 40, "EFFORT": 40}),
    ("CHEM", "8011"): (57, {"RECC": 56}),
    ("CHEM", "8412"): (20, {"ACC_SUP": 19}),
    ("CI", "5163"): (38, {"DEEP_UND": 37}),
    ("CI", "5631"): (60, {"RECC": 59}),
    ("COMM", "8000"): (35, {"DEEP_UND": 34, "STIM_INT": 34, "ACC_SUP": 34, "EFFORT": 34, "RECC": 34}),
    ("CPSY", "8101"): (21, {"STIM_INT": 20}),
    ("CSCI", "4950"): (23, {"DEEP_UND": 22, "STIM_INT": 22, "ACC_SUP": 22, "EFFORT": 22}),
    ("DNCE", "4901"): (11, {"DEEP_UND": 10, "STIM_INT": 10, "ACC_SUP": 10, "RECC": 10}),
    ("ECON", "8185"): (38, {"ACC_SUP": 37}),
    ("EEB", "8100"): (16, {"EFFORT": 14}),
    ("EEB", "8202"): (10, {"ACC_SUP": 9}),
    ("EPSY", "5415"): (18, {"ACC_SUP": 17}),
    ("EPSY", "5645"): (13, {"RECC": 12}),
    ("EPSY", "5699"): (37, {"RECC": 36}),
    ("ESL", "3102"): (31, {"STIM_INT": 30}),
    ("FIN", "1004"): (18, {"ACC_SUP": 17}),
    ("FSCN", "4349"): (40, {"RECC": 39}),
    ("GCD", "8003"): (5, {"DEEP_UND": 4, "STIM_INT": 4, "RECC": 4}),
    ("GLOS", "3981W"): (56, {"DEEP_UND": 55}),
    ("HSM", "4583"): (6, {"RECC": 5}),
    ("HSM", "4596"): (58, {"DEEP_UND": 57, "STIM_INT": 57}),
    ("HSPH", "8005"): (41, {"ACC_SUP": 39}),
    ("IBH", "6996"): (44, {"RECC": 42}),
    ("INET", "3101"): (21, {"STIM_INT": 20}),
    ("INS", "4200"): (56, {"STIM_INT": 55}),
    ("JOUR", "8200"): (67, {"RECC": 66}),
    ("JOUR", "8201"): (65, {"RECC": 64}),
    ("LAW", "5026"): (23, {"RECC": 22}),
    ("LAW", "6841"): (4, {"ACC_SUP": 2}),
    ("LING", "4901W"): (17, {"STIM_INT": 16, "RECC": 16}),
    ("LING", "5900"): (9, {"ACC_SUP": 8, "EFFORT": 8}),
    ("MATH", "1031"): (573, {"STIM_INT": 572}),
    ("MATH", "8202"): (23, {"ACC_SUP": 22}),
    ("MATH", "8212"): (14, {"ACC_SUP": 13}),
    ("ME", "8774"): (60, {"DEEP_UND": 58}),
    ("MICB", "3303"): (50, {"ACC_SUP": 49}),
    ("MOT", "8234"): (86, {"DEEP_UND": 85, "STIM_INT": 85}),
    ("NURS", "6603"): (19, {"DEEP_UND": 18}),
    ("NURS", "8361"): (33, {"EFFORT": 32}),
    ("OLPD", "1303"): (605, {"RECC": 604}),
    ("OLPD", "5095"): (38, {"STIM_INT": 37, "ACC_SUP": 37, "EFFORT": 37, "RECC": 37}),
    ("OLPD", "5322"): (12, {"STIM_INT": 11}),
    ("OLPD", "8095"): (19, {"STIM_INT": 18, "ACC_SUP": 18, "EFFORT": 18}),
    ("PA", "5976"): (14, {"RECC": 13}),
    ("PA", "5984"): (4, {"RECC": 3}),
    ("PHIL", "1001"): (840, {"STIM_INT": 839}),
    ("PHIL", "5415"): (10, {"ACC_SUP": 9}),
    ("PHYS", "8501"): (14, {"ACC_SUP": 13}),
    ("POL", "3080"): (85, {"EFFORT": 84}),
    ("PUBH", "8452"): (8, {"ACC_SUP": 7, "EFFORT": 7}),
    ("SCO", "3048"): (309, {"ACC_SUP": 308}),
    ("SLHS", "8994"): (20, {"ACC_SUP": 19}),
    ("STAT", "4101"): (332, {"EFFORT": 331}),
    ("TH", "4399"): (2, {"RECC": 1}),
    ("TH", "5570"): (42, {"STIM_INT": 41}),
    ("TH", "8510"): (26, {"RECC": 24}),
    ("URBS", "3896"): (9, {"DEEP_UND": 8}),
    ("URBS", "3955W"): (27, {"DEEP_UND": 26, "STIM_INT": 26, "RECC": 26}),
    ("VPM", "1550"): (43, {"RECC": 42}),
    ("WRIT", "4662W"): (101, {"EFFORT": 88}),
    ("YOST", "3325W"): (31, {"DEEP_UND": 30}),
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
        total, partly_collected = PARTLY_COLLECTED.get((row.dept_abbr, row.course_num), (None, {}))
        # A different total is a class rated again since: these counts are no longer its own.
        if row.campus == "UMNTC" and row.srt_vals["RESP"] == total:
            responses.update(partly_collected)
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
