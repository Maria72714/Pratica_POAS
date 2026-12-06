import { useEffect, useState, useMemo } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faTriangleExclamation,
  faCheck,
  faFilter,
  faXmark,
  faFileInvoice,
} from "@fortawesome/free-solid-svg-icons";
import { buscarAtendimentosProfessor } from "../../services/professor/agendamento";
import { lerUsuarioLocal } from "../../services/api";
import PageShell from "../../components/ui/PageShell";
import PageHeader from "../../components/ui/PageHeader";
import CardEstatisticas from "../../components/CardEstatisticas";
import Loading from "../../components/ui/Loading";

function exportarCSV(atendimentos) {
  const cabecalho = [
    "Data",
    "Horario",
    "Aluno",
    "Matricula Aluno",
    "Disciplina",
    "Tipo",
    "Modalidade",
    "Assunto",
    "Relatório",
    "Status",
  ];
  const linhas = atendimentos.map((a) => {
    const dataFmt = a.data_atendimento
      ? new Date(
          a.data_atendimento +
            (a.data_atendimento.includes("T") ? "" : "T00:00:00"),
        ).toLocaleDateString("pt-BR")
      : "—";
    const tipo =
      a.tipo_atendimento?.toUpperCase() === "TAI" || Boolean(a.id_solicitacao)
        ? "TAI"
        : "Regular";
    return [
      dataFmt,
      formatarHorarioAtendimento(a),
      a.aluno_nome || "—",
      a.aluno_matricula || "—",
      a.disciplina_nome || "—",
      tipo,
      a.modalidade || "—",
      (a.assunto || "").replace(/,/g, ";"),
      (a.relatorio || "").replace(/,/g, ";"),
      a.status || "—",
    ]
      .map((v) => `"${v}"`)
      .join(",");
  });
  const csv = [cabecalho.join(","), ...linhas].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute(
    "download",
    `relatorio_atendimentos_${new Date().toISOString().split("T")[0]}.csv`,
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function formatarData(dataStr) {
  if (!dataStr) return "—";
  try {
    const d = new Date(dataStr + (dataStr.includes("T") ? "" : "T00:00:00"));
    return d.toLocaleDateString("pt-BR");
  } catch {
    return dataStr;
  }
}

function formatarHorarioAtendimento(a) {
  const ini = a?.horario_inicio ? String(a.horario_inicio).slice(0, 5) : "";
  const fim = a?.horario_termino ? String(a.horario_termino).slice(0, 5) : "";
  if (ini && fim) return `${ini} às ${fim}`;
  if (ini || fim) return ini || fim;
  if (a?.data_atendimento && String(a.data_atendimento).includes("T")) {
    try {
      return new Date(a.data_atendimento).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "—";
    }
  }
  return "—";
}

const STATUS_CORES = {
  concluído: "bg-blue-100 text-blue-800",
  concluido: "bg-blue-100 text-blue-800",
  realizado: "bg-blue-100 text-blue-800",
  agendado: "bg-blue-100 text-blue-800",
  cancelado: "bg-red-100 text-red-800",
};

export default function ProfessorRelatorios() {
  const [atendimentos, setAtendimentos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");

  // Filtros
  const [filtroDataInicio, setFiltroDataInicio] = useState("");
  const [filtroDataFim, setFiltroDataFim] = useState("");
  const [filtroDisciplina, setFiltroDisciplina] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");

  const usuario = lerUsuarioLocal(null);

  const matricula = usuario?.matricula || "";

  useEffect(() => {
    async function carregar() {
      if (!matricula) {
        setErro("Matrícula do professor não identificada.");
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        setErro("");
        const data = await buscarAtendimentosProfessor(matricula);
        setAtendimentos(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error(err);
        setErro("Não foi possível carregar os atendimentos para o relatório.");
      } finally {
        setLoading(false);
      }
    }
    carregar();
  }, [matricula]);

  // Lista de disciplinas disponíveis
  const disciplinas = useMemo(() => {
    const set = new Set();
    atendimentos.forEach((a) => {
      if (a.disciplina_nome) set.add(a.disciplina_nome);
    });
    return Array.from(set).sort();
  }, [atendimentos]);

  // Atendimentos filtrados
  const atendimentosFiltrados = useMemo(() => {
    return atendimentos.filter((a) => {
      const dataAtend = a.data_atendimento
        ? a.data_atendimento.split("T")[0]
        : null;
      if (filtroDataInicio && dataAtend && dataAtend < filtroDataInicio)
        return false;
      if (filtroDataFim && dataAtend && dataAtend > filtroDataFim) return false;
      if (filtroDisciplina && a.disciplina_nome !== filtroDisciplina)
        return false;
      if (filtroStatus) {
        const statusLower = (a.status || "").toLowerCase();
        if (!statusLower.includes(filtroStatus.toLowerCase())) return false;
      }
      if (filtroTipo === "TAI") {
        const eTAI =
          a.tipo_atendimento?.toUpperCase() === "TAI" ||
          Boolean(a.id_solicitacao);
        if (!eTAI) return false;
      }
      if (filtroTipo === "Regular") {
        const eTAI =
          a.tipo_atendimento?.toUpperCase() === "TAI" ||
          Boolean(a.id_solicitacao);
        if (eTAI) return false;
      }
      return true;
    });
  }, [
    atendimentos,
    filtroDataInicio,
    filtroDataFim,
    filtroDisciplina,
    filtroStatus,
    filtroTipo,
  ]);

  const limparFiltros = () => {
    setFiltroDataInicio("");
    setFiltroDataFim("");
    setFiltroDisciplina("");
    setFiltroStatus("");
    setFiltroTipo("");
  };

  const temFiltros =
    filtroDataInicio ||
    filtroDataFim ||
    filtroDisciplina ||
    filtroStatus ||
    filtroTipo;

  // Métricas resumidas do filtro atual
  const realizados = atendimentosFiltrados.filter((a) =>
    ["concluído", "concluido", "realizado"].includes(
      (a.status || "").toLowerCase(),
    ),
  ).length;
  const agendados = atendimentosFiltrados.filter(
    (a) => (a.status || "").toLowerCase() === "agendado",
  ).length;
  const taiCount = atendimentosFiltrados.filter(
    (a) =>
      a.tipo_atendimento?.toUpperCase() === "TAI" || Boolean(a.id_solicitacao),
  ).length;

  const nomeProfessor = usuario?.nome || "Professor";
  const dataGeracao = new Date().toLocaleDateString("pt-BR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const acoesRelatorio = (
    <div className="flex flex-wrap items-center gap-2 no-print">
      <button
        type="button"
        onClick={() => exportarCSV(atendimentosFiltrados)}
        disabled={atendimentosFiltrados.length === 0}
        className="inline-flex items-center gap-2 bg-white/15 hover:bg-white/25 text-white font-medium px-4 py-2.5 rounded-lg text-sm disabled:opacity-50"
      >
        Exportar CSV
      </button>
      <button
        type="button"
        onClick={() => window.print()}
        disabled={atendimentosFiltrados.length === 0}
        className="inline-flex items-center gap-2 bg-white text-blue-800 font-medium px-4 py-2.5 rounded-lg text-sm disabled:opacity-50"
      >
        Imprimir / PDF
      </button>
    </div>
  );

  return (
    <PageShell>
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 10mm; }
          body * { visibility: hidden; }
          #print-area, #print-area * { visibility: visible; }
          #print-area { position: static; width: 100%; }
          .no-print { display: none !important; }
          .print-header { display: block !important; }
          #print-area table { width: 100% !important; table-layout: fixed; }
          #print-area th, #print-area td { padding: 6px 4px !important; font-size: 9px; line-height: 1.25; overflow-wrap: anywhere; word-break: normal; white-space: normal !important; }
          #print-area tr { break-inside: avoid-page; }
          #print-area thead { display: table-header-group; }
        }
        .print-header { display: none; }
      `}</style>

      <div className="no-print">
        <PageHeader
          role="professor"
          title="Relatórios de Atendimento"
          subtitle="Histórico com filtros, exportação CSV e impressão institucional."
          actions={acoesRelatorio}
        />
      </div>

      <div className="pb-8" id="print-area">
        {/* Cabeçalho Institucional (apenas na impressão) */}
        <div className="print-header border-b-2 border-blue-900 pb-4 mb-6">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-bold text-lg text-gray-900">
                IFRN — Instituto Federal do Rio Grande do Norte
              </p>
              <p className="text-gray-600 text-sm">
                Sistema POAS — Plataforma de Orientação e Atendimento ao
                Estudante
              </p>
            </div>
            <div className="text-right text-xs text-gray-500">
              <p>Relatório gerado em: {dataGeracao}</p>
              <p>Professor: {nomeProfessor}</p>
              <p>Matrícula: {matricula}</p>
            </div>
          </div>
          <h2 className="text-xl font-bold text-gray-800 mt-3">
            Relatório de Atendimentos ao Estudante
          </h2>
          {temFiltros && (
            <p className="text-xs text-gray-500 mt-1">
              Filtros aplicados:{" "}
              {filtroDataInicio && `De ${formatarData(filtroDataInicio)}`}{" "}
              {filtroDataFim && `Até ${formatarData(filtroDataFim)}`}{" "}
              {filtroDisciplina && `Disciplina: ${filtroDisciplina}`}{" "}
              {filtroStatus && `Status: ${filtroStatus}`}{" "}
              {filtroTipo && `Tipo: ${filtroTipo}`}
            </p>
          )}
        </div>

        {/* Alertas */}
        {erro && (
          <div className="mb-6 bg-red-50 border-l-4 border-red-500 p-4 rounded-r-lg text-red-700 no-print">
            <div className="flex items-center gap-3">
              <FontAwesomeIcon
                icon={faTriangleExclamation}
                className="w-5 h-5 text-red-500 shrink-0"
              />
              <span>{erro}</span>
            </div>
          </div>
        )}

        {/* Painel de Filtros */}
        <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-100 p-6 mb-6 no-print">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-gray-800 flex items-center gap-2">
              <FontAwesomeIcon
                icon={faFilter}
                className="w-5 h-5 text-emerald-600"
              />
              Filtros Avançados
            </h2>
            {temFiltros && (
              <button
                onClick={limparFiltros}
                className="text-sm text-red-600 hover:text-red-800 font-medium hover:underline cursor-pointer flex items-center gap-1"
              >
                <FontAwesomeIcon icon={faXmark} className="w-3.5 h-3.5" />
                Limpar filtros
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">
                Data Início
              </label>
              <input
                type="date"
                value={filtroDataInicio}
                onChange={(e) => setFiltroDataInicio(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">
                Data Fim
              </label>
              <input
                type="date"
                value={filtroDataFim}
                onChange={(e) => setFiltroDataFim(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">
                Disciplina
              </label>
              <select
                value={filtroDisciplina}
                onChange={(e) => setFiltroDisciplina(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              >
                <option value="">Todas</option>
                {disciplinas.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">
                Status
              </label>
              <select
                value={filtroStatus}
                onChange={(e) => setFiltroStatus(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              >
                <option value="">Todos</option>
                <option value="Agendado">Agendado</option>
                <option value="Concluído">Concluído</option>
                <option value="Cancelado">Cancelado</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">
                Tipo
              </label>
              <select
                value={filtroTipo}
                onChange={(e) => setFiltroTipo(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              >
                <option value="">Todos</option>
                <option value="Regular">Regular (Plantão)</option>
                <option value="TAI">TAI (Apoio Inclusivo)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Resumo de Métricas do Filtro */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
          <CardEstatisticas
            stat={{
              label: "Total filtrado",
              value: atendimentosFiltrados.length,
            }}
            index={0}
            role="professor"
          />
          <CardEstatisticas
            stat={{ label: "Concluídos", value: realizados }}
            index={1}
            role="professor"
          />
          <CardEstatisticas
            stat={{ label: "Agendados", value: agendados }}
            index={2}
            role="professor"
          />
          <CardEstatisticas
            stat={{ label: "Atendimentos TAI", value: taiCount }}
            index={3}
            role="professor"
          />
        </div>

        {/* Tabela Principal */}
        <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-gray-800">
                Registro Detalhado
              </h2>
              <p className="text-xs text-gray-400 mt-0.5">
                {atendimentosFiltrados.length} registro(s) encontrado(s)
              </p>
            </div>
          </div>

          {loading ? (
            <Loading texto="Carregando registros de atendimento..." tamanho="sm" />
          ) : atendimentosFiltrados.length === 0 ? (
            <div className="p-16 text-center">
              <FontAwesomeIcon
                icon={faFileInvoice}
                className="w-10 h-10 text-gray-300 mx-auto mb-4"
              />
              <p className="text-gray-500 font-medium">
                Nenhum atendimento encontrado
              </p>
              <p className="text-sm text-gray-400 mt-1">
                Tente ajustar ou remover os filtros aplicados
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50/80 border-b border-gray-100">
                  <tr>
                    {[
                      "Data",
                      "Horário",
                      "Aluno",
                      "Disciplina",
                      "Tipo",
                      "Modalidade",
                      "Assunto / Relatório",
                      "Status",
                    ].map((col) => (
                      <th
                        key={col}
                        className="px-5 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide whitespace-nowrap"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {atendimentosFiltrados.map((a) => {
                    const tipo =
                      a.tipo_atendimento?.toUpperCase() === "TAI" ||
                      Boolean(a.id_solicitacao)
                        ? "TAI"
                        : "Regular";
                    const statusLower = (a.status || "").toLowerCase();
                    const statusCorClass =
                      STATUS_CORES[statusLower] || "bg-gray-100 text-gray-700";

                    return (
                      <tr
                        key={a.id}
                        className="hover:bg-gray-50/60 transition-colors"
                      >
                        <td className="px-5 py-3.5 text-gray-700 whitespace-nowrap font-medium">
                          {formatarData(a.data_atendimento)}
                        </td>
                        <td className="px-5 py-3.5 text-gray-500 whitespace-nowrap">
                          {formatarHorarioAtendimento(a)}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="text-gray-800 font-medium">
                            {a.aluno_nome || "—"}
                          </div>
                          {a.aluno_matricula && a.aluno_matricula !== "—" && (
                            <div className="text-xs text-gray-400">
                              {a.aluno_matricula}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-gray-700 whitespace-nowrap">
                          {a.disciplina_nome || "—"}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${tipo === "TAI" ? "bg-amber-100 text-amber-800" : "bg-gray-100 text-gray-700"}`}
                          >
                            {tipo === "TAI" && (
                              <FontAwesomeIcon
                                icon={faCheck}
                                className="w-3 h-3 mr-1"
                              />
                            )}
                            {tipo}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-gray-600 whitespace-nowrap">
                          {a.modalidade || "—"}
                        </td>
                        <td className="px-5 py-3.5 max-w-xs">
                          <p
                            className="text-gray-700 print:whitespace-normal print:break-words"
                            title={a.assunto || undefined}
                          >
                            {a.assunto || (
                              <span className="text-gray-400 italic">
                                Sem assunto
                              </span>
                            )}
                          </p>
                          {a.relatorio && (
                            <p
                              className="text-xs text-gray-500 whitespace-normal break-words mt-0.5"
                              title={a.relatorio}
                            >
                              {a.relatorio}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusCorClass}`}
                          >
                            {a.status || "—"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Rodapé para impressão */}
          {atendimentosFiltrados.length > 0 && (
            <div className="px-6 py-4 border-t border-gray-100 print-header bg-gray-50">
              <div className="flex justify-between text-xs text-gray-400">
                <span>
                  IFRN — Sistema POAS | Relatório de Atendimentos ao Estudante
                </span>
                <span>
                  {dataGeracao} | Prof. {nomeProfessor}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </PageShell>
  );
}
