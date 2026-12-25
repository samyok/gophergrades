"""Tag topics courses and freshman seminars

Revision ID: c9f1a47d3e58
Revises: b6e4d10c7a29
Create Date: 2026-12-25 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c9f1a47d3e58'
down_revision = 'b6e4d10c7a29'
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

# The classes the Fall 2026 catalog (courses.umn.edu, term 1269) lists with each attribute, which is what a new
# import now tags. Earlier imports dropped both attributes, so these classes were stored without the tag.
# (campus, department) -> course numbers
TAGGED_CLASSES = {
    "Topics Course": {
        ("UMNRO", "BIOC"): "3721",
        ("UMNRO", "BIOL"): "3721",
        ("UMNRO", "CAP"): "3721",
        ("UMNRO", "CHEM"): "3721",
        ("UMNRO", "PUBH"): "3721",
        ("UMNRO", "STAT"): "3721",
        ("UMNTC", "AAS"): "3920",
        ("UMNTC", "ABUS"): "3950",
        ("UMNTC", "ACCT"): "5900",
        ("UMNTC", "AEM"): "1805 4490 8290 8495",
        ("UMNTC", "AFRO"): "3910",
        ("UMNTC", "AGRO"): "8900",
        ("UMNTC", "AHS"): "5110",
        ("UMNTC", "AMES"): "3300 3420 3520 3720 3800 3820 3900 3920 5920",
        ("UMNTC", "AMIN"): "5920",
        ("UMNTC", "AMST"): "8920",
        ("UMNTC", "ANTH"): "3310 3980 4980 5980 8810",
        ("UMNTC", "APEC"): "3480",
        ("UMNTC", "APS"): "6950",
        ("UMNTC", "ARAB"): "1900 3900",
        ("UMNTC", "ARCH"): "3150 3250 4150 4410 5410 5450 5550 5650 8350",
        ("UMNTC", "ARTH"): "5950",
        ("UMNTC", "ARTS"): "3490 5490",
        ("UMNTC", "AST"): "8110",
        ("UMNTC", "BIOL"): "3700 3800 5950",
        ("UMNTC", "BMEN"): "5910 5920",
        ("UMNTC", "BTHX"): "5000",
        ("UMNTC", "CEGE"): "4160 5180 8490",
        ("UMNTC", "CFAN"): "1480",
        ("UMNTC", "CHEM"): "2920",
        ("UMNTC", "CHEN"): "5000",
        ("UMNTC", "CHN"): "3100 3920",
        ("UMNTC", "CI"): "5050 5150 5330 5540 5608 5650 8150",
        ("UMNTC", "CLA"): "1200 3500 8000",
        ("UMNTC", "CMBA"): "5830 5831 5832 5833",
        ("UMNTC", "CMGT"): "4550",
        ("UMNTC", "CNRC"): "3950",
        ("UMNTC", "COMM"): "3110 5110 8110 8210",
        ("UMNTC", "CPSY"): "4310 5360 8360",
        ("UMNTC", "CSCI"): "2980 4980 5980 8980",
        ("UMNTC", "CSCL"): "5910 8910",
        ("UMNTC", "CSPH"): "1000 5000",
        ("UMNTC", "CVM"): "6512 6934",
        ("UMNTC", "DENT"): "8201",
        ("UMNTC", "DES"): "4160",
        ("UMNTC", "DSSC"): "8310",
        ("UMNTC", "ECON"): "3960 3970 4960 8181 8185 8186 8581 8582",
        ("UMNTC", "ECP"): "8992",
        ("UMNTC", "EDHD"): "1620 3100 5300 8300",
        ("UMNTC", "EE"): "3940 4940 5940 8310 8620 8950",
        ("UMNTC", "EEB"): "3500",
        ("UMNTC", "ENGL"): "3040 3090 3350 5140 5150 5300 8090 8120 8150",
        ("UMNTC", "ENGW"): "3110 8110 8120 8130",
        ("UMNTC", "ENT"): "5920",
        ("UMNTC", "EPSY"): "5200 5400 8800",
        ("UMNTC", "ESCI"): "3890 5980 8980",
        ("UMNTC", "ESL"): "5900",
        ("UMNTC", "ESPM"): "3000 3480 5480",
        ("UMNTC", "FINA"): "4920 5920 6920",
        ("UMNTC", "FM"): "5990",
        ("UMNTC", "FNRM"): "3480",
        ("UMNTC", "FREN"): "3350 3650 3750 3850 5350",
        ("UMNTC", "FSOS"): "2150 5150",
        ("UMNTC", "FW"): "3480 5392 8200",
        ("UMNTC", "GCD"): "4950 8920",
        ("UMNTC", "GDES"): "5170",
        ("UMNTC", "GEOG"): "3900 5900",
        ("UMNTC", "GER"): "3520 3610 5510 8820",
        ("UMNTC", "GLOS"): "3900 5900",
        ("UMNTC", "GRAD"): "8200",
        ("UMNTC", "GWSS"): "3490 3590 4590 8250 8260 8490",
        ("UMNTC", "HIST"): "1000 3000 5910 8900 8910 8940 8960",
        ("UMNTC", "HMED"): "3940",
        ("UMNTC", "HMNG"): "5040",
        ("UMNTC", "HORT"): "5480",
        ("UMNTC", "HRIR"): "5000 6000",
        ("UMNTC", "HSEX"): "6950",
        ("UMNTC", "HSM"): "3350",
        ("UMNTC", "IBH"): "6910",
        ("UMNTC", "IBUS"): "3090",
        ("UMNTC", "IDSC"): "4490 4590 6490 6590",
        ("UMNTC", "IE"): "5080 8534",
        ("UMNTC", "INET"): "3350",
        ("UMNTC", "JOUR"): "2790 3590 4590 4790 8290 8500 8620 8990",
        ("UMNTC", "KIN"): "4520 5720",
        ("UMNTC", "LA"): "8400",
        ("UMNTC", "LAT"): "5100 5200",
        ("UMNTC", "LAW"): "6899",
        ("UMNTC", "LEAD"): "1030",
        ("UMNTC", "LING"): "1800 3900 5900",
        ("UMNTC", "MABA"): "6490",
        ("UMNTC", "MATH"): "4990 5490 5990 8300 8390 8540 8590 8600 8680",
        ("UMNTC", "MATS"): "5000 8995",
        ("UMNTC", "MCDG"): "8920",
        ("UMNTC", "ME"): "4080 5070 8243 8287 8390",
        ("UMNTC", "MGMT"): "3090 4100 6100",
        ("UMNTC", "MICA"): "8011 8012",
        ("UMNTC", "MILI"): "6421 6920",
        ("UMNTC", "MKTG"): "6090",
        ("UMNTC", "MLK"): "3000",
        ("UMNTC", "MUS"): "3950 5620 5650 5950 8580 8640",
        ("UMNTC", "NSCI"): "4150",
        ("UMNTC", "NURS"): "5800 8361",
        ("UMNTC", "OLPD"): "3310 3350 5080 8087",
        ("UMNTC", "OT"): "7856",
        ("UMNTC", "OUE"): "1830",
        ("UMNTC", "PA"): "4790 4997 5022 5190 5290 5390 5480 5490 5690 5715 5790 5880 5890 5920 5990 8081",
        ("UMNTC", "PDES"): "3790",
        ("UMNTC", "PE"): "1720",
        ("UMNTC", "PHAR"): "6310 6772",
        ("UMNTC", "PHIL"): "1760 3760 4320 4760",
        ("UMNTC", "PHYS"): "5750 8750",
        ("UMNTC", "POL"): "3210 3310 3410 3810 4210 4310 4810 8660",
        ("UMNTC", "PORT"): "3800 3910 3920",
        ("UMNTC", "PSY"): "5960 8036",
        ("UMNTC", "PUBH"): "6100 6600 6780 7200 7230 7570 8888",
        ("UMNTC", "RM"): "3170",
        ("UMNTC", "SCAN"): "3670",
        ("UMNTC", "SENG"): "5199 5899",
        ("UMNTC", "SLHS"): "5900",
        ("UMNTC", "SMGT"): "4520",
        ("UMNTC", "SOC"): "3090 4090 4190 8590 8790 8890",
        ("UMNTC", "SPAN"): "3510 3730 3800 3910 3920 5150 5180 5550",
        ("UMNTC", "SPPT"): "3600",
        ("UMNTC", "STAT"): "8931 8933",
        ("UMNTC", "SUST"): "3480",
        ("UMNTC", "TH"): "3950 4380 5950",
        ("UMNTC", "URBS"): "3200 3500",
        ("UMNTC", "WRIT"): "3270 8520 8540 8560",
    },
    "Freshman Seminar": {
        ("UMNTC", "AEM"): "1305",
        ("UMNTC", "AMES"): "1917W",
        ("UMNTC", "ANAT"): "1905",
        ("UMNTC", "ANTH"): "1911W",
        ("UMNTC", "APEC"): "1905",
        ("UMNTC", "ARTH"): "1918 1919",
        ("UMNTC", "BIOL"): "1912 1921",
        ("UMNTC", "CI"): "1904 1908W",
        ("UMNTC", "CNRC"): "1911 1913",
        ("UMNTC", "COMM"): "1919",
        ("UMNTC", "ENGL"): "1928 1929",
        ("UMNTC", "ENT"): "1903 1909",
        ("UMNTC", "ESCI"): "1911",
        ("UMNTC", "GCC"): "1906",
        ("UMNTC", "HIST"): "1911 1931",
        ("UMNTC", "JOUR"): "1918",
        ("UMNTC", "LING"): "1912",
        ("UMNTC", "MUS"): "1916",
        ("UMNTC", "PHIL"): "1916W 1918",
        ("UMNTC", "PLSC"): "1915",
        ("UMNTC", "POL"): "1922",
        ("UMNTC", "PSY"): "1923 1928",
        ("UMNTC", "RELS"): "1911",
        ("UMNTC", "SUST"): "1903",
        ("UMNTC", "TH"): "1911W 1917",
    },
}


def upgrade() -> None:
    connection = op.get_bind()
    for name, classes in TAGGED_CLASSES.items():
        libed_id = sa.select(libed.c.id).where(libed.c.name == name)
        if connection.scalar(libed_id) is None:
            op.execute(libed.insert().values(name=name))
        libed_id = connection.scalar(libed_id)
        for (campus, dept_abbr), course_nums in classes.items():
            tagged = sa.select(libed_association.c.right_id).where(libed_association.c.left_id == libed_id)
            untagged_classes = sa.select(sa.literal(libed_id), classdistribution.c.id).where(
                classdistribution.c.campus == campus,
                classdistribution.c.dept_abbr == dept_abbr,
                classdistribution.c.course_num.in_(course_nums.split()),
                classdistribution.c.id.not_in(tagged),
            )
            op.execute(libed_association.insert().from_select(['left_id', 'right_id'], untagged_classes))


def downgrade() -> None:
    # The tags are what the catalog lists, and some topics courses were tagged before this ran, so nothing is removed.
    pass
