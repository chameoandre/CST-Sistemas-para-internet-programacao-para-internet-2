/** Configuração pública na mesma aba Demandas e no mesmo JSON do backend existente. */
import { ETAPAS_CRONOGRAMA, REGISTRO_CRONOGRAMA_ID, criarCronogramaPadrao }
  from '../config/cronogramaData.js?v=20261130_sigaa';

const CHAVE_CACHE = 'progweb2_cronograma_publicado_v1';
const CHAVE_RASCUNHO = 'progweb2_cronograma_rascunho_v1';
const ids = new Set(ETAPAS_CRONOGRAMA.map(etapa => etapa.id));

export function ehRegistroCronograma(registro) {
  return String((registro && registro.id) || '').toUpperCase() === REGISTRO_CRONOGRAMA_ID;
}

function dataCalendarioValida(data) {
  if (typeof data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
  const instante = new Date(`${data}T12:00:00Z`);
  return Number.isFinite(instante.getTime()) && instante.toISOString().slice(0, 10) === data;
}

function normalizarDatasEtapas(entrada = {}) {
  if (!entrada || Array.isArray(entrada) || typeof entrada !== 'object') {
    throw new Error('Datas das etapas inválidas.');
  }
  const resultado = {};
  for (const [id, periodo] of Object.entries(entrada)) {
    if (!ids.has(id) || !periodo || !dataCalendarioValida(periodo.inicio)) {
      throw new Error('Informe uma data inicial válida para a etapa.');
    }
    const fim = periodo.fim || '';
    if (fim && (!dataCalendarioValida(fim) || fim < periodo.inicio)) {
      throw new Error('A data final deve ser válida e igual ou posterior à inicial.');
    }
    resultado[id] = { inicio: periodo.inicio, fim };
  }
  return resultado;
}

export function normalizarCronograma(valor) {
  if (!valor || valor.esquema !== 1 || !ids.has(valor.etapaAtual)
      || !Array.isArray(valor.concluidas) || valor.concluidas.some(id => !ids.has(id))) {
    throw new Error('Configuração do cronograma inválida.');
  }
  for (const [campo, limite] of [['pontoAtual', 180], ['orientacao', 1200]]) {
    if (typeof valor[campo] !== 'string' || valor[campo].length > limite) {
      throw new Error(`Confira o campo ${campo} do cronograma.`);
    }
  }
  const atualizadoEm = typeof valor.atualizadoEm === 'string' ? valor.atualizadoEm : '';
  if (atualizadoEm && !Number.isFinite(Date.parse(atualizadoEm))) {
    throw new Error('Data do cronograma inválida.');
  }
  return {
    esquema: 1, etapaAtual: valor.etapaAtual,
    concluidas: [...new Set(valor.concluidas)].filter(id => id !== valor.etapaAtual),
    pontoAtual: valor.pontoAtual.trim(), orientacao: valor.orientacao.trim(),
    datasEtapas: normalizarDatasEtapas(valor.datasEtapas),
    versaoId: String(valor.versaoId || '').slice(0, 100), atualizadoEm,
    autor: String(valor.autor || '').slice(0, 100)
  };
}

function lerLocal(chave) {
  try {
    const texto = localStorage.getItem(chave);
    return texto ? normalizarCronograma(JSON.parse(texto)) : null;
  } catch (_) { return null; }
}

export function carregarCronograma() {
  return lerLocal(CHAVE_CACHE) || criarCronogramaPadrao();
}

export function carregarRascunhoCronograma() { return lerLocal(CHAVE_RASCUNHO); }
export function salvarRascunhoCronograma(valor) {
  localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(normalizarCronograma(valor)));
}
export function limparRascunhoCronograma() { localStorage.removeItem(CHAVE_RASCUNHO); }
export function guardarCronogramaConfirmado(valor) {
  const estado = normalizarCronograma(valor);
  try { localStorage.setItem(CHAVE_CACHE, JSON.stringify(estado)); } catch (_) {}
  return estado;
}

export function extrairCronograma(registros) {
  const registro = (registros || []).find(ehRegistroCronograma);
  return registro ? normalizarCronograma(JSON.parse(registro.descricao)) : null;
}

export function criarRegistroCronograma(valor) {
  const estado = normalizarCronograma(valor);
  const descricao = JSON.stringify(estado);
  if (descricao.length > 4000) throw new Error('A configuração excede o tamanho permitido.');
  return {
    id: REGISTRO_CRONOGRAMA_ID, projeto: 'CONFIGURACAO_UC',
    titulo: 'Configuração compartilhada do cronograma da UC', descricao,
    tipo: 'configuracao_cronograma', origem: 'docente', instrumento: 'CONFIG',
    pontos: 0, criterios: [], fixadaMural: false, tipoAtribuicao: 'turma',
    autor: estado.autor || 'Docente', notificarEmail: false
  };
}

export async function lerCronogramaRemoto() {
  const url = String((window.PROGWEB2_CONFIG && window.PROGWEB2_CONFIG.apiUrl) || '').trim();
  if (!url) throw new Error('Conexão compartilhada não configurada.');
  const resposta = await fetch(`${url}${url.includes('?') ? '&' : '?'}_t=${Date.now()}`, {
    method: 'GET', mode: 'cors', cache: 'no-store', signal: AbortSignal.timeout(20000)
  });
  if (!resposta.ok) throw new Error('Não foi possível consultar o cronograma publicado.');
  const dados = await resposta.json();
  if ((!dados || !dados.ok) || !Array.isArray(dados.demandas)) {
    throw new Error('O servidor não confirmou a leitura do cronograma.');
  }
  return extrairCronograma(dados.demandas);
}

export async function publicarCronograma(valor, enviar, versaoBase) {
  const remotoAntes = await lerCronogramaRemoto();
  if (((remotoAntes && remotoAntes.versaoId) || '') !== (versaoBase || '')) {
    throw new Error('O cronograma mudou em outro acesso. Recarregue o publicado antes de editar.');
  }
  const estado = normalizarCronograma({
    ...valor, versaoId: crypto.randomUUID(), atualizadoEm: new Date().toISOString()
  });
  await enviar('criarDemanda', {
    demanda: criarRegistroCronograma(estado), notificarEmail: false, destinatariosEmails: []
  });
  // Um POST opaco/no-cors não confirma gravação: conferir a versão lendo a planilha.
  const confirmado = await lerCronogramaRemoto();
  if (!confirmado || confirmado.versaoId !== estado.versaoId) {
    throw new Error('Publicação não confirmada. Seu rascunho foi mantido neste navegador.');
  }
  return confirmado;
}
