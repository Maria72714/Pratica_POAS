/**
 * Login.jsx — Página de login responsiva para desktop e mobile
 * Design mobile: cartão único centralizado com fundo verde
 * Design desktop: painel dividido (informações + formulário)
 */

import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faLock,
  faArrowRight,
  faChevronDown,
  faUserPlus,
  faGear,
  faFileLines,
  faHeart,
} from "@fortawesome/free-solid-svg-icons";
import { login } from "../services/suapAuth";
import { loginLocal, salvarUsuarioLocal } from "../services/api";
import { setAccessToken } from "../services/httpClient";
import { useAuth } from "../context/AuthContext";
import { Navigate, useNavigate } from "react-router-dom";
import { resolveRoleFromUser } from "../theme/roles";

const Login = () => {
  const { isLogged, loading, user, setAuthenticatedUser } = useAuth();
  const navigate = useNavigate();

  const [showDevLogin, setShowDevLogin] = useState(false);
  const [matricula, setMatricula] = useState("");
  const [senha, setSenha] = useState("");
  const [devLoading, setDevLoading] = useState(false);
  const [devError, setDevError] = useState("");

  if (!loading && isLogged) {
    const role = resolveRoleFromUser(user);
    if (role === "admin") return <Navigate to="/admin" replace />;
    if (role === "mediador") return <Navigate to="/mediador" replace />;
    if (role === "professor") return <Navigate to="/professor" replace />;
    if (user && user.perfil_completo === false) {
      return <Navigate to="/aluno/completar-perfil" replace />;
    }
    return <Navigate to="/" replace />;
  }

  async function handleDevLogin(e) {
    e.preventDefault();
    setDevError("");
    setDevLoading(true);

    try {
      const data = await loginLocal(matricula, senha);

      const userData = {
        id: data.id,
        matricula: data.matricula,
        nome: data.nome,
        email: data.email,
        foto: null,
        campus: "Caicó",
        tipo: data.tipo_usuario,
        tipo_usuario: data.tipo_usuario,
        perfil_completo: data.perfil_completo ?? true,
        necessidades_especiais: data.necessidades_especiais ?? false,
        pnee_status: data.pnee_status ?? "none",
        tipo_necessidade: data.tipo_necessidade ?? null,
        curso: data.curso ?? null,
        id_turma: data.id_turma ?? null,
      };

      if (data.access_token) {
        setAccessToken(data.access_token);
      }
      salvarUsuarioLocal(userData);
      localStorage.setItem(
        "suap_token_expiry",
        String(Date.now() + 24 * 60 * 60 * 1000),
      );

      setAuthenticatedUser(userData);
      if (data.tipo_usuario === "admin") {
        navigate("/admin", { replace: true });
      } else if (data.tipo_usuario === "mediador") {
        navigate("/mediador", { replace: true });
      } else if (data.tipo_usuario === "professor") {
        navigate("/professor", { replace: true });
      } else {
        navigate("/", { replace: true });
      }
    } catch (err) {
      setDevError(err.message || "Erro ao fazer login");
    } finally {
      setDevLoading(false);
    }
  }
  return (
    <>
      {/* Layout Mobile - Visível apenas em telas pequenas */}
      <div className="lg:hidden min-h-screen bg-[linear-gradient(145deg,#064e3b,#047857_55%,#052e2b)] p-4 flex flex-col justify-center relative overflow-hidden">
        <div className="pointer-events-none absolute -left-28 -top-20 h-72 w-72 rounded-full border-[44px] border-white/[0.04] login-float" />
        <div className="pointer-events-none absolute -bottom-24 -right-20 h-64 w-64 rounded-full bg-emerald-300/[0.08] blur-2xl login-float-slow" />
        <div className="pointer-events-none absolute inset-0 opacity-[0.08]" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.18) 1px, transparent 1px), linear-gradient(90deg,rgba(255,255,255,.18) 1px, transparent 1px)', backgroundSize: '32px 32px' }} />
        {/* Ícone de acessibilidade no canto superior direito */}

        {/* Cartão principal centralizado */}
        <div className="w-full max-w-sm mx-auto bg-white/95 backdrop-blur-xl rounded-[28px] shadow-[0_24px_70px_rgba(2,44,34,0.28)] p-7 sm:p-8 relative z-10 login-enter">
          {/* Logo e título */}
          <div className="flex items-center gap-3 mb-8">
            <img
              src="/images/pratiCA_logo_vetorizada (1).png"
              alt="pratiCA"
              className="h-10 w-auto"
            />
            <div>
              <h1 className="text-2xl font-bold text-gray-800 tracking-tight">
                pratiCA
              </h1>
              <p className="text-emerald-600 text-sm font-medium">
                IFRN — Campus Caicó
              </p>
            </div>
          </div>

          {/* Título da seção */}
          <div className="mb-6">
            <h2 className="text-xl font-bold text-gray-800 mb-2">
              Entrar na plataforma
            </h2>
            <p className="text-gray-600 text-sm leading-relaxed">
              Acesse com sua conta institucional do SUAP.
            </p>
          </div>

          {/* Botão SUAP */}
          <button
            onClick={login}
            className="login-sheen w-full flex items-center justify-center gap-3 bg-emerald-700 hover:bg-emerald-600 active:bg-emerald-800 text-white font-bold py-4 px-6 rounded-2xl transition-all duration-200 shadow-[0_12px_24px_rgba(4,120,87,0.22)] hover:-translate-y-0.5 mb-6 group"
          >
            <FontAwesomeIcon icon={faLock} className="w-5 h-5 flex-shrink-0" />
            <span>Entrar com SUAP</span>
            <FontAwesomeIcon
              icon={faArrowRight}
              className="w-4 h-4 flex-shrink-0"
            />
          </button>
          {/* Box informativo verde claro */}
          <div className="flex items-start gap-3 p-4 bg-[linear-gradient(135deg,#ecfdf5,#f0fdfa)] rounded-2xl border border-emerald-100 mb-6 shadow-sm">
            <div className="w-6 h-6 bg-emerald-600 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
              <span className="text-white text-xs font-bold">i</span>
            </div>
            <p className="text-sm text-emerald-800 leading-relaxed">
              Use sua <strong>matrícula, nome de usuário</strong> ou{" "}
              <strong>email</strong> e sua senha. O sistema detectará
              automaticamente seu tipo de usuário.
            </p>
          </div>

          {/* Divider Login Local (Dev) */}
          <div className="relative flex py-2 items-center my-4">
            <div className="flex-grow border-t border-gray-200"></div>
            <button
              type="button"
              onClick={() => setShowDevLogin(!showDevLogin)}
              className="flex-shrink mx-4 flex items-center gap-1.5 text-xs text-gray-500 hover:text-emerald-700 font-medium transition-colors"
            >
              <span>Login Local (Mediador / Admin)</span>
              <FontAwesomeIcon
                icon={faChevronDown}
                className={`w-3.5 h-3.5 transition-transform ${showDevLogin ? "rotate-180" : ""}`}
              />
            </button>
            <div className="flex-grow border-t border-gray-200"></div>
          </div>

          {/* Form de dev */}
          {showDevLogin && (
            <div className="space-y-4 mb-4">
              <form onSubmit={handleDevLogin} className="space-y-3">
                {devError && (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-xs rounded-2xl text-center">
                    {devError}
                  </div>
                )}

                <div>
                  <input
                    type="text"
                    value={matricula}
                    onChange={(e) => setMatricula(e.target.value)}
                    placeholder="Matrícula, Nome de Usuário ou Email"
                    className="w-full px-4 py-3 text-sm border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 placeholder-gray-400 transition-all"
                    required
                  />
                </div>

                <div>
                  <input
                    type="password"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    placeholder="Senha"
                    className="w-full px-4 py-3 text-sm border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 placeholder-gray-400 transition-all"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={devLoading}
                  className="w-full py-3 px-6 bg-gray-800 hover:bg-gray-700 active:bg-gray-900 text-white font-medium text-sm rounded-2xl transition-all duration-200 shadow-sm flex items-center justify-center gap-2"
                >
                  {devLoading ? "Entrando..." : "Entrar"}
                </button>
              </form>
            </div>
          )}

          {/* Links de acesso */}
          <div className="flex flex-col items-center gap-3 mb-6">
            <button
              type="button"
              onClick={() => {
                setShowDevLogin(true);
                setMatricula("admin");
              }}
              className="flex items-center justify-center gap-2 text-sm font-medium text-emerald-700 hover:text-emerald-800 transition-colors py-2"
            >
              <FontAwesomeIcon
                icon={faGear}
                className="w-4 h-4 text-emerald-700"
              />
              <span>Acesso Administrativo</span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/solicitar-mediador")}
              className="flex items-center justify-center gap-2 text-sm font-medium text-emerald-700 hover:text-emerald-800 transition-colors py-2"
            >
              <FontAwesomeIcon
                icon={faUserPlus}
                className="w-4 h-4 text-emerald-700"
              />
              <span>Quero ser Mediador</span>
            </button>
          </div>

          {/* Links SUAP no rodapé do cartão */}
          <div className="pt-4 border-t border-gray-100 text-center">
            <div className="flex justify-center gap-4">
              <a
                href="https://suap.ifrn.edu.br"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-gray-500 hover:text-emerald-600 transition-colors font-medium"
              >
                Portal SUAP
              </a>
              <a
                href="https://www.ifrn.edu.br"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-gray-500 hover:text-emerald-600 transition-colors font-medium"
              >
                Site IFRN
              </a>
            </div>
          </div>
        </div>
      </div>
      {/* Layout Desktop - Visível apenas em telas grandes */}
      <div className="hidden lg:flex min-h-screen bg-[linear-gradient(135deg,#064e3b_0%,#047857_48%,#052e2b_100%)] items-center justify-center p-8 relative overflow-hidden">
        <div className="pointer-events-none absolute -left-36 -top-36 h-[34rem] w-[34rem] rounded-full border-[64px] border-white/[0.035] login-float" />
        <div className="pointer-events-none absolute -bottom-44 -right-20 h-[30rem] w-[30rem] rounded-full border-[52px] border-emerald-300/[0.05] login-float-slow" />
        <div className="pointer-events-none absolute inset-0 opacity-[0.12]" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.16) 1px, transparent 1px), linear-gradient(90deg,rgba(255,255,255,.16) 1px, transparent 1px)', backgroundSize: '44px 44px' }} />
        {/* Container principal com cantos arredondados */}
        <div className="w-full max-w-6xl bg-white/95 backdrop-blur-xl rounded-[28px] shadow-[0_32px_100px_rgba(2,44,34,0.32)] overflow-hidden flex flex-row relative z-10 login-enter">
          {/* Painel Esquerdo - Verde escuro */}
          <div className="w-[54%] relative overflow-hidden bg-[linear-gradient(145deg,#064e3b,#047857)] p-12 flex flex-col justify-between">
            <div className="pointer-events-none absolute -right-24 -top-20 h-64 w-64 rounded-full border border-white/10" />
            <div className="pointer-events-none absolute -right-10 -top-8 h-44 w-44 rounded-full border border-white/10" />

            {/* Logo */}
            <div className="flex items-center gap-4 mb-8">
              <img
                src="/images/logo_branca_pratica_vetorizada.png"
                alt="pratiCA"
                className="h-14 w-auto"
              />
              <div>
                <h1 className="text-3xl font-bold text-white tracking-tight">
                  pratiCA
                </h1>
                <p className="text-emerald-200 text-sm font-medium">
                  Gerenciamento de CA
                </p>
              </div>
            </div>

            {/* Mensagem de boas-vindas */}
            <div className="mb-10">
              <h2 className="text-4xl font-bold text-white mb-4 leading-[1.12] tracking-tight">
                Bem-vindo(a) ao pratiCA!
              </h2>
              <p className="text-emerald-100 text-lg leading-relaxed">
                Plataforma de gerenciamento de Centro de Aprendizagem do IFRN
                Campus Caicó. Acesse para gerenciar seus atendimentos,
                inscrições e disciplinas.
              </p>
            </div>

            {/* Lista de funcionalidades */}
            <div className="space-y-5">
              <div className="flex items-center gap-4 login-enter [animation-delay:180ms]">
                <div className="w-12 h-12 bg-emerald-600/50 rounded-xl flex items-center justify-center flex-shrink-0 backdrop-blur-sm">
                  <FontAwesomeIcon
                    icon={faFileLines}
                    className="w-6 h-6 text-white"
                  />
                </div>
                <span className="text-white text-lg font-medium">
                  Gerenciamento de Atendimentos
                </span>
              </div>

              <div className="flex items-center gap-4 login-enter [animation-delay:260ms]">
                <div className="w-12 h-12 bg-emerald-600/50 rounded-xl flex items-center justify-center flex-shrink-0 backdrop-blur-sm">
                  <FontAwesomeIcon
                    icon={faUserPlus}
                    className="w-6 h-6 text-white"
                  />
                </div>
                <span className="text-white text-lg font-medium">
                  Inscrições em CAs
                </span>
              </div>

              <div className="flex items-center gap-4 login-enter [animation-delay:340ms]">
                <div className="w-12 h-12 bg-emerald-600/50 rounded-xl flex items-center justify-center flex-shrink-0 backdrop-blur-sm">
                  <FontAwesomeIcon
                    icon={faHeart}
                    className="w-6 h-6 text-white"
                  />
                </div>
                <span className="text-white text-lg font-medium">
                  Suporte Inclusivo (TAI)
                </span>
              </div>
            </div>
          </div>
          {/* Painel Direito - Branco */}
          <div className="w-[46%] bg-white p-12 flex flex-col justify-center">
            <div className="max-w-md mx-auto w-full">
              <h2 className="text-2xl font-bold text-gray-800 mb-2">
                Entrar na plataforma
              </h2>
              <p className="text-gray-500 text-base mb-8">
                Acesse com sua conta institucional do SUAP.
              </p>

              {/* Botão SUAP */}
              <button
                onClick={login}
                className="w-full flex items-center justify-center gap-3 bg-emerald-700 hover:bg-emerald-600 active:bg-emerald-800 text-white font-semibold py-4 px-6 rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl hover:-translate-y-0.5 group mb-6"
              >
                <FontAwesomeIcon
                  icon={faLock}
                  className="w-5 h-5 flex-shrink-0"
                />
                <span>Entrar com SUAP</span>
                <FontAwesomeIcon
                  icon={faArrowRight}
                  className="w-4 h-4 flex-shrink-0 transition-transform duration-200 group-hover:translate-x-1"
                />
              </button>

              {/* Box informativo */}
              <div className="flex items-start gap-3 p-4 bg-emerald-50 rounded-xl border border-emerald-100 mb-6">
                <div className="w-6 h-6 bg-emerald-600 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-white text-xs font-bold">i</span>
                </div>
                <p className="text-sm text-emerald-800 leading-relaxed">
                  Use sua <strong>matrícula</strong>,{" "}
                  <strong>nome de usuário ou email</strong>e sua{" "}
                  <strong>senha</strong>. O sistema detectará automaticamente
                  seu tipo de usuário.
                </p>
              </div>

              {/* Divider Login Local (Dev) */}
              <div className="relative flex py-2 items-center my-2">
                <div className="flex-grow border-t border-gray-200"></div>
                <button
                  type="button"
                  onClick={() => setShowDevLogin(!showDevLogin)}
                  className="flex-shrink mx-4 flex items-center gap-1.5 text-xs text-gray-500 hover:text-emerald-700 font-medium transition-colors"
                >
                  <span>Login Local (Mediador / Admin)</span>
                  <FontAwesomeIcon
                    icon={faChevronDown}
                    className={`w-3.5 h-3.5 transition-transform ${showDevLogin ? "rotate-180" : ""}`}
                  />
                </button>
                <div className="flex-grow border-t border-gray-200"></div>
              </div>

              {/* Form de dev apenas se showDevLogin for true */}
              {showDevLogin && (
                <div className="space-y-4 mb-4 pt-2">
                  <form onSubmit={handleDevLogin} className="space-y-3">
                    {devError && (
                      <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-xs rounded-2xl text-center">
                        {devError}
                      </div>
                    )}

                    <div>
                      <input
                        type="text"
                        value={matricula}
                        onChange={(e) => setMatricula(e.target.value)}
                        placeholder="Matrícula, Nome de Usuário ou Email"
                        className="w-full px-5 py-3.5 text-sm border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 placeholder-gray-400 transition-all"
                        required
                      />
                    </div>

                    <div>
                      <input
                        type="password"
                        value={senha}
                        onChange={(e) => setSenha(e.target.value)}
                        placeholder="Senha"
                        className="w-full px-5 py-3.5 text-sm border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 placeholder-gray-400 transition-all"
                        required
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={devLoading}
                      className="w-full py-3.5 px-6 bg-[#212b36] hover:bg-[#161c24] active:bg-[#0f131a] text-white font-medium text-sm rounded-2xl transition-all duration-200 shadow-sm flex items-center justify-center gap-2"
                    >
                      {devLoading ? "Entrando..." : "Entrar"}
                    </button>
                  </form>
                </div>
              )}

              {/* Links sempre visíveis abaixo do Login Local (Dev) */}
              <div className="flex flex-col items-center gap-2.5 my-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowDevLogin(true);
                    setMatricula("admin");
                  }}
                  className="flex items-center justify-center gap-2 text-xs font-semibold text-emerald-700 hover:text-emerald-800 transition-colors py-1"
                >
                  <FontAwesomeIcon
                    icon={faGear}
                    className="w-4 h-4 text-emerald-700"
                  />
                  <span>Acesso Administrativo</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate("/solicitar-mediador")}
                  className="flex items-center justify-center gap-2 text-xs font-semibold text-emerald-700 hover:text-emerald-800 transition-colors py-1"
                >
                  <FontAwesomeIcon
                    icon={faUserPlus}
                    className="w-4 h-4 text-emerald-700"
                  />
                  <span>Quero ser Mediador</span>
                </button>
              </div>

              {/* Links SUAP */}
              <div className="mt-8 pt-6 border-t border-gray-200">
                <div className="flex justify-center gap-6">
                  <a
                    href="https://suap.ifrn.edu.br"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-gray-400 hover:text-emerald-600 transition-colors"
                  >
                    Portal SUAP
                  </a>
                  <span className="text-gray-300">·</span>
                  <a
                    href="https://www.ifrn.edu.br"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-gray-400 hover:text-emerald-600 transition-colors"
                  >
                    Site IFRN
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <p className="absolute bottom-8 left-1/2 transform -translate-x-1/2 text-center text-emerald-300 text-xs">
          © 2026 IFRN Campus Caicó — pratiCA. Todos os direitos reservados.
        </p>
      </div>
    </>
  );
};

export default Login;
