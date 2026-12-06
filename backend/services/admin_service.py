"""
AdminService — toda a lógica de acesso ao banco para o painel administrativo.
As rotas em routes/admin.py delegam para este service, mantendo-se como
camada de roteamento pura (sem session.exec direto).
"""
import logging
from typing import Optional

from fastapi import HTTPException
from sqlmodel import select

from models.curso import Curso
from models.sala import Sala
from models.turma import Turma
from models.users.aluno import Aluno
from models.users.mediador import Mediador
from models.users.professor import Professor
from models.users.user import Usuario

logger = logging.getLogger(__name__)


class AdminService:
    def __init__(self, session):
        self.session = session

    # ------------------------------------------------------------------
    # Turmas
    # ------------------------------------------------------------------

    def listar_turmas(self, skip: int = 0, limit: int = 50) -> dict:
        turmas = self.session.exec(
            select(Turma)
            .order_by(Turma.ano.desc(), Turma.turno, Turma.codigo)
            .offset(skip)
            .limit(limit)
        ).all()
        total = self.session.exec(select(Turma)).all()
        return {
            "turmas": [
                {
                    "id": t.id,
                    "codigo": t.codigo,
                    "ano": t.ano,
                    "turno": t.turno,
                    "curso_id": t.curso_id,
                    "curso_nome": t.curso.nome if t.curso else None,
                }
                for t in turmas
            ],
            "total": len(total),
            "skip": skip,
            "limit": limit,
        }

    def criar_turma(self, curso_id: Optional[int], ano: str, turno: str, codigo: Optional[str]) -> dict:
        if not ano.isdigit():
            raise HTTPException(status_code=400, detail="Ano deve ser numérico (ex: 2024).")
        if curso_id:
            if not self.session.get(Curso, curso_id):
                raise HTTPException(status_code=400, detail="Curso não encontrado.")
        existente = self.session.exec(
            select(Turma)
            .where(Turma.ano == ano)
            .where(Turma.turno == turno)
            .where(Turma.codigo == codigo)
        ).first()
        if existente:
            raise HTTPException(status_code=400, detail="Turma já existe.")
        turma = Turma(curso_id=curso_id, ano=ano, turno=turno, codigo=codigo)
        self.session.add(turma)
        self.session.commit()
        self.session.refresh(turma)
        logger.info(f"Turma criada: {turma.id} - {turma.codigo}/{turma.ano}")
        return {"id": turma.id, "codigo": turma.codigo, "ano": turma.ano, "turno": turma.turno, "curso_id": turma.curso_id}

    def atualizar_turma(self, turma_id: int, curso_id: Optional[int], ano: str, turno: str, codigo: Optional[str]) -> dict:
        turma = self.session.get(Turma, turma_id)
        if not turma:
            raise HTTPException(status_code=404, detail="Turma não encontrada.")
        if curso_id:
            if not self.session.get(Curso, curso_id):
                raise HTTPException(status_code=400, detail="Curso não encontrado.")
            turma.curso_id = curso_id
        turma.ano = ano
        turma.turno = turno
        turma.codigo = codigo
        self.session.add(turma)
        self.session.commit()
        self.session.refresh(turma)
        logger.info(f"Turma atualizada: {turma.id}")
        return {"id": turma.id, "codigo": turma.codigo, "ano": turma.ano, "turno": turma.turno}

    def remover_turma(self, turma_id: int) -> dict:
        turma = self.session.get(Turma, turma_id)
        if not turma:
            raise HTTPException(status_code=404, detail="Turma não encontrada.")
        self.session.delete(turma)
        self.session.commit()
        logger.info(f"Turma removida: {turma_id}")
        return {"message": "Turma removida com sucesso."}

    # ------------------------------------------------------------------
    # Salas
    # ------------------------------------------------------------------

    def listar_salas(self) -> list:
        salas = self.session.exec(select(Sala).order_by(Sala.nome)).all()
        return [{"id": s.id, "nome": s.nome} for s in salas]

    def criar_sala(self, nome: str) -> dict:
        nome = nome.strip()
        if not nome:
            raise HTTPException(status_code=400, detail="Nome da sala é obrigatório.")
        if self.session.exec(select(Sala).where(Sala.nome == nome)).first():
            raise HTTPException(status_code=400, detail="Sala já cadastrada.")
        sala = Sala(nome=nome)
        self.session.add(sala)
        self.session.commit()
        self.session.refresh(sala)
        logger.info(f"Sala criada: {sala.id} - {sala.nome}")
        return {"id": sala.id, "nome": sala.nome}

    def atualizar_sala(self, sala_id: int, nome: str) -> dict:
        sala = self.session.get(Sala, sala_id)
        if not sala:
            raise HTTPException(status_code=404, detail="Sala não encontrada.")
        nome = nome.strip()
        if not nome:
            raise HTTPException(status_code=400, detail="Nome não pode ser vazio.")
        outro = self.session.exec(
            select(Sala).where(Sala.nome == nome).where(Sala.id != sala_id)
        ).first()
        if outro:
            raise HTTPException(status_code=400, detail="Nome de sala já existe.")
        sala.nome = nome
        self.session.add(sala)
        self.session.commit()
        self.session.refresh(sala)
        logger.info(f"Sala atualizada: {sala.id} - {sala.nome}")
        return {"id": sala.id, "nome": sala.nome}

    def remover_sala(self, sala_id: int) -> dict:
        sala = self.session.get(Sala, sala_id)
        if not sala:
            raise HTTPException(status_code=404, detail="Sala não encontrada.")
        self.session.delete(sala)
        self.session.commit()
        logger.info(f"Sala removida: {sala_id}")
        return {"message": "Sala removida com sucesso."}

    # ------------------------------------------------------------------
    # Usuários
    # ------------------------------------------------------------------

    def listar_usuarios(
        self,
        role: Optional[str] = None,
        busca: Optional[str] = None,
        skip: int = 0,
        limit: int = 100,
    ) -> dict:
        query = select(Usuario)
        if role == "aluno":
            query = query.where(Usuario.id.in_(select(Aluno.id)))
        elif role == "professor":
            query = query.where(Usuario.id.in_(select(Professor.id)))
        elif role == "mediador":
            query = query.where(Usuario.id.in_(select(Mediador.id)))

        termo = (busca or "").strip()
        if termo:
            like = f"%{termo}%"
            query = query.where(
                (Usuario.nome.ilike(like))
                | (Usuario.matricula.ilike(like))
                | (Usuario.email.ilike(like))
            )

        usuarios = self.session.exec(query.order_by(Usuario.nome).offset(skip).limit(limit)).all()
        ids = [u.id for u in usuarios]
        alunos = {a.id: a for a in self.session.exec(select(Aluno).where(Aluno.id.in_(ids))).all()} if ids else {}
        professores = set(self.session.exec(select(Professor.id).where(Professor.id.in_(ids))).all()) if ids else set()
        mediadores = {m.id: m for m in self.session.exec(select(Mediador).where(Mediador.id.in_(ids))).all()} if ids else {}

        resultado = []
        for u in usuarios:
            if u.id in alunos:
                papel = "aluno"
            elif u.id in professores:
                papel = "professor"
            elif u.id in mediadores:
                papel = "mediador"
            elif (u.matricula or "").lower() == "admin":
                papel = "admin"
            else:
                papel = "desconhecido"

            item = {"id": u.id, "nome": u.nome, "matricula": u.matricula, "email": u.email, "role": papel}
            if papel == "aluno":
                a = alunos[u.id]
                item["necessidades_especiais"] = a.necessidades_especiais
                item["perfil_completo"] = a.perfil_completo
                item["turma_id"] = a.turma_id
            elif papel == "mediador":
                m = mediadores[u.id]
                item["aprovado"] = m.aprovado
                item["tipo"] = m.tipo.value if hasattr(m.tipo, "value") else str(m.tipo)
            resultado.append(item)

        return {"usuarios": resultado, "total": len(resultado)}

    # ------------------------------------------------------------------
    # Mediadores
    # ------------------------------------------------------------------

    def listar_mediadores_pendentes(self) -> list:
        rows = self.session.exec(
            select(Mediador, Usuario)
            .join(Usuario, Usuario.id == Mediador.id)
            .where(Mediador.aprovado == False)  # noqa: E712
        ).all()
        return [
            {
                "id": med.id,
                "nome": user.nome,
                "email": user.email,
                "matricula": user.matricula,
                "tipo": med.tipo.value if hasattr(med.tipo, "value") else str(med.tipo),
                "apoio_descricao": med.apoio_descricao,
                "criado_em": user.id,
            }
            for med, user in rows
        ]

    def listar_mediadores(self) -> list:
        rows = self.session.exec(
            select(Mediador, Usuario).join(Usuario, Usuario.id == Mediador.id)
        ).all()
        return [
            {
                "id": med.id,
                "nome": user.nome,
                "email": user.email,
                "matricula": user.matricula,
                "tipo": med.tipo.value if hasattr(med.tipo, "value") else str(med.tipo),
                "aprovado": med.aprovado,
            }
            for med, user in rows
        ]

    def aprovar_mediador(self, mediador_id: int) -> dict:
        mediador = self.session.get(Mediador, mediador_id)
        if not mediador:
            raise HTTPException(status_code=404, detail="Mediador não encontrado.")
        if mediador.aprovado:
            raise HTTPException(status_code=400, detail="Mediador já aprovado.")
        mediador.aprovado = True
        self.session.add(mediador)
        self.session.commit()
        try:
            from services.notification_service import NotificationService
            NotificationService(self.session).notificar_usuario(
                usuario_id=mediador_id,
                titulo="Acesso de Mediador Aprovado",
                mensagem="Seu cadastro como mediador no pratiCA foi aprovado pelo administrador. Bem-vindo(a)!",
                link_destino="/mediador",
            )
        except Exception:
            pass
        logger.info(f"Mediador aprovado: {mediador_id}")
        return {"message": "Mediador aprovado com sucesso.", "id": mediador_id, "aprovado": True}

    def rejeitar_mediador(self, mediador_id: int) -> dict:
        mediador = self.session.get(Mediador, mediador_id)
        if not mediador:
            raise HTTPException(status_code=404, detail="Mediador não encontrado.")
        usuario = self.session.get(Usuario, mediador_id)
        if mediador:
            self.session.delete(mediador)
        if usuario:
            self.session.delete(usuario)
        self.session.commit()
        logger.info(f"Mediador rejeitado e removido: {mediador_id}")
        return {"message": "Mediador rejeitado e removido.", "id": mediador_id}
