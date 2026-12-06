import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { login } from '../services/suapAuth';
import { API_BASE, setAccessToken } from '../services/httpClient';
import { salvarUsuarioLocal } from '../services/api';

function formatarErro(e) {
  if (typeof e?.detail === 'string') return e.detail;
  if (e?.message === 'Failed to fetch') {
    return 'Não foi possível conectar ao backend. Verifique se o servidor está rodando em http://localhost:8000.';
  }
  if (e?.message) return e.message;
  return 'Erro ao autenticar. Tente novamente.';
}

export default function Callback() {
  const navigate = useNavigate();
  const [erro, setErro] = useState(null);
  const processado = useRef(false);

  useEffect(() => {
    if (processado.current) return;
    processado.current = true;

    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');

    if (!code) {
      setErro('Código de autorização não encontrado na URL.');
      return;
    }

    fetch(`${API_BASE}/auth/suap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return Promise.reject(data);
        return data;
      })
      .then((usuario) => {
        if (usuario.access_token) {
          setAccessToken(usuario.access_token);
        }
        salvarUsuarioLocal(usuario);
        localStorage.setItem('suap_token_expiry', String(Date.now() + 24 * 60 * 60 * 1000));

        const vinculo = (usuario.tipo_vinculo || usuario.tipo || usuario.tipo_usuario || '').toLowerCase();
        const isAluno = Boolean(usuario.is_aluno || vinculo.includes('aluno') || usuario.tipo_usuario === 'aluno');
        const isProfessor = !isAluno && (
          vinculo.includes('professor') ||
          vinculo.includes('docente') ||
          vinculo.includes('servidor') ||
          usuario.tipo_usuario === 'professor'
        );

        let destino = '/';
        if (usuario.tipo_usuario === 'admin') {
          destino = '/admin';
        } else if (isAluno) {
          destino = (!usuario.perfil_completo) ? '/aluno/completar-perfil' : '/';
        } else if (isProfessor) {
          destino = '/professor';
        } else if (usuario.tipo_usuario === 'mediador') {
          destino = '/mediador';
        }

        navigate(destino, { replace: true });
      })
      .catch((e) => {
        console.error(e);
        setErro(formatarErro(e));
      });
  }, [navigate]);

  if (erro) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 px-4 font-sans">
        <p className="text-red-600 text-lg font-bold">Erro na Autenticação</p>
        <p className="text-slate-600 mt-4 max-w-md text-center">{erro}</p>
        <div className="flex flex-col gap-3 mt-8">
          <button
            type="button"
            onClick={login}
            className="px-6 py-2.5 bg-emerald-700 text-white rounded-lg font-semibold hover:bg-emerald-800"
          >
            Tentar Novamente no SUAP
          </button>
          <a href="/login" className="text-emerald-700 text-center underline text-sm">
            Ir para a página de Login local
          </a>
        </div>
      </div>
    );
  }

  return (
    <main className="relative min-h-screen overflow-hidden flex items-center justify-center bg-[linear-gradient(145deg,#064e3b,#047857_55%,#052e2b)] px-6">
      <div className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 rounded-full border-[48px] border-white/[0.035]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.10]" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.18) 1px, transparent 1px), linear-gradient(90deg,rgba(255,255,255,.18) 1px, transparent 1px)', backgroundSize: '36px 36px' }} />

      <section className="relative w-full max-w-sm rounded-[28px] border border-white/70 bg-white/95 px-8 py-10 text-center shadow-[0_24px_70px_rgba(2,44,34,0.28)] backdrop-blur-xl" role="status" aria-live="polite">
        <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
          <span className="absolute inset-0 rounded-full border-[3px] border-emerald-100 border-t-emerald-600 animate-spin" />
          <span className="absolute inset-3 rounded-full border border-emerald-200/70" />
          <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-700 shadow-lg shadow-emerald-700/20">
            <img src="/images/logo_branca_pratica_vetorizada.png" alt="" aria-hidden="true" className="h-10 w-10 object-contain animate-pulse" />
          </div>
        </div>

        <h1 className="mt-6 text-xl font-bold text-slate-900">Autenticando no pratiCA</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">Validando sua conta institucional e preparando sua área.</p>

        <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-emerald-100">
          <div className="h-full w-1/3 rounded-full bg-emerald-600 animate-[auth-progress_1.6s_ease-in-out_infinite]" />
        </div>

        <div className="mt-4 flex items-center justify-center gap-1.5" aria-hidden="true">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:-300ms]" />
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:-150ms]" />
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce" />
        </div>
      </section>
    </main>
  );
}
