import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faArrowUpRightFromSquare,
  faCalendarDays,
  faChalkboardUser,
  faCheckCircle,
  faClock,
  faCommentDots,
  faLocationDot,
  faPaperPlane,
  faShieldHalved,
  faSpinner,
  faStar,
  faTag,
  faTrash,
  faUser,
  faUserCheck,
  faUsers,
  faVideo,
} from "@fortawesome/free-solid-svg-icons";
import PageShell from "../../components/ui/PageShell";
import PageHeader from "../../components/ui/PageHeader";
import Loading from "../../components/ui/Loading";
import ConfirmModal from "../../components/ui/ConfirmModal";
import ChatAtendimento from "../../components/ChatAtendimento";
import { useToast } from "../../context/ToastContext";
import { resolveRoleFromUser } from "../../theme/roles";
import { apiJson } from "../../services/httpClient";
import {
  avaliarCA,
  buscarAvaliacoesCA,
  buscarComentariosCA,
  buscarDetalhesCA,
  cancelarPresencaCA,
  concluirCA,
  confirmarPresencaCA,
  criarComentarioCA,
  excluirComentarioCA,
} from "../../services/ca";

const ROLE_LABEL = {
  aluno: "Aluno",
  professor: "Professor",
  mediador: "Mediador",
  admin: "Admin",
};

const ROLE_BADGE = {
  professor: "bg-blue-100 text-blue-700",
  mediador: "bg-violet-100 text-violet-800 border border-violet-200",
  admin: "bg-slate-200 text-slate-700",
  aluno: "bg-emerald-100 text-emerald-700",
};

function formatarData(iso) {
  if (!iso) return "Data a definir";
  return new Date(`${String(iso).split("T")[0]}T00:00:00`).toLocaleDateString(
    "pt-BR",
    { day: "2-digit", month: "long", year: "numeric" },
  );
}

function formatarDataHora(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatarHorario(inicio, termino) {
  const corta = (v) => (v ? String(v).slice(0, 5) : "");
  if (inicio && termino) return `${corta(inicio)} às ${corta(termino)}`;
  return corta(inicio || termino) || null;
}

// O backend devolve o status com acento ("Concluído"/"Agendado"), então a
// comparação precisa ignorar acentos para reconhecer o estado corretamente.
function normalizarStatus(status) {
  return String(status || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
}

function Estrelas({ valor = 0, interativo = false, onChange = null }) {
  const [hover, setHover] = useState(0);
  const atual = interativo ? hover || valor : valor;
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!interativo}
          onMouseEnter={() => interativo && setHover(n)}
          onMouseLeave={() => interativo && setHover(0)}
          onClick={() => interativo && onChange && onChange(n)}
          className={interativo ? "cursor-pointer" : "cursor-default"}
          title={interativo ? `Dar nota ${n}` : undefined}
        >
          <FontAwesomeIcon
            icon={faStar}
            className={`w-6 h-6 transition-colors ${
              n <= atual ? "text-amber-400" : "text-gray-300"
            }`}
          />
        </button>
      ))}
    </div>
  );
}

export default function DetalhesCA() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [usuario] = useState(() => {
    try {
      return JSON.parse(
        localStorage.getItem("usuario") ||
          localStorage.getItem("suap_user") ||
          "{}",
      );
    } catch {
      return {};
    }
  });
  const role = resolveRoleFromUser(usuario);

  const [dados, setDados] = useState(null);
  const [comentarios, setComentarios] = useState([]);
  const [avaliacoes, setAvaliacoes] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  const [novoComentario, setNovoComentario] = useState("");
  const [enviandoComentario, setEnviandoComentario] = useState(false);

  const [nota, setNota] = useState(0);
  const [comentarioAvaliacao, setComentarioAvaliacao] = useState("");
  const [enviandoAvaliacao, setEnviandoAvaliacao] = useState(false);
  const [avaliacaoEnviada, setAvaliacaoEnviada] = useState(false);
  const [concluindo, setConcluindo] = useState(false);
  const [processandoPresenca, setProcessandoPresenca] = useState(false);
  const [chatAberto, setChatAberto] = useState(false);
  const [modalConcluir, setModalConcluir] = useState(false);
  const [modalDesmarcar, setModalDesmarcar] = useState(false);
  const [modalExcluirComId, setModalExcluirComId] = useState(null);

  const carregar = async () => {
    setCarregando(true);
    setErro("");
    try {
      const [det, com, avals] = await Promise.all([
        buscarDetalhesCA(id),
        buscarComentariosCA(id).catch(() => []),
        buscarAvaliacoesCA(id).catch(() => null),
      ]);
      setDados(det);
      setComentarios(Array.isArray(com) ? com : []);
      setAvaliacoes(Array.isArray(avals?.avaliacoes) ? avals.avaliacoes : []);
    } catch (e) {
      setErro(e.message || "Não foi possível carregar este CA.");
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const enviarComentario = async (e) => {
    e.preventDefault();
    if (!novoComentario.trim()) return;
    setEnviandoComentario(true);
    try {
      const criado = await criarComentarioCA(id, novoComentario.trim());
      setComentarios((prev) => [...prev, criado]);
      setNovoComentario("");
      setDados((prev) =>
        prev ? { ...prev, total_comentarios: (prev.total_comentarios || 0) + 1 } : prev,
      );
      toast.success("Comentário publicado!");
    } catch (err) {
      toast.error(err.message || "Não foi possível enviar o comentário.");
    } finally {
      setEnviandoComentario(false);
    }
  };

  const confirmarRemocaoComentario = async () => {
    if (!modalExcluirComId) return;
    try {
      await excluirComentarioCA(id, modalExcluirComId);
      setComentarios((prev) => prev.filter((c) => c.id !== modalExcluirComId));
      setDados((prev) =>
        prev
          ? {
              ...prev,
              total_comentarios: Math.max(0, (prev.total_comentarios || 1) - 1),
            }
          : prev,
      );
      setModalExcluirComId(null);
      toast.success("Comentário excluído.");
    } catch (err) {
      toast.error(err.message || "Não foi possível excluir o comentário.");
    }
  };

  const enviarAvaliacao = async (e) => {
    e.preventDefault();
    if (!nota) {
      toast.warning("Selecione uma nota de 1 a 5 estrelas.");
      return;
    }
    setEnviandoAvaliacao(true);
    try {
      const res = await avaliarCA(id, nota, comentarioAvaliacao.trim() || null);
      setDados((prev) =>
        prev
          ? {
              ...prev,
              pode_avaliar: false,
              avaliacao: { media: res.media, total: res.total },
              minha_avaliacao: res.avaliacao,
            }
          : prev,
      );
      setAvaliacaoEnviada(true);
      setNota(0);
      setComentarioAvaliacao("");
      toast.success("Avaliação registrada. Obrigado pelo feedback!");
    } catch (err) {
      toast.error(err.message || "Não foi possível registrar a avaliação.");
    } finally {
      setEnviandoAvaliacao(false);
    }
  };

  const confirmarConclusao = async (relatorioTexto) => {
    setConcluindo(true);
    try {
      if (relatorioTexto) {
        await apiJson(`/atendimentos/${id}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "Concluído", relatorio: relatorioTexto }),
        });
      } else {
        await concluirCA(id);
      }
      setModalConcluir(false);
      await carregar();
      toast.success("CA concluído! A avaliação foi liberada para os alunos.");
    } catch (err) {
      toast.error(err.message || "Não foi possível concluir o CA.");
    } finally {
      setConcluindo(false);
    }
  };

  const confirmarPresenca = async () => {
    setProcessandoPresenca(true);
    try {
      await confirmarPresencaCA(id);
      await carregar();
      toast.success("Presença confirmada neste CA!");
    } catch (err) {
      toast.error(err.message || "Não foi possível confirmar a presença.");
    } finally {
      setProcessandoPresenca(false);
    }
  };

  const confirmarDesmarcarPresenca = async () => {
    setProcessandoPresenca(true);
    try {
      await cancelarPresencaCA(id);
      setModalDesmarcar(false);
      await carregar();
      toast.info("Presença desmarcada.");
    } catch (err) {
      toast.error(err.message || "Não foi possível desmarcar a presença.");
    } finally {
      setProcessandoPresenca(false);
    }
  };

  if (carregando) {
    return (
      <PageShell>
        <Loading texto="Carregando CA..." telaInteira role={role} />
      </PageShell>
    );
  }

  if (erro || !dados) {
    return (
      <PageShell>
        <div className="bg-white border border-red-200 rounded-xl p-8 text-center">
          <p className="text-red-600 font-semibold">
            {erro || "CA não encontrado."}
          </p>
          <button
            onClick={() => navigate(-1)}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-semibold"
          >
            <FontAwesomeIcon icon={faArrowLeft} className="w-3.5 h-3.5" />
            Voltar
          </button>
        </div>
      </PageShell>
    );
  }

  const statusNormalizado = normalizarStatus(dados.status);
  const concluido = statusNormalizado === "CONCLUIDO";
  const statusCancelado = statusNormalizado === "CANCELADO";
  const dataFutura = (() => {
    const iso = String(dados.data_atendimento || "").split("T")[0];
    if (!iso) return false;
    const [ano, mes, dia] = iso.split("-").map(Number);
    const data = new Date(ano, (mes || 1) - 1, dia || 1);
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    return data.getTime() > hoje.getTime();
  })();
  const podeGerenciar = Boolean(dados.pode_gerenciar);
  const podeConcluir =
    podeGerenciar && !concluido && !statusCancelado && !dataFutura;
  const avisoDataFutura =
    podeGerenciar && dataFutura && !concluido && !statusCancelado;
  const minhaAvaliacao = dados.minha_avaliacao;

  const roleActionTheme = {
    aluno: "bg-emerald-600 hover:bg-emerald-700",
    professor: "bg-blue-600 hover:bg-blue-700",
    mediador: "bg-violet-700 hover:bg-violet-800",
    admin: "bg-slate-700 hover:bg-slate-800",
  }[role];

  const statusRoleTheme = {
    aluno: "bg-emerald-100 text-emerald-800 border border-emerald-200",
    professor: "bg-blue-100 text-blue-800 border border-blue-200",
    mediador: "bg-amber-100 text-amber-800 border border-amber-200",
    admin: "bg-slate-200 text-slate-800 border border-slate-300",
  }[role];

  return (
    <PageShell>
      <PageHeader
        role={role}
        badge={`Atendimento #${dados.id}`}
        title={dados.disciplina_nome || dados.assunto || "Centro de Aprendizagem"}
        subtitle={dados.assunto || "Detalhes do encontro de CA"}
        actions={
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-semibold transition-colors"
          >
            <FontAwesomeIcon icon={faArrowLeft} className="w-3.5 h-3.5" />
            Voltar
          </button>
        }
      />

      {/* Informações principais */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-xs px-2.5 py-1 rounded-full font-bold ${
                statusCancelado
                  ? "bg-red-100 text-red-700"
                  : concluido
                    ? "bg-slate-100 text-slate-700 border border-slate-200"
                    : statusRoleTheme
              }`}
            >
              {dados.status}
            </span>
            {dados.tipo_atendimento && (
              <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full font-bold bg-gray-100 text-gray-700">
                <FontAwesomeIcon icon={faTag} className="w-3 h-3" />
                {dados.tipo_atendimento}
              </span>
            )}
            {dados.tem_selo && (
              <span className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full font-bold border ${role === "admin" ? "bg-slate-100 text-slate-800 border-slate-300" : role === "mediador" ? "bg-violet-50 text-violet-800 border-violet-300" : role === "professor" ? "bg-blue-50 text-blue-800 border-blue-300" : "bg-emerald-50 text-emerald-800 border-emerald-300"}`}>
                <FontAwesomeIcon icon={faShieldHalved} className="w-3 h-3" />
                Selo do Mediador
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-gray-600">
            <span className="flex items-center gap-2">
              <FontAwesomeIcon icon={faChalkboardUser} className="w-4 h-4 text-gray-400" />
              <span>
                Professor:{" "}
                <strong className="text-gray-800">
                  {dados.professor?.nome || "A definir"}
                </strong>
              </span>
            </span>
            <span className="flex items-center gap-2">
              <FontAwesomeIcon icon={faCalendarDays} className="w-4 h-4 text-gray-400" />
              <span>{formatarData(dados.data_atendimento)}</span>
            </span>
            {formatarHorario(dados.horario_inicio, dados.horario_termino) && (
              <span className="flex items-center gap-2">
                <FontAwesomeIcon icon={faClock} className="w-4 h-4 text-gray-400" />
                <span>{formatarHorario(dados.horario_inicio, dados.horario_termino)}</span>
              </span>
            )}
            <span className="flex items-center gap-2">
              <FontAwesomeIcon icon={faVideo} className="w-4 h-4 text-gray-400" />
              <span>{dados.modalidade || "Modalidade não informada"}</span>
            </span>
            {dados.sala_nome && (
              <span className="flex items-center gap-2">
                <FontAwesomeIcon icon={faLocationDot} className="w-4 h-4 text-gray-400" />
                <span>{dados.sala_nome}</span>
              </span>
            )}
            <span className="flex items-center gap-2">
              <FontAwesomeIcon icon={faUsers} className="w-4 h-4 text-gray-400" />
              <span>
                <strong className="text-gray-800">{dados.total_alunos}</strong>{" "}
                {dados.total_alunos === 1 ? "aluno inscrito" : "alunos inscritos"}
              </span>
            </span>
          </div>

          {dados.mediador_nome && (
            <p className="text-sm text-gray-500">
              Mediador responsável:{" "}
              <strong className="text-gray-700">{dados.mediador_nome}</strong>
            </p>
          )}

          {dados.relatorio && (
            <div className="bg-gray-50 rounded-xl p-3 text-sm text-gray-600">
              <p className="font-semibold text-gray-700 mb-0.5">Relatório</p>
              {dados.relatorio}
            </div>
          )}

          {(dados.link_ca_online ||
            podeConcluir ||
            (role === "aluno" && dados.pode_confirmar_presenca) ||
            (role === "aluno" && dados.pode_desmarcar_presenca)) && (
            <div className="flex flex-wrap items-center gap-2">
              {dados.link_ca_online && (
                <a
                  href={dados.link_ca_online}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition-colors"
                >
                  <FontAwesomeIcon icon={faVideo} className="w-4 h-4" />
                  Entrar na videochamada
                  <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="w-3.5 h-3.5" />
                </a>
              )}
              {role === "aluno" && dados.pode_confirmar_presenca && (
                <button
                  type="button"
                  onClick={confirmarPresenca}
                  disabled={processandoPresenca}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors disabled:opacity-60"
                >
                  {processandoPresenca ? (
                    <FontAwesomeIcon icon={faSpinner} spin className="w-4 h-4" />
                  ) : (
                    <FontAwesomeIcon icon={faUserCheck} className="w-4 h-4" />
                  )}
                  Confirmar presença
                </button>
              )}
              {role === "aluno" && dados.pode_desmarcar_presenca && (
                <button
                  type="button"
                  onClick={() => setModalDesmarcar(true)}
                  disabled={processandoPresenca}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold transition-colors disabled:opacity-60"
                >
                  {processandoPresenca ? (
                    <FontAwesomeIcon icon={faSpinner} spin className="w-4 h-4" />
                  ) : (
                    <FontAwesomeIcon icon={faUserCheck} className="w-4 h-4" />
                  )}
                  Desmarcar presença
                </button>
              )}
              {podeConcluir && (
                <button
                  type="button"
                  onClick={() => setModalConcluir(true)}
                  disabled={concluindo}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-white text-sm font-bold transition-colors disabled:opacity-60 ${roleActionTheme}`}
                >
                  {concluindo ? (
                    <FontAwesomeIcon icon={faSpinner} spin className="w-4 h-4" />
                  ) : (
                    <FontAwesomeIcon icon={faCheckCircle} className="w-4 h-4" />
                  )}
                  Concluir CA
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setChatAberto(true)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-white text-sm font-bold transition-colors ${roleActionTheme}`}
            >
              <FontAwesomeIcon icon={faCommentDots} className="w-4 h-4" />
              Abrir chat do CA
            </button>
          </div>

          {dados.inscrito && (
            <p className="text-sm text-emerald-700 flex items-center gap-2">
              <FontAwesomeIcon icon={faCheckCircle} className="w-4 h-4" />
              Presença confirmada neste CA.
            </p>
          )}

          {avisoDataFutura && (
            <p className="text-xs text-gray-500">
              A conclusão deste CA será liberada em{" "}
              {formatarData(dados.data_atendimento)}.
            </p>
          )}
        </div>

        {/* Alunos inscritos */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2 mb-3">
            <FontAwesomeIcon icon={faUsers} className="w-4 h-4 text-emerald-600" />
            Alunos inscritos ({dados.total_alunos})
          </h3>
          {dados.alunos?.length ? (
            <ul className="space-y-2 max-h-64 overflow-y-auto">
              {dados.alunos.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center gap-2 text-sm text-gray-700 bg-gray-50 rounded-lg px-3 py-2"
                >
                  <FontAwesomeIcon icon={faUser} className="w-3.5 h-3.5 text-gray-400" />
                  <span className="truncate">{a.nome}</span>
                  {a.matricula && (
                    <span className="ml-auto text-xs text-gray-400">
                      {a.matricula}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-400">
              Nenhum aluno individualmente vinculado (CA aberto para a turma).
            </p>
          )}
        </div>
      </div>

      {/* Avaliação do CA */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
          <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
            <FontAwesomeIcon icon={faStar} className="w-4 h-4 text-amber-400" />
            Avaliação do CA
          </h3>
          {dados.avaliacao?.total > 0 && (
            <div className="flex items-center gap-2">
              <Estrelas valor={Math.round(dados.avaliacao.media)} />
              <span className="text-sm font-bold text-gray-800">
                {dados.avaliacao.media?.toFixed(1)}
              </span>
              <span className="text-xs text-gray-400">
                ({dados.avaliacao.total}{" "}
                {dados.avaliacao.total === 1 ? "avaliação" : "avaliações"})
              </span>
            </div>
          )}
        </div>

        {minhaAvaliacao ? (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
            <p className="text-xs font-semibold text-emerald-800 mb-1">
              Sua avaliação
            </p>
            <Estrelas valor={minhaAvaliacao.nota} />
            {minhaAvaliacao.comentario && (
              <p className="text-sm text-gray-700 mt-2">
                "{minhaAvaliacao.comentario}"
              </p>
            )}
          </div>
        ) : dados.pode_avaliar ? (
          <form onSubmit={enviarAvaliacao} className="space-y-3">
            <p className="text-sm text-gray-500">
              O atendimento foi concluído. Avalie sua experiência:
            </p>
            <Estrelas valor={nota} interativo onChange={setNota} />
            <textarea
              value={comentarioAvaliacao}
              onChange={(e) => setComentarioAvaliacao(e.target.value)}
              rows={3}
              placeholder="Conte como foi o atendimento (opcional)"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:border-transparent resize-none"
            />
            <button
              type="submit"
              disabled={enviandoAvaliacao}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-white text-sm font-bold transition-colors disabled:opacity-60"
            >
              {enviandoAvaliacao ? (
                <FontAwesomeIcon icon={faSpinner} spin className="w-4 h-4" />
              ) : (
                <FontAwesomeIcon icon={faStar} className="w-4 h-4" />
              )}
              Enviar avaliação
            </button>
          </form>
        ) : (
          <p className="text-sm text-gray-400">
            {concluido
              ? role === "aluno"
                ? "Apenas alunos inscritos ou participantes deste CA podem avaliá-lo."
                : "Avaliações são enviadas pelos alunos participantes após a conclusão."
              : "A avaliação estará disponível após a conclusão do atendimento."}
          </p>
        )}

        {avaliacaoEnviada && (
          <p className="mt-3 text-sm text-emerald-700 font-semibold">
            Avaliação registrada. Obrigado pelo feedback!
          </p>
        )}

        {avaliacoes.length > 0 && (
          <div className="mt-4 pt-4 border-t border-gray-100 space-y-3">
            <p className="text-xs font-semibold text-gray-500">
              Avaliações dos alunos
            </p>
            {avaliacoes.map((a) => (
              <div key={a.id} className="bg-gray-50 rounded-xl p-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-gray-800">
                    {a.aluno_nome}
                  </span>
                  <Estrelas valor={a.nota} />
                  <span className="text-[11px] text-gray-400 ml-auto">
                    {formatarDataHora(a.criado_em)}
                  </span>
                </div>
                {a.comentario && (
                  <p className="text-sm text-gray-700 mt-1 break-words">
                    {a.comentario}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Comentários públicos */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2 mb-4">
          <FontAwesomeIcon icon={faCommentDots} className="w-4 h-4 text-emerald-600" />
          Comentários ({dados.total_comentarios ?? comentarios.length})
        </h3>

        <div className="space-y-3 mb-5">
          {comentarios.length === 0 ? (
            <p className="text-sm text-gray-400">
              Nenhum comentário ainda. Seja o primeiro a comentar.
            </p>
          ) : (
            comentarios.map((c) => (
              <div
                key={c.id}
                className="flex gap-3 bg-gray-50 rounded-xl p-3"
              >
                <div className={`w-8 h-8 rounded-full text-white flex items-center justify-center text-xs font-bold shrink-0 ${roleActionTheme}`}>
                  {(c.autor_nome || "U").charAt(0).toUpperCase()
                  }
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-gray-800">
                      {c.autor_nome}
                    </span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${ROLE_BADGE[c.autor_role] || ROLE_BADGE.aluno}`}
                    >
                      {ROLE_LABEL[c.autor_role] || "Usuário"}
                    </span>
                    <span className="text-[11px] text-gray-400">
                      {formatarDataHora(c.criado_em)}
                    </span>
                    {c.proprio && (
                      <button
                        onClick={() => setModalExcluirComId(c.id)}
                        className="ml-auto text-gray-300 hover:text-red-500 transition-colors"
                        title="Excluir comentário"
                      >
                        <FontAwesomeIcon icon={faTrash} className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-gray-700 mt-1 break-words">
                    {c.mensagem}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={enviarComentario} className="flex items-end gap-2">
          <textarea
            value={novoComentario}
            onChange={(e) => setNovoComentario(e.target.value)}
            rows={2}
            maxLength={1000}
            placeholder="Escreva um comentário público sobre este CA..."
            className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:border-transparent resize-none"
          />
          <button
            type="submit"
            disabled={enviandoComentario || !novoComentario.trim()}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-bold transition-colors disabled:opacity-50 ${roleActionTheme}`}
          >
            {enviandoComentario ? (
              <FontAwesomeIcon icon={faSpinner} spin className="w-4 h-4" />
            ) : (
              <FontAwesomeIcon icon={faPaperPlane} className="w-4 h-4" />
            )}
            Comentar
          </button>
        </form>
      </div>

      {chatAberto && (
        <ChatAtendimento
          atendimentoId={dados.id}
          titulo={dados.assunto || dados.disciplina_nome || "Atendimento"}
          abertoInicial={true}
          onFechar={() => setChatAberto(false)}
        />
      )}

      <ConfirmModal
        open={modalConcluir}
        title="Concluir este Centro de Aprendizagem?"
        description="Após concluir, os alunos participantes serão notificados para avaliar o atendimento e o status não poderá mais ser alterado."
        confirmLabel="Concluir CA"
        cancelLabel="Cancelar"
        variant="primary"
        loading={concluindo}
        showReason={true}
        requireReason={false}
        reasonLabel="Relatório do atendimento (opcional)"
        reasonPlaceholder="Registre o que foi trabalhado ou observações para o histórico..."
        initialReason={dados.relatorio || ""}
        onConfirm={confirmarConclusao}
        onClose={() => setModalConcluir(false)}
      />

      <ConfirmModal
        open={modalDesmarcar}
        title="Desmarcar presença neste CA?"
        description="Você poderá confirmar presença novamente enquanto o atendimento estiver aberto."
        confirmLabel="Sim, desmarcar"
        cancelLabel="Voltar"
        variant="danger"
        loading={processandoPresenca}
        onConfirm={confirmarDesmarcarPresenca}
        onClose={() => setModalDesmarcar(false)}
      />

      <ConfirmModal
        open={Boolean(modalExcluirComId)}
        title="Excluir comentário?"
        description="Tem certeza que deseja remover este comentário público?"
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        variant="danger"
        onConfirm={confirmarRemocaoComentario}
        onClose={() => setModalExcluirComId(null)}
      />
    </PageShell>
  );
}
