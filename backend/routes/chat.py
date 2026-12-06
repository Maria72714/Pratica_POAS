from datetime import datetime
from typing import Annotated, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from deps.auth import AuthUser, get_current_user
from deps.deps import SessionDep
from services.chat_service import ChatService

router = APIRouter(prefix="/chat", tags=["Chat"])


class MensagemInput(BaseModel):
    atendimento_id: int
    # Mantido apenas por compatibilidade; o autor é sempre derivado do token.
    autor_id: Optional[int | str] = None
    mensagem: str


class MensagemResponse(BaseModel):
    id: int
    atendimento_id: int
    autor_id: int
    autor_nome: str
    autor_role: str = "aluno"
    mensagem: str
    criado_em: datetime
    lida: bool


@router.get("/usuario-id/{identificador}")
def obter_usuario_id(identificador: str, session: SessionDep):
    """Resolve o ID numérico do usuário a partir da matrícula ou ID em string."""
    return ChatService(session).resolver_usuario_por_identificador(identificador)


@router.post("/", response_model=MensagemResponse)
def enviar_mensagem(
    dados: MensagemInput,
    session: SessionDep,
    current_user: Annotated[AuthUser, Depends(get_current_user)],
):
    return ChatService(session).enviar_mensagem(
        atendimento_id=dados.atendimento_id,
        autor_id=current_user.id,
        mensagem=dados.mensagem,
    )


@router.get("/{atendimento_id}", response_model=list[MensagemResponse])
def listar_mensagens(atendimento_id: int, session: SessionDep):
    return ChatService(session).listar_mensagens(atendimento_id)


@router.patch("/{atendimento_id}/lidas")
def marcar_como_lidas(
    atendimento_id: int,
    session: SessionDep,
    current_user: Annotated[AuthUser, Depends(get_current_user)],
    leitor_id: int | None = None,
):
    """Marca como lidas todas as mensagens do CA que não são do usuário autenticado."""
    return ChatService(session).marcar_como_lidas(atendimento_id, current_user.id)
