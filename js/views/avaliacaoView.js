/**
 * Camada de Visualização: Sistema Avaliativo Completo (Padrão PI-II adaptado para ProgWeb 2)
 *
 * - Visão Docente: Entregas por Roteiro (R01–R06), Lançamento A1–A4 (com rubricas),
 *   Fechamento & Exportação SIGAA + Publicação Controlada, Pesos Editáveis (A1–A4 e R01–R06),
 *   Turma (19 SIGAA ativos + 5 inativos) e Matriz Oficial de Rubricas.
 * - Visão Estudante: Confidencial ("Minhas Notas & Entregas" — apenas seus próprios dados
 *   e apenas itens já publicados pelo professor) + Matriz Oficial de Rubricas.
 * - Privacidade: nunca armazena notas/links/observações em arquivos públicos do repositório.
 */

import {
  INSTRUMENTOS_AVALIACAO,
  PESOS_INSTRUMENTOS_PADRAO,
  STATUS_ENTREGA_LISTA,
  STATUS_ENTREGA_MAP
} from "../config/avaliacaoData.js";
import { MATRIZES_RUBRICA } from "../config/rubricasData.js";
import {
  obterEstadoDocente,
  obterEstadoAluno,
  carregarPainelDocente,
  carregarMinhasAvaliacoes,
  calcularFechamentoTurma,
  calcularFechamentoEstudante,
  salvarEntregaRoteiro,
  importarEntregasLote,
  salvarNotaInstrumento,
  salvarPesosAvaliacao,
  publicarAvaliacoes,
  salvarStatusAlunoAvaliacao,
  notificarAvaliacaoIndividual,
  parsearLoteEntregas,
  gerarTSVSigaa,
  gerarCSVSigaa,
  formatarNota,
  campoNota,
  urlSeguraEntrega
} from "../services/avaliacaoService.js";
import { escapeHtml } from "../utils/formatters.js";
import { showToast } from "../utils/toast.js";

let contextoHost = {
  obterAlunos: () => [],
  obterUsuario: () => null,
  ehDocente: () => false,
  aoAtualizarAlunos: () => {},
  iniciarLoginGoogle: () => {}
};

let subabaAtual = 'entregas';
let filtroRoteiro = 'todos';
let filtroStatusEntrega = 'todos';
let buscaEntrega = '';
let buscaNotas = '';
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
      }
    } finally {
      carregando = false;
    }
  } else if (isDoc) {
    // Garante carga inicial rápida no primeiro acesso docente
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
    }
  }

  renderizarAbaAvaliacao();
}

export function trocarSubAbaAvaliacao(novaSubaba) {
  const isDoc = Boolean(contextoHost.ehDocente());
  const validasDoc = ['entregas', 'notas', 'fechamento', 'config', 'alunos', 'matriz'];
  const validasAl = ['minhas', 'matriz'];

  if (isDoc) {
    subabaAtual = validasDoc.includes(novaSubaba) ? novaSubaba : 'entregas';
  } else {
    subabaAtual = validasAl.includes(novaSubaba) ? novaSubaba : 'minhas';
  }
  renderizarAbaAvaliacao();
}

export function renderizarAbaAvaliacao() {
  const root = document.getElementById('avaliacaoRootContainer');
  if (!root) return;

  const isDoc = Boolean(contextoHost.ehDocente());
  if (isDoc && !['entregas', 'notas', 'fechamento', 'config', 'alunos', 'matriz'].includes(subabaAtual)) {
    subabaAtual = 'entregas';
  } else if (!isDoc && !['minhas', 'matriz'].includes(subabaAtual)) {
    subabaAtual = 'minhas';
  }

  const estado = obterEstadoDocente();
  const pesos = estado.pesos || PESOS_INSTRUMENTOS_PADRAO;

  const cardsInstrumentos = `
    <div class="row g-3 mb-4">
      ${INSTRUMENTOS_AVALIACAO.map(inst => `
        <div class="col-md-6 col-xl-3">
          <div class="aval-inst-card h-100" style="border-top: 4px solid ${inst.cor};">
            <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
              <span class="badge-pill" style="${inst.badgeStyle}">INSTRUMENTO ${inst.codigo}</span>
              <span class="aval-peso-chip">${pesos[inst.id]}%</span>
            </div>
            <h3 class="font-outfit fs-body fw-bold text-heading mb-1">${escapeHtml(inst.nome)}</h3>
            <p class="text-muted fs-small mb-0">${escapeHtml(inst.resumo)}</p>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  if (!isDoc) {
    root.innerHTML = `
      ${montarCabecalhoAba(false, estado)}
      ${cardsInstrumentos}
      <div class="notas-subnav" role="tablist">
        <button type="button" class="notas-subtab-btn ${subabaAtual === 'minhas' ? 'active' : ''}" data-aval-subtab="minhas" role="tab">
          <i class="fa-solid fa-user-graduate"></i> 1. Minhas Notas &amp; Entregas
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
        <span><i class="fa-solid fa-shield-halved text-success me-1"></i> <strong>Planilha privada conectada:</strong> notas, entregas e links sincronizados via Apps Script autenticado (Google OAuth2).</span>
        <button type="button" class="btn btn-sm btn-outline-success" id="btnAvalSincronizar"><i class="fa-solid fa-rotate me-1"></i> Sincronizar</button>
      </div>`
    : `<div class="aval-sync-banner warn mb-3">
        <span><i class="fa-solid fa-circle-info text-warning me-1"></i> <strong>Modo de pré-visualização local:</strong> ${escapeHtml(estado.avisoConexao || 'Autentique com conta Google docente e implante o Code.gs atualizado para gravar na planilha privada.')}</span>
        <div class="d-flex gap-2 flex-wrap">
          <button type="button" class="btn btn-sm btn-outline-primary" id="btnAvalLoginGoogle"><i class="bi bi-google me-1"></i> Entrar com Google</button>
          <button type="button" class="btn btn-sm btn-outline-secondary" id="btnAvalSincronizar"><i class="fa-solid fa-rotate me-1"></i> Tentar sincronizar</button>
        </div>
      </div>`;

  let corpoHtml = '';
  if (carregando) {
    corpoHtml = montarSpinner('Carregando painel docente de notas e entregas...');
  } else if (subabaAtual === 'entregas') {
    corpoHtml = montarSubabaEntregas(estado);
  } else if (subabaAtual === 'notas') {
    corpoHtml = montarSubabaNotas(estado);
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
    ${cardsInstrumentos}
    <div class="notas-subnav" role="tablist">
      <button type="button" class="notas-subtab-btn ${subabaAtual === 'entregas' ? 'active' : ''}" data-aval-subtab="entregas" role="tab">
        <i class="fa-solid fa-list-check"></i> 1. Entregas por Roteiro
      </button>
      <button type="button" class="notas-subtab-btn ${subabaAtual === 'notas' ? 'active' : ''}" data-aval-subtab="notas" role="tab">
        <i class="fa-solid fa-award"></i> 2. Notas A1–A4
      </button>
      <button type="button" class="notas-subtab-btn ${subabaAtual === 'fechamento' ? 'active' : ''}" data-aval-subtab="fechamento" role="tab">
        <i class="fa-solid fa-calculator"></i> 3. Fechamento &amp; SIGAA
      </button>
      <button type="button" class="notas-subtab-btn ${subabaAtual === 'config' ? 'active' : ''}" data-aval-subtab="config" role="tab">
        <i class="fa-solid fa-sliders"></i> 4. Pesos &amp; Roteiros
      </button>
      <button type="button" class="notas-subtab-btn ${subabaAtual === 'alunos' ? 'active' : ''}" data-aval-subtab="alunos" role="tab">
        <i class="fa-solid fa-users"></i> 5. Turma SIGAA
      </button>
      <button type="button" class="notas-subtab-btn ${subabaAtual === 'matriz' ? 'active' : ''}" data-aval-subtab="matriz" role="tab">
        <i class="fa-solid fa-table-cells"></i> 6. Rubricas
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
          ${isDoc ? 'Painel de Avaliações, Entregas &amp; Fechamento SIGAA' : 'Sistema Avaliativo, Minhas Entregas &amp; Rubricas'}
        </h2>
        <p class="panel-subtitle mb-0">
          ${isDoc
            ? `Acompanhamento individual dos ${ativosCount} estudantes ativos no SIGAA, controle de entregas por roteiro, pesos editáveis e fechamento ponderado.`
            : 'Consulte os instrumentos oficiais da disciplina, as matrizes de rubricas e o seu acompanhamento individual publicado pelo docente.'}
        </p>
      </div>
      <div class="d-flex align-items-center gap-2 flex-wrap">
        ${isDoc ? `
          <button type="button" class="btn-action btn-outline-action" id="btnAvalImportarLoteHeader">
            <i class="fa-solid fa-file-import text-primary"></i> Importar Entregas em Lote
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

  if (!usuario || (!usuario.email && !usuario.alunoId)) {
    return `
      <div class="aval-empty-box">
        <i class="fa-solid fa-lock fa-2x text-primary mb-3"></i>
        <h3 class="font-outfit fs-5 fw-bold text-heading mb-2">Acesso Individual &amp; Privado</h3>
        <p class="text-muted fs-body-sm mb-3">
          Por privacidade, notas, observações e links de entrega ficam protegidos na planilha privada da disciplina e só são exibidos individualmente após login com sua conta Google.
        </p>
        <button type="button" class="btn-action btn-primary-action" id="btnAvalAlunoEntrar">
          <i class="bi bi-google"></i> Entrar com minha Conta Google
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

  const avisoLocal = m.aviso
    ? `<div class="aval-sync-banner warn mb-3"><span><i class="fa-solid fa-circle-info me-1"></i> ${escapeHtml(m.aviso)}</span></div>`
    : '';

  const entregasRows = (m.entregas || []).map(ent => {
    const linkSeguro = urlSeguraEntrega(ent.link);
    return `
      <tr>
        <td>
          <strong class="text-heading">${escapeHtml(ent.codigo)}</strong>
          <div class="text-muted fs-small">${escapeHtml(ent.titulo)}</div>
        </td>
        <td>${badgeStatusHtml(ent.status)}</td>
        <td>
          ${linkSeguro
            ? `<a href="${escapeHtml(linkSeguro)}" target="_blank" rel="noopener" class="aval-link-pill"><i class="bi bi-github"></i> ${escapeHtml(rotuloCurtoUrl(linkSeguro))}</a>`
            : '<span class="text-muted fs-small">—</span>'}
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

  const instRows = (m.instrumentos || []).map(it => {
    const meta = INSTRUMENTOS_AVALIACAO.find(x => x.id === it.id) || { nome: it.id };
    return `
      <tr>
        <td><strong>${escapeHtml(it.id)}</strong> — ${escapeHtml(meta.nome)}</td>
        <td class="text-center">${it.peso}%</td>
        <td class="text-center">
          ${it.publicado
            ? `<strong class="text-heading">${formatarNota(it.nota)}</strong>`
            : '<span class="aval-selo">rascunho</span>'}
        </td>
        <td class="text-muted fs-small">${it.publicado && it.observacao ? escapeHtml(it.observacao) : '—'}</td>
      </tr>
    `;
  }).join('');

  const blocoFinal = m.finalPublicado && m.final
    ? `<tr class="aval-row-total">
        <td><strong>Média Final</strong></td>
        <td class="text-center"><strong>100%</strong></td>
        <td class="text-center">
          <strong class="text-heading">${formatarNota(m.final.mediaFinal)}</strong>
          ${m.final.parcial ? '<span class="aval-selo parcial ms-1">parcial</span>' : ''}
        </td>
        <td class="fs-small">${m.final.mediaFinal === null ? 'Sem notas lançadas' : (m.final.mediaFinal >= 6 ? 'Aprovação direta (≥ 6,0)' : 'Recuperação paralela (< 6,0)')}</td>
      </tr>`
    : `<tr class="aval-row-total">
        <td><strong>Média Final</strong></td>
        <td class="text-center">100%</td>
        <td class="text-center"><span class="aval-selo">não publicada</span></td>
        <td class="text-muted fs-small">Será exibida após o fechamento publicado pelo professor.</td>
      </tr>`;

  return `
    ${avisoLocal}
    <div class="aval-card-box mb-4">
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 pb-3 mb-3 border-bottom">
        <div>
          <span class="badge-pill badge-pill-blue"><i class="fa-solid fa-user-graduate me-1"></i> ${escapeHtml(m.aluno.nome)}</span>
          ${m.aluno.matricula ? `<span class="text-muted font-code fs-small ms-2">Matrícula: ${escapeHtml(m.aluno.matricula)}</span>` : ''}
        </div>
        <span class="text-muted fs-small"><i class="fa-solid fa-lock me-1"></i> Visualização individual confidencial</span>
      </div>

      <h3 class="font-outfit fs-5 fw-bold text-heading mb-2">
        <i class="fa-solid fa-list-check text-success me-1"></i> Minhas Entregas por Roteiro (R01–R06)
      </h3>
      <div class="table-responsive mb-4">
        <table class="table table-hover align-middle aval-table mb-0">
          <thead>
            <tr>
              <th>Roteiro</th>
              <th>Status</th>
              <th>Link Informado</th>
              <th>Data</th>
              <th class="text-center">Nota</th>
              <th>Observação Docente</th>
            </tr>
          </thead>
          <tbody>${entregasRows}</tbody>
        </table>
      </div>

      <h3 class="font-outfit fs-5 fw-bold text-heading mb-2">
        <i class="fa-solid fa-award text-primary me-1"></i> Notas Publicadas por Instrumento
      </h3>
      <div class="table-responsive">
        <table class="table table-hover align-middle aval-table mb-0">
          <thead>
            <tr>
              <th>Instrumento</th>
              <th class="text-center">Peso</th>
              <th class="text-center">Sua Nota</th>
              <th>Devolutiva</th>
            </tr>
          </thead>
          <tbody>
            ${instRows}
            ${blocoFinal}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ============================================================================
// SUBABA 1 (DOCENTE): ENTREGAS POR ROTEIRO (R01–R06)
// ============================================================================

function montarSubabaEntregas(estado) {
  const ativos = (estado.alunos || [])
    .filter(a => a.ativo !== false)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const roteiros = (estado.roteiros || []).filter(r => r.ativo);

  // KPIs do filtro selecionado (ou consolidado se todos)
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
        <span class="aval-kpi-lbl">Links GitHub Registrados</span>
      </div>
    </div>

    <div class="aval-toolbar mb-3">
      <div class="d-flex align-items-center gap-2 flex-wrap">
        <select id="avalSelectFiltroRoteiro" class="form-select form-select-sm aval-select-auto" aria-label="Filtrar roteiro">
          <option value="todos" ${filtroRoteiro === 'todos' ? 'selected' : ''}>Matriz Completa (R01–R06)</option>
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
      return `
        <tr>
          <td class="text-muted font-code">${idx + 1}</td>
          <td>
            <strong class="text-heading">${escapeHtml(a.nome)}</strong>
            <div class="text-muted font-code fs-label">${escapeHtml(a.matricula)}</div>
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
              <i class="fa-solid fa-pen-to-square"></i> Registrar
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
            <h3 class="font-outfit fs-5 fw-bold text-heading mb-0">${escapeHtml(rot.codigo)} — ${escapeHtml(rot.titulo)}</h3>
            <p class="text-muted fs-small mb-0">
              Peso relativo na A4: <strong>${rot.peso}</strong>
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

  // Visão matriz completa: 19 ativos × R01–R06
  const rowsMatriz = alunosFiltrados.map((a, idx) => {
    const cels = roteiros.map(r => {
      const ent = estado.entregas[`${r.id}|${a.id}`] || null;
      const st = ent ? ent.status : '';
      const info = STATUS_ENTREGA_MAP[st] || STATUS_ENTREGA_MAP[''];
      const temLink = Boolean(ent && urlSeguraEntrega(ent.link));
      const notaTxt = ent && ent.nota !== null && ent.nota !== undefined ? formatarNota(ent.nota) : '';
      const tip = [
        `${a.nome} — ${r.codigo}`,
        `Status: ${info.rotulo}`,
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
          <div class="text-muted font-code fs-label">${escapeHtml(a.matricula)}</div>
        </td>
        ${cels}
      </tr>
    `;
  }).join('');

  return `
    ${toolbar}
    <div class="aval-card-box">
      <p class="text-muted fs-small mb-3">
        Clique em qualquer célula para registrar o link do GitHub, status (<em>entregue</em>, <em>pendente de conferência</em> ou <em>não entregue</em>), data, nota opcional e observação. Filtre um roteiro específico acima para ver todos os links e observações em coluna.
      </p>
      <div class="table-responsive">
        <table class="table table-hover align-middle aval-table mb-0">
          <thead>
            <tr>
              <th>#</th>
              <th>Estudante (19 ativos)</th>
              ${roteiros.map(r => `
                <th class="text-center">
                  <div>${escapeHtml(r.curto)}</div>
                  <div class="text-muted fw-normal fs-label">peso ${r.peso}${r.prazo ? ' · ' + formatarDataBr(r.prazo).slice(0, 5) : ''}</div>
                  <span class="aval-selo ${r.publicado ? 'pub' : ''}">${r.publicado ? 'publicada' : 'rascunho'}</span>
                </th>
              `).join('')}
            </tr>
          </thead>
          <tbody>${rowsMatriz || '<tr><td colspan="8" class="text-center text-muted p-4">Nenhum estudante encontrado.</td></tr>'}</tbody>
        </table>
      </div>
    </div>
  `;
}

// ============================================================================
// SUBABA 2 (DOCENTE): LANÇAMENTO DE NOTAS POR INSTRUMENTO (A1–A4)
// ============================================================================

function montarSubabaNotas(estado) {
  const fech = calcularFechamentoTurma(estado);
  const p = estado.pesos || PESOS_INSTRUMENTOS_PADRAO;
  const termo = buscaNotas.trim().toLowerCase();
  const linhas = fech.linhas.filter(l => !termo || l.nome.toLowerCase().includes(termo) || l.matricula.includes(termo));

  const celNota = (l, inst) => {
    const val = l[inst];
    const reg = estado.notas[`${inst}|${l.id}`] || null;
    let sub = '';
    if (inst === 'A4') {
      sub = l.a4Info.origem === 'manual'
        ? 'manual'
        : `${l.a4Info.avaliados}/${l.a4Info.total} rot.`;
    } else if (reg && reg.observacao) {
      sub = 'com parecer';
    }
    return `
      <td class="text-center">
        <button type="button" class="aval-celula ${val === null ? 'aval-st-aberto' : (val >= 6 ? 'aval-st-entregue' : 'aval-st-nao')}"
          data-edit-nota="${inst}|${escapeHtml(l.id)}"
          title="${escapeHtml(reg && reg.observacao ? reg.observacao : `Lançar nota ${inst} de ${l.nome}`)}">
          <span class="aval-celula-top"><strong>${val === null ? 'lançar' : formatarNota(val)}</strong></span>
          ${sub ? `<span class="aval-celula-sub">${escapeHtml(sub)}</span>` : ''}
        </button>
      </td>
    `;
  };

  return `
    <div class="aval-toolbar mb-3">
      <div>
        <h3 class="font-outfit fs-5 fw-bold text-heading mb-0">Lançamento Individual por Instrumento (A1–A4)</h3>
        <p class="text-muted fs-small mb-0">Nenhuma nota é inventada: células sem lançamento ficam em aberto até você avaliar. A4 calcula automaticamente a média ponderada dos roteiros (ou aceita ajuste direto).</p>
      </div>
      <input type="search" id="avalBuscaNotas" class="form-control form-control-sm aval-search-inp" value="${escapeHtml(buscaNotas)}" placeholder="Buscar estudante...">
    </div>

    <div class="aval-card-box">
      <div class="table-responsive">
        <table class="table table-hover align-middle aval-table mb-0">
          <thead>
            <tr>
              <th>#</th>
              <th>Estudante</th>
              <th class="text-center">A1 (${p.A1}%)<div class="fw-normal text-muted fs-label">Teórica</div></th>
              <th class="text-center">A2 (${p.A2}%)<div class="fw-normal text-muted fs-label">Curso SNCT</div></th>
              <th class="text-center">A3 (${p.A3}%)<div class="fw-normal text-muted fs-label">Vitrine Flask</div></th>
              <th class="text-center">A4 (${p.A4}%)<div class="fw-normal text-muted fs-label">Roteiros</div></th>
              <th class="text-center">Média Final</th>
              <th class="text-end">Notificar</th>
            </tr>
          </thead>
          <tbody>
            ${linhas.map((l, idx) => `
              <tr>
                <td class="text-muted font-code">${idx + 1}</td>
                <td>
                  <strong class="text-heading">${escapeHtml(l.nome)}</strong>
                  <div class="text-muted font-code fs-label">${escapeHtml(l.matricula)}</div>
                </td>
                ${celNota(l, 'A1')}
                ${celNota(l, 'A2')}
                ${celNota(l, 'A3')}
                ${celNota(l, 'A4')}
                <td class="text-center">
                  <strong class="font-outfit text-heading">${formatarNota(l.mediaFinal)}</strong>
                  ${l.parcial ? '<div><span class="aval-selo parcial">parcial</span></div>' : ''}
                </td>
                <td class="text-end">
                  <button type="button" class="btn btn-sm btn-outline-secondary" data-notificar-aluno="${escapeHtml(l.id)}" title="Enviar e-mail individual de devolutiva via Apps Script">
                    <i class="fa-solid fa-envelope"></i>
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ============================================================================
// SUBABA 3 (DOCENTE): FECHAMENTO, PUBLICAÇÃO & EXPORTAÇÃO SIGAA
// ============================================================================

function montarSubabaFechamento(estado) {
  const fech = calcularFechamentoTurma(estado);
  const p = estado.pesos || PESOS_INSTRUMENTOS_PADRAO;
  const pub = estado.publicacao || {};

  const formulaTxt = INSTRUMENTOS_AVALIACAO
    .filter(i => Number(p[i.id]) > 0)
    .map(i => `${i.codigo} × ${p[i.id]}%`)
    .join(' + ');

  const linhasFech = fech.linhas.map((l, idx) => {
    let sitBadge = '<span class="aval-selo">Sem nota</span>';
    if (l.mediaFinal !== null) {
      if (l.parcial) {
        sitBadge = `<span class="aval-selo parcial" title="Falta: ${escapeHtml(l.faltando.join(', '))}">Parcial</span>`;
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
        <td class="text-center">${formatarNota(l.A1)}</td>
        <td class="text-center">${formatarNota(l.A2)}</td>
        <td class="text-center">${formatarNota(l.A3)}</td>
        <td class="text-center">
          ${formatarNota(l.A4)}
          <div class="text-muted fs-label">${l.a4Info.origem === 'manual' ? 'manual' : `${l.a4Info.avaliados}/${l.a4Info.total}`}</div>
        </td>
        <td class="text-center"><strong class="font-outfit text-heading">${formatarNota(l.mediaFinal)}</strong></td>
        <td class="text-center">${sitBadge}</td>
      </tr>
    `;
  }).join('');

  const linhasPubInst = INSTRUMENTOS_AVALIACAO.map(i => {
    const isPub = Boolean(pub[i.id]);
    return `
      <tr>
        <td><strong>${i.codigo}</strong> — ${escapeHtml(i.nome)} (${p[i.id]}%)</td>
        <td><span class="aval-selo ${isPub ? 'pub' : ''}">${isPub ? 'publicada' : 'rascunho'}</span></td>
        <td class="text-end">
          <button type="button" class="btn btn-sm ${isPub ? 'btn-outline-secondary' : 'btn-outline-success'}"
            data-pub-tipo="instrumento" data-pub-alvo="${i.id}" data-pub-novo="${isPub ? '0' : '1'}">
            ${isPub ? 'Recolher' : 'Publicar'}
          </button>
        </td>
      </tr>
    `;
  }).join('');

  const linhasPubRot = (estado.roteiros || []).filter(r => r.ativo).map(r => {
    const isPub = Boolean(r.publicado);
    return `
      <tr>
        <td>${escapeHtml(r.codigo)} — ${escapeHtml(r.titulo)}</td>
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
        <strong><i class="fa-solid fa-calculator text-success me-1"></i> Fórmula Ativa:</strong>
        <span>MF = ${escapeHtml(formulaTxt)}. Instrumentos ainda sem nota ficam fora do denominador e a média aparece como <em>Parcial</em>.</span>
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
          <h3 class="font-outfit fs-5 fw-bold text-heading mb-0">Planilha Consolidada para o SIGAA (19 ativos)</h3>
          <p class="text-muted fs-small mb-0">Notas com 1 casa decimal. Estudantes inativos ficam automaticamente de fora.</p>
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
              <th class="text-center">A1 (${p.A1}%)</th>
              <th class="text-center">A2 (${p.A2}%)</th>
              <th class="text-center">A3 (${p.A3}%)</th>
              <th class="text-center">A4 (${p.A4}%)</th>
              <th class="text-center">Média Final</th>
              <th class="text-center">Situação</th>
            </tr>
          </thead>
          <tbody>${linhasFech}</tbody>
        </table>
      </div>
      <textarea id="avalTsvFallback" class="form-control form-control-sm font-code mt-3 d-none" rows="5" readonly></textarea>
    </div>

    <div class="aval-card-box mb-4">
      <h3 class="font-outfit fs-5 fw-bold text-heading mb-1">
        <i class="fa-solid fa-eye text-primary me-1"></i> Controle de Publicação para os Estudantes (Padrão PI-II)
      </h3>
      <p class="text-muted fs-small mb-3">
        Enquanto estiver em <strong>rascunho</strong>, somente docentes veem. Após publicar, cada estudante autenticado vê exclusivamente as próprias notas e pareceres.
      </p>
      <div class="table-responsive">
        <table class="table table-sm align-middle aval-table mb-0">
          <thead>
            <tr>
              <th>Avaliação / Roteiro</th>
              <th>Visibilidade</th>
              <th class="text-end">Ação</th>
            </tr>
          </thead>
          <tbody>
            ${linhasPubInst}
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
// SUBABA 4 (DOCENTE): PESOS EDITÁVEIS (A1–A4 E ROTEIROS DENTRO DA A4)
// ============================================================================

function montarSubabaConfig(estado) {
  const p = estado.pesos || PESOS_INSTRUMENTOS_PADRAO;
  const roteiros = estado.roteiros || [];
  const somaRoteiros = roteiros.filter(r => r.ativo).reduce((t, r) => t + (Number(r.peso) || 0), 0);

  return `
    <form id="formAvalConfigPesos" class="aval-card-box mb-4">
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div>
          <h3 class="font-outfit fs-5 fw-bold text-heading mb-1">
            <i class="fa-solid fa-sliders text-primary me-1"></i> Pesos dos Instrumentos (A1–A4)
          </h3>
          <p class="text-muted fs-small mb-0">Os quatro pesos precisam somar exatamente 100%. Padrão do Plano de Ensino: 20% / 20% / 35% / 25%.</p>
        </div>
        <button type="button" class="btn btn-sm btn-outline-secondary" id="btnAvalRestaurarPesos">
          <i class="fa-solid fa-rotate-left me-1"></i> Restaurar Padrão (20/20/35/25)
        </button>
      </div>

      <div class="row g-3 mb-3">
        ${INSTRUMENTOS_AVALIACAO.map(i => `
          <div class="col-6 col-md-3">
            <label for="avalPeso${i.id}" class="form-label fw-bold fs-small">${i.codigo} — ${escapeHtml(i.curto)} (%)</label>
            <input type="number" step="1" min="0" max="100" class="form-control" id="avalPeso${i.id}" name="peso_${i.id}" value="${p[i.id]}" required>
          </div>
        `).join('')}
      </div>

      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4 pb-3 border-bottom">
        <span id="avalSomaPesosStatus" class="fw-bold fs-small"></span>
      </div>

      <h3 class="font-outfit fs-5 fw-bold text-heading mb-1">
        <i class="fa-solid fa-layer-group text-success me-1"></i> Pesos dos Roteiros dentro da A4
      </h3>
      <p class="text-muted fs-small mb-3">
        O peso de cada roteiro é relativo (ex.: peso 2 vale o dobro de peso 1 dentro dos <strong>${p.A4}%</strong> da A4). Desmarque <em>Ativo</em> para retirar um roteiro do cálculo sem perder o histórico de entregas.
      </p>

      <div class="table-responsive mb-3">
        <table class="table table-sm align-middle aval-table mb-0">
          <thead>
            <tr>
              <th>Roteiro</th>
              <th>Título</th>
              <th>Prazo</th>
              <th class="text-center">Peso na A4</th>
              <th class="text-center">Fatia da A4</th>
              <th class="text-center">Ativo</th>
            </tr>
          </thead>
          <tbody>
            ${roteiros.map(r => {
              const fatia = r.ativo && somaRoteiros > 0 ? Math.round((Number(r.peso) / somaRoteiros) * 100) : 0;
              return `
                <tr data-rot-config="${escapeHtml(r.id)}">
                  <td><strong>${escapeHtml(r.codigo)}</strong></td>
                  <td><input type="text" class="form-control form-control-sm" name="titulo_${escapeHtml(r.id)}" value="${escapeHtml(r.titulo)}"></td>
                  <td><input type="date" class="form-control form-control-sm" name="prazo_${escapeHtml(r.id)}" value="${escapeHtml(r.prazo || '')}"></td>
                  <td class="text-center" style="max-width: 100px;">
                    <input type="number" step="0.5" min="0" max="100" class="form-control form-control-sm text-center" name="peso_rot_${escapeHtml(r.id)}" value="${r.peso}">
                  </td>
                  <td class="text-center text-muted fs-small" data-fatia-rot="${escapeHtml(r.id)}">${r.ativo ? `${fatia}%` : '—'}</td>
                  <td class="text-center">
                    <input type="checkbox" class="form-check-input" name="ativo_rot_${escapeHtml(r.id)}" ${r.ativo ? 'checked' : ''} aria-label="${escapeHtml(r.codigo)} ativo">
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>

      <div class="d-flex justify-content-end">
        <button type="submit" class="btn-action btn-primary-action" id="btnAvalSalvarPesos">
          <i class="fa-solid fa-floppy-disk"></i> Salvar Pesos &amp; Roteiros
        </button>
      </div>
    </form>
  `;
}

// ============================================================================
// SUBABA 5 (DOCENTE): TURMA SIGAA (19 ATIVOS + 5 INATIVOS)
// ============================================================================

function montarSubabaAlunos(estado) {
  const todos = (estado.alunos || []).slice().sort((a, b) => {
    if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });
  const ativos = todos.filter(a => a.ativo !== false);
  const inativos = todos.filter(a => a.ativo === false);

  return `
    <div class="aval-card-box">
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div>
          <h3 class="font-outfit fs-5 fw-bold text-heading mb-1">
            <i class="fa-solid fa-users text-primary me-1"></i> Turma Oficial SIGAA (${ativos.length} ativos · ${inativos.length} inativos)
          </h3>
          <p class="text-muted fs-small mb-0">
            Estudantes inativos permanecem preservados sem exclusão, mas não entram nos cálculos de notas nem na exportação para o SIGAA.
          </p>
        </div>
      </div>

      <div class="table-responsive">
        <table class="table table-hover align-middle aval-table mb-0">
          <thead>
            <tr>
              <th>Estudante</th>
              <th>Matrícula</th>
              <th>E-mail de Login / Notificação</th>
              <th class="text-center">Situação SIGAA</th>
              <th class="text-end">Ativo no Cálculo</th>
            </tr>
          </thead>
          <tbody>
            ${todos.map(a => `
              <tr class="${a.ativo === false ? 'aval-row-inativo' : ''}">
                <td>
                  <strong class="text-heading">${escapeHtml(a.nome)}</strong>
                </td>
                <td class="font-code fs-small text-muted">${escapeHtml(a.matricula || '—')}</td>
                <td class="font-code fs-small text-muted">${escapeHtml(a.email || '—')}</td>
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
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ============================================================================
// SUBABA 6 (TODOS): MATRIZ OFICIAL DE RUBRICAS CONTEXTUAIS
// ============================================================================

function montarSubabaMatriz() {
  const modelo = MATRIZES_RUBRICA[matrizSelecionada] || MATRIZES_RUBRICA.A4_ROTEIROS;
  const botoes = Object.values(MATRIZES_RUBRICA).map(m => `
    <button type="button" class="btn btn-sm ${m.id === modelo.id ? 'btn-primary' : 'btn-outline-secondary'}" data-select-matriz="${m.id}">
      <i class="bi ${m.icone} me-1"></i> ${escapeHtml(m.id.replace('_', ' · '))}
    </button>
  `).join('');

  return `
    <div class="aval-card-box">
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div>
          <h3 class="font-outfit fs-5 fw-bold text-heading mb-1">
            <i class="bi ${modelo.icone} text-primary me-1"></i> ${escapeHtml(modelo.rotulo)}
          </h3>
          <p class="text-muted fs-small mb-0">Critérios estruturados em 4 dimensões (0,5 a 2,5 pontos cada = 10,0 pontos).</p>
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
// MODAIS INTERATIVOS (ENTREGA, NOTA COM RUBRICA, IMPORTAÇÃO EM LOTE)
// ============================================================================

function garantirModalContainer() {
  if (document.getElementById('avalModalOverlay')) return;
  const div = document.createElement('div');
  div.id = 'avalModalOverlay';
  div.className = 'app-modal-overlay';
  div.innerHTML = `
    <div class="app-modal-box aval-modal-box" role="dialog" aria-modal="true" aria-labelledby="avalModalTitulo">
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

  const corpo = abrirModalAvaliacao(
    `${rot.codigo} — ${aluno.nome}`,
    `${rot.titulo}${rot.prazo ? ` • Prazo: ${formatarDataBr(rot.prazo)}` : ''}`,
    `
      <form id="formAvalEntrega">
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

        <div class="mb-3">
          <label for="avalEntLink" class="form-label fw-bold fs-small">Link do GitHub / GitHub Pages informado</label>
          <div class="input-group">
            <input type="url" id="avalEntLink" name="link" class="form-control font-code" value="${escapeHtml(ent.link || '')}" placeholder="https://github.com/usuario/repositorio ou https://usuario.github.io/...">
            ${urlSeguraEntrega(ent.link) ? `<a href="${escapeHtml(urlSeguraEntrega(ent.link))}" target="_blank" rel="noopener" class="btn btn-outline-secondary">Abrir</a>` : ''}
          </div>
        </div>

        <div class="mb-3">
          <label for="avalEntObs" class="form-label fw-bold fs-small">Observação / Devolutiva</label>
          <textarea id="avalEntObs" name="observacao" class="form-control" rows="3" maxlength="600" placeholder="Ex.: Entregou arquivo no SIGAA sem link; conferir código ou publicar no GitHub Pages...">${escapeHtml(ent.observacao || '')}</textarea>
        </div>

        <div id="avalModalErro" class="alert alert-danger py-2 fs-small d-none"></div>
        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <button type="button" class="btn btn-outline-secondary" id="btnAvalModalCancelar">Cancelar</button>
          <button type="submit" class="btn btn-success" id="btnAvalModalSalvar"><i class="fa-solid fa-floppy-disk me-1"></i> Salvar Entrega</button>
        </div>
      </form>
    `
  );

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

function abrirModalNotaInstrumento(instrumento, alunoId) {
  const estado = obterEstadoDocente();
  const aluno = estado.alunos.find(a => a.id === String(alunoId));
  const inst = INSTRUMENTOS_AVALIACAO.find(i => i.id === instrumento);
  if (!aluno || !inst) return;

  const reg = estado.notas[`${instrumento}|${alunoId}`] || { nota: null, observacao: '', dimensoes: null };
  const calc = calcularFechamentoEstudante(aluno, estado);
  const rubrica = inst.rubricaId ? MATRIZES_RUBRICA[inst.rubricaId] : null;
  const dimsAtuais = reg.dimensoes || {};

  const rubricaHtml = rubrica ? `
    <div class="mb-3 p-3 rounded border" style="background: var(--bg-card-hover);">
      <div class="d-flex justify-content-between align-items-center mb-2">
        <strong class="fs-small text-heading"><i class="bi ${rubrica.icone} text-primary me-1"></i> Preenchimento opcional por Rubrica (4 × 2,5 pts)</strong>
        <button type="button" class="btn btn-sm btn-outline-secondary" id="btnLimparDims">Limpar rubrica</button>
      </div>
      ${rubrica.dimensoes.map((dim, idx) => {
        const val = dimsAtuais[`dim${idx}`];
        return `
          <div class="mb-2">
            <div class="fs-label fw-bold text-heading mb-1">${escapeHtml(dim.titulo)}</div>
            <div class="d-flex gap-1 flex-wrap">
              ${dim.niveis.map(n => `
                <button type="button" class="btn btn-sm ${val !== undefined && Math.abs(Number(val) - n.valor) < 0.05 ? 'btn-primary' : 'btn-outline-secondary'} aval-dim-btn"
                  data-dim-idx="${idx}" data-dim-val="${n.valor}">
                  ${escapeHtml(n.rotulo)}
                </button>
              `).join('')}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  ` : '';

  const dicaA4 = instrumento === 'A4'
    ? `<div class="alert alert-info py-2 fs-small mb-3">
        <strong>A4 por roteiros:</strong> média atual calculada dos roteiros avaliados (${calc.a4Info.avaliados}/${calc.a4Info.total}) = <strong>${formatarNota(calc.a4Info.origem === 'roteiros' ? calc.a4Info.nota : null)}</strong>.
        Deixe o campo de nota vazio para usar automaticamente a média dos roteiros, ou informe uma nota para sobrescrever manualmente.
      </div>`
    : '';

  const corpo = abrirModalAvaliacao(
    `${inst.codigo} — ${inst.nome}`,
    `${aluno.nome} (${aluno.matricula}) • Peso atual: ${estado.pesos[inst.id]}%`,
    `
      <form id="formAvalNotaInst">
        ${dicaA4}
        ${rubricaHtml}
        <div class="row g-3 mb-3">
          <div class="col-md-4">
            <label for="avalInstNota" class="form-label fw-bold fs-small">Nota (0,0 a 10,0)</label>
            <input type="text" inputmode="decimal" id="avalInstNota" name="nota" class="form-control" value="${escapeHtml(campoNota(reg.nota))}" placeholder="vazio = sem nota">
          </div>
          <div class="col-md-8">
            <label for="avalInstObs" class="form-label fw-bold fs-small">Parecer / Observação (visível ao aluno após publicação)</label>
            <textarea id="avalInstObs" name="observacao" class="form-control" rows="3" maxlength="800" placeholder="Devolutiva formativa sobre este instrumento...">${escapeHtml(reg.observacao || '')}</textarea>
          </div>
        </div>
        <div id="avalModalErro" class="alert alert-danger py-2 fs-small d-none"></div>
        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <button type="button" class="btn btn-outline-secondary" id="btnAvalModalCancelar">Cancelar</button>
          <button type="submit" class="btn btn-success" id="btnAvalModalSalvar"><i class="fa-solid fa-floppy-disk me-1"></i> Salvar Nota</button>
        </div>
      </form>
    `
  );

  const dimsSelecionadas = { ...dimsAtuais };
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
        corpo.querySelector('#avalInstNota').value = formatarNota(Math.min(10, soma));
      }
    };
  });

  const btnLimpar = corpo.querySelector('#btnLimparDims');
  if (btnLimpar) {
    btnLimpar.onclick = () => {
      Object.keys(dimsSelecionadas).forEach(k => delete dimsSelecionadas[k]);
      corpo.querySelectorAll('.aval-dim-btn').forEach(o => { o.className = 'btn btn-sm btn-outline-secondary aval-dim-btn'; });
    };
  }

  corpo.querySelector('#btnAvalModalCancelar').onclick = fecharModalAvaliacao;
  corpo.querySelector('#formAvalNotaInst').onsubmit = async (e) => {
    e.preventDefault();
    const btn = corpo.querySelector('#btnAvalModalSalvar');
    const errBox = corpo.querySelector('#avalModalErro');
    errBox.classList.add('d-none');
    btn.disabled = true;
    try {
      const fd = new FormData(e.target);
      await salvarNotaInstrumento({
        alunoId: aluno.id,
        instrumento,
        nota: fd.get('nota'),
        observacao: fd.get('observacao'),
        dimensoes: Object.keys(dimsSelecionadas).length ? dimsSelecionadas : null
      });
      fecharModalAvaliacao();
      renderizarAbaAvaliacao();
      showToast('Nota registrada', `${inst.codigo} de ${aluno.nome} salva.`, 'fa-solid fa-award text-success');
    } catch (err) {
      errBox.textContent = err.message || 'Erro ao salvar nota.';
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
    'Cole uma lista em formato "Nome; status; link; data; observação" ou JSON — nada é salvo no repositório público.',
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
          <div class="form-text fs-label text-muted">Status aceitos: <code>entregue</code>, <code>pendente_conferencia</code>, <code>nao_entregue</code>.</div>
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

  const resumoAuto = [
    `Olá, ${aluno.nome.split(' ')[0]},`,
    '',
    'Segue a atualização do seu acompanhamento em Programação para a Internet 2:',
    `• A1 (Prova Teórica): ${formatarNota(calc.A1)}`,
    `• A2 (Curso SNCT): ${formatarNota(calc.A2)}`,
    `• A3 (Vitrine Flask): ${formatarNota(calc.A3)}`,
    `• A4 (Roteiros & Participação): ${formatarNota(calc.A4)}`,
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
          <input type="text" id="avalNotifAssunto" name="assunto" class="form-control" value="[ProgWeb 2] Atualização de Avaliações e Entregas" required>
        </div>
        <div class="mb-3">
          <label for="avalNotifMsg" class="form-label fw-bold fs-small">Mensagem</label>
          <textarea id="avalNotifMsg" name="mensagem" class="form-control" rows="8" required>${escapeHtml(resumoAuto)}</textarea>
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
}

function ligarEventosDocente(root, estado) {
  const btnSync = root.querySelector('#btnAvalSincronizar');
  if (btnSync) btnSync.onclick = () => atualizarAbaAvaliacao(true);

  const btnImportHeader = root.querySelector('#btnAvalImportarLoteHeader');
  if (btnImportHeader) btnImportHeader.onclick = abrirModalImportarLote;

  const btnImport = root.querySelector('#btnAvalImportarLote');
  if (btnImport) btnImport.onclick = abrirModalImportarLote;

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

  const inpBuscaNotas = root.querySelector('#avalBuscaNotas');
  if (inpBuscaNotas) {
    inpBuscaNotas.oninput = () => {
      buscaNotas = inpBuscaNotas.value;
      const pos = inpBuscaNotas.selectionStart;
      renderizarAbaAvaliacao();
      const novo = document.getElementById('avalBuscaNotas');
      if (novo) { novo.focus(); novo.setSelectionRange(pos, pos); }
    };
  }

  // Células de entrega
  root.querySelectorAll('[data-edit-entrega]').forEach(btn => {
    btn.onclick = () => {
      const [rotId, alunoId] = btn.dataset.editEntrega.split('|');
      abrirModalEntrega(rotId, alunoId);
    };
  });

  // Células de nota
  root.querySelectorAll('[data-edit-nota]').forEach(btn => {
    btn.onclick = () => {
      const [inst, alunoId] = btn.dataset.editNota.split('|');
      abrirModalNotaInstrumento(inst, alunoId);
    };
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

  // Formulário de pesos & roteiros
  const formPesos = root.querySelector('#formAvalConfigPesos');
  if (formPesos) {
    const atualizarSomas = () => {
      const s = ['A1', 'A2', 'A3', 'A4'].reduce((t, k) => {
        const inp = formPesos.querySelector(`[name="peso_${k}"]`);
        return t + (Number(inp ? inp.value : 0) || 0);
      }, 0);
      const statusEl = formPesos.querySelector('#avalSomaPesosStatus');
      if (statusEl) {
        const ok = Math.abs(s - 100) < 0.01;
        statusEl.className = `fw-bold fs-small ${ok ? 'text-success' : 'text-danger'}`;
        statusEl.textContent = `Soma dos instrumentos: ${s}%${ok ? ' (OK)' : ' — precisa somar exatamente 100%'}`;
      }
      let somaRot = 0;
      const ativosMap = {};
      estado.roteiros.forEach(r => {
        const chkAtivo = formPesos.querySelector(`[name="ativo_rot_${r.id}"]`);
        const inpPeso = formPesos.querySelector(`[name="peso_rot_${r.id}"]`);
        const ativo = chkAtivo ? chkAtivo.checked : false;
        const peso = Number(inpPeso ? inpPeso.value : 0) || 0;
        ativosMap[r.id] = { ativo, peso };
        if (ativo) somaRot += peso;
      });
      estado.roteiros.forEach(r => {
        const cel = formPesos.querySelector(`[data-fatia-rot="${r.id}"]`);
        if (cel) {
          const info = ativosMap[r.id];
          cel.textContent = info.ativo && somaRot > 0 ? `${Math.round((info.peso / somaRot) * 100)}%` : '—';
        }
      });
    };

    formPesos.addEventListener('input', atualizarSomas);
    formPesos.addEventListener('change', atualizarSomas);
    atualizarSomas();

    const btnReset = formPesos.querySelector('#btnAvalRestaurarPesos');
    if (btnReset) {
      btnReset.onclick = () => {
        Object.entries(PESOS_INSTRUMENTOS_PADRAO).forEach(([k, v]) => {
          const inp = formPesos.querySelector(`[name="peso_${k}"]`);
          if (inp) inp.value = v;
        });
        atualizarSomas();
      };
    }

    formPesos.onsubmit = async (e) => {
      e.preventDefault();
      const btn = formPesos.querySelector('#btnAvalSalvarPesos');
      btn.disabled = true;
      try {
        const novosPesos = {
          A1: formPesos.querySelector('[name="peso_A1"]').value,
          A2: formPesos.querySelector('[name="peso_A2"]').value,
          A3: formPesos.querySelector('[name="peso_A3"]').value,
          A4: formPesos.querySelector('[name="peso_A4"]').value
        };
        const novosRoteiros = estado.roteiros.map(r => ({
          ...r,
          titulo: formPesos.querySelector(`[name="titulo_${r.id}"]`).value.trim() || r.titulo,
          prazo: formPesos.querySelector(`[name="prazo_${r.id}"]`).value,
          peso: Number(formPesos.querySelector(`[name="peso_rot_${r.id}"]`).value) || 0,
          ativo: Boolean(formPesos.querySelector(`[name="ativo_rot_${r.id}"]`).checked)
        }));
        await salvarPesosAvaliacao({ pesos: novosPesos, roteiros: novosRoteiros });
        renderizarAbaAvaliacao();
        showToast('Pesos atualizados', 'Fórmula de fechamento e roteiros recalculados.', 'fa-solid fa-sliders text-success');
      } catch (err) {
        btn.disabled = false;
        showToast('Atenção nos pesos', err.message || 'Erro ao salvar pesos.', 'fa-solid fa-triangle-exclamation text-warning');
      }
    };
  }

  // Alternar ativo/inativo na sub-aba Turma SIGAA
  root.querySelectorAll('[data-toggle-aluno-ativo]').forEach(chk => {
    chk.onchange = async () => {
      const id = chk.dataset.toggleAlunoAtivo;
      const al = estado.alunos.find(a => a.id === id);
      if (!al) return;
      try {
        await salvarStatusAlunoAvaliacao({ ...al, ativo: chk.checked });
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
