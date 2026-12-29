"""Repair plural possessives that lost their apostrophe

Revision ID: b3e7a1d94c62
Revises: d9a4c7e2b615
Create Date: 2026-12-29 01:30:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b3e7a1d94c62'
down_revision = 'd9a4c7e2b615'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('onestop_desc', sa.VARCHAR),
)

# The phrases db.Models.repair_punctuation gave an apostrophe when this migration was written.
PLURAL_POSSESSIVES = (
    "Americans? attitudes", "animals? anatomy", "areas? boundaries", "artists? responses", "artists? video", "audiences? social",
    "businesses? responses", "by students? writing", "Cervantes? fiction", "Cervantes? text", "citizens? access", "classes? kanji",
    "classmates? work", "clients? ability", "clients? or patients? journeys", "consumers? digital", "couples? use",
    "develops students? skills", "develops students? understanding", "Dietetics? code", "educators? talk", "enhance students? ability",
    "enhance students? understanding", "enhances students? ability", "extend students? understanding", "farmers? mobilizations",
    "firms? business", "firms? primary", "founders? new", "Frobenius? theorem", "governments? substantive", "Grimms? tales",
    "historians? and theorists? arguments", "improve students? ability", "in students? ability", "individuals? needs",
    "individuals? participation", "individuals? perspectives", "institutions? global", "judges? ethics", "judges? needs",
    "K12 students? cognitive", "laborers? movements", "learners? synthesis", "measure students? understanding", "museums? ambitions",
    "on workers? rights", "owners? equity", "parents? house", "participants? confidence", "participants? understanding",
    "patients? medication", "patients? psychosocial", "peoples? lives", "refugees? right", "Rollins? science", "societies? social",
    "States? population", "students? academic", "students? areas", "students? assets", "students? awareness", "students? backgrounds",
    "students? behavioral", "students? business", "students? cultural", "students? everyday", "students? historical", "students? insights",
    "students? interests", "students? internship", "students? judgments", "students? knowledge", "students? language", "students? learning",
    "students? liberal", "students? mental", "students? personal", "students? prior", "students? production", "students? proficiency",
    "students? remote", "Students? research", "students? theoretical", "students? use", "students? well", "Students? work",
    "students? work", "the students? ability", "the students? understanding", "upon students? skills", "Wells? coverage",
    "workers? collective", "workers? compensation", "works? cultural", "works? musical",
)
PLURAL_POSSESSIVE = re.compile(
    r"(?<!\w)(?:" + "|".join(map(re.escape, sorted(PLURAL_POSSESSIVES, key=len, reverse=True))) + r")(?!\w)"
)


def repair_plural_possessives(text: str) -> str:
    return PLURAL_POSSESSIVE.sub(lambda phrase: phrase[0].replace("?", "\u2019"), text)


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.onestop_desc).where(
            classdistribution.c.onestop_desc.is_not(None)
        )
    )
    for class_id, description in classes.fetchall():
        repaired = repair_plural_possessives(description)
        if repaired != description:
            connection.execute(
                classdistribution.update().where(classdistribution.c.id == class_id).values(onestop_desc=repaired)
            )


def downgrade() -> None:
    # The question marks are not kept, so there is nothing to restore.
    pass
