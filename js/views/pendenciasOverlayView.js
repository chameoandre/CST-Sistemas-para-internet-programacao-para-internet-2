/**
 * Camada de Visualização: Lembrete de Sobreposição (Pendências & Avisos Direcionados)
 *
 * - Usa elemento nativo <dialog> com showModal() (top-layer acessível, trap de foco e ::backdrop).
 * - Exibe automaticamente para estudantes autenticados quando houver pendências ou avisos
 *   direcionados ainda não marcados como vistos/resolvidos.
 * - Cada clique em "Visto" / "Resolvido" grava online na aba privada Aval_Vistos (Google Sheets).
 * - Mantém um selo discreto no cabeçalho ("Pendências (N)") para reabertura sob demanda.
 */

import {
  obterEstadoAluno,
  montarPendenciasEstudante,
  registrarVistoPendencia,
  urlSeguraEntrega
} from "../services/avaliacaoService.js?v=20261217_notas1";
import { escapeHtml } from "../utils/formatters.js";
import { showToast } from "../utils/toast.js";

let contextoPendencias = {
  obterUsuario: () => null,
  ehDocente: () => false,
  obterDemandas: () => [],
  abrirAba: () => {},
  aoAtualizarAvaliacao: () => {}
};

let autoExibidoAssinatura = '';
let pendenciasAtuais = { itens: [], totalNaoVistos: 0, totalEntregasFaltando: 0 };

function formatarDataHoraCurta(iso) {
  const s = String(iso || '').trim();
  if (!s) return '';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function garantirDialogPendencias() {
  let dlg = document.getElementById('dialogPendenciasEstudante');
  if (dlg) return dlg;

  dlg = document.createElement('dialog');
  dlg.id = 'dialogPendenciasEstudante';
  dlg.className = 'pendencias-dialog';
  dlg.setAttribute('aria-labelledby', 'pendenciasDialogTitulo');
  dlg.setAttribute('aria-describedby', 'pendenciasDialogSubtitulo');
  dlg.setAttribute('closedby', 'none');

  // Impede fechamento acidental via Esc enquanto houver itens não vistos
  dlg.addEventListener('cancel', (e) => {
    if (pendenciasAtuais.totalNaoVistos > 0) {
      e.preventDefault();
    }
  });

  document.body.appendChild(dlg);
  return dlg;
}

export function inicializarOverlayPendencias(deps = {}) {
  contextoPendencias = { ...contextoPendencias, ...deps };
  const btnHeader = document.getElementById('btnPendenciasEstudanteHeader');
  if (btnHeader) {
    btnHeader.onclick = () => abrirOverlayPendencias(true);
  }
}

export function resetarControleAutoOverlay() {
  autoExibidoAssinatura = '';
}

export function atualizarBadgePendenciasHeader(res = pendenciasAtuais) {
  const btn = document.getElementById('btnPendenciasEstudanteHeader');
  if (!btn) return;

  const isDoc = Boolean(contextoPendencias.ehDocente());
  const usuario = contextoPendencias.obterUsuario();
  const totalBadge = Math.max(res.totalNaoVistos || 0, res.totalEntregasFaltando > 0 ? 1 : 0);

  if (isDoc || !usuario || totalBadge === 0) {
    btn.classList.add('d-none');
    return;
  }

  btn.classList.remove('d-none');
  const numEl = btn.querySelector('#pendenciasBadgeCount');
  if (numEl) {
    numEl.textContent = String(res.totalNaoVistos > 0 ? res.totalNaoVistos : res.totalEntregasFaltando);
  }
  btn.title = res.totalNaoVistos > 0
    ? `Você possui ${res.totalNaoVistos} pendência(s)/aviso(s) para revisar`
    : `Você ainda possui ${res.totalEntregasFaltando} entrega(s) sem link enviado`;
}

export function avaliarPendenciasEstudante({ abrirAutomaticamente = true } = {}) {
  const isDoc = Boolean(contextoPendencias.ehDocente());
  const usuario = contextoPendencias.obterUsuario();
  const estAluno = obterEstadoAluno();

  if (isDoc || !usuario || !estAluno || !estAluno.vinculado) {
    pendenciasAtuais = { itens: [], totalNaoVistos: 0, totalEntregasFaltando: 0 };
    atualizarBadgePendenciasHeader(pendenciasAtuais);
    fecharOverlayPendencias();
    return pendenciasAtuais;
  }

  pendenciasAtuais = montarPendenciasEstudante(estAluno, contextoPendencias.obterDemandas(), usuario);
  atualizarBadgePendenciasHeader(pendenciasAtuais);

  if (abrirAutomaticamente && pendenciasAtuais.totalNaoVistos > 0) {
    const assinatura = pendenciasAtuais.itens.map(i => i.itemId).join('|');
    if (assinatura !== autoExibidoAssinatura) {
      autoExibidoAssinatura = assinatura;
      abrirOverlayPendencias(false);
    }
  }

  return pendenciasAtuais;
}

export function abrirOverlayPendencias(forcarMesmoVazio = false) {
  const isDoc = Boolean(contextoPendencias.ehDocente());
  const usuario = contextoPendencias.obterUsuario();
  const estAluno = obterEstadoAluno();
  if (isDoc || !usuario || !estAluno || !estAluno.vinculado) return;

  pendenciasAtuais = montarPendenciasEstudante(estAluno, contextoPendencias.obterDemandas(), usuario);
  atualizarBadgePendenciasHeader(pendenciasAtuais);

  if (!forcarMesmoVazio && pendenciasAtuais.totalNaoVistos === 0) return;

  const dlg = garantirDialogPendencias();
  renderizarConteudoDialog(dlg, estAluno, pendenciasAtuais);

  if (!dlg.open) {
    if (typeof dlg.showModal === 'function') {
      dlg.showModal();
    } else {
      dlg.setAttribute('open', 'open');
    }
  }
}

export function fecharOverlayPendencias() {
  const dlg = document.getElementById('dialogPendenciasEstudante');
  if (!dlg) return;
  if (dlg.open) {
    if (typeof dlg.close === 'function') {
      dlg.close();
    } else {
      dlg.removeAttribute('open');
    }
  }
}

function renderizarConteudoDialog(dlg, estAluno, res) {
  const nomePrimeiro = (estAluno.aluno && estAluno.aluno.nome ? estAluno.aluno.nome : 'Estudante').split(' ')[0];

  const cardsHtml = res.itens.length
    ? res.itens.map(item => {
        const ehAlta = item.prioridade === 'alta';
        const linkExterno = item.linkAcao && !item.linkAcao.startsWith('#tab-') ? urlSeguraEntrega(item.linkAcao) : '';
        const badgesHtml = Array.isArray(item.badges) && item.badges.length
          ? `<div class="d-flex flex-wrap gap-1 mt-2">${item.badges.map(b => `<span class="pendencias-chip">${escapeHtml(b)}</span>`).join('')}</div>`
          : '';

        return `
          <article class="pendencia-item-card ${ehAlta ? 'pendencia-alta' : ''}" data-pendencia-card="${escapeHtml(item.itemId)}">
            <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-1">
              <span class="pendencia-cat-pill ${ehAlta ? 'alta' : 'media'}">
                <i class="fa-solid ${item.categoria === 'entregas' ? 'fa-list-check' : 'fa-bell'} me-1"></i>
                ${escapeHtml(item.rotuloCategoria)}
              </span>
              ${item.data ? `<span class="text-muted fs-label">${escapeHtml(formatarDataHoraCurta(item.data))}</span>` : ''}
            </div>
            <h4 class="font-outfit fs-body fw-bold text-heading mb-1">${escapeHtml(item.titulo)}</h4>
            <p class="text-muted fs-small mb-2" style="white-space: pre-line;">${escapeHtml(item.mensagem)}</p>
            ${badgesHtml}
            <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mt-3 pt-2 border-top">
              <div class="d-flex gap-2 flex-wrap">
                ${item.tabDestino
                  ? `<button type="button" class="btn btn-sm btn-primary" data-pendencia-ir-tab="${escapeHtml(item.tabDestino)}">
                      <i class="fa-solid fa-arrow-up-right-from-square me-1"></i> ${escapeHtml(item.rotuloBotaoAcao || 'Resolver agora')}
                    </button>`
                  : ''}
                ${linkExterno
                  ? `<a href="${escapeHtml(linkExterno)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-primary">
                      <i class="fa-solid fa-up-right-from-square me-1"></i> Abrir link
                    </a>`
                  : ''}
              </div>
              <button type="button" class="btn btn-sm btn-success" data-pendencia-visto="${escapeHtml(item.itemId)}" data-pendencia-acao="${escapeHtml(item.acaoVisto || 'visto')}">
                <i class="fa-solid fa-check me-1"></i> ${escapeHtml(item.rotuloBotaoVisto || 'Marcar como visto')}
              </button>
            </div>
          </article>
        `;
      }).join('')
    : `
      <div class="p-4 text-center">
        <i class="fa-solid fa-circle-check fa-2x text-success mb-2"></i>
        <h4 class="font-outfit fs-5 fw-bold text-heading mb-1">Nenhuma pendência pendente de leitura!</h4>
        <p class="text-muted fs-small mb-0">
          ${res.totalEntregasFaltando > 0
            ? `Você já marcou ciência, mas ainda há ${res.totalEntregasFaltando} atividade(s) sem link enviado na aba 6. Avaliação/Entregas.`
            : 'Todos os seus avisos e entregas estão em dia.'}
        </p>
      </div>
    `;

  dlg.innerHTML = `
    <div class="pendencias-dialog-surface">
      <header class="pendencias-dialog-header">
        <div>
          <div class="d-flex align-items-center gap-2 flex-wrap">
            <span class="badge-pill badge-pill-amber"><i class="fa-solid fa-bell me-1"></i> Atenção, ${escapeHtml(nomePrimeiro)}</span>
            ${res.totalNaoVistos > 0 ? `<span class="text-muted fs-label fw-semibold">${res.totalNaoVistos} item(ns) aguardando sua confirmação</span>` : ''}
          </div>
          <h3 class="font-outfit fs-5 fw-bold text-heading mt-2 mb-0" id="pendenciasDialogTitulo">
            Pendências &amp; Avisos Direcionados
          </h3>
          <p class="text-muted fs-small mb-0 mt-1" id="pendenciasDialogSubtitulo">
            Revise os itens abaixo e clique em <strong>Marcar como visto / resolvido</strong> (gravado na planilha online) para que parem de aparecer ao abrir o portal.
          </p>
        </div>
      </header>

      <div class="pendencias-dialog-body">
        <div id="pendenciasDialogErro" class="alert alert-danger py-2 fs-small d-none mb-3"></div>
        <div class="d-flex flex-column gap-3">
          ${cardsHtml}
        </div>
      </div>

      <footer class="pendencias-dialog-footer">
        <span class="text-muted fs-label">
          <i class="fa-solid fa-shield-halved text-success me-1"></i> Confirmações registradas online
        </span>
        <div class="d-flex gap-2 flex-wrap">
          ${res.totalEntregasFaltando > 0
            ? `<button type="button" class="btn btn-sm btn-outline-primary" id="btnPendenciasIrEntregas">
                <i class="bi bi-calculator-fill me-1"></i> Ir para 6. Avaliação/Entregas
              </button>`
            : ''}
          ${res.totalNaoVistos === 0
            ? `<button type="button" class="btn btn-sm btn-success" id="btnPendenciasFecharOk">Fechar</button>`
            : `<button type="button" class="btn btn-sm btn-outline-secondary" id="btnPendenciasFecharDepois" title="Fecha apenas nesta sessão; voltará a aparecer até você marcar como visto">Ver depois</button>`}
        </div>
      </footer>
    </div>
  `;

  // Eventos dos botões internos
  const errBox = dlg.querySelector('#pendenciasDialogErro');

  dlg.querySelectorAll('[data-pendencia-visto]').forEach(btn => {
    btn.onclick = async () => {
      const itemId = btn.dataset.pendenciaVisto;
      const acaoVisto = btn.dataset.pendenciaAcao || 'visto';
      if (errBox) errBox.classList.add('d-none');
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Salvando...';
      try {
        await registrarVistoPendencia({
          itemId,
          acaoVisto,
          usuarioAtual: contextoPendencias.obterUsuario()
        });
        pendenciasAtuais = montarPendenciasEstudante(obterEstadoAluno(), contextoPendencias.obterDemandas(), contextoPendencias.obterUsuario());
        atualizarBadgePendenciasHeader(pendenciasAtuais);
        if (pendenciasAtuais.totalNaoVistos === 0) {
          fecharOverlayPendencias();
          showToast('Confirmação registrada online!', 'Todos os avisos e pendências foram marcados como vistos.', 'fa-solid fa-circle-check text-success');
        } else {
          renderizarConteudoDialog(dlg, obterEstadoAluno(), pendenciasAtuais);
          showToast('Marcado como visto!', 'Registro gravado na planilha online.', 'fa-solid fa-check text-success');
        }
      } catch (err) {
        if (errBox) {
          errBox.textContent = err.message || 'Não foi possível registrar online. Verifique sua conexão.';
          errBox.classList.remove('d-none');
        }
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-check me-1"></i> Tentar novamente';
      }
    };
  });

  dlg.querySelectorAll('[data-pendencia-ir-tab]').forEach(btn => {
    btn.onclick = () => {
      const tabId = btn.dataset.pendenciaIrTab;
      fecharOverlayPendencias();
      contextoPendencias.abrirAba(tabId);
    };
  });

  const btnIrEnt = dlg.querySelector('#btnPendenciasIrEntregas');
  if (btnIrEnt) {
    btnIrEnt.onclick = () => {
      fecharOverlayPendencias();
      contextoPendencias.abrirAba('tab-avaliacao');
    };
  }

  const btnFechar = dlg.querySelector('#btnPendenciasFecharOk') || dlg.querySelector('#btnPendenciasFecharDepois');
  if (btnFechar) {
    btnFechar.onclick = fecharOverlayPendencias;
  }
}
