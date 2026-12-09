/**
 * Metadados estruturais do Sistema Avaliativo (Padrão PI-II adaptado para ProgWeb 2).
 * Modelo avaliativo: 100% composto pelos roteiros práticos implementados, entrega oficial
 * no SIGAA (Atividade 1 / Roteiro 03) e novos roteiros acompanhados pelo repositório GitHub
 * de cada estudante (sem Avaliação Teórica).
 *
 * IMPORTANTE (Privacidade): este arquivo contém APENAS estrutura de roteiros e status.
 * Nenhuma nota, observação, repositório ou link de estudante fica aqui.
 */

export const ORIGENS_ROTEIRO = {
  repositorio: {
    id: 'repositorio',
    rotulo: 'Repositório GitHub',
    curto: 'GitHub',
    icone: 'bi bi-github',
    classe: 'badge-pill-blue'
  },
  sigaa: {
    id: 'sigaa',
    rotulo: 'Entrega no SIGAA',
    curto: 'SIGAA',
    icone: 'bi bi-mortarboard-fill',
    classe: 'badge-pill-green'
  }
};

export const ROTEIROS_ENTREGA_PADRAO = [
  { id: 'R01', codigo: 'Roteiro 01', curto: 'R01', titulo: 'HTML5, CSS3 & Bootstrap 5', origem: 'repositorio', prazo: '', peso: 1, ativo: true, publicado: false },
  { id: 'R02', codigo: 'Roteiro 02', curto: 'R02', titulo: 'JavaScript Interativo & DOM', origem: 'repositorio', prazo: '', peso: 1, ativo: true, publicado: false },
  { id: 'R03', codigo: 'Roteiro 03 (Ativ. 1)', curto: 'R03 · SIGAA', titulo: 'Calculadora de Pedidos (Atividade 1 SIGAA)', origem: 'sigaa', prazo: '2026-10-01', peso: 1, ativo: true, publicado: false },
  { id: 'R04', codigo: 'Roteiro 04', curto: 'R04', titulo: 'Vitrine Comunitária & ES6 Modules', origem: 'repositorio', prazo: '', peso: 1, ativo: true, publicado: false },
  { id: 'R05', codigo: 'Roteiro 05', curto: 'R05', titulo: 'Fetch API & Flask SQLite', origem: 'repositorio', prazo: '', peso: 1, ativo: true, publicado: false },
  { id: 'R06', codigo: 'Roteiro 06', curto: 'R06', titulo: 'CRUD com MariaDB & Vitrine', origem: 'repositorio', prazo: '', peso: 1, ativo: true, publicado: false }
];

export const STATUS_ENTREGA_MAP = {
  '': {
    id: '',
    rotulo: 'Em aberto',
    curto: 'Em aberto',
    classe: 'aval-st-aberto',
    icone: 'fa-regular fa-circle'
  },
  entregue: {
    id: 'entregue',
    rotulo: 'Entregue',
    curto: 'Entregue',
    classe: 'aval-st-entregue',
    icone: 'fa-solid fa-circle-check'
  },
  pendente_conferencia: {
    id: 'pendente_conferencia',
    rotulo: 'Pendente de conferência',
    curto: 'Pend. conf.',
    classe: 'aval-st-pendente',
    icone: 'fa-solid fa-hourglass-half'
  },
  nao_entregue: {
    id: 'nao_entregue',
    rotulo: 'Não entregue',
    curto: 'Não entregou',
    classe: 'aval-st-nao',
    icone: 'fa-solid fa-circle-xmark'
  }
};

export const STATUS_ENTREGA_LISTA = [
  STATUS_ENTREGA_MAP[''],
  STATUS_ENTREGA_MAP.entregue,
  STATUS_ENTREGA_MAP.pendente_conferencia,
  STATUS_ENTREGA_MAP.nao_entregue
];

export const PUBLICACAO_PADRAO = {
  final: false
};
