"""Add sections with fewer than ten students

Revision ID: a4e7c2d9b638
Revises: b2f7c4a9d1e6
Create Date: 2026-12-31 08:50:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a4e7c2d9b638'
down_revision = 'b2f7c4a9d1e6'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'smallsectionterm',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('class_id', sa.Integer(), nullable=False),
        sa.Column('professor_id', sa.Integer(), nullable=True),
        sa.Column('instructor', sa.VARCHAR(length=255), nullable=False),
        sa.Column('x500', sa.VARCHAR(length=16), nullable=True),
        sa.Column('term', sa.SmallInteger(), nullable=False),
        sa.Column('sections', sa.SmallInteger(), nullable=False),
        sa.Column('students', sa.SmallInteger(), nullable=False),
        sa.ForeignKeyConstraint(['class_id'], ['classdistribution.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['professor_id'], ['professor.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_smallsectionterm_class_id'), 'smallsectionterm', ['class_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_smallsectionterm_class_id'), table_name='smallsectionterm')
    op.drop_table('smallsectionterm')
