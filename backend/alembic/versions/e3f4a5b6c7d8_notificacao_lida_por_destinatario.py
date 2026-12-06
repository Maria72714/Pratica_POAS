"""notificacao: lida por destinatario

Revision ID: e3f4a5b6c7d8
Revises: e2f3a4b5c6d7, c4d5e6f7a8b9
Create Date: 2026-12-05 00:00:00.000000

O estado de leitura deixa de ser global (tabela ``notificacoes``) e passa a ser
por destinatário (tabela associativa ``usuario_notificacoes``). Assim, quando um
usuário marca uma notificação como lida, isso não afeta os demais que receberam
a mesma notificação (ex.: todos os mediadores).

A árvore de migrações tinha duas heads (``e2f3a4b5c6d7`` e ``c4d5e6f7a8b9``);
esta revisão também as unifica em um único ponto final.

É idempotente: verifica a existência das colunas antes de cada operação.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e3f4a5b6c7d8"
down_revision: Union[str, Sequence[str], None] = ("e2f3a4b5c6d7", "c4d5e6f7a8b9")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _colunas(conn, tabela: str) -> set[str]:
    insp = sa.inspect(conn)
    if tabela not in insp.get_table_names():
        return set()
    return {c["name"] for c in insp.get_columns(tabela)}


def upgrade() -> None:
    conn = op.get_bind()

    cols_link = _colunas(conn, "usuario_notificacoes")
    if "lida" not in cols_link:
        op.add_column(
            "usuario_notificacoes",
            sa.Column("lida", sa.Boolean(), nullable=False, server_default=sa.false()),
        )
    if "lido_em" not in cols_link:
        op.add_column(
            "usuario_notificacoes",
            sa.Column("lido_em", sa.DateTime(), nullable=True),
        )

    # Migra o estado atual apenas se a coluna global ainda existir (em bancos
    # novos, criados já com o schema atualizado, ela não existe).
    cols_notif = _colunas(conn, "notificacoes")
    if "lida" in cols_notif:
        conn.execute(
            sa.text(
                "UPDATE usuario_notificacoes SET lida = COALESCE("
                "(SELECT n.lida FROM notificacoes n "
                "WHERE n.id = usuario_notificacoes.notificacao_id), FALSE)"
            )
        )

    if "lido_em" in cols_notif:
        op.drop_column("notificacoes", "lido_em")
    if "lida" in cols_notif:
        op.drop_column("notificacoes", "lida")


def downgrade() -> None:
    conn = op.get_bind()

    cols_notif = _colunas(conn, "notificacoes")
    if "lida" not in cols_notif:
        op.add_column(
            "notificacoes",
            sa.Column("lida", sa.Boolean(), nullable=False, server_default=sa.false()),
        )
    if "lido_em" not in cols_notif:
        op.add_column(
            "notificacoes",
            sa.Column("lido_em", sa.DateTime(), nullable=True),
        )

    cols_link = _colunas(conn, "usuario_notificacoes")
    if "lido_em" in cols_link:
        op.drop_column("usuario_notificacoes", "lido_em")
    if "lida" in cols_link:
        op.drop_column("usuario_notificacoes", "lida")
