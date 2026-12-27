"""Keep professor first names that were read as titles

Revision ID: f7c2b9e41d08
Revises: e3a7c94f1b26
Create Date: 2026-12-26 20:00:00.000000

"""
from collections import Counter

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'f7c2b9e41d08'
down_revision = 'e3a7c94f1b26'
branch_labels = None
depends_on = None

# Names stored with the second given name in place of a first name the cleaner read as a title
# ("Suen,King Yiu" in the registrar files), each mapped to the name the cleaner gives that person
# now. These are the pairs added to mapping.mappings.professor_name_variants with this migration,
# kept here so that a pair added there later does not change what this migration does.
FIRST_NAMES = {
    "Yiu Suen": "King Suen",
    "Ki Cheung": "Hon Cheung",
    "Yuon Kim": "Do Kim",
}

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


def merge_professor(connection, duplicate_id: int, kept_id: int) -> None:
    def dists_of(professor_id):
        return connection.execute(sa.select(distribution).where(distribution.c.professor_id == professor_id)).fetchall()

    kept_dist_ids = {dist.class_id: dist.id for dist in dists_of(kept_id)}
    for dist in dists_of(duplicate_id):
        if dist.class_id in kept_dist_ids:
            move_terms(connection, dist.id, kept_dist_ids[dist.class_id])
            connection.execute(distribution.delete().where(distribution.c.id == dist.id))
        else:
            connection.execute(distribution.update().where(distribution.c.id == dist.id).values(professor_id=kept_id))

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


def upgrade() -> None:
    connection = op.get_bind()
    ids = {name: professor_id for professor_id, name in connection.execute(sa.select(professor.c.id, professor.c.name)).fetchall()}

    for stored_name, name in FIRST_NAMES.items():
        stored_id, name_id = ids.get(stored_name), ids.get(name)
        if stored_id is None:
            continue
        if name_id is None:
            connection.execute(professor.update().where(professor.c.id == stored_id).values(name=name))
        else:
            # A database imported with these pairs since holds the person under both names.
            merge_professor(connection, stored_id, name_id)


def downgrade() -> None:
    # Which name each term used is not kept, so there is nothing to restore.
    pass
