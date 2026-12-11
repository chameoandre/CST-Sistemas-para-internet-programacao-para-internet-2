/**
 * Metadados estruturais do Sistema Avaliativo (Padrão PI-II adaptado para ProgWeb 2).
 * Modelo avaliativo: 100% composto pelas 8 atividades/roteiros realizados ao longo do
 * semestre (R01 a R06-P2 + Extensão SNCT + Atividade 1 SIGAA) e novos roteiros adicionados
 * pelo docente. Os estudantes podem enviar um link de repositório único para todos ou
 * links individuais por atividade.
 *
 * IMPORTANTE (Privacidade): este arquivo contém APENAS estrutura de atividades e status.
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
  },
  snct: {
    id: 'snct',
    rotulo: 'Extensão SNCT / Moodle',
    curto: 'SNCT',
    icone: 'bi bi-megaphone-fill',
    classe: 'badge-pill-purple'
  }
};

export const ROTEIROS_ENTREGA_PADRAO = [
  {
    id: 'R01',
    codigo: 'Roteiro 01',
    curto: 'R01',
    titulo: 'Bootstrap 5 & Layout Responsivo',
    descricao: 'Layout mobile-first com grid de 12 colunas, cards modulares e formulários estilizados em Bootstrap 5.',
    origem: 'repositorio',
    prazo: '',
    peso: 1,
    ativo: true,
    publicado: false
  },
  {
    id: 'R02',
    codigo: 'Roteiro 02',
    curto: 'R02',
    titulo: 'jQuery, DOM & LocalStorage',
    descricao: 'Interatividade dinâmica com jQuery, manipulação do DOM, eventos e persistência offline com LocalStorage.',
    origem: 'repositorio',
    prazo: '',
    peso: 1,
    ativo: true,
    publicado: false
  },
  {
    id: 'R03',
    codigo: 'Roteiro 03 (Ativ. 1)',
    curto: 'R03 · SIGAA',
    titulo: 'Calculadora de Pedidos (Atividade 1 SIGAA)',
    descricao: 'Entrega oficial da Atividade 1 no SIGAA: calculadora de lanches com adicionais, moeda BRL (R$) e carrinho persistido.',
    origem: 'sigaa',
    prazo: '2026-10-01',
    peso: 1,
    ativo: true,
    publicado: false
  },
  {
    id: 'R04',
    codigo: 'Roteiro 04',
    curto: 'R04',
    titulo: 'Vitrine Comunitária & Módulos ES6',
    descricao: 'Arquitetura modular em camadas (services, views, utils) com import/export nativo, modais e toasts.',
    origem: 'repositorio',
    prazo: '',
    peso: 1,
    ativo: true,
    publicado: false
  },
  {
    id: 'R05',
    codigo: 'Roteiro 05',
    curto: 'R05',
    titulo: 'Fetch API & Backend Flask (SQLite)',
    descricao: 'Integração assíncrona com Fetch API (async/await), rotas RESTful em Python Flask e persistência em SQLite (vitrine.db).',
    origem: 'repositorio',
    prazo: '',
    peso: 1,
    ativo: true,
    publicado: false
  },
  {
    id: 'SNCT',
    codigo: 'Extensão SNCT',
    curto: 'SNCT',
    titulo: 'Produção de Material & Minicursos SNCT',
    descricao: 'Curricularização da Extensão (40h): frentes de produção (roteiro, starter kit, slides, monitoria), sala no Moodle e oficinas.',
    origem: 'snct',
    prazo: '2026-11-03',
    peso: 1,
    ativo: true,
    publicado: false
  },
  {
    id: 'R06P1',
    codigo: 'Roteiro 06 — Parte 1',
    curto: 'R06-P1',
    titulo: 'CRUD Introdutório com MariaDB',
    descricao: 'Cadastro de categorias com CRUD completo (POST, GET, PUT, DELETE) usando Flask, PyMySQL e MariaDB no XAMPP.',
    origem: 'repositorio',
    prazo: '',
    peso: 1,
    ativo: true,
    publicado: false
  },
  {
    id: 'R06P2',
    codigo: 'Roteiro 06 — Parte 2',
    curto: 'R06-P2',
    titulo: 'Vitrine Comunitária no MariaDB',
    descricao: 'Adaptação da Vitrine Comunitária de SQLite para MariaDB mantendo o contrato REST e tratamento real de falhas.',
    origem: 'repositorio',
    prazo: '',
    peso: 1,
    ativo: true,
    publicado: false
  }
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
