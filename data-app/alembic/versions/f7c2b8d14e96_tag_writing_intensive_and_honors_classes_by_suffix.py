"""Tag writing intensive and honors classes by suffix

Revision ID: f7c2b8d14e96
Revises: e3a7c94f1b26
Create Date: 2026-12-27 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'f7c2b8d14e96'
down_revision = 'e3a7c94f1b26'
branch_labels = None
depends_on = None

libed = sa.table('libed', sa.column('id', sa.Integer), sa.column('name', sa.VARCHAR))
libed_association = sa.table('libedAssociationTable', sa.column('left_id', sa.Integer), sa.column('right_id', sa.Integer))
classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('campus', sa.VARCHAR),
    sa.column('dept_abbr', sa.VARCHAR),
    sa.column('course_num', sa.VARCHAR),
)

# Twin Cities classes whose number ends in W (writing intensive), H (honors) or V (both) that were stored
# without that tag: the import tagged only the classes the catalog listed for the term it ran in, and these
# were not offered then. A new import now tags such classes by their suffix.
# department -> course numbers
TAGGED_CLASSES = {
    "Writing Intensive": {
        "AECM": "4450W",
        "AFEE": "2421W 4450W 5111W",
        "AGRO": "1660W",
        "ALL": "1911W 3232W 3265W 3356W 3433W 3441W 3637W 4900W 4901W",
        "AMIN": "4820W",
        "ANTH": "3049W",
        "ARCH": "1621W",
        "ARTS": "5401W",
        "BIOL": "3005W 3007W",
        "CEGE": "3402W",
        "CNES": "3081W 3082W 3601W",
        "COMM": "3995W",
        "CSCL": "3173W 3311W 3456W 3458W",
        "ECON": "4432W",
        "EPSY": "5611W",
        "FSCN": "4621W",
        "FSOS": "4104W",
        "FW": "5603W",
        "HIST": "4010W",
        "HRIR": "4100W",
        "JOUR": "3004V 3004W 5601W 5606W",
        "MGMT": "3033W 4080W 4170W",
        "MKTG": "4080W",
        "NSC": "5661W",
        "PA": "1961W",
        "PHAR": "4200W",
        "POL": "4478W 4737W",
        "PSY": "4902V",
        "VPM": "3850W",
    },
    "Honors": {
        "ACCT": "2050H",
        "BA": "4990H",
        "BIOL": "2960H 3960H 4960H",
        "CNES": "1042H",
        "EDHD": "2201H",
        "JOUR": "3004V 4733H",
        "MGMT": "1005H",
        "OLPD": "3331H",
        "PHSL": "4095H",
        "POL": "4900H",
        "PSY": "4902V",
    },
}


def upgrade() -> None:
    connection = op.get_bind()
    for name, classes in TAGGED_CLASSES.items():
        libed_id = sa.select(libed.c.id).where(libed.c.name == name)
        if connection.scalar(libed_id) is None:
            op.execute(libed.insert().values(name=name))
        libed_id = connection.scalar(libed_id)
        for dept_abbr, course_nums in classes.items():
            tagged = sa.select(libed_association.c.right_id).where(libed_association.c.left_id == libed_id)
            untagged_classes = sa.select(sa.literal(libed_id), classdistribution.c.id).where(
                classdistribution.c.campus == "UMNTC",
                classdistribution.c.dept_abbr == dept_abbr,
                classdistribution.c.course_num.in_(course_nums.split()),
                classdistribution.c.id.not_in(tagged),
            )
            op.execute(libed_association.insert().from_select(['left_id', 'right_id'], untagged_classes))


def downgrade() -> None:
    # The suffix is part of the class number, so the tags stay true and nothing is removed.
    pass
