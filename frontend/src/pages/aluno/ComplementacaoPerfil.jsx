import { useEffect, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faUpload } from "@fortawesome/free-solid-svg-icons";
import { useNavigate } from "react-router-dom";
import { completarPerfil, lerUsuarioLocal } from "../../services/api";
import { useToast } from "../../context/ToastContext";

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@escolar\.ifrn\.edu\.br$/;

// Espelha CURSOS_TURMAS do backend — cursos e seus códigos de turma
const CURSOS_TURMAS = [
  {
    id: "informatica_internet",
    nome: "Informática para Internet",
    codigos: ["1M", "2M", "1V", "2V"],
  },
  { id: "eletrotecnica", nome: "Eletrotécnica", codigos: ["1M", "1V"] },
  { id: "vestuario", nome: "Vestuário", codigos: ["1M", "1V"] },
  { id: "textil", nome: "Têxtil", codigos: ["1M", "1V"] },
];

const TURNO_LABEL = { M: "Matutino", V: "Vespertino" };

function anoIngressoDaMatricula(matricula) {
  if (!matricula || matricula.length < 4) return null;
  const ano = parseInt(matricula.slice(0, 4), 10);
  return isNaN(ano) ? null : ano;
}

export default function ComplementacaoPerfil() {
  const navigate = useNavigate();
  const toast = useToast();

  const [usuario, setUsuario] = useState(null);
  const [email, setEmail] = useState("");
  const [turmaId, setTurmaId] = useState("");
  const [mostrarTodosTurnos, setMostrarTodosTurnos] = useState(false);
  const [isTai, setIsTai] = useState(false);
  const [tipoNecessidade, setTipoNecessidade] = useState("");
  const [laudo, setLaudo] = useState(null);
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const parsed = lerUsuarioLocal(null);
    if (!parsed) {
      navigate("/login", { replace: true });
      return;
    }
    if (parsed.perfil_completo) {
      navigate("/", { replace: true });
      return;
    }
    setUsuario(parsed);
    setEmail(
      parsed.email?.endsWith("@escolar.ifrn.edu.br") ? parsed.email : "",
    );
  }, [navigate]);

  const anoIngresso = useMemo(
    () => (usuario ? anoIngressoDaMatricula(usuario.matricula) : null),
    [usuario],
  );

  // Gera todas as turmas a exibir: { id, label, turno }
  const todasTurmas = useMemo(() => {
    if (!anoIngresso) return [];
    return CURSOS_TURMAS.flatMap((curso) =>
      curso.codigos.map((cod) => {
        const turnoLetra = cod.slice(-1);
        return {
          id: `${curso.id}_${anoIngresso}_${cod}`,
          label: `${curso.nome} ${anoIngresso}.1 ${cod}`,
          turno: turnoLetra,
          turnoLabel: TURNO_LABEL[turnoLetra] || turnoLetra,
          cod,
          cursoNome: curso.nome,
        };
      }),
    );
  }, [anoIngresso]);

  // Agrupa por turno para exibição
  const turmasPorTurno = useMemo(() => {
    const grupos = {};
    for (const t of todasTurmas) {
      if (!grupos[t.turno]) grupos[t.turno] = []; // se nao existir a chave de turno, cria e sem {M: [id: ]}
      grupos[t.turno].push(t);
    }
    return grupos;
  }, [todasTurmas]);

  function handleLaudoChange(e) {
    const file = e.target.files?.[0];
    if (file) setLaudo(file);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErro("");

    if (!EMAIL_REGEX.test(email.trim().toLowerCase())) {
      setErro("Use um e-mail terminado em @escolar.ifrn.edu.br");
      return;
    }
    if (!turmaId) {
      setErro("Selecione sua turma.");
      return;
    }
    if (isTai && !tipoNecessidade) {
      setErro("Selecione o tipo de necessidade educacional específica.");
      return;
    }
    if (isTai && !laudo) {
      setErro("Anexe o laudo médico ou comprovante para solicitar validação PNEE.");
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("email", email.trim().toLowerCase());
      formData.append("turma_id", turmaId);
      formData.append("necessidades_especiais", isTai ? "true" : "false");
      if (isTai && tipoNecessidade)
        formData.append("tipo_necessidade", tipoNecessidade);
      if (usuario.foto) formData.append("foto", usuario.foto);
      if (isTai && laudo) formData.append("laudo", laudo);

      await completarPerfil(usuario.matricula, formData);
      localStorage.setItem(
        "suap_token_expiry",
        String(Date.now() + 24 * 60 * 60 * 1000),
      );
      toast.success(
        isTai
          ? "Perfil salvo! Seu laudo foi enviado para análise do Mediador/Administrador."
          : "Cadastro concluído com sucesso!",
      );
      navigate("/", { replace: true });
    } catch (err) {
      // Se o usuário não foi encontrado no banco, a sessão do SUAP está desatualizada
      if (
        err.message?.includes("não encontrado") ||
        err.message?.includes("not found")
      ) {
        localStorage.removeItem("usuario");
        localStorage.removeItem("suap_user");
        localStorage.removeItem("suap_access_token");
        localStorage.removeItem("suap_token_expiry");
        navigate("/login", { replace: true });
        return;
      }
      setErro(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (!usuario) return null;

  const urlFoto = usuario.foto
    ? usuario.foto.startsWith("http")
      ? usuario.foto
      : `https://suap.ifrn.edu.br${usuario.foto}`
    : null;

  const turmaSelecionada = todasTurmas.find((t) => t.id === turmaId) || null;
  const turnoAlunoAtual = anoIngresso % 2 === 0 ? "V" : "M"; // Determina o turno do aluno com base no ano de ingresso'

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-lg border border-gray-100 p-8">
        {/* Cabeçalho */}
        <div className="flex items-center gap-4 mb-6">
          {urlFoto ? (
            <img
              src={urlFoto}
              alt={usuario.nome}
              className="w-16 h-16 rounded-full object-cover border-2 border-emerald-100"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-emerald-700 flex items-center justify-center text-white text-xl font-bold">
              {usuario.nome?.charAt(0) || "A"}
            </div>
          )}
          <div>
            <h1 className="text-xl font-bold text-gray-900">
              Complementação de Perfil
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Olá, <strong>{usuario.nome}</strong> (
              {usuario.tipo_vinculo || "Aluno"}) — complete suas informações
              acadêmicas para acessar a plataforma.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Email */}
          <div>
            <label className="block text-sm font-semibold text-gray-800 mb-1.5">
              Email Escolar / Institucional{" "}
              <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="exemplo@escolar.ifrn.edu.br"
              className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
              required
            />
            <p className="text-xs text-gray-400 mt-1">
              Somente e-mails @escolar.ifrn.edu.br são aceitos.
            </p>
          </div>

          {/* Turma */}
          <div>
            <label className="block text-sm font-semibold text-gray-800 mb-1">
              Turma <span className="text-red-500">*</span>
            </label>
            <p className="text-xs text-gray-400 mb-3">
              Selecione a turma em que você está matriculado. O ano (
              {anoIngresso}) foi identificado automaticamente pela sua
              matrícula.
            </p>

            {todasTurmas.length > 0 && (
              <div className="mb-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {mostrarTodosTurnos
                      ? "Todas as turmas disponíveis"
                      : `Turno sugerido: ${TURNO_LABEL[turnoAlunoAtual] || turnoAlunoAtual}`}
                  </p>
                  <button
                    type="button"
                    onClick={() => setMostrarTodosTurnos((v) => !v)}
                    className="text-xs text-emerald-700 hover:underline font-medium"
                  >
                    {mostrarTodosTurnos ? "Ver apenas turno sugerido" : "Ver todos os turnos"}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={turmaId}
                    onChange={(e) => setTurmaId(e.target.value)}
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                  >
                    <option value="">Selecione a turma</option>
                    {(mostrarTodosTurnos || !turmasPorTurno[turnoAlunoAtual]
                      ? todasTurmas
                      : turmasPorTurno[turnoAlunoAtual]
                    ).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Confirmação */}
            {turmaSelecionada && (
              <div className="mt-3 flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">
                <FontAwesomeIcon
                  icon={faCheck}
                  className="w-4 h-4 text-emerald-600 shrink-0"
                />
                <span className="text-sm text-emerald-800">
                  Turma selecionada: <strong>{turmaSelecionada.label}</strong>
                </span>
              </div>
            )}
          </div>

          {/* PNEE / TAI */}
          <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isTai}
                onChange={(e) => setIsTai(e.target.checked)}
                className="mt-0.5 w-4 h-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500"
              />
              <div>
                <span className="text-sm font-semibold text-emerald-900">
                  Sou PNEE (Pessoa com Necessidade Educacional Específica)
                </span>
                <p className="text-xs text-emerald-700 mt-1 leading-relaxed">
                  Marque esta opção se você possui necessidade educacional
                  específica e necessita de atendimento TAI. Sua solicitação e laudo
                  serão analisados pelo Mediador ou Administrador. Enquanto aguarda,
                  você acessa a plataforma como aluno regular; após a aprovação, a
                  opção de solicitar atendimentos TAI será liberada no seu menu.
                </p>
              </div>
            </label>

            {isTai && (
              <div className="space-y-4 pt-1">
                {/* Tipo de necessidade */}
                <div>
                  <label className="block text-xs font-semibold text-emerald-800 uppercase tracking-wide mb-2">
                    Tipo de Necessidade <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {[
                      {
                        id: "Libras",
                        label: "Surdez / Deficiência Auditiva",
                        desc: "Intérprete de Libras",
                      },
                      {
                        id: "Braille",
                        label: "Cegueira / Deficiência Visual",
                        desc: "Apoio Braille / Audiodescrição",
                      },
                      {
                        id: "Mobilidade",
                        label: "Deficiência Física / Mobilidade",
                        desc: "Acessibilidade e apoio motor",
                      },
                      {
                        id: "TDA/TDAH",
                        label: "TDA / TDAH",
                        desc: "Transtorno de atenção e hiperatividade",
                      },
                      {
                        id: "TEA",
                        label: "Autismo (TEA)",
                        desc: "Transtorno do Espectro Autista",
                      },
                      {
                        id: "Dislexia",
                        label: "Dislexia / Dislalia",
                        desc: "Transtornos de linguagem e aprendizagem",
                      },
                      {
                        id: "Transtornos Específicos",
                        label: "Outros Transtornos",
                        desc: "Outros transtornos específicos de aprendizagem",
                      },
                      {
                        id: "Outro",
                        label: "Outro",
                        desc: "Descreva no laudo ou observe com o mediador",
                      },
                    ].map((tipo) => (
                      <label
                        key={tipo.id}
                        className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-all ${
                          tipoNecessidade === tipo.id
                            ? "border-emerald-500 bg-emerald-100/50 ring-1 ring-emerald-400"
                            : "border-emerald-200 bg-white hover:border-emerald-300"
                        }`}
                      >
                        <input
                          type="radio"
                          name="tipoNecessidade"
                          value={tipo.id}
                          checked={tipoNecessidade === tipo.id}
                          onChange={() => setTipoNecessidade(tipo.id)}
                          className="mt-0.5 w-3.5 h-3.5 text-emerald-600"
                          required={isTai}
                        />
                        <div>
                          <p className="text-xs font-semibold text-emerald-900">
                            {tipo.label}
                          </p>
                          <p className="text-[11px] text-emerald-700">
                            {tipo.desc}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Laudo */}
                <div>
                  <p className="text-xs font-semibold text-emerald-800 uppercase tracking-wide mb-2">
                    Anexar laudo médico ou comprovante (PDF ou imagem){" "}
                    <span className="text-red-500">*</span>
                  </p>
                  <label className="flex flex-col items-center justify-center w-full h-28 border-2 border-dashed border-emerald-300 rounded-xl cursor-pointer bg-white hover:bg-emerald-50/50 transition-colors">
                    <FontAwesomeIcon
                      icon={faUpload}
                      className="w-8 h-8 text-emerald-500 mb-1"
                    />
                    <span className="text-xs text-emerald-700 text-center px-4">
                      {laudo
                        ? laudo.name
                        : "Clique para selecionar ou arraste o laudo. PDF, PNG ou JPG."}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      className="hidden"
                      onChange={handleLaudoChange}
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          {!isTai && (
            <div className="bg-amber-50 border border-amber-100 rounded-xl p-3 text-xs text-amber-800">
              Apenas alunos PNEE com atendimento TAI podem solicitar Centros de
              Aprendizagem (CA). Você poderá acessar a plataforma normalmente,
              mas a solicitação de CA ficará indisponível.
            </div>
          )}

          {erro && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-4 py-2">
              {erro}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            {loading ? "Salvando..." : "Concluir Cadastro e Acessar →"}
          </button>
        </form>
      </div>
    </div>
  );
}
