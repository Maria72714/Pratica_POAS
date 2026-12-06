import { useEffect, useState } from 'react';
import PageShell from '../../components/ui/PageShell';
import PageHeader from '../../components/ui/PageHeader';
import { apiJson } from '../../services/httpClient';
import { fetchLaudosPnee, avaliarLaudoPnee, abrirLaudo } from '../../services/api';
import {
  buscarSolicitacoesPendentes,
  buscarSolicitacoesRecusadas,
  decidirSolicitacao,
  selarSolicitacao,
  removerSeloSolicitacao,
} from '../../services/aluno/solicitacao';
import { Settings, Users, DoorOpen, CheckCircle, X, FileText, ClipboardList, UserSearch, PawPrint } from 'lucide-react';
import Loading from '../../components/ui/Loading';
import ConfirmModal from '../../components/ui/ConfirmModal';
import { useToast } from '../../context/ToastContext';
import CardEstatisticas from '../../components/CardEstatisticas';

function formatarData(iso) {
  if (!iso) return '—';
  const [ano, mes, dia] = String(iso).split('T')[0].split('-');
  return `${dia}/${mes}/${ano}`;
}

export default function AdminDashboard() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState('mediadores');
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState('');

  // Mediadores
  const [mediadores, setMediadores] = useState([]);
  const [mediadoresAprovados, setMediadoresAprovados] = useState([]);
  const [modalConfirm, setModalConfirm] = useState(null);
  const [processandoModal, setProcessandoModal] = useState(false);

  // Turmas
  const [turmas, setTurmas] = useState([]);
  const [novasTurmas, setNovasTurmas] = useState({
    ano: new Date().getFullYear().toString(),
    turno: '',
    codigo: '',
  });

  // Salas
  const [salas, setSalas] = useState([]);
  const [novaSala, setNovaSala] = useState('');

  // Laudos PNEE
  const [laudos, setLaudos] = useState([]);
  const [filtroLaudo, setFiltroLaudo] = useState('todos');
  const [carregandoLaudos, setCarregandoLaudos] = useState(false);
  const [laudosCarregados, setLaudosCarregados] = useState(false);
  const [processandoLaudoId, setProcessandoLaudoId] = useState(null);
  const [abrindoLaudoId, setAbrindoLaudoId] = useState(null);

  // Solicitações TAI
  const [solicitacoes, setSolicitacoes] = useState([]);
  const [carregandoSolic, setCarregandoSolic] = useState(false);
  const [solicCarregadas, setSolicCarregadas] = useState(false);
  const [processandoSolicId, setProcessandoSolicId] = useState(null);
  const [filtroSolic, setFiltroSolic] = useState('todos');

  // Usuários
  const [usuarios, setUsuarios] = useState([]);
  const [carregandoUsuarios, setCarregandoUsuarios] = useState(false);
  const [usuariosCarregados, setUsuariosCarregados] = useState(false);
  const [buscaUsuario, setBuscaUsuario] = useState('');
  const [filtroRole, setFiltroRole] = useState('');

  // Fotos de animais da campanha 404
  const [pets, setPets] = useState([]);
  const [carregandoPets, setCarregandoPets] = useState(false);
  const [petsCarregados, setPetsCarregados] = useState(false);

  async function carregarDados() {
    setErro('');
    setLoading(true);
    try {
      const [
        resMed,
        resMedApr,
        resTurm,
        resSal,
        resLaudos,
        resPend,
        resRec,
        resPets,
      ] = await Promise.allSettled([
        apiJson('/admin/mediadores/pendentes'),
        apiJson('/admin/mediadores'),
        apiJson('/admin/turmas'),
        apiJson('/admin/salas'),
        fetchLaudosPnee(),
        buscarSolicitacoesPendentes(),
        buscarSolicitacoesRecusadas(),
        apiJson('/pets/admin'),
      ]);

      const errosPrincipais = [resMed, resMedApr, resTurm, resSal].filter(
        (r) => r.status === 'rejected',
      );
      if (errosPrincipais.length === 4) {
        throw errosPrincipais[0].reason;
      }

      setMediadores(
        resMed.status === 'fulfilled' && Array.isArray(resMed.value)
          ? resMed.value
          : [],
      );
      setMediadoresAprovados(
        resMedApr.status === 'fulfilled' && Array.isArray(resMedApr.value)
          ? resMedApr.value.filter((m) => m.aprovado)
          : [],
      );
      setTurmas(
        resTurm.status === 'fulfilled' ? resTurm.value?.turmas || [] : [],
      );
      setSalas(
        resSal.status === 'fulfilled' && Array.isArray(resSal.value)
          ? resSal.value
          : [],
      );

      if (resLaudos.status === 'fulfilled') {
        setLaudos(Array.isArray(resLaudos.value) ? resLaudos.value : []);
        setLaudosCarregados(true);
      }

      if (resPend.status === 'fulfilled' || resRec.status === 'fulfilled') {
        const normalizar = (arr, grupo) =>
          (Array.isArray(arr) ? arr : []).map((s) => ({ ...s, _grupo: grupo }));
        const pendentes = resPend.status === 'fulfilled' ? resPend.value : [];
        const recusadas = resRec.status === 'fulfilled' ? resRec.value : [];
        setSolicitacoes([
          ...normalizar(pendentes, 'pendentes'),
          ...normalizar(recusadas, 'recusadas'),
        ]);
        setSolicCarregadas(true);
      }

      if (resPets.status === 'fulfilled') {
        setPets(Array.isArray(resPets.value) ? resPets.value : []);
        setPetsCarregados(true);
      }
    } catch (e) {
      setErro(e.message || 'Erro ao carregar dados.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    carregarDados();
  }, []);

  // Carrega os dados das abas sob demanda (evita consultas desnecessárias).
  useEffect(() => {
    if (activeTab === 'laudos' && !laudosCarregados) carregarLaudos();
    if (activeTab === 'solicitacoes' && !solicCarregadas) carregarSolicitacoes();
    if (activeTab === 'usuarios' && !usuariosCarregados) carregarUsuarios();
    if (activeTab === 'pets' && !petsCarregados) carregarPets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // ========== MEDIADORES ==========

  function solicitarAprovacaoMediador(m) {
    setModalConfirm({
      tipo: 'aprovar_mediador',
      id: m.id,
      title: `Aprovar ${m.nome} como mediador?`,
      description:
        'O mediador passará a validar cadastros PNEE e poderá selar solicitações TAI.',
      confirmLabel: 'Aprovar mediador',
      variant: 'primary',
    });
  }

  function solicitarRejeicaoMediador(m) {
    setModalConfirm({
      tipo: 'rejeitar_mediador',
      id: m.id,
      title: `Rejeitar solicitação de ${m.nome}?`,
      description: 'O cadastro pendente deste mediador será removido da plataforma.',
      confirmLabel: 'Rejeitar e remover',
      variant: 'danger',
      showReason: true,
      requireReason: false,
      reasonLabel: 'Motivo da rejeição (opcional)',
      reasonPlaceholder: 'Ex.: Vínculo não identificado...',
    });
  }

  // ========== TURMAS ==========

  async function adicionarTurma(e) {
    e.preventDefault();
    if (!novasTurmas.turno || !novasTurmas.codigo) {
      setErro('Preencha todos os campos de turma.');
      return;
    }
    try {
      const criada = await apiJson('/admin/turmas', {
        method: 'POST',
        body: JSON.stringify(novasTurmas),
      });
      setTurmas((atual) => [...atual, criada]);
      setNovasTurmas({
        ano: new Date().getFullYear().toString(),
        turno: '',
        codigo: '',
      });
      toast.success('Turma cadastrada com sucesso!');
    } catch (err) {
      setErro(err.message);
      toast.error(err.message || 'Erro ao cadastrar turma.');
    }
  }

  function solicitarRemocaoTurma(t) {
    setModalConfirm({
      tipo: 'remover_turma',
      id: t.id,
      title: `Remover turma ${t.codigo || ''}?`,
      description: `Turma ${t.ano} • ${t.turno}. Essa ação não pode ser desfeita.`,
      confirmLabel: 'Sim, remover',
      variant: 'danger',
    });
  }

  // ========== SALAS ==========

  async function adicionarSala(e) {
    e.preventDefault();
    const nome = novaSala.trim();
    if (!nome) return;
    try {
      const criada = await apiJson('/admin/salas', {
        method: 'POST',
        body: JSON.stringify({ nome }),
      });
      setSalas((atual) => [...atual, criada].sort((a, b) => a.nome.localeCompare(b.nome)));
      setNovaSala('');
      toast.success(`Sala "${nome}" adicionada!`);
    } catch (err) {
      setErro(err.message);
      toast.error(err.message || 'Erro ao adicionar sala.');
    }
  }

  function solicitarRemocaoSala(s) {
    setModalConfirm({
      tipo: 'remover_sala',
      id: s.id,
      title: `Remover sala "${s.nome}"?`,
      description: 'Essa sala deixará de aparecer nas sugestões do sistema.',
      confirmLabel: 'Sim, remover',
      variant: 'danger',
    });
  }

  // ========== LAUDOS PNEE ==========

  async function carregarLaudos() {
    setCarregandoLaudos(true);
    try {
      const dados = await fetchLaudosPnee();
      setLaudos(Array.isArray(dados) ? dados : []);
    } catch (err) {
      setErro(err.message || 'Erro ao carregar laudos.');
    } finally {
      setCarregandoLaudos(false);
      setLaudosCarregados(true);
    }
  }

  async function visualizarLaudo(item) {
    try {
      setAbrindoLaudoId(item.aluno_id);
      await abrirLaudo(item.url_laudo);
    } catch (err) {
      toast.error(err.message || 'Não foi possível abrir o laudo anexado.');
    } finally {
      setAbrindoLaudoId(null);
    }
  }

  function solicitarAvaliacaoLaudo(item, aprovado) {
    setModalConfirm({
      tipo: 'avaliar_laudo',
      id: item.aluno_id,
      aprovado,
      title: aprovado
        ? `Aprovar PNEE de ${item.nome}?`
        : `Recusar PNEE de ${item.nome}?`,
      description: aprovado
        ? 'O aluno será notificado e terá a opção de solicitar atendimentos TAI liberada no menu.'
        : 'O aluno será notificado sobre a recusa e continuará como aluno regular.',
      confirmLabel: aprovado ? 'Aprovar PNEE' : 'Recusar PNEE',
      variant: aprovado ? 'slate' : 'danger',
      showReason: !aprovado,
      requireReason: !aprovado,
      reasonLabel: 'Motivo da recusa (enviado ao aluno)',
      reasonPlaceholder: 'Ex.: Laudo ilegível ou sem assinatura...',
    });
  }

  // ========== SOLICITAÇÕES TAI ==========

  async function carregarSolicitacoes() {
    setCarregandoSolic(true);
    try {
      const [pendentes, recusadas] = await Promise.all([
        buscarSolicitacoesPendentes(),
        buscarSolicitacoesRecusadas(),
      ]);
      const normalizar = (arr, grupo) =>
        (Array.isArray(arr) ? arr : []).map((s) => ({ ...s, _grupo: grupo }));
      setSolicitacoes([
        ...normalizar(pendentes, 'pendentes'),
        ...normalizar(recusadas, 'recusadas'),
      ]);
    } catch (err) {
      setErro(err.message || 'Erro ao carregar solicitações.');
    } finally {
      setCarregandoSolic(false);
      setSolicCarregadas(true);
    }
  }

  // O selo é atribuído a um mediador já aprovado (o admin apenas intermedia).
  function mediadorParaSelo() {
    return mediadoresAprovados[0]?.id ?? null;
  }

  async function handleSelar(id) {
    const medId = mediadorParaSelo();
    if (!medId) {
      toast.warning('Aprove pelo menos um mediador antes de conceder o selo.');
      return;
    }
    setProcessandoSolicId(id);
    setErro('');
    try {
      await selarSolicitacao(id, medId);
      await carregarSolicitacoes();
      toast.success(`Selo concedido à solicitação #${id}!`);
    } catch (err) {
      setErro(err.message || 'Erro ao conceder selo.');
      toast.error(err.message || 'Erro ao conceder selo.');
    } finally {
      setProcessandoSolicId(null);
    }
  }

  function solicitarSelo(s) {
    if (!mediadorParaSelo()) {
      toast.warning('Aprove pelo menos um mediador antes de conceder o selo.');
      return;
    }
    setModalConfirm({
      tipo: 'conceder_selo',
      id: s.id,
      title: `Conceder selo à solicitação #${s.id}?`,
      description:
        'O selo valida a solicitação TAI, liberando a etapa de aprovação. O aluno será notificado.',
      confirmLabel: 'Conceder selo',
      variant: 'primary',
    });
  }

  function solicitarRemoverSelo(s) {
    setModalConfirm({
      tipo: 'remover_selo',
      id: s.id,
      title: `Remover selo da solicitação #${s.id}?`,
      description: 'O aluno será notificado de que a validação foi removida.',
      confirmLabel: 'Remover selo',
      variant: 'danger',
      showReason: true,
      requireReason: false,
      reasonLabel: 'Motivo (opcional)',
    });
  }

  function solicitarDecidirSolic(s, status) {
    const aprovando = status === 'Aprovado';
    setModalConfirm({
      tipo: 'decidir_solic',
      id: s.id,
      status,
      title: aprovando
        ? `Aprovar solicitação #${s.id}?`
        : `Recusar solicitação #${s.id}?`,
      description: aprovando
        ? `Será criado um atendimento TAI para ${s.aluno?.nome || 'o aluno'} em ${s.disciplina_nome || ''}.`
        : `O aluno ${s.aluno?.nome || ''} será notificado sobre a recusa.`,
      confirmLabel: aprovando ? 'Aprovar' : 'Recusar',
      variant: aprovando ? 'slate' : 'danger',
      showReason: !aprovando,
      requireReason: !aprovando,
      reasonLabel: 'Motivo da recusa (enviado ao aluno)',
    });
  }

  async function executarAcaoModal(motivo) {
    if (!modalConfirm) return;
    setProcessandoModal(true);
    setErro('');
    try {
      if (modalConfirm.tipo === 'aprovar_mediador') {
        await apiJson(`/admin/mediadores/${modalConfirm.id}/aprovar`, {
          method: 'POST',
        });
        const med = mediadores.find((m) => m.id === modalConfirm.id);
        setMediadores((atual) => atual.filter((m) => m.id !== modalConfirm.id));
        if (med) {
          setMediadoresAprovados((atual) => [...atual, { ...med, aprovado: true }]);
        }
        toast.success('Mediador aprovado com sucesso!');
      } else if (modalConfirm.tipo === 'rejeitar_mediador') {
        await apiJson(`/admin/mediadores/${modalConfirm.id}/rejeitar`, {
          method: 'POST',
          body: JSON.stringify({ motivo: motivo || null }),
        });
        setMediadores((atual) => atual.filter((m) => m.id !== modalConfirm.id));
        toast.info('Solicitação de mediador rejeitada.');
      } else if (modalConfirm.tipo === 'remover_turma') {
        await apiJson(`/admin/turmas/${modalConfirm.id}`, { method: 'DELETE' });
        setTurmas((atual) => atual.filter((t) => t.id !== modalConfirm.id));
        toast.success('Turma removida.');
      } else if (modalConfirm.tipo === 'remover_sala') {
        await apiJson(`/admin/salas/${modalConfirm.id}`, { method: 'DELETE' });
        setSalas((atual) => atual.filter((s) => s.id !== modalConfirm.id));
        toast.success('Sala removida.');
      } else if (modalConfirm.tipo === 'avaliar_laudo') {
        setProcessandoLaudoId(modalConfirm.id);
        await avaliarLaudoPnee(modalConfirm.id, modalConfirm.aprovado, motivo || null);
        await carregarLaudos();
        toast.success(
          modalConfirm.aprovado
            ? 'Cadastro PNEE aprovado e aluno notificado!'
            : 'Cadastro PNEE recusado e aluno notificado.',
        );
      } else if (modalConfirm.tipo === 'conceder_selo') {
        setProcessandoSolicId(modalConfirm.id);
        await handleSelar(modalConfirm.id);
      } else if (modalConfirm.tipo === 'remover_selo') {
        setProcessandoSolicId(modalConfirm.id);
        await removerSeloSolicitacao(modalConfirm.id, motivo || null);
        await carregarSolicitacoes();
        toast.info('Selo removido da solicitação.');
      } else if (modalConfirm.tipo === 'decidir_solic') {
        setProcessandoSolicId(modalConfirm.id);
        await decidirSolicitacao(modalConfirm.id, {
          status: modalConfirm.status,
          motivo: motivo || null,
        });
        await carregarSolicitacoes();
        toast.success(
          modalConfirm.status === 'Aprovado'
            ? 'Solicitação aprovada e atendimento criado!'
            : 'Solicitação recusada.',
        );
      } else if (modalConfirm.tipo === 'rejeitar_pet') {
        await apiJson(`/pets/${modalConfirm.id}/rejeitar`, { method: 'PATCH' });
        setPets((lista) => lista.filter((item) => item.id !== modalConfirm.id));
        toast.success('Foto rejeitada e removida.');
      }
      setModalConfirm(null);
    } catch (err) {
      setErro(err.message || 'Erro ao executar ação.');
      toast.error(err.message || 'Erro ao executar ação.');
    } finally {
      setProcessandoModal(false);
      setProcessandoLaudoId(null);
      setProcessandoSolicId(null);
    }
  }

  // ========== USUÁRIOS ==========

  async function carregarUsuarios(overrides = {}) {
    const busca = overrides.busca ?? buscaUsuario;
    const role = overrides.role ?? filtroRole;
    setCarregandoUsuarios(true);
    try {
      const params = new URLSearchParams();
      if (busca.trim()) params.set('busca', busca.trim());
      if (role) params.set('role', role);
      const qs = params.toString();
      const data = await apiJson(`/admin/usuarios${qs ? `?${qs}` : ''}`);
      setUsuarios(Array.isArray(data.usuarios) ? data.usuarios : []);
    } catch (err) {
      setErro(err.message || 'Erro ao carregar usuários.');
    } finally {
      setCarregandoUsuarios(false);
      setUsuariosCarregados(true);
    }
  }

  // ========== ANIMAIS (PETS) ==========

  async function carregarPets() {
    setCarregandoPets(true);
    try {
      const data = await apiJson('/pets/admin');
      setPets(Array.isArray(data) ? data : []);
    } catch (err) {
      setErro(err.message || 'Erro ao carregar fotos dos animais.');
    } finally {
      setCarregandoPets(false);
      setPetsCarregados(true);
    }
  }

  async function aprovarPet(pet) {
    try {
      await apiJson(`/pets/${pet.id}/aprovar`, { method: 'PATCH' });
      setPets((lista) => lista.map((item) => item.id === pet.id ? { ...item, aprovado: true } : item));
      toast.success(`${pet.nome} foi aprovado na campanha.`);
    } catch (err) {
      toast.error(err.message || 'Não foi possível aprovar a foto.');
    }
  }

  function solicitarRejeicaoPet(pet) {
    setModalConfirm({
      tipo: 'rejeitar_pet',
      id: pet.id,
      title: pet.aprovado
        ? `Remover foto de ${pet.nome}?`
        : `Rejeitar foto de ${pet.nome}?`,
      description: `Enviada por ${pet.nome_usuario}. A foto será excluída permanentemente da campanha 404.`,
      confirmLabel: pet.aprovado ? 'Sim, remover' : 'Rejeitar foto',
      variant: 'danger',
    });
  }

  const pendentesPets = pets.filter((pet) => !pet.aprovado).length;
  const pendentesMediadores = mediadores.length;
  const pendentesLaudos = laudos.filter((l) => l.pnee_status === 'pending' || (!l.necessidades_especiais && l.pnee_status !== 'rejected')).length;
  const pendentesSolicitacoes = solicitacoes.filter((s) => s.status === 'Pendente' || s.status === 'pendente').length;

  const tabs = [
    { id: 'mediadores', label: 'Mediadores', icon: Users, badge: pendentesMediadores },
    { id: 'laudos', label: 'Laudos PNEE', icon: FileText, badge: pendentesLaudos },
    { id: 'solicitacoes', label: 'Solicitações TAI', icon: ClipboardList, badge: pendentesSolicitacoes },
    { id: 'usuarios', label: 'Usuários', icon: UserSearch, badge: 0 },
    { id: 'turmas', label: 'Turmas', icon: Settings, badge: 0 },
    { id: 'salas', label: 'Salas', icon: DoorOpen, badge: 0 },
    { id: 'pets', label: 'Campanha Animal', icon: PawPrint, badge: pendentesPets },
  ];

  return (
    <PageShell>
      <PageHeader
        role="admin"
        badge="Administração"
        title="Painel Administrativo"
        subtitle="Aprove mediadores, valide laudos PNEE, acompanhe solicitações TAI, consulte usuários e gerencie turmas e salas."
      />

      {erro && (
        <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm flex items-center justify-between">
          <span>{erro}</span>
          <button
            type="button"
            onClick={() => setErro('')}
            className="text-red-500 hover:text-red-700"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Resumo Operacional */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <CardEstatisticas
          role="admin"
          stat={{ label: "Mediadores pendentes", value: loading ? "—" : mediadores.length }}
          index={0}
        />
        <CardEstatisticas
          role="admin"
          stat={{ label: "Mediadores ativos", value: loading ? "—" : mediadoresAprovados.length }}
          index={1}
        />
        <CardEstatisticas
          role="admin"
          stat={{ label: "Turmas cadastradas", value: loading ? "—" : turmas.length }}
          index={2}
        />
        <CardEstatisticas
          role="admin"
          stat={{ label: "Salas cadastradas", value: loading ? "—" : salas.length }}
          index={3}
        />
      </div>

      {/* Tabs Navigation */}
      <div className="flex gap-1 p-1.5 bg-white/80 border border-slate-200 rounded-2xl shadow-sm overflow-x-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm border transition whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-slate-800 text-white border-slate-800 shadow-sm'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon size={18} />
              <span>{tab.label}</span>
              {tab.badge > 0 && (
                <span
                  className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold transition-colors ${
                    activeTab === tab.id
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-600 text-white'
                  }`}
                >
                  {tab.badge > 99 ? '99+' : tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {loading ? (
        <Loading
          texto="Carregando..."
          corTexto="text-slate-400"
          telaInteira
        />
      ) : (
        <div>
          {/* ========== MEDIADORES TAB ========== */}
          {activeTab === 'mediadores' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Pendentes */}
              <section className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
                <h3 className="text-lg font-bold text-slate-800 mb-1">Aguardando Aprovação</h3>
                <p className="text-sm text-slate-500 mb-4">{mediadores.length} solicitação(ões)</p>
                {mediadores.length === 0 ? (
                  <p className="text-sm text-slate-500 italic text-center py-10 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                    Nenhuma solicitação pendente.
                  </p>
                ) : (
                  <ul className="space-y-3 max-h-96 overflow-y-auto">
                    {mediadores.map((m) => (
                      <li key={m.id} className="border border-slate-100 rounded-lg p-3">
                        <p className="font-semibold text-slate-800">{m.nome}</p>
                        <p className="text-xs text-slate-500 mt-1">
                          {m.email} • {m.matricula}
                        </p>
                        <p className="text-xs text-slate-600 mt-1">
                          <strong>Tipo:</strong> {m.tipo}
                        </p>
                        <div className="flex gap-2 mt-3">
                          <button
                            onClick={() => solicitarAprovacaoMediador(m)}
                            className="flex-1 px-2 py-1.5 rounded bg-slate-700 text-white text-xs font-semibold hover:bg-slate-800 flex items-center justify-center gap-1"
                          >
                            <CheckCircle size={14} /> Aprovar
                          </button>
                          <button
                            onClick={() => solicitarRejeicaoMediador(m)}
                            className="flex-1 px-2 py-1.5 rounded bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                          >
                            Rejeitar
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Aprovados */}
              <section className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
                <h3 className="text-lg font-bold text-slate-800 mb-1">Mediadores Aprovados</h3>
                <p className="text-sm text-slate-500 mb-4">{mediadoresAprovados.length} aprovado(s)</p>
                {mediadoresAprovados.length === 0 ? (
                  <p className="text-sm text-slate-500 italic">Nenhum mediador aprovado.</p>
                ) : (
                  <ul className="space-y-2 max-h-96 overflow-y-auto">
                    {mediadoresAprovados.map((m) => (
                      <li key={m.id} className="border border-slate-100 rounded-lg p-3 text-sm">
                        <p className="font-semibold text-slate-800">{m.nome}</p>
                        <p className="text-xs text-slate-500">{m.email}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}

          {/* ========== TURMAS TAB ========== */}
          {activeTab === 'turmas' && (
            <section className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
              <h3 className="text-lg font-bold text-slate-800 mb-1">Gerenciar Turmas</h3>
              <p className="text-sm text-slate-500 mb-4">{turmas.length} cadastradas</p>

              <form onSubmit={adicionarTurma} className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-6">
                <input
                  type="number"
                  value={novasTurmas.ano}
                  onChange={(e) => setNovasTurmas({ ...novasTurmas, ano: e.target.value })}
                  placeholder="Ano"
                  className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
                <input
                  value={novasTurmas.turno}
                  onChange={(e) => setNovasTurmas({ ...novasTurmas, turno: e.target.value })}
                  placeholder="Turno (ex: Matutino)"
                  className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
                <input
                  value={novasTurmas.codigo}
                  onChange={(e) => setNovasTurmas({ ...novasTurmas, codigo: e.target.value })}
                  placeholder="Código (ex: 01)"
                  className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-800 text-white text-sm font-semibold hover:bg-slate-700"
                >
                  Adicionar
                </button>
              </form>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="text-left py-3 px-4 font-semibold text-slate-700">Código</th>
                      <th className="text-left py-3 px-4 font-semibold text-slate-700">Ano</th>
                      <th className="text-left py-3 px-4 font-semibold text-slate-700">Turno</th>
                      <th className="text-right py-3 px-4"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {turmas.map((t) => (
                      <tr key={t.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-3 px-4">{t.codigo}</td>
                        <td className="py-3 px-4">{t.ano}</td>
                        <td className="py-3 px-4">{t.turno}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => solicitarRemocaoTurma(t)}
                            className="text-red-600 hover:text-red-700 text-xs font-semibold"
                          >
                            Remover
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* ========== SALAS TAB ========== */}
          {activeTab === 'salas' && (
            <section className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
              <h3 className="text-lg font-bold text-slate-800 mb-1">Gerenciar Salas</h3>
              <p className="text-sm text-slate-500 mb-4">{salas.length} cadastradas</p>

              <form onSubmit={adicionarSala} className="flex gap-2 mb-6">
                <input
                  value={novaSala}
                  onChange={(e) => setNovaSala(e.target.value)}
                  placeholder="Nome da sala (ex: Sala 101)"
                  className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-800 text-white text-sm font-semibold hover:bg-slate-700"
                >
                  Adicionar
                </button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {salas.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 border border-slate-100 rounded-lg px-4 py-3"
                  >
                    <span className="font-medium text-slate-700">{s.nome}</span>
                    <button
                      type="button"
                      onClick={() => solicitarRemocaoSala(s)}
                      className="text-red-600 hover:text-red-700 text-xs font-semibold"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ========== LAUDOS PNEE TAB ========== */}
          {activeTab === 'laudos' && (
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-800">Validação de Laudos PNEE</h3>
                  <p className="text-sm text-slate-500">
                    {laudos.filter((l) => (l.status_pnee || (l.necessidades_especiais ? 'approved' : 'pending')) === 'pending').length} aguardando validação de {laudos.length} laudo(s)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={filtroLaudo}
                    onChange={(e) => setFiltroLaudo(e.target.value)}
                    className="border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-medium bg-white"
                  >
                    <option value="todos">Todos</option>
                    <option value="pending">Aguardando</option>
                    <option value="approved">Aprovados</option>
                    <option value="rejected">Recusados</option>
                  </select>
                  <button
                    type="button"
                    onClick={carregarLaudos}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                  >
                    Atualizar
                  </button>
                </div>
              </div>

              {carregandoLaudos ? (
                <Loading texto="Carregando laudos..." tamanho="sm" />
              ) : (() => {
                const visiveis = laudos.filter((l) => {
                  const st = l.status_pnee || (l.necessidades_especiais ? 'approved' : 'pending');
                  if (filtroLaudo === 'todos') return true;
                  if (filtroLaudo === 'approved') return l.necessidades_especiais;
                  return st === filtroLaudo;
                });
                if (visiveis.length === 0) {
                  return (
                    <p className="text-sm text-slate-500 italic bg-white border border-slate-200 rounded-xl p-6 text-center">
                      Nenhum laudo encontrado para este filtro.
                    </p>
                  );
                }
                return (
                <div className="space-y-4">
                  {visiveis.map((item) => {
                    const st = item.status_pnee || (item.necessidades_especiais ? 'approved' : 'pending');
                    const aprovado = Boolean(item.necessidades_especiais);
                    const recusado = st === 'rejected';
                    return (
                    <div key={item.aluno_id} className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <p className="font-bold text-slate-800">{item.nome}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Matrícula: {item.matricula} • Turma: {item.turma_nome} • Curso: {item.curso_nome}
                          </p>
                        </div>
                        <span
                          className={`self-start sm:self-auto px-3 py-1 rounded-full text-xs font-semibold ${
                            aprovado
                              ? 'bg-emerald-100 text-emerald-800'
                              : recusado
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {aprovado ? 'PNEE Aprovado' : recusado ? 'PNEE Recusado' : 'Aguardando Validação'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs mt-4">
                        <div className="bg-slate-50 border border-slate-100 rounded-lg p-3 space-y-1">
                          <span className="font-semibold text-slate-700 block">Dados e Necessidade</span>
                          <p className="text-slate-600">E-mail: {item.email || 'Não informado'}</p>
                          <p className="text-slate-600">
                            Tipo: <strong>{item.tipo_necessidade || 'Não especificado'}</strong>
                          </p>
                        </div>
                        <div className="bg-slate-50 border border-slate-100 rounded-lg p-3">
                          <span className="font-semibold text-slate-700 block mb-1">Comprovante / Laudo</span>
                          {item.url_laudo ? (
                            <button
                              type="button"
                              onClick={() => visualizarLaudo(item)}
                              disabled={abrindoLaudoId === item.aluno_id}
                              className="text-slate-800 font-semibold underline hover:text-slate-600 disabled:opacity-50"
                            >
                              {abrindoLaudoId === item.aluno_id
                                ? 'Abrindo laudo...'
                                : 'Visualizar laudo anexado'}
                            </button>
                          ) : (
                            <p className="text-slate-400 italic">Nenhum arquivo anexado pelo aluno.</p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-3 pt-4">
                        <button
                          type="button"
                          onClick={() => solicitarAvaliacaoLaudo(item, false)}
                          disabled={processandoLaudoId === item.aluno_id || recusado}
                          className="px-4 py-2 text-xs font-semibold rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          {recusado ? 'Recusado' : 'Recusar PNEE'}
                        </button>
                        <button
                          type="button"
                          onClick={() => solicitarAvaliacaoLaudo(item, true)}
                          disabled={processandoLaudoId === item.aluno_id || aprovado}
                          className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-800 text-white hover:bg-slate-700 disabled:opacity-50"
                        >
                          {aprovado ? 'Aprovado' : 'Aprovar PNEE'}
                        </button>
                      </div>
                    </div>
                    );
                  })}
                </div>
                );
              })()}
            </section>
          )}

          {/* ========== SOLICITAÇÕES TAI TAB ========== */}
          {activeTab === 'solicitacoes' && (
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-800">Solicitações TAI</h3>
                  <p className="text-sm text-slate-500">
                    Conceda o selo e aprove ou recuse as solicitações de atendimento inclusivo.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={filtroSolic}
                    onChange={(e) => setFiltroSolic(e.target.value)}
                    className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                  >
                    <option value="todos">Todas</option>
                    <option value="pendentes">Pendentes</option>
                    <option value="recusadas">Recusadas</option>
                  </select>
                  <button
                    type="button"
                    onClick={carregarSolicitacoes}
                    className="px-3 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                  >
                    Atualizar
                  </button>
                </div>
              </div>

              {carregandoSolic ? (
                <Loading texto="Carregando solicitações..." tamanho="sm" />
              ) : (
                (() => {
                  const visiveis = solicitacoes.filter(
                    (s) => filtroSolic === 'todos' || s._grupo === filtroSolic
                  );
                  if (visiveis.length === 0) {
                    return (
                      <p className="text-sm text-slate-500 italic bg-white border border-slate-200 rounded-xl p-6 text-center">
                        Nenhuma solicitação encontrada para este filtro.
                      </p>
                    );
                  }
                  return (
                    <div className="space-y-4">
                      {visiveis.map((s) => (
                        <div key={`${s._grupo}-${s.id}`} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
                            <div>
                              <p className="text-xs uppercase tracking-[0.12em] text-slate-500 font-semibold">
                                Solicitação #{s.id} • {s.status}
                              </p>
                              <p className="text-sm text-slate-700 mt-0.5">{s.tipo_suporte}</p>
                            </div>
                            {s.tem_selo ? (
                              <span className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 border border-emerald-300">
                                Validado com Selo PNEE
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
                                Aguardando Selo
                              </span>
                            )}
                          </div>

                          <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
                            <div className="space-y-3">
                              <div className="rounded-lg bg-slate-50 border border-slate-100 p-3">
                                <p className="text-[11px] uppercase tracking-[0.12em] text-slate-500 mb-2">Aluno PNEE</p>
                                <p className="font-semibold text-slate-800">{s.aluno?.nome || 'Aluno não identificado'}</p>
                                <p className="text-sm text-slate-600">{s.aluno?.email || 'E-mail não informado'}</p>
                                <p className="text-sm text-slate-600">Matrícula: {s.aluno?.matricula || '—'}</p>
                              </div>
                              <div className="rounded-lg bg-slate-50 border border-slate-100 p-3">
                                <p className="text-[11px] uppercase tracking-[0.12em] text-slate-500 mb-2">Solicitação</p>
                                <p className="font-semibold text-slate-800">{s.disciplina_nome || 'Disciplina não localizada'}</p>
                                <p className="text-sm text-slate-600">Tipo de suporte: {s.tipo_suporte}</p>
                                {s.data_preferencial && (
                                  <p className="text-sm text-slate-600 mt-1">
                                    Data solicitada: {formatarData(s.data_preferencial)}
                                  </p>
                                )}
                                {s.descricao && <p className="text-sm text-slate-600 mt-2">{s.descricao}</p>}
                              </div>
                            </div>

                            <div className="rounded-lg bg-slate-50 border border-slate-100 p-3">
                              <p className="text-[11px] uppercase tracking-[0.12em] text-slate-500 mb-3">
                                Professores vinculados à disciplina
                              </p>
                              {s.professores?.length ? (
                                <div className="space-y-2">
                                  {s.professores.map((prof) => (
                                    <div key={prof.id} className="rounded-lg border border-slate-200 bg-white p-2.5">
                                      <p className="font-semibold text-slate-800 text-xs">{prof.nome}</p>
                                      <p className="text-xs text-slate-500">{prof.email || 'E-mail não informado'}</p>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-sm text-slate-500">Nenhum professor vinculado identificado.</p>
                              )}
                            </div>
                          </div>

                          <div className="px-5 py-4 border-t border-slate-100 flex flex-wrap gap-2 justify-end">
                            {s.tem_selo ? (
                              <button
                                type="button"
                                onClick={() => solicitarRemoverSelo(s)}
                                disabled={processandoSolicId === s.id}
                                className="px-4 py-2 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 disabled:opacity-60"
                              >
                                Remover Selo
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => solicitarSelo(s)}
                                disabled={processandoSolicId === s.id}
                                className="px-4 py-2 rounded-lg bg-slate-700 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60"
                              >
                                Conceder Selo
                              </button>
                            )}
                            {s._grupo === 'pendentes' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => solicitarDecidirSolic(s, 'Recusado')}
                                  disabled={processandoSolicId === s.id}
                                  className="px-4 py-2 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 disabled:opacity-60"
                                >
                                  Recusar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => solicitarDecidirSolic(s, 'Aprovado')}
                                  disabled={processandoSolicId === s.id || !s.tem_selo}
                                  title={!s.tem_selo ? 'Conceda o selo primeiro antes de aprovar' : undefined}
                                  className="px-4 py-2 rounded-lg bg-slate-800 text-white text-xs font-semibold hover:bg-slate-700 disabled:opacity-60"
                                >
                                  {processandoSolicId === s.id ? 'Processando...' : 'Aprovar'}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()
              )}
            </section>
          )}

          {/* ========== USUÁRIOS TAB ========== */}
          {activeTab === 'usuarios' && (
            <section className="space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-800">Usuários</h3>
                <p className="text-sm text-slate-500">
                  Consulte alunos, professores e mediadores sincronizados com o SUAP.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  carregarUsuarios();
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  value={buscaUsuario}
                  onChange={(e) => setBuscaUsuario(e.target.value)}
                  placeholder="Buscar por nome, matrícula ou e-mail"
                  className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
                <select
                  value={filtroRole}
                  onChange={(e) => {
                    setFiltroRole(e.target.value);
                    carregarUsuarios({ role: e.target.value });
                  }}
                  className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  <option value="">Todos os papéis</option>
                  <option value="aluno">Alunos</option>
                  <option value="professor">Professores</option>
                  <option value="mediador">Mediadores</option>
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-800 text-white text-sm font-semibold hover:bg-slate-700"
                >
                  Buscar
                </button>
              </form>

              {carregandoUsuarios ? (
                <Loading texto="Carregando usuários..." tamanho="sm" />
              ) : usuarios.length === 0 ? (
                <p className="text-sm text-slate-500 italic bg-white border border-slate-200 rounded-xl p-6 text-center">
                  Nenhum usuário encontrado.
                </p>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className="text-left py-3 px-4 font-semibold text-slate-700">Nome</th>
                        <th className="text-left py-3 px-4 font-semibold text-slate-700">Matrícula</th>
                        <th className="text-left py-3 px-4 font-semibold text-slate-700">E-mail</th>
                        <th className="text-left py-3 px-4 font-semibold text-slate-700">Papel</th>
                        <th className="text-left py-3 px-4 font-semibold text-slate-700">Detalhes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {usuarios.map((u) => (
                        <tr key={u.id} className="border-b border-slate-100 hover:bg-slate-50">
                          <td className="py-3 px-4 text-slate-800 font-medium">{u.nome}</td>
                          <td className="py-3 px-4 text-slate-600">{u.matricula}</td>
                          <td className="py-3 px-4 text-slate-600">{u.email}</td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 capitalize">
                              {u.role}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500">
                            {u.role === 'aluno' && (
                              <>
                                {u.necessidades_especiais ? 'PNEE' : 'Sem PNEE'}
                                {' • '}
                                {u.perfil_completo ? 'Perfil completo' : 'Perfil incompleto'}
                              </>
                            )}
                            {u.role === 'mediador' && (
                              <>
                                {u.tipo}
                                {' • '}
                                {u.aprovado ? 'Aprovado' : 'Pendente'}
                              </>
                            )}
                            {(u.role !== 'aluno' && u.role !== 'mediador') && '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* ========== ANIMAIS (PETS) TAB ========== */}
          {activeTab === 'pets' && (
            <section className="space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-800">Fotos de Animais (PETS)</h3>
                <p className="text-sm text-slate-500">
                  Gerencie as fotos dos animais enviadas para aprovação na campanha 404.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={carregarPets}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-white text-sm font-semibold hover:bg-slate-700"
                >
                  {carregandoPets ? 'Carregando...' : 'Atualizar Lista'}
                </button>
              </div>

              {carregandoPets ? (
                <Loading texto="Carregando fotos dos animais..." tamanho="sm" />
              ) : pets.length === 0 ? (
                <p className="text-sm text-slate-500 italic bg-white border border-slate-200 rounded-xl p-6 text-center">
                  Nenhuma foto de animal encontrada.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {pets.map((pet) => (
                    <div
                      key={pet.id}
                      className="bg-white border border-slate-200 rounded-xl shadow-sm p-4 flex flex-col"
                    >
                      <div className="flex-1">
                        <img
                          src={
                            pet.imagem_url?.startsWith('http') || pet.imagem_url?.startsWith('/api')
                              ? pet.imagem_url
                              : `/api${pet.imagem_url}`
                          }
                          alt={pet.nome}
                          className="w-full h-32 object-cover rounded-lg mb-3"
                        />
                        <h4 className="text-sm font-semibold text-slate-800">{pet.nome}</h4>
                        <p className="text-xs text-slate-500 mb-2">Enviada por: {pet.nome_usuario}</p>
                        <p className="text-xs text-slate-400">
                          Status: {pet.aprovado ? 'Aprovado' : 'Aguardando aprovação'}
                        </p>
                      </div>

                      <div className="flex gap-2 mt-3">
                        {!pet.aprovado && (
                          <button
                            onClick={() => aprovarPet(pet)}
                            className="flex-1 px-3 py-2 rounded-lg bg-slate-700 text-white text-xs font-semibold hover:bg-slate-800"
                          >
                            Aprovar
                          </button>
                        )}
                        <button
                          onClick={() => solicitarRejeicaoPet(pet)}
                          className="flex-1 px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                        >
                          {pet.aprovado ? 'Remover' : 'Rejeitar'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      <ConfirmModal
        open={Boolean(modalConfirm)}
        title={modalConfirm?.title}
        description={modalConfirm?.description}
        confirmLabel={modalConfirm?.confirmLabel || 'Confirmar'}
        cancelLabel="Cancelar"
        variant={modalConfirm?.variant || 'slate'}
        loading={processandoModal}
        showReason={Boolean(modalConfirm?.showReason)}
        requireReason={Boolean(modalConfirm?.requireReason)}
        reasonLabel={modalConfirm?.reasonLabel}
        reasonPlaceholder={modalConfirm?.reasonPlaceholder}
        onConfirm={executarAcaoModal}
        onClose={() => setModalConfirm(null)}
      />
    </PageShell>
  );
}
