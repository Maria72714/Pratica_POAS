from typing import Annotated, List, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from data.cursos import CURSOS, get_curso
from data.turmas import get_turma, get_turmas
from datetime import date

from deps.auth import AuthUser, assert_self_or_roles, get_current_user
from deps.deps import SessionDep
from services.professor_service import ProfessorService

router = APIRouter(prefix="/professores", tags=["Professores"])


class VinculoTurmaInput(BaseModel):
    turma_id: str
    disciplinas: List[str]


class ComplementarPerfilProfessorInput(BaseModel):
    vinculos: List[VinculoTurmaInput]
    disciplinas: Optional[List[str]] = None
    turmas: Optional[List[str]] = None
    departamento: Optional[str] = None
    biografia: Optional[str] = None


class HorarioProfessorInput(BaseModel):
    dia_semana: str
    hora_inicio: str
    hora_fim: str
    local: Optional[str] = "Sala de Professores"
    modalidade: Optional[str] = "Presencial"
    disciplina: Optional[str] = "Todas as disciplinas"


# ---------------------------------------------------------------------------
# Endpoints sem sessão no banco (dados estáticos do catálogo)
# ---------------------------------------------------------------------------

@router.get("/dados-complementares")
def obter_dados_complementares():
    """Catálogo de cursos, disciplinas e turmas para o formulário do professor."""
    disciplinas_set = set()
    cursos_resumidos = []
    for curso in CURSOS:
        curso_disciplinas = set()
        for ano in curso.get("anos", []):
            for d in ano.get("disciplinas", []):
                disciplinas_set.add(d)
                curso_disciplinas.add(d)
        cursos_resumidos.append({
            "id": curso["id"],
            "nome": curso["nome"],
            "disciplinas": sorted(list(curso_disciplinas)),
        })
    return {
        "cursos": cursos_resumidos,
        "todas_disciplinas": sorted(list(disciplinas_set)),
        "turmas": get_turmas(),
    }


@router.get("/disciplinas-da-turma/{turma_id:path}")
def disciplinas_da_turma(turma_id: str):
    """Retorna todas as disciplinas do curso da turma agrupadas por ano."""
    from fastapi import HTTPException

    turma = get_turma(turma_id)
    if not turma:
        raise HTTPException(status_code=404, detail=f"Turma '{turma_id}' não encontrada.")
    curso = get_curso(turma["curso_id"])
    if not curso:
        raise HTTPException(status_code=404, detail=f"Curso '{turma['curso_id']}' não encontrado.")

    ano_atual = date.today().year
    posicao = ano_atual - turma["ano_ingresso"] + 1
    anos_letivos = ["1º Ano", "2º Ano", "3º Ano", "4º Ano"]
    ano_letivo_label = anos_letivos[min(posicao, len(anos_letivos)) - 1] if posicao >= 1 else anos_letivos[0]

    todas_flat = []
    disciplinas_por_ano = []
    for ano_data in curso["anos"]:
        todas_flat.extend(ano_data["disciplinas"])
        disciplinas_por_ano.append({
            "ano": ano_data["ano"],
            "disciplinas": ano_data["disciplinas"],
            "is_ano_atual": ano_data["ano"] == ano_letivo_label,
        })

    return {
        "turma_id": turma_id,
        "turma_nome": turma["nome"],
        "curso_id": turma["curso_id"],
        "curso_nome": turma["curso_nome"],
        "ano_letivo_atual": ano_letivo_label,
        "disciplinas_por_ano": disciplinas_por_ano,
        "todas_disciplinas": sorted(list(set(todas_flat))),
    }


# ---------------------------------------------------------------------------
# Perfil
# ---------------------------------------------------------------------------

@router.get("/perfil/{matricula_ou_id}")
def obter_perfil_professor(
    matricula_ou_id: str,
    session: SessionDep,
    current_user: Annotated[AuthUser, Depends(get_current_user)] = None,
):
    assert_self_or_roles(current_user, matricula_ou_id, "admin")
    return ProfessorService(session).obter_perfil(matricula_ou_id)


@router.post("/perfil/{matricula_ou_id}")
def complementar_perfil_professor(
    matricula_ou_id: str,
    payload: ComplementarPerfilProfessorInput,
    session: SessionDep,
    current_user: Annotated[AuthUser, Depends(get_current_user)] = None,
):
    assert_self_or_roles(current_user, matricula_ou_id, "admin")
    return ProfessorService(session).complementar_perfil(matricula_ou_id, payload.vinculos)


# ---------------------------------------------------------------------------
# Sincronização SUAP
# ---------------------------------------------------------------------------

@router.post("/sincronizar-suap")
async def sincronizar_disciplinas_suap(
    current_user: Annotated[AuthUser, Depends(get_current_user)],
    session: SessionDep,
):
    return await ProfessorService(session).sincronizar_suap(current_user.id)


# ---------------------------------------------------------------------------
# Horários de atendimento
# ---------------------------------------------------------------------------

@router.get("/{matricula_ou_id}/horarios")
def listar_horarios_professor(
    matricula_ou_id: str,
    session: SessionDep,
    current_user: Annotated[AuthUser, Depends(get_current_user)] = None,
):
    assert_self_or_roles(current_user, matricula_ou_id, "admin")
    return ProfessorService(session).listar_horarios(matricula_ou_id)


@router.post("/{matricula_ou_id}/horarios")
def adicionar_horario_professor(
    matricula_ou_id: str,
    dados: HorarioProfessorInput,
    session: SessionDep,
    current_user: Annotated[AuthUser, Depends(get_current_user)] = None,
):
    assert_self_or_roles(current_user, matricula_ou_id, "admin")
    return ProfessorService(session).adicionar_horario(
        matricula_ou_id=matricula_ou_id,
        dia_semana=dados.dia_semana,
        hora_inicio=dados.hora_inicio,
        hora_fim=dados.hora_fim,
        local=dados.local,
        modalidade=dados.modalidade,
        disciplina=dados.disciplina,
    )


@router.delete("/{matricula_ou_id}/horarios/{horario_id}")
def remover_horario_professor(
    matricula_ou_id: str,
    horario_id: int,
    session: SessionDep,
    current_user: Annotated[AuthUser, Depends(get_current_user)] = None,
):
    assert_self_or_roles(current_user, matricula_ou_id, "admin")
    return ProfessorService(session).remover_horario(matricula_ou_id, horario_id)


@router.patch("/{matricula_ou_id}/horarios/{horario_id}/toggle")
def alternar_horario_professor(
    matricula_ou_id: str,
    horario_id: int,
    session: SessionDep,
    current_user: Annotated[AuthUser, Depends(get_current_user)] = None,
):
    assert_self_or_roles(current_user, matricula_ou_id, "admin")
    return ProfessorService(session).alternar_horario(matricula_ou_id, horario_id)
