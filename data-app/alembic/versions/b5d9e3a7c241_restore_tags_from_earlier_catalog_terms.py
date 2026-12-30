"""Restore tags from earlier catalog terms

Revision ID: b5d9e3a7c241
Revises: a3c7e9d15f48
Create Date: 2026-12-30 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b5d9e3a7c241'
down_revision = 'a3c7e9d15f48'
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

# Twin Cities classes the Fall 2026 catalog (courses.umn.edu, term 1269) does not list, with the tags they had
# in the last term the catalog did list them and were stored without. The import reads only the term it runs
# in, and the earlier back-fill of topics courses and freshman seminars read only Fall 2026. The catalog has
# terms 1239 (Fall 2023) to 1273 (Spring 2027); a class it lists in none of them is not here.
# last term listed -> tag -> department -> course numbers
TAGGED_CLASSES = {
    1239: {  # Fall 2023
        "Mathematical Thinking": {
            "POL": "4887",
        },
        "Technology and Society": {
            "BBE": "2201",
        },
    },
    1243: {  # Spring 2024
        "Freshman Seminar": {
            "AEM": "1301 1303",
            "AMST": "1912",
            "ANTH": "1915 1917",
            "APEC": "1906",
            "BIOL": "1913 1917",
            "CHEM": "1911W",
            "COMM": "1921",
            "CSCL": "1919 1922",
            "DES": "1407",
            "ENGL": "1924 1925",
            "ENGW": "1911W 1912W",
            "ENT": "1906",
            "GCC": "1903",
            "GEOG": "1913",
            "GLOS": "1918",
            "HIST": "1917 1928",
            "JOUR": "1912 1916",
            "MKTG": "1011",
            "MUS": "1912",
            "PHYS": "1910W 1911W",
            "POL": "1916 1921",
            "PSY": "1912 1918",
            "SLHS": "1914",
            "TH": "1912 1914",
            "WRIT": "1935W",
        },
    },
    1245: {  # Summer 2024
        "Arts/Humanities": {
            "ARTH": "3926",
        },
        "Global Perspectives": {
            "OLPD": "3331H 3332",
        },
    },
    1249: {  # Fall 2024
        "Arts/Humanities": {
            "MADR": "3025",
        },
        "Global Perspectives": {
            "MADR": "3024 3025",
        },
        "Race, Power, and Justice in the United States": {
            "GCC": "3021",
        },
        "Topics Course": {
            "ARCH": "5250 5350",
            "PUBH": "6570",
        },
    },
    1253: {  # Spring 2025
        "Freshman Seminar": {
            "AGRO": "1921",
            "ANTH": "1905",
            "BIOL": "1907 1929",
            "CHIC": "1916W",
            "CSCL": "1924",
            "DES": "1911",
            "EDHD": "1904",
            "ENGL": "1913W 1927",
            "ENGW": "1914W 1915W",
            "ENT": "1904",
            "GCC": "1908",
            "HIST": "1915 1919W 1923",
            "ITAL": "1912",
            "TH": "1915",
            "WRIT": "1925W",
        },
        "Global Perspectives": {
            "BCLA": "1001",
            "CI": "1124",
        },
        "Literature": {
            "CI": "1124",
        },
    },
    1255: {  # Summer 2025
        "Freshman Seminar": {
            "ENGW": "1913",
        },
    },
    1259: {  # Fall 2025
        "Freshman Seminar": {
            "CHIC": "1915",
        },
        "Topics Course": {
            "BA": "1990",
            "CHIC": "3900",
            "HIST": "3020",
            "MATH": "1040",
        },
    },
    1263: {  # Spring 2026
        "Environment": {
            "ESCI": "1912",
        },
        "Freshman Seminar": {
            "ACCT": "1911",
            "AFRO": "1903 1905",
            "AMST": "1906W",
            "ARTH": "1908W",
            "ARTS": "1915",
            "BIOL": "1901 1915 1931",
            "CHEM": "1914 1917",
            "DES": "1414 1903 1904",
            "ENGL": "1931",
            "ENGW": "1916",
            "ESCI": "1902 1909 1912",
            "FRIT": "1912W",
            "GLOS": "1919",
            "HIST": "1933 1935",
            "JOUR": "1917",
            "MUS": "1914W",
            "PHIL": "1921 1922",
            "PSY": "1927",
            "WRIT": "1915W",
        },
        "Topics Course": {
            "BIOL": "1901",
            "LAW": "6835",
            "PUBH": "6390 8300",
        },
    },
    1265: {  # Summer 2026
        "Topics Course": {
            "DES": "3160",
            "MKTG": "4090",
            "PUBH": "6000",
        },
    },
    1273: {  # Spring 2027
        "Freshman Seminar": {
            "CHEM": "1903",
            "ESCI": "1908",
            "LING": "1913",
        },
        "Global Perspectives": {
            "POL": "4497",
        },
    },
}


def upgrade() -> None:
    connection = op.get_bind()
    for tags in TAGGED_CLASSES.values():
        for name, classes in tags.items():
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
    # The tags are what the catalog lists for these classes, so nothing is removed.
    pass
