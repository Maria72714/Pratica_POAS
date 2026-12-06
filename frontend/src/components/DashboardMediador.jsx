import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCheck,
  faClipboardList,
  faEye,
  faCircleCheck,
  faClock,
  faCommentDots,
  faCircleInfo,
  faShieldHalved,
  faSpinner,
  faFileLines,
  faCalendarDays,
  faUsers,
  faVideo,
  faArrowUpRightFromSquare,
} from "@fortawesome/free-solid-svg-icons";
import {
  buscarSolicitacoesPendentes,
  selarSolicitacao,
  removerSeloSolicitacao,
} from "../services/aluno/solicitacao";
import { fetchLaudosPnee, avaliarLaudoPnee, abrirLaudo, lerUsuarioLocal } from "../services/api";
import ChatAtendimento from "./ChatAtendimento";
import { apiFetch, apiJson } from "../services/httpClient";
import PageShell from "./ui/PageShell";
import PageHeader from "./ui/PageHeader";
import Loading from "./ui/Loading";
import ConfirmModal from "./ui/ConfirmModal";
import { useToast } from "../context/ToastContext";
import { isFimDeSemana, isFeriadoOuRecesso } from "../data/calendarioAcademico";

async function buscarAtendimentosMediadorTai() {
  try {
    const res = await apiFetch("/atendimentos/mediador/tai");
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

function formatarData(iso) {
  if (!iso) return "—";
  return new Date(iso + "T00:00:00").toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

async function buscarAlunosPnee() {
  try {
    return await apiJson("/alunos/laudos");
  } catch {
    return [];
  }
}

async function buscarDisciplinas() {
  try {
    const data = await apiJson("/professores/dados-complementares");
    // todas_disciplinas é um array de strings
    const nomes = data.todas_disciplinas || [];
    return nomes.map((nome) => ({ nome }));
  } catch {
    return [];
  }
}

async function criarSolicitacaoPorMediador(payload) {
  return apiJson("/solicitacao/mediador/criar-por-aluno", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// ── Aba: Laudos PNEE ─────────────────────────────────────────────────────────
function AbaLaudos({ laudosPnee, carregando, processandoId, onSolicitarAvaliacao }) {
  const [filtro, setFiltro] = useState("todos");
  const [abrindoLaudoId, setAbrindoLaudoId] = useState(null);
  const toast = useToast();

  const handleAbrirLaudo = async (item) => {
    try {
      setAbrindoLaudoId(item.aluno_id);
      await abrirLaudo(item.url_laudo);
    } catch (error) {
      toast.error(error.message || "Não foi possível abrir o laudo anexado.");
    } finally {
      setAbrindoLaudoId(null);
    }
  };

  const filtrados = laudosPnee.filter((item) => {
    const st = item.status_pnee || (item.necessidades_especiais ? "approved" : "pending");
    if (filtro === "pending") return st === "pending";
    if (filtro === "approved") return st === "approved" || item.necessidades_especiais;
    if (filtro === "rejected") return st === "rejected";
    return true;
  });

  return (
    <div className="p-6 space-y-4">
      {!carregando && laudosPnee.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {[
            { id: "todos", label: `Todos (${laudosPnee.length})` },
            {
              id: "pending",
              label: `Aguardando (${laudosPnee.filter((l) => (l.status_pnee || (l.necessidades_especiais ? "approved" : "pending")) === "pending").length})`,
            },
            {
              id: "approved",
              label: `Aprovados (${laudosPnee.filter((l) => l.necessidades_especiais).length})`,
            },
            {
              id: "rejected",
              label: `Recusados (${laudosPnee.filter((l) => l.status_pnee === "rejected").length})`,
            },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltro(f.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                filtro === f.id
                  ? "bg-[#4a1575] text-white border-[#4a1575]"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-violet-50"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {carregando ? (
        <Loading texto="Carregando laudos médicos..." />
      ) : filtrados.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <FontAwesomeIcon
            icon={faClipboardList}
            className="w-10 h-10 mx-auto text-gray-300 mb-2"
          />
          <p className="font-semibold text-gray-700">
            Nenhum laudo encontrado para este filtro.
          </p>
          <p className="text-xs text-gray-400 mt-1">
            Os alunos que anexarem laudos aparecerão aqui para validação.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtrados.map((item) => {
            const statusPnee =
              item.status_pnee || (item.necessidades_especiais ? "approved" : "pending");
            const aprovado = Boolean(item.necessidades_especiais);
            const recusado = statusPnee === "rejected";

            return (
              <div
                key={item.aluno_id}
                className="border border-gray-200 rounded-xl bg-gray-50/50 p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-200 pb-3">
                  <div>
                    <h4 className="text-base font-bold text-gray-900">
                      {item.nome}
                    </h4>
                    <p className="text-xs text-gray-500">
                      Matrícula: {item.matricula} • Turma: {item.turma_nome} •
                      Curso: {item.curso_nome}
                    </p>
                  </div>
                  <span
                    className={`self-start sm:self-auto px-3 py-1 rounded-full text-xs font-semibold ${
                      aprovado
                        ? "bg-emerald-100 text-emerald-800"
                        : recusado
                          ? "bg-red-100 text-red-700"
                          : "bg-violet-100 text-violet-800"
                    }`}
                  >
                    {aprovado
                      ? "PNEE Aprovado"
                      : recusado
                        ? "PNEE Recusado"
                        : "Aguardando Validação"}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="bg-white p-3 rounded-xl border border-gray-200 space-y-1">
                    <span className="font-semibold text-gray-700 block">
                      Dados e Necessidade Declarada:
                    </span>
                    <p className="text-gray-600">
                      E-mail: {item.email || "Não informado"}
                    </p>
                    <p className="text-gray-600">
                      Tipo de necessidade:{" "}
                      <strong>{item.tipo_necessidade || "Não especificado"}</strong>
                    </p>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-gray-200 flex flex-col justify-between">
                    <div>
                      <span className="font-semibold text-gray-700 block mb-1">
                        Comprovante Médico / Laudo:
                      </span>
                      {item.url_laudo ? (
                        <button
                          type="button"
                          onClick={() => handleAbrirLaudo(item)}
                          disabled={abrindoLaudoId === item.aluno_id}
                          className="inline-flex items-center gap-1.5 text-purple-700 hover:text-purple-900 font-semibold underline disabled:opacity-50"
                        >
                          <FontAwesomeIcon icon={faEye} className="w-4 h-4" />
                          {abrindoLaudoId === item.aluno_id ? "Abrindo laudo..." : "Visualizar Laudo Anexado"}
                        </button>
                      ) : (
                        <p className="text-gray-400 italic">
                          Nenhum arquivo anexado pelo aluno.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onSolicitarAvaliacao(item, false)}
                    disabled={processandoId === item.aluno_id || recusado}
                    className="px-4 py-2 text-xs font-semibold rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 transition-colors disabled:opacity-50"
                  >
                    {recusado ? "Recusado" : "Recusar PNEE"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSolicitarAvaliacao(item, true)}
                    disabled={processandoId === item.aluno_id || aprovado}
                    className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#4a1575] hover:bg-[#5b1f86] text-white transition-colors disabled:opacity-50"
                  >
                    {aprovado ? "Aprovado" : "Aprovar PNEE"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Aba: Solicitações TAI ────────────────────────────────────────────────────
function AbaSolicitacoes({
  solicitacoes,
  carregando,
  processandoId,
  onSelar,
  onRemoverSelo,
}) {
  return (
    <div className="p-6">
      {carregando ? (
        <Loading texto="Carregando solicitações..." />
      ) : solicitacoes.length === 0 ? (
        <div className="flex flex-col items-center justify-center text-center py-12 text-gray-400">
          <div className="w-12 h-12 rounded-full border-2 border-gray-200 flex items-center justify-center mb-4">
            <FontAwesomeIcon icon={faCheck} className="w-6 h-6 text-gray-400" />
          </div>
          <h3 className="text-lg font-bold text-gray-800 mb-1">
            Nenhuma solicitação pendente.
          </h3>
          <p className="text-sm text-gray-500">
            Todas as solicitações TAI foram processadas.
          </p>
        </div>
      ) : (
        <div className="w-full space-y-4">
          {/* Aviso sobre o papel do mediador */}
          <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center shrink-0">
              <FontAwesomeIcon
                icon={faCircleCheck}
                className="w-4 h-4 text-purple-700"
              />
            </div>
            <div>
              <p className="text-xs font-bold text-purple-900">
                Papel do Mediador: Conceder Selo de Validação PNEE
              </p>
              <p className="text-xs text-purple-700 mt-0.5 leading-relaxed">
                Você certifica que o aluno PNEE necessita deste atendimento TAI.
                <strong>
                  {" "}
                  Após conceder o selo, a solicitação é liberada para o professor
                  aprovar e definir data, horário e local
                </strong>
                .
              </p>
            </div>
          </div>

          {solicitacoes.map((s) => (
            <div
              key={s.id}
              className="border border-gray-200 rounded-2xl bg-gray-50 overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between bg-white flex-wrap gap-2">
                <div>
                  <div className="text-xs uppercase tracking-[0.12em] text-purple-700 font-semibold">
                    Solicitação #{s.id}
                  </div>
                  <div className="text-sm text-gray-500 mt-0.5">
                    {s.tipo_suporte}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {s.tem_selo ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 border border-emerald-300">
                      <FontAwesomeIcon
                        icon={faCheck}
                        className="w-3.5 h-3.5 text-emerald-700"
                      />
                      Validado com Selo PNEE
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">
                      Aguardando Selo (Opcional)
                    </span>
                  )}
                </div>
              </div>

              <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="space-y-3">
                  <div className="rounded-xl bg-white p-3 border border-gray-200">
                    <p className="text-[11px] uppercase tracking-[0.12em] text-gray-500 mb-2">
                      Aluno PNEE
                    </p>
                    <p className="font-semibold text-gray-800">
                      {s.aluno?.nome || "Aluno não identificado"}
                    </p>
                    <p className="text-sm text-gray-600">
                      {s.aluno?.email || "E-mail não informado"}
                    </p>
                    <p className="text-sm text-gray-600">
                      Matrícula: {s.aluno?.matricula || "—"}
                    </p>
                  </div>

                  <div className="rounded-xl bg-white p-3 border border-gray-200">
                    <p className="text-[11px] uppercase tracking-[0.12em] text-gray-500 mb-2">
                      Solicitação
                    </p>
                    <p className="font-semibold text-gray-800">
                      {s.disciplina_nome || "Disciplina não localizada"}
                    </p>
                    <p className="text-sm text-gray-600">
                      Tipo de suporte: {s.tipo_suporte}
                    </p>
                    {s.data_preferencial && (
                      <div className="mt-2">
                        <span className="text-xs font-semibold text-purple-700 bg-purple-50 border border-purple-200 rounded-md px-2.5 py-1 inline-flex items-center gap-1.5">
                          <FontAwesomeIcon
                            icon={faCalendarDays}
                            className="w-3 h-3"
                          />
                          Data solicitada: {formatarData(s.data_preferencial)}
                        </span>
                      </div>
                    )}
                    {s.descricao ? (
                      <p className="text-sm text-gray-600 mt-2">
                        {s.descricao}
                      </p>
                    ) : (
                      <p className="text-sm text-gray-400 mt-2">
                        Sem descrição adicional.
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-xl bg-white p-3 border border-gray-200">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-gray-500 mb-3">
                    Professores vinculados à disciplina
                  </p>
                  {s.professores?.length ? (
                    <div className="space-y-2">
                      {s.professores.map((prof) => (
                        <div
                          key={prof.id}
                          className="rounded-lg border border-gray-200 bg-gray-50 p-2.5"
                        >
                          <p className="font-semibold text-gray-800 text-xs">
                            {prof.nome}
                          </p>
                          <p className="text-xs text-gray-500">
                            {prof.email || "E-mail não informado"}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">
                      Nenhum professor vinculado identificado.
                    </p>
                  )}

                  <div className="mt-4 rounded-lg bg-purple-50/70 border border-purple-200 p-3 text-xs text-purple-900">
                    <p className="font-semibold mb-1 inline-flex items-center gap-1.5">
                      <FontAwesomeIcon
                        icon={faCircleInfo}
                        className="w-3 h-3"
                      />
                      Fluxo do Sistema:
                    </p>
                    <p className="text-[11px] text-purple-700">
                      Ao conceder o selo, o professor verá a solicitação com a
                      chancela de atendimento inclusivo. O professor então
                      poderá aprovar e agendar o horário definitivo.
                    </p>
                  </div>
                </div>
              </div>

              <div className="px-5 py-4 bg-white border-t border-gray-200 flex gap-3 justify-end items-center">
                {s.tem_selo ? (
                  <button
                    type="button"
                    onClick={() => onRemoverSelo(s)}
                    disabled={processandoId === s.id}
                    className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60 transition-colors"
                  >
                    {processandoId === s.id ? "Processando..." : "Remover Selo"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelar(s)}
                    disabled={processandoId === s.id}
                    className="inline-flex items-center gap-2 justify-center rounded-xl bg-purple-700 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-60 transition-colors shadow-xs"
                  >
                    {processandoId === s.id ? (
                      "Processando..."
                    ) : (
                      <>
                        <FontAwesomeIcon
                          icon={faShieldHalved}
                          className="w-4 h-4"
                        />
                        Conceder Selo do Mediador
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Aba: Criar Solicitação por Aluno ─────────────────────────────────────────
function AbaCriarSolicitacao({ usuario }) {
  const toast = useToast();
  const [alunosPnee, setAlunosPnee] = useState([]);
  const [disciplinas, setDisciplinas] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);

  const [form, setForm] = useState({
    matricula_aluno: "",
    disciplina: "",
    tipo_suporte: "",
    descricao: "",
    data_preferencial: "",
  });

  useEffect(() => {
    Promise.all([buscarAlunosPnee(), buscarDisciplinas()])
      .then(([a, d]) => {
        const aprovados = Array.isArray(a)
          ? a.filter((al) => al.necessidades_especiais)
          : [];
        setAlunosPnee(aprovados);
        setDisciplinas(d || []);
      })
      .finally(() => setCarregando(false));
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.matricula_aluno || !form.disciplina || !form.tipo_suporte) {
      toast.error(
        "Preencha os campos obrigatórios: aluno, disciplina e tipo de suporte.",
      );
      return;
    }

    if (form.data_preferencial && isFimDeSemana(form.data_preferencial)) {
      toast.error(
        "Não é permitido solicitar atendimento aos sábados ou domingos.",
      );
      return;
    }

    if (form.data_preferencial && isFeriadoOuRecesso(form.data_preferencial)) {
      toast.error(
        "Não é permitido solicitar atendimento em dias de feriado ou recesso.",
      );
      return;
    }

    setEnviando(true);
    try {
      const mediadorId = usuario?.id || usuario?.matricula || null;
      const payload = {
        matricula_aluno: form.matricula_aluno,
        id_mediador: mediadorId,
        disciplina: form.disciplina,
        tipo_suporte: form.tipo_suporte,
        descricao: form.descricao || null,
        data_preferencial: form.data_preferencial || null,
      };
      const resultado = await criarSolicitacaoPorMediador(payload);
      toast.success(
        `Solicitação #${resultado.id} criada com sucesso para ${resultado.aluno_nome}!`,
      );
      setForm({
        matricula_aluno: "",
        disciplina: "",
        tipo_suporte: "",
        descricao: "",
        data_preferencial: "",
      });
    } catch (err) {
      toast.error(err.message || "Erro ao criar solicitação");
    } finally {
      setEnviando(false);
    }
  };

  const alunoSelecionado = alunosPnee.find(
    (a) => a.matricula === form.matricula_aluno,
  );

  if (carregando) {
    return <Loading texto="Carregando dados..." telaInteira />;
  }

  return (
    <div className="p-6">
      {/* Explicação */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6 flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
          <FontAwesomeIcon
            icon={faCircleInfo}
            className="w-4 h-4 text-blue-700"
          />
        </div>
        <div>
          <p className="text-xs font-bold text-blue-800">
            Criação de Solicitação em Nome do Aluno
          </p>
          <p className="text-xs text-blue-700 mt-0.5 leading-relaxed">
            Use este formulário quando o aluno PNEE não tiver condições de fazer
            a solicitação sozinho (ex.: aluno cego, sem movimento nos membros
            superiores, etc.). A solicitação será vinculada ao aluno escolhido e
            ao seu perfil de mediador.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Aluno */}
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            Aluno PNEE <span className="text-red-500">*</span>
          </label>
          {alunosPnee.length > 0 ? (
            <select
              name="matricula_aluno"
              value={form.matricula_aluno}
              onChange={handleChange}
              className="w-full rounded-xl border border-gray-300 bg-gray-50 px-3 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:border-transparent"
            >
              <option value="">Selecione o aluno...</option>
              {alunosPnee.map((a) => (
                <option key={a.aluno_id} value={a.matricula}>
                  {a.nome} — Mat. {a.matricula}
                </option>
              ))}
            </select>
          ) : (
            <div className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-xs text-violet-800">
              Nenhum aluno PNEE aprovado ainda. Aprove o laudo do aluno na aba{" "}
              <strong>Validação de Laudos PNEE</strong> primeiro.
            </div>
          )}
          {alunoSelecionado && (
            <div className="mt-2 flex items-center gap-2 text-xs text-violet-700 bg-violet-50 border border-violet-200 rounded-lg px-3 py-1.5">
              <FontAwesomeIcon icon={faCheck} className="w-3.5 h-3.5" />
              {alunoSelecionado.nome} •{" "}
              {alunoSelecionado.email || "E-mail não informado"}
            </div>
          )}
        </div>

        {/* Disciplina */}
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            Disciplina <span className="text-red-500">*</span>
          </label>
          {disciplinas.length > 0 ? (
            <select
              name="disciplina"
              value={form.disciplina}
              onChange={handleChange}
              className="w-full rounded-xl border border-gray-300 bg-gray-50 px-3 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:border-transparent"
            >
              <option value="">Selecione a disciplina...</option>
              {disciplinas.map((d) => (
                <option key={d.id || d.nome} value={d.nome}>
                  {d.nome}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              name="disciplina"
              value={form.disciplina}
              onChange={handleChange}
              placeholder="Nome da disciplina"
              className="w-full rounded-xl border border-gray-300 bg-gray-50 px-3 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:border-transparent"
            />
          )}
        </div>

        {/* Tipo de Suporte */}
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            Tipo de Suporte <span className="text-red-500">*</span>
          </label>
          <select
            name="tipo_suporte"
            value={form.tipo_suporte}
            onChange={handleChange}
            className="w-full rounded-xl border border-gray-300 bg-gray-50 px-3 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:border-transparent"
          >
            <option value="">Selecione o tipo de suporte...</option>
            <option value="Intérprete de Libras">Intérprete de Libras</option>
            <option value="Apoio Braille / Audiodescrição">Apoio Braille / Audiodescrição</option>
            <option value="Acompanhamento Pedagógico">Acompanhamento Pedagógico</option>
            <option value="Apoio à Mobilidade">Apoio à Mobilidade</option>
            <option value="Suporte para Transtornos">Suporte para Transtornos</option>
            <option value="Prova Oral">Prova Oral</option>
            <option value="Tempo Adicional">Tempo Adicional</option>
            <option value="Material Adaptado">Material Adaptado</option>
            <option value="Transcritor">Transcritor</option>
            <option value="Ledor">Ledor</option>
            <option value="Sala Separada">Sala Separada</option>
            <option value="Outro">Outro</option>
          </select>
        </div>

        {/* Data Preferencial */}
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            Data Preferencial (opcional)
          </label>
          <input
            type="date"
            name="data_preferencial"
            value={form.data_preferencial}
            onChange={handleChange}
            min={new Date().toISOString().split("T")[0]}
            className="w-full rounded-xl border border-gray-300 bg-gray-50 px-3 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:border-transparent"
          />
        </div>

        {/* Observações */}
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            Observações / Necessidade do Aluno (opcional)
          </label>
          <textarea
            name="descricao"
            value={form.descricao}
            onChange={handleChange}
            rows={3}
            placeholder="Descreva a necessidade específica do aluno PNEE..."
            className="w-full rounded-xl border border-gray-300 bg-gray-50 px-3 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:border-transparent resize-none"
          />
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={enviando}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#4a1575] hover:bg-[#5b1f86] text-white text-sm font-semibold transition-colors disabled:opacity-60"
          >
            {enviando ? (
              <>
                <FontAwesomeIcon
                  icon={faSpinner}
                  className="w-4 h-4 animate-spin"
                />
                Criando...
              </>
            ) : (
              <>
                <FontAwesomeIcon icon={faFileLines} className="w-4 h-4" />
                Criar Solicitação em Nome do Aluno
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

// ── Aba: Atendimentos TAI & Chat ────────────────────────────────────────────
function AbaAtendimentosChat({
  atendimentos,
  carregando,
  onAbrirChat,
  chatAtendimentoId,
}) {
  const navigate = useNavigate();
  return (
    <div className="p-6">
      <div className="bg-violet-50 border border-violet-200 rounded-xl p-4 flex items-start gap-3 mb-6">
        <div className="w-8 h-8 rounded-lg bg-violet-100 flex items-center justify-center shrink-0">
          <FontAwesomeIcon
            icon={faCommentDots}
            className="w-4 h-4 text-violet-800"
          />
        </div>
        <div>
          <p className="text-xs font-bold text-violet-900">
            Canal de Comunicação dos Atendimentos TAI
          </p>
          <p className="text-xs text-violet-700 mt-0.5 leading-relaxed">
            Aqui você pode acompanhar as mensagens trocadas entre alunos e
            professores referentes a cada atendimento TAI e interagir
            diretamente pelo chat.
          </p>
        </div>
      </div>

      {carregando ? (
        <Loading texto="Carregando atendimentos..." />
      ) : atendimentos.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <p className="text-sm">
            Nenhum atendimento TAI encontrado no momento.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {atendimentos.map((atend) => (
            <div
              key={atend.id}
              className="border border-gray-200 rounded-2xl bg-white p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-purple-700">
                    Atendimento #{atend.id} • {atend.disciplina_nome}
                  </span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-violet-100 text-violet-800">
                    {atend.status}
                  </span>
                  {atend.tem_selo && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-purple-50 text-purple-700 border border-purple-200">
                      Selo PNEE
                    </span>
                  )}
                </div>

                <h3 className="text-sm font-semibold text-gray-800">
                  {atend.assunto}
                </h3>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 pt-1">
                  <span>
                    Aluno:{" "}
                    <strong className="text-gray-700">
                      {atend.aluno_nome || "Não identificado"}
                    </strong>{" "}
                    {atend.aluno_matricula ? `(${atend.aluno_matricula})` : ""}
                  </span>
                  <span>
                    Professor:{" "}
                    <strong className="text-gray-700">
                      {atend.professor_nome || "A definir"}
                    </strong>
                  </span>
                  <span>
                    Data:{" "}
                    <strong className="text-gray-700">
                      {formatarData(atend.data_atendimento)}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <FontAwesomeIcon
                      icon={faUsers}
                      className="w-3.5 h-3.5 text-emerald-600"
                    />
                    <strong className="text-gray-700">
                      {atend.total_alunos ?? 0}
                    </strong>{" "}
                    aluno(s) inscrito(s)
                  </span>
                </div>
              </div>

              <div className="shrink-0 flex items-center justify-end gap-2 flex-wrap">
                {atend.link_ca_online && (
                  <a
                    href={atend.link_ca_online}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors"
                  >
                    <FontAwesomeIcon icon={faVideo} className="w-3.5 h-3.5" />
                    CA Online
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => navigate(`/ca/${atend.id}`)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white text-violet-700 border border-violet-200 hover:bg-violet-50 transition-colors"
                >
                  <FontAwesomeIcon
                    icon={faArrowUpRightFromSquare}
                    className="w-3.5 h-3.5"
                  />
                  Ver CA
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAbrirChat(
                      atend.id,
                      atend.assunto || atend.disciplina_nome,
                    )
                  }
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-xs ${
                    chatAtendimentoId === atend.id
                      ? "bg-violet-600 text-white"
                      : "bg-violet-700 hover:bg-violet-800 text-white"
                  }`}
                >
                  <FontAwesomeIcon icon={faCommentDots} className="w-4 h-4" />
                  {chatAtendimentoId === atend.id
                    ? "Chat Aberto"
                    : "Abrir Chat"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Componente Principal ─────────────────────────────────────────────────────
const DashboardMediador = ({ abaPadrao = "laudos" }) => {
  const toast = useToast();
  const [usuario] = useState(() => lerUsuarioLocal(null));
  const [abaAtiva, setAbaAtiva] = useState(abaPadrao);
  const [prevAbaPadrao, setPrevAbaPadrao] = useState(abaPadrao);
  if (prevAbaPadrao !== abaPadrao) {
    setPrevAbaPadrao(abaPadrao);
    setAbaAtiva(abaPadrao);
  }

  const [solicitacoesPendentes, setSolicitacoesPendentes] = useState([]);
  const [carregandoSolicitacoes, setCarregandoSolicitacoes] = useState(true);
  const [processandoSolicitacaoId, setProcessandoSolicitacaoId] =
    useState(null);

  const [laudosPnee, setLaudosPnee] = useState([]);
  const [carregandoLaudos, setCarregandoLaudos] = useState(true);
  const [processandoLaudoId, setProcessandoLaudoId] = useState(null);

  const [atendimentosTai, setAtendimentosTai] = useState([]);
  const [carregandoAtendimentos, setCarregandoAtendimentos] = useState(true);
  const [chatAtendimentoId, setChatAtendimentoId] = useState(null);
  const [chatTitulo, setChatTitulo] = useState("Chat do Atendimento");

  // Modais de confirmação
  const [modalLaudo, setModalLaudo] = useState(null); // { item, aprovado }
  const [modalSelo, setModalSelo] = useState(null); // { sol, acao: "selar" | "remover" }

  const carregarSolicitacoes = async () => {
    try {
      const dados = await buscarSolicitacoesPendentes();
      setSolicitacoesPendentes(dados || []);
    } catch {
      setSolicitacoesPendentes([]);
    } finally {
      setCarregandoSolicitacoes(false);
    }
  };

  const carregarLaudos = async () => {
    try {
      const dados = await fetchLaudosPnee();
      setLaudosPnee(dados || []);
    } catch {
      setLaudosPnee([]);
    } finally {
      setCarregandoLaudos(false);
    }
  };

  const carregarAtendimentos = async () => {
    try {
      const dados = await buscarAtendimentosMediadorTai();
      setAtendimentosTai(dados || []);
    } catch {
      setAtendimentosTai([]);
    } finally {
      setCarregandoAtendimentos(false);
    }
  };

  useEffect(() => {
    carregarSolicitacoes();
    carregarLaudos();
    carregarAtendimentos();
  }, []);

  const nomeMediador = usuario?.nome ? usuario.nome.split(" ")[0] : "Mediador";

  const confirmarSelo = async (motivo) => {
    if (!modalSelo) return;
    const { sol, acao } = modalSelo;
    setProcessandoSolicitacaoId(sol.id);
    try {
      if (acao === "selar") {
        const mediadorId = usuario?.id || usuario?.matricula || null;
        await selarSolicitacao(sol.id, mediadorId);
        toast.success(
          `Selo de Validação PNEE concedido à solicitação #${sol.id}! O professor já pode aprovar e agendar.`,
        );
      } else {
        await removerSeloSolicitacao(sol.id, motivo || null);
        toast.info(`Selo removido da solicitação #${sol.id}.`);
      }
      setModalSelo(null);
      await carregarSolicitacoes();
    } catch (error) {
      toast.error(error.message || "Erro ao atualizar selo.");
    } finally {
      setProcessandoSolicitacaoId(null);
    }
  };

  const confirmarAvaliacaoLaudo = async (motivo) => {
    if (!modalLaudo) return;
    const { item, aprovado } = modalLaudo;
    setProcessandoLaudoId(item.aluno_id);
    try {
      await avaliarLaudoPnee(item.aluno_id, aprovado, motivo || null);
      setModalLaudo(null);
      await carregarLaudos();
      toast.success(
        aprovado
          ? `PNEE de ${item.nome} aprovado! O menu 'Solicitar Atendimento' foi liberado para o aluno.`
          : `Laudo PNEE de ${item.nome} recusado.`,
      );
    } catch (error) {
      toast.error(error.message || "Erro ao avaliar laudo PNEE");
    } finally {
      setProcessandoLaudoId(null);
    }
  };

  const handleAbrirChat = (atendId, titulo) => {
    setChatAtendimentoId(atendId);
    setChatTitulo(titulo || "Chat do Atendimento");
  };

  const laudosPendentes = laudosPnee.filter(
    (l) => (l.status_pnee || (l.necessidades_especiais ? "approved" : "pending")) === "pending",
  );

  const abas = [
    {
      id: "laudos",
      label: "Validação de Laudos PNEE",
      badge: laudosPnee.length,
      badgeCor: "bg-violet-100 text-violet-800",
    },
    {
      id: "solicitacoes",
      label: "Solicitações TAI",
      badge: solicitacoesPendentes.length,
      badgeCor: "bg-violet-100 text-violet-800",
    },
    {
      id: "atendimentos",
      label: "Atendimentos & Chat",
      badge: atendimentosTai.length,
      badgeCor: "bg-violet-100 text-violet-800",
    },
    { id: "criar", label: "Criar por Aluno", badge: null, badgeCor: "" },
  ];

  return (
    <PageShell>
      <PageHeader
        role="mediador"
        badge="NAPNE / TAI"
        title={`Área do Mediador — ${nomeMediador}`}
        subtitle="Valide laudos PNEE, conceda o selo às solicitações TAI e crie solicitações em nome de alunos."
      />

      {/* Cards de Métricas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-violet-50 text-violet-700 flex items-center justify-center shrink-0">
            <FontAwesomeIcon icon={faFileLines} className="w-6 h-6" />
          </div>
          <div>
            <span className="text-2xl font-bold text-violet-700 block leading-tight">
              {laudosPendentes.length}
            </span>
            <span className="text-xs text-gray-500 font-medium">
              Laudos PNEE para validar
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <FontAwesomeIcon icon={faClock} className="w-6 h-6" />
          </div>
          <div>
            <span className="text-2xl font-bold text-amber-600 block leading-tight">
              {solicitacoesPendentes.length}
            </span>
            <span className="text-xs text-gray-500 font-medium">
              Solicitações TAI pendentes
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-violet-50 text-violet-700 flex items-center justify-center shrink-0">
            <FontAwesomeIcon icon={faShieldHalved} className="w-6 h-6" />
          </div>
          <div>
            <span className="text-2xl font-bold text-violet-700 block leading-tight">
              {laudosPnee.filter((l) => l.necessidades_especiais).length}
            </span>
            <span className="text-xs text-gray-500 font-medium">
              Selos emitidos (PNEE aprovados)
            </span>
          </div>
        </div>
      </div>

      {/* Painel com abas */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {/* Abas */}
        <div className="flex border-b border-gray-100 text-sm font-semibold overflow-x-auto">
          {abas.map((aba) => (
            <button
              key={aba.id}
              onClick={() => setAbaAtiva(aba.id)}
              className={`flex-1 min-w-max py-4 px-4 text-center border-b-2 transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
                abaAtiva === aba.id
                  ? "border-[#4a1575] text-[#4a1575]"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              <span>{aba.label}</span>
              {aba.badge !== null && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${aba.badgeCor}`}
                >
                  {aba.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Conteúdo */}
        {abaAtiva === "laudos" && (
          <AbaLaudos
            laudosPnee={laudosPnee}
            carregando={carregandoLaudos}
            processandoId={processandoLaudoId}
            onSolicitarAvaliacao={(item, aprovado) =>
              setModalLaudo({ item, aprovado })
            }
          />
        )}
        {abaAtiva === "solicitacoes" && (
          <AbaSolicitacoes
            solicitacoes={solicitacoesPendentes}
            carregando={carregandoSolicitacoes}
            processandoId={processandoSolicitacaoId}
            onSelar={(sol) => setModalSelo({ sol, acao: "selar" })}
            onRemoverSelo={(sol) => setModalSelo({ sol, acao: "remover" })}
          />
        )}
        {abaAtiva === "atendimentos" && (
          <AbaAtendimentosChat
            atendimentos={atendimentosTai}
            carregando={carregandoAtendimentos}
            onAbrirChat={handleAbrirChat}
            chatAtendimentoId={chatAtendimentoId}
          />
        )}
        {abaAtiva === "criar" && <AbaCriarSolicitacao usuario={usuario} />}
      </div>

      {/* Chat flutuante para o Mediador */}
      {chatAtendimentoId && (
        <ChatAtendimento
          atendimentoId={chatAtendimentoId}
          titulo={chatTitulo}
          abertoInicial={true}
          onFechar={() => setChatAtendimentoId(null)}
        />
      )}

      {/* Modal: Avaliar Laudo PNEE */}
      <ConfirmModal
        open={Boolean(modalLaudo)}
        title={
          modalLaudo?.aprovado
            ? `Aprovar cadastro PNEE de ${modalLaudo?.item?.nome || ""}?`
            : `Recusar cadastro PNEE de ${modalLaudo?.item?.nome || ""}?`
        }
        description={
          modalLaudo?.aprovado
            ? "Ao aprovar, o aluno receberá uma notificação e terá a opção 'Solicitar Atendimento' (TAI) liberada imediatamente."
            : "O aluno será notificado de que o laudo não foi aprovado e continuará com acesso de aluno regular."
        }
        confirmLabel={modalLaudo?.aprovado ? "Aprovar PNEE" : "Recusar PNEE"}
        cancelLabel="Cancelar"
        variant={modalLaudo?.aprovado ? "violet" : "danger"}
        loading={processandoLaudoId === modalLaudo?.item?.aluno_id}
        showReason={!modalLaudo?.aprovado}
        requireReason={!modalLaudo?.aprovado}
        reasonLabel="Motivo da recusa (enviado ao aluno)"
        reasonPlaceholder="Ex.: Documento ilegível ou incompleto. Por favor, reenvie o laudo completo."
        onConfirm={confirmarAvaliacaoLaudo}
        onClose={() => setModalLaudo(null)}
      />

      {/* Modal: Conceder ou Remover Selo */}
      <ConfirmModal
        open={Boolean(modalSelo)}
        title={
          modalSelo?.acao === "selar"
            ? `Conceder Selo PNEE à solicitação #${modalSelo?.sol?.id || ""}?`
            : `Remover Selo PNEE da solicitação #${modalSelo?.sol?.id || ""}?`
        }
        description={
          modalSelo?.acao === "selar"
            ? `Você está validando a necessidade de ${modalSelo?.sol?.aluno?.nome || "aluno"} em ${modalSelo?.sol?.disciplina_nome || ""}. O professor poderá aprovar e agendar em seguida.`
            : "Ao remover o selo, a solicitação deixa de aparecer para aprovação do professor e o aluno será notificado."
        }
        confirmLabel={
          modalSelo?.acao === "selar" ? "Conceder Selo" : "Remover Selo"
        }
        cancelLabel="Cancelar"
        variant={modalSelo?.acao === "selar" ? "violet" : "danger"}
        loading={processandoSolicitacaoId === modalSelo?.sol?.id}
        showReason={modalSelo?.acao === "remover"}
        requireReason={false}
        reasonLabel="Motivo da remoção do selo (opcional)"
        reasonPlaceholder="Informe uma orientação para o aluno..."
        onConfirm={confirmarSelo}
        onClose={() => setModalSelo(null)}
      />
    </PageShell>
  );
};

export default DashboardMediador;
