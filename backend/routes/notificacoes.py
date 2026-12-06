from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from deps.auth import AuthUser, assert_self_or_roles, get_current_user
from deps.deps import SessionDep
from services.notificacao_service_routes import NotificacaoRouteService
from utils.cache import cache_read

router = APIRouter(prefix="/notificacoes", tags=["Notificações"])


class CriarNotificacaoInput(BaseModel):
    usuario_id: int | None = None
    matricula: str | None = None
    titulo: str
    mensagem: str
    link_destino: str | None = None


@router.get("/{matricula_ou_id}")
@cache_read(ttl=20)
def listar_notificacoes(
    matricula_ou_id: str,
    session: SessionDep,
    current: Annotated[AuthUser, Depends(get_current_user)],
):
    assert_self_or_roles(current, matricula_ou_id, "admin")
    return NotificacaoRouteService(session).listar(matricula_ou_id)


@router.post("/")
def criar_notificacao(
    payload: CriarNotificacaoInput,
    session: SessionDep,
    current: Annotated[AuthUser, Depends(get_current_user)],
):
    if current.role not in {"admin", "professor", "mediador"}:
        raise HTTPException(status_code=403, detail="Permissão insuficiente.")
    return NotificacaoRouteService(session).criar(
        titulo=payload.titulo,
        mensagem=payload.mensagem,
        usuario_id=payload.usuario_id,
        matricula=payload.matricula,
        link_destino=payload.link_destino,
    )


@router.put("/{notificacao_id}/ler")
def marcar_como_lida(
    notificacao_id: int,
    session: SessionDep,
    current: Annotated[AuthUser, Depends(get_current_user)],
):
    return NotificacaoRouteService(session).marcar_como_lida(notificacao_id, current.id)


@router.put("/ler-todas/{matricula_ou_id}")
def marcar_todas_como_lidas(
    matricula_ou_id: str,
    session: SessionDep,
    current: Annotated[AuthUser, Depends(get_current_user)],
):
    assert_self_or_roles(current, matricula_ou_id, "admin")
    return NotificacaoRouteService(session).marcar_todas_como_lidas(matricula_ou_id)


@router.delete("/{notificacao_id}")
def deletar_notificacao(
    notificacao_id: int,
    session: SessionDep,
    current: Annotated[AuthUser, Depends(get_current_user)],
):
    return NotificacaoRouteService(session).deletar(notificacao_id, current.id)
