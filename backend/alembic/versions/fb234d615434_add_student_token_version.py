
"""add student token version

Revision ID: fb234d615434
Revises: f95bbb4574b4
Create Date: 2026-11-24 00:13:15.138304

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "fb234d615434"
down_revision: Union[str, Sequence[str], None] = "f95bbb4574b4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    op.add_column(
        "students",
        sa.Column(
            "token_version",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
    )

    op.alter_column(
        "students",
        "token_version",
        server_default=None,
    )

def downgrade() -> None:
    op.drop_column("students", "token_version")