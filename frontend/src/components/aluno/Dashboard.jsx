import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpRightFromSquare,
  faCalendarDays,
  faCircleInfo,
  faClock,
  faCommentDots,
  faFileLines,
  faLocationDot,
  faPlus,
  faTriangleExclamation,
} from "@fortawesome/free-solid-svg-icons";
import { Link } from "react-router-dom";
import { buscarAtendimentos } from "../../services/aluno/agendamento";
import { buscarSolicitacoes } from "../../services/aluno/solicitacao";
import CardEstatisticas from "../CardEstatisticas";
import ChatAtendimento from "../ChatAtendimento";
import PageShell from "../ui/PageShell";
import PageHeader from "../ui/PageHeader";
import Loading from "../ui/Loading";

function formatarData(iso) {
  if (!iso) return "—";
  const [ano, mes, dia] = iso.split("T")[0].split("-");
  if (ano && mes && dia) {
    return `${dia}/${mes}/${ano}`;
  }
  return iso;
}

function formatarHorario(inicio, termino) {
  const corta = (v) => (v ? String(v).slice(0, 5) : "");
  if (inicio && termino) return `${corta(inicio)} às ${corta(termino)}`;
  return corta(inicio || termino) || null;
}

const lerUsuarioLocal = () => {
  try {
    return JSON.parse(
      localStorage.getItem("usuario") ||
        localStorage.getItem("suap_user") ||
        "{}",
    );
  } catch {
    return {};
  }
};

const Dashboard = () => {
  const [usuario, setUsuario] = useState(lerUsuarioLocal);
  const [atendimentos, setAtendimentos] = useState([]);
  const [solicitacoes, setSolicitacoes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [chatAtendimentoId, setChatAtendimentoId] = useState(null);
  const [chatTitulo, setChatTitulo] = useState("Chat do Atendimento");

  useEffect(() => {
    const onAtualizado = (e) => {
      setUsuario(e?.detail || lerUsuarioLocal());
    };
    window.addEventListener("pratica:usuario-atualizado", onAtualizado);
    return () => {
      window.removeEventListener("pratica:usuario-atualizado", onAtualizado);
    };
  }, []);

  const nomeCompleto = usuario?.nome || "Aluno";
  const primeiroNome = nomeCompleto.split(" ")[0];
  const matricula = usuario?.matricula;
  const pneeAprovado = !!usuario?.necessidades_especiais;
  const pneeStatus = usuario?.pnee_status || (pneeAprovado ? "approved" : "none");

  useEffect(() => {
    if (!matricula) {
      setLoading(false);
      return;
    }
    Promise.all([
      buscarAtendimentos(matricula).catch(() => []),
      buscarSolicitacoes(matricula).catch(() => []),
    ])
      .then(([a, s]) => {
        setAtendimentos(Array.isArray(a) ? a : []);
        setSolicitacoes(Array.isArray(s) ? s : []);
      })
      .finally(() => setLoading(false));
  }, [matricula]);

  // Estatísticas no formato padrão
  const pendentesCount = solicitacoes.filter(
    (s) => s.status === "Pendente",
  ).length;
  const aprovadasCount = solicitacoes.filter(
    (s) => s.status === "Aprovado",
  ).length;

  const stats = [
    { label: "Meus agendamentos", value: loading ? "—" : atendimentos.length },
    { label: "Solicitações pendentes", value: loading ? "—" : pendentesCount },
    { label: "Solicitações aprovadas", value: loading ? "—" : aprovadasCount },
    {
      label: "Total de solicitações",
      value: loading ? "—" : solicitacoes.length,
    },
  ];

  const proximosAtendimentos = atendimentos
    .filter((a) => {
      if (!a.data_atendimento) return true;
      const d = new Date(a.data_atendimento + "T23:59:59");
      return d >= new Date();
    })
    .slice(0, 3);

  const solicitacoesRecentes = [...solicitacoes]
    .sort((a, b) => (b.id || 0) - (a.id || 0))
    .slice(0, 4);

  const handleAbrirChat = (atendId, titulo) => {
    setChatAtendimentoId(atendId);
    setChatTitulo(titulo || "Chat do Atendimento");
  };

  const badgeMatricula = matricula ? (
    <span className="inline-flex items-center gap-1.5 bg-white/15 px-2.5 py-1 rounded text-xs font-medium">
      Mat. {matricula}
    </span>
  ) : null;

  // Enquanto os dados não chegam, o indicador ocupa a tela inteira em vez de
  // aparecer apenas dentro dos cards.
  if (loading) {
    return (
      <PageShell>
        <Loading texto="Carregando seus dados" telaInteira />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader
        role="aluno"
        title={`Bem-vindo, ${primeiroNome}!`}
        subtitle="Acompanhe seus horários de atendimento, consulte suas solicitações e converse com a equipe."
        actions={badgeMatricula}
      />

      <div className="space-y-6">
        {/* Aviso de status PNEE quando pendente ou recusado */}
        {!pneeAprovado && pneeStatus === "pending" && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-amber-900">
            <FontAwesomeIcon
              icon={faCircleInfo}
              className="w-5 h-5 text-amber-600 shrink-0 mt-0.5"
            />
            <div className="text-xs sm:text-sm">
              <p className="font-bold">Validação PNEE em análise</p>
              <p className="text-amber-800 mt-0.5 leading-relaxed">
                Seu laudo está sendo avaliado pelo Mediador ou Administrador. Enquanto aguarda, você acessa a plataforma como aluno regular. Assim que aprovado, a opção <strong>Solicitar Atendimento</strong> será liberada automaticamente no menu lateral.
              </p>
            </div>
          </div>
        )}

        {!pneeAprovado && pneeStatus === "rejected" && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start justify-between gap-3 text-red-900">
            <div className="flex items-start gap-3 text-xs sm:text-sm">
              <FontAwesomeIcon
                icon={faTriangleExclamation}
                className="w-5 h-5 text-red-600 shrink-0 mt-0.5"
              />
              <div>
                <p className="font-bold">Validação PNEE não aprovada</p>
                <p className="text-red-800 mt-0.5 leading-relaxed">
                  Seu pedido de cadastro PNEE não foi aprovado. Você pode revisar ou enviar um novo laudo no seu perfil.
                </p>
              </div>
            </div>
            <Link
              to="/perfil"
              className="shrink-0 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors"
            >
              Ir para Perfil
            </Link>
          </div>
        )}

        {/* Cards de Estatísticas padrão do site */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {stats.map((stat, index) => (
            <CardEstatisticas key={index} stat={stat} index={index} role="aluno" />
          ))}
        </div>

        {/* Ações Rápidas Padronizadas */}
        <div className={`grid grid-cols-1 ${pneeAprovado ? "sm:grid-cols-3" : "sm:grid-cols-2"} gap-3`}>
          {pneeAprovado && (
            <Link
              to="/solicitar-atendimento"
              className="flex items-center gap-3 bg-white border border-gray-200 hover:border-emerald-500 rounded-lg sm:rounded-xl p-4 shadow-sm hover:shadow-xs transition-all group"
            >
              <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                <FontAwesomeIcon icon={faPlus} className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-800">
                  Nova Solicitação
                </p>
                <p className="text-xs text-gray-500">
                  Solicitar atendimento inclusivo
                </p>
              </div>
            </Link>
          )}

          <Link
            to="/agendamentos"
            className="flex items-center gap-3 bg-white border border-gray-200 hover:border-emerald-500 rounded-lg sm:rounded-xl p-4 shadow-sm hover:shadow-xs transition-all group"
          >
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              <FontAwesomeIcon icon={faCalendarDays} className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-800">
                Meus Agendamentos
              </p>
              <p className="text-xs text-gray-500">Ver calendário completo</p>
            </div>
          </Link>

          <Link
            to="/historico"
            className="flex items-center gap-3 bg-white border border-gray-200 hover:border-emerald-500 rounded-lg sm:rounded-xl p-4 shadow-sm hover:shadow-xs transition-all group"
          >
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              <FontAwesomeIcon icon={faFileLines} className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-800">Histórico</p>
              <p className="text-xs text-gray-500">Atendimentos anteriores</p>
            </div>
          </Link>
        </div>

        {/* Grade de 2 Colunas: Próximos Atendimentos & Solicitações Recentes */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Coluna 1: Próximos Atendimentos */}
          <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-100 p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <h2 className="text-base font-bold text-gray-800">
                Próximos Atendimentos
              </h2>
              <Link
                to="/agendamentos"
                className="text-xs text-emerald-700 hover:text-emerald-800 font-medium"
              >
                Ver todos
              </Link>
            </div>

            {proximosAtendimentos.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                <p className="text-xs">
                  Nenhum atendimento agendado no momento.
                </p>
                {pneeAprovado && (
                  <Link
                    to="/solicitar-atendimento"
                    className="mt-2 inline-block text-xs text-emerald-700 font-semibold hover:underline"
                  >
                    Fazer uma solicitação
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {proximosAtendimentos.map((agendamento, idx) => (
                  <div
                    key={agendamento.id || idx}
                    className="border border-gray-200 rounded-lg p-3 bg-white hover:border-emerald-300 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold text-gray-800 text-xs sm:text-sm">
                          {agendamento.assunto ||
                            agendamento.tipo_atendimento ||
                            "Atendimento TAI"}
                        </h3>
                        <p className="text-gray-500 text-xs mt-0.5">
                          {agendamento.disciplina || "Disciplina vinculada"}
                        </p>
                        <div className="flex items-center gap-4 text-xs text-gray-500 mt-2">
                          <span className="inline-flex items-center gap-1">
                            <FontAwesomeIcon
                              icon={faCalendarDays}
                              className="w-3.5 h-3.5 text-gray-400"
                            />
                            {formatarData(agendamento.data_atendimento)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <FontAwesomeIcon
                              icon={faClock}
                              className="w-3.5 h-3.5 text-gray-400"
                            />
                            {formatarHorario(
                              agendamento.horario_inicio,
                              agendamento.horario_termino,
                            ) ||
                              agendamento.horario ||
                              "Horário a definir"}
                          </span>
                          {agendamento.sala_nome && (
                            <span className="inline-flex items-center gap-1">
                              <FontAwesomeIcon
                                icon={faLocationDot}
                                className="w-3.5 h-3.5 text-gray-400"
                              />
                              {agendamento.sala_nome}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                          {agendamento.status || "Agendado"}
                        </span>

                        {agendamento.id && (
                          <div className="flex items-center gap-1.5">
                            <Link
                              to={`/ca/${agendamento.id}`}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-2 py-1 rounded transition-colors"
                              title="Ver detalhes do CA"
                            >
                              <FontAwesomeIcon
                                icon={faArrowUpRightFromSquare}
                                className="w-2.5 h-2.5"
                              />
                              Ver CA
                            </Link>
                            <button
                              type="button"
                              onClick={() =>
                                handleAbrirChat(
                                  agendamento.id,
                                  agendamento.assunto || agendamento.disciplina,
                                )
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-1 rounded transition-colors"
                              title="Abrir chat do atendimento"
                            >
                              <FontAwesomeIcon
                                icon={faCommentDots}
                                className="w-3 h-3 text-emerald-600"
                              />
                              Chat
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Coluna 2: Minhas Solicitações Recentes */}
          <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-100 p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <h2 className="text-base font-bold text-gray-800">
                Minhas Solicitações
              </h2>
              <Link
                to="/historico"
                className="text-xs text-emerald-700 hover:text-emerald-800 font-medium"
              >
                Ver histórico →
              </Link>
            </div>

            {solicitacoesRecentes.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                <p className="text-xs">Nenhuma solicitação registrada.</p>
                {pneeAprovado && (
                  <Link
                    to="/solicitar-atendimento"
                    className="mt-2 inline-block text-xs text-emerald-700 font-semibold hover:underline"
                  >
                    Criar solicitação
                  </Link>
                )}
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {solicitacoesRecentes.map((sol) => (
                  <div
                    key={sol.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-800 text-xs sm:text-sm truncate">
                        {sol.disciplina_nome ||
                          sol.disciplina ||
                          "Atendimento TAI"}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {sol.tipo_suporte || "Suporte"} •{" "}
                        {formatarData(sol.data_preferencial || sol.data)}
                      </p>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded text-xs font-semibold ${
                          sol.status === "Aprovado"
                            ? "bg-emerald-100 text-emerald-800"
                            : sol.status === "Recusado"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {sol.status || "Pendente"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Chat flutuante se acionado */}
      {chatAtendimentoId && (
        <ChatAtendimento
          atendimentoId={chatAtendimentoId}
          titulo={chatTitulo}
          abertoInicial={true}
          onFechar={() => setChatAtendimentoId(null)}
        />
      )}
    </PageShell>
  );
};

export default Dashboard;
