import { useState, useEffect } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faShieldHalved,
  faChevronLeft,
  faRightFromBracket,
} from "@fortawesome/free-solid-svg-icons";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { atualizarPnee, lerUsuarioLocal } from "../services/api";
import { useToast } from "../context/ToastContext";

const Perfil = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const toast = useToast();
  const [usuario, setUsuario] = useState(null);
  const [pneeForm, setPneeForm] = useState({
    necessidades_especiais: false,
    tipo_necessidade: "",
    laudo: null,
  });
  const [salvandoPnee, setSalvandoPnee] = useState(false);
  const [pneeMsg, setPneeMsg] = useState(null);

  useEffect(() => {
    const ler = () => {
      const parsed = lerUsuarioLocal(null);
      if (parsed) {
        setUsuario(parsed);
        setPneeForm((f) => ({
          ...f,
          necessidades_especiais:
            !!parsed.necessidades_especiais || parsed.pnee_status === "pending",
          tipo_necessidade: parsed.tipo_necessidade || "",
        }));
      }
    };
    ler();
    window.addEventListener("pratica:usuario-atualizado", ler);
    return () => window.removeEventListener("pratica:usuario-atualizado", ler);
  }, []);

  const handleSair = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const handleSalvarPnee = async () => {
    if (!usuario?.matricula) return;
    if (
      pneeForm.necessidades_especiais &&
      !pneeForm.laudo &&
      !usuario?.laudo_path
    ) {
      const msg =
        "Anexe um laudo médico ou comprovante para enviar para validação.";
      setPneeMsg({ ok: false, texto: msg });
      toast.warning(msg);
      return;
    }
    setSalvandoPnee(true);
    setPneeMsg(null);
    try {
      const fd = new FormData();
      fd.append(
        "necessidades_especiais",
        String(pneeForm.necessidades_especiais),
      );
      if (pneeForm.tipo_necessidade)
        fd.append("tipo_necessidade", pneeForm.tipo_necessidade);
      if (pneeForm.laudo) fd.append("laudo", pneeForm.laudo);
      const atualizado = await atualizarPnee(usuario.matricula, fd);
      setUsuario(atualizado);
      const msg = atualizado.necessidades_especiais
        ? "Status PNEE atualizado com sucesso."
        : pneeForm.necessidades_especiais
          ? "Solicitação enviada para validação do Mediador/Administrador."
          : "Declaração PNEE atualizada.";
      setPneeMsg({ ok: true, texto: msg });
      toast.success(msg);
    } catch (err) {
      const msg = err.message || "Não foi possível atualizar o status.";
      setPneeMsg({ ok: false, texto: msg });
      toast.error(msg);
    } finally {
      setSalvandoPnee(false);
    }
  };

  const isMediador =
    usuario?.tipo === "mediador" || usuario?.tipo_usuario === "mediador";
  const isProfessor =
    usuario?.tipo === "professor" ||
    usuario?.tipo_usuario === "professor" ||
    usuario?.tipo_vinculo === "professor";
  const isAdmin =
    usuario?.tipo === "admin" || usuario?.tipo_usuario === "admin";
  const isAluno =
    !isMediador &&
    !isProfessor &&
    !isAdmin &&
    (usuario?.is_aluno ||
      usuario?.tipo_vinculo === "Aluno" ||
      usuario?.tipo_usuario === "aluno");
  const pneeAtivo = !!usuario?.necessidades_especiais;
  const pneeStatus = usuario?.pnee_status || (pneeAtivo ? "approved" : "none");
  const urlFoto = usuario?.foto
    ? usuario.foto.startsWith("http")
      ? usuario.foto
      : `https://suap.ifrn.edu.br${usuario.foto}`
    : null;
  const papelFormatado = isAdmin
    ? "Administrador"
    : isMediador
      ? "Mediador"
      : isProfessor
        ? "Professor"
        : usuario?.tipo_vinculo || usuario?.tipo || "Aluno";

  const iniciais = usuario?.nome
    ? usuario.nome
        .split(" ")
        .filter(Boolean)
        .map((n) => n[0])
        .join("")
        .substring(0, 2)
        .toUpperCase()
    : isMediador
      ? "MD"
      : "U";

  const perfilTheme = isAdmin
    ? {
        banner: "bg-gradient-to-r from-slate-800 via-slate-700 to-slate-600",
        avatar: "bg-slate-700",
        badge: "bg-slate-100 text-slate-700 border-slate-200",
        alert: "bg-slate-50 border-slate-200 text-slate-700",
        primary: "bg-slate-700 hover:bg-slate-800",
        icon: "bg-slate-100 text-slate-700",
      }
    : isMediador
      ? {
          banner:
            "bg-gradient-to-r from-violet-900 via-violet-800 to-purple-700",
          avatar: "bg-violet-700",
          badge: "bg-violet-50 text-violet-700 border-violet-200",
          alert: "bg-violet-50/70 border-violet-200 text-violet-800",
          primary: "bg-violet-700 hover:bg-violet-800",
          icon: "bg-violet-100 text-violet-700",
        }
      : isProfessor
        ? {
            banner: "bg-gradient-to-r from-blue-800 via-blue-700 to-cyan-700",
            avatar: "bg-blue-700",
            badge: "bg-blue-50 text-blue-700 border-blue-200",
            alert: "bg-blue-50/70 border-blue-200 text-blue-700",
            primary: "bg-blue-600 hover:bg-blue-700",
            icon: "bg-blue-100 text-blue-700",
          }
        : {
            banner:
              "bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-700",
            avatar: "bg-emerald-700",
            badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
            alert: "bg-emerald-50/70 border-emerald-200 text-emerald-700",
            primary: "bg-emerald-700 hover:bg-emerald-800",
            icon: "bg-emerald-100 text-emerald-700",
          };

  const {
    banner: bannerBg,
    avatar: avatarBg,
    badge: badgeTheme,
    alert: alertTheme,
    primary: primaryTheme,
    icon: iconTheme,
  } = perfilTheme;

  return (
    <div className="flex-1 min-h-screen p-4 sm:p-6 lg:p-8 overflow-y-auto bg-transparent">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Cabeçalho da Página */}
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Meu Perfil</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {isMediador
              ? "Informações do seu perfil de Mediador"
              : "Informações da sua conta no sistema"}
          </p>
        </div>

        {/* Card do Perfil / Banner */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          {/* Banner Superior */}
          <div className={`${bannerBg} h-32 w-full`}></div>

          {/* Conteúdo do Perfil */}
          <div className="px-6 pb-6 pt-0 relative">
            <div className="flex justify-between items-end -mt-12 mb-4">
              {/* Avatar com Iniciais ou Foto */}
              <div className="relative">
                <div
                  className={`w-24 h-24 rounded-2xl ${avatarBg} border-4 border-white flex items-center justify-center text-white text-2xl font-bold shadow-md overflow-hidden`}
                >
                  {urlFoto ? (
                    <img
                      src={urlFoto}
                      alt="Foto de Perfil"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{iniciais}</span>
                  )}
                </div>
              </div>

              {/* Badge de Vínculo */}
              <span
                className={`font-semibold text-xs px-3 py-1 rounded-full border ${badgeTheme}`}
              >
                {papelFormatado}
              </span>
            </div>

            {/* Nome e Email Cadastrado */}
            <h2 className="text-xl font-bold text-gray-800 mb-0.5">
              {usuario?.nome || papelFormatado}
            </h2>
            <p className="text-sm text-gray-500 font-medium">
              {usuario?.email || "E-mail não informado"}
            </p>
          </div>
        </div>

        {/* Tabela / Lista de Dados da Conta */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm divide-y divide-gray-100">
          <div className="p-4 sm:px-6 flex justify-between items-center text-sm">
            <span className="text-gray-500 font-medium">
              Identificação / Matrícula
            </span>
            <span className="font-bold text-gray-800">
              {usuario?.matricula || "Cadastro Local"}
            </span>
          </div>

          <div className="p-4 sm:px-6 flex justify-between items-center text-sm">
            <span className="text-gray-500 font-medium">Campus</span>
            <span className="font-bold text-gray-800">
              {usuario?.campus || "Caicó"}
            </span>
          </div>

          <div className="p-4 sm:px-6 flex justify-between items-center text-sm">
            <span className="text-gray-500 font-medium">Tipo de vínculo</span>
            <span className="font-bold text-gray-800">{papelFormatado}</span>
          </div>

          <div className="p-4 sm:px-6 flex justify-between items-center text-sm">
            <span className="text-gray-500 font-medium">
              Área de Atuação / Modalidade
            </span>
            <span className="font-bold text-gray-800">
              {isMediador
                ? "Mediação Inclusiva (NAPNE)"
                : usuario?.modalidade || "Presencial"}
            </span>
          </div>
        </div>

        {/* Status PNEE do Aluno */}
        {isAluno && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <FontAwesomeIcon icon={faShieldHalved} className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h3 className="font-bold text-gray-800 text-sm">
                  Necessidade Educacional Específica (PNEE)
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {pneeAtivo
                    ? "Seu cadastro PNEE está aprovado e a solicitação de atendimento TAI está liberada no menu."
                    : pneeStatus === "pending"
                      ? "Seu laudo foi enviado e aguarda aprovação do Mediador ou Administrador."
                      : pneeStatus === "rejected"
                        ? "Sua solicitação anterior não foi aprovada. Anexe um novo laudo para reanálise."
                        : "Somente alunos PNEE aprovados podem solicitar atendimento TAI. Declare abaixo e anexe seu laudo para validação."}
                </p>
              </div>
              <span
                className={`shrink-0 font-semibold text-xs px-3 py-1 rounded-full border ${
                  pneeAtivo
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : pneeStatus === "pending"
                      ? "bg-violet-50 text-violet-700 border-violet-200"
                      : pneeStatus === "rejected"
                        ? "bg-red-50 text-red-700 border-red-200"
                        : "bg-gray-100 text-gray-600 border-gray-200"
                }`}
              >
                {pneeAtivo
                  ? "PNEE aprovado"
                  : pneeStatus === "pending"
                    ? "Em análise"
                    : pneeStatus === "rejected"
                      ? "Não aprovado"
                      : "Aluno regular"}
              </span>
            </div>

            {isAluno && !pneeAtivo && (
              <>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={pneeForm.necessidades_especiais}
                    onChange={(e) =>
                      setPneeForm((f) => ({
                        ...f,
                        necessidades_especiais: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  Sou aluno PNEE (necessidade educacional específica)
                </label>

                {pneeForm.necessidades_especiais && (
                  <div className="space-y-3">
                    <input
                      type="text"
                      placeholder="Tipo de necessidade (opcional)"
                      value={pneeForm.tipo_necessidade}
                      onChange={(e) =>
                        setPneeForm((f) => ({
                          ...f,
                          tipo_necessidade: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      onChange={(e) =>
                        setPneeForm((f) => ({
                          ...f,
                          laudo: e.target.files?.[0] || null,
                        }))
                      }
                      className="w-full text-xs text-gray-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-emerald-700 file:text-white file:text-xs file:font-semibold hover:file:bg-emerald-800"
                    />
                    <p className="text-[11px] text-gray-400">
                      Laudo em PDF, PNG ou JPG (obrigatório para validação pelo
                      Mediador/Administrador).
                    </p>
                  </div>
                )}

                {pneeMsg && (
                  <p
                    className={`text-xs font-medium ${pneeMsg.ok ? "text-emerald-700" : "text-red-600"}`}
                  >
                    {pneeMsg.texto}
                  </p>
                )}

                <button
                  onClick={handleSalvarPnee}
                  disabled={salvandoPnee}
                  className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white rounded-xl text-sm font-bold transition-colors"
                >
                  {salvandoPnee ? "Salvando..." : "Salvar status PNEE"}
                </button>
              </>
            )}
          </div>
        )}

        {/* Botões de Ação Inferiores */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <button
            onClick={() => navigate(-1)}
            className="w-full py-3 px-4 border border-gray-200 rounded-xl bg-white hover:bg-gray-50 text-gray-700 text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
          >
            <FontAwesomeIcon icon={faChevronLeft} className="w-4 h-4" />
            Voltar
          </button>

          <button
            onClick={handleSair}
            className="w-full py-3 px-4 border border-red-200 rounded-xl bg-white hover:bg-red-50 text-red-600 text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
          >
            <FontAwesomeIcon icon={faRightFromBracket} className="w-4 h-4" />
            Sair da conta
          </button>
        </div>
      </div>
    </div>
  );
};

export default Perfil;
