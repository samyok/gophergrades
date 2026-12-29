"""Merge professors split in two by a nickname or a changed surname

Revision ID: a3d9f6c17e42
Revises: c2e8f5b7a914
Create Date: 2026-12-27 21:00:00.000000

"""
from collections import Counter

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a3d9f6c17e42'
down_revision = 'c2e8f5b7a914'
branch_labels = None
depends_on = None

# Two names of one person, a nickname next to the full first name or the surname before and after
# a change, each mapped to the name of the latest registrar file. The files give both names the
# same INTERNET_ID and no other name, the two names share a first or last name, neither name
# carries another INTERNET_ID, and the registrar file names no other person for a class section
# stored under either name. These are the pairs added to mapping.mappings.professor_name_variants
# with this migration, kept here so that a pair added there later does not change what this
# migration does.
NAME_VARIANTS = {
    "Aalayha Robb": "Aalayha Traub",
    "Abolaji Akinyemi": "Abolaji Akinyemi-Pavick",
    "Annie Montemayor": "Annie Vangsnes",
    "Berglind Halldorsdottir": "Berglind Birkland",
    "Carrie DeNiel": "Carrie Olagbaiye",
    "Casey Norton": "Casey Norton-Pitera",
    "Christine Schilling": "Christine Schilling-Louzek",
    "Crystal Thao": "Crystal Lee-Thao",
    "Danae Seyffer": "Danae Kotula",
    "Danelle Dunphy": "Dani Dunphy",
    "Deborah Braun St Anthony": "Debbie St Anthony",
    "Erin Jerabek": "Erin Heelan",
    "G. Narayanaraj": "Ganapathy Narayanaraj",
    "Geoffrey Maas": "Geoff Maas",
    "Gregory Evans": "Greg Evans",
    "Jess Glover": "Jess King",
    "Joseph Krienke": "Joe Krienke",
    "Joshua Berg": "Josh Berg",
    "Karen Schaffhausen": "Karen Drake",
    "Kathleen Petersen": "Kate Petersen",
    "Kenosha Davenport": "Kenosha Alexander",
    "Kevin Gahona": "Kevin Gahona Garcia",
    "Krysten Plautz": "Krysten Dorman",
    "Lisa Martin": "Lisa Martin Rennicke",
    "Margaret Snook": "Peggy Snook",
    "Matthew Evans": "Matt Evans",
    "Matthew Hodapp": "Matthew Buck",
    "Maxwell Kramer": "Max Kramer",
    "Michelle Pasco": "Michelle Pasco Celaya",
    "Milpha Thomas": "Milpha Blamo",
    "Noeline Prins": "Noeline Prins-Horton",
    "Olivia Comstock": "O.M. Comstock",
    "Paul Rouzer": "Morgan Rouzer",
    "Quinessa Stibbins": "Quinessa Stibbins Pierce",
    "Randi Lassiter": "Randi Green",
    "Ronda Chakolis": "Ronda Chakolis-Hassan",
    "Savanna Westrom Sanders": "Savanna Westrom",
    "Tony Cui": "Haitao Cui",
    "Yu Cao": "Kevin Cao",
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
