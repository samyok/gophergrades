"""Add missing spaces after punctuation in class titles

Revision ID: e4c9a7b2d518
Revises: b4e7a2c95d16
Create Date: 2026-12-30 02:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'e4c9a7b2d518'
down_revision = 'b4e7a2c95d16'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('class_desc', sa.VARCHAR),
)

# Titles with no space after a colon or a comma, listed whole so that a time, a ratio or a number in another title is left alone.
TITLE_SLIPS = {
    # the catalog's own wording, which Schedule Builder serves too
    "Architecture Studio 03:Program": "Architecture Studio 03: Program",  # ARCH 4283
    "Fighting for History:Historical Roots of Contemporary Crises in Africa": "Fighting for History: Historical Roots of Contemporary Crises in Africa",  # AFRO 3436, HIST 3436
    "Healthcare Delivery Innovations:Optimizing Cost and Quality": "Healthcare Delivery Innovations: Optimizing Cost and Quality",  # MILI 6992
    "Honors:Principles of Marketing": "Honors: Principles of Marketing",  # MKTG 3001H
    "Marketing Analytics:Decision Making": "Marketing Analytics: Decision Making",  # MSMK 6052
    "Marketing Analytics:Insights": "Marketing Analytics: Insights",  # MSMK 6053
    "Resilience in Children & Youth:Global Perspectives": "Resilience in Children & Youth: Global Perspectives",  # MONT 4312
    # the registrar's short titles, of classes whose catalog title has the space
    "Bible:Context & Interpretation": "Bible: Context & Interpretation",  # CNES 1201
    "Fire Prevention,Emergency Prep": "Fire Prevention, Emergency Prep",  # Duluth SAFE 6201
    "US History:From Nixon to Trump": "US History: From Nixon to Trump",  # Morris HIST 3467
    "VSNM:Digitally Assisted Design": "VSNM: Digitally Assisted Design",  # Morris ARTS 1002
}


def upgrade() -> None:
    for slip, repaired in TITLE_SLIPS.items():
        op.execute(classdistribution.update().where(classdistribution.c.class_desc == slip).values(class_desc=repaired))


def downgrade() -> None:
    # The slips are not kept, so there is nothing to restore.
    pass
