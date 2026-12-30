"""Drop student ratings rows that belong to other classes

Revision ID: a3c7e9d15f48
Revises: e1b6d4a82c57
Create Date: 2026-12-30 13:00:00.000000

"""
import json

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a3c7e9d15f48'
down_revision = 'e1b6d4a82c57'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('campus', sa.VARCHAR),
    sa.column('dept_abbr', sa.VARCHAR),
    sa.column('course_num', sa.VARCHAR),
    sa.column('srt_vals', sa.JSON),
)

# What the classes held while SRT_DATA/main.csv filed 540 rows of other classes under their names:
# up to 96 rows in one term, where every other class has one row a term or a handful.
PREVIOUS_SRT_VALS = {
    ("MICB", "4235"): {"DEEP_UND": 5.399446554530657, "STIM_INT": 5.09636055344547, "TECH_EFF": 5.310801682040152, "ACC_SUP": 5.310637547476939, "EFFORT": 5.216490775908844, "GRAD_STAND": 5.318564645231312, "RECC": 5.235341833966359, "RESP": 7372.0},
    ("MKTG", "6075"): {"DEEP_UND": 5.412065921130076, "STIM_INT": 5.242772218952324, "TECH_EFF": 5.340824014125956, "ACC_SUP": 5.3330311948204825, "EFFORT": 5.1493172454384935, "GRAD_STAND": 5.30262507357269, "RECC": 5.26933490288405, "RESP": 1699.0},
    ("MKTG", "6082"): {"DEEP_UND": 5.229879778792979, "STIM_INT": 4.870446621784082, "TECH_EFF": 5.266664462611204, "ACC_SUP": 5.165137360985873, "EFFORT": 5.198187544186645, "GRAD_STAND": 5.234091018396056, "RECC": 5.092340105794662, "RESP": 16636.0},
    ("SPAN", "3972W"): {"DEEP_UND": 5.334864197530864, "STIM_INT": 5.20837037037037, "TECH_EFF": 5.149432098765432, "ACC_SUP": 5.19432098765432, "EFFORT": 5.183047858942066, "GRAD_STAND": 5.2647407407407405, "RECC": 5.182271604938272, "RESP": 405.0},
}

# What the import stores from the terms that have a single row for the class. A term with several rows
# is left out whole: the file does not say which of them, if any, is the class's own.
SRT_VALS = {
    ("MICB", "4235"): {"DEEP_UND": 5.584805194805195, "STIM_INT": 5.273896103896105, "TECH_EFF": 4.982727272727273, "ACC_SUP": 5.205844155844156, "EFFORT": 4.881558441558441, "GRAD_STAND": 4.3914285714285715, "RECC": 5.041038961038962, "RESP": 77.0},
    ("MKTG", "6075"): {"DEEP_UND": 5.684171779141105, "STIM_INT": 5.583006134969325, "TECH_EFF": 5.541411042944786, "ACC_SUP": 5.5731288343558285, "EFFORT": 5.491717791411044, "GRAD_STAND": 5.159693251533742, "RECC": 5.613987730061349, "RESP": 163.0},
    ("MKTG", "6082"): {"DEEP_UND": 5.258129496402878, "STIM_INT": 5.171223021582734, "TECH_EFF": 5.231223021582733, "ACC_SUP": 5.130503597122302, "EFFORT": 4.9112230215827335, "GRAD_STAND": 4.5077697841726625, "RECC": 4.959208633093525, "RESP": 139.0},
    ("SPAN", "3972W"): {"DEEP_UND": 5.432045454545454, "STIM_INT": 5.280909090909091, "TECH_EFF": 4.903181818181818, "ACC_SUP": 4.957272727272727, "EFFORT": 5.386363636363637, "GRAD_STAND": 5.046818181818182, "RECC": 5.100681818181818, "RESP": 44.0},
}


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
