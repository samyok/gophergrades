"""Treat student ratings of 0 as missing

Revision ID: d2b7f4a9c613
Revises: c5f2e8a37d41
Create Date: 2026-12-30 00:30:00.000000

"""
import json

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'd2b7f4a9c613'
down_revision = 'c5f2e8a37d41'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('campus', sa.VARCHAR),
    sa.column('dept_abbr', sa.VARCHAR),
    sa.column('course_num', sa.VARCHAR),
    sa.column('srt_vals', sa.JSON),
)

# What the classes held while the Effort of 0.00 in their Spr 2022 row of SRT_DATA/main.csv counted as a rating.
PREVIOUS_SRT_VALS = {
    ("NURS", "8361"): {"DEEP_UND": 5.377272727272727, "STIM_INT": 5.243636363636363, "TECH_EFF": 4.999375, "ACC_SUP": 5.2736363636363635, "EFFORT": 5.122727272727273, "GRAD_STAND": 5.50939393939394, "RECC": 5.424545454545454, "RESP": 33.0},
    ("PUBH", "1001"): {"DEEP_UND": 5.5231832367365135, "STIM_INT": 5.328435131520285, "TECH_EFF": 5.509888542131074, "ACC_SUP": 5.4247882300490415, "EFFORT": 0.0, "GRAD_STAND": 5.630258582255907, "RECC": 5.523789567543469, "RESP": 2243.0},
    ("PUBH", "1002"): {"DEEP_UND": 5.372824742268041, "STIM_INT": 5.099381443298968, "TECH_EFF": 5.445051546391753, "ACC_SUP": 5.255999999999999, "EFFORT": 0.0, "GRAD_STAND": 5.403958762886598, "RECC": 5.246432989690722, "RESP": 485.0},
    ("PUBH", "1003"): {"DEEP_UND": 5.458762626262627, "STIM_INT": 5.1889898989899, "TECH_EFF": 5.423106060606061, "ACC_SUP": 5.347045454545454, "EFFORT": 0.0, "GRAD_STAND": 5.415429292929294, "RECC": 5.31, "RESP": 396.0},
    ("PUBH", "1004"): {"DEEP_UND": 5.523168103448276, "STIM_INT": 5.33959051724138, "TECH_EFF": 5.461400862068966, "ACC_SUP": 5.362047413793103, "EFFORT": 0.0, "GRAD_STAND": 5.489784482758621, "RECC": 5.374418103448276, "RESP": 464.0},
    ("PUBH", "1005"): {"DEEP_UND": 5.541085271317829, "STIM_INT": 5.343385012919896, "TECH_EFF": 5.493152454780361, "ACC_SUP": 5.448449612403102, "EFFORT": 0.0, "GRAD_STAND": 5.573217054263566, "RECC": 5.496511627906977, "RESP": 774.0},
    ("PUBH", "7250"): {"DEEP_UND": 5.583396226415094, "STIM_INT": 5.531509433962264, "TECH_EFF": 5.4575471698113205, "ACC_SUP": 5.697358490566039, "EFFORT": 0.0, "GRAD_STAND": 5.433207547169812, "RECC": 5.659622641509435, "RESP": 53.0},
}

# The Effort the import stores now: the average of the terms that were rated, or none when no term was.
EFFORT = {
    ("NURS", "8361"): 5.2828125,
    ("PUBH", "1001"): None,
    ("PUBH", "1002"): None,
    ("PUBH", "1003"): None,
    ("PUBH", "1004"): None,
    ("PUBH", "1005"): None,
    ("PUBH", "7250"): None,
}

SRT_VALS = {course: {**srt_vals, "EFFORT": EFFORT[course]} for course, srt_vals in PREVIOUS_SRT_VALS.items()}


def holds(dept_abbr, course_num, srt_vals):
    return sa.and_(
        classdistribution.c.campus == "UMNTC",
        classdistribution.c.dept_abbr == dept_abbr,
        classdistribution.c.course_num == course_num,
        sa.cast(classdistribution.c.srt_vals, sa.TEXT) == json.dumps(srt_vals),
    )


def replace(old, new) -> None:
    # A class whose ratings a later import already replaced keeps them.
    for (dept_abbr, course_num), srt_vals in old.items():
        op.execute(
            classdistribution.update()
            .where(holds(dept_abbr, course_num, srt_vals))
            .values(srt_vals=new[(dept_abbr, course_num)])
        )


def upgrade() -> None:
    replace(PREVIOUS_SRT_VALS, SRT_VALS)


def downgrade() -> None:
    replace(SRT_VALS, PREVIOUS_SRT_VALS)
