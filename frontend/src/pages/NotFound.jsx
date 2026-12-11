import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { lerUsuarioLocal } from "../services/api";
import { resolveRoleFromUser } from "../theme/roles";

const FALLBACK_ANIMAL = {
  nome: "Amigo dos estudantes",
  nome_usuario: "Equipe pratiCA",
  imagem_url:
    "https://images.unsplash.com/photo-1537151608804-ea6d152a5598?auto=format&fit=crop&w=900&q=85",
};

function resolverImagem(url) {
  if (!url) return null;
  if (url.startsWith("http")) return url;
  if (import.meta.env.VITE_API_URL) {
    const base = import.meta.env.VITE_API_URL.replace(/\/api$/, "");
    return `${base}${url}`;
  }
  return url;
}

export default function NotFound() {
  const [animais, setAnimais] = useState([]);
  const [animal, setAnimal] = useState(FALLBACK_ANIMAL);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [nomeUsuario, setNomeUsuario] = useState("");
  const [nomeAnimal, setNomeAnimal] = useState("");
  const [foto, setFoto] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const formularioRef = useRef(null);

  useEffect(() => {
    fetch("/api/pets/")
      .then((response) => (response.ok ? response.json() : []))
      .then((dados) => {
        if (!Array.isArray(dados) || dados.length === 0) return;
        const aprovados = dados
          .map((item) => ({
            nome: item.nome,
            nome_usuario: item.nome_usuario,
            imagem_url: resolverImagem(item.imagem_url),
          }))
          .filter((item) => item.imagem_url);
        if (aprovados.length === 0) return;
        setAnimais(aprovados);
        setAnimal(aprovados[Math.floor(Math.random() * aprovados.length)]);
      })
      .catch(() => {});
  }, []);

  const trocarAnimal = () => {
    if (animais.length < 2) return;
    setAnimal((atual) => {
      const outros = animais.filter(
        (item) => item.imagem_url !== atual.imagem_url,
      );
      return outros[Math.floor(Math.random() * outros.length)] || atual;
    });
  };

  const enviarFoto = async (event) => {
    event.preventDefault();
    if (!nomeUsuario.trim() || !nomeAnimal.trim() || !foto) {
      setMensagem("Preencha seu nome, o nome do animal e selecione uma foto.");
      return;
    }

    const formData = new FormData();
    formData.append("nome_usuario", nomeUsuario.trim());
    formData.append("nome", nomeAnimal.trim());
    formData.append("foto", foto);

    setEnviando(true);
    setMensagem("");
    try {
      const response = await fetch("/api/pets/", {
        method: "POST",
        body: formData,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.detail || "Não foi possível enviar a foto.");
      setNomeUsuario("");
      setNomeAnimal("");
      setFoto(null);
      setMensagem(
        "Foto enviada! Ela aparecerá na página após aprovação do administrador.",
      );
    } catch (error) {
      setMensagem(error.message || "Não foi possível enviar a foto.");
    } finally {
      setEnviando(false);
    }
  };

  const pixUrl =
    import.meta.env.VITE_ANIMAL_PIX_URL || "https://www.ifrn.edu.br";
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=130x130&margin=8&data=${encodeURIComponent(pixUrl)}`;

  const usuario = lerUsuarioLocal();
  const role = resolveRoleFromUser(usuario);
  const destinoInicio = usuario
    ? {
        admin: "/admin",
        mediador: "/mediador",
        professor: "/professor",
        aluno: "/",
      }[role] || "/"
    : "/login";

  useEffect(() => {
    if (!mostrarFormulario) return;

    const frame = window.requestAnimationFrame(() => {
      formularioRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [mostrarFormulario]);

  return (
    <main className="relative min-h-screen overflow-hidden px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="pointer-events-none absolute -left-24 top-20 h-72 w-72 rounded-full bg-emerald-200/35 blur-3xl" />
      <div className="pointer-events-none absolute right-[-5rem] bottom-[-6rem] h-96 w-96 rounded-full bg-teal-200/30 blur-3xl" />

      <div className="relative mx-auto max-w-6xl">
        <div className="mb-5 flex items-center justify-between">
          <Link
            to={destinoInicio}
            className="inline-flex items-center gap-3 rounded-2xl border border-white/70 bg-white/85 px-3 py-2 shadow-sm backdrop-blur"
          >
            <img
              src="/images/pratiCA_logo_vetorizada (1).png"
              alt="pratiCA"
              className="h-9 w-9 object-contain"
            />
            <span className="font-bold text-slate-800">pratiCA</span>
          </Link>
          <button
            type="button"
            onClick={() => setMostrarFormulario((valor) => !valor)}
            className="rounded-full border border-emerald-200 bg-white/80 px-4 py-2 text-xs font-bold text-emerald-800 shadow-sm backdrop-blur hover:bg-emerald-50"
          >
            Enviar foto
          </button>
        </div>

        <section className="overflow-hidden rounded-[28px] border border-white/80 bg-white/90 shadow-[0_24px_70px_rgba(15,23,42,0.12)] backdrop-blur-sm">
          <div className="grid lg:grid-cols-[1.02fr_0.98fr]">
            <button
              type="button"
              onClick={trocarAnimal}
              className="relative min-h-[310px] overflow-hidden bg-emerald-100 text-left sm:min-h-[420px] lg:min-h-[600px]"
              title={animais.length > 1 ? "Mostrar outro animal" : undefined}
            >
              <img
                src={animal.imagem_url}
                alt={animal.nome}
                className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.02]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/50 via-transparent to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-3">
                <div className="rounded-2xl border border-white/25 bg-slate-950/40 px-4 py-3 text-white backdrop-blur-md">
                  <p className="text-lg font-bold">{animal.nome}</p>
                  <p className="mt-0.5 text-xs text-white/80">
                    Foto enviada por: {animal.nome_usuario}
                  </p>
                </div>
                {animais.length > 1 && (
                  <span className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 shadow-sm">
                    Trocar animal
                  </span>
                )}
              </div>
            </button>

            <div className="flex flex-col justify-center p-6 sm:p-10 lg:p-12">
              <div className="mb-5 flex items-center gap-4">
                <span className="text-7xl font-black tracking-tight text-emerald-700 sm:text-8xl">
                  404
                </span>
                <span className="h-16 w-px bg-emerald-200" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
                    Página não encontrada
                  </p>
                  <h1 className="mt-1 text-2xl font-bold leading-tight text-slate-900 sm:text-3xl">
                    Você se perdeu um pouco.
                  </h1>
                </div>
              </div>

              <p className="max-w-xl text-sm leading-7 text-slate-600 sm:text-base">
                Esta página não existe, mas{" "}
                <strong className="text-emerald-800">{animal.nome}</strong> está
                aqui para alegrar a próxima tentativa.
              </p>

              <div className="my-7 grid gap-4 rounded-2xl border border-emerald-100 bg-emerald-50/80 p-5 sm:grid-cols-[auto_1fr] sm:items-center">
                <img
                  src={qrUrl}
                  alt="QR Code da campanha animal"
                  className="mx-auto h-[130px] w-[130px] rounded-xl bg-white p-2 shadow-sm"
                />
                <div>
                  <h2 className="font-bold text-emerald-900">
                    Ajude os animais do campus
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-emerald-800/75">
                    Escaneie o QR Code para apoiar a campanha de ração, abrigo e
                    cuidados veterinários.
                  </p>
                  <p className="mt-2 text-[11px] text-emerald-700/70">
                    O QR exibido é configurável pela instituição.
                  </p>
                </div>
              </div>

              <Link
                to={destinoInicio}
                className="inline-flex w-full items-center justify-center rounded-xl bg-slate-900 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-slate-900/10 transition-all hover:-translate-y-0.5 hover:bg-slate-800"
              >
                Voltar ao início
              </Link>
            </div>
          </div>
        </section>

        {mostrarFormulario && (
          <section
            ref={formularioRef}
            className="mt-5 scroll-mt-5 rounded-[24px] border border-white/80 bg-white/95 p-5 shadow-xl backdrop-blur-sm sm:p-8"
          >
            <div className="mb-5">
              <h2 className="text-xl font-bold text-slate-900">
                Enviar um animal da campanha
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Informe seus dados e envie uma foto. O administrador precisa
                aprovar antes dela aparecer na página.
              </p>
            </div>
            <form onSubmit={enviarFoto} className="grid gap-4 md:grid-cols-2">
              <input
                value={nomeUsuario}
                onChange={(event) => setNomeUsuario(event.target.value)}
                placeholder="Seu nome"
                className="rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
              <input
                value={nomeAnimal}
                onChange={(event) => setNomeAnimal(event.target.value)}
                placeholder="Nome do animal"
                className="rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
              <label className="md:col-span-2">
                <span className="mb-2 block text-xs font-bold text-slate-600">
                  Foto do animal — JPG, PNG ou WEBP, até 5 MB
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => setFoto(event.target.files?.[0] || null)}
                  className="block w-full text-sm text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-700 file:px-4 file:py-2.5 file:text-sm file:font-bold file:text-white hover:file:bg-emerald-800"
                />
              </label>
              {mensagem && (
                <p className="md:col-span-2 text-sm font-medium text-emerald-800">
                  {mensagem}
                </p>
              )}
              <button
                type="submit"
                disabled={enviando}
                className="md:col-span-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
              >
                {enviando ? "Enviando..." : "Enviar para aprovação"}
              </button>
            </form>
          </section>
        )}
      </div>
    </main>
  );
}
