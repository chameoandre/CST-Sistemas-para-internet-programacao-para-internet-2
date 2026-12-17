/**
 * Camada de Visualização: Sistema Avaliativo Completo (Padrão PI-II adaptado para ProgWeb 2)
 *
 * Modelo avaliativo (sem Prova Teórica):
 * - 100% composto pelos roteiros práticos implementados, entrega oficial no SIGAA
 *   (Atividade 1 / Roteiro 03) e novos roteiros acompanhados pelo repositório GitHub
 *   de cada estudante, com pesos iguais (= 1) por padrão e totalmente editáveis.
 *
 * - Visão Docente (5 sub-abas):
 *   1. Entregas & Notas (matriz 19 ativos × roteiros + rubrica opcional + notificação)
 *   2. Fechamento & SIGAA (planilha consolidada, TSV/CSV, publicação em 2 cliques e auditoria)
 *   3. Roteiros & Pesos (pesos editáveis, origem SIGAA/GitHub, botão "+ Novo Roteiro")
 *   4. Turma & Repositórios (19 ativos + 5 inativos + repositório GitHub principal por estudante)
 *   5. Rubricas (matriz oficial formativa)
 * - Visão Estudante: Confidencial ("Minhas Entregas & Notas" — apenas seus próprios dados
 *   e apenas itens já publicados pelo professor) + Matriz Oficial de Rubricas.
 * - Privacidade: nunca armazena notas, repositórios, links ou observações em arquivos públicos.
 */

import {
  ORIGENS_ROTEIRO,
  STATUS_ENTREGA_LISTA,
  STATUS_ENTREGA_MAP
} from "../config/avaliacaoData.js?v=20261211_aval6";
import { MATRIZES_RUBRICA } from "../config/rubricasData.js?v=20261217_notas1";
import {
  obterEstadoDocente,
  obterEstadoAluno,
  obterRoteirosAtivos,
  obterRoteirosNoCalculo,
  gerarProximoIdRoteiro,
  carregarPainelDocente,
  carregarMinhasAvaliacoes,
  calcularFechamentoTurma,
  calcularFechamentoEstudante,
  salvarEntregaRoteiro,
  importarEntregasLote,
  salvarRoteirosAvaliacao,
  adicionarNovoRoteiro,
  removerRoteiroCustomizado,
  restaurarRoteirosSemestrePadrao,
  enviarLinkEntregaEstudante,
  criarAvisoDirecionado,
  removerAvisoDirecionado,
  publicarAvaliacoes,
  salvarDadosAlunoAvaliacao,
  importarRepositoriosLote,
  notificarAvaliacaoIndividual,
  parsearLoteEntregas,
  parsearLoteRepositorios,
  gerarTSVSigaa,
  gerarCSVSigaa,
  formatarNota,
  campoNota,
  urlSeguraEntrega
} from "../services/avaliacaoService.js?v=20261217_notas1";
import { escapeHtml } from "../utils/formatters.js";
import { showToast } from "../utils/toast.js";

let contextoHost = {
  obterAlunos: () => [],
  obterUsuario: () => null,
  ehDocente: () => false,
  aoAtualizarAlunos: () => {},
  aoAtualizarEstadoAluno: () => {},
  iniciarLoginGoogle: () => {}
};

let subabaAtual = 'entregas';
let filtroRoteiro = 'todos';
let filtroStatusEntrega = 'todos';
let buscaEntrega = '';
let matrizSelecionada = 'A4_ROTEIROS';
let carregando = false;

function formatarDataBr(iso) {
  const s = String(iso || '').trim();
  if (!s) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return s;
}

function formatarDataHoraBr(iso) {
  const s = String(iso || '').trim();
  if (!s) return '—';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function rotuloCurtoUrl(url) {
  const s = String(url || '').replace(/^https?:\/\//i, '').replace(/\/$/, '');
  return s.length > 34 ? s.slice(0, 31) + '…' : s;
}

function badgeStatusHtml(statusId, curto = false) {
  const info = STATUS_ENTREGA_MAP[statusId] || STATUS_ENTREGA_MAP[''];
  return `<span class="aval-status-pill ${info.classe}"><i class="${info.icone}"></i> ${escapeHtml(curto ? info.curto : info.rotulo)}</span>`;
}

function badgeOrigemHtml(origem) {
  const meta = ORIGENS_ROTEIRO[origem] || ORIGENS_ROTEIRO.repositorio;
  return `<span class="badge-pill ${meta.classe}" style="font-size: var(--fs-label);"><i class="${meta.icone} me-1"></i>${escapeHtml(meta.curto)}</span>`;
}

function montarLegendaColunasHtml(roteiros, modo = 'docente') {
  const lista = Array.isArray(roteiros) ? roteiros : [];
  if (!lista.length) return '';

  const itensHtml = lista.map(r => {
    const sigla = r.curto || r.id || r.codigo;
    const desc = r.descricao || r.titulo || '';
    return `
      <div class="col-md-6 col-xl-4">
        <div class="p-2 px-3 rounded border h-100" style="background: var(--bg-card-hover);">
          <div class="d-flex align-items-center justify-content-between gap-2 mb-1 flex-wrap">
            <span class="font-code fw-bold text-heading fs-small">${escapeHtml(sigla)}</span>
            <div class="d-flex align-items-center gap-1">
              ${badgeOrigemHtml(r.origem)}
              <span class="text-muted fs-label">peso ${r.peso !== undefined ? r.peso : 1}</span>
            </div>
          </div>
          <div class="fw-semibold text-heading fs-small">${escapeHtml(r.titulo || r.codigo)}</div>
          ${desc && desc !== r.titulo ? `<div class="text-muted fs-label mt-1">${escapeHtml(desc)}</div>` : ''}
        </div>
      </div>
    `;
  }).join('');

  const extrasHtml = modo === 'fechamento'
    ? `
      <div class="mt-3 pt-2 border-top d-flex flex-wrap gap-3 fs-label text-muted">
        <span><strong class="text-heading">Média Final:</strong> média ponderada das atividades com nota lançada (aprovação direta &ge; 6,0).</span>
        <span><strong class="text-heading">Parcial:</strong> ainda existem atividades sem nota (ficam fora do denominador).</span>
        <span><strong class="text-heading">Situação:</strong> Aprovado (&ge; 6,0), Recuperação (&lt; 6,0), Parcial ou Sem nota.</span>
      </div>`
    : `
      <div class="mt-3 pt-2 border-top d-flex flex-wrap gap-3 fs-label text-muted">
        <span><strong class="text-heading">Média:</strong> média ponderada das atividades já avaliadas (sem notas inventadas).</span>
        <span>${badgeStatusHtml('entregue', true)} conferida pelo professor</span>
        <span>${badgeStatusHtml('pendente_conferencia', true)} enviada pelo aluno/SIGAA aguardando conferência</span>
        <span>${badgeStatusHtml('nao_entregue', true)} não entregue</span>
        <span>${badgeStatusHtml('', true)} ainda sem envio registrado</span>
      </div>`;

  return `
    <div class="aval-card-box mt-3" id="avalLegendaColunas">
      <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
        <h4 class="font-outfit fs-body fw-bold text-heading mb-0">
          <i class="fa-solid fa-circle-info text-primary me-1"></i> Legenda das Colunas (${lista.length} atividades do semestre)
        </h4>
        <span class="text-muted fs-label">Cada coluna corresponde a uma atividade/roteiro avaliado</span>
      </div>
      <div class="row g-2">
        ${itensHtml}
      </div>
      ${extrasHtml}
    </div>
  `;
}

export function inicializarSistemaAvaliacao(deps = {}) {
  contextoHost = { ...contextoHost, ...deps };
  garantirModalContainer();
  renderizarAbaAvaliacao();
}

export async function atualizarAbaAvaliacao(forcarRecarga = false) {
  const container = document.getElementById('avaliacaoRootContainer');
  if (!container) return;

  const isDoc = Boolean(contextoHost.ehDocente());
  if (forcarRecarga) {
    carregando = true;
    renderizarAbaAvaliacao();
    try {
      if (isDoc) {
        await carregarPainelDocente(contextoHost.obterAlunos());
      } else {
        await carregarMinhasAvaliacoes(contextoHost.obterUsuario());
        contextoHost.aoAtualizarEstadoAluno(obterEstadoAluno(), true);
      }
    } finally {
      carregando = false;
    }
  } else if (isDoc) {
    const est = obterEstadoDocente();
    if (!est.conectadoNuvem && !carregando) {
      carregando = true;
      await carregarPainelDocente(contextoHost.obterAlunos());
      carregando = false;
    }
  } else {
    const estAl = obterEstadoAluno();
    if (!estAl && !carregando) {
      carregando = true;
      await carregarMinhasAvaliacoes(contextoHost.obterUsuario());
      carregando = false;
      contextoHost.aoAtualizarEstadoAluno(obterEstadoAluno(), true);
    }
  }

  renderizarAbaAvaliacao();
}

export function trocarSubAbaAvaliacao(novaSubaba) {
  const isDoc = Boolean(contextoHost.ehDocente());
  const alvo = novaSubaba === 'notas' ? 'entregas' : novaSubaba;
  const validasDoc = ['entregas', 'fechamento', 'config', 'alunos', 'matriz'];
  const validasAl = ['minhas', 'matriz'];

  if (isDoc) {
    subabaAtual = validasDoc.includes(alvo) ? alvo : 'entregas';
  } else {
    subabaAtual = validasAl.includes(alvo) ? alvo : 'minhas';
  }
  renderizarAbaAvaliacao();
}

function montarCardsPanorama(isDoc, estado) {
  const rotsCalc = obterRoteirosNoCalculo(estado);
  const rotsSigaa = rotsCalc.filter(r => r.origem === 'sigaa');
  const rotsSnct = rotsCalc.filter(r => r.origem === 'snct');
  const rotsRepo = rotsCalc.filter(r => r.origem === 'repositorio');
  const pesosIguais = rotsCalc.length > 0 && rotsCalc.every(r => Number(r.peso) === Number(rotsCalc[0].peso));
  const ativos = (estado.alunos || []).filter(a => a.ativo !== false);
  const comRepo = ativos.filter(a => Boolean(urlSeguraEntrega(a.repoGithub))).length;

  return `
    <div class="row g-3 mb-4">
      <div class="col-md-6 col-xl-3">
        <div class="aval-inst-card h-100" style="border-top: 4px solid var(--accent-blue);">
          <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
            <span class="badge-pill badge-pill-blue">100% PRÁTICO</span>
            <span class="aval-peso-chip">${rotsCalc.length} atividades</span>
          </div>
          <h3 class="font-outfit fs-body fw-bold text-heading mb-1">Roteiros &amp; Atividades</h3>
          <p class="text-muted fs-small mb-0">
            Sem avaliação teórica: toda a nota vem das ${rotsCalc.length} atividades do semestre (${pesosIguais ? 'pesos iguais por padrão' : 'pesos ponderados configurados'}).
          </p>
        </div>
      </div>

      <div class="col-md-6 col-xl-3">
        <div class="aval-inst-card h-100" style="border-top: 4px solid var(--accent-emerald);">
          <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
            <span class="badge-pill badge-pill-green">SIGAA &amp; SNCT</span>
            <span class="aval-peso-chip">${rotsSigaa.length + rotsSnct.length} marcos</span>
          </div>
          <h3 class="font-outfit fs-body fw-bold text-heading mb-1">${escapeHtml([...rotsSigaa, ...rotsSnct].map(r => r.curto).join(' · ') || 'Marcos Oficiais')}</h3>
          <p class="text-muted fs-small mb-0">
            Entrega oficial da Atividade 1 no SIGAA e produção dos minicursos da SNCT integrados diretamente à matriz.
          </p>
        </div>
      </div>

      <div class="col-md-6 col-xl-3">
        <div class="aval-inst-card h-100" style="border-top: 4px solid var(--accent-purple);">
          <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
            <span class="badge-pill badge-pill-purple">REPOSITÓRIO GITHUB</span>
            <span class="aval-peso-chip">${isDoc ? `${comRepo}/${ativos.length} repos` : `${rotsRepo.length} roteiros`}</span>
          </div>
          <h3 class="font-outfit fs-body fw-bold text-heading mb-1">Link Único ou Individual</h3>
          <p class="text-muted fs-small mb-0">
            Cada estudante pode enviar um único repositório GitHub para todos os roteiros ou um link individual por atividade.
          </p>
        </div>
      </div>

      <div class="col-md-6 col-xl-3">
        <div class="aval-inst-card h-100" style="border-top: 4px solid var(--accent-amber);">
          <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
            <span class="badge-pill badge-pill-amber">FECHAMENTO SIGAA</span>
            <span class="aval-peso-chip">MF &ge; 6,0</span>
          </div>
          <h3 class="font-outfit fs-body fw-bold text-heading mb-1">Média Ponderada Contínua</h3>
          <p class="text-muted fs-small mb-0">
            Atividades sem nota ficam fora do denominador (média parcial), garantindo transparência sem notas inventadas.
          </p>
        </div>
      </div>
    </div>
  `;
}

export function renderizarAbaAvaliacao() {
  const root = document.getElementById('avaliacaoRootContainer');
  if (!root) return;

  const isDoc = Boolean(contextoHost.ehDocente());
  if (isDoc && !['entregas', 'fechamento', 'config', 'alunos', 'matriz'].includes(subabaAtual)) {
    subabaAtual = 'entregas';
  } else if (!isDoc && !['minhas', 'matriz'].includes(subabaAtual)) {
    subabaAtual = 'minhas';
  }

  const estado = obterEstadoDocente();
  const cardsPanorama = montarCardsPanorama(isDoc, estado);

  if (!isDoc) {
    root.innerHTML = `
      ${montarCabecalhoAba(false, estado)}
      ${cardsPanorama}
      <div class="notas-subnav" role="tablist">
        <button type="button" class="notas-subtab-btn ${subabaAtual === 'minhas' ? 'active' : ''}" data-aval-subtab="minhas" role="tab">
          <i class="fa-solid fa-user-graduate"></i> 1. Minhas Entregas &amp; Notas
        </button>
        <button type="button" class="notas-subtab-btn ${subabaAtual === 'matriz' ? 'active' : ''}" data-aval-subtab="matriz" role="tab">
          <i class="fa-solid fa-table-cells"></i> 2. Matriz Oficial de Rubricas
        </button>
      </div>
      <div id="avalSubtabCorpo">
        ${carregando ? montarSpinner('Consultando suas avaliações...') : (subabaAtual === 'matriz' ? montarSubabaMatriz() : montarVisaoEstudante())}
      </div>
    `;
    ligarEventosGlobais(root);
    return;
  }

  // Visão Docente (Padrão PI-II)
  const faixaConexao = estado.conectadoNuvem
    ? `<div class="aval-sync-banner ok mb-3">
        <span><i class="fa-solid fa-shield-halved text-success me-1"></i> <strong>Planilha privada conectada:</strong> entregas, repositórios e notas sincronizados via Apps Script autenticado (Google OAuth2).</span>
        <button type="button" class="btn btn-sm btn-outline-success" id="btnAvalSincronizar"><i class="fa-solid fa-rotate me-1"></i> Sincronizar</button>
      </div>`
    : `<div class="aval-sync-banner warn mb-3">
        <span><i class="fa-solid fa-circle-info text-warning me-1"></i> <strong>Sessão Google docente necessária para gravar online:</strong> ${escapeHtml(estado.avisoConexao || 'Autentique com sua conta Google docente para ler e gravar diretamente na planilha online (nenhuma entrega é salva apenas localmente).')}</span>
        <div class="d-flex gap-2 flex-wrap">
          <button type="button" class="btn btn-sm btn-outline-primary" id="btnAvalLoginGoogle"><i class="bi bi-google me-1"></i> Entrar com Google</button>
          <button type="button" class="btn btn-sm btn-outline-secondary" id="btnAvalSincronizar"><i class="fa-solid fa-rotate me-1"></i> Tentar sincronizar</button>
        </div>
      </div>`;

  let corpoHtml = '';
  if (carregando) {
    corpoHtml = montarSpinner('Carregando painel docente de entregas e notas...');
  } else if (subabaAtual === 'entregas') {
    corpoHtml = montarSubabaEntregas(estado);
  } else if (subabaAtual === 'fechamento') {
    corpoHtml = montarSubabaFechamento(estado);
  } else if (subabaAtual === 'config') {
    corpoHtml = montarSubabaConfig(estado);
  } else if (subabaAtual === 'alunos') {
    corpoHtml = montarSubabaAlunos(estado);
  } else {
    corpoHtml = montarSubabaMatriz();
  }

  root.innerHTML = `
    ${montarCabecalhoAba(true, estado)}
    ${faixaConexao}
    ${cardsPanorama}
    <div class="notas-subnav" role="tablist">
      <button type="button" class="notas-subtab-btn ${subabaAtual === 'entregas' ? 'active' : ''}" data-aval-subtab="entregas" role="tab">
        <i class="fa-solid fa-list-check"></i> 1. Entregas &amp; Notas
      </button>
      <button type="button" class="notas-subtab-btn ${subabaAtual === 'fechamento' ? 'active' : ''}" data-aval-subtab="fechamento" role="tab">
        <i class="fa-solid fa-calculator"></i> 2. Fechamento &amp; SIGAA
      </button>
      <button type="button" class="notas-subtab-btn ${subabaAtual === 'config' ? 'active' : ''}" data-aval-subtab="config" role="tab">
        <i class="fa-solid fa-sliders"></i> 3. Roteiros &amp; Pesos
      </button>
      <button type="button" class="notas-subtab-btn ${subabaAtual === 'alunos' ? 'active' : ''}" data-aval-subtab="alunos" role="tab">
        <i class="fa-solid fa-users"></i> 4. Turma &amp; Repositórios
      </button>
      <button type="button" class="notas-subtab-btn ${subabaAtual === 'matriz' ? 'active' : ''}" data-aval-subtab="matriz" role="tab">
        <i class="fa-solid fa-table-cells"></i> 5. Rubricas
      </button>
    </div>
    <div id="avalSubtabCorpo">
      ${corpoHtml}
    </div>
  `;

  ligarEventosGlobais(root);
  ligarEventosDocente(root, estado);
}

function montarCabecalhoAba(isDoc, estado) {
  const ativosCount = (estado.alunos || []).filter(a => a.ativo !== false).length;
  return `
    <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
      <div>
        <h2 class="panel-title mb-1">
          <i class="fa-solid fa-graduation-cap text-primary"></i>
          ${isDoc ? 'Painel de Roteiros, Repositórios &amp; Fechamento SIGAA' : 'Sistema Avaliativo, Minhas Entregas &amp; Rubricas'}
        </h2>
        <p class="panel-subtitle mb-0">
          ${isDoc
            ? `Acompanhamento dos ${ativosCount} estudantes ativos no SIGAA por roteiros implementados, entrega SIGAA e repositórios GitHub.`
            : 'Consulte suas entregas de roteiros, link do repositório GitHub vinculado, rubricas formativas e notas publicadas pelo docente.'}
        </p>
      </div>
      <div class="d-flex align-items-center gap-2 flex-wrap">
        ${isDoc ? `
          <button type="button" class="btn-action btn-outline-action" id="btnAvalNovoAvisoHeader">
            <i class="fa-solid fa-bell text-warning"></i> Novo Aviso Direcionado
          </button>
          <button type="button" class="btn-action btn-outline-action" id="btnAvalNovoRoteiroHeader">
            <i class="fa-solid fa-plus text-primary"></i> Novo Roteiro
          </button>
          <button type="button" class="btn-action btn-outline-action" id="btnAvalImportarLoteHeader">
            <i class="fa-solid fa-file-import text-primary"></i> Importar Lote
          </button>
          <button type="button" class="btn-action btn-outline-action" id="btnAvalCopiarSigaaHeader">
            <i class="fa-solid fa-copy text-success"></i> Copiar Tabela SIGAA
          </button>
        ` : `
          <button type="button" class="btn-action btn-outline-action" id="btnAvalAtualizarAluno">
            <i class="fa-solid fa-rotate"></i> Atualizar Minhas Notas
          </button>
        `}
      </div>
    </div>
  `;
}

function montarSpinner(msg) {
  return `
    <div class="p-5 text-center text-muted">
      <i class="fa-solid fa-spinner fa-spin fa-2x text-primary mb-3"></i>
      <div class="fw-semibold fs-body-sm">${escapeHtml(msg)}</div>
    </div>
  `;
}

// ============================================================================
// VISÃO ESTUDANTE (CONFIDENCIAL)
// ============================================================================

function montarVisaoEstudante() {
  const usuario = contextoHost.obterUsuario();
  const m = obterEstadoAluno();

  if (!usuario || (!usuario.email && !usuario.alunoId) || (m && m.precisaLogin)) {
    const expirou = Boolean(m && m.sessaoExpirada);
    return `
      <div class="aval-empty-box">
        <i class="fa-solid fa-lock fa-2x text-primary mb-3"></i>
        <h3 class="font-outfit fs-5 fw-bold text-heading mb-2">${expirou ? 'Renove seu Login Google para Gravar Online' : 'Acesso Individual &amp; Gravação Online'}</h3>
        <p class="text-muted fs-body-sm mb-3">
          ${expirou
            ? 'Sua sessão Google expirou (ou foi feita sem login Google). Clique abaixo para entrar com sua conta Google — todas as entregas e links são gravados diretamente na planilha oficial online.'
            : 'Por privacidade e segurança, notas, observações e links de entrega ficam protegidos na planilha online da disciplina. Entre com sua conta Google para consultar suas entregas e enviar seus links.'}
        </p>
        <button type="button" class="btn-action btn-primary-action" id="btnAvalAlunoEntrar">
          <i class="bi bi-google"></i> ${expirou ? 'Renovar Login com Google' : 'Entrar com minha Conta Google'}
        </button>
      </div>
    `;
  }

  if (!m || !m.vinculado) {
    return `
      <div class="aval-empty-box">
        <i class="fa-solid fa-id-card fa-2x text-warning mb-3"></i>
        <h3 class="font-outfit fs-5 fw-bold text-heading mb-2">Vínculo com a Planilha de Avaliações</h3>
        <p class="text-muted fs-body-sm mb-2">
          ${escapeHtml((m && (m.erro || m.aviso)) || 'Seu login Google ainda não retornou vínculo na planilha privada de avaliações. Caso o docente ainda esteja configurando o semestre, tente novamente mais tarde.')}
        </p>
        <button type="button" class="btn-action btn-outline-action" id="btnAvalAtualizarAlunoBody">
          <i class="fa-solid fa-rotate"></i> Consultar novamente
        </button>
      </div>
    `;
  }

  const avisoLocal = m.conectadoNuvem
    ? `<div class="aval-sync-banner ok mb-3">
        <span><i class="fa-solid fa-cloud-arrow-up text-success me-1"></i> <strong>Conectado à planilha oficial online:</strong> todo link enviado aqui é gravado diretamente no servidor do professor.</span>
      </div>`
    : (m.aviso ? `<div class="aval-sync-banner warn mb-3"><span><i class="fa-solid fa-circle-info me-1"></i> ${escapeHtml(m.aviso)}</span></div>` : '');

  const repoAluno = urlSeguraEntrega(m.aluno && m.aluno.repoGithub);
  const entregas = m.entregas || [];
  const somaPesos = entregas.reduce((t, e) => t + (Number(e.peso) || 0), 0);

  const entregasRows = entregas.map(ent => {
    const linkSeguro = urlSeguraEntrega(ent.link);
    const pct = ent.percentual !== undefined
      ? ent.percentual
      : (somaPesos > 0 ? Math.round(((Number(ent.peso) || 0) / somaPesos) * 1000) / 10 : 0);
    return `
      <tr>
        <td>
          <div class="d-flex align-items-center gap-2 flex-wrap">
            <strong class="text-heading">${escapeHtml(ent.codigo)}</strong>
            ${badgeOrigemHtml(ent.origem)}
          </div>
          <div class="text-heading fs-small">${escapeHtml(ent.titulo)}</div>
          ${ent.descricao ? `<div class="text-muted fs-label">${escapeHtml(ent.descricao)}</div>` : ''}
        </td>
        <td class="text-center text-muted fs-small">peso ${ent.peso} <span class="fs-label">(${String(pct).replace('.', ',')}%)</span></td>
        <td>${badgeStatusHtml(ent.status)}</td>
        <td>
          <div class="d-flex align-items-center gap-2 flex-wrap">
            ${linkSeguro
              ? `<a href="${escapeHtml(linkSeguro)}" target="_blank" rel="noopener" class="aval-link-pill"><i class="bi bi-github"></i> ${escapeHtml(rotuloCurtoUrl(linkSeguro))}</a>`
              : '<span class="text-muted fs-small">Não enviado</span>'}
            <button type="button" class="btn btn-sm btn-outline-primary" data-aluno-edit-link="${escapeHtml(ent.roteiroId)}" title="Informar ou atualizar o link desta atividade">
              <i class="bi bi-link-45deg"></i> ${linkSeguro ? 'Alterar' : 'Enviar link'}
            </button>
          </div>
        </td>
        <td class="text-muted fs-small">${formatarDataBr(ent.data)}</td>
        <td class="text-center">
          ${ent.publicado
            ? `<strong class="text-heading">${formatarNota(ent.nota)}</strong>`
            : '<span class="aval-selo">em conferência</span>'}
        </td>
        <td class="text-muted fs-small">${ent.publicado && ent.observacao ? escapeHtml(ent.observacao) : '—'}</td>
      </tr>
    `;
  }).join('');

  const blocoFinal = m.finalPublicado && m.final
    ? `<tr class="aval-row-total">
        <td colspan="5">
          <strong>Média Final Consolidada (Roteiros &amp; Atividades)</strong>
          ${m.final.avaliados !== undefined ? `<span class="text-muted fs-small ms-2">(${m.final.avaliados}/${m.final.totalRoteiros} atividades avaliadas)</span>` : ''}
        </td>
        <td class="text-center">
          <strong class="text-heading">${formatarNota(m.final.mediaFinal)}</strong>
          ${m.final.parcial ? '<div><span class="aval-selo parcial">parcial</span></div>' : ''}
        </td>
        <td class="fs-small">${m.final.mediaFinal === null ? 'Sem notas lançadas' : (m.final.parcial ? 'Parcial — faltam notas' : m.final.mediaFinal >= 6 ? 'Aprovação direta (≥ 6,0)' : 'Recuperação paralela (< 6,0)')}</td>
      </tr>`
    : `<tr class="aval-row-total">
        <td colspan="5"><strong>Média Final Consolidada</strong></td>
        <td class="text-center"><span class="aval-selo">não publicada</span></td>
        <td class="text-muted fs-small">Será exibida após o fechamento publicado pelo professor.</td>
      </tr>`;

  return `
    ${avisoLocal}
    <div class="aval-card-box mb-3" style="border-left: 4px solid var(--accent-blue);">
      <h3 class="font-outfit fs-5 fw-bold text-heading mb-1">
        <i class="bi bi-github text-primary me-1"></i> Enviar Link do Meu Repositório GitHub
      </h3>
      <p class="text-muted fs-small mb-3">
        Você pode informar <strong>um único repositório GitHub</strong> contendo todos os seus roteiros abaixo, ou clicar em <strong>Enviar link</strong> em cada atividade separadamente. Para a correção, o importante é que todos os roteiros estejam presentes no(s) link(s) informado(s).
      </p>
      <form id="formAvalAlunoRepoUnico" class="row g-2 align-items-end">
        <div class="col-md-8">
          <label for="avalAlunoRepoUnicoInput" class="form-label fw-bold fs-small mb-1">URL do repositório único para todos os roteiros</label>
          <input type="url" id="avalAlunoRepoUnicoInput" name="link" class="form-control font-code" value="${escapeHtml(repoAluno || '')}" placeholder="https://github.com/seu-usuario/prog-internet-2" required>
        </div>
        <div class="col-md-4 d-grid">
          <button type="submit" class="btn btn-primary" id="btnAvalAlunoAplicarTodos">
            <i class="bi bi-cloud-upload me-1"></i> Aplicar a Todos os Roteiros
          </button>
        </div>
        <div class="col-12">
          <div class="form-check mt-1">
            <input class="form-check-input" type="checkbox" id="avalAlunoApenasVazios" name="apenasVazios">
            <label class="form-check-label text-muted fs-label" for="avalAlunoApenasVazios">
              Preencher apenas as atividades que ainda não têm link (preservar links individuais já informados)
            </label>
          </div>
          <div id="avalAlunoRepoFeedback" class="fs-small mt-1 d-none"></div>
        </div>
      </form>
    </div>

    <div class="aval-card-box mb-4">
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 pb-3 mb-3 border-bottom">
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <span class="badge-pill badge-pill-blue"><i class="fa-solid fa-user-graduate me-1"></i> ${escapeHtml(m.aluno.nome)}</span>
          ${m.aluno.matricula ? `<span class="text-muted font-code fs-small">Matrícula: ${escapeHtml(m.aluno.matricula)}</span>` : ''}
          ${repoAluno
            ? `<a href="${escapeHtml(repoAluno)}" target="_blank" rel="noopener" class="aval-link-pill"><i class="bi bi-github"></i> Meu Repositório Principal</a>`
            : ''}
        </div>
        <span class="text-muted fs-small"><i class="fa-solid fa-lock me-1"></i> Visualização individual confidencial</span>
      </div>

      <h3 class="font-outfit fs-5 fw-bold text-heading mb-2">
        <i class="fa-solid fa-list-check text-success me-1"></i> Minhas Entregas &amp; Notas (${entregas.length} atividades)
      </h3>
      <div class="table-responsive">
        <table class="table table-hover align-middle aval-table mb-0">
          <thead>
            <tr>
              <th>Atividade / Roteiro</th>
              <th class="text-center">Peso</th>
              <th>Status</th>
              <th>Meu Link GitHub / Entrega</th>
              <th>Data</th>
              <th class="text-center">Nota</th>
              <th>Observação Docente</th>
            </tr>
          </thead>
          <tbody>
            ${entregasRows}
            ${blocoFinal}
          </tbody>
        </table>
      </div>
    </div>

    ${montarLegendaColunasHtml(entregas.map(e => ({
      id: e.roteiroId,
      curto: e.curto || e.roteiroId,
      codigo: e.codigo,
      titulo: e.titulo,
      descricao: e.descricao,
      origem: e.origem,
      peso: e.peso
    })), 'estudante')}
  `;
}

// ============================================================================
// SUBABA 1 (DOCENTE): ENTREGAS & NOTAS POR ROTEIRO (MATRIZ PRINCIPAL)
// ============================================================================

function montarSubabaEntregas(estado) {
  const fech = calcularFechamentoTurma(estado);
  const ativos = (estado.alunos || [])
    .filter(a => a.ativo !== false)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const roteiros = obterRoteirosAtivos(estado);
  const fechPorAluno = new Map(fech.linhas.map(l => [l.id, l]));

  if (filtroRoteiro !== 'todos' && !roteiros.some(r => r.id === filtroRoteiro)) {
    filtroRoteiro = 'todos';
  }

  const roteirosAlvo = filtroRoteiro === 'todos'
    ? roteiros
    : roteiros.filter(r => r.id === filtroRoteiro);

  let qtdEntregue = 0;
  let qtdPendente = 0;
  let qtdNao = 0;
  let qtdComLink = 0;
  ativos.forEach(a => {
    roteirosAlvo.forEach(r => {
      const ent = estado.entregas[`${r.id}|${a.id}`];
      if (!ent) return;
      if (ent.status === 'entregue') qtdEntregue++;
      else if (ent.status === 'pendente_conferencia') qtdPendente++;
      else if (ent.status === 'nao_entregue') qtdNao++;
      if (ent.link) qtdComLink++;
    });
  });

  const termo = buscaEntrega.trim().toLowerCase();
  const alunosFiltrados = ativos.filter(a => {
    if (termo && !a.nome.toLowerCase().includes(termo) && !String(a.matricula).includes(termo)) {
      return false;
    }
    if (filtroStatusEntrega !== 'todos') {
      return roteirosAlvo.some(r => {
        const reg = estado.entregas[`${r.id}|${a.id}`];
        const st = reg ? (reg.status || '') : '';
        return filtroStatusEntrega === 'aberto' ? st === '' : st === filtroStatusEntrega;
      });
    }
    return true;
  });

  const toolbar = `
    <div class="aval-kpi-grid mb-3">
      <div class="aval-kpi-card">
        <span class="aval-kpi-num">${ativos.length}</span>
        <span class="aval-kpi-lbl">Estudantes Ativos (SIGAA)</span>
      </div>
      <div class="aval-kpi-card">
        <span class="aval-kpi-num text-success">${qtdEntregue}</span>
        <span class="aval-kpi-lbl">Entregues</span>
      </div>
      <div class="aval-kpi-card">
        <span class="aval-kpi-num text-warning">${qtdPendente}</span>
        <span class="aval-kpi-lbl">Pendentes de Conferência</span>
      </div>
      <div class="aval-kpi-card">
        <span class="aval-kpi-num text-danger">${qtdNao}</span>
        <span class="aval-kpi-lbl">Não Entregues</span>
      </div>
      <div class="aval-kpi-card">
        <span class="aval-kpi-num text-primary">${qtdComLink}</span>
        <span class="aval-kpi-lbl">Links de Entrega</span>
      </div>
    </div>

    <div class="aval-toolbar mb-3">
      <div class="d-flex align-items-center gap-2 flex-wrap">
        <select id="avalSelectFiltroRoteiro" class="form-select form-select-sm aval-select-auto" aria-label="Filtrar roteiro">
          <option value="todos" ${filtroRoteiro === 'todos' ? 'selected' : ''}>Matriz Completa (${roteiros.length} roteiros)</option>
          ${roteiros.map(r => `<option value="${escapeHtml(r.id)}" ${filtroRoteiro === r.id ? 'selected' : ''}>${escapeHtml(r.codigo)} — ${escapeHtml(r.titulo)}</option>`).join('')}
        </select>
        <select id="avalSelectFiltroStatus" class="form-select form-select-sm aval-select-auto" aria-label="Filtrar status">
          <option value="todos" ${filtroStatusEntrega === 'todos' ? 'selected' : ''}>Todos os status</option>
          <option value="entregue" ${filtroStatusEntrega === 'entregue' ? 'selected' : ''}>Entregue</option>
          <option value="pendente_conferencia" ${filtroStatusEntrega === 'pendente_conferencia' ? 'selected' : ''}>Pendente de conferência</option>
          <option value="nao_entregue" ${filtroStatusEntrega === 'nao_entregue' ? 'selected' : ''}>Não entregue</option>
          <option value="aberto" ${filtroStatusEntrega === 'aberto' ? 'selected' : ''}>Em aberto</option>
        </select>
        <input type="search" id="avalBuscaEntrega" class="form-control form-control-sm aval-search-inp" value="${escapeHtml(buscaEntrega)}" placeholder="Buscar estudante ou matrícula...">
      </div>
      <div class="d-flex align-items-center gap-2 flex-wrap">
        <button type="button" class="btn btn-sm btn-outline-success" id="btnAvalNovoRoteiro">
          <i class="fa-solid fa-plus me-1"></i> Novo Roteiro
        </button>
        <button type="button" class="btn btn-sm btn-outline-primary" id="btnAvalImportarLote">
          <i class="fa-solid fa-file-import me-1"></i> Importar Lote (SIGAA / JSON)
        </button>
      </div>
    </div>
  `;

  if (filtroRoteiro !== 'todos') {
    const rot = roteiros.find(r => r.id === filtroRoteiro) || roteiros[0];
    const rowsDetalhe = alunosFiltrados.map((a, idx) => {
      const ent = estado.entregas[`${rot.id}|${a.id}`] || null;
      const linkSeguro = ent ? urlSeguraEntrega(ent.link) : '';
      const repoSeguro = urlSeguraEntrega(a.repoGithub);
      return `
        <tr>
          <td class="text-muted font-code">${idx + 1}</td>
          <td>
            <strong class="text-heading">${escapeHtml(a.nome)}</strong>
            <div class="d-flex align-items-center gap-2 flex-wrap mt-1">
              <span class="text-muted font-code fs-label">${escapeHtml(a.matricula)}</span>
              ${repoSeguro
                ? `<a href="${escapeHtml(repoSeguro)}" target="_blank" rel="noopener" class="aval-link-pill" style="padding: 1px 6px;"><i class="bi bi-github"></i> Repo</a>`
                : `<button type="button" class="btn btn-link btn-sm p-0 text-muted fs-label" data-edit-repo-aluno="${escapeHtml(a.id)}">+ repo</button>`}
            </div>
          </td>
          <td>${badgeStatusHtml(ent ? ent.status : '')}</td>
          <td>
            ${linkSeguro
              ? `<a href="${escapeHtml(linkSeguro)}" target="_blank" rel="noopener" class="aval-link-pill"><i class="bi bi-github"></i> ${escapeHtml(rotuloCurtoUrl(linkSeguro))}</a>`
              : '<span class="text-muted fs-small">Sem link</span>'}
          </td>
          <td class="text-muted fs-small">${formatarDataBr(ent ? ent.data : '')}</td>
          <td class="text-center"><strong class="text-heading">${formatarNota(ent ? ent.nota : null)}</strong></td>
          <td class="text-muted fs-small">${ent && ent.observacao ? escapeHtml(ent.observacao) : '—'}</td>
          <td class="text-end">
            <button type="button" class="btn btn-sm btn-outline-primary" data-edit-entrega="${escapeHtml(rot.id)}|${escapeHtml(a.id)}">
              <i class="fa-solid fa-pen-to-square"></i> Avaliar
            </button>
          </td>
        </tr>
      `;
    }).join('');

    return `
      ${toolbar}
      <div class="aval-card-box">
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
          <div>
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <h3 class="font-outfit fs-5 fw-bold text-heading mb-0">${escapeHtml(rot.codigo)} — ${escapeHtml(rot.titulo)}</h3>
              ${badgeOrigemHtml(rot.origem)}
            </div>
            <p class="text-muted fs-small mb-0 mt-1">
              Peso no cálculo: <strong>${rot.peso}</strong>
              ${rot.prazo ? ` • Prazo: <strong>${formatarDataBr(rot.prazo)}</strong>` : ''}
              • <span class="aval-selo ${rot.publicado ? 'pub' : ''}">${rot.publicado ? 'publicada' : 'rascunho'}</span>
            </p>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle aval-table mb-0">
            <thead>
              <tr>
                <th>#</th>
                <th>Estudante</th>
                <th>Status</th>
                <th>Link GitHub / Pages</th>
                <th>Data</th>
                <th class="text-center">Nota</th>
                <th>Observação</th>
                <th class="text-end">Ação</th>
              </tr>
            </thead>
            <tbody>${rowsDetalhe || '<tr><td colspan="8" class="text-center text-muted p-4">Nenhum estudante encontrado para este filtro.</td></tr>'}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  // Visão matriz completa: 19 ativos × Roteiros ativos + Média + Notificar
  const rowsMatriz = alunosFiltrados.map((a, idx) => {
    const calc = fechPorAluno.get(a.id);
    const repoSeguro = urlSeguraEntrega(a.repoGithub);
    const cels = roteiros.map(r => {
      const ent = estado.entregas[`${r.id}|${a.id}`] || null;
      const st = ent ? ent.status : '';
      const info = STATUS_ENTREGA_MAP[st] || STATUS_ENTREGA_MAP[''];
      const temLink = Boolean(ent && urlSeguraEntrega(ent.link));
      const notaTxt = ent && ent.nota !== null && ent.nota !== undefined ? formatarNota(ent.nota) : '';
      const tip = [
        `${a.nome} — ${r.codigo}`,
        `Status: ${info.rotulo}`,
        notaTxt ? `Nota: ${notaTxt}` : '',
        ent && ent.link ? `Link: ${ent.link}` : '',
        ent && ent.observacao ? `Obs: ${ent.observacao}` : ''
      ].filter(Boolean).join('\n');

      return `
        <td class="text-center">
          <button type="button" class="aval-celula ${info.classe}" data-edit-entrega="${escapeHtml(r.id)}|${escapeHtml(a.id)}" title="${escapeHtml(tip)}">
            <span class="aval-celula-top">
              <i class="${info.icone}"></i>
              ${notaTxt ? `<strong>${notaTxt}</strong>` : `<span>${escapeHtml(info.curto)}</span>`}
            </span>
            ${temLink ? '<span class="aval-celula-sub"><i class="bi bi-github"></i> link</span>' : (notaTxt ? `<span class="aval-celula-sub">${escapeHtml(info.curto)}</span>` : '')}
          </button>
        </td>
      `;
    }).join('');

    return `
      <tr>
        <td class="text-muted font-code">${idx + 1}</td>
        <td>
          <strong class="text-heading">${escapeHtml(a.nome)}</strong>
          <div class="d-flex align-items-center gap-2 flex-wrap mt-1">
            <span class="text-muted font-code fs-label">${escapeHtml(a.matricula)}</span>
            ${repoSeguro
              ? `<a href="${escapeHtml(repoSeguro)}" target="_blank" rel="noopener" class="aval-link-pill" style="padding: 1px 6px;" title="${escapeHtml(repoSeguro)}"><i class="bi bi-github"></i> Repo</a>`
              : `<button type="button" class="btn btn-link btn-sm p-0 text-muted fs-label" data-edit-repo-aluno="${escapeHtml(a.id)}" title="Cadastrar repositório GitHub principal do estudante">+ repo</button>`}
          </div>
        </td>
        ${cels}
        <td class="text-center">
          <strong class="font-outfit text-heading">${formatarNota(calc ? calc.mediaFinal : null)}</strong>
          ${calc && calc.parcial ? '<div><span class="aval-selo parcial">parcial</span></div>' : ''}
        </td>
        <td class="text-end">
          <div class="d-inline-flex gap-1">
            <button type="button" class="btn btn-sm btn-outline-warning" data-novo-aviso-aluno="${escapeHtml(a.id)}" title="Enviar aviso de sobreposição (lembrete de pendência) direcionado a este estudante">
              <i class="fa-solid fa-bell"></i>
            </button>
            <button type="button" class="btn btn-sm btn-outline-secondary" data-notificar-aluno="${escapeHtml(a.id)}" title="Enviar e-mail individual de devolutiva via Apps Script">
              <i class="fa-solid fa-envelope"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  return `
    ${toolbar}
    <div class="aval-card-box">
      <p class="text-muted fs-small mb-3">
        Clique em qualquer célula para registrar status, link do GitHub, data, observação e nota (direta ou pela rubrica 4 × 2,5 pts). Clique em <strong>+ repo</strong> para vincular o repositório GitHub principal de cada estudante.
      </p>
      <div class="table-responsive">
        <table class="table table-hover align-middle aval-table mb-0">
          <thead>
            <tr>
              <th>#</th>
              <th>Estudante (${ativos.length} ativos)</th>
              ${roteiros.map(r => `
                <th class="text-center">
                  <div>${escapeHtml(r.curto)}</div>
                  <div class="text-muted fw-normal fs-label">p.${r.peso}${r.prazo ? ' · ' + formatarDataBr(r.prazo).slice(0, 5) : ''}</div>
                  <span class="aval-selo ${r.publicado ? 'pub' : ''}">${r.publicado ? 'publicada' : 'rascunho'}</span>
                </th>
              `).join('')}
              <th class="text-center">Média</th>
              <th class="text-end">E-mail</th>
            </tr>
          </thead>
          <tbody>${rowsMatriz || `<tr><td colspan="${roteiros.length + 4}" class="text-center text-muted p-4">Nenhum estudante encontrado.</td></tr>`}</tbody>
        </table>
      </div>
    </div>
    ${montarPainelAvisosDocente(estado, ativos)}
    ${montarLegendaColunasHtml(roteiros, 'docente')}
  `;
}

function montarPainelAvisosDocente(estado, ativos) {
  const avisosAtivos = (estado.avisos || []).filter(av => av && av.ativo !== false);
  const vistos = estado.vistos || [];
  const mapaAlunos = new Map((estado.alunos || []).map(a => [String(a.id), a.nome]));

  const linhas = avisosAtivos.map(av => {
    const itemId = `aviso:${av.id}`;
    const vistosAviso = vistos.filter(v => v.itemId === itemId);
    const destinoTxt = av.alvoTipo === 'aluno'
      ? (mapaAlunos.get(String(av.alunoId)) || `Estudante #${av.alunoId}`)
      : `Toda a turma (${ativos.length} ativos)`;
    let cienciaHtml = '';
    if (av.alvoTipo === 'aluno') {
      const reg = vistosAviso.find(v => String(v.alunoId) === String(av.alunoId));
      cienciaHtml = reg
        ? `<span class="aval-status-pill aval-st-entregue"><i class="fa-solid fa-check"></i> ${escapeHtml(reg.acao)} em ${escapeHtml(formatarDataHoraBr(reg.vistoEm))}</span>`
        : '<span class="aval-status-pill aval-st-pendente"><i class="fa-solid fa-hourglass-half"></i> Aguardando ciência</span>';
    } else {
      cienciaHtml = `<span class="aval-selo ${vistosAviso.length > 0 ? 'pub' : ''}">${vistosAviso.length}/${ativos.length} marcaram visto</span>`;
    }
    return `
      <tr>
        <td>
          <strong class="text-heading">${escapeHtml(av.titulo)}</strong>
          <div class="text-muted fs-label">${escapeHtml(av.mensagem.slice(0, 140))}${av.mensagem.length > 140 ? '…' : ''}</div>
        </td>
        <td class="fs-small">${escapeHtml(destinoTxt)}</td>
        <td>${cienciaHtml}</td>
        <td class="text-end">
          <button type="button" class="btn btn-sm btn-outline-danger" data-remover-aviso="${escapeHtml(av.id)}" title="Encerrar aviso para que não apareça mais">
            <i class="fa-solid fa-xmark me-1"></i> Encerrar
          </button>
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="aval-card-box mt-3">
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
        <div>
          <h4 class="font-outfit fs-body fw-bold text-heading mb-0">
            <i class="fa-solid fa-bell text-warning me-1"></i> Avisos Direcionados (Sobreposição para Estudantes)
          </h4>
          <p class="text-muted fs-label mb-0">Aparecem automaticamente na tela do estudante ao entrar até que ele clique em <strong>Marcar como visto / resolvido</strong>.</p>
        </div>
        <button type="button" class="btn btn-sm btn-outline-warning" id="btnAvalNovoAvisoPainel">
          <i class="fa-solid fa-plus me-1"></i> Novo Aviso Direcionado
        </button>
      </div>
      ${avisosAtivos.length
        ? `<div class="table-responsive">
            <table class="table table-sm align-middle aval-table mb-0">
              <thead>
                <tr>
                  <th>Aviso</th>
                  <th>Destinatário</th>
                  <th>Ciência / Resolução</th>
                  <th class="text-end">Ação</th>
                </tr>
              </thead>
              <tbody>${linhas}</tbody>
            </table>
          </div>`
        : '<p class="text-muted fs-small mb-0">Nenhum aviso direcionado ativo no momento. As pendências de entrega sem link continuam aparecendo automaticamente para cada estudante.</p>'}
    </div>
  `;
}

// ============================================================================
// SUBABA 2 (DOCENTE): FECHAMENTO, PUBLICAÇÃO & EXPORTAÇÃO SIGAA
// ============================================================================

function montarSubabaFechamento(estado) {
  const fech = calcularFechamentoTurma(estado);
  const rots = fech.roteirosCalc;
  const pub = estado.publicacao || {};
  const somaPesos = rots.reduce((t, r) => t + (Number(r.peso) || 0), 0);

  const formulaTxt = rots.length
    ? rots.map(r => `${r.curto} (p.${r.peso})`).join(' + ')
    : 'Nenhum roteiro ativo com peso > 0';

  const linhasFech = fech.linhas.map((l, idx) => {
    let sitBadge = '<span class="aval-selo">Sem nota</span>';
    if (l.mediaFinal !== null) {
      if (l.parcial) {
        sitBadge = `<span class="aval-selo parcial" title="Falta lançar: ${escapeHtml(l.faltando.join(', '))}">Parcial (${l.avaliados}/${l.totalRoteiros})</span>`;
      } else if (l.mediaFinal >= 6.0) {
        sitBadge = '<span class="aval-status-pill aval-st-entregue">Aprovado</span>';
      } else {
        sitBadge = '<span class="aval-status-pill aval-st-nao">Recuperação</span>';
      }
    }
    return `
      <tr>
        <td class="text-muted font-code">${idx + 1}</td>
        <td class="font-code fs-small text-muted">${escapeHtml(l.matricula)}</td>
        <td><strong class="text-heading">${escapeHtml(l.nome)}</strong></td>
        ${rots.map(r => {
          const info = l.porRoteiro[r.id];
          return `<td class="text-center">${formatarNota(info ? info.nota : null)}</td>`;
        }).join('')}
        <td class="text-center"><strong class="font-outfit text-heading">${formatarNota(l.mediaFinal)}</strong></td>
        <td class="text-center">${sitBadge}</td>
      </tr>
    `;
  }).join('');

  const linhasPubRot = obterRoteirosAtivos(estado).map(r => {
    const isPub = Boolean(r.publicado);
    const pct = somaPesos > 0 ? Math.round(((Number(r.peso) || 0) / somaPesos) * 1000) / 10 : 0;
    return `
      <tr>
        <td>
          <strong>${escapeHtml(r.codigo)}</strong> — ${escapeHtml(r.titulo)}
          <span class="text-muted fs-label ms-1">(peso ${r.peso} · ${String(pct).replace('.', ',')}%)</span>
        </td>
        <td><span class="aval-selo ${isPub ? 'pub' : ''}">${isPub ? 'publicada' : 'rascunho'}</span></td>
        <td class="text-end">
          <button type="button" class="btn btn-sm ${isPub ? 'btn-outline-secondary' : 'btn-outline-success'}"
            data-pub-tipo="roteiro" data-pub-alvo="${escapeHtml(r.id)}" data-pub-novo="${isPub ? '0' : '1'}">
            ${isPub ? 'Recolher' : 'Publicar'}
          </button>
        </td>
      </tr>
    `;
  }).join('');

  const histRows = (estado.historico || []).slice(0, 25).map(h => `
    <tr>
      <td class="font-code fs-label text-muted">${formatarDataHoraBr(h.data)}</td>
      <td class="fs-small">${escapeHtml(h.docente)}</td>
      <td class="fs-small"><strong>${escapeHtml(h.item)}</strong></td>
      <td class="fs-small">${escapeHtml(h.alvo)}</td>
      <td class="fs-small text-muted">${escapeHtml(h.de || '—')} → <strong class="text-heading">${escapeHtml(h.para || '—')}</strong></td>
    </tr>
  `).join('');

  return `
    <div class="pi-formula-box mb-3">
      <div>
        <strong><i class="fa-solid fa-calculator text-success me-1"></i> Fórmula Ativa (100% Roteiros &amp; Entregas):</strong>
        <span>MF = média ponderada de ${escapeHtml(formulaTxt)}. Roteiros sem nota ficam fora do denominador e a média aparece como <em>Parcial</em>.</span>
      </div>
      <span class="badge-pill badge-pill-green">Aprovação Direta: MF &ge; 6,0</span>
    </div>

    <div class="aval-kpi-grid mb-3">
      <div class="aval-kpi-card">
        <span class="aval-kpi-num">${fech.totalAtivos}</span>
        <span class="aval-kpi-lbl">Ativos no SIGAA (${fech.totalInativos} inativos fora)</span>
      </div>
      <div class="aval-kpi-card">
        <span class="aval-kpi-num text-primary">${fech.mediaGeral !== null ? fech.mediaGeral.toFixed(2).replace('.', ',') : '—'}</span>
        <span class="aval-kpi-lbl">Média Geral (notas lançadas)</span>
      </div>
      <div class="aval-kpi-card">
        <span class="aval-kpi-num text-success">${fech.aprovados}</span>
        <span class="aval-kpi-lbl">MF &ge; 6,0</span>
      </div>
      <div class="aval-kpi-card">
        <span class="aval-kpi-num text-danger">${fech.recuperacao}</span>
        <span class="aval-kpi-lbl">MF &lt; 6,0</span>
      </div>
      <div class="aval-kpi-card">
        <span class="aval-kpi-num text-muted">${fech.semNota}</span>
        <span class="aval-kpi-lbl">Sem Nota Lançada</span>
      </div>
    </div>

    <div class="aval-card-box mb-4">
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div>
          <h3 class="font-outfit fs-5 fw-bold text-heading mb-0">Planilha Consolidada para o SIGAA (${fech.totalAtivos} ativos)</h3>
          <p class="text-muted fs-small mb-0">Notas com 1 casa decimal por roteiro ativo. Estudantes inativos ficam automaticamente fora.</p>
        </div>
        <div class="d-flex gap-2 flex-wrap">
          <button type="button" class="btn-action btn-outline-action" id="btnAvalCopiarSigaa">
            <i class="fa-solid fa-copy text-primary"></i> Copiar Tabela (TSV)
          </button>
          <button type="button" class="btn-action btn-outline-action" id="btnAvalBaixarCsv">
            <i class="fa-solid fa-file-csv text-success"></i> Baixar CSV SIGAA
          </button>
        </div>
      </div>

      <div class="table-responsive">
        <table class="table table-hover align-middle aval-table mb-0">
          <thead>
            <tr>
              <th>#</th>
              <th>Matrícula</th>
              <th>Estudante</th>
              ${rots.map(r => `<th class="text-center">${escapeHtml(r.curto)}<div class="fw-normal text-muted fs-label">p.${r.peso}</div></th>`).join('')}
              <th class="text-center">Média Final</th>
              <th class="text-center">Situação</th>
            </tr>
          </thead>
          <tbody>${linhasFech}</tbody>
        </table>
      </div>
      <textarea id="avalTsvFallback" class="form-control form-control-sm font-code mt-3 d-none" rows="5" readonly></textarea>
    </div>

    ${montarLegendaColunasHtml(rots, 'fechamento')}

    <div class="aval-card-box mb-4 mt-4">
      <h3 class="font-outfit fs-5 fw-bold text-heading mb-1">
        <i class="fa-solid fa-eye text-primary me-1"></i> Controle de Publicação para os Estudantes (Padrão PI-II)
      </h3>
      <p class="text-muted fs-small mb-3">
        Enquanto estiver em <strong>rascunho</strong>, somente docentes veem as notas e observações. Após publicar (em 2 cliques), cada estudante autenticado vê exclusivamente seus próprios dados.
      </p>
      <div class="table-responsive">
        <table class="table table-sm align-middle aval-table mb-0">
          <thead>
            <tr>
              <th>Roteiro / Consolidação</th>
              <th>Visibilidade</th>
              <th class="text-end">Ação</th>
            </tr>
          </thead>
          <tbody>
            ${linhasPubRot}
            <tr class="aval-row-total">
              <td><strong>Nota Final Consolidada (MF)</strong></td>
              <td><span class="aval-selo ${pub.final ? 'pub' : ''}">${pub.final ? 'publicada' : 'rascunho'}</span></td>
              <td class="text-end">
                <button type="button" class="btn btn-sm ${pub.final ? 'btn-outline-secondary' : 'btn-outline-success'}"
                  data-pub-tipo="final" data-pub-alvo="final" data-pub-novo="${pub.final ? '0' : '1'}">
                  ${pub.final ? 'Recolher' : 'Publicar'}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <details class="aval-card-box">
      <summary class="fw-bold font-outfit text-heading" style="cursor: pointer;">
        <i class="fa-solid fa-clock-rotate-left text-muted me-1"></i> Histórico de Alterações (${(estado.historico || []).length})
      </summary>
      <div class="table-responsive mt-3">
        ${histRows
          ? `<table class="table table-sm align-middle aval-table mb-0">
              <thead><tr><th>Data</th><th>Docente</th><th>Item</th><th>Alvo</th><th>Alteração</th></tr></thead>
              <tbody>${histRows}</tbody>
            </table>`
          : '<p class="text-muted fs-small mb-0">Nenhuma alteração registrada ainda.</p>'}
      </div>
    </details>
  `;
}

// ============================================================================
// SUBABA 3 (DOCENTE): ROTEIROS & PESOS EDITÁVEIS (+ NOVO ROTEIRO)
// ============================================================================

function montarSubabaConfig(estado) {
  const roteiros = estado.roteiros || [];
  const somaRoteiros = roteiros.filter(r => r.ativo).reduce((t, r) => t + (Number(r.peso) || 0), 0);

  return `
    <form id="formAvalConfigPesos" class="aval-card-box mb-4">
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div>
          <h3 class="font-outfit fs-5 fw-bold text-heading mb-1">
            <i class="fa-solid fa-sliders text-primary me-1"></i> Roteiros Avaliados &amp; Pesos Editáveis
          </h3>
          <p class="text-muted fs-small mb-0">
            A média final é 100% ponderada pelos roteiros ativos abaixo (pesos iguais = 1 por padrão). Adicione novos roteiros conforme forem liberados no repositório da turma ou desmarque <em>Ativo</em> para retirar um item do cálculo sem apagar o histórico.
          </p>
        </div>
        <div class="d-flex gap-2 flex-wrap">
          <button type="button" class="btn btn-sm btn-success" id="btnAvalNovoRoteiroConfig">
            <i class="fa-solid fa-plus me-1"></i> Novo Roteiro
          </button>
          <button type="button" class="btn btn-sm btn-outline-primary" id="btnAvalRestaurarPadraoSemestre" title="Garante todas as 8 atividades oficiais do semestre (R01 a R06-P2 + SNCT)">
            <i class="fa-solid fa-list-check me-1"></i> Restaurar 8 do Semestre
          </button>
          <button type="button" class="btn btn-sm btn-outline-secondary" id="btnAvalIgualarPesos">
            <i class="fa-solid fa-equals me-1"></i> Igualar Pesos (= 1)
          </button>
        </div>
      </div>

      <div class="table-responsive mb-3">
        <table class="table table-sm align-middle aval-table mb-0">
          <thead>
            <tr>
              <th>Código</th>
              <th>Título</th>
              <th>Origem</th>
              <th>Prazo</th>
              <th class="text-center">Peso</th>
              <th class="text-center">Fatia da MF</th>
              <th class="text-center">Ativo</th>
              <th class="text-end">Ação</th>
            </tr>
          </thead>
          <tbody>
            ${roteiros.map(r => {
              const fatia = r.ativo && somaRoteiros > 0 ? Math.round((Number(r.peso) / somaRoteiros) * 1000) / 10 : 0;
              return `
                <tr data-rot-config="${escapeHtml(r.id)}">
                  <td style="min-width: 145px;">
                    <input type="text" class="form-control form-control-sm fw-semibold" name="codigo_${escapeHtml(r.id)}" value="${escapeHtml(r.codigo)}" aria-label="Código ${escapeHtml(r.id)}">
                    <div class="text-muted font-code fs-label mt-1">ID: ${escapeHtml(r.id)}</div>
                  </td>
                  <td style="min-width: 210px;">
                    <input type="text" class="form-control form-control-sm" name="titulo_${escapeHtml(r.id)}" value="${escapeHtml(r.titulo)}" aria-label="Título ${escapeHtml(r.id)}">
                    <input type="text" class="form-control form-control-sm mt-1 text-muted" name="descricao_${escapeHtml(r.id)}" value="${escapeHtml(r.descricao || '')}" placeholder="Legenda / descrição curta da coluna..." aria-label="Legenda ${escapeHtml(r.id)}">
                  </td>
                  <td style="min-width: 155px;">
                    <select class="form-select form-select-sm" name="origem_${escapeHtml(r.id)}" aria-label="Origem ${escapeHtml(r.id)}">
                      <option value="repositorio" ${r.origem === 'repositorio' ? 'selected' : ''}>Repositório GitHub</option>
                      <option value="sigaa" ${r.origem === 'sigaa' ? 'selected' : ''}>Entrega no SIGAA</option>
                      <option value="snct" ${r.origem === 'snct' ? 'selected' : ''}>Extensão SNCT</option>
                    </select>
                  </td>
                  <td>
                    <input type="date" class="form-control form-control-sm" name="prazo_${escapeHtml(r.id)}" value="${escapeHtml(r.prazo || '')}" aria-label="Prazo ${escapeHtml(r.id)}">
                  </td>
                  <td class="text-center" style="width: 90px;">
                    <input type="number" step="0.5" min="0" max="100" class="form-control form-control-sm text-center" name="peso_rot_${escapeHtml(r.id)}" value="${r.peso}" aria-label="Peso ${escapeHtml(r.id)}">
                  </td>
                  <td class="text-center fw-bold text-primary fs-small" data-fatia-rot="${escapeHtml(r.id)}">${r.ativo ? `${String(fatia).replace('.', ',')}%` : '—'}</td>
                  <td class="text-center">
                    <input type="checkbox" class="form-check-input" name="ativo_rot_${escapeHtml(r.id)}" ${r.ativo ? 'checked' : ''} aria-label="${escapeHtml(r.codigo)} ativo">
                  </td>
                  <td class="text-end">
                    <button type="button" class="btn btn-sm btn-outline-danger" data-remover-roteiro="${escapeHtml(r.id)}" title="Remover roteiro sem entregas lançadas">
                      <i class="fa-solid fa-trash-can"></i>
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>

      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 pt-2 border-top">
        <span id="avalSomaPesosStatus" class="fw-bold fs-small text-muted"></span>
        <button type="submit" class="btn-action btn-primary-action" id="btnAvalSalvarPesos">
          <i class="fa-solid fa-floppy-disk"></i> Salvar Roteiros &amp; Pesos
        </button>
      </div>
    </form>
  `;
}

// ============================================================================
// SUBABA 4 (DOCENTE): TURMA SIGAA & REPOSITÓRIOS GITHUB (19 ATIVOS + 5 INATIVOS)
// ============================================================================

function montarSubabaAlunos(estado) {
  const todos = (estado.alunos || []).slice().sort((a, b) => {
    if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });
  const ativos = todos.filter(a => a.ativo !== false);
  const inativos = todos.filter(a => a.ativo === false);
  const comRepo = ativos.filter(a => Boolean(urlSeguraEntrega(a.repoGithub))).length;

  return `
    <div class="aval-card-box">
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div>
          <h3 class="font-outfit fs-5 fw-bold text-heading mb-1">
            <i class="fa-solid fa-users text-primary me-1"></i> Turma Oficial SIGAA (${ativos.length} ativos · ${inativos.length} inativos)
          </h3>
          <p class="text-muted fs-small mb-0">
            Cadastre o repositório GitHub principal de cada estudante (armazenado apenas na planilha privada). Repositórios vinculados: <strong>${comRepo}/${ativos.length}</strong>.
          </p>
        </div>
        <button type="button" class="btn btn-sm btn-outline-primary" id="btnAvalImportarReposLote">
          <i class="bi bi-github me-1"></i> Importar Repositórios em Lote
        </button>
      </div>

      <div class="table-responsive">
        <table class="table table-hover align-middle aval-table mb-0">
          <thead>
            <tr>
              <th>Estudante</th>
              <th>Matrícula</th>
              <th>Repositório GitHub Principal</th>
              <th class="text-center">Situação SIGAA</th>
              <th class="text-end">Ativo no Cálculo</th>
            </tr>
          </thead>
          <tbody>
            ${todos.map(a => {
              const repoSeguro = urlSeguraEntrega(a.repoGithub);
              return `
                <tr class="${a.ativo === false ? 'aval-row-inativo' : ''}">
                  <td>
                    <strong class="text-heading">${escapeHtml(a.nome)}</strong>
                    <div class="font-code fs-label text-muted">${escapeHtml(a.email || '—')}</div>
                  </td>
                  <td class="font-code fs-small text-muted">${escapeHtml(a.matricula || '—')}</td>
                  <td>
                    <div class="d-flex align-items-center gap-2 flex-wrap">
                      ${repoSeguro
                        ? `<a href="${escapeHtml(repoSeguro)}" target="_blank" rel="noopener" class="aval-link-pill"><i class="bi bi-github"></i> ${escapeHtml(rotuloCurtoUrl(repoSeguro))}</a>`
                        : '<span class="text-muted fs-small">Não cadastrado</span>'}
                      <button type="button" class="btn btn-sm btn-outline-secondary" data-edit-repo-aluno="${escapeHtml(a.id)}" title="Editar repositório GitHub principal">
                        <i class="fa-solid fa-pen"></i>
                      </button>
                    </div>
                  </td>
                  <td class="text-center">
                    ${a.ativo !== false
                      ? '<span class="aval-status-pill aval-st-entregue">Ativo (SIGAA)</span>'
                      : '<span class="aval-selo">Inativo (fora do SIGAA)</span>'}
                  </td>
                  <td class="text-end">
                    <div class="form-check form-switch d-inline-flex align-items-center justify-content-end m-0">
                      <input class="form-check-input" type="checkbox" role="switch"
                        data-toggle-aluno-ativo="${escapeHtml(a.id)}" ${a.ativo !== false ? 'checked' : ''}
                        aria-label="Alternar ativo para ${escapeHtml(a.nome)}">
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ============================================================================
// SUBABA 5 (TODOS): MATRIZ OFICIAL DE RUBRICAS CONTEXTUAIS
// ============================================================================

function montarSubabaMatriz() {
  const modelo = MATRIZES_RUBRICA[matrizSelecionada] || MATRIZES_RUBRICA.A4_ROTEIROS;
  const rotulosCurto = {
    A4_ROTEIROS: 'Roteiros Práticos',
    A3_PROJETO: 'Vitrine Full-Stack',
    A2_SNCT: 'Extensão SNCT'
  };
  const botoes = ['A4_ROTEIROS', 'A3_PROJETO', 'A2_SNCT']
    .filter(k => MATRIZES_RUBRICA[k])
    .map(k => {
      const m = MATRIZES_RUBRICA[k];
      return `
        <button type="button" class="btn btn-sm ${m.id === modelo.id ? 'btn-primary' : 'btn-outline-secondary'}" data-select-matriz="${m.id}">
          <i class="bi ${m.icone} me-1"></i> ${escapeHtml(rotulosCurto[m.id] || m.id)}
        </button>
      `;
    }).join('');

  return `
    <div class="aval-card-box">
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div>
          <h3 class="font-outfit fs-5 fw-bold text-heading mb-1">
            <i class="bi ${modelo.icone} text-primary me-1"></i> ${escapeHtml(modelo.rotulo.replace(/\s*\(Instrumento[^)]*\)/i, ''))}
          </h3>
          <p class="text-muted fs-small mb-0">Critérios formativos estruturados em 4 dimensões (0,5 a 2,5 pontos cada = 10,0 pontos) — utilizáveis diretamente no lançamento de cada roteiro.</p>
        </div>
        <div class="d-flex gap-2 flex-wrap">${botoes}</div>
      </div>

      <div class="table-responsive">
        <table class="table table-sm align-middle aval-table mb-0">
          <thead>
            <tr>
              <th style="width: 22%;">Dimensão</th>
              <th style="width: 19.5%;">Insuficiente (0,5)</th>
              <th style="width: 19.5%;">Em Desenv. (1,2)</th>
              <th style="width: 19.5%;">Conforme (2,0)</th>
              <th style="width: 19.5%;">Excelente (2,5)</th>
            </tr>
          </thead>
          <tbody>
            ${modelo.dimensoes.map(d => `
              <tr>
                <td>
                  <strong class="text-heading">${escapeHtml(d.titulo)}</strong>
                  <div class="text-muted fs-label mt-1">${escapeHtml(d.descricao)}</div>
                </td>
                ${d.niveis.map((n, idx) => `
                  <td class="${idx === 3 ? 'text-heading fw-semibold' : 'text-muted'} fs-small">${escapeHtml(n.desc)}</td>
                `).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ============================================================================
// MODAIS INTERATIVOS (ENTREGA+RUBRICA, NOVO ROTEIRO, REPO, LOTES, NOTIFICAÇÃO)
// ============================================================================

function garantirModalContainer() {
  if (document.getElementById('avalModalOverlay')) return;
  const div = document.createElement('div');
  div.id = 'avalModalOverlay';
  div.className = 'app-modal-overlay';
  div.innerHTML = `
    <div class="app-modal-container aval-modal-box" role="dialog" aria-modal="true" aria-labelledby="avalModalTitulo">
      <div class="app-modal-header">
        <div>
          <h3 class="font-outfit fs-5 fw-bold text-heading mb-0" id="avalModalTitulo">Avaliação</h3>
          <div class="text-muted fs-small" id="avalModalSubtitulo"></div>
        </div>
        <button type="button" class="btn-close" id="avalModalFecharBtn" aria-label="Fechar"></button>
      </div>
      <div class="app-modal-body" id="avalModalCorpo"></div>
    </div>
  `;
  div.addEventListener('click', e => {
    if (e.target === div) fecharModalAvaliacao();
  });
  document.body.appendChild(div);
  const btnFechar = document.getElementById('avalModalFecharBtn');
  if (btnFechar) btnFechar.addEventListener('click', fecharModalAvaliacao);
}

function abrirModalAvaliacao(titulo, subtitulo, corpoHtml) {
  garantirModalContainer();
  const ov = document.getElementById('avalModalOverlay');
  document.getElementById('avalModalTitulo').textContent = titulo;
  document.getElementById('avalModalSubtitulo').textContent = subtitulo || '';
  const corpo = document.getElementById('avalModalCorpo');
  corpo.innerHTML = corpoHtml;
  ov.classList.add('active');
  return corpo;
}

export function fecharModalAvaliacao() {
  const ov = document.getElementById('avalModalOverlay');
  if (ov) ov.classList.remove('active');
}

function abrirModalEntrega(roteiroId, alunoId) {
  const estado = obterEstadoDocente();
  const rot = estado.roteiros.find(r => r.id === roteiroId);
  const aluno = estado.alunos.find(a => a.id === String(alunoId));
  if (!rot || !aluno) return;

  const ent = estado.entregas[`${roteiroId}|${alunoId}`] || {
    status: '',
    link: '',
    data: '',
    observacao: '',
    nota: null
  };
  const repoAluno = urlSeguraEntrega(aluno.repoGithub);
  const rubrica = MATRIZES_RUBRICA.A4_ROTEIROS;

  const rubricaHtml = rubrica ? `
    <details class="mb-3 p-3 rounded border" style="background: var(--bg-card-hover);">
      <summary class="fs-small fw-bold text-heading" style="cursor: pointer;">
        <i class="bi ${rubrica.icone} text-primary me-1"></i> Preenchimento opcional por Rubrica (4 × 2,5 pts)
      </summary>
      <div class="mt-2">
        ${rubrica.dimensoes.map((dim, idx) => `
          <div class="mb-2">
            <div class="fs-label fw-bold text-heading mb-1">${escapeHtml(dim.titulo)}</div>
            <div class="d-flex gap-1 flex-wrap">
              ${dim.niveis.map(n => `
                <button type="button" class="btn btn-sm btn-outline-secondary aval-dim-btn"
                  data-dim-idx="${idx}" data-dim-val="${n.valor}">
                  ${escapeHtml(n.rotulo)}
                </button>
              `).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    </details>
  ` : '';

  const corpo = abrirModalAvaliacao(
    `${rot.codigo} — ${aluno.nome}`,
    `${rot.titulo} • Peso ${rot.peso}${rot.prazo ? ` • Prazo: ${formatarDataBr(rot.prazo)}` : ''}`,
    `
      <form id="formAvalEntrega">
        ${repoAluno ? `
          <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 p-2 px-3 rounded border mb-3" style="background: var(--bg-card-hover);">
            <span class="fs-small">
              <i class="bi bi-github me-1"></i> Repositório principal:
              <a href="${escapeHtml(repoAluno)}" target="_blank" rel="noopener" class="fw-semibold">${escapeHtml(rotuloCurtoUrl(repoAluno))}</a>
            </span>
            <button type="button" class="btn btn-sm btn-outline-primary" id="btnAvalUsarRepoPrincipal">Usar no campo link</button>
          </div>
        ` : ''}

        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label for="avalEntStatus" class="form-label fw-bold fs-small">Status da Entrega</label>
            <select id="avalEntStatus" name="status" class="form-select">
              ${STATUS_ENTREGA_LISTA.map(st => `<option value="${st.id}" ${ent.status === st.id ? 'selected' : ''}>${escapeHtml(st.rotulo)}</option>`).join('')}
            </select>
          </div>
          <div class="col-md-3">
            <label for="avalEntData" class="form-label fw-bold fs-small">Data da Entrega</label>
            <input type="date" id="avalEntData" name="data" class="form-control" value="${escapeHtml(ent.data || '')}">
          </div>
          <div class="col-md-3">
            <label for="avalEntNota" class="form-label fw-bold fs-small">Nota (0 a 10)</label>
            <input type="text" inputmode="decimal" id="avalEntNota" name="nota" class="form-control" value="${escapeHtml(campoNota(ent.nota))}" placeholder="vazio = sem nota">
          </div>
        </div>

        ${rubricaHtml}

        <div class="mb-3">
          <label for="avalEntLink" class="form-label fw-bold fs-small">Link do GitHub / GitHub Pages desta entrega</label>
          <div class="input-group">
            <input type="url" id="avalEntLink" name="link" class="form-control font-code" value="${escapeHtml(ent.link || '')}" placeholder="https://github.com/usuario/repositorio ou https://usuario.github.io/...">
            ${urlSeguraEntrega(ent.link) ? `<a href="${escapeHtml(urlSeguraEntrega(ent.link))}" target="_blank" rel="noopener" class="btn btn-outline-secondary">Abrir</a>` : ''}
          </div>
        </div>

        <div class="mb-3">
          <label for="avalEntObs" class="form-label fw-bold fs-small">Observação / Devolutiva (visível ao estudante após publicar)</label>
          <textarea id="avalEntObs" name="observacao" class="form-control" rows="3" maxlength="600" placeholder="Ex.: Código validado no repositório; ajustar responsividade...">${escapeHtml(ent.observacao || '')}</textarea>
        </div>

        <div id="avalModalErro" class="alert alert-danger py-2 fs-small d-none"></div>
        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <button type="button" class="btn btn-outline-secondary" id="btnAvalModalCancelar">Cancelar</button>
          <button type="submit" class="btn btn-success" id="btnAvalModalSalvar"><i class="fa-solid fa-floppy-disk me-1"></i> Salvar Entrega &amp; Nota</button>
        </div>
      </form>
    `
  );

  const btnUsarRepo = corpo.querySelector('#btnAvalUsarRepoPrincipal');
  if (btnUsarRepo && repoAluno) {
    btnUsarRepo.onclick = () => {
      const inp = corpo.querySelector('#avalEntLink');
      if (inp) inp.value = repoAluno;
    };
  }

  const dimsSelecionadas = {};
  corpo.querySelectorAll('.aval-dim-btn').forEach(b => {
    b.onclick = () => {
      const idx = Number(b.dataset.dimIdx);
      const val = Number(b.dataset.dimVal);
      dimsSelecionadas[`dim${idx}`] = val;
      corpo.querySelectorAll(`.aval-dim-btn[data-dim-idx="${idx}"]`).forEach(o => {
        o.className = `btn btn-sm ${o === b ? 'btn-primary' : 'btn-outline-secondary'} aval-dim-btn`;
      });
      const vals = Object.values(dimsSelecionadas).map(Number).filter(n => !Number.isNaN(n));
      if (vals.length > 0) {
        const soma = vals.reduce((t, x) => t + x, 0);
        corpo.querySelector('#avalEntNota').value = formatarNota(Math.min(10, soma));
      }
    };
  });

  corpo.querySelector('#btnAvalModalCancelar').onclick = fecharModalAvaliacao;
  corpo.querySelector('#formAvalEntrega').onsubmit = async (e) => {
    e.preventDefault();
    const btn = corpo.querySelector('#btnAvalModalSalvar');
    const errBox = corpo.querySelector('#avalModalErro');
    errBox.classList.add('d-none');
    btn.disabled = true;
    try {
      const fd = new FormData(e.target);
      await salvarEntregaRoteiro({
        alunoId: aluno.id,
        roteiroId: rot.id,
        status: fd.get('status'),
        data: fd.get('data'),
        nota: fd.get('nota'),
        link: fd.get('link'),
        observacao: fd.get('observacao')
      });
      fecharModalAvaliacao();
      renderizarAbaAvaliacao();
      showToast('Entrega salva', `${rot.codigo} de ${aluno.nome} atualizado.`, 'fa-solid fa-circle-check text-success');
    } catch (err) {
      errBox.textContent = err.message || 'Erro ao salvar entrega.';
      errBox.classList.remove('d-none');
      btn.disabled = false;
    }
  };
}

function abrirModalNovoRoteiro() {
  const estado = obterEstadoDocente();
  const proxId = gerarProximoIdRoteiro(estado.roteiros);
  const num = proxId.replace(/^R/, '');

  const corpo = abrirModalAvaliacao(
    'Adicionar Novo Roteiro / Entrega',
    'O novo roteiro entra imediatamente na matriz de entregas, no fechamento e na publicação controlada.',
    `
      <form id="formAvalNovoRoteiro">
        <div class="row g-3 mb-3">
          <div class="col-md-4">
            <label for="avalNovoRotId" class="form-label fw-bold fs-small">Identificador</label>
            <input type="text" id="avalNovoRotId" name="id" class="form-control font-code" value="${escapeHtml(proxId)}" required>
          </div>
          <div class="col-md-4">
            <label for="avalNovoRotCodigo" class="form-label fw-bold fs-small">Nome na Tabela</label>
            <input type="text" id="avalNovoRotCodigo" name="codigo" class="form-control" value="Roteiro ${escapeHtml(num)}" required>
          </div>
          <div class="col-md-4">
            <label for="avalNovoRotCurto" class="form-label fw-bold fs-small">Rótulo Curto</label>
            <input type="text" id="avalNovoRotCurto" name="curto" class="form-control" value="${escapeHtml(proxId)}" required>
          </div>
        </div>

        <div class="mb-3">
          <label for="avalNovoRotTitulo" class="form-label fw-bold fs-small">Título / Nome da Atividade</label>
          <input type="text" id="avalNovoRotTitulo" name="titulo" class="form-control" placeholder="Ex.: Autenticação JWT & Deploy da Aplicação" required>
        </div>

        <div class="mb-3">
          <label for="avalNovoRotDesc" class="form-label fw-bold fs-small">Legenda da Coluna (o que será verificado)</label>
          <input type="text" id="avalNovoRotDesc" name="descricao" class="form-control" placeholder="Ex.: Descrição curta exibida na legenda das tabelas docente e estudante">
        </div>

        <div class="row g-3 mb-3">
          <div class="col-md-5">
            <label for="avalNovoRotOrigem" class="form-label fw-bold fs-small">Origem da Entrega</label>
            <select id="avalNovoRotOrigem" name="origem" class="form-select">
              <option value="repositorio" selected>Repositório GitHub do aluno</option>
              <option value="sigaa">Entrega oficial no SIGAA</option>
              <option value="snct">Extensão SNCT / Moodle</option>
            </select>
          </div>
          <div class="col-md-4">
            <label for="avalNovoRotPrazo" class="form-label fw-bold fs-small">Prazo (opcional)</label>
            <input type="date" id="avalNovoRotPrazo" name="prazo" class="form-control">
          </div>
          <div class="col-md-3">
            <label for="avalNovoRotPeso" class="form-label fw-bold fs-small">Peso</label>
            <input type="number" step="0.5" min="0" max="100" id="avalNovoRotPeso" name="peso" class="form-control" value="1" required>
          </div>
        </div>

        <div id="avalModalErro" class="alert alert-danger py-2 fs-small d-none"></div>
        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <button type="button" class="btn btn-outline-secondary" id="btnAvalModalCancelar">Cancelar</button>
          <button type="submit" class="btn btn-success" id="btnAvalModalSalvar"><i class="fa-solid fa-plus me-1"></i> Adicionar Roteiro</button>
        </div>
      </form>
    `
  );

  corpo.querySelector('#btnAvalModalCancelar').onclick = fecharModalAvaliacao;
  corpo.querySelector('#formAvalNovoRoteiro').onsubmit = async (e) => {
    e.preventDefault();
    const btn = corpo.querySelector('#btnAvalModalSalvar');
    const errBox = corpo.querySelector('#avalModalErro');
    errBox.classList.add('d-none');
    btn.disabled = true;
    try {
      const fd = new FormData(e.target);
      await adicionarNovoRoteiro({
        id: fd.get('id'),
        codigo: fd.get('codigo'),
        curto: fd.get('curto'),
        titulo: fd.get('titulo'),
        descricao: fd.get('descricao'),
        origem: fd.get('origem'),
        prazo: fd.get('prazo'),
        peso: fd.get('peso')
      });
      fecharModalAvaliacao();
      renderizarAbaAvaliacao();
      showToast('Roteiro adicionado', `${fd.get('codigo')} incluído no sistema avaliativo.`, 'fa-solid fa-circle-check text-success');
    } catch (err) {
      errBox.textContent = err.message || 'Erro ao adicionar roteiro.';
      errBox.classList.remove('d-none');
      btn.disabled = false;
    }
  };
}

function abrirModalRepoAluno(alunoId) {
  const estado = obterEstadoDocente();
  const aluno = estado.alunos.find(a => a.id === String(alunoId));
  if (!aluno) return;

  const corpo = abrirModalAvaliacao(
    `Repositório GitHub — ${aluno.nome}`,
    `Matrícula: ${aluno.matricula || '—'} • Armazenado apenas na planilha privada`,
    `
      <form id="formAvalRepoAluno">
        <div class="mb-3">
          <label for="avalRepoUrl" class="form-label fw-bold fs-small">URL do Repositório Principal (ou perfil GitHub)</label>
          <input type="url" id="avalRepoUrl" name="repoGithub" class="form-control font-code" value="${escapeHtml(aluno.repoGithub || '')}" placeholder="https://github.com/usuario/prog-internet-2026">
          <div class="form-text fs-label text-muted">Deixe vazio para remover o vínculo. Nunca é gravado em arquivos públicos do site.</div>
        </div>
        <div id="avalModalErro" class="alert alert-danger py-2 fs-small d-none"></div>
        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <button type="button" class="btn btn-outline-secondary" id="btnAvalModalCancelar">Cancelar</button>
          <button type="submit" class="btn btn-success" id="btnAvalModalSalvar"><i class="fa-solid fa-floppy-disk me-1"></i> Salvar Repositório</button>
        </div>
      </form>
    `
  );

  corpo.querySelector('#btnAvalModalCancelar').onclick = fecharModalAvaliacao;
  corpo.querySelector('#formAvalRepoAluno').onsubmit = async (e) => {
    e.preventDefault();
    const btn = corpo.querySelector('#btnAvalModalSalvar');
    const errBox = corpo.querySelector('#avalModalErro');
    errBox.classList.add('d-none');
    btn.disabled = true;
    try {
      const fd = new FormData(e.target);
      await salvarDadosAlunoAvaliacao({
        ...aluno,
        repoGithub: fd.get('repoGithub')
      });
      fecharModalAvaliacao();
      renderizarAbaAvaliacao();
      showToast('Repositório salvo', `Repositório GitHub de ${aluno.nome} atualizado.`, 'bi bi-github text-success');
    } catch (err) {
      errBox.textContent = err.message || 'Erro ao salvar repositório.';
      errBox.classList.remove('d-none');
      btn.disabled = false;
    }
  };
}

function abrirModalImportarRepos() {
  const estado = obterEstadoDocente();
  const corpo = abrirModalAvaliacao(
    'Importar Repositórios GitHub em Lote',
    'Cole uma lista "Nome; https://github.com/usuario/repositorio" ou JSON — gravado apenas na planilha privada.',
    `
      <form id="formAvalImportRepos">
        <div class="mb-3">
          <label for="avalImportReposTxt" class="form-label fw-bold fs-small">Estudantes e URLs dos repositórios</label>
          <textarea id="avalImportReposTxt" name="texto" class="form-control font-code" rows="8" required placeholder="Nome do Estudante; https://github.com/usuario-exemplo/progweb2&#10;Outro Estudante; https://github.com/outro-usuario/prog-internet-2"></textarea>
        </div>
        <div id="avalImportReposPreview" class="mb-3 fs-small text-muted"></div>
        <div id="avalModalErro" class="alert alert-danger py-2 fs-small d-none"></div>
        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <button type="button" class="btn btn-outline-secondary" id="btnAvalModalCancelar">Cancelar</button>
          <button type="submit" class="btn btn-primary" id="btnAvalModalSalvar"><i class="bi bi-github me-1"></i> Importar Repositórios</button>
        </div>
      </form>
    `
  );

  const txt = corpo.querySelector('#avalImportReposTxt');
  const prev = corpo.querySelector('#avalImportReposPreview');
  txt.addEventListener('input', () => {
    try {
      const { itens, naoEncontrados } = parsearLoteRepositorios(txt.value, estado.alunos);
      prev.innerHTML = itens.length
        ? `<span class="text-success fw-bold">${itens.length} estudante(s) reconhecido(s)</span>${naoEncontrados.length ? ` • <span class="text-warning">Não localizados: ${escapeHtml(naoEncontrados.join(', '))}</span>` : ''}`
        : '';
    } catch (err) {
      prev.innerHTML = `<span class="text-danger">${escapeHtml(err.message)}</span>`;
    }
  });

  corpo.querySelector('#btnAvalModalCancelar').onclick = fecharModalAvaliacao;
  corpo.querySelector('#formAvalImportRepos').onsubmit = async (e) => {
    e.preventDefault();
    const btn = corpo.querySelector('#btnAvalModalSalvar');
    const errBox = corpo.querySelector('#avalModalErro');
    errBox.classList.add('d-none');
    btn.disabled = true;
    try {
      const { itens, naoEncontrados } = parsearLoteRepositorios(txt.value, estado.alunos);
      if (!itens.length) throw new Error('Nenhum estudante da turma foi reconhecido.');
      const res = await importarRepositoriosLote(itens);
      fecharModalAvaliacao();
      renderizarAbaAvaliacao();
      const extra = naoEncontrados.length ? ` (${naoEncontrados.length} não localizado(s))` : '';
      showToast('Repositórios importados', `${res.total} vínculo(s) salvos na planilha privada${extra}.`, 'bi bi-github text-success');
    } catch (err) {
      errBox.textContent = err.message || 'Erro ao importar repositórios.';
      errBox.classList.remove('d-none');
      btn.disabled = false;
    }
  };
}

function abrirModalImportarLote() {
  const estado = obterEstadoDocente();
  const rotPadrao = filtroRoteiro !== 'todos' ? filtroRoteiro : 'R03';

  const corpo = abrirModalAvaliacao(
    'Importar Entregas em Lote (Planilha Privada)',
    'Cole uma lista em formato "Nome; status; link; data; observação; nota" ou JSON — nada é salvo no repositório público.',
    `
      <form id="formAvalImportLote">
        <div class="mb-3">
          <label for="avalImportRot" class="form-label fw-bold fs-small">Roteiro de destino</label>
          <select id="avalImportRot" name="roteiroId" class="form-select">
            ${estado.roteiros.map(r => `<option value="${escapeHtml(r.id)}" ${r.id === rotPadrao ? 'selected' : ''}>${escapeHtml(r.codigo)} — ${escapeHtml(r.titulo)}</option>`).join('')}
          </select>
        </div>
        <div class="mb-3">
          <label for="avalImportTexto" class="form-label fw-bold fs-small">Dados das entregas (uma linha por estudante ou JSON)</label>
          <textarea id="avalImportTexto" name="texto" class="form-control font-code" rows="8" required placeholder="Antonio Duarte de Avila Neto; entregue; https://...; 2026-10-01; Entregue com link&#10;Bernardo Luz da Silva; nao_entregue; ; ; Não entregou no SIGAA"></textarea>
          <div class="form-text fs-label text-muted">Status aceitos: <code>entregue</code>, <code>pendente_conferencia</code>, <code>nao_entregue</code>. A 6ª coluna (nota) é opcional.</div>
        </div>
        <div id="avalImportPreview" class="mb-3 fs-small text-muted"></div>
        <div id="avalModalErro" class="alert alert-danger py-2 fs-small d-none"></div>
        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <button type="button" class="btn btn-outline-secondary" id="btnAvalModalCancelar">Cancelar</button>
          <button type="submit" class="btn btn-primary" id="btnAvalModalSalvar"><i class="fa-solid fa-file-import me-1"></i> Importar para Planilha</button>
        </div>
      </form>
    `
  );

  const txt = corpo.querySelector('#avalImportTexto');
  const prev = corpo.querySelector('#avalImportPreview');
  txt.addEventListener('input', () => {
    try {
      const { itens, naoEncontrados } = parsearLoteEntregas(txt.value, estado.alunos);
      prev.innerHTML = itens.length
        ? `<span class="text-success fw-bold">${itens.length} estudante(s) reconhecido(s)</span>${naoEncontrados.length ? ` • <span class="text-warning">Não localizados: ${escapeHtml(naoEncontrados.join(', '))}</span>` : ''}`
        : '';
    } catch (err) {
      prev.innerHTML = `<span class="text-danger">${escapeHtml(err.message)}</span>`;
    }
  });

  corpo.querySelector('#btnAvalModalCancelar').onclick = fecharModalAvaliacao;
  corpo.querySelector('#formAvalImportLote').onsubmit = async (e) => {
    e.preventDefault();
    const btn = corpo.querySelector('#btnAvalModalSalvar');
    const errBox = corpo.querySelector('#avalModalErro');
    errBox.classList.add('d-none');
    btn.disabled = true;
    try {
      const rotId = corpo.querySelector('#avalImportRot').value;
      const { itens, naoEncontrados } = parsearLoteEntregas(txt.value, estado.alunos);
      if (!itens.length) throw new Error('Nenhum estudante da turma foi reconhecido no texto informado.');
      const res = await importarEntregasLote(rotId, itens);
      fecharModalAvaliacao();
      filtroRoteiro = rotId;
      subabaAtual = 'entregas';
      renderizarAbaAvaliacao();
      const extra = naoEncontrados.length ? ` (${naoEncontrados.length} não localizado(s))` : '';
      showToast('Entregas importadas', `${res.total} entrega(s) gravada(s) em ${rotId}${extra}.`, 'fa-solid fa-circle-check text-success');
    } catch (err) {
      errBox.textContent = err.message || 'Erro ao importar entregas.';
      errBox.classList.remove('d-none');
      btn.disabled = false;
    }
  };
}

function abrirModalNotificarAluno(alunoId) {
  const estado = obterEstadoDocente();
  const aluno = estado.alunos.find(a => a.id === String(alunoId));
  if (!aluno) return;
  const calc = calcularFechamentoEstudante(aluno, estado);
  const rots = obterRoteirosNoCalculo(estado);

  const linhasRot = rots.map(r => {
    const info = calc.porRoteiro[r.id];
    const stInfo = STATUS_ENTREGA_MAP[info ? info.status : ''] || STATUS_ENTREGA_MAP[''];
    return `• ${r.codigo} (peso ${r.peso}): ${stInfo.rotulo} | Nota: ${formatarNota(info ? info.nota : null)}`;
  });

  const resumoAuto = [
    `Olá, ${aluno.nome.split(' ')[0]},`,
    '',
    'Segue a atualização do seu acompanhamento em Programação para a Internet 2 (Roteiros & Entregas):',
    ...linhasRot,
    `• Média ${calc.parcial ? 'Parcial' : 'Final'}: ${formatarNota(calc.mediaFinal)}`,
    '',
    'Em caso de dúvidas, procure o professor no atendimento ou laboratório.'
  ].join('\n');

  const corpo = abrirModalAvaliacao(
    `Notificar ${aluno.nome}`,
    `Destinatário: ${aluno.email || 'sem e-mail cadastrado'}`,
    `
      <form id="formAvalNotif">
        <div class="mb-3">
          <label for="avalNotifAssunto" class="form-label fw-bold fs-small">Assunto</label>
          <input type="text" id="avalNotifAssunto" name="assunto" class="form-control" value="[ProgWeb 2] Atualização de Roteiros e Avaliações" required>
        </div>
        <div class="mb-3">
          <label for="avalNotifMsg" class="form-label fw-bold fs-small">Mensagem</label>
          <textarea id="avalNotifMsg" name="mensagem" class="form-control" rows="9" required>${escapeHtml(resumoAuto)}</textarea>
        </div>
        <div id="avalModalErro" class="alert alert-danger py-2 fs-small d-none"></div>
        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <button type="button" class="btn btn-outline-secondary" id="btnAvalModalCancelar">Cancelar</button>
          <button type="submit" class="btn btn-primary" id="btnAvalModalSalvar"><i class="fa-solid fa-paper-plane me-1"></i> Enviar por E-mail</button>
        </div>
      </form>
    `
  );

  corpo.querySelector('#btnAvalModalCancelar').onclick = fecharModalAvaliacao;
  corpo.querySelector('#formAvalNotif').onsubmit = async (e) => {
    e.preventDefault();
    const btn = corpo.querySelector('#btnAvalModalSalvar');
    const errBox = corpo.querySelector('#avalModalErro');
    errBox.classList.add('d-none');
    btn.disabled = true;
    try {
      const fd = new FormData(e.target);
      await notificarAvaliacaoIndividual({
        alunoId: aluno.id,
        assunto: fd.get('assunto'),
        mensagem: fd.get('mensagem')
      });
      fecharModalAvaliacao();
      showToast('E-mail enviado', `Notificação enviada para ${aluno.nome}.`, 'fa-solid fa-paper-plane text-success');
    } catch (err) {
      errBox.textContent = err.message || 'Não foi possível enviar o e-mail.';
      errBox.classList.remove('d-none');
      btn.disabled = false;
    }
  };
}

// ============================================================================
// LIGAÇÃO DE EVENTOS
// ============================================================================

function copiarTsvSigaa(root) {
  const tsv = gerarTSVSigaa(obterEstadoDocente());
  const mostrarFallback = () => {
    const area = root.querySelector('#avalTsvFallback');
    if (area) {
      area.classList.remove('d-none');
      area.value = tsv;
      area.focus();
      area.select();
    }
    showToast('Selecione e copie', 'Use Ctrl/⌘ + C na caixa exibida abaixo da tabela.', 'fa-solid fa-copy text-warning');
  };
  try {
    navigator.clipboard.writeText(tsv).then(() => {
      showToast('Tabela SIGAA copiada!', 'Cole direto no Excel, Google Sheets ou diário do SIGAA.', 'fa-solid fa-clipboard-check text-success');
    }, mostrarFallback);
  } catch (_) {
    mostrarFallback();
  }
}

function baixarCsvSigaa() {
  const csv = '\uFEFF' + gerarCSVSigaa(obterEstadoDocente());
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `progweb2-fechamento-sigaa-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function abrirModalNovoAvisoDirecionado(alunoPreSelecionadoId = '') {
  const estado = obterEstadoDocente();
  const ativos = (estado.alunos || [])
    .filter(a => a.ativo !== false)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const ehIndividual = Boolean(alunoPreSelecionadoId);

  const corpo = abrirModalAvaliacao(
    'Novo Aviso Direcionado (Sobreposição)',
    'O aviso aparece em destaque assim que o(s) estudante(s) entrar(em) no portal, até clicarem em "Visto / Resolvido".',
    `
      <form id="formAvalNovoAviso">
        <div class="row g-3 mb-3">
          <div class="col-md-5">
            <label for="avalAvisoAlvoTipo" class="form-label fw-bold fs-small">Destinatário</label>
            <select id="avalAvisoAlvoTipo" name="alvoTipo" class="form-select">
              <option value="turma" ${!ehIndividual ? 'selected' : ''}>Toda a turma (${ativos.length} ativos)</option>
              <option value="aluno" ${ehIndividual ? 'selected' : ''}>Estudante específico</option>
            </select>
          </div>
          <div class="col-md-7 ${ehIndividual ? '' : 'd-none'}" id="avalAvisoAlunoWrap">
            <label for="avalAvisoAlunoId" class="form-label fw-bold fs-small">Selecione o estudante</label>
            <select id="avalAvisoAlunoId" name="alunoId" class="form-select">
              ${ativos.map(a => `<option value="${escapeHtml(a.id)}" ${String(a.id) === String(alunoPreSelecionadoId) ? 'selected' : ''}>${escapeHtml(a.nome)} (${escapeHtml(a.matricula)})</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="mb-3">
          <label for="avalAvisoTitulo" class="form-label fw-bold fs-small">Título do Aviso</label>
          <input type="text" id="avalAvisoTitulo" name="titulo" class="form-control" maxlength="160" placeholder="Ex.: Pendência na Atividade 1 (SIGAA) ou repositório privado" required>
        </div>
        <div class="mb-3">
          <label for="avalAvisoMsg" class="form-label fw-bold fs-small">Orientação / O que o estudante precisa resolver</label>
          <textarea id="avalAvisoMsg" name="mensagem" class="form-control" rows="4" maxlength="1200" placeholder="Explique claramente o que está pendente e como regularizar..." required></textarea>
        </div>
        <div class="mb-3">
          <label for="avalAvisoLink" class="form-label fw-bold fs-small">Atalho / Link de ação (opcional)</label>
          <select id="avalAvisoLink" name="linkAcao" class="form-select">
            <option value="#tab-avaliacao">Abrir aba 6. Avaliação/Entregas</option>
            <option value="#tab-roteiros">Abrir aba 1. Roteiros Práticos</option>
            <option value="#tab-mural">Abrir aba 4. Mural de Recados</option>
            <option value="">Sem atalho</option>
          </select>
        </div>
        <div id="avalModalErro" class="alert alert-danger py-2 fs-small d-none"></div>
        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <button type="button" class="btn btn-outline-secondary" id="btnAvalModalCancelar">Cancelar</button>
          <button type="submit" class="btn btn-warning fw-semibold" id="btnAvalModalSalvar"><i class="fa-solid fa-bell me-1"></i> Publicar Aviso Online</button>
        </div>
      </form>
    `
  );

  const selTipo = corpo.querySelector('#avalAvisoAlvoTipo');
  const wrapAl = corpo.querySelector('#avalAvisoAlunoWrap');
  if (selTipo && wrapAl) {
    selTipo.onchange = () => {
      wrapAl.classList.toggle('d-none', selTipo.value !== 'aluno');
    };
  }

  corpo.querySelector('#btnAvalModalCancelar').onclick = fecharModalAvaliacao;
  corpo.querySelector('#formAvalNovoAviso').onsubmit = async (e) => {
    e.preventDefault();
    const btn = corpo.querySelector('#btnAvalModalSalvar');
    const errBox = corpo.querySelector('#avalModalErro');
    errBox.classList.add('d-none');
    btn.disabled = true;
    try {
      const fd = new FormData(e.target);
      await criarAvisoDirecionado({
        alvoTipo: fd.get('alvoTipo'),
        alunoId: fd.get('alunoId'),
        titulo: fd.get('titulo'),
        mensagem: fd.get('mensagem'),
        linkAcao: fd.get('linkAcao')
      });
      fecharModalAvaliacao();
      renderizarAbaAvaliacao();
      showToast('Aviso publicado online!', 'O aviso aparecerá em sobreposição assim que o estudante acessar o portal.', 'fa-solid fa-bell text-warning');
    } catch (err) {
      errBox.textContent = err.message || 'Não foi possível gravar o aviso na planilha online.';
      errBox.classList.remove('d-none');
      btn.disabled = false;
    }
  };
}

function abrirModalLinkEstudante(roteiroId) {
  const m = obterEstadoAluno();
  if (!m || !m.vinculado) return;
  const ent = (m.entregas || []).find(e => e.roteiroId === roteiroId);
  if (!ent) return;
  const repoPrincipal = urlSeguraEntrega(m.aluno && m.aluno.repoGithub);

  const corpo = abrirModalAvaliacao(
    `Enviar Link — ${ent.codigo}`,
    `${ent.titulo}`,
    `
      <form id="formAvalAlunoLinkIndiv">
        ${repoPrincipal ? `
          <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 p-2 px-3 rounded border mb-3" style="background: var(--bg-card-hover);">
            <span class="fs-small"><i class="bi bi-github me-1"></i> Repositório principal: <strong>${escapeHtml(rotuloCurtoUrl(repoPrincipal))}</strong></span>
            <button type="button" class="btn btn-sm btn-outline-primary" id="btnAvalAlunoUsarRepo">Usar este link</button>
          </div>
        ` : ''}
        <div class="mb-3">
          <label for="avalAlunoLinkIndivInput" class="form-label fw-bold fs-small">Link do repositório GitHub ou GitHub Pages desta atividade</label>
          <input type="url" id="avalAlunoLinkIndivInput" name="link" class="form-control font-code" value="${escapeHtml(ent.link || '')}" placeholder="https://github.com/seu-usuario/repositorio" required>
          <div class="form-text fs-label text-muted">Ao enviar, o status passa para <strong>Pendente de conferência</strong> (se já estiver como Entregue, permanece conferido).</div>
        </div>
        <div id="avalModalErro" class="alert alert-danger py-2 fs-small d-none"></div>
        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <button type="button" class="btn btn-outline-secondary" id="btnAvalModalCancelar">Cancelar</button>
          <button type="submit" class="btn btn-success" id="btnAvalModalSalvar"><i class="bi bi-cloud-upload me-1"></i> Salvar Link</button>
        </div>
      </form>
    `
  );

  const btnUsar = corpo.querySelector('#btnAvalAlunoUsarRepo');
  if (btnUsar && repoPrincipal) {
    btnUsar.onclick = () => {
      const inp = corpo.querySelector('#avalAlunoLinkIndivInput');
      if (inp) inp.value = repoPrincipal;
    };
  }

  corpo.querySelector('#btnAvalModalCancelar').onclick = fecharModalAvaliacao;
  corpo.querySelector('#formAvalAlunoLinkIndiv').onsubmit = async (e) => {
    e.preventDefault();
    const btn = corpo.querySelector('#btnAvalModalSalvar');
    const errBox = corpo.querySelector('#avalModalErro');
    errBox.classList.add('d-none');
    btn.disabled = true;
    try {
      const fd = new FormData(e.target);
      await enviarLinkEntregaEstudante({
        modo: 'individual',
        roteiroId: ent.roteiroId,
        link: fd.get('link'),
        usuarioAtual: contextoHost.obterUsuario()
      });
      fecharModalAvaliacao();
      renderizarAbaAvaliacao();
      contextoHost.aoAtualizarEstadoAluno(obterEstadoAluno(), false);
      showToast('Link gravado online!', `${ent.codigo} atualizado na planilha oficial para conferência.`, 'fa-solid fa-circle-check text-success');
    } catch (err) {
      errBox.textContent = err.message || 'Erro ao enviar o link.';
      errBox.classList.remove('d-none');
      btn.disabled = false;
    }
  };
}

function ligarEventosGlobais(root) {
  root.querySelectorAll('[data-aval-subtab]').forEach(btn => {
    btn.onclick = () => trocarSubAbaAvaliacao(btn.dataset.avalSubtab);
  });

  root.querySelectorAll('[data-select-matriz]').forEach(btn => {
    btn.onclick = () => {
      matrizSelecionada = btn.dataset.selectMatriz;
      renderizarAbaAvaliacao();
    };
  });

  const btnEntrarAluno = root.querySelector('#btnAvalAlunoEntrar') || root.querySelector('#btnAvalLoginGoogle');
  if (btnEntrarAluno) {
    btnEntrarAluno.onclick = () => contextoHost.iniciarLoginGoogle();
  }

  const btnAtualizarAl = root.querySelector('#btnAvalAtualizarAluno') || root.querySelector('#btnAvalAtualizarAlunoBody');
  if (btnAtualizarAl) {
    btnAtualizarAl.onclick = () => atualizarAbaAvaliacao(true);
  }

  // Envio pelo estudante: repositório único para todos os roteiros
  const formRepoUnico = root.querySelector('#formAvalAlunoRepoUnico');
  if (formRepoUnico) {
    formRepoUnico.onsubmit = async (e) => {
      e.preventDefault();
      const btn = formRepoUnico.querySelector('#btnAvalAlunoAplicarTodos');
      const fb = formRepoUnico.querySelector('#avalAlunoRepoFeedback');
      const linkVal = formRepoUnico.querySelector('#avalAlunoRepoUnicoInput').value;
      const apenasVazios = Boolean(formRepoUnico.querySelector('#avalAlunoApenasVazios').checked);
      if (fb) fb.classList.add('d-none');
      if (btn) btn.disabled = true;
      try {
        await enviarLinkEntregaEstudante({
          modo: 'todos',
          link: linkVal,
          apenasVazios,
          usuarioAtual: contextoHost.obterUsuario()
        });
        renderizarAbaAvaliacao();
        contextoHost.aoAtualizarEstadoAluno(obterEstadoAluno(), false);
        showToast('Repositório gravado online!', 'Seu link foi salvo na planilha oficial e aguarda conferência.', 'bi bi-github text-success');
      } catch (err) {
        if (fb) {
          fb.className = 'fs-small mt-1 text-danger fw-semibold';
          fb.textContent = err.message || 'Não foi possível salvar o link.';
          fb.classList.remove('d-none');
        }
        if (btn) btn.disabled = false;
      }
    };
  }

  // Envio pelo estudante: link individual por atividade
  root.querySelectorAll('[data-aluno-edit-link]').forEach(btn => {
    btn.onclick = () => abrirModalLinkEstudante(btn.dataset.alunoEditLink);
  });
}

function ligarEventosDocente(root, estado) {
  const btnSync = root.querySelector('#btnAvalSincronizar');
  if (btnSync) btnSync.onclick = () => atualizarAbaAvaliacao(true);

  const btnNovoAvisoHeader = root.querySelector('#btnAvalNovoAvisoHeader');
  if (btnNovoAvisoHeader) btnNovoAvisoHeader.onclick = () => abrirModalNovoAvisoDirecionado('');

  const btnNovoAvisoPainel = root.querySelector('#btnAvalNovoAvisoPainel');
  if (btnNovoAvisoPainel) btnNovoAvisoPainel.onclick = () => abrirModalNovoAvisoDirecionado('');

  root.querySelectorAll('[data-novo-aviso-aluno]').forEach(btn => {
    btn.onclick = () => abrirModalNovoAvisoDirecionado(btn.dataset.novoAvisoAluno);
  });

  root.querySelectorAll('[data-remover-aviso]').forEach(btn => {
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        await removerAvisoDirecionado(btn.dataset.removerAviso);
        renderizarAbaAvaliacao();
        showToast('Aviso encerrado', 'O aviso não aparecerá mais para os estudantes.', 'fa-solid fa-check text-success');
      } catch (err) {
        btn.disabled = false;
        showToast('Erro ao encerrar', err.message || 'Falha ao atualizar na planilha online.', 'fa-solid fa-triangle-exclamation text-danger');
      }
    };
  });

  const btnNovoHeader = root.querySelector('#btnAvalNovoRoteiroHeader');
  if (btnNovoHeader) btnNovoHeader.onclick = abrirModalNovoRoteiro;

  const btnNovo = root.querySelector('#btnAvalNovoRoteiro');
  if (btnNovo) btnNovo.onclick = abrirModalNovoRoteiro;

  const btnNovoConfig = root.querySelector('#btnAvalNovoRoteiroConfig');
  if (btnNovoConfig) btnNovoConfig.onclick = abrirModalNovoRoteiro;

  const btnImportHeader = root.querySelector('#btnAvalImportarLoteHeader');
  if (btnImportHeader) btnImportHeader.onclick = abrirModalImportarLote;

  const btnImport = root.querySelector('#btnAvalImportarLote');
  if (btnImport) btnImport.onclick = abrirModalImportarLote;

  const btnImportRepos = root.querySelector('#btnAvalImportarReposLote');
  if (btnImportRepos) btnImportRepos.onclick = abrirModalImportarRepos;

  const btnCopiarHeader = root.querySelector('#btnAvalCopiarSigaaHeader');
  if (btnCopiarHeader) btnCopiarHeader.onclick = () => copiarTsvSigaa(root);

  const btnCopiar = root.querySelector('#btnAvalCopiarSigaa');
  if (btnCopiar) btnCopiar.onclick = () => copiarTsvSigaa(root);

  const btnCsv = root.querySelector('#btnAvalBaixarCsv');
  if (btnCsv) btnCsv.onclick = baixarCsvSigaa;

  // Filtros de entregas
  const selRot = root.querySelector('#avalSelectFiltroRoteiro');
  if (selRot) selRot.onchange = () => { filtroRoteiro = selRot.value; renderizarAbaAvaliacao(); };

  const selSt = root.querySelector('#avalSelectFiltroStatus');
  if (selSt) selSt.onchange = () => { filtroStatusEntrega = selSt.value; renderizarAbaAvaliacao(); };

  const inpBuscaEnt = root.querySelector('#avalBuscaEntrega');
  if (inpBuscaEnt) {
    inpBuscaEnt.oninput = () => {
      buscaEntrega = inpBuscaEnt.value;
      const pos = inpBuscaEnt.selectionStart;
      renderizarAbaAvaliacao();
      const novo = document.getElementById('avalBuscaEntrega');
      if (novo) { novo.focus(); novo.setSelectionRange(pos, pos); }
    };
  }

  // Células de entrega/nota
  root.querySelectorAll('[data-edit-entrega]').forEach(btn => {
    btn.onclick = () => {
      const [rotId, alunoId] = btn.dataset.editEntrega.split('|');
      abrirModalEntrega(rotId, alunoId);
    };
  });

  // Edição do repositório GitHub do estudante
  root.querySelectorAll('[data-edit-repo-aluno]').forEach(btn => {
    btn.onclick = () => abrirModalRepoAluno(btn.dataset.editRepoAluno);
  });

  // Notificação individual
  root.querySelectorAll('[data-notificar-aluno]').forEach(btn => {
    btn.onclick = () => abrirModalNotificarAluno(btn.dataset.notificarAluno);
  });

  // Publicação em 2 etapas (igual ao PI-II)
  root.querySelectorAll('[data-pub-tipo]').forEach(btn => {
    btn.onclick = async () => {
      const publicar = btn.dataset.pubNovo === '1';
      if (publicar && !btn.dataset.confirmado) {
        btn.dataset.confirmado = '1';
        btn.textContent = 'Confirmar publicação';
        btn.className = 'btn btn-sm btn-success';
        return;
      }
      btn.disabled = true;
      try {
        await publicarAvaliacoes({
          tipo: btn.dataset.pubTipo,
          alvo: btn.dataset.pubAlvo,
          publicar
        });
        renderizarAbaAvaliacao();
        showToast(
          publicar ? 'Publicado para os estudantes' : 'Recolhido para rascunho',
          publicar ? 'Os estudantes autenticados já podem consultar este item.' : 'Visível novamente apenas para docentes.',
          'fa-solid fa-eye text-success'
        );
      } catch (err) {
        btn.disabled = false;
        showToast('Erro na publicação', err.message || 'Falha ao atualizar visibilidade.', 'fa-solid fa-triangle-exclamation text-warning');
      }
    };
  });

  // Formulário de roteiros & pesos
  const formPesos = root.querySelector('#formAvalConfigPesos');
  if (formPesos) {
    const atualizarSomas = () => {
      let somaRot = 0;
      let ativosQtd = 0;
      const ativosMap = {};
      estado.roteiros.forEach(r => {
        const chkAtivo = formPesos.querySelector(`[name="ativo_rot_${r.id}"]`);
        const inpPeso = formPesos.querySelector(`[name="peso_rot_${r.id}"]`);
        const ativo = chkAtivo ? chkAtivo.checked : false;
        const peso = Number(inpPeso ? inpPeso.value : 0) || 0;
        ativosMap[r.id] = { ativo, peso };
        if (ativo) {
          ativosQtd++;
          somaRot += peso;
        }
      });
      estado.roteiros.forEach(r => {
        const cel = formPesos.querySelector(`[data-fatia-rot="${r.id}"]`);
        if (cel) {
          const info = ativosMap[r.id];
          cel.textContent = info.ativo && somaRot > 0 ? `${String(Math.round((info.peso / somaRot) * 1000) / 10).replace('.', ',')}%` : '—';
        }
      });
      const statusEl = formPesos.querySelector('#avalSomaPesosStatus');
      if (statusEl) {
        const ok = ativosQtd > 0 && somaRot > 0;
        statusEl.className = `fw-bold fs-small ${ok ? 'text-success' : 'text-danger'}`;
        statusEl.textContent = ok
          ? `${ativosQtd} roteiro(s) ativo(s) • Soma dos pesos: ${somaRot}`
          : 'Mantenha pelo menos um roteiro ativo com peso maior que zero.';
      }
    };

    formPesos.addEventListener('input', atualizarSomas);
    formPesos.addEventListener('change', atualizarSomas);
    atualizarSomas();

    const btnRestaurarSem = formPesos.querySelector('#btnAvalRestaurarPadraoSemestre');
    if (btnRestaurarSem) {
      btnRestaurarSem.onclick = async () => {
        btnRestaurarSem.disabled = true;
        try {
          await restaurarRoteirosSemestrePadrao();
          renderizarAbaAvaliacao();
          showToast('Atividades restauradas', 'As 8 atividades oficiais do semestre (R01 a R06-P2 + SNCT) foram sincronizadas.', 'fa-solid fa-list-check text-success');
        } catch (err) {
          btnRestaurarSem.disabled = false;
          showToast('Erro ao restaurar', err.message || 'Falha ao restaurar atividades.', 'fa-solid fa-triangle-exclamation text-warning');
        }
      };
    }

    const btnIgualar = formPesos.querySelector('#btnAvalIgualarPesos');
    if (btnIgualar) {
      btnIgualar.onclick = () => {
        estado.roteiros.forEach(r => {
          const inp = formPesos.querySelector(`[name="peso_rot_${r.id}"]`);
          if (inp) inp.value = 1;
        });
        atualizarSomas();
      };
    }

    formPesos.querySelectorAll('[data-remover-roteiro]').forEach(btn => {
      btn.onclick = async () => {
        const rotId = btn.dataset.removerRoteiro;
        try {
          await removerRoteiroCustomizado(rotId);
          renderizarAbaAvaliacao();
          showToast('Roteiro removido', `${rotId} retirado da lista.`, 'fa-solid fa-trash-can text-success');
        } catch (err) {
          showToast('Não removido', err.message || 'Erro ao remover roteiro.', 'fa-solid fa-triangle-exclamation text-warning');
        }
      };
    });

    formPesos.onsubmit = async (e) => {
      e.preventDefault();
      const btn = formPesos.querySelector('#btnAvalSalvarPesos');
      btn.disabled = true;
      try {
        const novosRoteiros = estado.roteiros.map(r => {
          const codigoVal = formPesos.querySelector(`[name="codigo_${r.id}"]`).value.trim() || r.codigo;
          const descInp = formPesos.querySelector(`[name="descricao_${r.id}"]`);
          const origemVal = formPesos.querySelector(`[name="origem_${r.id}"]`).value;
          return {
            ...r,
            codigo: codigoVal,
            curto: r.curto || r.id,
            titulo: formPesos.querySelector(`[name="titulo_${r.id}"]`).value.trim() || r.titulo,
            descricao: descInp ? descInp.value.trim() : (r.descricao || ''),
            origem: origemVal,
            prazo: formPesos.querySelector(`[name="prazo_${r.id}"]`).value,
            peso: Number(formPesos.querySelector(`[name="peso_rot_${r.id}"]`).value) || 0,
            ativo: Boolean(formPesos.querySelector(`[name="ativo_rot_${r.id}"]`).checked)
          };
        });
        await salvarRoteirosAvaliacao(novosRoteiros);
        renderizarAbaAvaliacao();
        showToast('Roteiros e pesos salvos', 'Fórmula de fechamento recalculada.', 'fa-solid fa-sliders text-success');
      } catch (err) {
        btn.disabled = false;
        showToast('Atenção na configuração', err.message || 'Erro ao salvar roteiros.', 'fa-solid fa-triangle-exclamation text-warning');
      }
    };
  }

  // Alternar ativo/inativo na sub-aba Turma & Repositórios
  root.querySelectorAll('[data-toggle-aluno-ativo]').forEach(chk => {
    chk.onchange = async () => {
      const id = chk.dataset.toggleAlunoAtivo;
      const al = estado.alunos.find(a => a.id === id);
      if (!al) return;
      try {
        await salvarDadosAlunoAvaliacao({ ...al, ativo: chk.checked });
        contextoHost.aoAtualizarAlunos(obterEstadoDocente().alunos);
        renderizarAbaAvaliacao();
        showToast(
          chk.checked ? 'Estudante reativado' : 'Estudante marcado como inativo',
          `${al.nome} ${chk.checked ? 'voltou a entrar' : 'não entra mais'} no cálculo de notas.`,
          'fa-solid fa-users text-primary'
        );
      } catch (err) {
        chk.checked = !chk.checked;
        showToast('Erro ao atualizar estudante', err.message, 'fa-solid fa-triangle-exclamation text-warning');
      }
    };
  });
}
