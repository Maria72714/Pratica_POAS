"""create pets table

Revision ID: de749e12f8b4
Revises: e3f4a5b6c7d8
Create Date: 2026-12-05
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "de749e12f8b4"
down_revision: Union[str, Sequence[str], None] = "e3f4a5b6c7d8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if not inspector.has_table("pets"):
        op.create_table(
            "pets",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("nome", sa.String(), nullable=False),
            sa.Column("nome_usuario", sa.String(), nullable=False),
            sa.Column("imagem_url", sa.String(), nullable=False),
            sa.Column("aprovado", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.PrimaryKeyConstraint("id"),
        )

    indexes = {index["name"] for index in inspector.get_indexes("pets")}
    if "ix_pets_nome" not in indexes:
        op.create_index("ix_pets_nome", "pets", ["nome"], unique=False)
    if "ix_pets_aprovado" not in indexes:
        op.create_index("ix_pets_aprovado", "pets", ["aprovado"], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("pets"):
        return

    indexes = {index["name"] for index in inspector.get_indexes("pets")}
    if "ix_pets_aprovado" in indexes:
        op.drop_index("ix_pets_aprovado", table_name="pets")
    if "ix_pets_nome" in indexes:
        op.drop_index("ix_pets_nome", table_name="pets")
