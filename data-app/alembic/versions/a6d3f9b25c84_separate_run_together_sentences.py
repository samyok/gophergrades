"""Separate sentences class descriptions run together

Revision ID: a6d3f9b25c84
Revises: a7d3c5e92f14
Create Date: 2026-12-30 01:00:00.000000

"""
import re

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a6d3f9b25c84'
down_revision = 'a7d3c5e92f14'
branch_labels = None
depends_on = None

classdistribution = sa.table(
    'classdistribution',
    sa.column('id', sa.Integer),
    sa.column('onestop_desc', sa.VARCHAR),
)

# Sentences stored with nothing after the full stop or question mark that ends the first one.
# Each is listed with the separator its class has in the catalog or Schedule Builder, or a space where they run it together too.
# Only listed phrases change, so abbreviations, URLs, decimals and course codes are never split.
RUN_TOGETHER_SENTENCES = {
    " ": (
        "1040.Students who", "3015?Congratulations", "3101.Team participation", "addiction.Credit for", "algorithms.Credit for", "category.Maximum credits",
        "class.English majors", "communities.The purpose", "competencies.IBH 6121", "concurrently.Credit will", "context.Impact of", "credit.Prerequisites",
        "Department.Students registering", "developments.For each", "healthy.This course", "ideas.Pre-req", "language.Prereqs", "practice.Taught utilizing",
        "problem.This is", "properties.Recommended prereq", "setting.This course", "society.To apply", "society?In particular", "society?Understanding that",
        "solutions.Prerequisites", "system.This course", "universe.This course",
    ),
    "\n": ("changes.The solutions", "impacts.Risk management"),
    "\n\n": (
        "7976.Prereq", "exams.This is", "nothing?In this", "resources.This is", "society?Indeed", "Steinem.To arrive", "them.Some of", "well.Specifically",
        "Zealand.An island",
    ),
}
SEPARATED_SENTENCES = {
    phrase: re.sub(r"(?<=[.?])", lambda _: separator, phrase, count=1)
    for separator, phrases in RUN_TOGETHER_SENTENCES.items()
    for phrase in phrases
}
RUN_TOGETHER_SENTENCE = re.compile(r"(?<!\w)(?:" + "|".join(map(re.escape, sorted(SEPARATED_SENTENCES, key=len, reverse=True))) + r")(?!\w)")


def separate_sentences(text: str) -> str:
    return RUN_TOGETHER_SENTENCE.sub(lambda phrase: SEPARATED_SENTENCES[phrase[0]], text)


def upgrade() -> None:
    connection = op.get_bind()

    classes = connection.execute(
        sa.select(classdistribution.c.id, classdistribution.c.onestop_desc).where(
            classdistribution.c.onestop_desc.is_not(None)
        )
    )
    for class_id, description in classes.fetchall():
        separated = separate_sentences(description)
        if separated != description:
            connection.execute(
                classdistribution.update().where(classdistribution.c.id == class_id).values(onestop_desc=separated)
            )


def downgrade() -> None:
    # A separated sentence is correct either way, so there is nothing to restore.
    pass
