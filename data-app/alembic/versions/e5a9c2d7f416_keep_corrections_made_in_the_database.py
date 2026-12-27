"""Keep corrections made in the database

Revision ID: e5a9c2d7f416
Revises: c4d8e1f7a2b5
Create Date: 2026-12-26 16:30:00.000000

"""
from collections import Counter

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'e5a9c2d7f416'
down_revision = 'c4d8e1f7a2b5'
branch_labels = None
depends_on = None

# Corrections made by hand in the shipped database, which already holds every one of them except the
# two department rows; a database imported from the source files gets them here. These are the pairs
# of mapping.mappings.professor_name_corrections and the departments added to dept_mapping with this
# migration, kept here so that a later change there does not change what this migration does.
CORRECTED_NAMES = {
    "Challou": "Dan Challou",
    "John Lapine": "John LaPine",
    "Mckinley Green": "McKinley Green",
}

# Instructors whose page was removed; their grades are kept under UNKNOWN_INSTRUCTOR.
REMOVED_INSTRUCTORS = ["Chelli Riddiough", "Nick Biondich"]
UNKNOWN_INSTRUCTOR = "Unknown Instructor"

# Departments of stored classes (DNCE 2011, GER 1002) that had no row of their own.
DEPARTMENTS = [
    {"campus": "UMNMO", "dept_abbr": "DNCE", "dept_name": "Dance"},
    {"campus": "UMNMO", "dept_abbr": "GER", "dept_name": "German"},
]

departmentdistribution = sa.table(
    'departmentdistribution',
    sa.column('campus', sa.VARCHAR),
    sa.column('dept_abbr', sa.VARCHAR),
    sa.column('dept_name', sa.VARCHAR),
)

professor = sa.table(
    'professor',
    sa.column('id', sa.Integer),
    sa.column('name', sa.VARCHAR),
    sa.column('RMP_score', sa.Float),
    sa.column('RMP_diff', sa.Float),
    sa.column('RMP_link', sa.VARCHAR),
)

distribution = sa.table(
    'distribution',
    sa.column('id', sa.Integer),
    sa.column('class_id', sa.Integer),
    sa.column('professor_id', sa.Integer),
)

termdistribution = sa.table(
    'termdistribution',
    sa.column('id', sa.Integer),
    sa.column('dist_id', sa.Integer),
    sa.column('students', sa.Integer),
    sa.column('term', sa.SmallInteger),
    sa.column('grades', sa.JSON),
)


def move_terms(connection, from_dist_id: int, to_dist_id: int) -> None:
    def terms_of(dist_id):
        return connection.execute(sa.select(termdistribution).where(termdistribution.c.dist_id == dist_id)).fetchall()

    kept_terms = {term_dist.term: term_dist for term_dist in terms_of(to_dist_id)}
    for term_dist in terms_of(from_dist_id):
        kept = kept_terms.get(term_dist.term)
        if kept is None:
            connection.execute(
                termdistribution.update().where(termdistribution.c.id == term_dist.id).values(dist_id=to_dist_id)
            )
        else:
            connection.execute(
                termdistribution.update()
                .where(termdistribution.c.id == kept.id)
                .values(
                    students=kept.students + term_dist.students,
                    grades=dict(Counter(kept.grades) + Counter(term_dist.grades)),
                )
            )
            connection.execute(termdistribution.delete().where(termdistribution.c.id == term_dist.id))


def move_classes(connection, from_professor_id: int, to_professor_id: int) -> None:
    def dists_of(professor_id):
        return connection.execute(sa.select(distribution).where(distribution.c.professor_id == professor_id)).fetchall()

    kept_dist_ids = {dist.class_id: dist.id for dist in dists_of(to_professor_id)}
    for dist in dists_of(from_professor_id):
        if dist.class_id in kept_dist_ids:
            move_terms(connection, dist.id, kept_dist_ids[dist.class_id])
            connection.execute(distribution.delete().where(distribution.c.id == dist.id))
        else:
            connection.execute(distribution.update().where(distribution.c.id == dist.id).values(professor_id=to_professor_id))


def merge_professor(connection, duplicate_id: int, kept_id: int) -> None:
    move_classes(connection, duplicate_id, kept_id)

    def profile_of(professor_id):
        return connection.execute(sa.select(professor).where(professor.c.id == professor_id)).one()

    kept, duplicate = profile_of(kept_id), profile_of(duplicate_id)
    # An RMP score of 0 or none is a profile nobody has rated, so a rated profile wins over it.
    if duplicate.RMP_score and not kept.RMP_score:
        connection.execute(
            professor.update()
            .where(professor.c.id == kept_id)
            .values(RMP_score=duplicate.RMP_score, RMP_diff=duplicate.RMP_diff, RMP_link=duplicate.RMP_link)
        )
    connection.execute(professor.delete().where(professor.c.id == duplicate_id))


def professor_ids(connection, name: str) -> list[int]:
    # Compared exactly: a corrected name can differ from the stored one by letter case alone.
    return list(connection.execute(sa.select(professor.c.id).where(professor.c.name == name).order_by(professor.c.id)).scalars())


def upgrade() -> None:
    connection = op.get_bind()

    for stored_name, corrected_name in CORRECTED_NAMES.items():
        for stored_id in professor_ids(connection, stored_name):
            corrected_ids = professor_ids(connection, corrected_name)
            if corrected_ids:
                merge_professor(connection, stored_id, corrected_ids[0])
            else:
                connection.execute(professor.update().where(professor.c.id == stored_id).values(name=corrected_name))

    for removed_name in REMOVED_INSTRUCTORS:
        for removed_id in professor_ids(connection, removed_name):
            unknown_ids = professor_ids(connection, UNKNOWN_INSTRUCTOR)
            if not unknown_ids:
                connection.execute(professor.insert().values(name=UNKNOWN_INSTRUCTOR))
                unknown_ids = professor_ids(connection, UNKNOWN_INSTRUCTOR)
            # The removed instructor's ratings are not carried over: they are not the unknown instructor's.
            move_classes(connection, removed_id, unknown_ids[0])
            connection.execute(professor.delete().where(professor.c.id == removed_id))

    stored = set(connection.execute(sa.select(departmentdistribution.c.campus, departmentdistribution.c.dept_abbr)).tuples())
    missing = [dept for dept in DEPARTMENTS if (dept["campus"], dept["dept_abbr"]) not in stored]
    if missing:
        op.bulk_insert(departmentdistribution, missing)


def downgrade() -> None:
    # Which name each term used is not kept, and a department row may have been stored before this ran
    # (the import adds it for these classes), so nothing is restored or removed.
    pass
