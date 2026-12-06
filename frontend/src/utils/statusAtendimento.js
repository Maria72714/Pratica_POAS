// Fonte única de verdade para a situação dos atendimentos na interface.
//
// O backend armazena os status canônicos "Agendado", "Concluído" e "Cancelado"
// (enum StatusAtendimento) e "Pendente"/"Recusado"/"Aprovado" para solicitações.
// Antes, cada tela comparava strings cruas e algumas usavam rótulos próprios
// (ex.: "Confirmado"), o que gerava inconsistência de cores e textos.
//
// Aqui centralizamos a normalização para um conjunto único de rótulos exibidos.

const ROTULOS = {
  confirmado: "Confirmado",
  pendente: "Pendente",
  concluido: "Concluído",
  cancelado: "Cancelado",
  recusado: "Recusado",
};

// Remove acentos e caixa para comparar de forma tolerante.
function chave(status) {
  return String(status ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

// Converte qualquer variação vinda da API para o rótulo canônico da interface.
export function normalizarStatusAtendimento(status) {
  switch (chave(status)) {
    case "agendado":
    case "confirmado":
    case "aprovado":
    case "aprovada":
      return ROTULOS.confirmado;
    case "concluido":
    case "concluida":
      return ROTULOS.concluido;
    case "cancelado":
    case "cancelada":
      return ROTULOS.cancelado;
    case "recusado":
    case "recusada":
      return ROTULOS.recusado;
    case "pendente":
      return ROTULOS.pendente;
    default:
      return status ? String(status) : ROTULOS.pendente;
  }
}

// Classes Tailwind para o selo de status, seguindo o mesmo código de cores.
export function classeBadgeStatus(status) {
  switch (normalizarStatusAtendimento(status)) {
    case ROTULOS.confirmado:
      return "bg-emerald-100 text-emerald-800";
    case ROTULOS.pendente:
      return "bg-amber-100 text-amber-800";
    case ROTULOS.concluido:
      return "bg-blue-100 text-blue-800";
    case ROTULOS.cancelado:
    case ROTULOS.recusado:
      return "bg-red-100 text-red-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
}

export { ROTULOS as ROTULOS_STATUS };
