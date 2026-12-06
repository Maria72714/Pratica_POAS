import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCheck,
  faCircleInfo,
  faSpinner,
  faTriangleExclamation,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";

const VARIANTS = {
  primary: {
    icon: faCheck,
    iconWrap: "bg-emerald-100 text-emerald-700",
    button: "bg-emerald-700 hover:bg-emerald-800 text-white",
  },
  violet: {
    icon: faCheck,
    iconWrap: "bg-purple-100 text-purple-700",
    button: "bg-[#4a1575] hover:bg-[#5b1f86] text-white",
  },
  slate: {
    icon: faCircleInfo,
    iconWrap: "bg-slate-100 text-slate-700",
    button: "bg-slate-800 hover:bg-slate-900 text-white",
  },
  danger: {
    icon: faTriangleExclamation,
    iconWrap: "bg-red-100 text-red-600",
    button: "bg-red-600 hover:bg-red-700 text-white",
  },
};

function ConfirmModalDialog({
  title,
  description,
  confirmLabel,
  cancelLabel,
  variant,
  loading,
  showReason,
  requireReason,
  reasonLabel,
  reasonPlaceholder,
  initialReason,
  onConfirm,
  onClose,
}) {
  const [reason, setReason] = useState(initialReason);
  const [erro, setErro] = useState("");

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !loading) onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [loading, onClose]);

  const theme = VARIANTS[variant] || VARIANTS.primary;

  const handleConfirm = (e) => {
    e?.preventDefault();
    const trimmed = reason.trim();
    if (showReason && requireReason && !trimmed) {
      setErro("Por favor, informe uma justificativa antes de continuar.");
      return;
    }
    setErro("");
    onConfirm?.(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
      onClick={() => {
        if (!loading) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="bg-white rounded-2xl shadow-2xl border border-gray-100 w-full max-w-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleConfirm} className="p-6 space-y-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${theme.iconWrap}`}
            >
              <FontAwesomeIcon icon={theme.icon} className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-bold text-gray-900 leading-snug">
                  {title}
                </h2>
                <button
                  type="button"
                  disabled={loading}
                  onClick={onClose}
                  className="text-gray-400 hover:text-gray-600 p-1 rounded-lg transition-colors disabled:opacity-50"
                  aria-label="Fechar"
                >
                  <FontAwesomeIcon icon={faXmark} className="w-4 h-4" />
                </button>
              </div>
              {description && (
                <p className="text-sm text-gray-600 mt-1.5 leading-relaxed">
                  {description}
                </p>
              )}
            </div>
          </div>

          {showReason && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                {reasonLabel}
                {requireReason && <span className="text-red-500 ml-0.5">*</span>}
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (erro) setErro("");
                }}
                placeholder={reasonPlaceholder}
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 resize-none"
                autoFocus
              />
              {erro && <p className="text-xs text-red-600 mt-1">{erro}</p>}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={loading}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-gray-200 text-gray-700 text-sm font-semibold hover:bg-gray-50 transition-colors disabled:opacity-50"
            >
              {cancelLabel}
            </button>
            <button
              type="submit"
              disabled={loading}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors shadow-xs disabled:opacity-60 ${theme.button}`}
            >
              {loading && (
                <FontAwesomeIcon icon={faSpinner} className="w-3.5 h-3.5 animate-spin" />
              )}
              {loading ? "Processando..." : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function ConfirmModal({
  open,
  title = "Confirmar ação",
  description = "",
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  variant = "primary",
  loading = false,
  showReason = false,
  requireReason = false,
  reasonLabel = "Observação / Motivo",
  reasonPlaceholder = "Informe o motivo (opcional)...",
  initialReason = "",
  onConfirm,
  onClose,
}) {
  if (!open) return null;
  return (
    <ConfirmModalDialog
      key={initialReason}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      cancelLabel={cancelLabel}
      variant={variant}
      loading={loading}
      showReason={showReason}
      requireReason={requireReason}
      reasonLabel={reasonLabel}
      reasonPlaceholder={reasonPlaceholder}
      initialReason={initialReason}
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
}
