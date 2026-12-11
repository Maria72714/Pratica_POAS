import React from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  useNavigate,
  Navigate,
} from "react-router-dom";
import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import Dashboard from "./components/aluno/Dashboard";
import DashboardProfessor from "./components/professor/DashboardProfessor";
import NovoAtendimento from "./components/professor/NovoAtendimento";
import DashboardMediador from "./components/DashboardMediador";
import SolicitacaoAtendimento from "./components/aluno/SolicitacaoAtendimento";
import Agendamentos from "./pages/aluno/Agendamentos";
import EditarSolicitacao from "./components/aluno/Editarsolicitacao";
import Historico from "./pages/aluno/Historico";
import Perfil from "./pages/Perfil";
// ── Rotas de autenticação OAuth2 SUAP ────────────────────────────────────────
import Login from "./pages/Login";
import Callback from "./pages/Callback";
import DashboardAuth from "./pages/DashboardAuth";
import ComplementacaoPerfilProfessor from "./pages/professor/ComplementacaoPerfilProfessor";
import SolicitacaoMediador from "./pages/SolicitacaoMediador";
import NotFound from "./pages/NotFound";
import ProfessorAtendimentos from "./pages/professor/ProfessorAtendimentos";
import ProfessorHorarios from "./pages/professor/ProfessorHorarios";
import ProfessorRelatorios from "./pages/professor/ProfessorRelatorios";
import ComplementacaoPerfil from "./pages/aluno/ComplementacaoPerfil";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminAtendimentos from "./pages/admin/AdminAtendimentos";
import DetalhesCA from "./pages/ca/DetalhesCA";
import MuralCA from "./pages/ca/MuralCA";

import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { resolveRoleFromUser, getRoleTheme } from "./theme/roles";
import { SidebarProvider } from "./context/SidebarContext";
import {
  fetchPerfilAluno,
  salvarUsuarioLocal,
  lerUsuarioLocal,
} from "./services/api";
import {
  faHouse,
  faClipboardList,
  faUser,
  faCalendarDays,
  faPlus,
  faClockRotateLeft,
  faCircleInfo,
  faChartColumn,
  faChalkboardUser,
} from "@fortawesome/free-solid-svg-icons";

function RoleGuard({ children, allowedRoles }) {
  const usuario = lerUsuarioLocal(null);

  if (!usuario) {
    return <Navigate to="/login" replace />;
  }

  const role = resolveRoleFromUser(usuario);
  if (!allowedRoles.includes(role)) {
    return <NotFound />;
  }

  return children;
}

function AppLayout({
  children,
  isProfessor = false,
  isMediador = false,
  isAdmin = false,
  requerTai = false,
}) {
  const navigate = useNavigate();
  const [usuarioLogado, setUsuarioLogado] = React.useState(() =>
    lerUsuarioLocal(null),
  );

  const role = resolveRoleFromUser(usuarioLogado);
  const isAlunoUser = role === "aluno";
  const isAdminUser = !isAlunoUser && (isAdmin || role === "admin");
  const isMediadorUser = !isAlunoUser && (isMediador || role === "mediador");
  const isProfessorUser = !isAlunoUser && (isProfessor || role === "professor");
  const theme = getRoleTheme(role);

  React.useEffect(() => {
    if (!usuarioLogado) {
      navigate("/login");
      return;
    }

    const path = window.location.pathname;

    // Aluno com perfil incompleto precisa concluir a complementação de perfil
    // (é lá que ele declara o PNEE) antes de usar o restante da plataforma.
    if (
      isAlunoUser &&
      !usuarioLogado.perfil_completo &&
      path !== "/aluno/completar-perfil"
    ) {
      navigate("/aluno/completar-perfil");
      return;
    }

    if (requerTai && !usuarioLogado.necessidades_especiais) {
      navigate("/");
    }
  }, [
    usuarioLogado,
    navigate,
    isProfessor,
    isMediador,
    isAdminUser,
    isProfessorUser,
    isAlunoUser,
    requerTai,
  ]);

  React.useEffect(() => {
    const onUsuarioAtualizado = (e) => {
      if (e?.detail) {
        setUsuarioLogado(e.detail);
      } else {
        setUsuarioLogado(lerUsuarioLocal(null));
      }
    };
    window.addEventListener("pratica:usuario-atualizado", onUsuarioAtualizado);
    return () => {
      window.removeEventListener(
        "pratica:usuario-atualizado",
        onUsuarioAtualizado,
      );
    };
  }, []);

  React.useEffect(() => {
    if (!isAlunoUser || !usuarioLogado?.matricula) return;

    let ativo = true;
    const sincronizarPerfil = () => {
      fetchPerfilAluno(usuarioLogado.matricula)
        .then((perfil) => {
          if (!ativo || !perfil) return;
          const dadosAtuais = (() => {
            try {
              return JSON.parse(
                localStorage.getItem("usuario") ||
                  localStorage.getItem("suap_user") ||
                  "{}",
              );
            } catch {
              return {};
            }
          })();
          const mudou =
            dadosAtuais.necessidades_especiais !==
              perfil.necessidades_especiais ||
            dadosAtuais.pnee_status !== perfil.pnee_status ||
            dadosAtuais.tipo_necessidade !== perfil.tipo_necessidade ||
            dadosAtuais.perfil_completo !== perfil.perfil_completo ||
            (!dadosAtuais.foto && perfil.foto);

          if (mudou) {
            const atualizado = { ...dadosAtuais, ...perfil };
            salvarUsuarioLocal(atualizado);
            setUsuarioLogado(atualizado);
          }
        })
        .catch(() => {});
    };

    sincronizarPerfil();
    const onFocus = () => sincronizarPerfil();
    window.addEventListener("focus", onFocus);
    return () => {
      ativo = false;
      window.removeEventListener("focus", onFocus);
    };
  }, [isAlunoUser, usuarioLogado?.matricula]);

  if (!usuarioLogado) return null;

  const mediadorMenu = [
    { icon: faHouse, texto: "Início", link: "/mediador" },
    {
      icon: faClipboardList,
      texto: "Solicitações TAI",
      link: "/mediador/solicitacoes",
    },
    {
      icon: faChalkboardUser,
      texto: "Centros de Aprendizagem",
      link: "/ca",
    },
    { icon: faUser, texto: "Meu Perfil", link: "/perfil" },
  ];

  const professorMenu = [
    { icon: faHouse, texto: "Início", link: "/professor" },
    {
      icon: faClipboardList,
      texto: "Meus Atendimentos",
      link: "/professor/atendimentos",
    },
    {
      icon: faPlus,
      texto: "Novo Atendimento",
      link: "/professor/atendimentos/novo",
    },
    {
      icon: faChalkboardUser,
      texto: "Centros de Aprendizagem",
      link: "/ca",
    },
    {
      icon: faCircleInfo,
      texto: "Solicitações TAI",
      link: "/professor/atendimentos?tab=solicitacoes",
    },
    {
      icon: faCalendarDays,
      texto: "Horários Disponíveis",
      link: "/professor/horarios",
    },
    { icon: faChartColumn, texto: "Relatórios", link: "/professor/relatorios" },
    { icon: faUser, texto: "Meu Perfil", link: "/perfil" },
  ];

  const adminMenu = [
    { icon: faHouse, texto: "Painel Admin", link: "/admin" },
    {
      icon: faCalendarDays,
      texto: "Atendimentos",
      link: "/admin/atendimentos",
    },
    {
      icon: faChalkboardUser,
      texto: "Centros de Aprendizagem",
      link: "/ca",
    },
    { icon: faUser, texto: "Meu Perfil", link: "/perfil" },
  ];

  const alunoMenu = [
    { icon: faHouse, texto: "Início", link: "/" },
    ...(usuarioLogado?.necessidades_especiais
      ? [
          {
            icon: faPlus,
            texto: "Solicitar Atendimento",
            link: "/solicitar-atendimento",
          },
        ]
      : []),
    { icon: faCalendarDays, texto: "Meus Agendamentos", link: "/agendamentos" },
    { icon: faClockRotateLeft, texto: "Histórico", link: "/historico" },
    {
      icon: faChalkboardUser,
      texto: "Centros de Aprendizagem",
      link: "/ca",
    },
    { icon: faUser, texto: "Meu Perfil", link: "/perfil" },
  ];

  const iniciais = usuarioLogado?.nome
    ? usuarioLogado.nome
        .split(" ")
        .filter(Boolean)
        .map((n) => n[0])
        .join("")
        .substring(0, 2)
        .toUpperCase()
    : "U";

  const menuAtivo = isAdminUser
    ? adminMenu
    : isMediadorUser
      ? mediadorMenu
      : isProfessorUser
        ? professorMenu
        : alunoMenu;
  const corAvatar = theme.avatar;
  const papelTexto = theme.label;

  const usuarioInfo = {
    nome: usuarioLogado?.nome || papelTexto,
    descricao: `${papelTexto}${usuarioLogado?.matricula ? " • Mat. " + usuarioLogado.matricula : ""}`,
    iniciais: iniciais,
    corAvatar: corAvatar,
    foto: usuarioLogado?.foto,
    email: usuarioLogado?.email,
  };

  return (
    <div className="flex min-h-screen" data-role={role}>
      <SidebarProvider>
        <Sidebar itensMenu={menuAtivo} role={role} />
        <div className="flex-1 flex flex-col overflow-hidden lg:ml-0">
          <Header usuario={usuarioInfo} role={role} />
          <main className="flex-1 min-h-0 overflow-y-auto bg-transparent">
            {children}
          </main>
        </div>
      </SidebarProvider>
    </div>
  );
}

function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* ── OAuth2 SUAP ──────────────────────────────────────────────── */}
            <Route path="/login" element={<Login />} />
            <Route path="/callback" element={<Callback />} />
            <Route path="/dashboard" element={<DashboardAuth />} />
            <Route
              path="/solicitar-mediador"
              element={<SolicitacaoMediador />}
            />

            {/* ── Rotas do Aluno ───────────────────────────────────────────── */}
            <Route
              path="/"
              element={
                <RoleGuard allowedRoles={["aluno"]}>
                  <AppLayout>
                    <Dashboard />
                  </AppLayout>
                </RoleGuard>
              }
            />
            <Route
              path="/solicitar-atendimento"
              element={
                <RoleGuard allowedRoles={["aluno"]}>
                  <AppLayout requerTai={true}>
                    <SolicitacaoAtendimento />
                  </AppLayout>
                </RoleGuard>
              }
            />
            <Route
              path="/historico"
              element={
                <RoleGuard allowedRoles={["aluno"]}>
                  <AppLayout>
                    <Historico />
                  </AppLayout>
                </RoleGuard>
              }
            />
            <Route
              path="/agendamentos"
              element={
                <RoleGuard allowedRoles={["aluno"]}>
                  <AppLayout>
                    <Agendamentos />
                  </AppLayout>
                </RoleGuard>
              }
            />
            <Route
              path="/aluno/completar-perfil"
              element={
                <RoleGuard allowedRoles={["aluno"]}>
                  <AppLayout>
                    <ComplementacaoPerfil />
                  </AppLayout>
                </RoleGuard>
              }
            />
            <Route
              path="/perfil"
              element={
                <AppLayout>
                  <Perfil />
                </AppLayout>
              }
            />
            <Route
              path="/solicitacoes/editar/:id"
              element={
                <RoleGuard allowedRoles={["aluno"]}>
                  <AppLayout>
                    <EditarSolicitacao />
                  </AppLayout>
                </RoleGuard>
              }
            />

            {/* ── Página do CA (acessível a todos os perfis) ──────────────── */}
            <Route
              path="/ca"
              element={
                <AppLayout>
                  <MuralCA />
                </AppLayout>
              }
            />
            <Route
              path="/ca/:id"
              element={
                <AppLayout>
                  <DetalhesCA />
                </AppLayout>
              }
            />

            {/* ── Admin ──────────────────────────────────────────────────── */}
            <Route
              path="/admin"
              element={
                <RoleGuard allowedRoles={["admin"]}>
                  <AppLayout isAdmin={true}>
                    <AdminDashboard />
                  </AppLayout>
                </RoleGuard>
              }
            />
            <Route
              path="/admin/atendimentos"
              element={
                <RoleGuard allowedRoles={["admin"]}>
                  <AppLayout isAdmin={true}>
                    <AdminAtendimentos />
                  </AppLayout>
                </RoleGuard>
              }
            />

            {/* ── Rotas do Mediador ───────────────────────────────────────── */}
            <Route
              path="/mediador"
              element={
                <RoleGuard allowedRoles={["mediador"]}>
                  <AppLayout isMediador={true}>
                    <DashboardMediador abaPadrao="laudos" />
                  </AppLayout>
                </RoleGuard>
              }
            />
            <Route
              path="/mediador/solicitacoes"
              element={
                <RoleGuard allowedRoles={["mediador"]}>
                  <AppLayout isMediador={true}>
                    <DashboardMediador abaPadrao="solicitacoes" />
                  </AppLayout>
                </RoleGuard>
              }
            />

            {/* ── Rotas do Professor ───────────────────────────────────────── */}
            <Route
              path="/professor"
              element={
                <RoleGuard allowedRoles={["professor"]}>
                  <AppLayout isProfessor={true}>
                    <DashboardProfessor />
                  </AppLayout>
                </RoleGuard>
              }
            />
            <Route
              path="/professor/atendimentos/novo"
              element={
                <RoleGuard allowedRoles={["professor"]}>
                  <AppLayout isProfessor={true}>
                    <NovoAtendimento />
                  </AppLayout>
                </RoleGuard>
              }
            />
            <Route
              path="/professor/atendimentos"
              element={
                <RoleGuard allowedRoles={["professor"]}>
                  <AppLayout isProfessor={true}>
                    <ProfessorAtendimentos />
                  </AppLayout>
                </RoleGuard>
              }
            />
            <Route
              path="/professor/horarios"
              element={
                <RoleGuard allowedRoles={["professor"]}>
                  <AppLayout isProfessor={true}>
                    <ProfessorHorarios />
                  </AppLayout>
                </RoleGuard>
              }
            />
            <Route
              path="/professor/relatorios"
              element={
                <RoleGuard allowedRoles={["professor"]}>
                  <AppLayout isProfessor={true}>
                    <ProfessorRelatorios />
                  </AppLayout>
                </RoleGuard>
              }
            />
            <Route
              path="/professor/completar-perfil"
              element={
                <RoleGuard allowedRoles={["professor"]}>
                  <AppLayout isProfessor={true}>
                    <ComplementacaoPerfilProfessor />
                  </AppLayout>
                </RoleGuard>
              }
            />
            {/* ── Rota 404 - Fallback ──────────────────────────────────────── */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
