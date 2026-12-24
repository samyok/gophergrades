"""Merge professors split in two by letter case

Revision ID: a94c1e6d2f80
Revises: e7b41c0a95d3
Create Date: 2026-12-24 16:10:00.000000

"""
from collections import Counter, defaultdict

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a94c1e6d2f80'
down_revision = 'e7b41c0a95d3'
branch_labels = None
depends_on = None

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


def preferred_spelling(names: list[str]) -> str:
    # The source files flatten capitals ("Mckay", "YITING LI") but never add one inside a name.
    mixed_case = [name for name in names if not name.isupper()] or names
    return max(mixed_case, key=lambda name: sum(letter.isupper() for letter in name))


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


def merge_professors(connection, kept, duplicates) -> None:
    def dists_of(professor_id):
        return connection.execute(sa.select(distribution).where(distribution.c.professor_id == professor_id)).fetchall()

    kept_dist_ids = {dist.class_id: dist.id for dist in dists_of(kept.id)}
    for duplicate in duplicates:
        for dist in dists_of(duplicate.id):
            if dist.class_id in kept_dist_ids:
                move_terms(connection, dist.id, kept_dist_ids[dist.class_id])
                connection.execute(distribution.delete().where(distribution.c.id == dist.id))
            else:
                connection.execute(
                    distribution.update().where(distribution.c.id == dist.id).values(professor_id=kept.id)
                )
                kept_dist_ids[dist.class_id] = dist.id
        connection.execute(professor.delete().where(professor.c.id == duplicate.id))

    spellings = [kept, *duplicates]
    # An RMP score of 0 is a profile nobody has rated, so a rated profile wins over it.
    rated = next((spelling for spelling in spellings if spelling.RMP_score), kept)
    connection.execute(
        professor.update()
        .where(professor.c.id == kept.id)
        .values(
            name=preferred_spelling([spelling.name for spelling in spellings]),
            RMP_score=rated.RMP_score,
            RMP_diff=rated.RMP_diff,
            RMP_link=rated.RMP_link,
        )
    )


def upgrade() -> None:
    connection = op.get_bind()

    # Same rule as Process.find_prof: one name in any letter case is one professor, the oldest row.
    spellings = defaultdict(list)
    rows = connection.execute(
        sa.select(professor, sa.func.lower(professor.c.name).label('folded_name')).order_by(professor.c.id)
    )
    for row in rows.fetchall():
        spellings[row.folded_name].append(row)

    for kept, *duplicates in spellings.values():
        if duplicates:
            merge_professors(connection, kept, duplicates)


def downgrade() -> None:
    # Which spelling each term used is not kept, so there is nothing to restore.
    pass
