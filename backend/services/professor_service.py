"""
ProfessorService — lógica de acesso ao banco para perfil, horários e vínculos
turma/disciplina do professor. As rotas em routes/professores.py delegam aqui.
"""
import logging
from typing import Optional

import httpx
from fastapi import HTTPException
from sqlmodel import select

from models.associativas.professor_disciplina import ProfessorDisciplina
from models.associativas.professor_turma import ProfessorTurma
from models.disciplina import Disciplina
from models.turma import Turma
from models.users.professor import Professor
from models.users.user import Usuario

logger = logging.getLogger(__name__)


class ProfessorService:
    def __init__(self, session):
        self.session = session

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _resolver_usuario(self, matricula_ou_id: str) -> Optional[Usuario]:
        db_user = None
        if matricula_ou_id.isdigit():
            db_user = self.session.exec(
                select(Usuario).where(Usuario.id == int(matricula_ou_id))
            ).first()
        if not db_user:
            db_user = self.session.exec(
                select(Usuario).where(Usuario.matricula == matricula_ou_id)
            ).first()
        return db_user

    def _get_ou_criar_professor(self, user_id: int) -> Professor:
        prof = self.session.exec(select(Professor).where(Professor.id == user_id)).first()
        if not prof:
            prof = Professor(id=user_id)
            self.session.add(prof)
            self.session.commit()
            self.session.refresh(prof)
        return prof

    def _get_ou_criar_disciplina(self, nome: str) -> Disciplina:
        db_disc = self.session.exec(select(Disciplina).where(Disciplina.nome == nome)).first()
        if not db_disc:
            db_disc = Disciplina(nome=nome)
            self.session.add(db_disc)
            self.session.commit()
            self.session.refresh(db_disc)
        return db_disc

    # ------------------------------------------------------------------
    # Perfil
    # ------------------------------------------------------------------

    def obter_perfil(self, matricula_ou_id: str) -> dict:
        db_user = self._resolver_usuario(matricula_ou_id)
        if not db_user:
            raise HTTPException(status_code=404, detail="Usuário professor não encontrado.")
        prof = self._get_ou_criar_professor(db_user.id)
        disciplinas_nomes = [d.nome for d in prof.disciplinas] if prof.disciplinas else []
        turmas_codigos = [f"{t.ano}_{t.codigo}" for t in prof.turmas] if prof.turmas else []
        return {
            "id": db_user.id,
            "nome": db_user.nome,
            "email": db_user.email,
            "matricula": db_user.matricula,
            "disciplinas": disciplinas_nomes,
            "turmas": turmas_codigos,
            "perfil_completo": len(disciplinas_nomes) > 0 or len(turmas_codigos) > 0,
        }

    def complementar_perfil(self, matricula_ou_id: str, vinculos: list) -> dict:
        """Atualiza os vínculos turma→disciplinas do professor."""
        db_user = self._resolver_usuario(matricula_ou_id)
        if not db_user:
            raise HTTPException(status_code=404, detail="Usuário não encontrado.")
        prof = self._get_ou_criar_professor(db_user.id)

        # Remove vínculos anteriores
        for link in self.session.exec(
            select(ProfessorDisciplina).where(ProfessorDisciplina.professor_id == prof.id)
        ).all():
            self.session.delete(link)
        for link in self.session.exec(
            select(ProfessorTurma).where(ProfessorTurma.professor_id == prof.id)
        ).all():
            self.session.delete(link)
        self.session.commit()

        todas_disciplinas_salvas: list[str] = []
        todas_turmas_salvas: list[str] = []

        for vinculo in vinculos:
            turma_id_str = vinculo.turma_id.strip()
            if not turma_id_str:
                continue

            db_turma = self.session.exec(select(Turma).where(Turma.codigo == turma_id_str)).first()
            if not db_turma:
                parts = turma_id_str.rsplit("_", 2)
                ano_str = parts[1] if len(parts) >= 3 else "2026"
                codigo_str = parts[2] if len(parts) >= 3 else turma_id_str[-2:]
                db_turma = Turma(ano=ano_str, turno="Flexível", codigo=codigo_str)
                self.session.add(db_turma)
                self.session.commit()
                self.session.refresh(db_turma)

            self.session.add(ProfessorTurma(professor_id=prof.id, turma_id=db_turma.id))
            todas_turmas_salvas.append(turma_id_str)

            for disc_nome in vinculo.disciplinas:
                d_nome = disc_nome.strip()
                if not d_nome:
                    continue
                db_disc = self._get_ou_criar_disciplina(d_nome)
                self.session.add(ProfessorDisciplina(professor_id=prof.id, disciplina_id=db_disc.id))
                if d_nome not in todas_disciplinas_salvas:
                    todas_disciplinas_salvas.append(d_nome)

        self.session.commit()
        return {
            "message": "Perfil do professor atualizado com vínculos turma→disciplinas!",
            "professor_id": prof.id,
            "vinculos": [{"turma_id": v.turma_id, "disciplinas": v.disciplinas} for v in vinculos],
            "disciplinas": todas_disciplinas_salvas,
            "turmas": todas_turmas_salvas,
            "perfil_completo": True,
        }

    # ------------------------------------------------------------------
    # Sincronização SUAP
    # ------------------------------------------------------------------

    async def sincronizar_suap(self, professor_id: int) -> dict:
        from datetime import date
        from services.suap_token_store import obter_token

        token_suap = obter_token(professor_id)
        if not token_suap:
            raise HTTPException(
                status_code=401,
                detail="Sessão do SUAP expirada. Faça login novamente pelo SUAP para sincronizar as disciplinas.",
            )

        ano_atual = date.today().year
        diarios: list[dict] = []

        async with httpx.AsyncClient() as client:
            for periodo in (1, 2):
                url = f"https://suap.ifrn.edu.br/api/ensino/meus-diarios/{ano_atual}/{periodo}/"
                try:
                    resposta = await client.get(
                        url,
                        headers={"Authorization": f"Bearer {token_suap}"},
                        timeout=8.0,
                        follow_redirects=True,
                    )
                except Exception:
                    continue
                if resposta.status_code != 200:
                    continue
                dados = resposta.json()
                itens = dados.get("results") if isinstance(dados, dict) else dados
                for item in (itens or []):
                    nome = item.get("componente_curricular") or item.get("disciplina")
                    if not nome:
                        continue
                    diarios.append({
                        "componente_curricular": str(nome).strip(),
                        "ano_letivo": item.get("ano_letivo", ano_atual),
                        "periodo_letivo": item.get("periodo_letivo", periodo),
                        "locais_de_aula": item.get("locais_de_aula") or [],
                    })

        prof = self._get_ou_criar_professor(professor_id)
        nomes_unicos: list[str] = []

        for diario in diarios:
            nome = diario["componente_curricular"]
            db_disc = self._get_ou_criar_disciplina(nome)
            link = self.session.exec(
                select(ProfessorDisciplina)
                .where(ProfessorDisciplina.professor_id == prof.id)
                .where(ProfessorDisciplina.disciplina_id == db_disc.id)
            ).first()
            if not link:
                self.session.add(ProfessorDisciplina(professor_id=prof.id, disciplina_id=db_disc.id))
            if nome not in nomes_unicos:
                nomes_unicos.append(nome)

        self.session.commit()
        return {
            "disciplinas": nomes_unicos,
            "diarios": diarios,
            "ano": ano_atual,
            "total": len(nomes_unicos),
            "message": "Disciplinas sincronizadas com o SUAP.",
        }

    # ------------------------------------------------------------------
    # Horários de atendimento
    # ------------------------------------------------------------------

    def listar_horarios(self, matricula_ou_id: str) -> list:
        from models.professor_horario import ProfessorHorario

        db_user = self._resolver_usuario(matricula_ou_id)
        if not db_user:
            raise HTTPException(status_code=404, detail="Professor não encontrado.")
        prof = self._get_ou_criar_professor(db_user.id)
        horarios = self.session.exec(
            select(ProfessorHorario)
            .where(ProfessorHorario.id_professor == prof.id)
            .order_by(ProfessorHorario.id)
        ).all()
        return [
            {
                "id": h.id,
                "id_professor": h.id_professor,
                "dia_semana": h.dia_semana,
                "hora_inicio": h.hora_inicio,
                "hora_fim": h.hora_fim,
                "local": h.local,
                "modalidade": h.modalidade,
                "disciplina": h.disciplina,
                "ativo": h.ativo,
            }
            for h in horarios
        ]

    def adicionar_horario(
        self,
        matricula_ou_id: str,
        dia_semana: str,
        hora_inicio: str,
        hora_fim: str,
        local: str = "Sala de Professores",
        modalidade: str = "Presencial",
        disciplina: str = "Todas as disciplinas",
    ) -> dict:
        from models.professor_horario import ProfessorHorario

        db_user = self._resolver_usuario(matricula_ou_id)
        if not db_user:
            raise HTTPException(status_code=404, detail="Professor não encontrado.")
        prof = self._get_ou_criar_professor(db_user.id)
        novo = ProfessorHorario(
            id_professor=prof.id,
            dia_semana=dia_semana.strip(),
            hora_inicio=hora_inicio.strip(),
            hora_fim=hora_fim.strip(),
            local=(local or "Sala de Professores").strip(),
            modalidade=(modalidade or "Presencial").strip(),
            disciplina=(disciplina or "Todas as disciplinas").strip(),
            ativo=True,
        )
        self.session.add(novo)
        self.session.commit()
        self.session.refresh(novo)
        return {
            "id": novo.id,
            "id_professor": novo.id_professor,
            "dia_semana": novo.dia_semana,
            "hora_inicio": novo.hora_inicio,
            "hora_fim": novo.hora_fim,
            "local": novo.local,
            "modalidade": novo.modalidade,
            "disciplina": novo.disciplina,
            "ativo": novo.ativo,
            "message": "Horário de atendimento cadastrado com sucesso!",
        }

    def _get_horario_do_professor(self, horario_id: int, matricula_ou_id: str):
        from models.professor_horario import ProfessorHorario

        h = self.session.get(ProfessorHorario, horario_id)
        if not h:
            raise HTTPException(status_code=404, detail="Horário não encontrado.")
        db_user = self._resolver_usuario(matricula_ou_id)
        prof = self.session.exec(select(Professor).where(Professor.id == db_user.id)).first() if db_user else None
        if not prof or h.id_professor != prof.id:
            raise HTTPException(status_code=403, detail="Este horário não pertence a você.")
        return h

    def remover_horario(self, matricula_ou_id: str, horario_id: int) -> dict:
        h = self._get_horario_do_professor(horario_id, matricula_ou_id)
        self.session.delete(h)
        self.session.commit()
        return {"message": "Horário removido com sucesso."}

    def alternar_horario(self, matricula_ou_id: str, horario_id: int) -> dict:
        h = self._get_horario_do_professor(horario_id, matricula_ou_id)
        h.ativo = not h.ativo
        self.session.add(h)
        self.session.commit()
        return {"id": h.id, "ativo": h.ativo}
