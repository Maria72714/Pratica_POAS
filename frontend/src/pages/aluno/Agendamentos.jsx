import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCalendarDays,
  faClock,
  faUser,
  faLocationDot,
  faCommentDots,
  faXmark,
  faArrowUpRightFromSquare,
  faUsers,
} from "@fortawesome/free-solid-svg-icons";
import { abrirNoGoogleCalendar } from "../../utils/googleCalendar";
import CalendarioAtendimentos from "../../components/CalendarioAtendimentos";
import {
  buscarAtendimentos,
  cancelarAtendimento,
} from "../../services/aluno/agendamento";
import {
  buscarSolicitacoes,
  editarSolicitacao,
} from "../../services/aluno/solicitacao";
import ChatAtendimento from "../../components/ChatAtendimento";
import PageShell from "../../components/ui/PageShell";
import PageHeader from "../../components/ui/PageHeader";
import Loading from "../../components/ui/Loading";
import ConfirmModal from "../../components/ui/ConfirmModal";
import { useToast } from "../../context/ToastContext";
import {
  normalizarStatusAtendimento,
  classeBadgeStatus,
} from "../../utils/statusAtendimento";

function formatarDataBR(iso) {
  if (!iso) return "Data a definir";
  const [ano, mes, dia] = String(iso).split("T")[0].split("-");
  if (ano && mes && dia) return `${dia}/${mes}/${ano}`;
  return iso;
}

function formatarHorario(inicio, termino) {
  const corta = (v) => (v ? String(v).slice(0, 5) : "");
  if (inicio && termino) return `${corta(inicio)} às ${corta(termino)}`;
  return corta(inicio || termino) || null;
}

const Agendamentos = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const [agendamentos, setAgendamentos] = useState([]);
  const [carregando, setCarregando] = useState(true);

  const [abaAtiva, setAbaAtiva] = useState("proximos");
  const [modoVisualizacao, setModoVisualizacao] = useState("calendario"); // 'calendario' ou 'lista'
  const [chatAtendimentoId, setChatAtendimentoId] = useState(null);
  const [chatTitulo, setChatTitulo] = useState("Chat do Atendimento");
  const [modalCancelar, setModalCancelar] = useState(null); // item id
  const [cancelando, setCancelando] = useState(false);

  useEffect(() => {
    const dadosUsuario =
      localStorage.getItem("usuario") || localStorage.getItem("suap_user");
    if (!dadosUsuario) {
      setCarregando(false);
      return;
    }
    try {
      const usuario = JSON.parse(dadosUsuario);
      if (!usuario?.matricula) {
        setCarregando(false);
        return;
      }

      Promise.allSettled([
        buscarAtendimentos(usuario.matricula),
        buscarSolicitacoes(usuario.matricula),
      ]).then(([resAtend, resSol]) => {
        const listaAtend =
          resAtend.status === "fulfilled" && Array.isArray(resAtend.value)
            ? resAtend.value
            : [];
        const listaSol =
          resSol.status === "fulfilled" && Array.isArray(resSol.value)
            ? resSol.value
            : [];

        const formatados = [];

        listaAtend.forEach((item) => {
          formatados.push({
            id: `atend-${item.id}`,
            disciplina:
              item.disciplina_nome ||
              item.assunto
                ?.split("|")?.[0]
                ?.replace("Disciplina:", "")
                ?.replace("TAI -", "")
                ?.trim() ||
              item.disciplina ||
              "Atendimento",
            tipo: item.tipo_atendimento || "TAI",
            status: normalizarStatusAtendimento(item.status),
            data: item.data_atendimento
              ? String(item.data_atendimento).split("T")[0]
              : "",
            horario:
              formatarHorario(item.horario_inicio, item.horario_termino) ||
              item.horario ||
              "Horário agendado",
            local: item.sala_nome || item.sala || item.local || "Campus IFRN",
            assunto: item.assunto || item.relatorio || "",
            professor: item.professor_nome || "",
            modalidade: item.modalidade || "",
            link_ca_online: item.link_ca_online || "",
            total_alunos: item.total_alunos ?? 0,
            aberto: !!item.aberto,
            podeCancelar: item.pode_cancelar !== false,
          });
        });

        listaSol.forEach((item) => {
          const dataSol =
            item.data_preferencial || item.data || item.data_atendimento;
          if (dataSol) {
            const dataIso = String(dataSol).split("T")[0];
            const statusNorm = normalizarStatusAtendimento(item.status);

            const discSol = (
              item.disciplina ||
              item.disciplina_nome ||
              ""
            )
              .trim()
              .toLowerCase();
            const jaExiste =
              Boolean(discSol) &&
              formatados.some(
                (f) =>
                  f.data === dataIso &&
                  f.disciplina.toLowerCase().includes(discSol),
              );
            if (!jaExiste) {
              formatados.push({
                id: `sol-${item.id}`,
                disciplina:
                  item.disciplina || item.disciplina_nome || "Atendimento TAI",
                tipo: "TAI",
                status: statusNorm,
                data: dataIso,
                horario: "Horário preferencial",
                local: "Apoio TAI",
                assunto:
                  item.descricao || item.tipo_suporte || "Solicitação TAI",
              });
            }
          }
        });

        setAgendamentos(formatados);
      }).finally(() => setCarregando(false));
    } catch (e) {
      console.error(e);
      setCarregando(false);
    }
  }, []);

  const handleCancelarAgendamento = (id) => {
    setModalCancelar(id);
  };

  const confirmarCancelamento = async () => {
    if (!modalCancelar) return;
    const id = modalCancelar;
    setCancelando(true);
    try {
      const idStr = String(id);
      if (idStr.startsWith("atend-")) {
        const atendimentoId = idStr.replace("atend-", "");
        await cancelarAtendimento(atendimentoId);
      } else if (idStr.startsWith("sol-")) {
        const solicitacaoId = idStr.replace("sol-", "");
        await editarSolicitacao(solicitacaoId, { status: "Cancelado" });
      }
      setAgendamentos((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, status: "Cancelado" } : item,
        ),
      );
      toast.success("Agendamento cancelado com sucesso.");
      setModalCancelar(null);
    } catch (e) {
      console.error(e);
      toast.error(e?.message || "Não foi possível cancelar. Tente novamente.");
    } finally {
      setCancelando(false);
    }
  };

  // Filtros baseados nas abas
  const proximos = agendamentos.filter(
    (a) => a.status === "Confirmado" || a.status === "Pendente",
  );

  const historico = agendamentos.filter(
    (a) => a.status === "Concluído" || a.status === "Cancelado",
  );

  const listaExibida = abaAtiva === "proximos" ? proximos : historico;

  // Cálculos dinâmicos
  const concluidosCount = agendamentos.filter(
    (a) => a.status === "Concluído",
  ).length;
  const totalAgendamentos = agendamentos.length;
  const taxaComparecimento =
    totalAgendamentos > 0
      ? Math.round((concluidosCount / totalAgendamentos) * 100)
      : 0;

  const handleAbrirChat = (item) => {
    if (!item) return;
    let numId = null;
    if (typeof item.id === "number") {
      numId = item.id;
    } else if (typeof item.id === "string" && item.id.startsWith("atend-")) {
      const clean = item.id.replace("atend-", "");
      if (clean && !isNaN(clean)) numId = parseInt(clean, 10);
    }
    if (numId) {
      setChatAtendimentoId(numId);
      setChatTitulo(item.disciplina || item.assunto || "Atendimento TAI");
    } else {
      toast.info("O chat fica disponível assim que a solicitação for aprovada pelo professor.");
    }
  };

  const toggleModo = (
    <div className="flex items-center bg-white/15 p-1 rounded-xl">
      <button
        type="button"
        onClick={() => setModoVisualizacao("calendario")}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
          modoVisualizacao === "calendario"
            ? "bg-white text-emerald-800 shadow-xs"
            : "text-white/90 hover:text-white"
        }`}
      >
        Calendário
      </button>
      <button
        type="button"
        onClick={() => setModoVisualizacao("lista")}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
          modoVisualizacao === "lista"
            ? "bg-white text-emerald-800 shadow-xs"
            : "text-white/90 hover:text-white"
        }`}
      >
        Lista
      </button>
    </div>
  );

  return (
    <PageShell>
      <PageHeader
        role="aluno"
        title="Meus Agendamentos"
        subtitle="Acompanhe seus horários integrados ao calendário acadêmico do IFRN."
        actions={toggleModo}
      />

      {carregando ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm">
          <Loading texto="Carregando agendamentos..." />
        </div>
      ) : (
        <>
      {/* Métricas */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
          <p className="text-xs font-medium text-gray-500 mb-1">
            Próximos Atendimentos
          </p>
          <p className="text-3xl font-bold text-emerald-600">
            {proximos.length}
          </p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
          <p className="text-xs font-medium text-gray-500 mb-1">
            Atendimentos Concluídos
          </p>
          <p className="text-3xl font-bold text-gray-800">{concluidosCount}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
          <p className="text-xs font-medium text-gray-500 mb-1">
            Taxa de Comparecimento
          </p>
          <p className="text-3xl font-bold text-gray-800">
            {taxaComparecimento}%
          </p>
        </div>
      </div>

      {/* Visualização de Calendário vs Lista */}
      {modoVisualizacao === "calendario" ? (
        <CalendarioAtendimentos
          agendamentos={agendamentos}
          onCancelarAgendamento={handleCancelarAgendamento}
          onAbrirChat={handleAbrirChat}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          {/* Navegação entre Abas */}
          <div className="flex border-b border-gray-100 text-sm font-medium">
            <button
              onClick={() => setAbaAtiva("proximos")}
              className={`flex-1 py-4 text-center border-b-2 transition-colors ${
                abaAtiva === "proximos"
                  ? "border-emerald-600 text-emerald-600 font-semibold"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              Próximos Agendamentos ({proximos.length})
            </button>
            <button
              onClick={() => setAbaAtiva("historico")}
              className={`flex-1 py-4 text-center border-b-2 transition-colors ${
                abaAtiva === "historico"
                  ? "border-emerald-600 text-emerald-600 font-semibold"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              Histórico ({historico.length})
            </button>
          </div>

          {/* Conteúdo da Lista */}
          <div className="p-6 space-y-4">
            {listaExibida.length === 0 ? (
              <p className="text-center py-8 text-gray-400 text-sm">
                Nenhum agendamento encontrado nesta seção.
              </p>
            ) : (
              listaExibida.map((item) => (
                <div
                  key={item.id}
                  className="border border-gray-200 rounded-xl p-5 space-y-4 bg-white"
                >
                  {/* Cabeçalho do Card */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-gray-900">
                      {item.disciplina}
                    </h3>
                    {item.tipo && (
                      <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                        {item.tipo}
                      </span>
                    )}
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded ${classeBadgeStatus(item.status)}`}
                    >
                      {normalizarStatusAtendimento(item.status)}
                    </span>
                  </div>

                  {/* Informações detalhadas */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs text-gray-600">
                    <div className="flex items-center gap-1.5">
                      <FontAwesomeIcon
                        icon={faUser}
                        className="w-4 h-4 text-gray-400 shrink-0"
                      />
                      <span>
                        {item.professor || "Professor(a) responsável"}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <FontAwesomeIcon
                        icon={faCalendarDays}
                        className="w-4 h-4 text-gray-400 shrink-0"
                      />
                      <span>{formatarDataBR(item.data)}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <FontAwesomeIcon
                        icon={faClock}
                        className="w-4 h-4 text-gray-400 shrink-0"
                      />
                      <span>{item.horario}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <FontAwesomeIcon
                        icon={faLocationDot}
                        className="w-4 h-4 text-gray-400 shrink-0"
                      />
                      <span>{item.local}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <FontAwesomeIcon
                        icon={faUsers}
                        className="w-4 h-4 text-gray-400 shrink-0"
                      />
                      <span>
                        {item.total_alunos}{" "}
                        {item.total_alunos === 1
                          ? "aluno inscrito"
                          : "alunos inscritos"}
                      </span>
                    </div>
                  </div>

                  {/* Assunto */}
                  <div className="bg-gray-50 rounded-lg p-3 text-xs">
                    <p className="font-semibold text-gray-700 mb-0.5">
                      Assunto:
                    </p>
                    <p className="text-gray-600">{item.assunto}</p>
                  </div>

                  {/* Botões de Ação */}
                  {abaAtiva === "proximos" && (
                    <div className="flex items-center gap-3 pt-1">
                      <button
                        onClick={() => {
                          const res = abrirNoGoogleCalendar(item);
                          if (!res.ok) toast.error(res.erro);
                        }}
                        className="flex-1 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5"
                      >
                        <FontAwesomeIcon
                          icon={faCalendarDays}
                          className="w-3.5 h-3.5"
                        />
                        Adicionar ao Google Calendar
                      </button>
                      {/* CA Online: disponível quando o professor informa o link */}
                      {item.link_ca_online && (
                        <a
                          href={item.link_ca_online}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="py-2 px-3 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700"
                          title="Abrir o CA Online"
                        >
                          <FontAwesomeIcon
                            icon={faArrowUpRightFromSquare}
                            className="w-3.5 h-3.5 shrink-0"
                          />
                          CA Online
                        </a>
                      )}
                      {/* Página específica do CA */}
                      {item.id?.toString().startsWith("atend-") && (
                        <button
                          onClick={() =>
                            navigate(`/ca/${item.id.replace("atend-", "")}`)
                          }
                          className="py-2 px-3 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700"
                          title="Abrir a página do CA"
                        >
                          <FontAwesomeIcon
                            icon={faArrowUpRightFromSquare}
                            className="w-3.5 h-3.5 shrink-0"
                          />
                          Ver CA
                        </button>
                      )}
                      {/* Botão de Chat: só para atendimentos reais (prefixo "atend-") */}
                      {item.id?.toString().startsWith("atend-") && (
                        <button
                          onClick={() => {
                            const numId = parseInt(
                              item.id.replace("atend-", ""),
                              10,
                            );
                            setChatAtendimentoId(numId);
                            setChatTitulo(item.disciplina || "Atendimento TAI");
                          }}
                          className={`py-2 px-3 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
                            chatAtendimentoId ===
                            parseInt(item.id.replace("atend-", ""), 10)
                              ? "bg-emerald-600 text-white"
                              : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                          }`}
                          title="Abrir chat deste atendimento"
                        >
                          <FontAwesomeIcon
                            icon={faCommentDots}
                            className="w-3.5 h-3.5"
                          />
                          Chat
                        </button>
                      )}
                      {item.podeCancelar !== false && (
                        <button
                          onClick={() => handleCancelarAgendamento(item.id)}
                          className="py-2 px-4 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-semibold rounded-lg transition-colors"
                        >
                          <FontAwesomeIcon
                            icon={faXmark}
                            className="w-3 h-3 mr-1"
                          />
                          Cancelar
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
        </>
      )}

      {chatAtendimentoId && (
        <ChatAtendimento
          atendimentoId={chatAtendimentoId}
          titulo={chatTitulo}
          abertoInicial={true}
          onFechar={() => setChatAtendimentoId(null)}
        />
      )}

      <ConfirmModal
        open={Boolean(modalCancelar)}
        title="Cancelar agendamento?"
        description="Esta ação cancelará sua participação neste atendimento/solicitação. Deseja continuar?"
        confirmLabel="Sim, cancelar"
        cancelLabel="Voltar"
        variant="danger"
        loading={cancelando}
        onConfirm={confirmarCancelamento}
        onClose={() => setModalCancelar(null)}
      />
    </PageShell>
  );
};

export default Agendamentos;
