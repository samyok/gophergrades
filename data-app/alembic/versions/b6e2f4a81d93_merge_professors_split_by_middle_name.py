"""Merge professors split in two by a middle name

Revision ID: b6e2f4a81d93
Revises: a7d3c58e0b14
Create Date: 2026-12-24 22:30:00.000000

"""
from collections import Counter, defaultdict

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b6e2f4a81d93'
down_revision = 'a7d3c58e0b14'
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


def differ_by_middle_name(name: str, other: str) -> bool:
    # Same rule as Process.differ_by_middle_name.
    words, more_words = sorted((name.casefold().split(), other.casefold().split()), key=len)
    if len(words) < 2 or len(words) == len(more_words) or (words[0], words[-1]) != (more_words[0], more_words[-1]):
        return False
    remaining = iter(more_words)
    return all(word in remaining for word in words)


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

    # Same rule as Process.process_profs: a name is the professor with the fuller name when the two
    # differ only by a middle name and have taught the same class, and exactly one professor fits.
    names = dict(connection.execute(sa.select(professor.c.id, professor.c.name)).fetchall())
    classes = defaultdict(set)
    for dist in connection.execute(sa.select(distribution)).fetchall():
        classes[dist.professor_id].add(dist.class_id)

    same_ends = defaultdict(list)
    for professor_id, name in names.items():
        words = name.casefold().split()
        if len(words) >= 2:
            same_ends[words[0], words[-1]].append(professor_id)

    fuller_names = {}
    for professor_ids in same_ends.values():
        for professor_id in professor_ids:
            fuller = [
                other_id
                for other_id in professor_ids
                if len(names[other_id].split()) > len(names[professor_id].split())
                and differ_by_middle_name(names[professor_id], names[other_id])
                and classes[professor_id] & classes[other_id]
            ]
            if len(fuller) == 1:
                fuller_names[professor_id] = fuller[0]

    # Shortest first, so a professor is complete before it joins a fuller name in turn.
    for duplicate_id in sorted(fuller_names, key=lambda professor_id: (len(names[professor_id].split()), professor_id)):
        merge_professor(connection, duplicate_id, fuller_names[duplicate_id])


def downgrade() -> None:
    # Which name each term used is not kept, so there is nothing to restore.
    pass
