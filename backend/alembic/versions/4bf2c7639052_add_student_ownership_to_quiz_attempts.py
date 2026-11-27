
"""add student ownership to quiz attempts

Revision ID: 4bf2c7639052
Revises: e0cba38d209d
Create Date: 2026-11-23 19:32:15.825862
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "4bf2c7639052"
down_revision: Union[str, Sequence[str], None] = "e0cba38d209d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "quiz_attempts",
        sa.Column(
            "student_id",
            sa.String(length=36),
            nullable=True,
        ),
    )

    op.create_index(
        "ix_quiz_attempts_student_id",
        "quiz_attempts",
        ["student_id"],
        unique=False,
    )

    op.create_foreign_key(
        "fk_quiz_attempts_student_id_students",
        "quiz_attempts",
        "students",
        ["student_id"],
        ["id"],
        ondelete="CASCADE",
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_quiz_attempts_student_id_students",
        "quiz_attempts",
        type_="foreignkey",
    )

    op.drop_index(
        "ix_quiz_attempts_student_id",
        table_name="quiz_attempts",
    )

    op.drop_column(
        "quiz_attempts",
        "student_id",
    )
