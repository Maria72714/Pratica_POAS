from sqlmodel import SQLModel, Field, Relationship
from typing import List, Optional, TYPE_CHECKING
from datetime import datetime

from models.associativas.aluno_atendimento import AlunoAtendimento

if TYPE_CHECKING:
    from models.users.user import Usuario
    from models.atendimento import Atendimento

class Aluno(SQLModel, table=True):
    __tablename__ = "alunos"

    id: int | None = Field(
        default=None,
        primary_key=True,
        foreign_key="usuarios.id",
        ondelete="CASCADE"
    )
    curso_id: Optional[str] = Field(default=None, max_length=50)
    ano_letivo: Optional[str] = Field(default=None, max_length=20)
    turma_id: Optional[str] = Field(default=None, max_length=60)
    necessidades_especiais: bool = Field(default=False)
    pnee_status: str = Field(default="none", max_length=20)
    tipo_necessidade: Optional[str] = Field(default=None, max_length=100)  # Ex: "Libras", "Braille", "TDA/TDAH", etc.
    perfil_completo: bool = Field(default=False)
    laudo_path: Optional[str] = Field(default=None, max_length=255)
    foto_suap: Optional[str] = Field(default=None, max_length=500)
    pnee_data_solicitacao: Optional[datetime] = Field(default=None)

    usuario: Optional["Usuario"] = Relationship(back_populates="aluno")

    atendimentos: List["Atendimento"] = Relationship(
        back_populates="alunos",
        link_model=AlunoAtendimento
    )