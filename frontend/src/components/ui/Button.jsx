import React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSpinner } from "@fortawesome/free-solid-svg-icons";

/**
 * Componente Button reutilizável com variações
 *
 * @param {string} variant - 'primary' | 'secondary' | 'ghost' | 'danger' (padrão: primary)
 * @param {string} size - 'sm' | 'md' | 'lg' (padrão: md)
 * @param {boolean} loading - Mostrar loading state
 * @param {boolean} disabled - Desabilitar botão
 * @param {JSX.Element} icon - Ícone à esquerda
 * @param {string} className - Classes adicionais
 * @param {function} onClick - Handler de clique
 * @param {string} children - Conteúdo do botão
 */
export default function Button({
  variant = "primary",
  role = null,
  size = "md",
  loading = false,
  disabled = false,
  icon = null,
  className = "",
  onClick,
  children,
  type = "button",
  ...props
}) {
  const baseStyles =
    "font-semibold rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 inline-flex items-center justify-center gap-2";

  const primaryStyles = {
    aluno:
      "bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800 focus:ring-emerald-500",
    professor:
      "bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800 focus:ring-blue-500",
    mediador:
      "bg-amber-600 text-white hover:bg-amber-700 active:bg-amber-800 focus:ring-amber-500",
    admin:
      "bg-slate-700 text-white hover:bg-slate-800 active:bg-slate-900 focus:ring-slate-500",
  };

  const ghostStyles = {
    aluno:
      "text-emerald-700 hover:bg-emerald-50 active:bg-emerald-100 focus:ring-emerald-500",
    professor:
      "text-blue-700 hover:bg-blue-50 active:bg-blue-100 focus:ring-blue-500",
    mediador:
      "text-amber-700 hover:bg-amber-50 active:bg-amber-100 focus:ring-amber-500",
    admin:
      "text-slate-700 hover:bg-slate-100 active:bg-slate-200 focus:ring-slate-500",
  };

  const roleResolved = role || (typeof window !== "undefined" ? (
    window.location.pathname.startsWith("/professor") ? "professor" :
    window.location.pathname.startsWith("/mediador") ? "mediador" :
    window.location.pathname.startsWith("/admin") ? "admin" : "aluno"
  ) : "aluno");

  const variantStyles = {
    primary: `${primaryStyles[roleResolved] || primaryStyles.aluno} disabled:opacity-50`,
    secondary:
      "bg-slate-100 text-slate-800 hover:bg-slate-200 active:bg-slate-300 disabled:opacity-50 focus:ring-slate-400",
    ghost: `${ghostStyles[roleResolved] || ghostStyles.aluno} disabled:opacity-50`,
    danger:
      "bg-red-600 text-white hover:bg-red-700 active:bg-red-800 disabled:opacity-50 focus:ring-red-500",
  };

  const sizeStyles = {
    sm: "px-3 py-1.5 text-sm",
    md: "px-4 py-2 text-base",
    lg: "px-6 py-3 text-lg",
  };

  const fullClass = `${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`;

  return (
    <button
      type={type}
      className={fullClass}
      onClick={onClick}
      disabled={disabled || loading}
      {...props}
    >
      {loading && (
        <FontAwesomeIcon icon={faSpinner} className="w-4 h-4 animate-spin" />
      )}
      {!loading && icon}
      {children}
    </button>
  );
}
