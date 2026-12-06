import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faTriangleExclamation,
  faCheck,
  faClock,
  faLocationDot,
  faBook,
  faVideo,
  faTrash,
} from "@fortawesome/free-solid-svg-icons";
import {
  buscarHorariosProfessor,
  adicionarHorarioProfessor,
  removerHorarioProfessor,
  alternarHorarioProfessor,
} from "../../services/professor/horarios";
import { lerUsuarioLocal } from "../../services/api";
import PageShell from "../../components/ui/PageShell";
import PageHeader from "../../components/ui/PageHeader";
import CardEstatisticas from "../../components/CardEstatisticas";
import ConfirmModal from "../../components/ui/ConfirmModal";
import Loading from "../../components/ui/Loading";
import { useToast } from "../../context/ToastContext";

const DIAS_SEMANA = [
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
];

const inputClass =
  "w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm text-gray-700 bg-white " +
  "focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500";

export default function ProfessorHorarios() {
  const toast = useToast();
  const [horarios, setHorarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [modalAberto, setModalAberto] = useState(false);
  const [modalRemoverId, setModalRemoverId] = useState(null);
  const [removendo, setRemovendo] = useState(false);
  const [alternandoId, setAlternandoId] = useState(null);

  // Form states
  const [formDia, setFormDia] = useState("Segunda-feira");
  const [formHoraInicio, setFormHoraInicio] = useState("14:00");
  const [formHoraFim, setFormHoraFim] = useState("16:00");
  const [formLocal, setFormLocal] = useState("Sala de Professores - Bloco B");
  const [formModalidade, setFormModalidade] = useState("Presencial");
  const [formDisciplina, setFormDisciplina] = useState("Todas as disciplinas");

  const usuario = lerUsuarioLocal(null);

  const matricula = usuario?.matricula || "";

  const carregarHorarios = async () => {
    if (!matricula) {
      setErro("Matrícula do professor não identificada.");
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setErro("");
      const data = await buscarHorariosProfessor(matricula);
      setHorarios(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setErro("Não foi possível carregar os horários de atendimento.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregarHorarios();
  }, [matricula]);

  const handleSalvarHorario = async (e) => {
    e.preventDefault();
    if (!formHoraInicio || !formHoraFim) {
      setErro("Informe os horários de início e fim.");
      return;
    }
    try {
      setSalvando(true);
      setErro("");
      await adicionarHorarioProfessor(matricula, {
        dia_semana: formDia,
        hora_inicio: formHoraInicio,
        hora_fim: formHoraFim,
        local: formLocal || "Sala de Professores",
        modalidade: formModalidade,
        disciplina: formDisciplina || "Todas as disciplinas",
      });
      setSucesso("Horário cadastrado com sucesso!");
      toast.success("Horário cadastrado com sucesso!");
      setModalAberto(false);
      setTimeout(() => setSucesso(""), 4000);
      await carregarHorarios();
    } catch (err) {
      console.error(err);
      const msg = err.message || "Erro ao cadastrar horário.";
      setErro(msg);
      toast.error(msg);
    } finally {
      setSalvando(false);
    }
  };

  const handleToggleAtivo = async (id) => {
    if (alternandoId === id) return;
    setAlternandoId(id);
    try {
      await alternarHorarioProfessor(matricula, id);
      setHorarios((prev) =>
        prev.map((h) => (h.id === id ? { ...h, ativo: !h.ativo } : h)),
      );
      toast.info("Status do horário atualizado.");
    } catch (err) {
      console.error(err);
      setErro("Falha ao alterar status do horário.");
      toast.error("Falha ao alterar status do horário.");
    } finally {
      setAlternandoId(null);
    }
  };

  const confirmarRemocao = async () => {
    if (!modalRemoverId) return;
    setRemovendo(true);
    try {
      await removerHorarioProfessor(matricula, modalRemoverId);
      setHorarios((prev) => prev.filter((h) => h.id !== modalRemoverId));
      setModalRemoverId(null);
      setSucesso("Horário removido com sucesso.");
      toast.success("Horário removido com sucesso.");
      setTimeout(() => setSucesso(""), 3000);
    } catch (err) {
      console.error(err);
      setErro("Falha ao remover horário.");
      toast.error("Falha ao remover horário.");
    } finally {
      setRemovendo(false);
    }
  };

  // Calcular métricas
  const totalJanelas = horarios.length;
  const janelasAtivas = horarios.filter((h) => h.ativo).length;
  const diasAtendidos = new Set(
    horarios.filter((h) => h.ativo).map((h) => h.dia_semana),
  ).size;

  const btnNovoHorario = (
    <button
      type="button"
      onClick={() => {
        setErro("");
        setModalAberto(true);
      }}
      className="inline-flex items-center gap-2 bg-white/15 hover:bg-white/25 text-white font-medium px-4 py-2.5 rounded-lg transition-all text-sm"
    >
      + Adicionar horário
    </button>
  );

  return (
    <PageShell>
      <PageHeader
        role="professor"
        title="Horários de Atendimento"
        subtitle="Defina e gerencie os períodos semanais disponíveis para plantão e CA."
        actions={btnNovoHorario}
      />

      <div className="pb-6">
        {/* Alertas */}
        {erro && (
          <div className="mb-6 bg-red-50 border-l-4 border-red-500 p-4 rounded-r-lg text-red-700 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <FontAwesomeIcon
                icon={faTriangleExclamation}
                className="w-5 h-5 text-red-500 shrink-0"
              />
              <span>{erro}</span>
            </div>
            <button
              onClick={() => setErro("")}
              className="text-red-500 hover:text-red-700 font-bold ml-4"
            >
              ✕
            </button>
          </div>
        )}

        {sucesso && (
          <div className="mb-6 bg-emerald-50 border-l-4 border-emerald-500 p-4 rounded-r-lg text-emerald-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <FontAwesomeIcon
                icon={faCheck}
                className="w-5 h-5 text-emerald-600 shrink-0"
              />
              <span>{sucesso}</span>
            </div>
            <button
              onClick={() => setSucesso("")}
              className="text-emerald-600 hover:text-emerald-800 font-bold ml-4"
            >
              ✕
            </button>
          </div>
        )}

        {/* Grade de Estatísticas (padrão do site) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-8">
          <CardEstatisticas
            stat={{ label: "Janelas cadastradas", value: totalJanelas }}
            index={0}
            role="professor"
          />
          <CardEstatisticas
            stat={{ label: "Horários ativos", value: janelasAtivas }}
            index={1}
            role="professor"
          />
          <CardEstatisticas
            stat={{ label: "Dias com atendimento", value: diasAtendidos }}
            index={2}
            role="professor"
          />
        </div>

        {/* Seção Principal de Horários por Dia da Semana */}
        <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-6 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-gray-800">
                Grade Semanal de Disponibilidade
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Ative ou desative horários para controlar quando os alunos podem
                solicitar agendamento
              </p>
            </div>
          </div>

          {loading ? (
            <Loading texto="Carregando horários de atendimento..." tamanho="sm" />
          ) : (
            <div className="divide-y divide-gray-100">
              {DIAS_SEMANA.map((dia) => {
                const horariosDia = horarios.filter(
                  (h) => h.dia_semana === dia,
                );
                return (
                  <div key={dia} className="p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-600"></span>
                        <h3 className="font-semibold text-gray-800 text-lg">
                          {dia}
                        </h3>
                        <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-gray-100 text-gray-600">
                          {horariosDia.length} horário(s)
                        </span>
                      </div>
                    </div>

                    {horariosDia.length === 0 ? (
                      <p className="text-sm text-gray-400 italic pl-5">
                        Nenhum horário cadastrado para este dia.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pl-5">
                        {horariosDia.map((item) => (
                          <div
                            key={item.id}
                            className={`p-4 rounded-xl border transition-all ${
                              item.ativo
                                ? "border-emerald-200 bg-emerald-50/20 shadow-sm"
                                : "border-gray-200 bg-gray-50/60 opacity-60"
                            }`}
                          >
                            <div className="flex items-start justify-between mb-3">
                              <div className="flex items-center gap-2">
                                <FontAwesomeIcon
                                  icon={faClock}
                                  className="w-4 h-4 text-emerald-700"
                                />
                                <span className="font-bold text-gray-800">
                                  {item.hora_inicio} às {item.hora_fim}
                                </span>
                              </div>
                              <button
                                onClick={() => handleToggleAtivo(item.id)}
                                disabled={alternandoId === item.id}
                                title={
                                  item.ativo
                                    ? "Desativar horário"
                                    : "Ativar horário"
                                }
                                className={`text-xs px-2 py-1 rounded font-medium cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-wait ${
                                  item.ativo
                                    ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                    : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                                }`}
                              >
                                {alternandoId === item.id
                                  ? "..."
                                  : item.ativo
                                    ? "Ativo"
                                    : "Inativo"}
                              </button>
                            </div>

                            <div className="space-y-1.5 text-xs text-gray-600 mb-4">
                              <div className="flex items-center gap-1.5">
                                <FontAwesomeIcon
                                  icon={faLocationDot}
                                  className="w-3.5 h-3.5 text-gray-400 shrink-0"
                                />
                                <span className="truncate">
                                  {item.local || "Sala de Professores"}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <FontAwesomeIcon
                                  icon={faVideo}
                                  className="w-3.5 h-3.5 text-gray-400 shrink-0"
                                />
                                <span>{item.modalidade || "Presencial"}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <FontAwesomeIcon
                                  icon={faBook}
                                  className="w-3.5 h-3.5 text-gray-400 shrink-0"
                                />
                                <span className="truncate">
                                  {item.disciplina || "Todas as disciplinas"}
                                </span>
                              </div>
                            </div>

                            <div className="pt-2 border-t border-gray-100 flex justify-end">
                              <button
                                onClick={() => setModalRemoverId(item.id)}
                                className="text-xs text-red-600 hover:text-red-800 font-medium flex items-center gap-1 hover:underline cursor-pointer"
                              >
                                <FontAwesomeIcon
                                  icon={faTrash}
                                  className="w-3.5 h-3.5"
                                />
                                Excluir
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal de Cadastro de Horário */}
      {modalAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-gray-900">
                  Novo Horário de Atendimento
                </h2>
                <p className="text-xs text-gray-500 mt-1">
                  Defina o dia, o período e o local em que você estará
                  disponível.
                </p>
              </div>
              <button
                onClick={() => setModalAberto(false)}
                className="text-gray-400 hover:text-gray-600 text-lg leading-none"
                aria-label="Fechar"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSalvarHorario} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Dia da Semana
                </label>
                <select
                  value={formDia}
                  onChange={(e) => setFormDia(e.target.value)}
                  className={inputClass}
                >
                  {DIAS_SEMANA.map((dia) => (
                    <option key={dia} value={dia}>
                      {dia}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Hora de Início
                  </label>
                  <input
                    type="time"
                    value={formHoraInicio}
                    onChange={(e) => setFormHoraInicio(e.target.value)}
                    required
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Hora de Término
                  </label>
                  <input
                    type="time"
                    value={formHoraFim}
                    onChange={(e) => setFormHoraFim(e.target.value)}
                    required
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Local / Sala
                </label>
                <input
                  type="text"
                  value={formLocal}
                  onChange={(e) => setFormLocal(e.target.value)}
                  placeholder="Ex: Sala de Professores - Bloco B"
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Modalidade
                  </label>
                  <select
                    value={formModalidade}
                    onChange={(e) => setFormModalidade(e.target.value)}
                    className={inputClass}
                  >
                    <option value="Presencial">Presencial</option>
                    <option value="Remoto">Remoto</option>
                    <option value="Híbrido">Híbrido</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Disciplina
                  </label>
                  <input
                    type="text"
                    value={formDisciplina}
                    onChange={(e) => setFormDisciplina(e.target.value)}
                    placeholder="Ex: Todas as disciplinas"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalAberto(false)}
                  className="px-4 py-2.5 border border-gray-200 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando}
                  className="px-5 py-2.5 bg-emerald-700 text-white rounded-lg text-sm font-semibold hover:bg-emerald-800 shadow-sm transition-colors disabled:opacity-50"
                >
                  {salvando ? "Salvando..." : "Salvar Horário"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(modalRemoverId)}
        title="Remover janela de horário?"
        description="Tem certeza que deseja remover este horário da sua grade semanal de disponibilidade?"
        confirmLabel="Sim, remover"
        cancelLabel="Cancelar"
        variant="danger"
        loading={removendo}
        onConfirm={confirmarRemocao}
        onClose={() => setModalRemoverId(null)}
      />
    </PageShell>
  );
}
