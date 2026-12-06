import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  buscarPerfilProfessor,
  cadastrarAtendimentoProfessor,
} from '../../services/professor/agendamento';
import { buscarHorariosProfessor } from '../../services/professor/horarios';
import { buscarSalasDisponiveis, lerUsuarioLocal } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import {
  getEventoDoDia,
  isFeriadoOuRecesso,
  isFimDeSemana,
} from '../../data/calendarioAcademico';
import PageShell from '../ui/PageShell';
import PageHeader from '../ui/PageHeader';

function hojeISO() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().split('T')[0];
}

const TIPOS = ['TAL', 'TAI'];
const MODALIDADES = ['Presencial', 'Remoto'];

const inputClass =
  'w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm text-gray-700 bg-white ' +
  'focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500';

function Opcoes({ valorAtual, valores, onSelect }) {
  return (
    <div className="flex gap-3">
      {valores.map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => onSelect(v)}
          className={`flex-1 px-4 py-2.5 rounded-lg border text-sm font-medium transition-all ${
            valorAtual === v
              ? 'border-blue-600 bg-blue-50 text-blue-800 ring-1 ring-blue-600'
              : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
          }`}
        >
          {v}
        </button>
      ))}
    </div>
  );
}

export default function NovoAtendimento() {
  const navigate = useNavigate();
  const toast = useToast();

  const usuario = lerUsuarioLocal(null);

  const [disciplinas, setDisciplinas] = useState([]);
  const [horarios, setHorarios] = useState([]);
  const [salasDisponiveis, setSalasDisponiveis] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  const [form, setForm] = useState({
    assunto: '',
    disciplina: '',
    data_atendimento: '',
    tipo_atendimento: 'TAL',
    modalidade: 'Presencial',
    link_ca_online: '',
    sala: '',
    horario_inicio: '',
    horario_termino: '',
  });

  useEffect(() => {
    if (!usuario?.matricula) return;
    buscarPerfilProfessor(usuario.matricula)
      .then((perfil) => setDisciplinas(perfil.disciplinas ?? []))
      .catch(() => setDisciplinas([]));
    buscarHorariosProfessor(usuario.matricula)
      .then((lista) => setHorarios(Array.isArray(lista) ? lista.filter((h) => h.ativo) : []))
      .catch(() => setHorarios([]));
    buscarSalasDisponiveis()
      .then((lista) => setSalasDisponiveis(Array.isArray(lista) ? lista : []))
      .catch(() => setSalasDisponiveis([]));
  }, [usuario?.matricula]);

  const aplicarHorario = (id) => {
    const h = horarios.find((item) => String(item.id) === String(id));
    if (!h) return;
    setForm((f) => ({
      ...f,
      sala: h.local ?? f.sala,
      horario_inicio: (h.hora_inicio || '').slice(0, 5) || f.horario_inicio,
      horario_termino: (h.hora_fim || '').slice(0, 5) || f.horario_termino,
      modalidade: MODALIDADES.includes(h.modalidade) ? h.modalidade : f.modalidade,
    }));
  };

  const atualizar = (campo) => (e) =>
    setForm((f) => ({ ...f, [campo]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setErro('');

    if (!usuario?.matricula) {
      setErro('Matrícula do professor não encontrada.');
      return;
    }

    if (form.data_atendimento && isFimDeSemana(form.data_atendimento)) {
      setErro('Não é permitido criar atendimento aos sábados ou domingos.');
      return;
    }
    if (form.data_atendimento && isFeriadoOuRecesso(form.data_atendimento)) {
      const ev = getEventoDoDia(form.data_atendimento);
      setErro(
        `Não é permitido criar atendimento em feriado ou recesso${ev?.descricao ? ` (${ev.descricao})` : ''}.`
      );
      return;
    }

    setEnviando(true);
    try {
      await cadastrarAtendimentoProfessor({
        professor_matricula: usuario.matricula,
        disciplina: form.disciplina,
        data_atendimento: form.data_atendimento,
        tipo_atendimento: form.tipo_atendimento,
        modalidade: form.modalidade,
        link_ca_online: form.link_ca_online.trim() || null,
        assunto: form.assunto.trim(),
        sala: form.sala.trim() || null,
        horario_inicio: form.horario_inicio || null,
        horario_termino: form.horario_termino || null,
      });
      toast.success('Atendimento criado e publicado com sucesso!');
      navigate('/professor/atendimentos');
    } catch (err) {
      setErro(err.message);
      toast.error(err.message || 'Erro ao criar atendimento.');
    } finally {
      setEnviando(false);
    }
  }

  const formularioValido =
    form.assunto.trim() &&
    form.disciplina &&
    form.data_atendimento;

  return (
    <PageShell>
      <PageHeader
        role="professor"
        badge="Novo"
        title="Novo Atendimento"
        subtitle="Cadastre um atendimento do Centro de Aprendizagem (CA/TAL) vinculado a uma disciplina."
      />

      <div className="max-w-3xl mx-auto">
        <div className="bg-white rounded-2xl border border-gray-100 p-6 sm:p-8 shadow-sm">
          <form className="space-y-6" onSubmit={handleSubmit}>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Assunto <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                maxLength={250}
                value={form.assunto}
                onChange={atualizar('assunto')}
                placeholder="Ex.: Revisão de funções do 1º grau"
                className={inputClass}
                required
              />
              <p className="text-xs text-gray-400 mt-1 text-right">
                {form.assunto.length}/250
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Disciplina <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.disciplina}
                  onChange={atualizar('disciplina')}
                  className={inputClass}
                  required
                >
                  <option value="">Selecione uma disciplina</option>
                  {disciplinas.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                {disciplinas.length === 0 && (
                  <p className="text-xs text-amber-600 mt-1">
                    Nenhuma disciplina vinculada ao seu perfil.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Data do atendimento <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  min={hojeISO()}
                  value={form.data_atendimento}
                  onChange={atualizar('data_atendimento')}
                  className={inputClass}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Tipo de atendimento
                </label>
                <Opcoes
                  valorAtual={form.tipo_atendimento}
                  valores={TIPOS}
                  onSelect={(v) => setForm((f) => ({ ...f, tipo_atendimento: v }))}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Modalidade
                </label>
                <Opcoes
                  valorAtual={form.modalidade}
                  valores={MODALIDADES}
                  onSelect={(v) => setForm((f) => ({ ...f, modalidade: v }))}
                />
              </div>
            </div>

            {horarios.length > 0 && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Usar um horário de atendimento cadastrado
                </label>
                <select
                  value=""
                  onChange={(e) => aplicarHorario(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Preencher sala e horário manualmente</option>
                  {horarios.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.dia_semana} · {h.hora_inicio} às {h.hora_fim} · {h.local}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-400 mt-1">
                  Selecione para preencher sala, horário e modalidade automaticamente.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Sala / Local
                </label>
                <input
                  type="text"
                  list="salas-cadastradas-list"
                  maxLength={100}
                  value={form.sala}
                  onChange={atualizar('sala')}
                  placeholder="Ex.: Sala 12 - Bloco B"
                  className={inputClass}
                />
                <datalist id="salas-cadastradas-list">
                  {salasDisponiveis.map((s) => (
                    <option key={s.id} value={s.nome} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Horário de início
                </label>
                <input
                  type="time"
                  value={form.horario_inicio}
                  onChange={atualizar('horario_inicio')}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Horário de término
                </label>
                <input
                  type="time"
                  value={form.horario_termino}
                  onChange={atualizar('horario_termino')}
                  className={inputClass}
                />
              </div>
            </div>
            <p className="text-xs text-gray-400 -mt-3">
              Sala e horário são opcionais, mas ajudam os alunos a encontrarem o
              local do atendimento.
            </p>

            {form.modalidade === 'Remoto' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Link do Centro de Aprendizagem Online
                </label>
                <input
                  type="url"
                  value={form.link_ca_online}
                  onChange={atualizar('link_ca_online')}
                  placeholder="Ex.: https://zoom.us/j/123456789 ou https://meet.google.com/..."
                  className={inputClass}
                />
                <p className="text-xs text-gray-500 mt-1">
                  Opcional - você pode adicionar o link depois, antes da reunião
                </p>
              </div>
            )}

            {erro && (
              <p className="text-red-600 bg-red-50 rounded-lg p-3 text-sm">{erro}</p>
            )}

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => navigate('/professor/atendimentos')}
                className="px-6 py-2.5 border border-gray-200 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!formularioValido || enviando}
                className="px-6 py-2.5 bg-emerald-700 text-white text-sm font-medium rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors shadow-sm"
              >
                {enviando ? 'Salvando...' : 'Criar Atendimento'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </PageShell>
  );
}
