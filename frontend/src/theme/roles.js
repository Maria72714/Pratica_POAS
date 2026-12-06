export const ROLE_THEMES = {
  aluno: {
    id: 'aluno',
    label: 'Aluno',
    sidebar: 'bg-emerald-900',
    sidebarBorder: 'border-emerald-800',
    sidebarMuted: 'text-emerald-200',
    sidebarSubtle: 'text-emerald-300/80',
    navActive: 'bg-white text-emerald-950 shadow-sm',
    navIdle: 'text-emerald-50/80 hover:bg-emerald-900 hover:text-white',
    headerGradient: 'from-emerald-800 via-emerald-700 to-teal-700',
    accent: 'emerald',
    headerBadge: 'bg-emerald-50 text-emerald-800 border border-emerald-100',
    avatar: 'bg-emerald-600',
  },
  professor: {
    id: 'professor',
    label: 'Professor',
    sidebar: 'bg-blue-900',
    sidebarBorder: 'border-blue-800',
    sidebarMuted: 'text-blue-200',
    sidebarSubtle: 'text-blue-300/80',
    navActive: 'bg-white text-blue-950 shadow-sm',
    navIdle: 'text-blue-50/80 hover:bg-blue-900 hover:text-white',
    headerGradient: 'from-blue-800 via-blue-700 to-cyan-700',
    accent: 'blue',
    headerBadge: 'bg-blue-50 text-blue-800 border border-blue-100',
    avatar: 'bg-blue-600',
  },
  mediador: {
    id: 'mediador',
    label: 'Mediador',
    sidebar: 'bg-violet-900',
    sidebarBorder: 'border-violet-800',
    sidebarMuted: 'text-violet-200',
    sidebarSubtle: 'text-violet-300/80',
    navActive: 'bg-white text-violet-950 shadow-sm',
    navIdle: 'text-violet-50/80 hover:bg-violet-800 hover:text-white',
    headerGradient: 'from-violet-800 via-violet-700 to-purple-700',
    accent: 'violet',
    headerBadge: 'bg-violet-50 text-violet-800 border border-violet-100',
    avatar: 'bg-violet-700',
  },
  admin: {
    id: 'admin',
    label: 'Administrador',
    sidebar: 'bg-slate-900',
    sidebarBorder: 'border-slate-800',
    sidebarMuted: 'text-slate-300',
    sidebarSubtle: 'text-slate-400',
    navActive: 'bg-white text-slate-950 shadow-sm',
    navIdle: 'text-slate-100/80 hover:bg-slate-800 hover:text-white',
    headerGradient: 'from-slate-800 via-slate-700 to-slate-600',
    accent: 'slate',
    headerBadge: 'bg-slate-100 text-slate-800 border border-slate-200',
    avatar: 'bg-slate-700',
  },
};

export function resolveRoleFromUser(user) {
  if (!user) return 'aluno';
  const tipo = (user.tipo || user.tipo_usuario || '').toLowerCase();
  if (tipo === 'admin') return 'admin';
  if (tipo === 'mediador') return 'mediador';
  if (tipo === 'professor') return 'professor';

  const vinculo = (user.tipo_vinculo || '').toLowerCase();
  if (user.is_aluno || vinculo.includes('aluno') || tipo === 'aluno') {
    return 'aluno';
  }
  if (vinculo.includes('prof') || vinculo.includes('docente') || vinculo.includes('servidor')) {
    return 'professor';
  }
  return 'aluno';
}

export function getRoleTheme(userOrRole) {
  const role = typeof userOrRole === 'string' ? userOrRole : resolveRoleFromUser(userOrRole);
  return ROLE_THEMES[role] || ROLE_THEMES.aluno;
}
