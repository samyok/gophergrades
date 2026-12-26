"""Give professors stored by surname only their first name

Revision ID: c4d8e1f7a2b5
Revises: b6e2f4a81d93
Create Date: 2026-12-26 09:00:00.000000

"""
from collections import Counter

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c4d8e1f7a2b5'
down_revision = 'b6e2f4a81d93'
branch_labels = None
depends_on = None

# Names stored without the first name or with a degree in its place, each mapped to the one person
# of that surname the registrar files name for the class sections stored under it. A section the
# registrar files give to someone of another surname says nothing about whose name this is and
# stays where it is stored. These are the pairs added to
# mapping.mappings.professor_name_variants with this migration, kept here so that a pair added
# there later does not change what this migration does.
FULL_NAMES = {
    "Abrams": "Lori Abrams",
    "Adams": "Charles Adams",
    "Addo": "Akosua Addo",
    "Aparicio": "Conrado Aparicio",
    "Asem": "Pouyan Asem",
    "Avalos": "Junior Avalos",
    "Barr-Anderson": "Daheia Barr-Anderson",
    "EdD Bellcourt": "Mark Bellcourt",
    "III Berini": "John Berini",
    "PharmD Berkner": "Dan Berkner",
    "Biltz": "George Biltz",
    "Bliss": "Donna Bliss",
    "Brown": "Tony Brown",
    "Buysse": "Jo Buysse",
    "Cameron": "Miriam Cameron",
    "Caruso": "Gerald Caruso",
    "Chafee": "Matthew Chafee",
    "Chang": "Yonghwan Chang",
    "PharmD Chapman": "Scott Chapman",
    "Chavana": "Pablo Chavana",
    "Cheeran": "Maxim Cheeran",
    "Chesney": "Mary Chesney",
    "DVM Churchill": "Julie Churchill",
    "Conner": "Sean Conner",
    "PharmD Cortese": "Angela Cortese",
    "Craft": "Meggan Craft",
    "EdD Creaser": "Chun Creaser",
    "Davenport": "Ernest Davenport",
    "DeBruin": "Debra DeBruin",
    "DNP Delkoski": "Stephanie Delkoski",
    "EdD DeSantiago-Fjelstad": "Beatriz DeSantiago-Fjelstad",
    "Echeverri": "Karen Echeverri",
    "Elangovan": "Naveen Elangovan",
    "Feirtag": "Joellen Feirtag",
    "Ferrington": "Leonard Ferrington",
    "Gao": "Zan Gao",
    "LICSW Gaston MSW": "Rosie Gaston",
    "Gibbens": "Brian Gibbens",
    "Gill": "Jonathan Gill",
    "Glomb": "Stephen Glomb",
    "Glumac": "Daniel Glumac",
    "Goering": "Mary Goering",
    "Greising": "Sarah Greising",
    "Gunnar": "Megan Gunnar",
    "Gurak": "Laura Gurak",
    "Hackett": "Perry Hackett",
    "Halcon": "Linda Halcon",
    "JD Hall": "Ralph Hall",
    "Hardeman": "Rachel Hardeman",
    "Harris": "Tony Harris",
    "Hartmann": "Douglas Hartmann",
    "II Haynes": "David Haynes",
    "AIA Hilger": "A Hilger",
    "Hozalski": "Raymond Hozalski",
    "Inoue": "Yuhei Inoue",
    "Jehangir": "Rashne Jehangir",
    "PharmD Jensen": "Paul Jensen",
    "Ji": "Li Ji",
    "Johnson": "L'Aurelle Johnson",
    "Esq Johnson": "Tadd Johnson",
    "III Johnston": "Earl Johnston",
    "Kaghondi": "Emmanuel Kaghondi",
    "Kane": "Mary Kane",
    "Kartha": "Reena Kartha",
    "Kihl": "Lisa Kihl",
    "MA King": "Kevin King",
    "Kirk": "Laura Kirk",
    "Konczak": "Juergen Konczak",
    "MA Konitshek": "Hale Konitshek",
    "Koranne": "Rahul Koranne",
    "Krafts": "Kristine Krafts",
    "Krentzman": "Amy Krentzman",
    "Krichbaum": "Kathleen Krichbaum",
    "EdD Kumpula": "Renee Kumpula",
    "Kurle": "James Kurle",
    "Labuza": "Ted Labuza",
    "Larasati": "Rachmi Larasati",
    "DDS Larson": "William Larson",
    "Larson DDS": "William Larson",
    "IV Lassiter": "Jack Lassiter",
    "LaVoi": "Nicole LaVoi",
    "Lawson": "Karen Lawson",
    "Lee": "Petrona Lee",
    "Leon": "Arthur Leon",
    "Lesne": "Sylvain Lesne",
    "Li": "Tian-Jun Li",
    "Lichtblau": "Leonard Lichtblau",
    "Lu": "Landy Lu",
    "Lulich": "Jody Lulich",
    "Lundstrom": "Christopher Lundstrom",
    "Mack": "Sara Mack",
    "Magnuson": "Connie Magnuson",
    "Mahmoodi": "Abolghassem Mahmoodi",
    "Martin": "Peggy Martin",
    "MA Massaglia": "Vic Massaglia",
    "Mattessich": "Paul Mattessich",
    "Mayo": "J.B. Mayo",
    "Mazzola": "Guerino Mazzola",
    "III McFowland": "Edward McFowland",
    "Mendenhall": "Tai Mendenhall",
    "PharmD Milone": "Anna Milone",
    "PharmD Moon": "Jean Moon",
    "Moss JD": "Margaret Moss",
    "Mosser": "Gordon Mosser",
    "Myers": "Samuel Myers",
    "DVM Nelson": "Matthew Nelson",
    "Nelson DVM": "Matthew Nelson",
    "Norrander": "Jan Norrander",
    "Nye-Lengerman": "Kelly Nye-Lengerman",
    "O'Conner-Von": "Susan O'Conner-Von",
    "O'Grady": "Scott O'Grady",
    "Toprak Oker": "Sultan Toprak Oker",
    "Onafowokan": "Hakeem Onafowokan",
    "Orfield": "Myron Orfield",
    "MA Orive-Abad": "Begona Orive-Abad",
    "MA Ornelas": "E Ornelas",
    "Painter": "Karen Painter",
    "Palmer": "Melissa Palmer",
    "Panoskaltsis-Mortari": "Angela Panoskaltsis-Mortari",
    "Panyam": "Jayanth Panyam",
    "Parente": "James Parente",
    "Patino": "Jimmy Patino",
    "DVM Patterson": "Ned Patterson",
    "RN Pechacek": "Judith Pechacek",
    "Pennell": "Christopher Pennell",
    "Perrotti": "Carmine Perrotti",
    "Pieczkiewicz": "David Pieczkiewicz",
    "Porta": "Carolyn Porta",
    "DDS Porter": "Mercedes Porter",
    "Porter": "Robert Porter",
    "Potter": "Teddie Potter",
    "LICSW Presslein MSW": "Heidi Presslein",
    "MSW Presslein": "Heidi Presslein",
    "Que": "Larry Que",
    "Rechtzigel": "Dana Rechtzigel",
    "Remington": "John Remington",
    "Richardson": "Tiffany Richardson",
    "Rodriguez": "Fernando Rodriguez",
    "DDS Rodriguez-Figueroa": "Carolina Rodriguez-Figueroa",
    "Rodriguez-Figueroa DDS": "Carolina Rodriguez-Figueroa",
    "Ruan": "R. Ruan",
    "Salisbury": "Dereck Salisbury",
    "Saliterman": "Steven Saliterman",
    "Schaber": "Patricia Schaber",
    "DVM Scheftel": "Joni Scheftel",
    "Schoenfuss": "Tonya Schoenfuss",
    "Schull": "Vicki Schull",
    "PharmD Schullo-Feulner": "Anne Schullo-Feulner",
    "Sera": "Maria Sera",
    "Seyfried": "William Seyfried",
    "JD Sheppard": "Christal Sheppard",
    "Shih": "Jerome Shih",
    "II Simmons": "Jeremy Simmons",
    "Sindberg": "Laura Sindberg",
    "PharmD Sioris": "Leo Sioris",
    "Slattengren": "Andrew Slattengren",
    "Smaller": "Gayle Smaller",
    "Snow": "LeAnn Snow",
    "Snow MD": "LeAnn Snow",
    "Sopdie": "Liz Sopdie",
    "DVM Stauthammer": "Christopher Stauthammer",
    "Steffen": "Lyn Steffen",
    "Storm": "Karen Storm",
    "Strack": "Otto Strack",
    "III Stratton": "Robert Stratton",
    "Sutherland": "Roy Sutherland",
    "Sutherland PhD": "Roy Sutherland",
    "MA Syverson": "JoAnn Syverson",
    "DMD Taleb": "Reda Taleb",
    "Tedick": "Diane Tedick",
    "DDS Thierer": "Todd Thierer",
    "IV Thomas": "Anthony Thomas",
    "Thomas": "Jerald Thomas",
    "Thul": "Chelsey Thul",
    "Tilsen": "Julie Tilsen",
    "Torres": "Eden Torres",
    "Toscano": "William Toscano",
    "DVM Townsend": "DeWayne Townsend",
    "Tranquillo": "Robert Tranquillo",
    "Treece": "Rick Treece",
    "Untiedt": "Stephanie Untiedt",
    "Untiedt PhD": "Stephanie Untiedt",
    "MA Vidas": "Mary Vidas",
    "Wade": "Michael Wade",
    "Warren": "Clinton Warren",
    "VMD Washabau": "Robert Washabau",
    "Weber": "William Weber",
    "Weinhaus": "Anthony Weinhaus",
    "Weiss": "Maureen Weiss",
    "Whitmore": "Julie Whitmore",
    "Whittaker": "Joe Whittaker",
    "Wiese-Bjornstal": "Diane Wiese-Bjornstal",
    "DNP Willer-Sly": "Dianne Willer-Sly",
    "Wilsey": "David Wilsey",
    "Woldeab": "Daniel Woldeab",
    "Xiong": "Zha Xiong",
    "Young": "Victor Young",
    "Zieffler": "Andrew Zieffler",
    "Zuiker": "Virginia Zuiker",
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

    for stored_name, full_name in FULL_NAMES.items():
        stored_id, full_name_id = ids.get(stored_name.casefold()), ids.get(full_name.casefold())
        if stored_id is None:
            continue
        if full_name_id is None:
            connection.execute(professor.update().where(professor.c.id == stored_id).values(name=full_name))
            # Two stored names can be one person ("Snow" and "Snow MD"); the second merges into the first.
            ids[full_name.casefold()] = stored_id
        else:
            merge_professor(connection, stored_id, full_name_id)


def downgrade() -> None:
    # Which name each term used is not kept, so there is nothing to restore.
    pass
