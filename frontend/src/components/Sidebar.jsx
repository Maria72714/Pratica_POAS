import { Link, useLocation } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faHouse,
  faCalendarDays,
  faClockRotateLeft,
} from "@fortawesome/free-solid-svg-icons";
import { useSidebar } from "../context/SidebarContext";
import { getRoleTheme } from "../theme/roles";

const iconePadrao = faHouse;

const resolverIcone = (item) => {
  if (item?.icon) return item.icon;
  if (item?.icone && typeof item.icone === "object") return item.icone;
  return iconePadrao;
};

const Sidebar = ({ itensMenu, role = "aluno" }) => {
  const location = useLocation();
  const { isOpen, setIsOpen } = useSidebar();
  const theme = getRoleTheme(role);

  const itens = itensMenu || [
    { texto: "Início", link: "/", icon: faHouse },
    { texto: "Meus Agendamentos", link: "/agendamentos", icon: faCalendarDays },
    { texto: "Histórico", link: "/historico", icon: faClockRotateLeft },
  ];

  return (
    <>
      {isOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black bg-opacity-50 z-40"
          onClick={() => setIsOpen(false)}
        />
      )}

      <aside
        className={`
        fixed lg:static inset-y-0 left-0 z-40 w-[19rem] ${theme.sidebar} min-h-screen flex flex-col border-r ${theme.sidebarBorder}
        transform transition-transform duration-300 ease-in-out
        ${isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
      `}
      >
        <div className={`p-5 sm:p-6 border-b ${theme.sidebarBorder}`}>
          <div className="flex items-center gap-3 sm:gap-4">
            <img
              src="/images/logo_branca_pratica_vetorizada.png"
              alt="Logo Prática"
              className="w-12 sm:w-14 h-auto flex-shrink-0 object-contain"
            />
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-bold text-white truncate">
                pratiCA
              </h1>
              <p className={`${theme.sidebarMuted} text-xs sm:text-sm mt-0.5`}>
                Centro de Aprendizagem
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-2 sm:p-4">
          <ul className="space-y-1 sm:space-y-2">
            {(() => {
              const fullUrl = `${location.pathname}${location.search}`;
              const temMatchComQuery = itens.some(
                (it) => it.link?.includes("?") && fullUrl === it.link,
              );

              return itens.map((item, index) => {
                const isAtivo = item.link?.includes("?")
                  ? fullUrl === item.link
                  : !temMatchComQuery &&
                    location.pathname.toLowerCase() ===
                      (item.link || "").toLowerCase();

                return (
                  <li key={index}>
                    <Link
                      to={item.link || "#"}
                      onClick={() => setIsOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold text-sm transition-all duration-200 ${
                        isAtivo ? theme.navActive : theme.navIdle
                      }`}
                    >
                      <FontAwesomeIcon
                        icon={resolverIcone(item)}
                        className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0"
                      />
                      <span className="truncate">{item.texto}</span>
                    </Link>
                  </li>
                );
              });
            })()}
          </ul>
        </nav>

        <div className={`p-2 sm:p-4 border-t ${theme.sidebarBorder}`}>
          <p
            className={`${theme.sidebarSubtle} text-xs text-center leading-relaxed`}
          >
            Instituto Federal de Educação, Ciência e Tecnologia do Rio Grande do
            Norte
          </p>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
