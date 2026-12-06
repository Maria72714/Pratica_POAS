"""
ChatService — acesso ao banco para mensagens de chat por atendimento.
As rotas em routes/chat.py delegam para este service.
"""
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlmodel import select

from models.atendimento import Atendimento
from models.chat_mensagem import ChatMensagem
from models.users.aluno import Aluno
from models.users.mediador import Mediador
from models.users.professor import Professor
from models.users.user import Usuario


def _utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


class ChatService:
    def __init__(self, session):
        self.session = session

    # ------------------------------------------------------------------
    # Helpers internos
    # ------------------------------------------------------------------

    def _carregar_autores(self, ids: set[int]) -> tuple[dict[int, str], dict[int, str]]:
        """Carrega em lote nome e papel de um conjunto de usuários."""
        if not ids:
            return {}, {}

        usuarios = {
            u.id: u
            for u in self.session.exec(select(Usuario).where(Usuario.id.in_(ids))).all()
        }
        alunos = set(self.session.exec(select(Aluno.id).where(Aluno.id.in_(ids))).all())
        professores = set(self.session.exec(select(Professor.id).where(Professor.id.in_(ids))).all())
        mediadores = set(self.session.exec(select(Mediador.id).where(Mediador.id.in_(ids))).all())

        nomes: dict[int, str] = {}
        roles: dict[int, str] = {}
        for uid in ids:
            u = usuarios.get(uid)
            nomes[uid] = u.nome if u else "Usuário desconhecido"
            if u and (u.matricula or "").lower() == "admin":
                roles[uid] = "admin"
            elif uid in alunos:
                roles[uid] = "aluno"
            elif uid in professores:
                roles[uid] = "professor"
            elif uid in mediadores:
                roles[uid] = "mediador"
            else:
                roles[uid] = "aluno"
        return nomes, roles

    def _get_atendimento(self, atendimento_id: int) -> Atendimento:
        atendimento = self.session.get(Atendimento, atendimento_id)
        if not atendimento:
            raise HTTPException(status_code=404, detail="Atendimento não encontrado")
        return atendimento

    def _serializar_mensagem(self, msg: ChatMensagem, nomes: dict, roles: dict) -> dict:
        return {
            "id": msg.id,
            "atendimento_id": msg.atendimento_id,
            "autor_id": msg.autor_id,
            "autor_nome": nomes.get(msg.autor_id, "Usuário desconhecido"),
            "autor_role": roles.get(msg.autor_id, "aluno"),
            "mensagem": msg.mensagem,
            "criado_em": _utc(msg.criado_em),
            "lida": msg.lida,
        }

    # ------------------------------------------------------------------
    # Operações públicas
    # ------------------------------------------------------------------

    def resolver_usuario_por_identificador(self, identificador: str) -> dict:
        usuario = None
        if identificador.isdigit():
            usuario = self.session.get(Usuario, int(identificador))
        if not usuario:
            usuario = self.session.exec(
                select(Usuario).where(Usuario.matricula == identificador.strip())
            ).first()
        if not usuario:
            raise HTTPException(status_code=404, detail="Usuário não encontrado")
        return {"id": usuario.id, "nome": usuario.nome, "matricula": usuario.matricula}

    def enviar_mensagem(self, atendimento_id: int, autor_id: int, mensagem: str) -> dict:
        self._get_atendimento(atendimento_id)

        usuario = self.session.get(Usuario, autor_id)
        if not usuario:
            raise HTTPException(status_code=404, detail="Usuário autor não encontrado")

        mensagem_limpa = (mensagem or "").strip()
        if not mensagem_limpa:
            raise HTTPException(status_code=400, detail="Mensagem não pode ser vazia.")

        msg = ChatMensagem(
            atendimento_id=atendimento_id,
            autor_id=usuario.id,
            mensagem=mensagem_limpa,
        )
        self.session.add(msg)
        self.session.commit()
        self.session.refresh(msg)

        _, roles = self._carregar_autores({usuario.id})
        return self._serializar_mensagem(msg, {usuario.id: usuario.nome}, roles)

    def listar_mensagens(self, atendimento_id: int) -> list[dict]:
        self._get_atendimento(atendimento_id)

        mensagens = self.session.exec(
            select(ChatMensagem)
            .where(ChatMensagem.atendimento_id == atendimento_id)
            .order_by(ChatMensagem.criado_em)
        ).all()

        nomes, roles = self._carregar_autores({m.autor_id for m in mensagens})
        return [self._serializar_mensagem(m, nomes, roles) for m in mensagens]

    def marcar_como_lidas(self, atendimento_id: int, leitor_id: int) -> dict:
        mensagens = self.session.exec(
            select(ChatMensagem).where(
                ChatMensagem.atendimento_id == atendimento_id,
                ChatMensagem.autor_id != leitor_id,
                ChatMensagem.lida == False,  # noqa: E712
            )
        ).all()
        for m in mensagens:
            m.lida = True
            self.session.add(m)
        self.session.commit()
        return {"marcadas": len(mensagens)}
