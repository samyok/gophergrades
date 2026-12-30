"""Initial Commit

Revision ID: 21b224ea9306
Revises: 
Create Date: 2023-06-09 15:05:59.676756

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '21b224ea9306'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # The tables db/Models.py defined when Alembic was added, which the later migrations change.
    # A database older than Alembic, or one downgraded to base, already has them, hence if_not_exists.
    op.create_table(
        'libed',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.VARCHAR(length=128), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('name'),
        if_not_exists=True,
    )
    op.create_table(
        'professor',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.VARCHAR(length=255), nullable=False),
        sa.Column('RMP_score', sa.Float(), nullable=True),
        sa.Column('RMP_diff', sa.Float(), nullable=True),
        sa.Column('RMP_link', sa.VARCHAR(length=512), nullable=True),
        sa.PrimaryKeyConstraint('id'),
        if_not_exists=True,
    )
    op.create_table(
        'departmentdistribution',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('dept_abbr', sa.VARCHAR(length=4), nullable=False),
        sa.Column('dept_name', sa.VARCHAR(length=255), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('dept_abbr'),
        if_not_exists=True,
    )
    op.create_table(
        'classdistribution',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('class_name', sa.VARCHAR(length=10), nullable=False),
        sa.Column('class_desc', sa.VARCHAR(length=255), nullable=False),
        sa.Column('total_students', sa.Integer(), nullable=False),
        sa.Column('total_grades', sa.JSON(), nullable=False),
        sa.Column('onestop', sa.VARCHAR(length=512), nullable=True),
        sa.Column('cred_min', sa.SmallInteger(), nullable=True),
        sa.Column('cred_max', sa.SmallInteger(), nullable=True),
        sa.Column('deep_und', sa.Float(), nullable=True),
        sa.Column('stim_int', sa.Float(), nullable=True),
        sa.Column('tech_eff', sa.Float(), nullable=True),
        sa.Column('acc_sup', sa.Float(), nullable=True),
        sa.Column('effort', sa.Float(), nullable=True),
        sa.Column('grad_stand', sa.Float(), nullable=True),
        sa.Column('recommend', sa.Float(), nullable=True),
        sa.Column('responses', sa.Integer(), nullable=True),
        sa.Column('department_id', sa.Integer(), nullable=True),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('class_name'),
        sa.ForeignKeyConstraint(['department_id'], ['departmentdistribution.id'], ondelete='CASCADE'),
        if_not_exists=True,
    )
    op.create_table(
        'distribution',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('class_id', sa.Integer(), nullable=False),
        sa.Column('professor_id', sa.Integer(), nullable=True),
        sa.PrimaryKeyConstraint('id'),
        sa.ForeignKeyConstraint(['class_id'], ['classdistribution.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['professor_id'], ['professor.id'], ondelete='CASCADE'),
        if_not_exists=True,
    )
    op.create_table(
        'termdistribution',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('dist_id', sa.Integer(), nullable=False),
        sa.Column('students', sa.Integer(), nullable=False),
        sa.Column('term', sa.SmallInteger(), nullable=False),
        sa.Column('grades', sa.JSON(), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.ForeignKeyConstraint(['dist_id'], ['distribution.id'], ondelete='CASCADE'),
        if_not_exists=True,
    )
    op.create_table(
        'libedAssociationTable',
        sa.Column('left_id', sa.Integer(), nullable=False),
        sa.Column('right_id', sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint('left_id', 'right_id'),
        sa.ForeignKeyConstraint(['left_id'], ['libed.id']),
        sa.ForeignKeyConstraint(['right_id'], ['classdistribution.id']),
        if_not_exists=True,
    )


def downgrade() -> None:
    # The tables predate Alembic in every existing database, so a downgrade to base keeps them and their grades.
    pass
