/** Percurso de trabalho da UC; etapas não representam contagem de aulas ou datas. */
export const REGISTRO_CRONOGRAMA_ID = 'CFG-CRONOGRAMA-UC';
export const ETAPAS_CRONOGRAMA = [
  { id: 'roteiro-01', titulo: 'Roteiro 01 — Bootstrap e layout responsivo',
    descricao: 'Grid, formulários, cards e composição da interface estática.',
    material: 'roteiro-1/main.pdf', card: 'card-roteiro-1', grupo: 'Percurso realizado' },
  { id: 'roteiro-02', titulo: 'Roteiro 02 — jQuery, DOM e LocalStorage',
    descricao: 'Seletores, eventos, cadastro dinâmico e persistência no navegador.',
    material: 'roteiro-2/main.pdf', card: 'card-roteiro-2', grupo: 'Percurso realizado' },
  { id: 'roteiro-03', titulo: 'Roteiro 03 — Calculadora de pedidos',
    descricao: 'Leitura de campos, cálculos, carrinho e armazenamento local.',
    material: 'roteiro-3/main.pdf', card: 'card-roteiro-3', grupo: 'Percurso realizado' },
  { id: 'roteiro-04', titulo: 'Roteiro 04 — Vitrine e arquitetura modular',
    descricao: 'ES6 Modules, services, views, utils, CRUD local e validação de formulários.',
    material: 'roteiro-4/main.pdf', card: 'card-roteiro-4', grupo: 'Percurso realizado' },
  { id: 'roteiro-05', titulo: 'Roteiro 05 — Fetch API, Flask e SQLite',
    descricao: 'GET e POST, JSON, CORS, tratamento de erros e integração da Vitrine com a API.',
    material: 'roteiro-5/main.pdf', card: 'card-roteiro-5', grupo: 'Percurso realizado' },
  { id: 'snct-preparacao', titulo: 'SNCT — Preparação dos cursos e materiais',
    descricao: 'Organização das frentes, roteiros, starter kits, Moodle e ensaio das oficinas.',
    card: 'card-roteiro-snct', grupo: 'Extensão realizada' },
  { id: 'snct-execucao', titulo: 'SNCT — Execução dos cursos com a comunidade',
    descricao: 'Aplicação dos cursos Meu Primeiro Site no Ar e Painel Verde Garopaba.',
    card: 'card-roteiro-snct', grupo: 'Extensão realizada' },
  { id: 'roteiro-06-parte-1', titulo: 'Roteiro 06 — Parte 1: CRUD com MariaDB',
    descricao: 'Categorias com cadastro, consulta, edição e exclusão; conferência no phpMyAdmin.',
    material: 'roteiro-6/main.pdf', card: 'card-roteiro-6', grupo: 'Etapa atual' },
  { id: 'roteiro-06-parte-2', titulo: 'Roteiro 06 — Parte 2: Vitrine no MariaDB',
    descricao: 'Adaptação da infraestrutura existente, transações e migração opcional do SQLite.',
    material: 'roteiro-6/tarefa-guiada.pdf', card: 'card-roteiro-6', grupo: 'Continuidade prevista' },
  { id: 'fechamento', titulo: 'Consolidação e fechamento da UC',
    descricao: 'Revisão das aplicações, evidências de aprendizagem e recuperação conforme a turma.',
    grupo: 'Fechamento previsto' }
];

export function criarCronogramaPadrao() {
  return {
    esquema: 1,
    etapaAtual: 'roteiro-06-parte-1',
    concluidas: ETAPAS_CRONOGRAMA.slice(0, 7).map(etapa => etapa.id),
    pontoAtual: 'Preparação do MariaDB e organização dos arquivos da aplicação',
    orientacao: 'Depois dos cursos da SNCT, seguimos com o Roteiro 06. '
      + 'Esta é a etapa técnica final prevista; o fechamento será ajustado pelo docente.',
    datasEtapas: {}, versaoId: '', atualizadoEm: '', autor: ''
  };
}
