"""
NotificacaoRouteService — lógica de acesso ao banco para as rotas de notificações.
Separa o acesso a dados das rotas em routes/notificacoes.py.

Nota de nomenclatura: o arquivo foi nomeado notificacao_service_routes.py para não
conflitar com services/notification_service.py (dispatch de notificações automáticas).
"""
from datetime import datetime

from fastapi import HTTPException
from sqlmodel import select

from models.associativas.usuario_notificacao import UsuarioNotificacao
from models.notificacao import Notificacao
from models.users.user import Usuario


class NotificacaoRouteService:
    def __init__(self, session):
        self.session = session

    def _get_usuario(self, matricula_ou_id: str) -> Usuario:
        db_user = None
        if matricula_ou_id.isdigit():
            db_user = self.session.exec(
                select(Usuario).where(Usuario.id == int(matricula_ou_id))
            ).first()
        if not db_user:
            db_user = self.session.exec(
                select(Usuario).where(Usuario.matricula == matricula_ou_id)
            ).first()
        if not db_user:
            raise HTTPException(status_code=404, detail="Usuário não encontrado.")
        return db_user

    def listar(self, matricula_ou_id: str) -> list:
        db_user = self._get_usuario(matricula_ou_id)

        vinculos = self.session.exec(
            select(UsuarioNotificacao).where(UsuarioNotificacao.usuario_id == db_user.id)
        ).all()
        if not vinculos:
            return []
        ids_notificacoes = [v.notificacao_id for v in vinculos if v.notificacao_id]
        if not ids_notificacoes:
            return []
        notificacoes = {
            n.id: n
            for n in self.session.exec(
                select(Notificacao).where(Notificacao.id.in_(ids_notificacoes))
            ).all()
        }

        pares = [
            (v, notificacoes[v.notificacao_id])
            for v in vinculos
            if v.notificacao_id in notificacoes
        ]
        pares.sort(key=lambda par: par[1].criado_em or datetime.min, reverse=True)

        return [
            {
                "id": n.id,
                "titulo": n.titulo,
                "mensagem": n.mensagem,
                "link_destino": n.link_destino,
                "lida": vinculo.lida,
                "criado_em": n.criado_em.isoformat() if n.criado_em else None,
                "lido_em": vinculo.lido_em.isoformat() if vinculo.lido_em else None,
            }
            for vinculo, n in pares
        ]

    def criar(
        self,
        titulo: str,
        mensagem: str,
        usuario_id: int | None = None,
        matricula: str | None = None,
        link_destino: str | None = None,
    ) -> dict:
        db_user = None
        if usuario_id:
            db_user = self.session.exec(
                select(Usuario).where(Usuario.id == usuario_id)
            ).first()
        elif matricula:
            db_user = self.session.exec(
                select(Usuario).where(Usuario.matricula == matricula)
            ).first()
        if not db_user:
            raise HTTPException(status_code=404, detail="Usuário destinatário não encontrado.")

        notif = Notificacao(
            titulo=titulo.strip(),
            mensagem=mensagem.strip(),
            link_destino=(link_destino.strip() if link_destino else None),
        )
        self.session.add(notif)
        self.session.commit()
        self.session.refresh(notif)

        self.session.add(UsuarioNotificacao(usuario_id=db_user.id, notificacao_id=notif.id))
        self.session.commit()
        return {"message": "Notificação criada com sucesso.", "notificacao_id": notif.id, "usuario_id": db_user.id}

    def marcar_como_lida(self, notificacao_id: int, usuario_id: int) -> dict:
        vinculo = self.session.exec(
            select(UsuarioNotificacao)
            .where(UsuarioNotificacao.notificacao_id == notificacao_id)
            .where(UsuarioNotificacao.usuario_id == usuario_id)
        ).first()
        if not vinculo:
            if not self.session.get(Notificacao, notificacao_id):
                raise HTTPException(status_code=404, detail="Notificação não encontrada.")
            raise HTTPException(status_code=403, detail="Acesso negado a esta notificação.")

        if not vinculo.lida:
            vinculo.lida = True
            vinculo.lido_em = datetime.now()
            self.session.add(vinculo)
            self.session.commit()
        return {"message": "Notificação marcada como lida.", "id": notificacao_id, "lida": True}

    def marcar_todas_como_lidas(self, matricula_ou_id: str) -> dict:
        db_user = self._get_usuario(matricula_ou_id)
        vinculos = self.session.exec(
            select(UsuarioNotificacao).where(UsuarioNotificacao.usuario_id == db_user.id)
        ).all()
        agora = datetime.now()
        for vinculo in vinculos:
            if not vinculo.lida:
                vinculo.lida = True
                vinculo.lido_em = agora
                self.session.add(vinculo)
        self.session.commit()
        return {"message": "Todas as notificações do usuário foram marcadas como lidas."}

    def deletar(self, notificacao_id: int, usuario_id: int) -> dict:
        vinculo = self.session.exec(
            select(UsuarioNotificacao)
            .where(UsuarioNotificacao.notificacao_id == notificacao_id)
            .where(UsuarioNotificacao.usuario_id == usuario_id)
        ).first()
        if not vinculo:
            if not self.session.get(Notificacao, notificacao_id):
                raise HTTPException(status_code=404, detail="Notificação não encontrada.")
            raise HTTPException(status_code=403, detail="Acesso negado a esta notificação.")

        self.session.delete(vinculo)
        self.session.commit()

        # Remove a notificação compartilhada quando ninguém mais a possui.
        outro = self.session.exec(
            select(UsuarioNotificacao).where(UsuarioNotificacao.notificacao_id == notificacao_id)
        ).first()
        if not outro:
            notif = self.session.get(Notificacao, notificacao_id)
            if notif:
                self.session.delete(notif)
                self.session.commit()
        return {"message": "Notificação excluída com sucesso."}
