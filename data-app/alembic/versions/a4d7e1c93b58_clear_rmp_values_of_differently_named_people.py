"""Clear RMP values that belong to a differently named person

Revision ID: a4d7e1c93b58
Revises: a3d9f6c17e42
Create Date: 2026-12-27 23:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a4d7e1c93b58'
down_revision = 'a3d9f6c17e42'
branch_labels = None
depends_on = None

professor = sa.table(
    'professor',
    sa.column('name', sa.VARCHAR),
    sa.column('RMP_score', sa.Float),
    sa.column('RMP_diff', sa.Float),
    sa.column('RMP_link', sa.VARCHAR),
)

# The professor and the RMP profile stored for them, which RMP lists under the name and department
# in the comment: another person, with another first or last name and teaching in another field.
OTHER_PEOPLES_PROFILES = [
    ("Aida Miles", 1397340),  # Amanda Miles, Psychology
    ("Aija Elg", 803169),  # Ceyhun Elgin, Economics
    ("Archelle Georgiou", 1444857),  # Tryphon Georgiou, Electrical & Comp. Engineering
    ("Arturo Schultz", 1384233),  # Anna Schultz, Music
    ("Blaine Brownell", 2359889),  # Ethan Brownell, Mechanical Engineering
    ("Bradford Delapena", 709844),  # Adriana Bradford, Languages
    ("Briana Beeman", 1566685),  # William Beeman, Anthropology
    ("Coleman Shepard", 1889865),  # Taiyon Coleman, African-American Studies
    ("D Mulla", 981651),  # Scott D Fisher, Biology
    ("Diego Ascarza Mendoza", 1118082),  # Alexandra Mendoza, Ethnic Studies
    ("Foster Graif", 183459),  # Doug Foster, Science
    ("Giselle Webber", 503812),  # Nancy Webber, Accounting
    ("H. Cao", 1707213),  # Peter H McMurry, Mechanical Engineering
    ("Hillary Waters", 156243),  # C. Kenneth Waters, Philosophy
    ("Jeremy Simmons", 657632),  # Michael Simmons, Biology
    ("Christal Sheppard", 151995),  # Eric Sheppard, Geography
    ("Jesus Leyva", 1901950),  # Gustavo Leyva Jimenez, Economics
    ("Kaylee Rasmussen", 1961563),  # Anna Rasmussen, Writing Studies
    ("Keavy McFadden", 1518064),  # Colin McFadden, Public Affairs
    ("Kenn Chua", 2137086),  # Charmaine Chua, Political Science
    ("Kurumi Aizawa", 2040090),  # Naoki Aizawa, Economics
    ("Laurent Kuehnl", 850191),  # Yves St. Laurent, Design
    ("Lepp", 356363),  # Richard Leppert, Humanities
    ("Liina-Ly Roos", 1575697),  # Steve Roos, Architecture
    ("Lyssa Leitner", 727076),  # Helga Leitner, Geography
    ("Marcie Hull", 122974),  # Kathleen Hull, Sociology
    ("Megan Gunnar", 1887221),  # John Gunnar Carlsson, Industrial Engineering
    ("Mick Kuehn", 1703175),  # Rose Kuehni, Management
    ("Ned Patterson", 1423475),  # Tad Patterson, Writing Studies
    ("Nirmal Jain", 2440923),  # Saloni Jain, Mathematics
    ("Oakley Tapola", 1869254),  # Erin Oakley, Mathematics
    ("Risa Luther", 631804),  # Luther Gerlach, Anthropology
    ("Jerome Shih", 1865831),  # Shihui Ma, Economics
    ("Sunasir Dutta", 1242625),  # Aniruddha Dutta, Asian Languages & Literatures
    ("Kendra Olsen", 2491714),  # Karl Olsen, Materials Science
    ("Quynh Akers", 2075419),  # Nathaniel Akers, Music
    ("Roxanne Larsen", 1212021),  # Nan Larsen, Communication Studies
    ("Ingela-Selda Haaland", 1040837),  # Heather Haaland, Fine Arts
    ("Asheesh Shukla", 1570466),  # Gaurav Shukla, Physics & Astronomy
    ("Malcolm Burke", 958178),  # Kenneth Burke, Communication
    ("Marty Hoffmann", 1616005),  # Paula Marty, Art
    ("Munjed Murad", 2523009),  # Murad Aslam, Biological Sciences
    ("Shauna Maurer", 426509),  # Steve Maurer, Psychology
    ("Merrill Levitt", 804935),  # David Levitt, Physiology
    ("Ricardo Monteiro", 2093202),  # Rafael Monteiro, Mathematics
]


def upgrade() -> None:
    # A professor whose link has changed since was matched again, so only the listed profile is cleared.
    for name, profile in OTHER_PEOPLES_PROFILES:
        op.execute(
            professor.update()
            .where(professor.c.name == name)
            .where(professor.c.RMP_link == f"https://www.ratemyprofessors.com/professor/{profile}")
            .values(RMP_score=None, RMP_diff=None, RMP_link=None)
        )


def downgrade() -> None:
    # The cleared values were another person's, so there is nothing to restore.
    pass
