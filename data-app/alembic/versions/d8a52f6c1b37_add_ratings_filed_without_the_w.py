"""Add student ratings filed under a course number that differs only by the writing-intensive W

Revision ID: d8a52f6c1b37
Revises: a1f7c3e92d54
Create Date: 2026-12-25 02:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'd8a52f6c1b37'
down_revision = 'a1f7c3e92d54'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('campus', sa.VARCHAR),
    sa.column('dept_abbr', sa.VARCHAR),
    sa.column('course_num', sa.VARCHAR),
    sa.column('srt_vals', sa.JSON),
)

# What the import of SRT_DATA/main.csv stores for the classes it now matches across the W.
SRT_VALS = {
    ("AGRO", "1660W"): {"DEEP_UND": 4.7775, "STIM_INT": 4.2625, "TECH_EFF": 5.0325, "ACC_SUP": 4.6425, "EFFORT": 4.7825, "GRAD_STAND": 4.9175, "RECC": 4.2225, "RESP": 72.0},
    ("ANTH", "3034W"): {"DEEP_UND": 6.0, "STIM_INT": 5.0, "TECH_EFF": 5.0, "ACC_SUP": 1.0, "EFFORT": 2.0, "GRAD_STAND": 4.0, "RECC": 1.0, "RESP": 1.0},
    ("CMGT", "3024W"): {"DEEP_UND": 5.59, "STIM_INT": 5.456666666666667, "TECH_EFF": 5.646666666666666, "ACC_SUP": 5.623333333333334, "EFFORT": 5.12, "GRAD_STAND": 5.743333333333333, "RECC": 5.743333333333333, "RESP": 14.0},
    ("CPSY", "5251W"): {"DEEP_UND": 5.7700000000000005, "STIM_INT": 5.662000000000001, "TECH_EFF": 5.808, "ACC_SUP": 5.786, "EFFORT": 5.854, "GRAD_STAND": 5.894, "RECC": 5.708, "RESP": 44.0},
    ("EE", "1701"): {"DEEP_UND": 4.9275, "STIM_INT": 4.655, "TECH_EFF": 4.8525, "ACC_SUP": 4.8525, "EFFORT": 5.21, "GRAD_STAND": 5.2425, "RECC": 4.7925, "RESP": 67.0},
    ("ENGL", "3032W"): {"DEEP_UND": 6.0, "STIM_INT": 6.0, "TECH_EFF": 5.75, "ACC_SUP": 6.0, "EFFORT": 5.88, "GRAD_STAND": 5.88, "RECC": 6.0, "RESP": 8.0},
    ("GWSS", "3002W"): {"DEEP_UND": 5.0840000000000005, "STIM_INT": 4.89, "TECH_EFF": 4.9719999999999995, "ACC_SUP": 4.8420000000000005, "EFFORT": 4.674, "GRAD_STAND": 4.516, "RECC": 4.608, "RESP": 60.0},
    ("HIST", "3082W"): {"DEEP_UND": 5.8, "STIM_INT": 5.8, "TECH_EFF": 5.2, "ACC_SUP": 5.6, "EFFORT": 4.8, "GRAD_STAND": 4.6, "RECC": 4.8, "RESP": 5.0},
    ("HRIR", "4100W"): {"DEEP_UND": 5.6075, "STIM_INT": 5.5875, "TECH_EFF": 5.68, "ACC_SUP": 5.5725, "EFFORT": 5.6850000000000005, "GRAD_STAND": 5.6975, "RECC": 5.6125, "RESP": 52.0},
    ("MKTG", "4080W"): {"DEEP_UND": 5.372, "STIM_INT": 5.1979999999999995, "TECH_EFF": 5.406000000000001, "ACC_SUP": 5.429333333333333, "EFFORT": 5.4093333333333335, "GRAD_STAND": 5.3580000000000005, "RECC": 5.408666666666666, "RESP": 1035.0},
    ("MORT", "3012W"): {"DEEP_UND": 4.332, "STIM_INT": 3.7960000000000003, "TECH_EFF": 4.764, "ACC_SUP": 4.536, "EFFORT": 4.837999999999999, "GRAD_STAND": 4.6979999999999995, "RECC": 4.142, "RESP": 92.0},
    ("POL", "3252W"): {"DEEP_UND": 5.362, "STIM_INT": 4.922, "TECH_EFF": 5.05, "ACC_SUP": 5.0840000000000005, "EFFORT": 5.2219999999999995, "GRAD_STAND": 4.886, "RECC": 4.856, "RESP": 99.0},
    ("PUBH", "4289W"): {"DEEP_UND": 4.67, "STIM_INT": 4.67, "TECH_EFF": 5.0, "ACC_SUP": 5.33, "EFFORT": 6.0, "GRAD_STAND": 5.33, "RECC": 5.5, "RESP": 3.0},
}


def is_class(dept_abbr, course_num):
    return sa.and_(
        classdistribution.c.campus == "UMNTC",
        classdistribution.c.dept_abbr == dept_abbr,
        classdistribution.c.course_num == course_num,
    )


def upgrade() -> None:
    for (dept_abbr, course_num), srt_vals in SRT_VALS.items():
        op.execute(
            classdistribution.update()
            .where(is_class(dept_abbr, course_num), classdistribution.c.srt_vals.is_(sa.null()))
            .values(srt_vals=srt_vals)
        )


def downgrade() -> None:
    for dept_abbr, course_num in SRT_VALS:
        op.execute(classdistribution.update().where(is_class(dept_abbr, course_num)).values(srt_vals=sa.null()))
