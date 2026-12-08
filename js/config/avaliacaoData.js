/**
 * Metadados estruturais do Sistema Avaliativo (Padrão PI-II adaptado para ProgWeb 2).
 * IMPORTANTE (Privacidade): este arquivo contém APENAS estrutura de instrumentos,
 * roteiros e status. Nenhuma nota, observação ou link de estudante fica aqui.
 */

export const PESOS_INSTRUMENTOS_PADRAO = {
  A1: 20,
  A2: 20,
  A3: 35,
  A4: 25
};

export const INSTRUMENTOS_AVALIACAO = [
  {
    id: 'A1',
    codigo: 'A1',
    nome: 'Avaliação Teórica',
    curto: 'Prova Teórica',
    resumo: 'Avaliação conceitual individual sobre ES6 Modules, DOM, Fetch API, HTTP REST e CORS.',
    pesoPadrao: 20,
    cor: 'var(--accent-rose)',
    badgeStyle: 'background: rgba(225, 29, 72, 0.14); color: var(--accent-rose); border-color: rgba(225, 29, 72, 0.35);',
    rubricaId: null,
    compostoPorRoteiros: false
  },
  {
    id: 'A2',
    codigo: 'A2',
    nome: 'Curso na SNCT',
    curto: 'Curso SNCT',
    resumo: 'Curricularização da Extensão: planejamento, sala Moodle, produção didática e ministração.',
    pesoPadrao: 20,
    cor: 'var(--accent-amber)',
    badgeStyle: 'background: rgba(217, 119, 6, 0.14); color: var(--accent-amber); border-color: rgba(217, 119, 6, 0.35);',
    rubricaId: 'A2_SNCT',
    compostoPorRoteiros: false
  },
  {
    id: 'A3',
    codigo: 'A3',
    nome: 'Vitrine com Fetch & Flask',
    curto: 'Vitrine Flask',
    resumo: 'Aplicação full-stack desacoplada (Fetch API + Python Flask + banco relacional).',
    pesoPadrao: 35,
    cor: 'var(--accent-emerald)',
    badgeStyle: 'background: rgba(5, 150, 105, 0.14); color: var(--accent-emerald); border-color: rgba(5, 150, 105, 0.35);',
    rubricaId: 'A3_PROJETO',
    compostoPorRoteiros: false
  },
  {
    id: 'A4',
    codigo: 'A4',
    nome: 'Roteiros & Participação',
    curto: 'Roteiros (A4)',
    resumo: 'Entregas dos Roteiros 01 a 06, conferência de repositórios GitHub e engajamento.',
    pesoPadrao: 25,
    cor: 'var(--accent-blue)',
    badgeStyle: 'background: rgba(37, 99, 235, 0.14); color: var(--accent-blue); border-color: rgba(37, 99, 235, 0.35);',
    rubricaId: 'A4_ROTEIROS',
    compostoPorRoteiros: true
  }
];

export const ROTEIROS_ENTREGA_PADRAO = [
  { id: 'R01', codigo: 'Roteiro 01', curto: 'R01', titulo: 'HTML5, CSS3 & Bootstrap 5', prazo: '', peso: 1, ativo: true, publicado: false },
  { id: 'R02', codigo: 'Roteiro 02', curto: 'R02', titulo: 'JavaScript Interativo & DOM', prazo: '', peso: 1, ativo: true, publicado: false },
  { id: 'R03', codigo: 'Roteiro 03 (Ativ. 1)', curto: 'R03 · Ativ. 1', titulo: 'Calculadora de Pedidos (Atividade 1 SIGAA)', prazo: '2026-10-01', peso: 2, ativo: true, publicado: false },
  { id: 'R04', codigo: 'Roteiro 04', curto: 'R04', titulo: 'Vitrine Comunitária & ES6 Modules', prazo: '', peso: 1, ativo: true, publicado: false },
  { id: 'R05', codigo: 'Roteiro 05', curto: 'R05', titulo: 'Fetch API & Flask SQLite', prazo: '', peso: 2, ativo: true, publicado: false },
  { id: 'R06', codigo: 'Roteiro 06', curto: 'R06', titulo: 'CRUD com MariaDB & Vitrine', prazo: '', peso: 2, ativo: true, publicado: false }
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
  A1: false,
  A2: false,
  A3: false,
  A4: false,
  final: false
};
