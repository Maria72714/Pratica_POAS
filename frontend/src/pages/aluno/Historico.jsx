import { useState, useEffect } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faUser,
  faCalendarDays,
  faClock,
  faLocationDot,
} from "@fortawesome/free-solid-svg-icons";
import { useNavigate } from "react-router-dom";
import {
  excluirSolicitacao,
  buscarSolicitacoes,
} from "../../services/aluno/solicitacao";
import PageShell from "../../components/ui/PageShell";
import PageHeader from "../../components/ui/PageHeader";
import ConfirmModal from "../../components/ui/ConfirmModal";
import Loading from "../../components/ui/Loading";
import { useToast } from "../../context/ToastContext";

const STATUS_LABELS = {
  PENDENTE: "Pendente",
  APROVADO: "Aprovado",
  RECUSADO: "Recusado",
  CANCELADO: "Cancelado",
  AGENDADO: "Agendado",
  CONCLUIDO: "Concluído",
  FALTA: "Falta",
};

function formatarData(data) {
  if (!data) return "Data não informada";
  const iso = String(data).split("T")[0];
  return new Date(`${iso}T00:00:00`)
    .toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
    .replace(".", "");
}

function formatarHora(hora) {
  return hora ? String(hora).slice(0, 5) : null;
}

function extrairAssunto(solicitacao) {
  const assunto =
    solicitacao.assunto || solicitacao.disciplina || "Solicitacao";
  return assunto.match(/Disciplina:\s*([^|]+)/i)?.[1]?.trim() || assunto;
}

function extrairObservacoes(solicitacao) {
  if (solicitacao.observacoes || solicitacao.relatorio) {
    return solicitacao.observacoes || solicitacao.relatorio;
  }

  return solicitacao.assunto?.match(/Obs:\s*([^|]+)/i)?.[1]?.trim();
}

function normalizarStatus(status) {
  return String(status || "AGENDADO")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
}

function Icone({ tipo }) {
  const icones = {
    pessoa: faUser,
    calendario: faCalendarDays,
    relogio: faClock,
    local: faLocationDot,
  };

  return (
    <FontAwesomeIcon
      icon={icones[tipo] || faCalendarDays}
      className="h-4 w-4 shrink-0 text-slate-500"
    />
  );
}

export default function Historico() {
  const navigate = useNavigate();
  const toast = useToast();

  const [status, setStatus] = useState("");
  const [busca, setBusca] = useState("");
  const [solicitacoes, setSolicitacoes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalExcluirId, setModalExcluirId] = useState(null);
  const [excluindo, setExcluindo] = useState(false);

  function backDashboard() {
    navigate("/");
  }

  async function confirmarExclusao() {
    if (!modalExcluirId) return;
    setExcluindo(true);
    try {
      await excluirSolicitacao(modalExcluirId);
      setSolicitacoes((atuais) => atuais.filter((a) => a.id !== modalExcluirId));
      toast.success("Solicitação excluída com sucesso.");
      setModalExcluirId(null);
    } catch (erro) {
      console.error(erro);
      toast.error(erro?.message || "Não foi possível excluir a solicitação. Tente novamente.");
    } finally {
      setExcluindo(false);
    }
  }

  useEffect(() => {
    async function carregarHistorico() {
      try {
        const usuario = JSON.parse(localStorage.getItem("usuario"));

        if (!usuario?.matricula) return;

        const dados = await buscarSolicitacoes(usuario.matricula);

        setSolicitacoes(dados);
      } catch (erro) {
        console.error(erro);
      } finally {
        setLoading(false);
      }
    }
    carregarHistorico();
  }, []);

  const solicitacoesFiltradas = solicitacoes.filter((s) => {
    if (status) {
      if (normalizarStatus(s.status) !== normalizarStatus(status)) return false;
    }
    if (busca.trim()) {
      const termo = busca.trim().toLowerCase();
      const texto = [
        s.disciplina_nome,
        s.disciplina,
        s.tipo_suporte,
        s.professor_nome,
        s.descricao,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!texto.includes(termo)) return false;
    }
    return true;
  });

  const infoCA = {
    Total: solicitacoesFiltradas.length,
    Aprovadas: solicitacoesFiltradas.filter(
      (a) => normalizarStatus(a.status) === "APROVADO",
    ).length,
    Pendentes: solicitacoesFiltradas.filter(
      (a) => normalizarStatus(a.status) === "PENDENTE",
    ).length,
  };

  return (
    <PageShell>
      <PageHeader
        role="aluno"
        title="Histórico de Solicitações"
        subtitle="Todas as solicitações de atendimento em que você está ou esteve inscrito."
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {Object.entries(infoCA).map(([nome, valor]) => (
          <div
            key={nome}
            className="bg-white py-5 border rounded-2xl flex flex-col items-center font-sans shadow-sm"
          >
            <p
              className={`font-bold text-2xl ${nome === "Total" ? "text-gray-800" : nome === "Aprovadas" ? "text-emerald-600" : "text-amber-600"}`}
            >
              {valor}
            </p>
            <p className="opacity-50 text-[12px]">{nome}</p>
          </div>
        ))}
      </div>

      <div className="py-4 px-4 grid grid-cols-1 sm:grid-cols-2 gap-3 border rounded-xl bg-white text-sm shadow-sm">
        <input
          type="text"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por disciplina, suporte ou professor..."
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="py-2 px-3 border border-gray-200 bg-white rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
        >
          <option value="">Todos os status</option>
          <option value="Pendente">Pendente</option>
          <option value="Aprovado">Aprovado</option>
          <option value="Recusado">Recusado</option>
          <option value="Cancelado">Cancelado</option>
        </select>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="text-lg font-bold text-slate-800">
            Registro de Atendimentos
          </h2>
        </div>

        {loading ? (
          <Loading texto="Carregando solicitações..." tamanho="sm" />
        ) : solicitacoesFiltradas.length === 0 ? (
          <div className="py-10 text-center text-sm font-semibold text-slate-500">
            Nenhum atendimento encontrado.
          </div>
        ) : (
          <div className="space-y-3">
            {solicitacoesFiltradas.map((solicitacao) => {
              const statusAtual = normalizarStatus(solicitacao.status);
              const statusLabel =
                STATUS_LABELS[statusAtual] || solicitacao.status || "Agendado";
              const horaInicio = formatarHora(
                solicitacao.horario_inicio || solicitacao.hora_inicio,
              );
              const horaFim = formatarHora(
                solicitacao.horario_termino || solicitacao.hora_fim,
              );
              const professor =
                solicitacao.professor_nome ||
                solicitacao.professor ||
                "Professor não informado";
              const sala =
                solicitacao.sala_nome ||
                solicitacao.sala ||
                solicitacao.local ||
                "Sala não informada";
              const observacoes = extrairObservacoes(solicitacao);

              return (
                <article
                  key={solicitacao.id}
                  className="rounded-xl border border-slate-200 px-4 py-4 transition-shadow hover:shadow-sm sm:px-5"
                >
                  <div className="flex flex-col gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-800">
                        {extrairAssunto(solicitacao)}
                      </h3>
                      <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-bold">
                        <span className="rounded bg-blue-100 px-2 py-0.5 text-blue-700">
                          {solicitacao.tipo_solicitacao ||
                            solicitacao.tipo ||
                            "TAI"}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 ${
                            statusAtual === "APROVADO" || statusAtual === "CONCLUIDO"
                              ? "bg-emerald-100 text-emerald-700"
                              : statusAtual === "RECUSADO" ||
                                  statusAtual === "CANCELADO" ||
                                  statusAtual === "FALTA"
                                ? "bg-red-100 text-red-700"
                                : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 text-sm text-slate-500 sm:grid-cols-2 xl:grid-cols-4">
                      <span className="flex items-center gap-2">
                        <Icone tipo="pessoa" />
                        {professor}
                      </span>
                      <span className="flex items-center gap-2">
                        <Icone tipo="calendario" />
                        {formatarData(
                          solicitacao.data_preferencial ||
                            solicitacao.data_solicitacao ||
                            solicitacao.data,
                        )}
                      </span>
                      <span className="flex items-center gap-2">
                        <Icone tipo="relogio" />
                        {horaInicio && horaFim
                          ? `${horaInicio} - ${horaFim}`
                          : "Horário não informado"}
                      </span>
                      <span className="flex items-center gap-2">
                        <Icone tipo="local" />
                        {sala}
                      </span>
                    </div>

                    {observacoes && (
                      <div className="border-t border-slate-100 pt-3 text-sm text-slate-500">
                        <strong className="text-slate-600">Observações:</strong>{" "}
                        {observacoes}
                      </div>
                    )}
                  </div>
                  {statusAtual === "PENDENTE" && (
                    <div className="flex items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/solicitacoes/editar/${solicitacao.id}`)
                        }
                        className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-lg transition-colors"
                      >
                        Editar Solicitação
                      </button>

                      <button
                        type="button"
                        onClick={() => setModalExcluirId(solicitacao.id)}
                        className="px-4 py-2 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-semibold rounded-lg transition-colors"
                      >
                        Excluir
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <button
        type="button"
        className="text-gray-500 text-sm hover:text-emerald-700"
        onClick={backDashboard}
      >
        {"<"} Voltar ao dashboard
      </button>

      <ConfirmModal
        open={Boolean(modalExcluirId)}
        title="Excluir solicitação?"
        description="Tem certeza que deseja excluir esta solicitação de atendimento? Essa ação não pode ser desfeita."
        confirmLabel="Sim, excluir"
        cancelLabel="Cancelar"
        variant="danger"
        loading={excluindo}
        onConfirm={confirmarExclusao}
        onClose={() => setModalExcluirId(null)}
      />
    </PageShell>
  );
}
