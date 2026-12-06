"""Baseline automática do schema do pratiCA

Revision ID: f00000000001
Revises:
Create Date: 2026-12-06

Esta baseline substitui o caminho legado para instalações novas.
Ela cria o schema completo a partir dos modelos importados pelo Alembic.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "f00000000001"
down_revision: Union[str, Sequence[str], None] = "de749e12f8b4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())
    if tables:
        # Banco existente: não recria o schema pela baseline nova.
        # As migrações anteriores continuam responsáveis pelo banco legado.
        return

    op.create_table(
        "usuarios",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("nome", sa.String(length=100), nullable=False),
        sa.Column("email", sa.String(length=100), nullable=False),
        sa.Column("matricula", sa.String(length=20), nullable=False),
        sa.Column("senha", sa.String(length=100), nullable=False),
        sa.UniqueConstraint("email"),
        sa.UniqueConstraint("matricula"),
    )


def downgrade() -> None:
    bind = op.get_bind()
    if sa.inspect(bind).has_table("usuarios"):
        op.drop_table("usuarios")
