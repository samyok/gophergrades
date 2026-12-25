"""Merge professors split in two by a middle name

Revision ID: b6e2f4a81d93
Revises: b7e3f9a12c64
Create Date: 2026-12-24 22:30:00.000000

"""
from collections import Counter

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b6e2f4a81d93'
down_revision = 'b7e3f9a12c64'
branch_labels = None
depends_on = None

# The pairs in mapping.mappings.professor_name_variants when this migration was written, kept here so
# that a pair added there later does not change what this migration does.
NAME_VARIANTS = {
    "Ariel Pino": "Ariel Ibarra Pino",
    "Ayca Atabay": "Ayca Ozdogan Atabay",
    "Carlos Rodas": "Carlos Villanueva Rodas",
    "Carolina De Vasconcellos Serell": "Carolina Cassese De Vasconcellos Serell",
    "Curtis Chamblee": "Curtis Ladrillo Chamblee",
    "David Martínez": "David Rodríguez Martínez",
    "Demoz Egziabher": "Demoz Gebre Egziabher",
    "Denisse Jaimes": "Denisse Mendoza Jaimes",
    "Erica Olson": "Erica Timko Olson",
    "Eugenie Nya": "Eugenie Ngandjeu Nya",
    "Eunha Wood": "Eunha Jeong Wood",
    "Eva Zuniga": "Eva Palma Zuniga",
    "Grace Olive": "Grace Geier Olive",
    "Ioana Pribiag": "Ioana Vartolomei Pribiag",
    "Laura de Oliveira": "Laura Batista de Oliveira",
    "Marcy Eastley": "Marcy Bock Eastley",
    "Margaret Kustritz": "Margaret Root Kustritz",
    "Maria Colon": "Maria Nieves Colon",
    "Marisol Estevez": "Marisol Galicia Estevez",
    "Max Galbraith": "Max Cordes Galbraith",
    "Michelle Bizri": "Michelle Mason Bizri",
    "Natalia Otto": "Natalia Bittencourt Otto",
    "Vanessa Gonzalez": "Vanessa R. Gonzalez",
    "William Moreira": "William Cornejo Moreira",
    "Yomary Tequia": "Yomary Carrillo Tequia",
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

    ids = {}
    for professor_id, name in connection.execute(sa.select(professor.c.id, professor.c.name).order_by(professor.c.id)).fetchall():
        ids.setdefault(name.casefold(), professor_id)

    for variant, kept_name in NAME_VARIANTS.items():
        duplicate_id, kept_id = ids.get(variant.casefold()), ids.get(kept_name.casefold())
        if duplicate_id is not None and kept_id is not None:
            merge_professor(connection, duplicate_id, kept_id)
        elif duplicate_id is not None:
            connection.execute(professor.update().where(professor.c.id == duplicate_id).values(name=kept_name))


def downgrade() -> None:
    # Which name each term used is not kept, so there is nothing to restore.
    pass
