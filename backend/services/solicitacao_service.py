from datetime import date, time
from fastapi import HTTPException
from sqlmodel import select
import logging
import time as time_module

from models.associativas.aluno_atendimento import AlunoAtendimento
from models.associativas.professor_disciplina import ProfessorDisciplina
from models.atendimento import Atendimento
from models.disciplina import Disciplina
from models.horario import Horario
from models.sala import Sala
from models.enums import StatusSolicitacao, TipoAtendimento, StatusAtendimento, ModalidadeAula
from models.solicitacao import Solicitacao
from models.users.aluno import Aluno
from models.users.professor import Professor
from models.users.user import Usuario
from repositories.aluno_repository import AlunoRepository
from repositories.solicitacao_repository import SolicitacaoRepository
from repositories.usuario_repository import UsuarioRepository
from utils.calendario_academico import is_feriado_ou_recesso, is_fim_de_semana
from services.notification_service import NotificationService

logger = logging.getLogger(__name__)

# Evita reconsultar o SUAP a cada carregamento da listagem do aluno.
_PROFESSORES_SYNC_RECENTE: dict[int, float] = {}
_PROFESSORES_SYNC_COOLDOWN = 600  # segundos


class SolicitacaoService:
    def __init__(self, session):
        self.session = session
        self.usuario_repository = UsuarioRepository(session)
        self.aluno_repository = AlunoRepository(session)
        self.repository = SolicitacaoRepository(session)
        self.notification_service = NotificationService(session)

    def criar_solicitacao(self, dados):
        usuario = self.usuario_repository.get_by_matricula(dados.matricula)
        if not usuario:
            raise HTTPException(status_code=404, detail="Usuário não encontrado")

        aluno = self.aluno_repository.get_by_user_id(usuario.id)
        if not aluno:
            raise HTTPException(status_code=404, detail="Aluno não encontrado")

        # Regra: apenas alunos PNEE (com necessidade educacional específica
        # declarada na complementação de perfil) podem solicitar Centros de
        # Aprendizagem (CA).
        if not aluno.perfil_completo:
            raise HTTPException(
                status_code=403,
                detail="Complete seu perfil antes de solicitar um atendimento.",
            )
        if not aluno.necessidades_especiais:
            raise HTTPException(
                status_code=403,
                detail="Somente alunos PNEE (com necessidade educacional específica) podem solicitar Centros de Aprendizagem (CA).",
            )
        if getattr(aluno, "pnee_status", "none") != "approved":
            raise HTTPException(
                status_code=403,
                detail="Somente alunos PNEE com laudo aprovado podem solicitar Centros de Aprendizagem (CA).",
            )

        disciplina = self.repository.get_disciplina_by_nome(dados.disciplina)
        if not disciplina:
            # A disciplina é escolhida a partir do boletim oficial do SUAP e pode
            # ainda não existir no catálogo local (que só é populado pelos diários
            # dos professores). Registra on-demand para permitir a solicitação.
            nome_disciplina = (dados.disciplina or "").strip()
            if not nome_disciplina:
                raise HTTPException(status_code=400, detail="Disciplina inválida.")
            disciplina = Disciplina(nome=nome_disciplina)
            self.session.add(disciplina)
            self.session.commit()
            self.session.refresh(disciplina)

        if dados.data_preferencial:
            data_iso = dados.data_preferencial.isoformat() if hasattr(dados.data_preferencial, 'isoformat') else str(dados.data_preferencial)
            if is_fim_de_semana(data_iso):
                raise HTTPException(
                    status_code=400,
                    detail=f"Não é permitido solicitar atendimento aos sábados ou domingos. Data: {data_iso}"
                )
            if is_feriado_ou_recesso(data_iso):
                from utils.calendario_academico import get_evento_do_dia
                evento = get_evento_do_dia(data_iso)
                evento_info = evento["descricao"] if evento else "Feriado ou Recesso"
                raise HTTPException(
                    status_code=400,
                    detail=f"Não é permitido solicitar atendimento em dias de feriado ou recesso. Data: {data_iso} ({evento_info})"
                )

        solicitacao = Solicitacao(
            id_aluno=aluno.id,
            id_disciplina=disciplina.id,
            tipo_suporte=dados.tipo_suporte,
            descricao=dados.descricao,
            data_preferencial=dados.data_preferencial,
        )
        criada = self.repository.create(solicitacao)
        
        # Notificar mediadores sobre a nova solicitação
        try:
            self.notification_service.notificar_aluno_criou_solicitacao(
                aluno_id=aluno.id,
                aluno_nome=usuario.nome,
                disciplina_nome=disciplina.nome
            )
        except Exception as e:
            logger.error(f"Erro ao notificar sobre nova solicitação: {e}")
        
        return criada

    def criar_solicitacao_por_mediador(self, dados):
        """Cria uma solicitação TAI em nome de um aluno PNEE (usado pelo mediador)."""
        # Resolve aluno pelo campo matricula_aluno
        usuario_aluno = self.usuario_repository.get_by_matricula(dados.matricula_aluno)
        if not usuario_aluno:
            raise HTTPException(status_code=404, detail="Aluno não encontrado pela matrícula informada")

        aluno = self.aluno_repository.get_by_user_id(usuario_aluno.id)
        if not aluno:
            raise HTTPException(status_code=404, detail="Registro de aluno não encontrado")
        if not aluno.necessidades_especiais or getattr(aluno, "pnee_status", "none") != "approved":
            raise HTTPException(
                status_code=403,
                detail="Somente alunos PNEE com laudo aprovado podem solicitar Centros de Aprendizagem (CA).",
            )

        disciplina = self.repository.get_disciplina_by_nome(dados.disciplina)
        if not disciplina:
            raise HTTPException(status_code=404, detail=f"Disciplina '{dados.disciplina}' não encontrada")

        if dados.data_preferencial:
            data_iso = dados.data_preferencial.isoformat() if hasattr(dados.data_preferencial, 'isoformat') else str(dados.data_preferencial)
            if is_fim_de_semana(data_iso):
                raise HTTPException(
                    status_code=400,
                    detail=f"Não é permitido solicitar atendimento aos sábados ou domingos. Data: {data_iso}"
                )
            if is_feriado_ou_recesso(data_iso):
                raise HTTPException(
                    status_code=400,
                    detail=f"Não é permitido solicitar atendimento em dias de feriado ou recesso. Data: {data_iso}"
                )

        # Resolve mediador (id_mediador é opcional mas vamos tentar vincular)
        id_mediador_resolvido = None
        if dados.id_mediador is not None:
            from models.users.mediador import Mediador
            from models.enums import TipoMediador

            mediador_alvo = None
            raw = dados.id_mediador
            if isinstance(raw, int):
                mediador_alvo = self.session.get(Mediador, raw)
            elif isinstance(raw, str) and raw.strip().isdigit():
                mediador_alvo = self.session.get(Mediador, int(raw.strip()))
            elif isinstance(raw, str) and raw.strip():
                u = self.usuario_repository.get_by_matricula(raw.strip())
                if u:
                    mediador_alvo = self.session.get(Mediador, u.id)
                    if not mediador_alvo:
                        novo = Mediador(id=u.id, tipo=TipoMediador.ACOMPANHAMENTO, apoio_descricao="Mediador institucional")
                        self.session.add(novo)
                        self.session.commit()
                        mediador_alvo = novo

            if not mediador_alvo:
                mediador_alvo = self.session.exec(select(Mediador)).first()

            id_mediador_resolvido = mediador_alvo.id if mediador_alvo else None

        solicitacao = Solicitacao(
            id_aluno=aluno.id,
            id_disciplina=disciplina.id,
            id_mediador=id_mediador_resolvido,
            tipo_suporte=dados.tipo_suporte,
            descricao=dados.descricao,
            data_preferencial=dados.data_preferencial,
        )
        criada = self.repository.create(solicitacao)

        return {
            "id": criada.id,
            "id_aluno": criada.id_aluno,
            "id_disciplina": criada.id_disciplina,
            "disciplina_nome": disciplina.nome,
            "tipo_suporte": criada.tipo_suporte,
            "descricao": criada.descricao,
            "data_preferencial": criada.data_preferencial.isoformat() if criada.data_preferencial else None,
            "status": criada.status.value if hasattr(criada.status, "value") else str(criada.status),
            "aluno_nome": usuario_aluno.nome,
            "criado_por_mediador": True,
        }

    def _disciplina_tem_professor(self, id_disciplina: int | None) -> bool:
        if not id_disciplina:
            return False
        return (
            self.session.exec(
                select(ProfessorDisciplina.professor_id).where(
                    ProfessorDisciplina.disciplina_id == id_disciplina
                )
            ).first()
            is not None
        )

    async def atualizar_professores_do_suap(self, matricula: str) -> None:
        """Atualiza os vínculos professor→disciplina a partir do SUAP, sob demanda.

        Usa o token do SUAP guardado no login. Só consulta o SUAP se houver alguma
        disciplina das solicitações do aluno ainda sem professor vinculado, para
        não onerar a listagem.
        """
        from services.suap_disciplinas_service import sincronizar_disciplinas_aluno
        from services.suap_token_store import obter_token

        usuario = self.usuario_repository.get_by_matricula(matricula)
        aluno = self.aluno_repository.get_by_user_id(usuario.id) if usuario else None
        if not usuario or not aluno:
            return

        solicitacoes = self.repository.list_by_aluno_id(aluno.id)
        if not any(not self._disciplina_tem_professor(s.id_disciplina) for s in solicitacoes):
            return

        # Já sincronizamos há pouco: não repete as chamadas ao SUAP a cada carregamento.
        if time_module.time() - _PROFESSORES_SYNC_RECENTE.get(usuario.id, 0) < _PROFESSORES_SYNC_COOLDOWN:
            return

        token = obter_token(usuario.id)
        if not token:
            return

        _PROFESSORES_SYNC_RECENTE[usuario.id] = time_module.time()
        try:
            await sincronizar_disciplinas_aluno(self.session, token, aluno_id=aluno.id)
        except Exception as e:
            self.session.rollback()
            logger.warning(f"Não foi possível atualizar professores via SUAP: {e}")

    def listar_solicitacoes_aluno(self, matricula: str):
        usuario = self.usuario_repository.get_by_matricula(matricula)
        if not usuario:
            raise HTTPException(status_code=404, detail="Usuário não encontrado")

        aluno = self.aluno_repository.get_by_user_id(usuario.id)
        if not aluno:
            raise HTTPException(status_code=404, detail="Aluno não encontrado")

        solicitacoes = self.repository.list_by_aluno_id(aluno.id)
        if not solicitacoes:
            return []

        # Carrega em lote todos os dados relacionados (disciplinas, professores,
        # atendimentos, salas e horários) para evitar N+1 consultas por solicitação.
        sol_ids = [s.id for s in solicitacoes]
        disc_ids = {s.id_disciplina for s in solicitacoes if s.id_disciplina}

        disc_map = {
            d.id: d
            for d in self.session.exec(select(Disciplina).where(Disciplina.id.in_(disc_ids))).all()
        } if disc_ids else {}

        # Professores por disciplina (um único SELECT para todas as disciplinas).
        prof_ids_por_disc: dict[int, list[int]] = {}
        prof_ids_total: set[int] = set()
        if disc_ids:
            for row in self.session.exec(
                select(ProfessorDisciplina).where(ProfessorDisciplina.disciplina_id.in_(disc_ids))
            ).all():
                prof_ids_por_disc.setdefault(row.disciplina_id, []).append(row.professor_id)
                prof_ids_total.add(row.professor_id)
        prof_usuario_map = {
            u.id: u
            for u in self.session.exec(select(Usuario).where(Usuario.id.in_(prof_ids_total))).all()
        } if prof_ids_total else {}

        # Atendimentos por solicitação.
        at_map: dict[int, Atendimento] = {}
        for at in self.session.exec(
            select(Atendimento).where(Atendimento.id_solicitacao.in_(sol_ids))
        ).all():
            at_map.setdefault(at.id_solicitacao, at)

        sala_ids = {at.id_sala for at in at_map.values() if at.id_sala}
        horario_ids = {at.id_horario for at in at_map.values() if at.id_horario}
        sala_map = {
            s.id: s
            for s in self.session.exec(select(Sala).where(Sala.id.in_(sala_ids))).all()
        } if sala_ids else {}
        horario_map = {
            h.id: h
            for h in self.session.exec(select(Horario).where(Horario.id.in_(horario_ids))).all()
        } if horario_ids else {}

        resultado = []
        for s in solicitacoes:
            disciplina = disc_map.get(s.id_disciplina)

            # Professores responsáveis pela disciplina (vínculo ProfessorDisciplina),
            # preenchido quando o professor sincroniza seus diários com o SUAP.
            professores = []
            for prof_id in prof_ids_por_disc.get(s.id_disciplina, []):
                u_prof = prof_usuario_map.get(prof_id)
                if u_prof:
                    professores.append({
                        "id": prof_id,
                        "nome": u_prof.nome,
                        "email": u_prof.email,
                    })

            # Sala/horário só existem depois que o atendimento é agendado.
            atendimento = at_map.get(s.id)

            # Se o atendimento já tem professor definido, ele tem prioridade.
            if atendimento and atendimento.id_professor:
                u_prof_at = prof_usuario_map.get(atendimento.id_professor) or self.session.get(
                    Usuario, atendimento.id_professor
                )
                if u_prof_at:
                    professores = [p for p in professores if p["id"] != atendimento.id_professor]
                    professores.insert(0, {
                        "id": atendimento.id_professor,
                        "nome": u_prof_at.nome,
                        "email": u_prof_at.email,
                    })

            professor_nome = professores[0]["nome"] if professores else None

            sala_nome = None
            horario_inicio = None
            horario_termino = None
            if atendimento:
                if atendimento.id_sala:
                    sala = sala_map.get(atendimento.id_sala)
                    sala_nome = sala.nome if sala else None
                if atendimento.id_horario:
                    horario = horario_map.get(atendimento.id_horario)
                    if horario:
                        horario_inicio = horario.horario_inicio.isoformat() if horario.horario_inicio else None
                        horario_termino = horario.horario_termino.isoformat() if horario.horario_termino else None

            resultado.append({
                "id": s.id,
                "id_aluno": s.id_aluno,
                "id_disciplina": s.id_disciplina,
                "disciplina": disciplina.nome if disciplina else "Atendimento TAI",
                "disciplina_nome": disciplina.nome if disciplina else "Atendimento TAI",
                "tipo_suporte": s.tipo_suporte,
                "tipo_solicitacao": "TAI",
                "descricao": s.descricao,
                "observacoes": s.descricao,
                "data_preferencial": s.data_preferencial.isoformat() if s.data_preferencial else None,
                "data": s.data_preferencial.isoformat() if s.data_preferencial else None,
                "data_atendimento": s.data_preferencial.isoformat() if s.data_preferencial else None,
                "status": s.status.value if hasattr(s.status, "value") else str(s.status),
                "professor_nome": professor_nome,
                "professores": professores,
                "sala_nome": sala_nome,
                "horario_inicio": horario_inicio,
                "horario_termino": horario_termino,
            })
        return resultado

    def _serializar_solicitacoes(self, solicitacoes):
        """Enriquece uma lista de solicitações com disciplina, aluno, mediador e
        professores, carregando os dados relacionados em lote (evita N+1)."""
        if not solicitacoes:
            return []

        # Carrega em lote disciplinas, usuários e vínculos professor→disciplina.
        disc_ids = {s.id_disciplina for s in solicitacoes if s.id_disciplina}
        usuario_ids = set()
        for s in solicitacoes:
            if s.id_aluno:
                usuario_ids.add(s.id_aluno)
            if s.id_mediador:
                usuario_ids.add(s.id_mediador)

        disc_map = {
            d.id: d
            for d in self.session.exec(select(Disciplina).where(Disciplina.id.in_(disc_ids))).all()
        } if disc_ids else {}

        prof_ids_por_disc: dict[int, list[int]] = {}
        if disc_ids:
            for row in self.session.exec(
                select(ProfessorDisciplina).where(ProfessorDisciplina.disciplina_id.in_(disc_ids))
            ).all():
                prof_ids_por_disc.setdefault(row.disciplina_id, []).append(row.professor_id)
                usuario_ids.add(row.professor_id)

        usuario_map = {
            u.id: u
            for u in self.session.exec(select(Usuario).where(Usuario.id.in_(usuario_ids))).all()
        } if usuario_ids else {}

        itens = []
        for solicitacao in solicitacoes:
            disciplina = disc_map.get(solicitacao.id_disciplina)
            aluno_user = usuario_map.get(solicitacao.id_aluno)
            mediador_user = usuario_map.get(solicitacao.id_mediador) if solicitacao.id_mediador else None

            professores = []
            for prof_id in prof_ids_por_disc.get(solicitacao.id_disciplina, []):
                usuario_prof = usuario_map.get(prof_id)
                professores.append({
                    "id": prof_id,
                    "nome": usuario_prof.nome if usuario_prof else "Professor não identificado",
                    "email": usuario_prof.email if usuario_prof else "",
                })

            itens.append({
                "id": solicitacao.id,
                "tipo_suporte": solicitacao.tipo_suporte,
                "descricao": solicitacao.descricao,
                "data_preferencial": solicitacao.data_preferencial.isoformat() if solicitacao.data_preferencial else None,
                "status": solicitacao.status.value if hasattr(solicitacao.status, "value") else solicitacao.status,
                "id_disciplina": solicitacao.id_disciplina,
                "disciplina_nome": disciplina.nome if disciplina else "Disciplina não localizada",
                "id_mediador": solicitacao.id_mediador,
                "tem_selo": bool(solicitacao.id_mediador),
                "mediador_nome": mediador_user.nome if mediador_user else None,
                "aluno": {
                    "id": solicitacao.id_aluno,
                    "nome": aluno_user.nome if aluno_user else "Aluno não identificado",
                    "email": aluno_user.email if aluno_user else "",
                    "matricula": aluno_user.matricula if aluno_user else "",
                },
                "professores": professores,
            })

        return itens

    def listar_solicitacoes_pendentes(self, role: str = None):
        """
        Lista solicitações pendentes.
        - Mediador: vê TODAS as solicitações pendentes (para poder selar)
        - Professor: vê APENAS solicitações que já foram seladas pelo mediador
        """
        solicitacoes = self.repository.list_by_status(StatusSolicitacao.PENDENTE)

        # Se for professor, considera apenas solicitações já seladas pelo mediador.
        if role == "professor":
            solicitacoes = [s for s in solicitacoes if s.id_mediador]

        return self._serializar_solicitacoes(solicitacoes)

    def listar_solicitacoes_recusadas(self):
        """Lista as solicitações recusadas pelo professor (histórico do mediador)."""
        solicitacoes = self.repository.list_by_status(StatusSolicitacao.RECUSADO)
        return self._serializar_solicitacoes(solicitacoes)

    def selar_solicitacao(self, solicitacao_id: int, id_mediador: int | str):
        """O mediador apenas CONCEDE O SELO à solicitação. NÃO cria atendimento nem finaliza a aprovação."""
        solicitacao = self.repository.get_by_id(solicitacao_id)
        if not solicitacao:
            raise HTTPException(status_code=404, detail="Solicitação não encontrada")

        from models.users.mediador import Mediador
        from models.enums import TipoMediador

        mediador_alvo = None
        if isinstance(id_mediador, int):
            mediador_alvo = self.session.get(Mediador, id_mediador)
            if not mediador_alvo:
                u = self.session.get(Usuario, id_mediador)
                if u:
                    novo = Mediador(id=u.id, tipo=TipoMediador.ACOMPANHAMENTO, apoio_descricao="Mediador institucional")
                    self.session.add(novo)
                    self.session.commit()
                    mediador_alvo = novo
        elif isinstance(id_mediador, str) and id_mediador.strip().isdigit():
            uid = int(id_mediador.strip())
            mediador_alvo = self.session.get(Mediador, uid)
            if not mediador_alvo:
                u = self.session.get(Usuario, uid)
                if u:
                    novo = Mediador(id=u.id, tipo=TipoMediador.ACOMPANHAMENTO, apoio_descricao="Mediador institucional")
                    self.session.add(novo)
                    self.session.commit()
                    mediador_alvo = novo
        elif isinstance(id_mediador, str) and id_mediador.strip():
            u = self.usuario_repository.get_by_matricula(id_mediador.strip())
            if u:
                mediador_alvo = self.session.get(Mediador, u.id)
                if not mediador_alvo:
                    novo = Mediador(id=u.id, tipo=TipoMediador.ACOMPANHAMENTO, apoio_descricao="Mediador institucional")
                    self.session.add(novo)
                    self.session.commit()
                    mediador_alvo = novo

        if not mediador_alvo:
            mediador_alvo = self.session.exec(select(Mediador)).first()

        if not mediador_alvo:
            raise HTTPException(
                status_code=400,
                detail="Nenhum mediador válido encontrado para conceder o selo.",
            )

        solicitacao.id_mediador = mediador_alvo.id
        solicitacao = self.repository.update(solicitacao)

        usuario_m = self.session.get(Usuario, solicitacao.id_mediador) if solicitacao.id_mediador else None

        # Dispara notificações usando o serviço centralizado
        try:
            disciplina = self.session.get(Disciplina, solicitacao.id_disciplina)
            disc_nome = disciplina.nome if disciplina else "sua disciplina"
            mediador_nome = usuario_m.nome if usuario_m else "Mediador"
            
            # Notificar aluno
            self.notification_service.notificar_mediador_selou_solicitacao(
                aluno_id=solicitacao.id_aluno,
                disciplina_nome=disc_nome,
                mediador_nome=mediador_nome
            )
            
            # Notificar professores da disciplina
            if solicitacao.id_disciplina:
                prof_ids = self.session.exec(
                    select(ProfessorDisciplina.professor_id).where(
                        ProfessorDisciplina.disciplina_id == solicitacao.id_disciplina
                    )
                ).all()
                
                if prof_ids:
                    titulo = "Solicitação TAI com Selo de Mediador"
                    mensagem = f"Uma solicitação TAI em {disc_nome} recebeu selo de validação do mediador e aguarda sua aprovação."
                    self.notification_service.notificar_multiplos(
                        prof_ids,
                        titulo,
                        mensagem,
                        link_destino="/professor/atendimentos?tab=solicitacoes",
                    )
                    
        except Exception as exc:
            logger.error(f"[NOTIFICAÇÕES] Erro ao disparar notificação de selo: {exc}")

        return {
            "id": solicitacao.id,
            "tem_selo": True,
            "id_mediador": solicitacao.id_mediador,
            "mediador_nome": usuario_m.nome if usuario_m else "Mediador",
            "message": "Selo do mediador concedido com sucesso! A aprovação final cabe ao professor."
        }

    def remover_selo_solicitacao(self, solicitacao_id: int, motivo: str | None = None):
        solicitacao = self.repository.get_by_id(solicitacao_id)
        if not solicitacao:
            raise HTTPException(status_code=404, detail="Solicitação não encontrada")
        
        solicitacao.id_mediador = None
        self.repository.update(solicitacao)
        
        # Notificar aluno que mediador removeu o selo
        try:
            disciplina = self.session.get(Disciplina, solicitacao.id_disciplina)
            disc_nome = disciplina.nome if disciplina else "sua disciplina"
            self.notification_service.notificar_mediador_negou_solicitacao(
                aluno_id=solicitacao.id_aluno,
                disciplina_nome=disc_nome,
                motivo=motivo,
            )
        except Exception as e:
            logger.error(f"Erro ao notificar remoção de selo: {e}")
        
        return {
            "id": solicitacao.id,
            "tem_selo": False,
            "message": "Selo do mediador removido."
        }

    def decidir_solicitacao(
        self,
        solicitacao_id: int,
        status: str,
        id_professor: int | str | None = None,
        id_mediador: int | None = None,
        motivo: str | None = None,
        data_atendimento: date | None = None,
        horario_inicio: time | None = None,
        horario_termino: time | None = None,
        sala: str | None = None,
        modalidade: str | None = None,
        link_ca_online: str | None = None,
    ):
        """O professor é quem de fato aprova ou recusa a solicitação, mas APENAS se o mediador tiver selado primeiro."""
        solicitacao = self.repository.get_by_id(solicitacao_id)
        if not solicitacao:
            raise HTTPException(status_code=404, detail="Solicitação não encontrada")

        status_normalizado = (status or "").strip().title()
        valores_validos = {item.value for item in StatusSolicitacao}
        if status_normalizado not in valores_validos:
            raise HTTPException(status_code=400, detail="Status inválido. Use 'Aprovado' ou 'Recusado'.")

        # Professor só aprova se mediador já selou
        if status_normalizado == StatusSolicitacao.APROVADO.value and not solicitacao.id_mediador:
            raise HTTPException(
                status_code=400,
                detail="Solicitação ainda não foi validada com o selo do mediador. Aguarde a validação do mediador antes de aprovar."
            )

        data_escolhida = data_atendimento or solicitacao.data_preferencial or date.today()
        # Validar se é feriado/recesso/fim de semana ao APROVAR
        if status_normalizado == StatusSolicitacao.APROVADO.value:
            data_iso = data_escolhida.isoformat() if hasattr(data_escolhida, 'isoformat') else str(data_escolhida)
            if is_feriado_ou_recesso(data_iso):
                from utils.calendario_academico import get_evento_do_dia
                evento = get_evento_do_dia(data_iso)
                evento_info = evento["descricao"] if evento else "Feriado ou Recesso"
                raise HTTPException(
                    status_code=400,
                    detail=f"Não é permitido confirmar atendimento em dias de feriado ou recesso. Data: {data_iso} ({evento_info})"
                )
            if is_fim_de_semana(data_iso):
                raise HTTPException(
                    status_code=400,
                    detail="Não é permitido confirmar atendimento em finais de semana. Escolha um dia útil."
                )

        # Resolve sala, horário e modalidade antes de concluir a atualização
        from services.atendimento_service import AtendimentoService
        atend_service = AtendimentoService(self.session)
        id_sala = atend_service._resolver_sala(sala) if sala else None
        id_horario = (
            atend_service._resolver_horario(horario_inicio, horario_termino)
            if (horario_inicio is not None or horario_termino is not None)
            else None
        )
        modalidade_enum = ModalidadeAula.PRESENCIAL
        if modalidade:
            try:
                modalidade_enum = ModalidadeAula(modalidade)
            except ValueError:
                pass

        solicitacao.status = status_normalizado
        if data_atendimento and status_normalizado == StatusSolicitacao.APROVADO.value:
            solicitacao.data_preferencial = data_atendimento

        # Se mediador foi passado opcionalmente, atualiza
        if id_mediador is not None and not solicitacao.id_mediador:
            solicitacao.id_mediador = id_mediador

        solicitacao = self.repository.update(solicitacao)

        # Resolve ID do professor se passado (int ou matrícula)
        id_prof_resolvido = None
        if id_professor is not None:
            if isinstance(id_professor, int):
                id_prof_resolvido = id_professor
            elif isinstance(id_professor, str) and id_professor.strip().isdigit():
                id_prof_resolvido = int(id_professor.strip())
            elif isinstance(id_professor, str) and id_professor.strip():
                u = self.usuario_repository.get_by_matricula(id_professor.strip())
                if u:
                    id_prof_resolvido = u.id

        # Se não informado, tenta pegar o primeiro professor da disciplina
        if not id_prof_resolvido and solicitacao.id_disciplina:
            prof_row = self.session.exec(
                select(ProfessorDisciplina.professor_id)
                .where(ProfessorDisciplina.disciplina_id == solicitacao.id_disciplina)
            ).first()
            if prof_row:
                id_prof_resolvido = prof_row

        atendimento_criado_id = None
        # Quando a solicitação for aprovada pelo professor, cria ou atualiza o Atendimento
        if status_normalizado == StatusSolicitacao.APROVADO.value:
            atendimento_existente = self.session.exec(
                select(Atendimento).where(Atendimento.id_solicitacao == solicitacao.id)
            ).first()

            disciplina = self.session.get(Disciplina, solicitacao.id_disciplina)
            nome_disciplina = disciplina.nome if disciplina else "Atendimento TAI"

            if not atendimento_existente:
                novo_atendimento = Atendimento(
                    id_solicitacao=solicitacao.id,
                    id_disciplina=solicitacao.id_disciplina,
                    id_professor=id_prof_resolvido,
                    id_sala=id_sala,
                    id_horario=id_horario,
                    data_atendimento=data_escolhida,
                    tipo_atendimento=TipoAtendimento.TAI,
                    modalidade=modalidade_enum,
                    link_ca_online=(link_ca_online.strip()[:500] if link_ca_online else None),
                    status=StatusAtendimento.AGENDADO,
                    assunto=f"TAI - {nome_disciplina} ({solicitacao.tipo_suporte})",
                    relatorio=solicitacao.descricao
                )
                self.session.add(novo_atendimento)
                self.session.commit()
                self.session.refresh(novo_atendimento)
                atendimento_criado_id = novo_atendimento.id

                assoc_existente = self.session.exec(
                    select(AlunoAtendimento).where(
                        AlunoAtendimento.aluno_id == solicitacao.id_aluno,
                        AlunoAtendimento.atendimento_id == novo_atendimento.id
                    )
                ).first()
                if not assoc_existente:
                    assoc = AlunoAtendimento(aluno_id=solicitacao.id_aluno, atendimento_id=novo_atendimento.id)
                    self.session.add(assoc)
                    self.session.commit()
            else:
                atendimento_existente.data_atendimento = data_escolhida
                atendimento_existente.status = StatusAtendimento.AGENDADO
                atendimento_existente.modalidade = modalidade_enum
                if id_sala is not None:
                    atendimento_existente.id_sala = id_sala
                if id_horario is not None:
                    atendimento_existente.id_horario = id_horario
                if link_ca_online is not None:
                    atendimento_existente.link_ca_online = link_ca_online.strip()[:500] or None
                if id_prof_resolvido:
                    atendimento_existente.id_professor = id_prof_resolvido
                self.session.add(atendimento_existente)
                self.session.commit()
                atendimento_criado_id = atendimento_existente.id

        disciplina = self.session.get(Disciplina, solicitacao.id_disciplina)
        disc_nome = disciplina.nome if disciplina else "Atendimento"

        # Dispara notificações usando NotificationService
        try:
            usuario_aluno = self.session.get(Usuario, solicitacao.id_aluno)
            aluno_nome = usuario_aluno.nome if usuario_aluno else "Aluno"
            
            if status_normalizado == StatusSolicitacao.APROVADO.value:
                detalhes_parts = [data_escolhida.strftime("%d/%m/%Y")]
                if horario_inicio:
                    detalhes_parts.append(horario_inicio.strftime("%H:%M"))
                if sala:
                    detalhes_parts.append(sala.strip())
                self.notification_service.notificar_professor_aprovou_solicitacao(
                    aluno_id=solicitacao.id_aluno,
                    aluno_nome=aluno_nome,
                    disciplina_nome=disc_nome,
                    atendimento_id=atendimento_criado_id,
                    detalhes=" · ".join(detalhes_parts),
                )
            else:
                self.notification_service.notificar_professor_negou_solicitacao(
                    aluno_id=solicitacao.id_aluno,
                    disciplina_nome=disc_nome,
                    motivo=motivo,
                )
            
            # Notificar mediador
            if solicitacao.id_mediador:
                titulo = f"Solicitação TAI {status_normalizado}: {disc_nome}"
                mensagem = f"A solicitação do aluno {aluno_nome} para a disciplina {disc_nome} foi {status_normalizado.lower()} pelo professor."
                self.notification_service.notificar_usuario(
                    usuario_id=solicitacao.id_mediador,
                    titulo=titulo,
                    mensagem=mensagem,
                    link_destino=f"/ca/{atendimento_criado_id}" if atendimento_criado_id else "/mediador",
                )
                
        except Exception as exc:
            logger.error(f"[NOTIFICAÇÕES] Erro ao disparar notificação de decisão: {exc}")

        return {
            "id": solicitacao.id,
            "atendimento_id": atendimento_criado_id,
            "id_aluno": solicitacao.id_aluno,
            "id_disciplina": solicitacao.id_disciplina,
            "disciplina_nome": disciplina.nome if disciplina else "",
            "tipo_suporte": solicitacao.tipo_suporte,
            "descricao": solicitacao.descricao,
            "data_preferencial": solicitacao.data_preferencial.isoformat() if solicitacao.data_preferencial else None,
            "status": solicitacao.status.value if hasattr(solicitacao.status, "value") else str(solicitacao.status),
            "id_mediador": solicitacao.id_mediador,
            "tem_selo": bool(solicitacao.id_mediador),
            "message": f"Solicitação #{solicitacao.id} aprovada e atendimento agendado com sucesso!" if status_normalizado == "Aprovado" else f"Solicitação #{solicitacao.id} recusada."
        }

    def _verificar_acesso_solicitacao(self, solicitacao: Solicitacao, current_user) -> None:
        if current_user is None:
            return
        if getattr(current_user, "role", None) in ("admin", "mediador"):
            return
        if solicitacao.id_aluno == getattr(current_user, "id", None):
            return
        raise HTTPException(status_code=403, detail="Acesso negado a esta solicitação.")

    def buscar_por_id(self, solicitacao_id: int, current_user=None):
        solicitacao = self.repository.get_by_id(solicitacao_id)
        if not solicitacao:
            raise HTTPException(status_code=404, detail="Solicitacao não encontrada")
        self._verificar_acesso_solicitacao(solicitacao, current_user)

        disciplina = self.session.get(Disciplina, solicitacao.id_disciplina)
        return {
            "id": solicitacao.id,
            "id_aluno": solicitacao.id_aluno,
            "id_disciplina": solicitacao.id_disciplina,
            "disciplina_nome": disciplina.nome if disciplina else "",
            "tipo_suporte": solicitacao.tipo_suporte,
            "descricao": solicitacao.descricao,
            "data_preferencial": solicitacao.data_preferencial.isoformat() if solicitacao.data_preferencial else None,
            "status": solicitacao.status.value if hasattr(solicitacao.status, "value") else str(solicitacao.status),
        }

    def editar_solicitacao(self, solicitacao_id: int, dados, current_user=None):
        solicitacao = self.repository.get_by_id(solicitacao_id)
        if not solicitacao:
            raise HTTPException(status_code=404, detail="Solicitacao não encontrada")
        self._verificar_acesso_solicitacao(solicitacao, current_user)

        status_atual = solicitacao.status.value if hasattr(solicitacao.status, "value") else str(solicitacao.status)
        role = getattr(current_user, "role", None)
        if role == "aluno" and status_atual != StatusSolicitacao.PENDENTE.value:
            # Permite apenas cancelar, se for o caso; não altera dados de solicitação já avaliada
            if getattr(dados, "status", None) != StatusSolicitacao.CANCELADO.value:
                raise HTTPException(
                    status_code=400,
                    detail="Não é possível editar uma solicitação que já foi avaliada.",
                )

        try:
            if getattr(dados, "disciplina", None):
                disc = self.repository.get_disciplina_by_nome(dados.disciplina)
                if disc:
                    solicitacao.id_disciplina = disc.id
                elif str(dados.disciplina).isdigit():
                    solicitacao.id_disciplina = int(dados.disciplina)
            elif getattr(dados, "id_disciplina", None):
                solicitacao.id_disciplina = dados.id_disciplina

            if getattr(dados, "tipo_suporte", None) is not None:
                solicitacao.tipo_suporte = dados.tipo_suporte
            if getattr(dados, "descricao", None) is not None:
                solicitacao.descricao = dados.descricao
            if getattr(dados, "data_preferencial", None) is not None:
                data_iso = dados.data_preferencial.isoformat() if hasattr(dados.data_preferencial, "isoformat") else str(dados.data_preferencial)
                if data_iso and is_fim_de_semana(data_iso):
                    raise HTTPException(
                        status_code=400,
                        detail=f"Não é permitido solicitar atendimento aos sábados ou domingos. Data: {data_iso}"
                    )
                if data_iso and is_feriado_ou_recesso(data_iso):
                    raise HTTPException(
                        status_code=400,
                        detail=f"Não é permitido solicitar atendimento em dias de feriado ou recesso. Data: {data_iso}"
                    )
                solicitacao.data_preferencial = dados.data_preferencial
            if getattr(dados, "status", None) is not None:
                solicitacao.status = dados.status

            atualizada = self.repository.update(solicitacao)

            # Atualiza o atendimento vinculado se houver
            atendimento = self.session.exec(
                select(Atendimento).where(Atendimento.id_solicitacao == solicitacao.id)
            ).first()
            if atendimento:
                if solicitacao.data_preferencial:
                    atendimento.data_atendimento = solicitacao.data_preferencial
                atendimento.id_disciplina = solicitacao.id_disciplina
                self.session.add(atendimento)
                self.session.commit()

            disciplina = self.session.get(Disciplina, solicitacao.id_disciplina)
            return {
                "id": atualizada.id,
                "id_aluno": atualizada.id_aluno,
                "id_disciplina": atualizada.id_disciplina,
                "disciplina_nome": disciplina.nome if disciplina else "",
                "tipo_suporte": atualizada.tipo_suporte,
                "descricao": atualizada.descricao,
                "data_preferencial": atualizada.data_preferencial.isoformat() if atualizada.data_preferencial else None,
                "status": atualizada.status.value if hasattr(atualizada.status, "value") else str(atualizada.status),
            }
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Erro ao editar solicitação {solicitacao_id}: {str(e)}")
            raise HTTPException(status_code=400, detail=f"Erro ao atualizar solicitação: {str(e)}")

    def deletar_solicitacao(self, solicitacao_id: int, current_user=None):
        solicitacao = self.repository.get_by_id(solicitacao_id)
        if not solicitacao:
            raise HTTPException(status_code=404, detail="Solicitacao não encontrada")
        self._verificar_acesso_solicitacao(solicitacao, current_user)

        status_atual = solicitacao.status.value if hasattr(solicitacao.status, "value") else str(solicitacao.status)
        if getattr(current_user, "role", None) == "aluno" and status_atual != StatusSolicitacao.PENDENTE.value:
            raise HTTPException(
                status_code=400,
                detail="Não é possível excluir uma solicitação que já foi avaliada.",
            )

        self.repository.delete(solicitacao)
        return {"ok": True}
