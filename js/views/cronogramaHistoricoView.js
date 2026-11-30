import {
  TOPICOS_SIGAA, DIAS_CALENDARIO_SIGAA, NOTAS_RECONCILIACAO,
  PLANEJAMENTO_ANTERIOR, topicosNaData
} from '../config/cronogramaHistoricoData.js?v=20261130_sigaa';
import { ETAPAS_CRONOGRAMA } from '../config/cronogramaData.js?v=20261130_sigaa';
import { escapeHtml } from '../utils/formatters.js';

let ultimaAssinatura;
const el = id => document.getElementById(id);
export function dataBR(data) { return data.split('-').reverse().join('/'); }
export function intervaloBR(inicio, fim) {
  return !fim || fim === inicio ? dataBR(inicio) : `${dataBR(inicio)} a ${dataBR(fim)}`;
}

export function renderizarHistoricoCronograma(estado) {
  if (!el('historicoTopicosSigaa')) return;
  const datas = estado.datasEtapas || {};
  const assinatura = JSON.stringify(datas);
  if (ultimaAssinatura === assinatura) return;
  ultimaAssinatura = assinatura;
  el('historicoTopicosSigaa').innerHTML = TOPICOS_SIGAA.map(topico => `
    <tr>
      <td><time datetime="${topico.inicio}">${dataBR(topico.inicio)}</time>
        ${topico.fim !== topico.inicio ? `<span class="d-block">a ${dataBR(topico.fim)}</span>` : ''}</td>
      <td><strong>${escapeHtml(topico.titulo)}</strong></td>
      <td>${escapeHtml(topico.relacao)}
        ${topico.material ? `<a class="d-block mt-1" href="${topico.material}"
          target="_blank" rel="noopener">Consultar material relacionado</a>` : ''}</td>
    </tr>`).join('');

  const meses = [...new Set(DIAS_CALENDARIO_SIGAA.map(dia => dia.data.slice(0, 7)))];
  el('historicoCalendarioSigaa').innerHTML = meses.map(mes => {
    const dias = DIAS_CALENDARIO_SIGAA.filter(dia => dia.data.startsWith(mes));
    const nome = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(`${mes}-15T12:00:00Z`));
    return `<details class="cronograma-mes" ${mes >= '2026-11' ? 'open' : ''}>
      <summary>${escapeHtml(nome)} · ${dias.length} datas na captura</summary>
      <div class="table-responsive mt-3"><table class="table cronograma-tabela">
        <caption>Datas de ${escapeHtml(nome)} transcritas do calendário apresentado.</caption>
        <thead><tr><th scope="col">Data</th><th scope="col">Marcação</th>
          <th scope="col">Tópico que abrange a data</th></tr></thead>
        <tbody>${dias.map(dia => {
          const topicos = topicosNaData(dia.data);
          const informadas = ETAPAS_CRONOGRAMA.filter(etapa => {
            const periodo = datas[etapa.id];
            return periodo && periodo.inicio <= dia.data && dia.data <= (periodo.fim || periodo.inicio);
          });
          const verde = dia.marcacao === 'verde';
          return `<tr data-data-sigaa="${dia.data}">
            <td><time datetime="${dia.data}">${dataBR(dia.data)}</time></td>
            <td><span class="cronograma-marcacao ${verde ? 'marcacao-verde' : 'marcacao-azul'}">
              ${verde ? 'Verde no SIGAA' : 'Azul, sem verde'}</span>
              ${verde ? '' : '<span class="d-block small text-muted">Previsão a confirmar</span>'}</td>
            <td>${topicos.length ? topicos.map(topico =>
              `<p class="mb-1">${escapeHtml(topico.titulo)}</p>`).join('')
              : '<span class="text-muted">Conteúdo não informado na captura.</span>'}
              ${informadas.map(etapa => `<p class="mt-2 mb-0"><strong>Informado pelo docente:</strong>
                ${escapeHtml(etapa.titulo)}</p>`).join('')}</td>
          </tr>`;
        }).join('')}</tbody></table></div>
    </details>`;
  }).join('');
  el('historicoNotasSigaa').innerHTML = NOTAS_RECONCILIACAO.map(nota =>
    `<li>${escapeHtml(nota)}</li>`).join('');
  el('planejamentoAnteriorCronograma').innerHTML = PLANEJAMENTO_ANTERIOR.map(topico => `
    <article class="cronograma-plano-anterior">
      <span class="badge bg-secondary-subtle text-secondary mb-2">Tópico ${String(topico.numero).padStart(2, '0')}
        · Planejamento anterior</span>
      <h4>${escapeHtml(topico.titulo)}</h4>
      <p>${escapeHtml(topico.descricao)}</p>
    </article>`).join('');
}

export function inicializarVisoesCronograma() {
  const botoes = document.querySelectorAll('[data-cronograma-visao]');
  botoes.forEach(botao => botao.addEventListener('click', () => {
    botoes.forEach(item => item.setAttribute('aria-pressed', String(item === botao)));
    document.querySelectorAll('[data-cronograma-painel]').forEach(painel => {
      painel.hidden = painel.dataset.cronogramaPainel !== botao.dataset.cronogramaVisao;
    });
  }));
}
