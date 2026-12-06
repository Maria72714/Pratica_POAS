import logging
import os
from datetime import date
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlmodel import select

from deps.auth import AuthUser, create_access_token, require_roles
from deps.auth_middleware import revoke_token
from deps.deps import SessionDep
from models.users.aluno import Aluno
from models.users.professor import Professor
from models.users.user import Usuario
from models.users.mediador import Mediador
from services.suap_token_store import remover_token, salvar_token
from services.usuario_service import UsuarioService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["Autenticação"])

# ---------------------------------------------------------------------------
# Helpers — detecção de necessidades especiais via perfil SUAP
# ---------------------------------------------------------------------------

def _to_bool(value) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(value)
    if isinstance(value, str):
        v = value.strip().lower()
        if v in {"1", "true", "verdadeiro", "sim", "s", "yes", "y", "ativo", "habilitado"}:
            return True
        if v in {"0", "false", "falso", "nao", "n", "no", "não", "inativo", "desabilitado", ""}:
            return False
        if any(t in v for t in ["pne", "pessoa com", "pcd", "deficien", "necessidade educacional", "necessidade especial"]):
            return True
    if isinstance(value, (list, tuple, set, dict)):
        return bool(value)
    return False


def _detect_special_needs(profile: dict) -> bool:
    if not isinstance(profile, dict):
        return False
    keys = [
        "necessidades_especiais", "necessidades_educacionais_especiais", "pnee", "pne",
        "tem_pnee", "tem_necessidade_especial", "possui_necessidade_especial",
        "necessidade_especial", "pcd", "pessoa_com_deficiencia",
        "pessoa_com_deficiencia_ou_necessidade_especial", "deficiencia", "tem_deficiencia",
        "tipo_deficiencia", "tipo_necessidade", "aluno_pnee", "is_pnee",
    ]
    for key in keys:
        if key in profile:
            return _to_bool(profile.get(key))
    for value in profile.values():
        if isinstance(value, str) and any(
            t in value.lower()
            for t in ["pne", "pessoa com", "pcd", "deficien", "necessidade educacional", "necessidade especial"]
        ):
            return True
    return False


# ---------------------------------------------------------------------------
# Modelos de entrada
# ---------------------------------------------------------------------------

class LoginInput(BaseModel):
    matricula: str
    senha: str


class AuthCode(BaseModel):
    code: str


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.post("/login")
def login_local(payload: LoginInput, session: SessionDep):
    return UsuarioService(session).autenticar_local(payload)


@router.post("/logout")
def logout(
    request: Request,
    current_user: AuthUser = Depends(require_roles("aluno", "professor", "mediador", "admin")),
):
    auth_header = request.headers.get("Authorization", "")
    if auth_header.lower().startswith("bearer "):
        revoke_token(auth_header.split(" ", 1)[1].strip())
    remover_token(current_user.id)
    return {"message": "Logout realizado com sucesso"}


@router.post("/auth/suap")
async def auth_suap(payload: AuthCode, session: SessionDep):
    """Troca o código OAuth2 do SUAP por um JWT local e cria/atualiza o usuário."""
    logger.info("Iniciando autenticação SUAP")

    CLIENT_ID = os.getenv("CLIENT_ID")
    CLIENT_SECRET = os.getenv("CLIENT_SECRET")
    REDIRECT_URI = os.getenv("REDIRECT_URI")
    SUAP_TOKEN_URL = os.getenv("SUAP_TOKEN_URL")
    SUAP_PROFILE_URL = os.getenv("SUAP_PROFILE_URL")

    async with httpx.AsyncClient() as client:
        token_response = await client.post(
            SUAP_TOKEN_URL,
            data={
                "grant_type": "authorization_code",
                "code": payload.code,
                "client_id": CLIENT_ID,
                "client_secret": CLIENT_SECRET,
                "redirect_uri": REDIRECT_URI,
            },
        )
        if token_response.status_code != 200:
            logger.warning(f"Falha ao obter token SUAP: {token_response.status_code}")
            raise HTTPException(status_code=400, detail="Falha ao obter token do SUAP")

        token_data = token_response.json()
        access_token = token_data.get("access_token")
        if not access_token:
            raise HTTPException(status_code=400, detail="Token inválido do SUAP")

        suap_api = "https://suap.ifrn.edu.br/api"
        suap_eu = os.getenv("SUAP_RH_EU") or f"{suap_api}/rh/eu/"
        suap_perfil = SUAP_PROFILE_URL or f"{suap_api}/rh/meus-dados/"

        profile_response = None
        last_error = None
        for url_candidata in [suap_eu, suap_perfil]:
            for scheme in ("Bearer", "JWT"):
                try:
                    r = await client.get(
                        url_candidata.rstrip("/"),
                        headers={"Authorization": f"{scheme} {access_token}"},
                        timeout=5.0,
                        follow_redirects=True,
                    )
                    if r.status_code == 200:
                        profile_response = r
                        break
                    last_error = f"Status {r.status_code}: {r.text[:200]}"
                except Exception as e:
                    last_error = str(e)
            if profile_response:
                break

        if not profile_response:
            raise HTTPException(status_code=400, detail="Falha ao buscar perfil do SUAP")

        perfil = profile_response.json()

    vinculo_obj = perfil.get("vinculo") or {}
    nome = perfil.get("nome_usual") or perfil.get("nome") or vinculo_obj.get("nome")
    nome_completo = vinculo_obj.get("nome") or perfil.get("nome_registro") or nome
    matricula = (
        perfil.get("matricula")
        or vinculo_obj.get("matricula")
        or perfil.get("identificacao")
    )
    email = (
        perfil.get("email_academico")
        or perfil.get("email_institucional")
        or perfil.get("email_preferencial")
        or perfil.get("email")
        or f"{matricula}@academico.ifrn.edu.br"
    )
    tipo_vinculo = perfil.get("tipo_vinculo") or perfil.get("tipo_usuario")
    foto = (
        perfil.get("url_foto_75x100")
        or perfil.get("foto")
        or perfil.get("url_foto")
    )
    if foto and foto.startswith("/"):
        foto = f"https://suap.ifrn.edu.br{foto}"

    campus = vinculo_obj.get("campus") or perfil.get("campus")
    curso_suap = vinculo_obj.get("curso") or perfil.get("curso")
    situacao = vinculo_obj.get("situacao") or perfil.get("situacao")
    necessidades_especiais = _detect_special_needs(perfil)

    if not matricula:
        raise HTTPException(status_code=400, detail="Matrícula não encontrada no perfil do SUAP")

    db_user = session.exec(select(Usuario).where(Usuario.matricula == matricula)).first()
    vinculo_lower = (tipo_vinculo or "").lower()
    is_aluno = "aluno" in vinculo_lower
    is_professor = not is_aluno and any(x in vinculo_lower for x in ["professor", "servidor", "docente"])

    logger.info(f"Login SUAP: matricula={matricula}, tipo_vinculo={tipo_vinculo}, is_aluno={is_aluno}")

    # Dados acadêmicos do aluno via SUAP
    if is_aluno:
        try:
            async with httpx.AsyncClient() as acad_client:
                r_acad = await acad_client.get(
                    "https://suap.ifrn.edu.br/api/ensino/meus-dados-aluno/",
                    headers={"Authorization": f"Bearer {access_token}"},
                    timeout=8.0,
                    follow_redirects=True,
                )
                if r_acad.status_code == 200:
                    dados_acad = r_acad.json()
                    if isinstance(dados_acad, dict):
                        curso_suap = curso_suap or dados_acad.get("curso")
                        situacao = situacao or dados_acad.get("situacao")
        except Exception as e_acad:
            logger.debug(f"Dados acadêmicos indisponíveis: {e_acad}")

    # Cria ou atualiza usuário no banco
    if not db_user:
        db_user = Usuario(nome=nome_completo or nome, email=email, matricula=matricula, senha="auth_suap")
        session.add(db_user)
        session.commit()
        session.refresh(db_user)
        if is_aluno:
            session.add(Aluno(id=db_user.id, perfil_completo=False, necessidades_especiais=necessidades_especiais))
        elif is_professor:
            session.add(Professor(id=db_user.id))
        session.commit()
    else:
        if is_aluno:
            if not session.exec(select(Aluno).where(Aluno.id == db_user.id)).first():
                session.add(Aluno(id=db_user.id, perfil_completo=False, necessidades_especiais=necessidades_especiais))
                session.commit()
        elif is_professor:
            if not session.exec(select(Professor).where(Professor.id == db_user.id)).first():
                session.add(Professor(id=db_user.id))
                session.commit()

    salvar_token(db_user.id, access_token, token_data.get("refresh_token"), token_data.get("expires_in"))

    # Sincroniza diários do professor
    if is_professor:
        try:
            from services.suap_disciplinas_service import sincronizar_diarios_professor
            await sincronizar_diarios_professor(session, db_user.id, access_token)
        except Exception as e_diarios:
            session.rollback()
            logger.warning(f"Não foi possível sincronizar diários: {e_diarios}")

    # Sincroniza boletim do aluno
    disciplinas_suap_aluno: list[str] = []
    if is_aluno:
        try:
            from services.suap_disciplinas_service import sincronizar_disciplinas_aluno
            disciplinas_suap_aluno = await sincronizar_disciplinas_aluno(
                session, access_token, date.today().year, aluno_id=db_user.id
            )
        except Exception as e_bol:
            session.rollback()
            logger.warning(f"Não foi possível buscar boletim do aluno: {e_bol}")

    # Monta resposta de perfil
    aluno = session.exec(select(Aluno).where(Aluno.id == db_user.id)).first()
    turma_id = turma_nome = turma_codigo = turno = turno_label = None
    curso_id = curso_nome = ano_letivo = None
    perfil_completo = True

    if aluno:
        from data.cursos import get_curso
        from data.turmas import get_turma as _get_turma
        from data.turmas import ano_letivo_da_turma as _ano_letivo_da_turma
        from data.turmas import resolver_turma_suap

        turma_id = aluno.turma_id
        curso_id = aluno.curso_id
        ano_letivo = aluno.ano_letivo

        if not turma_id and curso_suap:
            turma_suap = resolver_turma_suap(matricula, curso_suap, vinculo_obj.get("turno"))
            if turma_suap:
                turma_id = turma_suap["id"]
                aluno.turma_id = turma_id
                aluno.curso_id = turma_suap["curso_id"]
                aluno.ano_letivo = _ano_letivo_da_turma(turma_id)
                session.add(aluno)
                session.commit()
                curso_id = aluno.curso_id
                ano_letivo = aluno.ano_letivo

        perfil_completo = bool(aluno.perfil_completo)

        if necessidades_especiais and aluno.pnee_status == "none":
            aluno.pnee_status = "pending"
            session.add(aluno)
            session.commit()

        necessidades_especiais = bool(aluno.necessidades_especiais)

        turma = _get_turma(turma_id) if turma_id else None
        if turma:
            turma_nome = turma["nome"]
            turma_codigo = turma["codigo"]
            turno = turma["turno"]
            turno_label = turma["turno_label"]
            curso_id = turma["curso_id"]

        ano_letivo = _ano_letivo_da_turma(turma_id) if turma_id else aluno.ano_letivo
        curso = get_curso(curso_id) if curso_id else None
        curso_nome = (curso["nome"] if curso else None) or curso_suap
        if not turma_id:
            turno_label = turno_label or vinculo_obj.get("turno")

        if foto and not aluno.foto_suap:
            aluno.foto_suap = foto
            session.add(aluno)
            session.commit()

    from data.cursos import get_disciplinas as _get_disciplinas
    from repositories.usuario_repository import UsuarioRepository

    disciplinas = disciplinas_suap_aluno or (
        _get_disciplinas(curso_id, ano_letivo) if curso_id and ano_letivo else []
    )
    foto_resposta = foto or (aluno.foto_suap if aluno else None)
    role = "aluno" if is_aluno else UsuarioRepository(session).get_tipo_usuario(db_user.id)
    token = create_access_token(db_user, role)

    return {
        "id": db_user.id,
        "nome": nome,
        "nome_completo": nome_completo,
        "matricula": matricula,
        "email": db_user.email,
        "tipo_vinculo": tipo_vinculo,
        "foto": foto_resposta,
        "is_aluno": is_aluno,
        "perfil_completo": perfil_completo if is_aluno else True,
        "turma_id": turma_id,
        "turma_nome": turma_nome,
        "turma_codigo": turma_codigo,
        "turno": turno,
        "turno_label": turno_label,
        "curso_id": curso_id,
        "curso_nome": curso_nome,
        "ano_letivo": ano_letivo,
        "campus": campus,
        "situacao": situacao,
        "necessidades_especiais": necessidades_especiais,
        "pnee_status": aluno.pnee_status if aluno else "none",
        "tipo_necessidade": aluno.tipo_necessidade if aluno else None,
        "disciplinas": disciplinas,
        "access_token": token,
        "token_type": "bearer",
        "tipo_usuario": role,
        "curso_suap": curso_suap,
    }
