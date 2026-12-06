import { useState, useEffect, useRef } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCommentDots,
  faChevronDown,
  faXmark,
  faPaperPlane,
  faSpinner,
} from "@fortawesome/free-solid-svg-icons";
import {
  buscarMensagens,
  enviarMensagem,
  marcarMensagensComoLidas,
  resolverUsuarioId,
} from "../services/chat";
import { resolveRoleFromUser } from "../theme/roles";
import { useToast } from "../context/ToastContext";

const POLL_INTERVAL = 6000; // 6 segundos de polling
const FUSO_BRASILIA = "America/Recife";

function normalizarDataUtc(iso) {
  if (!iso) return null;
  const texto = String(iso).trim();
  if (/Z$|[+-]\d{2}:?\d{2}$/.test(texto)) return new Date(texto);
  return new Date(`${texto.replace(" ", "T")}Z`);
}

function formatarHora(iso) {
  if (!iso) return "";
  const d = normalizarDataUtc(iso);
  if (!d || Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO_BRASILIA,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

function formatarData(iso) {
  if (!iso) return "";
  const d = normalizarDataUtc(iso);
  if (!d || Number.isNaN(d.getTime())) return "";

  const hoje = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO_BRASILIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const dia = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO_BRASILIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);

  if (dia === hoje) return "Hoje";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO_BRASILIA,
    day: "2-digit",
    month: "short",
  }).format(d);
}

// Destaques por papel do autor (professor, mediador e admin se sobressaem).
const ROLE_META = {
  professor: {
    label: "Professor",
    badge: "bg-blue-100 text-blue-700 border border-blue-200",
    bubble: "bg-blue-50 text-blue-900 border border-blue-300",
  },
  mediador: {
    label: "Mediador",
    badge: "bg-violet-100 text-violet-700 border border-violet-200",
    bubble: "bg-violet-50 text-violet-900 border border-violet-300",
  },
  admin: {
    label: "Admin",
    badge: "bg-slate-200 text-slate-700 border border-slate-300",
    bubble: "bg-slate-50 text-slate-900 border border-slate-300",
  },
};

export default function ChatAtendimento({
  atendimentoId,
  titulo = "Chat do Atendimento",
  abertoInicial = true,
  onFechar = null,
}) {
  const toast = useToast();
  const [usuarioLocal, setUsuarioLocal] = useState(() => {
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

  const [autorId, setAutorId] = useState(
    () => usuarioLocal?.id || usuarioLocal?.matricula || null,
  );
  const role = resolveRoleFromUser(usuarioLocal);
  const chatTheme =
    role === "mediador"
      ? {
          header: "from-violet-800 to-violet-950",
          badgeIcon: "bg-violet-600/40 border-violet-400/30 text-violet-200",
          sub: "text-violet-200",
          ownBubble: "bg-violet-700 text-white",
          sendBtn: "bg-violet-700 hover:bg-violet-800",
          fab: "from-purple-600 to-purple-900",
        }
      : role === "admin"
        ? {
            header: "from-slate-800 to-slate-950",
            badgeIcon: "bg-slate-600/40 border-slate-400/30 text-slate-200",
            sub: "text-slate-300",
            ownBubble: "bg-slate-800 text-white",
            sendBtn: "bg-slate-800 hover:bg-slate-900",
            fab: "from-slate-700 to-slate-900",
          }
        : role === "professor"
          ? {
              header: "from-blue-800 to-blue-950",
              badgeIcon: "bg-blue-600/40 border-blue-400/30 text-blue-200",
              sub: "text-blue-300",
              ownBubble: "bg-blue-600 text-white",
              sendBtn: "bg-blue-600 hover:bg-blue-700",
              fab: "from-blue-600 to-blue-800",
            }
          : {
              header: "from-emerald-800 to-emerald-950",
              badgeIcon: "bg-emerald-600/40 border-emerald-400/30 text-emerald-200",
              sub: "text-emerald-300",
              ownBubble: "bg-emerald-600 text-white",
              sendBtn: "bg-emerald-600 hover:bg-emerald-700",
              fab: "from-emerald-600 to-emerald-800",
            };

  const [mensagens, setMensagens] = useState([]);
  const [texto, setTexto] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [aberto, setAberto] = useState(abertoInicial);
  const [naoLidas, setNaoLidas] = useState(0);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const pollRef = useRef(null);

  // Se o usuário não tem id numérico salvo, tenta resolver pela matrícula
  useEffect(() => {
    if (!usuarioLocal?.id && usuarioLocal?.matricula) {
      resolverUsuarioId(usuarioLocal.matricula).then((res) => {
        if (res?.id) {
          setAutorId(res.id);
          const atualizado = { ...usuarioLocal, id: res.id };
          localStorage.setItem("usuario", JSON.stringify(atualizado));
          setUsuarioLocal(atualizado);
        }
      });
    }
  }, [usuarioLocal?.matricula]);

  const carregar = async () => {
    if (!atendimentoId) return;
    try {
      const dados = await buscarMensagens(atendimentoId);
      setMensagens(dados || []);
      const nl = (dados || []).filter(
        (m) => m.autor_id !== autorId && !m.lida,
      ).length;
      setNaoLidas(nl);
    } catch (err) {
      console.warn("Erro ao carregar mensagens:", err);
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    if (!atendimentoId) return;
    setAberto(true); // Garante que abre quando o atendimentoId muda
    setCarregando(true);
    carregar();
    pollRef.current = setInterval(carregar, POLL_INTERVAL);
    return () => clearInterval(pollRef.current);
  }, [atendimentoId]);

  useEffect(() => {
    if (aberto) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      if (autorId && atendimentoId) {
        marcarMensagensComoLidas(atendimentoId, autorId).catch(() => {});
      }
      setNaoLidas(0);
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [aberto, mensagens.length]);

  const handleEnviar = async (e) => {
    e.preventDefault();
    const idParaEnvio = autorId || usuarioLocal?.matricula;
    if (!texto.trim() || !idParaEnvio) return;
    setEnviando(true);
    try {
      const nova = await enviarMensagem(
        atendimentoId,
        idParaEnvio,
        texto.trim(),
      );
      setMensagens((prev) => [...prev, nova]);
      setTexto("");
      setTimeout(
        () => bottomRef.current?.scrollIntoView({ behavior: "smooth" }),
        100,
      );
    } catch (err) {
      toast.error(err.message || "Erro ao enviar mensagem");
    } finally {
      setEnviando(false);
    }
  };

  // Agrupa mensagens por data
  const grupos = mensagens.reduce((acc, m) => {
    const data = formatarData(m.criado_em);
    if (!acc[data]) acc[data] = [];
    acc[data].push(m);
    return acc;
  }, {});

  if (!atendimentoId) return null;

  const fecharChat = () => {
    setAberto(false);
    if (onFechar) onFechar();
  };

  return (
    <div className="fixed bottom-6 right-6 z-[9999] flex flex-col items-end gap-2 animate-in fade-in duration-200">
      {/* Painel de mensagens */}
      {aberto && (
        <div
          className="w-[min(390px,calc(100vw-24px))] bg-white rounded-[22px] shadow-[0_24px_70px_rgba(15,23,42,0.24)] border border-slate-200/80 flex flex-col overflow-hidden transition-all login-enter"
          style={{ height: "490px", maxHeight: "85vh" }}
        >
          {/* Header */}
          <div className={`bg-gradient-to-r ${chatTheme.header} px-4 py-3.5 flex items-center justify-between shadow-sm`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 ${chatTheme.badgeIcon}`}>
                <FontAwesomeIcon
                  icon={faCommentDots}
                  className="w-4 h-4"
                />
              </div>
              <div className="min-w-0">
                <p className="text-white text-xs font-bold truncate leading-tight">
                  {titulo}
                </p>
                <p className={`${chatTheme.sub} text-[10px]`}>
                  Atendimento #{atendimentoId}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setAberto(false)}
                title="Minimizar chat"
                className={`${chatTheme.sub} hover:text-white transition-colors p-1.5 rounded-lg hover:bg-white/10`}
              >
                <FontAwesomeIcon icon={faChevronDown} className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={fecharChat}
                title="Fechar chat"
                className={`${chatTheme.sub} hover:text-white transition-colors p-1.5 rounded-lg hover:bg-white/10`}
              >
                <FontAwesomeIcon icon={faXmark} className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mensagens */}
          <div
            className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-1 bg-[linear-gradient(rgba(15,23,42,.022)_1px,transparent_1px),linear-gradient(90deg,rgba(15,23,42,.022)_1px,transparent_1px),#f8fafc] bg-[size:22px_22px]"
            style={{ minHeight: "280px" }}
          >
            {carregando && mensagens.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center py-8 text-gray-400">
                <FontAwesomeIcon
                  icon={faSpinner}
                  className="w-6 h-6 mb-2 text-gray-400 animate-spin"
                />
                <p className="text-xs font-medium text-gray-500">
                  Carregando mensagens...
                </p>
              </div>
            ) : mensagens.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center py-8 text-gray-400">
                <FontAwesomeIcon
                  icon={faCommentDots}
                  className="w-8 h-8 mb-2 text-gray-300"
                />
                <p className="text-xs font-medium text-gray-500">
                  Nenhuma mensagem ainda.
                </p>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Inicie a conversa!
                </p>
              </div>
            ) : (
              Object.entries(grupos).map(([data, msgs]) => (
                <div key={data}>
                  {/* Separador de data */}
                  <div className="flex items-center gap-2 my-3">
                    <div className="flex-1 h-px bg-gray-200" />
                    <span className="text-[10px] text-gray-400 font-medium px-2 bg-gray-50">
                      {data}
                    </span>
                    <div className="flex-1 h-px bg-gray-200" />
                  </div>

                  {msgs.map((m, i) => {
                    const isAutor = m.autor_id === autorId;
                    const meta = !isAutor ? ROLE_META[m.autor_role] : null;
                    const showAutor =
                      i === 0 || msgs[i - 1]?.autor_id !== m.autor_id;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col mb-1 ${isAutor ? "items-end" : "items-start"}`}
                      >
                        {showAutor && !isAutor && (
                          <span className="flex items-center gap-1 ml-1 mb-0.5">
                            {meta && (
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${meta.badge}`}
                              >
                                {meta.label}
                              </span>
                            )}
                            <span className="text-[10px] text-gray-400 font-medium">
                              {m.autor_nome}
                            </span>
                          </span>
                        )}
                        <div
                          className={`max-w-[78%] px-3.5 py-2.5 rounded-2xl text-[13px] leading-[1.45] shadow-sm break-words ${
                            isAutor
                              ? `${chatTheme.ownBubble} rounded-tr-sm`
                              : meta
                                ? `${meta.bubble} rounded-tl-md`
                                : "bg-white text-gray-800 border border-gray-200 rounded-tl-md"
                          }`}
                        >
                          {m.mensagem}
                        </div>
                        <span
                          className={`text-[10px] mt-0.5 ${isAutor ? "text-gray-400 mr-1" : "text-gray-400 ml-1"}`}
                        >
                          {formatarHora(m.criado_em)}
                          {isAutor && (
                            <span className="ml-1">{m.lida ? "✓✓" : "✓"}</span>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={handleEnviar}
            className="border-t border-gray-200 bg-white p-2 flex items-end gap-2"
          >
            <textarea
              ref={inputRef}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleEnviar(e);
                }
              }}
              placeholder="Digite uma mensagem..."
              rows={1}
              className="flex-1 max-h-24 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-200/70"
              style={{ maxHeight: "80px", overflowY: "auto" }}
            />
            <button
              type="submit"
              disabled={enviando || !texto.trim()}
              className={`w-10 h-10 shrink-0 flex items-center justify-center rounded-xl text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:-translate-y-0.5 ${chatTheme.sendBtn}`}
            >
              {enviando ? (
                <FontAwesomeIcon
                  icon={faSpinner}
                  className="w-4 h-4 animate-spin"
                />
              ) : (
                <FontAwesomeIcon icon={faPaperPlane} className="w-4 h-4" />
              )}
            </button>
          </form>
        </div>
      )}

      {/* Botão flutuante */}
      <button
        onClick={() => setAberto((v) => !v)}
        className={`relative w-12 h-12 rounded-full bg-gradient-to-br ${chatTheme.fab} shadow-lg hover:shadow-xl text-white flex items-center justify-center transition-all hover:scale-105 active:scale-95`}
        title="Abrir chat do atendimento"
      >
        {aberto ? (
          <FontAwesomeIcon icon={faXmark} className="w-5 h-5" />
        ) : (
          <>
            <FontAwesomeIcon icon={faCommentDots} className="w-5 h-5" />
            {naoLidas > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center animate-bounce">
                {naoLidas > 9 ? "9+" : naoLidas}
              </span>
            )}
          </>
        )}
      </button>
    </div>
  );
}
