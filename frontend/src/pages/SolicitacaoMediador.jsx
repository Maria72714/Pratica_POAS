import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { solicitarAcessoMediador } from '../services/api';

const initialForm = {
  nome: '',
  email: '',
  usuario: '',
  matricula: '',
  senha: '',
  confirmarSenha: '',
  tipoMediacao: 'acompanhamento',
  descricao: '',
};

export default function SolicitacaoMediador() {
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    if (submitted) setSubmitted(false);
    if (error) setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (form.senha.length < 6) {
      setError('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }

    if (form.senha !== form.confirmarSenha) {
      setError('As senhas digitadas não conferem.');
      return;
    }

    setIsSubmitting(true);

    try {
      await solicitarAcessoMediador({
        nome: form.nome,
        email: form.email,
        usuario: form.usuario,
        matricula: form.matricula || form.usuario,
        senha: form.senha,
        confirmarSenha: form.confirmarSenha,
        tipoMediacao: form.tipoMediacao,
        descricao: form.descricao,
      });

      setSubmitted(true);
      setForm(initialForm);
    } catch (submitError) {
      setError(submitError.message || 'Não foi possível enviar a solicitação.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[linear-gradient(135deg,#064e3b_0%,#047857_48%,#052e2b_100%)] px-4 py-6 sm:px-6 sm:py-8 lg:flex lg:items-center lg:justify-center lg:p-8">
      <div className="pointer-events-none absolute -left-36 -top-36 h-[34rem] w-[34rem] rounded-full border-[64px] border-white/[0.035] login-float" />
      <div className="pointer-events-none absolute -bottom-44 -right-20 h-[30rem] w-[30rem] rounded-full border-[52px] border-violet-300/[0.08] login-float-slow" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.12]" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.16) 1px, transparent 1px), linear-gradient(90deg,rgba(255,255,255,.16) 1px, transparent 1px)', backgroundSize: '44px 44px' }} />
      <div className="absolute inset-0 bg-violet-950"></div>

      <div className="relative z-10 mx-auto w-full max-w-6xl">
        <div className="mb-4 flex justify-center lg:justify-start">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="inline-flex items-center gap-3 rounded-2xl border border-white/10 bg-white/10 px-3 py-2 text-white backdrop-blur-sm transition hover:bg-white/15"
          >
            <img src="/images/logo_branca_pratica_vetorizada.png" alt="pratiCA" className="h-10 w-10 object-contain" />
            <span className="text-lg font-bold">pratiCA</span>
          </button>
        </div>

        <section className="login-enter overflow-hidden rounded-[28px] bg-white/95 shadow-[0_32px_100px_rgba(2,44,34,0.32)] backdrop-blur-xl lg:grid lg:min-h-[680px] lg:grid-cols-[0.42fr_0.58fr]">
          <aside className="relative hidden overflow-hidden bg-[linear-gradient(145deg,#4c1d95,#7c3aed)] p-10 text-white lg:flex lg:flex-col lg:justify-between">
            <div className="pointer-events-none absolute -right-24 -top-20 h-64 w-64 rounded-full border border-white/10" />
            <div className="pointer-events-none absolute -right-10 -top-8 h-44 w-44 rounded-full border border-white/10" />

            <div className="relative">
              <span className="inline-flex rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-violet-100">
                Cadastro de mediador
              </span>
              <h1 className="mt-5 max-w-sm text-4xl font-bold leading-[1.12] tracking-tight">
                Apoie estudantes e transforme a experiência no campus.
              </h1>
              <p className="mt-4 max-w-sm text-sm leading-7 text-violet-100/85">
                Solicite acesso ao perfil de mediador e auxilie a equipe na validação e condução dos atendimentos inclusivos.
              </p>
            </div>

            <div className="relative space-y-3">
              {['Cadastro organizado', 'Análise pelo administrador', 'Acesso após aprovação'].map((item, index) => (
                <div key={item} className="login-enter flex items-center gap-3" style={{ animationDelay: `${180 + index * 90}ms` }}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 text-sm font-bold text-white">
                    {index + 1}
                  </span>
                  <span className="text-sm font-semibold text-white/90">{item}</span>
                </div>
              ))}
            </div>
          </aside>

          <div className="px-5 py-7 sm:px-8 sm:py-8 lg:px-10 lg:py-10">
            <div className="mb-6 lg:hidden">
              <span className="inline-flex rounded-full bg-violet-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-violet-800">
                Cadastro de mediador
              </span>
              <h1 className="mt-3 text-2xl font-bold text-slate-900">Solicitar Acesso como Mediador</h1>
              <p className="mt-2 text-sm leading-6 text-slate-500">Preencha seus dados para enviar a candidatura.</p>
            </div>

            <div className="mb-6 hidden lg:block">
              <h1 className="text-2xl font-bold text-slate-900">Solicitar acesso</h1>
              <p className="mt-1 text-sm text-slate-500">Informe seus dados e tipo de atuação desejada.</p>
            </div>

            {error && (
              <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
                {error}
              </div>
            )}

            {submitted ? (
              <div className="flex min-h-[500px] flex-col items-center justify-center text-center">
                <div className="relative flex h-20 w-20 items-center justify-center">
                  <span className="absolute inset-0 rounded-full border-[3px] border-violet-100 border-t-violet-600 animate-spin" />
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-700 text-2xl font-bold text-white shadow-lg shadow-violet-700/20">
                    ✓
                  </div>
                </div>
                <h2 className="mt-6 text-2xl font-bold text-slate-900">Solicitação enviada!</h2>
                <p className="mt-3 max-w-md text-sm leading-6 text-slate-600">
                  Sua candidatura foi registrada e será analisada pelo administrador. O acesso será liberado somente após a aprovação.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="login-sheen mt-7 rounded-xl bg-violet-700 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-violet-700/20 transition hover:-translate-y-0.5 hover:bg-violet-800"
                >
                  Voltar para login
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Field label="Nome completo" name="nome" value={form.nome} onChange={handleChange} placeholder="Seu nome completo" required />
                  <Field label="E-mail" name="email" value={form.email} onChange={handleChange} placeholder="seuemail@escolar.ifrn.edu.br" type="email" required />
                  <Field label="Nome de usuário" name="usuario" value={form.usuario} onChange={handleChange} placeholder="Seu nome de usuário" required />
                  <Field label="Matrícula (opcional)" name="matricula" value={form.matricula} onChange={handleChange} placeholder="Número de matrícula" />
                  <Field label="Senha" name="senha" value={form.senha} onChange={handleChange} placeholder="Mínimo 6 caracteres" type="password" required />
                  <Field label="Confirmar senha" name="confirmarSenha" value={form.confirmarSenha} onChange={handleChange} placeholder="Repita sua senha" type="password" required />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-600">Tipo de mediação</label>
                  <select
                    name="tipoMediacao"
                    value={form.tipoMediacao}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-violet-500 focus:bg-white focus:ring-4 focus:ring-violet-500/10"
                  >
                    <option value="acompanhamento">Acompanhamento</option>
                    <option value="libras">Libras</option>
                    <option value="braile">Braile</option>
                    <option value="mobilidade">Mobilidade</option>
                    <option value="transtornos_especificos">Transtornos específicos</option>
                    <option value="outro">Outro</option>
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-600">Descrição do apoio <span className="normal-case text-slate-400">(opcional)</span></label>
                  <textarea
                    name="descricao"
                    value={form.descricao}
                    onChange={handleChange}
                    rows={4}
                    placeholder="Descreva sua experiência ou o tipo de apoio que pode oferecer..."
                    className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-violet-500 focus:bg-white focus:ring-4 focus:ring-violet-500/10"
                  />
                </div>

                <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="login-sheen rounded-xl bg-violet-700 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-violet-700/20 transition hover:-translate-y-0.5 hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0"
                  >
                    {isSubmitting ? 'Enviando solicitação...' : 'Enviar solicitação'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

function Field({ label, name, value, onChange, placeholder, type = 'text', required = false }) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold text-slate-700">{label}</label>
      <input
        name={name}
        value={value}
        onChange={onChange}
        type={type}
        placeholder={placeholder}
        required={required}
        className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-500/10"
      />
    </div>
  );
}