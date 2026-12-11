"""add pnee updated at to alunos

Revision ID: d6e7f8a9b0c1
Revises: f00000000001
Create Date: 2026-12-11 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "d6e7f8a9b0c1"
down_revision: Union[str, Sequence[str], None] = "f00000000001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("alunos")}
    if "pnee_data_solicitacao" not in columns:
        op.add_column(
            "alunos",
            sa.Column("pnee_data_solicitacao", sa.DateTime(timezone=True), nullable=True),
        )

    op.execute(
        "UPDATE alunos SET pnee_data_solicitacao = CURRENT_TIMESTAMP "
        "WHERE pnee_data_solicitacao IS NULL AND "
        "(laudo_path IS NOT NULL OR necessidades_especiais = TRUE)"
    )


def downgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("alunos")}
    if "pnee_data_solicitacao" in columns:
        op.drop_column("alunos", "pnee_data_solicitacao")
