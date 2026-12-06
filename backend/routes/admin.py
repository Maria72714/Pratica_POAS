import logging
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from deps.auth import AuthUser, require_roles
from deps.deps import SessionDep
from services.admin_service import AdminService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/admin", tags=["Admin"])

AdminUser = Annotated[AuthUser, Depends(require_roles("admin"))]


class TurmaInput(BaseModel):
    curso_id: Optional[int] = None
    ano: str = Field(min_length=4, max_length=4)
    turno: str = Field(min_length=1, max_length=50)
    codigo: Optional[str] = Field(default=None, max_length=10)


class SalaInput(BaseModel):
    nome: str = Field(min_length=1, max_length=100)


class MediadorRejeitar(BaseModel):
    motivo: Optional[str] = None


# ---------------------------------------------------------------------------
# Turmas
# ---------------------------------------------------------------------------

@router.get("/turmas")
def listar_turmas_admin(
    session: SessionDep,
    current_user: AdminUser,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
):
    return AdminService(session).listar_turmas(skip=skip, limit=limit)


@router.post("/turmas")
def criar_turma(payload: TurmaInput, session: SessionDep, current_user: AdminUser):
    return AdminService(session).criar_turma(
        curso_id=payload.curso_id, ano=payload.ano, turno=payload.turno, codigo=payload.codigo
    )


@router.put("/turmas/{turma_id}")
def atualizar_turma(turma_id: int, payload: TurmaInput, session: SessionDep, current_user: AdminUser):
    return AdminService(session).atualizar_turma(
        turma_id=turma_id, curso_id=payload.curso_id, ano=payload.ano, turno=payload.turno, codigo=payload.codigo
    )


@router.delete("/turmas/{turma_id}")
def remover_turma(turma_id: int, session: SessionDep, current_user: AdminUser):
    return AdminService(session).remover_turma(turma_id)


# ---------------------------------------------------------------------------
# Salas
# ---------------------------------------------------------------------------

@router.get("/salas")
def listar_salas_admin(session: SessionDep, current_user: AdminUser):
    return AdminService(session).listar_salas()


@router.post("/salas")
def criar_sala(payload: SalaInput, session: SessionDep, current_user: AdminUser):
    return AdminService(session).criar_sala(payload.nome)


@router.put("/salas/{sala_id}")
def atualizar_sala(sala_id: int, payload: SalaInput, session: SessionDep, current_user: AdminUser):
    return AdminService(session).atualizar_sala(sala_id, payload.nome)


@router.delete("/salas/{sala_id}")
def remover_sala(sala_id: int, session: SessionDep, current_user: AdminUser):
    return AdminService(session).remover_sala(sala_id)


# ---------------------------------------------------------------------------
# Usuários
# ---------------------------------------------------------------------------

@router.get("/usuarios")
def listar_usuarios(
    session: SessionDep,
    current_user: AdminUser,
    role: Optional[str] = Query(default=None),
    busca: Optional[str] = Query(default=None),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
):
    return AdminService(session).listar_usuarios(role=role, busca=busca, skip=skip, limit=limit)


# ---------------------------------------------------------------------------
# Mediadores
# ---------------------------------------------------------------------------

@router.get("/mediadores/pendentes")
def listar_mediadores_pendentes(session: SessionDep, current_user: AdminUser):
    return AdminService(session).listar_mediadores_pendentes()


@router.get("/mediadores")
def listar_mediadores_admin(session: SessionDep, current_user: AdminUser):
    return AdminService(session).listar_mediadores()


@router.post("/mediadores/{mediador_id}/aprovar")
def aprovar_mediador(mediador_id: int, session: SessionDep, current_user: AdminUser):
    return AdminService(session).aprovar_mediador(mediador_id)


@router.post("/mediadores/{mediador_id}/rejeitar")
def rejeitar_mediador(mediador_id: int, payload: MediadorRejeitar, session: SessionDep, current_user: AdminUser):
    return AdminService(session).rejeitar_mediador(mediador_id)
