import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCalendarDays,
  faClipboardList,
  faList,
  faCheck,
  faClock,
  faComments,
  faCircleInfo,
  faShieldHalved,
  faArrowUpRightFromSquare,
  faLocationDot,
  faTag,
  faUsers,
  faVideo,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import {
  buscarAtendimentosProfessor,
  editarAtendimentoProfessor,
} from "../../services/professor/agendamento";
import { buscarHorariosProfessor } from "../../services/professor/horarios";
import { buscarSalasDisponiveis, lerUsuarioLocal } from "../../services/api";
import {
  buscarSolicitacoesPendentes,
  decidirSolicitacao,
} from "../../services/aluno/solicitacao";
import { useNavigate, useSearchParams } from "react-router-dom";
import CalendarioAtendimentos from "../../components/CalendarioAtendimentos";
import ChatAtendimento from "../../components/ChatAtendimento";
import PageShell from "../../components/ui/PageShell";
import PageHeader from "../../components/ui/PageHeader";
import Loading from "../../components/ui/Loading";
import ConfirmModal from "../../components/ui/ConfirmModal";
import { useToast } from "../../context/ToastContext";
import {
  getEventoDoDia,
  isFeriadoOuRecesso,
  isFimDeSemana,
} from "../../data/calendarioAcademico";
import {
  normalizarStatusAtendimento,
  classeBadgeStatus,
} from "../../utils/statusAtendimento";

function proximoDiaUtilISO(baseISO = null) {
  const hoje = baseISO ? new Date(`${String(baseISO).split("T")[0]}T12:00:00`) : new Date();
  while (hoje.getDay() === 0 || hoje.getDay() === 6) {
    hoje.setDate(hoje.getDate() + 1);
  }
  const y = hoje.getFullYear();
  const m = String(hoje.getMonth() + 1).padStart(2, "0");
  const d = String(hoje.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const ProfessorAtendimentos = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const [appointments, setAppointments] = useState([]);
  const [solicitacoesPendentes, setSolicitacoesPendentes] = useState([]);
  const [horariosProfessor, setHorariosProfessor] = useState([]);
  const [salasDisponiveis, setSalasDisponiveis] = useState([]);
  const [modalLinkCA, setModalLinkCA] = useState(null); // { id, link_atual }
  const [linkCAInput, setLinkCAInput] = useState("");
  const [salvandoLink, setSalvandoLink] = useState(false);
  const [loading, setLoading] = useState(true);
  const [processandoId, setProcessandoId] = useState(null);
  const [erro, setErro] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const abaInicial = searchParams.get("tab");
  const modoVisualizacao =
    abaInicial === "solicitacoes" || abaInicial === "lista"
      ? abaInicial
      : "calendario";
  const [chatAtendimentoId, setChatAtendimentoId] = useState(null);
  const [chatTitulo, setChatTitulo] = useState("Chat do Atendimento");

  // Modal de Aprovação e Agendamento de Solicitação TAI
  const [modalAprovarSol, setModalAprovarSol] = useState(null);
  const [agendamentoForm, setAgendamentoForm] = useState({
    data_atendimento: "",
    horario_inicio: "",
    horario_termino: "",
    sala: "",
    modalidade: "Presencial",
    link_ca_online: "",
  });

  // Modal de Recusa de Solicitação TAI
  const [modalRecusarSol, setModalRecusarSol] = useState(null);

  // Modal de Conclusão / Cancelamento na Lista de Atendimentos
  const [modalConcluirAtend, setModalConcluirAtend] = useState(null);
  const [modalCancelarAtend, setModalCancelarAtend] = useState(null);

  const mudarModo = (modo) => {
    if (modo === "calendario") setSearchParams({}, { replace: true });
    else setSearchParams({ tab: modo }, { replace: true });
  };

  const usuario = lerUsuarioLocal(null);

  const carregarDados = async () => {
    try {
      setErro("");
      if (!usuario?.matricula) {
        setErro("Matrícula do professor não encontrada.");
        return;
      }

      setLoading(true);
      const [dadosAgendamentos, dadosSolicitacoes, dadosHorarios, dadosSalas] =
        await Promise.all([
          buscarAtendimentosProfessor(usuario.matricula).catch(() => []),
          buscarSolicitacoesPendentes().catch(() => []),
          buscarHorariosProfessor(usuario.matricula).catch(() => []),
          buscarSalasDisponiveis().catch(() => []),
        ]);

      setAppointments(
        Array.isArray(dadosAgendamentos) ? dadosAgendamentos : [],
      );
      setSolicitacoesPendentes(
        Array.isArray(dadosSolicitacoes) ? dadosSolicitacoes : [],
      );
      setHorariosProfessor(
        Array.isArray(dadosHorarios) ? dadosHorarios.filter((h) => h.ativo) : [],
      );
      setSalasDisponiveis(Array.isArray(dadosSalas) ? dadosSalas : []);
    } catch (error) {
      console.error("Erro ao buscar dados do professor:", error);
      setErro("Não foi possível carregar os dados.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregarDados();
  }, []);

  function formatarData(data) {
    if (!data) return "Data não informada";
    const [ano, mes, dia] = data.split("T")[0].split("-");
    if (ano && mes && dia) {
      return `${dia}/${mes}/${ano}`;
    }
    return data;
  }

  function formatarTexto(texto) {
    if (!texto) return "Não informado";
    return texto
      .toString()
      .replaceAll("_", " ")
      .toLowerCase()
      .replace(/\b\w/g, (letra) => letra.toUpperCase());
  }

  function formatarHorario(inicio, termino) {
    const corta = (v) => (v ? String(v).slice(0, 5) : "");
    if (inicio && termino) return `${corta(inicio)} às ${corta(termino)}`;
    return corta(inicio || termino) || null;
  }

  const handleAbrirChat = (item) => {
    if (!item) return;
    let numId = null;
    if (typeof item.id === "number") numId = item.id;
    else if (typeof item.id === "string") {
      const clean = item.id.replace("atend-", "").replace("sol-", "");
      if (clean && !isNaN(clean)) numId = parseInt(clean, 10);
    }
    if (numId) {
      setChatAtendimentoId(numId);
      setChatTitulo(item.assunto || item.disciplina || "Atendimento TAI");
    }
  };

  const abrirModalAprovacao = (sol) => {
    const dataBase = sol.data_preferencial
      ? String(sol.data_preferencial).split("T")[0]
      : proximoDiaUtilISO();
    setAgendamentoForm({
      data_atendimento: dataBase,
      horario_inicio: horariosProfessor[0]?.hora_inicio?.slice(0, 5) || "",
      horario_termino: horariosProfessor[0]?.hora_fim?.slice(0, 5) || "",
      sala: horariosProfessor[0]?.local || "",
      modalidade:
        horariosProfessor[0]?.modalidade === "Remoto" ? "Remoto" : "Presencial",
      link_ca_online: "",
    });
    setModalAprovarSol(sol);
  };

  const aplicarHorarioNoModal = (horarioId) => {
    const h = horariosProfessor.find((item) => String(item.id) === String(horarioId));
    if (!h) return;
    setAgendamentoForm((prev) => ({
      ...prev,
      sala: h.local || prev.sala,
      horario_inicio: (h.hora_inicio || "").slice(0, 5) || prev.horario_inicio,
      horario_termino: (h.hora_fim || "").slice(0, 5) || prev.horario_termino,
      modalidade: h.modalidade === "Remoto" ? "Remoto" : "Presencial",
    }));
  };

  const confirmarAprovacao = async (e) => {
    e.preventDefault();
    if (!modalAprovarSol) return;
    const { data_atendimento, horario_inicio, horario_termino, sala, modalidade, link_ca_online } =
      agendamentoForm;

    if (!data_atendimento) {
      toast.warning("Informe a data do atendimento.");
      return;
    }
    if (isFimDeSemana(data_atendimento)) {
      toast.warning("Não é permitido agendar atendimento aos sábados ou domingos.");
      return;
    }
    if (isFeriadoOuRecesso(data_atendimento)) {
      const ev = getEventoDoDia(data_atendimento);
      toast.warning(
        `Não é permitido agendar em feriado ou recesso${ev?.descricao ? ` (${ev.descricao})` : ""}.`,
      );
      return;
    }
    if ((horario_inicio && !horario_termino) || (!horario_inicio && horario_termino)) {
      toast.warning("Informe tanto o horário de início quanto o de término.");
      return;
    }
    if (link_ca_online.trim()) {
      try {
        new URL(link_ca_online.trim());
      } catch {
        toast.warning("Informe uma URL válida para o link do CA Online.");
        return;
      }
    }

    setProcessandoId(modalAprovarSol.id);
    try {
      const profId = usuario?.id || usuario?.matricula || null;
      await decidirSolicitacao(modalAprovarSol.id, {
        status: "Aprovado",
        id_professor: profId,
        data_atendimento,
        horario_inicio: horario_inicio || null,
        horario_termino: horario_termino || null,
        sala: sala.trim() || null,
        modalidade,
        link_ca_online: link_ca_online.trim() || null,
      });
      setModalAprovarSol(null);
      await carregarDados();
      toast.success(
        `Solicitação #${modalAprovarSol.id} aprovada e atendimento agendado!`,
      );
    } catch (err) {
      toast.error(err.message || "Erro ao aprovar solicitação.");
    } finally {
      setProcessandoId(null);
    }
  };

  const confirmarRecusa = async (motivo) => {
    if (!modalRecusarSol) return;
    setProcessandoId(modalRecusarSol.id);
    try {
      const profId = usuario?.id || usuario?.matricula || null;
      await decidirSolicitacao(modalRecusarSol.id, {
        status: "Recusado",
        id_professor: profId,
        motivo: motivo || null,
      });
      setModalRecusarSol(null);
      await carregarDados();
      toast.info(`Solicitação #${modalRecusarSol.id} recusada.`);
    } catch (err) {
      toast.error(err.message || "Erro ao recusar solicitação.");
    } finally {
      setProcessandoId(null);
    }
  };

  const confirmarConclusaoAtendimento = async (relatorioTexto) => {
    if (!modalConcluirAtend) return;
    setProcessandoId(modalConcluirAtend.id);
    try {
      const payload = { status: "Concluído" };
      if (relatorioTexto) payload.relatorio = relatorioTexto;
      await editarAtendimentoProfessor(modalConcluirAtend.id, payload);
      setModalConcluirAtend(null);
      await carregarDados();
      toast.success("Atendimento marcado como concluído!");
    } catch (err) {
      toast.error(err.message || "Não foi possível concluir o atendimento.");
    } finally {
      setProcessandoId(null);
    }
  };

  const confirmarCancelamentoAtendimento = async () => {
    if (!modalCancelarAtend) return;
    setProcessandoId(modalCancelarAtend.id);
    try {
      await editarAtendimentoProfessor(modalCancelarAtend.id, {
        status: "Cancelado",
      });
      setModalCancelarAtend(null);
      await carregarDados();
      toast.success("Atendimento cancelado.");
    } catch (err) {
      toast.error(err.message || "Não foi possível cancelar o atendimento.");
    } finally {
      setProcessandoId(null);
    }
  };

  const handleAbrirModalLinkCA = (atendimento) => {
    setLinkCAInput(atendimento.link_ca_online || "");
    setModalLinkCA({
      id: atendimento.id,
      link_atual: atendimento.link_ca_online,
    });
  };

  const handleSalvarLinkCA = async () => {
    if (!linkCAInput.trim()) return;
    // Validação básica de URL
    try {
      new URL(linkCAInput.trim());
    } catch {
      toast.warning("Por favor, insira uma URL válida (ex.: https://zoom.us/j/...)");
      return;
    }
    setSalvandoLink(true);
    try {
      await editarAtendimentoProfessor(modalLinkCA.id, {
        link_ca_online: linkCAInput.trim(),
      });
      setAppointments((prev) =>
        prev.map((a) =>
          a.id === modalLinkCA.id
            ? { ...a, link_ca_online: linkCAInput.trim() }
            : a,
        ),
      );
      setModalLinkCA(null);
      toast.success("Link do CA Online salvo com sucesso!");
    } catch (err) {
      toast.error(err.message || "Erro ao salvar o link.");
    } finally {
      setSalvandoLink(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        role="professor"
        title="Meus Atendimentos"
        subtitle="Consulte sua agenda, gerencie atendimentos e avalie as solicitações TAI recebidas."
      />

      <div className="space-y-4">
        {/* Barra de Seleção de Visualização */}
        <div className="flex items-center justify-start">
          <div className="flex items-center bg-gray-100 p-1 rounded-xl flex-wrap gap-1">
            <button
              onClick={() => mudarModo("calendario")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                modoVisualizacao === "calendario"
                  ? "bg-white text-emerald-800 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <FontAwesomeIcon icon={faCalendarDays} className="w-3.5 h-3.5" />
              Calendário
            </button>

            <button
              onClick={() => mudarModo("lista")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                modoVisualizacao === "lista"
                  ? "bg-white text-emerald-800 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <FontAwesomeIcon icon={faList} className="w-3.5 h-3.5" />
              Meus Atendimentos ({appointments.length})
            </button>

            <button
              onClick={() => mudarModo("solicitacoes")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                modoVisualizacao === "solicitacoes"
                  ? "bg-white text-emerald-800 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <FontAwesomeIcon icon={faClipboardList} className="w-3.5 h-3.5" />
              Solicitações TAI
              {solicitacoesPendentes.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                  {solicitacoesPendentes.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* ── ABA 1: Calendário ── */}
        {modoVisualizacao === "calendario" && (
          <CalendarioAtendimentos
            agendamentos={appointments}
            onAbrirChat={handleAbrirChat}
          />
        )}

        {/* ── ABA 2: Lista de Atendimentos ── */}
        {modoVisualizacao === "lista" && (
          <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="p-3 sm:p-4">
              {loading ? (
                <Loading
                  texto="Carregando agendamentos..."
                  minHeight="min-h-[180px]"
                />
              ) : erro ? (
                <p className="text-red-600 bg-red-50 rounded-lg p-4 text-sm">
                  {erro}
                </p>
              ) : appointments.length === 0 ? (
                <p className="text-gray-500 text-sm py-6 text-center">
                  Você ainda não possui atendimentos agendados.
                </p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {appointments.map((atendimento) => (
                    <div
                      key={atendimento.id}
                      className="py-4 first:pt-2 last:pb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold text-gray-800 text-sm sm:text-base break-words">
                          {atendimento.assunto || "Atendimento sem assunto"}
                        </h3>
                        <p className="text-xs sm:text-sm text-gray-500 mt-1">
                          Atendimento #{atendimento.id}
                        </p>

                        <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3 text-xs sm:text-sm text-gray-600">
                          <span className="inline-flex items-center gap-1.5">
                            <FontAwesomeIcon
                              icon={faCalendarDays}
                              className="w-3.5 h-3.5 text-gray-400"
                            />
                            {formatarData(atendimento.data_atendimento)}
                          </span>
                          {formatarHorario(
                            atendimento.horario_inicio,
                            atendimento.horario_termino,
                          ) && (
                            <span className="inline-flex items-center gap-1.5">
                              <FontAwesomeIcon
                                icon={faClock}
                                className="w-3.5 h-3.5 text-gray-400"
                              />
                              {formatarHorario(
                                atendimento.horario_inicio,
                                atendimento.horario_termino,
                              )}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1.5">
                            <FontAwesomeIcon
                              icon={faLocationDot}
                              className="w-3.5 h-3.5 text-gray-400"
                            />
                            {formatarTexto(atendimento.modalidade)}
                          </span>
                          {atendimento.sala_nome && (
                            <span className="inline-flex items-center gap-1.5">
                              <FontAwesomeIcon
                                icon={faLocationDot}
                                className="w-3.5 h-3.5 text-gray-400"
                              />
                              {atendimento.sala_nome}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1.5">
                            <FontAwesomeIcon
                              icon={faTag}
                              className="w-3.5 h-3.5 text-gray-400"
                            />
                            {formatarTexto(atendimento.tipo_atendimento)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <FontAwesomeIcon
                              icon={faUsers}
                              className="w-3.5 h-3.5 text-gray-400"
                            />
                            {atendimento.total_alunos ?? 0}{" "}
                            {(atendimento.total_alunos ?? 0) === 1
                              ? "aluno inscrito"
                              : "alunos inscritos"}
                          </span>
                        </div>
                      </div>

                      <div className="sm:text-right shrink-0 flex flex-col items-end gap-2">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${classeBadgeStatus(atendimento.status)}`}
                        >
                          {normalizarStatusAtendimento(atendimento.status)}
                        </span>

                        {atendimento.id_mediador && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-bold border border-emerald-300">
                            <FontAwesomeIcon
                              icon={faShieldHalved}
                              className="w-3 h-3 shrink-0"
                            />
                            Selo do Mediador
                          </span>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 justify-end">
                          <button
                            onClick={() => navigate(`/ca/${atendimento.id}`)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 transition-colors"
                          >
                            <FontAwesomeIcon
                              icon={faArrowUpRightFromSquare}
                              className="w-3.5 h-3.5"
                            />
                            Ver CA
                          </button>

                          <button
                            onClick={() => {
                              setChatAtendimentoId(atendimento.id);
                              setChatTitulo(
                                atendimento.assunto || "Atendimento TAI",
                              );
                            }}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                              chatAtendimentoId === atendimento.id
                                ? "bg-emerald-600 text-white"
                                : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            <FontAwesomeIcon
                              icon={faComments}
                              className="w-3.5 h-3.5"
                            />
                            Chat
                          </button>

                          {atendimento.status === "Agendado" && (
                            <>
                              <button
                                onClick={() => setModalConcluirAtend(atendimento)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white transition-colors"
                                title="Concluir este atendimento"
                              >
                                <FontAwesomeIcon icon={faCheck} className="w-3 h-3" />
                                Concluir
                              </button>
                              <button
                                onClick={() => setModalCancelarAtend(atendimento)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 transition-colors"
                                title="Cancelar este atendimento"
                              >
                                <FontAwesomeIcon icon={faXmark} className="w-3 h-3" />
                                Cancelar
                              </button>
                            </>
                          )}
                        </div>

                        {/* Botão CA Online — só aparece para atendimentos remotos */}
                        {atendimento.modalidade === "Remoto" &&
                          !atendimento.link_ca_online && (
                            <button
                              onClick={() =>
                                handleAbrirModalLinkCA(atendimento)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors"
                            >
                              <FontAwesomeIcon
                                icon={faArrowUpRightFromSquare}
                                className="w-3.5 h-3.5"
                              />
                              + Link CA Online
                            </button>
                          )}
                        {atendimento.modalidade === "Remoto" &&
                          atendimento.link_ca_online && (
                            <div className="flex items-center gap-1.5 flex-wrap justify-end">
                              <a
                                href={atendimento.link_ca_online}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors"
                              >
                                <FontAwesomeIcon
                                  icon={faVideo}
                                  className="w-3.5 h-3.5"
                                />
                                CA Online
                              </a>
                              <button
                                onClick={() =>
                                  handleAbrirModalLinkCA(atendimento)
                                }
                                className="text-[10px] text-gray-400 hover:text-gray-600 underline"
                              >
                                alterar link
                              </button>
                            </div>
                          )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── ABA 3: Solicitações TAI Pendentes (O Professor é quem de fato aprova) ── */}
        {modoVisualizacao === "solicitacoes" && (
          <div className="space-y-4">
            {/* Box explicativo do fluxo */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center shrink-0">
                <FontAwesomeIcon
                  icon={faCircleInfo}
                  className="w-4 h-4 text-emerald-800"
                />
              </div>
              <div className="text-xs text-emerald-900 leading-relaxed">
                <p className="font-bold mb-0.5">
                  Aprovação e Agendamento de Atendimento TAI
                </p>
                <p>
                  As solicitações exibidas aqui já receberam o{" "}
                  <strong>selo de validação do Mediador</strong>. Ao aprovar,
                  você define a data, horário, sala e modalidade, e o
                  atendimento entra automaticamente na sua agenda e na do aluno.
                </p>
              </div>
            </div>

            {loading ? (
              <Loading texto="Carregando solicitações..." tamanho="sm" />
            ) : solicitacoesPendentes.length === 0 ? (
              <div className="bg-white rounded-lg sm:rounded-xl border border-gray-100 p-8 text-center text-gray-500">
                <p className="font-semibold text-gray-800 text-base mb-1">
                  Nenhuma solicitação TAI pendente no momento.
                </p>
                <p className="text-xs text-gray-400">
                  Todas as solicitações foram avaliadas.
                </p>
              </div>
            ) : (
              solicitacoesPendentes.map((sol) => (
                <div
                  key={sol.id}
                  className="bg-white rounded-lg sm:rounded-xl border border-gray-100 p-5 shadow-sm space-y-4"
                >
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                        Solicitação #{sol.id} • {sol.disciplina_nome}
                      </span>
                      <h3 className="text-base font-bold text-gray-900 mt-0.5">
                        {sol.tipo_suporte || "Suporte TAI"}
                      </h3>
                    </div>

                    {/* Selo do Mediador */}
                    {sol.tem_selo ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-300">
                        <FontAwesomeIcon
                          icon={faShieldHalved}
                          className="w-3.5 h-3.5 text-emerald-600"
                        />
                        Validado pelo Mediador{" "}
                        {sol.mediador_nome ? `(${sol.mediador_nome})` : ""}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-100 text-gray-600 text-xs font-medium border border-gray-200">
                        Sem selo do mediador (aprovação direta permitida)
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-gray-50 p-3.5 rounded-lg border border-gray-100">
                    <div>
                      <p className="text-gray-500 font-medium">Aluno:</p>
                      <p className="font-semibold text-gray-800">
                        {sol.aluno?.nome || "Não identificado"}
                      </p>
                      <p className="text-gray-500">
                        Matrícula: {sol.aluno?.matricula || "—"}
                      </p>
                      {sol.aluno?.email && (
                        <p className="text-gray-500">
                          E-mail: {sol.aluno.email}
                        </p>
                      )}
                    </div>
                    <div>
                      <p className="text-gray-500 font-medium">
                        Data Preferencial:
                      </p>
                      <p className="font-semibold text-emerald-800">
                        {sol.data_preferencial
                          ? formatarData(sol.data_preferencial)
                          : "A definir"}
                      </p>
                      {sol.descricao && (
                        <div className="mt-1">
                          <p className="text-gray-500 font-medium">
                            Descrição / Justificativa:
                          </p>
                          <p className="text-gray-700 italic">
                            "{sol.descricao}"
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Ações do Professor */}
                  <div className="flex items-center justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={processandoId === sol.id}
                      onClick={() => setModalRecusarSol(sol)}
                      className="px-4 py-2 text-xs font-semibold rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-50 transition-colors"
                    >
                      ✕ Recusar
                    </button>

                    <button
                      type="button"
                      disabled={processandoId === sol.id}
                      onClick={() => abrirModalAprovacao(sol)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-50 transition-colors shadow-xs"
                    >
                      <FontAwesomeIcon
                        icon={faCheck}
                        className="w-3.5 h-3.5"
                      />
                      Aprovar e Agendar
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Chat flutuante do atendimento */}
      {chatAtendimentoId && (
        <ChatAtendimento
          atendimentoId={chatAtendimentoId}
          titulo={chatTitulo}
          abertoInicial={true}
          onFechar={() => setChatAtendimentoId(null)}
        />
      )}

      {/* Modal: Adicionar/Editar Link CA Online */}
      {modalLinkCA && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-gray-900">
                {modalLinkCA.link_atual
                  ? "Alterar Link CA Online"
                  : "Adicionar Link CA Online"}
              </h2>
              <p className="text-xs text-gray-500 mt-1">
                Cole o link da reunião remota (Zoom, Google Meet, Microsoft
                Teams, etc). O aluno poderá acessar pelo calendário.
              </p>
            </div>

            <input
              type="url"
              value={linkCAInput}
              onChange={(e) => setLinkCAInput(e.target.value)}
              placeholder="https://zoom.us/j/123456789"
              className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              autoFocus
            />

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setModalLinkCA(null)}
                className="px-4 py-2 text-sm border border-gray-200 text-gray-600 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleSalvarLinkCA}
                disabled={!linkCAInput.trim() || salvandoLink}
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors font-semibold"
              >
                {salvandoLink ? "Salvando..." : "Salvar Link"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Aprovar e Agendar Solicitação TAI */}
      {modalAprovarSol && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !processandoId && setModalAprovarSol(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Solicitação #{modalAprovarSol.id} • {modalAprovarSol.disciplina_nome}
              </span>
              <h2 className="text-lg font-bold text-gray-900 mt-0.5">
                Aprovar e Definir Detalhes do Atendimento
              </h2>
              <p className="text-xs text-gray-500 mt-1">
                Aluno: <strong>{modalAprovarSol.aluno?.nome}</strong> • Suporte:{" "}
                {modalAprovarSol.tipo_suporte}
              </p>
            </div>

            <form onSubmit={confirmarAprovacao} className="space-y-4">
              {horariosProfessor.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Preencher com horário cadastrado (opcional)
                  </label>
                  <select
                    value=""
                    onChange={(e) => aplicarHorarioNoModal(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  >
                    <option value="">Selecionar janela de horário...</option>
                    {horariosProfessor.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.dia_semana} · {h.hora_inicio} às {h.hora_fim} · {h.local}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Data do Atendimento <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={agendamentoForm.data_atendimento}
                    onChange={(e) =>
                      setAgendamentoForm((f) => ({
                        ...f,
                        data_atendimento: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Modalidade
                  </label>
                  <select
                    value={agendamentoForm.modalidade}
                    onChange={(e) =>
                      setAgendamentoForm((f) => ({
                        ...f,
                        modalidade: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  >
                    <option value="Presencial">Presencial</option>
                    <option value="Remoto">Remoto</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Horário de início
                  </label>
                  <input
                    type="time"
                    value={agendamentoForm.horario_inicio}
                    onChange={(e) =>
                      setAgendamentoForm((f) => ({
                        ...f,
                        horario_inicio: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Horário de término
                  </label>
                  <input
                    type="time"
                    value={agendamentoForm.horario_termino}
                    onChange={(e) =>
                      setAgendamentoForm((f) => ({
                        ...f,
                        horario_termino: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Sala / Local
                </label>
                <input
                  type="text"
                  list="salas-professor-modal"
                  value={agendamentoForm.sala}
                  onChange={(e) =>
                    setAgendamentoForm((f) => ({ ...f, sala: e.target.value }))
                  }
                  placeholder="Ex.: Sala 12 - Bloco B"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                />
                <datalist id="salas-professor-modal">
                  {salasDisponiveis.map((s) => (
                    <option key={s.id} value={s.nome} />
                  ))}
                </datalist>
              </div>

              {agendamentoForm.modalidade === "Remoto" && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Link da videochamada (opcional)
                  </label>
                  <input
                    type="url"
                    value={agendamentoForm.link_ca_online}
                    onChange={(e) =>
                      setAgendamentoForm((f) => ({
                        ...f,
                        link_ca_online: e.target.value,
                      }))
                    }
                    placeholder="https://meet.google.com/..."
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={processandoId === modalAprovarSol.id}
                  onClick={() => setModalAprovarSol(null)}
                  className="px-4 py-2 text-sm border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={processandoId === modalAprovarSol.id}
                  className="px-5 py-2 text-sm bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-semibold disabled:opacity-60"
                >
                  {processandoId === modalAprovarSol.id
                    ? "Agendando..."
                    : "Confirmar e Agendar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Recusar Solicitação TAI */}
      <ConfirmModal
        open={Boolean(modalRecusarSol)}
        title={`Recusar solicitação #${modalRecusarSol?.id || ""}?`}
        description={`O aluno ${modalRecusarSol?.aluno?.nome || ""} será notificado sobre a recusa desta solicitação em ${modalRecusarSol?.disciplina_nome || ""}.`}
        confirmLabel="Recusar solicitação"
        cancelLabel="Voltar"
        variant="danger"
        loading={processandoId === modalRecusarSol?.id}
        showReason={true}
        requireReason={true}
        reasonLabel="Motivo da recusa (enviado ao aluno)"
        reasonPlaceholder="Ex.: Horário incompatível; sugiro solicitar para quarta-feira à tarde."
        onConfirm={confirmarRecusa}
        onClose={() => setModalRecusarSol(null)}
      />

      {/* Modal: Concluir Atendimento */}
      <ConfirmModal
        open={Boolean(modalConcluirAtend)}
        title="Concluir atendimento?"
        description="Após concluir, o aluno poderá avaliar este atendimento. Você pode registrar um breve relatório abaixo."
        confirmLabel="Concluir atendimento"
        cancelLabel="Cancelar"
        variant="primary"
        loading={processandoId === modalConcluirAtend?.id}
        showReason={true}
        requireReason={false}
        reasonLabel="Relatório do atendimento (opcional)"
        reasonPlaceholder="Conteúdos abordados, observações ou encaminhamentos..."
        initialReason={modalConcluirAtend?.relatorio || ""}
        onConfirm={confirmarConclusaoAtendimento}
        onClose={() => setModalConcluirAtend(null)}
      />

      {/* Modal: Cancelar Atendimento */}
      <ConfirmModal
        open={Boolean(modalCancelarAtend)}
        title="Cancelar este atendimento?"
        description="Os alunos inscritos receberão uma notificação informando o cancelamento."
        confirmLabel="Sim, cancelar"
        cancelLabel="Voltar"
        variant="danger"
        loading={processandoId === modalCancelarAtend?.id}
        onConfirm={confirmarCancelamentoAtendimento}
        onClose={() => setModalCancelarAtend(null)}
      />
    </PageShell>
  );
};

export default ProfessorAtendimentos;
