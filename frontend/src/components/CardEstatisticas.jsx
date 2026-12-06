export default function CardEstatisticas({ stat, index, role = 'aluno' }) {
  const themes = {
    aluno: 'bg-emerald-50/80 text-emerald-700 border-emerald-100',
    professor: 'bg-blue-50/80 text-blue-700 border-blue-100',
    mediador: 'bg-amber-50/80 text-amber-700 border-amber-100',
    admin: 'bg-slate-100/80 text-slate-700 border-slate-200',
  };

  return (
    <div key={index} className="group relative overflow-hidden bg-white rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.035)] p-4 sm:p-5 border border-slate-200/80 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className={`absolute right-0 top-0 h-16 w-16 rounded-bl-[2.5rem] border-l border-b ${themes[role]}`} />
      <div className="relative flex flex-col gap-2">
        <p className="text-slate-500 text-xs font-bold uppercase tracking-wide leading-tight">{stat.label}</p>
        <p className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">{stat.value}</p>
      </div>
    </div>
  );
}