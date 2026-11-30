import { ETAPAS_CRONOGRAMA, criarCronogramaPadrao } from '../config/cronogramaData.js';
import {
  carregarCronograma, carregarRascunhoCronograma, salvarRascunhoCronograma,
  limparRascunhoCronograma, guardarCronogramaConfirmado, extrairCronograma,
  publicarCronograma, lerCronogramaRemoto
} from '../services/cronogramaService.js';
import { escapeHtml } from '../utils/formatters.js';

let estado = carregarCronograma();
let contexto;
let sujo = false;
let publicando = false;
let rascunhoRevisado = false;
let versaoBase = estado.versaoId;
let ultimoFoco;
const el = id => document.getElementById(id);

function etapaAtual() { return ETAPAS_CRONOGRAMA.find(item => item.id === estado.etapaAtual); }
function feedback(texto, erro = false) {
  const alvo = el('cronogramaFeedback');
  if (alvo) { alvo.textContent = texto; alvo.className = erro ? 'text-danger' : 'text-muted'; }
}

export function renderizarCronograma() {
  if (!el('listaCronograma')) return;
  const atual = etapaAtual();
  const indiceAtual = ETAPAS_CRONOGRAMA.indexOf(atual);
  el('cronogramaTituloAtual').textContent = atual.titulo;
  el('cronogramaPontoAtual').textContent = estado.pontoAtual || atual.descricao;
  el('cronogramaOrientacao').textContent = estado.orientacao;
  el('cronogramaConcluidas').textContent = `${estado.concluidas.length} de `
    + `${ETAPAS_CRONOGRAMA.length} etapas marcadas como concluídas`;
  el('cronogramaData').textContent = estado.atualizadoEm
    ? 'Atualizado pelo docente em ' + new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo'
    }).format(new Date(estado.atualizadoEm))
    : 'Percurso de trabalho atualizado para o Roteiro 06, após os cursos da SNCT.';
  el('pontoAtualRoteiros').textContent = atual.titulo;
  el('detalheAtualRoteiros').textContent = estado.pontoAtual || atual.descricao;
  const link = el('materialAtualCronograma');
  link.hidden = !atual.material;
  if (atual.material) link.href = atual.material;

  el('listaCronograma').innerHTML = ETAPAS_CRONOGRAMA.map((etapa, indice) => {
    const corrente = etapa.id === estado.etapaAtual;
    const concluida = estado.concluidas.includes(etapa.id);
    const status = corrente ? 'Estamos aqui' : concluida ? 'Concluída'
      : indice < indiceAtual ? 'Percurso anterior' : 'Prevista';
    return `<article class="timeline-item cronograma-etapa ${corrente ? 'cronograma-atual' : ''}"
      id="etapa-${etapa.id}" ${corrente ? 'aria-current="step"' : ''}>
      <div class="timeline-num">${String(indice + 1).padStart(2, '0')}</div>
      <div class="timeline-content">
        <h3>${escapeHtml(etapa.titulo)}</h3>
        <p>${escapeHtml(etapa.descricao)}</p>
        ${etapa.material ? `<a href="${etapa.material}" target="_blank" rel="noopener">Abrir roteiro</a>` : ''}
      </div>
      <span class="status-badge ${corrente ? 'text-bg-success' : concluida ? 'status-done' : 'status-next'}">
        ${status}</span>
    </article>`;
  }).join('');
  const chaveFoco = `${estado.etapaAtual}:${estado.versaoId}`;
  if (ultimoFoco !== chaveFoco) {
    if (contexto) contexto.destacarRoteiro(atual.card || '');
    ultimoFoco = chaveFoco;
  }
  if (!sujo && !publicando) preencherFormulario(estado);
}

function preencherFormulario(valor) {
  el('cronogramaEtapaAtual').value = valor.etapaAtual;
  el('cronogramaPontoInput').value = valor.pontoAtual;
  el('cronogramaOrientacaoInput').value = valor.orientacao;
  el('cronogramaListaConcluidas').querySelectorAll('input').forEach(campo => {
    campo.checked = valor.concluidas.includes(campo.value);
    campo.disabled = campo.value === valor.etapaAtual;
  });
  versaoBase = estado.versaoId;

}

function lerFormulario() {
  return {
    ...estado, etapaAtual: el('cronogramaEtapaAtual').value,
    pontoAtual: el('cronogramaPontoInput').value,
    orientacao: el('cronogramaOrientacaoInput').value,
    concluidas: [...el('cronogramaListaConcluidas').querySelectorAll('input:checked')]
      .map(campo => campo.value), autor: 'Prof. André Moraes'
  };
}

function guardarRascunho() {
  el('cronogramaListaConcluidas').querySelectorAll('input').forEach(campo => {
    campo.disabled = campo.value === el('cronogramaEtapaAtual').value;
    if (campo.disabled) campo.checked = false;
  });
  sujo = true;
  try {
    salvarRascunhoCronograma(lerFormulario());
    feedback('Rascunho neste navegador. Use Publicar para atualizar o que a turma vê.');
  } catch (erro) { feedback(erro.message, true); }
}

export function atualizarControlesCronograma() {
  if (!contexto || !el('formCronograma')) return;
  const permitido = contexto.podeEditar();
  if (permitido && !rascunhoRevisado) {
    rascunhoRevisado = true;
    const rascunho = carregarRascunhoCronograma();
    if (rascunho) {
      preencherFormulario(rascunho); sujo = true;
      feedback('Rascunho recuperado neste navegador. A turma continua vendo a versão publicada.');
    }
  }
  el('formCronograma').querySelector('fieldset').disabled = !permitido || publicando;
}

export function receberAtualizacaoCronograma(registros) {
  try {
    if (publicando) return;
    const recebido = extrairCronograma(registros);
    if (!recebido && estado.versaoId) return;
    const remoto = recebido || criarCronogramaPadrao();
    if (estado.atualizadoEm && remoto.atualizadoEm
        && Date.parse(remoto.atualizadoEm) < Date.parse(estado.atualizadoEm)) return;
    estado = guardarCronogramaConfirmado(remoto);
    renderizarCronograma();
  } catch (_) {
    feedback('A atualização recebida está inválida. Tente sincronizar novamente.', true);
  }
}

export function inicializarCronograma(opcoes) {
  contexto = opcoes;
  if (!el('formCronograma')) return;
  el('cronogramaEtapaAtual').innerHTML = ETAPAS_CRONOGRAMA.map(etapa =>
    `<option value="${etapa.id}">${escapeHtml(etapa.titulo)}</option>`).join('');
  el('cronogramaListaConcluidas').innerHTML = ETAPAS_CRONOGRAMA.map(etapa =>
    `<label class="cronograma-check"><input type="checkbox" value="${etapa.id}">
      <span>${escapeHtml(etapa.titulo)}</span></label>`).join('');
  renderizarCronograma();
  el('formCronograma').addEventListener('input', guardarRascunho);
  el('formCronograma').addEventListener('submit', async evento => {
    evento.preventDefault();
    if (!contexto.podeEditar() || publicando) return;
    const valor = lerFormulario();
    try { salvarRascunhoCronograma(valor); }
    catch (erro) { feedback(erro.message, true); return; }
    publicando = true; atualizarControlesCronograma();
    feedback('Publicando e confirmando a atualização para a turma…');
    try {
      estado = guardarCronogramaConfirmado(await publicarCronograma(valor, contexto.enviar, versaoBase));
      limparRascunhoCronograma(); sujo = false;
      renderizarCronograma(); preencherFormulario(estado);
      feedback('Publicado para a turma. Os estudantes recebem a atualização ao sincronizar o dashboard.');
      contexto.toast('Cronograma atualizado', 'Ponto atual publicado para a turma.', 'bi bi-check-circle');
    } catch (erro) { feedback(`${erro.message} O rascunho permanece salvo.`, true); }
    finally { publicando = false; atualizarControlesCronograma(); }
  });
  el('cronogramaMarcarAnteriores').addEventListener('click', () => {
    if (!contexto.podeEditar()) return;
    const indice = ETAPAS_CRONOGRAMA.findIndex(etapa => etapa.id === el('cronogramaEtapaAtual').value);
    el('cronogramaListaConcluidas').querySelectorAll('input').forEach((campo, i) => {
      campo.checked = i < indice;
    });
    guardarRascunho();
  });
  el('cronogramaRecarregar').addEventListener('click', async () => {
    if (!contexto.podeEditar() || publicando) return;
    try {
      const remoto = await lerCronogramaRemoto();
      estado = guardarCronogramaConfirmado(remoto || criarCronogramaPadrao());
      limparRascunhoCronograma(); sujo = false;
      renderizarCronograma(); feedback('Versão publicada carregada no formulário.');
    } catch (erro) { feedback(erro.message, true); }
  });
  atualizarControlesCronograma();
}
