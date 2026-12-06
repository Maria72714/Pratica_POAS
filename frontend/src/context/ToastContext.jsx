import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCheckCircle,
  faCircleExclamation,
  faCircleInfo,
  faTriangleExclamation,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";

const ToastContext = createContext(null);

const TOAST_STYLES = {
  success: {
    container: "bg-white border-emerald-200 text-emerald-950 shadow-emerald-950/10",
    bar: "bg-emerald-600",
    iconWrap: "bg-emerald-100 text-emerald-700",
    icon: faCheckCircle,
  },
  error: {
    container: "bg-white border-red-200 text-red-950 shadow-red-950/10",
    bar: "bg-red-600",
    iconWrap: "bg-red-100 text-red-700",
    icon: faCircleExclamation,
  },
  warning: {
    container: "bg-white border-amber-200 text-amber-950 shadow-amber-950/10",
    bar: "bg-amber-500",
    iconWrap: "bg-amber-100 text-amber-700",
    icon: faTriangleExclamation,
  },
  info: {
    container: "bg-white border-blue-200 text-blue-950 shadow-blue-950/10",
    bar: "bg-blue-600",
    iconWrap: "bg-blue-100 text-blue-700",
    icon: faCircleInfo,
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (type, message, title = null, duration = 4500) => {
      if (!message) return;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, message, title }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
    },
    [removeToast],
  );

  const toast = useMemo(
    () => ({
      success: (message, title = null) => addToast("success", message, title),
      error: (message, title = null) => addToast("error", message, title, 6000),
      warning: (message, title = null) => addToast("warning", message, title, 5000),
      info: (message, title = null) => addToast("info", message, title),
    }),
    [addToast],
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        className="fixed top-4 right-4 z-[10000] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      >
        {toasts.map((item) => {
          const style = TOAST_STYLES[item.type] || TOAST_STYLES.info;
          return (
            <div
              key={item.id}
              role="status"
              className={`pointer-events-auto relative overflow-hidden rounded-xl border shadow-lg p-3.5 pr-9 flex items-start gap-3 transition-all ${style.container}`}
            >
              <div className={`absolute left-0 top-0 bottom-0 w-1 ${style.bar}`} />
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${style.iconWrap}`}
              >
                <FontAwesomeIcon icon={style.icon} className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                {item.title && (
                  <p className="text-xs font-bold leading-snug mb-0.5">{item.title}</p>
                )}
                <p className="text-xs sm:text-sm font-medium leading-snug break-words">
                  {item.message}
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeToast(item.id)}
                className="absolute top-2.5 right-2.5 text-gray-400 hover:text-gray-600 p-1 rounded transition-colors"
                aria-label="Fechar aviso"
              >
                <FontAwesomeIcon icon={faXmark} className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      success: () => {},
      error: () => {},
      warning: () => {},
      info: () => {},
    };
  }
  return ctx;
}
