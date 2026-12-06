from datetime import datetime
from sqlmodel import SQLModel, Field


class UsuarioNotificacao(SQLModel, table=True):
    __tablename__ = 'usuario_notificacoes'
    usuario_id: int | None = Field(primary_key=True, default=None, foreign_key='usuarios.id', ondelete='CASCADE')
    notificacao_id: int | None = Field(primary_key=True, default=None, foreign_key='notificacoes.id', ondelete='CASCADE')
    # O estado de leitura é por destinatário: cada usuário controla o seu próprio
    # "lida", sem afetar os demais que receberam a mesma notificação.
    lida: bool = Field(default=False)
    lido_em: datetime | None = Field(default=None)
