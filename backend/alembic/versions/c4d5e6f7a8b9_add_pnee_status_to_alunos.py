"""add pnee status to alunos

Revision ID: c4d5e6f7a8b9
Revises: f9a1b2c3d4e5
Create Date: 2026-12-04 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "c4d5e6f7a8b9"
down_revision: Union[str, Sequence[str], None] = "f9a1b2c3d4e5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "alunos",
        sa.Column("pnee_status", sa.String(length=20), server_default="none", nullable=False),
    )
    op.execute(
        "UPDATE alunos SET pnee_status = 'approved' "
        "WHERE necessidades_especiais = TRUE"
    )
    op.execute(
        "UPDATE alunos SET pnee_status = 'pending' "
        "WHERE necessidades_especiais = FALSE AND laudo_path IS NOT NULL"
    )


def downgrade() -> None:
    op.drop_column("alunos", "pnee_status")
