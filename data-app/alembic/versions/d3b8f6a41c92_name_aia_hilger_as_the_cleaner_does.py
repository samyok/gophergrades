"""Name AIA Hilger as the cleaner does

Revision ID: d3b8f6a41c92
Revises: c7d4a9e15b83
Create Date: 2026-12-30 17:00:00.000000

"""
from collections import Counter

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'd3b8f6a41c92'
down_revision = 'c7d4a9e15b83'
branch_labels = None
depends_on = None

# "Hilger,AIA,A Peter" in the registrar files was stored with the degree in place of the first
# name. The cleaner gives the name without the degree now, so the next cleaned file would add that
# name as a second professor. This is the pair added to mapping.mappings.professor_name_variants
# with this migration, kept here so that a change there later does not change what this migration does.
STORED_NAME = "AIA Hilger"
CLEANED_NAME = "A Hilger"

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

    def id_of(name):
        return connection.execute(sa.select(professor.c.id).where(professor.c.name == name)).scalar()

    stored_id, cleaned_id = id_of(STORED_NAME), id_of(CLEANED_NAME)
    if stored_id is None:
        return
    if cleaned_id is None:
        connection.execute(professor.update().where(professor.c.id == stored_id).values(name=CLEANED_NAME))
    else:
        # A database imported since holds him under both names: the stored row, which his
        # page links point to, takes the terms and the name of the row the import added.
        merge_professor(connection, cleaned_id, stored_id)
        connection.execute(professor.update().where(professor.c.id == stored_id).values(name=CLEANED_NAME))


def downgrade() -> None:
    # Which name each term used is not kept, so there is nothing to restore.
    pass
