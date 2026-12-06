import React from 'react';
import { getRoleTheme } from '../../theme/roles';

export default function PageHeader({
  title,
  subtitle,
  role = 'aluno',
  actions = null,
  badge = null,
}) {
  const theme = getRoleTheme(role);

  return (
    <div
      className={`relative isolate overflow-hidden bg-gradient-to-r ${theme.headerGradient} text-white rounded-2xl shadow-[0_10px_30px_rgba(15,23,42,0.10)] px-5 sm:px-8 py-6 sm:py-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4`}
    >
      <div className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full border border-white/10" />
      <div className="pointer-events-none absolute -right-4 -top-12 h-32 w-32 rounded-full border border-white/10" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgba(255,255,255,0.07),transparent_42%)]" />
      <div className="relative min-w-0">
        {badge && (
          <span className="inline-block mb-2 text-[11px] font-bold uppercase tracking-wide bg-white/15 px-2.5 py-1 rounded-full">
            {badge}
          </span>
        )}
        <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold leading-tight tracking-tight">{title}</h1>
        {subtitle && (
          <p className="mt-1.5 text-sm sm:text-base text-white/85 max-w-3xl leading-relaxed">{subtitle}</p>
        )}
      </div>
      {actions && <div className="relative flex flex-wrap gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
