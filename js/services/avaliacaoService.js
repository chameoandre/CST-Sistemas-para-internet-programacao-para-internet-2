/**
 * Serviço do Sistema Avaliativo (Padrão PI-II adaptado para ProgWeb 2).
 *
 * Modelo avaliativo:
 * - 100% baseado nos roteiros implementados, entrega oficial do SIGAA (Roteiro 03 / Ativ. 1)
 *   e novos roteiros acompanhados pelo repositório GitHub de cada estudante (sem Prova Teórica).
 * - Pesos iguais (= 1) por padrão, totalmente editáveis por roteiro no painel docente.
 * - Nunca inventa notas: roteiros sem lançamento ficam fora do denominador e marcam média "parcial".
 * - Estudantes marcados como ativo: false não entram no cálculo nem na exportação do SIGAA.
 * - Privacidade: notas, observações, entregas e repositórios GitHub ficam apenas na planilha
 *   Google privada via Apps Script autenticado (idToken) — nunca em arquivos do repositório.
 */

import {
  ORIGENS_ROTEIRO,
  ROTEIROS_ENTREGA_PADRAO,
  PUBLICACAO_PADRAO,
  STATUS_ENTREGA_MAP
} from "../config/avaliacaoData.js?v=20261211_aval6";
import { ESTUDANTES_PADRAO, IDS_ESTUDANTES_INATIVOS_SIGAA } from "../config/constants.js?v=20261211_aval6";
import { chamarApiAutenticada } from "./apiService.js?v=20261211_aval6";
import { obterIdTokenGoogle, removerAcentos } from "./authService.js?v=20261211_aval6";

const SESSION_PREVIEW_KEY = 'progweb2_avaliacao_preview_docente_v3';

function clonar(v) {
  return JSON.parse(JSON.stringify(v));
}

export function parseNota(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  if (Number.isNaN(n)) return null;
  return Math.max(0, Math.min(10, Math.round((n + 1e-9) * 100) / 100));
}

export function arredondar1(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return null;
  return Math.round((Number(n) + 1e-9) * 10) / 10;
}

export function formatarNota(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '—';
  return arredondar1(n).toFixed(1).replace('.', ',');
}

export function campoNota(n) {
  const num = parseNota(n);
  return num === null ? '' : String(num).replace('.', ',');
}

export function urlSeguraEntrega(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  return /^https?:\/\/[^\s<>"'`]+$/i.test(s) ? s : '';
}

export function normalizarStatusEntrega(status) {
  const s = String(status || '').trim().toLowerCase();
  if (s === 'entregue' || s === 'no_prazo' || s === 'concluido' || s === 'ok') return 'entregue';
  if (s === 'pendente_conferencia' || s === 'pendente de conferência' || s === 'pendente de conferencia' || s === 'pendente') return 'pendente_conferencia';
  if (s === 'nao_entregue' || s === 'não entregue' || s === 'nao entregue' || s === 'ausente') return 'nao_entregue';
  return '';
}

export function normalizarOrigemRoteiro(origem) {
  const s = String(origem || '').trim().toLowerCase();
  if (s === 'sigaa') return 'sigaa';
  if (s === 'snct') return 'snct';
  return 'repositorio';
}

export function normalizarRoteiro(r, idx = 0) {
  const fallbackId = 'R' + String(idx + 1).padStart(2, '0');
  const id = String((r && r.id) || fallbackId).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || fallbackId;
  const padrao = ROTEIROS_ENTREGA_PADRAO.find(p => p.id === id) || null;
  const pesoRaw = r && r.peso !== undefined && r.peso !== null
    ? Number(String(r.peso).replace(',', '.'))
    : 1;
  return {
    id,
    codigo: String((r && r.codigo) || (padrao && padrao.codigo) || id).trim(),
    curto: String((r && r.curto) || (padrao && padrao.curto) || id).trim(),
    titulo: String((r && r.titulo) || (padrao && padrao.titulo) || '').trim(),
    descricao: String((r && r.descricao) || (padrao && padrao.descricao) || '').trim(),
    origem: normalizarOrigemRoteiro(
      r && r.origem ? r.origem : (padrao ? padrao.origem : (id === 'R03' ? 'sigaa' : (id === 'SNCT' ? 'snct' : 'repositorio')))
    ),
    prazo: String((r && r.prazo) || '').trim(),
    peso: Number.isNaN(pesoRaw) ? 1 : Math.max(0, pesoRaw),
    ativo: r ? (r.ativo !== false && String(r.ativo) !== 'false') : true,
    publicado: r ? (r.publicado === true || String(r.publicado) === 'sim' || String(r.publicado) === 'true') : false
  };
}

export function gerarProximoIdRoteiro(roteiros = []) {
  let maior = 0;
  (roteiros || []).forEach(r => {
    const m = /^R(\d+)/i.exec(String(r && r.id || '').trim());
    if (m) {
      const num = Number(m[1]);
      if (num > maior) maior = num;
    }
  });
  return 'R' + String(maior + 1).padStart(2, '0');
}

export function criarEstadoInicial(alunosBase = null) {
  const base = Array.isArray(alunosBase) && alunosBase.length
    ? alunosBase
    : ESTUDANTES_PADRAO;

  const alunos = base.map(a => ({
    id: String(a.id),
    matricula: String(a.matricula || ''),
    nome: String(a.nome || ''),
    equipe: String(a.equipe || 'Sem equipe definida'),
    email: String(a.email || '').toLowerCase().trim(),
    repoGithub: String(a.repoGithub || '').trim(),
    ativo: a.ativo === undefined
      ? !IDS_ESTUDANTES_INATIVOS_SIGAA.includes(String(a.id))
      : Boolean(a.ativo)
  }));

  return {
    conectadoNuvem: false,
    fonte: 'local',
    avisoConexao: '',
    roteiros: clonar(ROTEIROS_ENTREGA_PADRAO),
    publicacao: { ...PUBLICACAO_PADRAO },
    entregas: {},   // chave `${roteiroId}|${alunoId}`
    alunos,
    avisos: [],
    vistos: [],
    historico: []
  };
}

let estadoDocente = criarEstadoInicial();
let estadoAluno = null;

export function obterEstadoDocente() {
  return estadoDocente;
}

export function obterEstadoAluno() {
  return estadoAluno;
}

function carregarPreviewSession(alunosBase) {
  try {
    const raw = sessionStorage.getItem(SESSION_PREVIEW_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const base = criarEstadoInicial(alunosBase);
    return {
      ...base,
      roteiros: Array.isArray(parsed.roteiros) && parsed.roteiros.length
        ? parsed.roteiros.map((r, i) => normalizarRoteiro(r, i))
        : base.roteiros,
      publicacao: { ...base.publicacao, ...(parsed.publicacao || {}) },
      entregas: parsed.entregas && typeof parsed.entregas === 'object' ? parsed.entregas : {},
      alunos: Array.isArray(parsed.alunos) && parsed.alunos.length
        ? parsed.alunos.map(a => ({
            id: String(a.id),
            matricula: String(a.matricula || ''),
            nome: String(a.nome || ''),
            equipe: String(a.equipe || 'Sem equipe definida'),
            email: String(a.email || '').toLowerCase().trim(),
            repoGithub: String(a.repoGithub || '').trim(),
            ativo: a.ativo !== false
          }))
        : base.alunos,
      avisos: Array.isArray(parsed.avisos) ? parsed.avisos : [],
      vistos: Array.isArray(parsed.vistos) ? parsed.vistos : [],
      historico: Array.isArray(parsed.historico) ? parsed.historico : []
    };
  } catch (_) {
    return null;
  }
}

function salvarPreviewSession(estado) {
  try {
    sessionStorage.setItem(SESSION_PREVIEW_KEY, JSON.stringify({
      roteiros: estado.roteiros,
      publicacao: estado.publicacao,
      entregas: estado.entregas,
      alunos: estado.alunos,
      historico: estado.historico
    }));
  } catch (_) {}
}

function mesclarEstadoServidor(payload, alunosBase) {
  const base = criarEstadoInicial(alunosBase);
  const srv = payload && (payload.avaliacao || payload.painel || payload);
  if (!srv || typeof srv !== 'object') return base;

  const entregasMap = {};
  if (Array.isArray(srv.entregas)) {
    srv.entregas.forEach(e => {
      if (!e || !e.roteiroId || !e.alunoId) return;
      entregasMap[`${e.roteiroId}|${e.alunoId}`] = {
        roteiroId: String(e.roteiroId),
        alunoId: String(e.alunoId),
        status: normalizarStatusEntrega(e.status),
        link: String(e.link || '').trim(),
        data: String(e.data || '').trim(),
        observacao: String(e.observacao || '').trim(),
        nota: parseNota(e.nota),
        atualizadoEm: String(e.atualizadoEm || ''),
        docente: String(e.docente || '')
      };
    });
  } else if (srv.entregas && typeof srv.entregas === 'object') {
    Object.assign(entregasMap, srv.entregas);
  }

  const alunosSrv = Array.isArray(srv.alunos) && srv.alunos.length
    ? srv.alunos.map(a => ({
        id: String(a.id),
        matricula: String(a.matricula || ''),
        nome: String(a.nome || ''),
        equipe: String(a.equipe || 'Sem equipe definida'),
        email: String(a.email || '').toLowerCase().trim(),
        repoGithub: String(a.repoGithub || '').trim(),
        ativo: String(a.ativo) !== 'false' && a.ativo !== false
      }))
    : base.alunos;

  const srvPub = srv.publicacao || {};
  return {
    conectadoNuvem: true,
    fonte: 'nuvem',
    avisoConexao: '',
    roteiros: Array.isArray(srv.roteiros) && srv.roteiros.length
      ? srv.roteiros.map((r, i) => normalizarRoteiro(r, i))
      : base.roteiros,
    publicacao: {
      final: Boolean(srvPub.final)
    },
    entregas: entregasMap,
    alunos: alunosSrv,
    avisos: Array.isArray(srv.avisos) ? srv.avisos : [],
    vistos: Array.isArray(srv.vistos) ? srv.vistos : [],
    historico: Array.isArray(srv.historico) ? srv.historico : []
  };
}

// ============================================================================
// MOTOR DE CÁLCULO (100% ROTEIROS & ENTREGAS — SEM INVENTAR NOTAS)
// ============================================================================

export function obterRoteirosAtivos(state = estadoDocente) {
  return (state.roteiros || []).filter(r => r.ativo !== false);
}

export function obterRoteirosNoCalculo(state = estadoDocente) {
  return (state.roteiros || []).filter(r => r.ativo !== false && Number(r.peso) > 0);
}

export function calcularFechamentoEstudante(aluno, state = estadoDocente) {
  const id = String(aluno.id);
  const roteirosCalc = obterRoteirosNoCalculo(state);

  let pesoTotal = 0;
  let pesoUsado = 0;
  let somaPonderada = 0;
  let avaliados = 0;
  let entregues = 0;
  let pendentesConf = 0;
  let naoEntregues = 0;
  const faltando = [];
  const porRoteiro = {};

  roteirosCalc.forEach(r => {
    const peso = Number(r.peso) || 0;
    pesoTotal += peso;
    const ent = state.entregas[`${r.id}|${id}`] || null;
    const nota = ent ? parseNota(ent.nota) : null;
    const status = ent ? normalizarStatusEntrega(ent.status) : '';

    if (status === 'entregue') entregues++;
    else if (status === 'pendente_conferencia') pendentesConf++;
    else if (status === 'nao_entregue') naoEntregues++;

    porRoteiro[r.id] = {
      roteiroId: r.id,
      codigo: r.codigo,
      curto: r.curto,
      peso,
      nota,
      status,
      link: ent ? ent.link : '',
      data: ent ? ent.data : '',
      observacao: ent ? ent.observacao : ''
    };

    if (nota !== null) {
      pesoUsado += peso;
      somaPonderada += peso * nota;
      avaliados++;
    } else {
      faltando.push(r.curto || r.id);
    }
  });

  const mediaFinal = pesoUsado > 0 ? arredondar1(somaPonderada / pesoUsado) : null;
  const parcial = mediaFinal !== null && faltando.length > 0;

  let situacao = 'sem_nota';
  if (mediaFinal !== null) {
    situacao = parcial ? 'parcial' : mediaFinal >= 6.0 ? 'aprovado' : 'recuperacao';
  }

  return {
    id,
    matricula: aluno.matricula || '',
    nome: aluno.nome,
    email: aluno.email || '',
    equipe: aluno.equipe || 'Sem equipe definida',
    repoGithub: aluno.repoGithub || '',
    ativo: aluno.ativo !== false,
    porRoteiro,
    avaliados,
    totalRoteiros: roteirosCalc.length,
    entregues,
    pendentesConf,
    naoEntregues,
    pesoTotal,
    pesoUsado,
    mediaFinal,
    parcial,
    faltando,
    situacao
  };
}

export function calcularFechamentoTurma(state = estadoDocente) {
  const ativos = (state.alunos || []).filter(a => a.ativo !== false);
  const roteirosCalc = obterRoteirosNoCalculo(state);
  const linhas = ativos
    .slice()
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .map(a => calcularFechamentoEstudante(a, state));

  const comMedia = linhas.filter(l => l.mediaFinal !== null);
  const aprovados = comMedia.filter(l => !l.parcial && l.mediaFinal >= 6.0).length;
  const recuperacao = comMedia.filter(l => !l.parcial && l.mediaFinal < 6.0).length;
  const parciais = comMedia.filter(l => l.parcial).length;
  const semNota = linhas.length - comMedia.length;
  const comRepo = ativos.filter(a => Boolean(urlSeguraEntrega(a.repoGithub))).length;
  const mediaGeral = comMedia.length
    ? Math.round(((comMedia.reduce((t, l) => t + l.mediaFinal, 0) / comMedia.length) + 1e-9) * 100) / 100
    : null;

  return {
    linhas,
    roteirosCalc,
    totalAtivos: ativos.length,
    totalInativos: (state.alunos || []).length - ativos.length,
    comRepo,
    comMedia: comMedia.length,
    aprovados,
    recuperacao,
    parciais,
    semNota,
    mediaGeral
  };
}

export function gerarTSVSigaa(state = estadoDocente) {
  const res = calcularFechamentoTurma(state);
  const rots = res.roteirosCalc;
  const cab = [
    'Matrícula',
    'Estudante',
    ...rots.map(r => `${r.curto} (p.${r.peso})`),
    'Média Final',
    'Situação'
  ].join('\t');

  const corpo = res.linhas.map(l => {
    const sitTxt = l.situacao === 'sem_nota'
      ? 'Sem nota'
      : (l.parcial ? (l.mediaFinal >= 6 ? 'Parcial (≥ 6,0)' : 'Parcial (< 6,0)') : (l.mediaFinal >= 6 ? 'Aprovado' : 'Recuperação'));
    return [
      l.matricula,
      l.nome,
      ...rots.map(r => formatarNota(l.porRoteiro[r.id] ? l.porRoteiro[r.id].nota : null)),
      formatarNota(l.mediaFinal),
      sitTxt
    ].join('\t');
  }).join('\n');

  return `${cab}\n${corpo}`;
}

export function gerarCSVSigaa(state = estadoDocente) {
  const tsv = gerarTSVSigaa(state);
  return tsv.split('\n').map(linha =>
    linha.split('\t').map(cel => `"${String(cel).replace(/"/g, '""')}"`).join(';')
  ).join('\n');
}

// ============================================================================
// COMUNICAÇÃO AUTENTICADA COM APPS SCRIPT (COM FALLBACK SEGURO EM SESSÃO)
// ============================================================================

function exigirSessaoGoogleOnline(papel = 'docente') {
  const token = obterIdTokenGoogle();
  if (!token) {
    const quem = papel === 'estudante' ? 'sua conta Google' : 'sua conta Google docente';
    throw new Error(`Sessão Google não autenticada ou expirada. Clique em "Entrar com Google" com ${quem} para gravar na planilha online.`);
  }
  return token;
}

export async function carregarPainelDocente(alunosBase = null) {
  const token = obterIdTokenGoogle();
  if (token) {
    try {
      const resp = await chamarApiAutenticada('avaliacao_painel', {});
      estadoDocente = mesclarEstadoServidor(resp, alunosBase);
      salvarPreviewSession(estadoDocente);
      return estadoDocente;
    } catch (err) {
      const prev = carregarPreviewSession(alunosBase) || criarEstadoInicial(alunosBase);
      prev.conectadoNuvem = false;
      prev.fonte = 'local';
      prev.avisoConexao = err.message || 'Falha ao conectar à planilha online no Apps Script.';
      estadoDocente = prev;
      return estadoDocente;
    }
  }

  const prev = carregarPreviewSession(alunosBase) || criarEstadoInicial(alunosBase);
  prev.conectadoNuvem = false;
  prev.fonte = 'local';
  prev.avisoConexao = 'Faça login com sua conta Google docente para ler e gravar diretamente na planilha online.';
  estadoDocente = prev;
  return estadoDocente;
}

export async function carregarMinhasAvaliacoes(usuarioAtual = null) {
  const token = obterIdTokenGoogle();
  if (!token) {
    estadoAluno = {
      conectadoNuvem: false,
      vinculado: false,
      precisaLogin: true,
      sessaoExpirada: Boolean(usuarioAtual && (usuarioAtual.email || usuarioAtual.alunoId))
    };
    return estadoAluno;
  }

  try {
    const matricula = usuarioAtual && usuarioAtual.matricula ? String(usuarioAtual.matricula) : '';
    const resp = await chamarApiAutenticada('minhas_avaliacoes', { matricula });
    estadoAluno = {
      conectadoNuvem: true,
      ...(resp.minhas || resp)
    };
    return estadoAluno;
  } catch (err) {
    estadoAluno = {
      conectadoNuvem: false,
      vinculado: false,
      erro: err.message || 'Não foi possível consultar suas entregas na planilha online.'
    };
    return estadoAluno;
  }
}

export async function salvarEntregaRoteiro(dados) {
  const alunoId = String(dados.alunoId || '');
  const roteiroId = String(dados.roteiroId || '');
  const payload = {
    alunoId,
    roteiroId,
    status: normalizarStatusEntrega(dados.status),
    link: String(dados.link || '').trim(),
    data: String(dados.data || '').trim(),
    observacao: String(dados.observacao || '').trim(),
    nota: dados.nota === '' || dados.nota === null || dados.nota === undefined ? '' : String(dados.nota).trim()
  };

  if (payload.link && !urlSeguraEntrega(payload.link)) {
    throw new Error('Informe um link completo começando com https:// (ou deixe vazio).');
  }
  const notaNum = parseNota(payload.nota);
  if (payload.nota !== '' && notaNum === null) {
    throw new Error('Nota inválida. Use um valor entre 0,0 e 10,0.');
  }

  exigirSessaoGoogleOnline('docente');
  const resp = await chamarApiAutenticada('salvar_entrega_roteiro', payload);
  estadoDocente = mesclarEstadoServidor(resp, estadoDocente.alunos);
  salvarPreviewSession(estadoDocente);
  return estadoDocente;
}

export async function importarEntregasLote(roteiroId, itens) {
  if (!Array.isArray(itens) || !itens.length) {
    throw new Error('Nenhum registro válido encontrado para importar.');
  }
  const normalizados = itens.map(it => ({
    alunoId: String(it.alunoId),
    roteiroId: String(roteiroId),
    status: normalizarStatusEntrega(it.status),
    link: String(it.link || '').trim(),
    data: String(it.data || '').trim(),
    observacao: String(it.observacao || '').trim(),
    nota: it.nota === '' || it.nota === null || it.nota === undefined ? '' : String(it.nota).trim()
  }));

  exigirSessaoGoogleOnline('docente');
  const resp = await chamarApiAutenticada('importar_entregas_lote', {
    roteiroId,
    entregas: normalizados
  });
  estadoDocente = mesclarEstadoServidor(resp, estadoDocente.alunos);
  salvarPreviewSession(estadoDocente);
  return { estado: estadoDocente, total: normalizados.length };
}

export async function salvarRoteirosAvaliacao(roteiros) {
  if (!Array.isArray(roteiros) || !roteiros.length) {
    throw new Error('Mantenha pelo menos um roteiro cadastrado.');
  }

  const vistos = new Set();
  const rots = roteiros.map((r, i) => {
    const norm = normalizarRoteiro(r, i);
    if (vistos.has(norm.id)) {
      throw new Error(`Código interno duplicado: ${norm.id}.`);
    }
    vistos.add(norm.id);
    return norm;
  });

  const somaAtivos = rots.filter(r => r.ativo).reduce((t, r) => t + (Number(r.peso) || 0), 0);
  if (somaAtivos <= 0) {
    throw new Error('Pelo menos um roteiro ativo precisa ter peso maior que zero.');
  }

  exigirSessaoGoogleOnline('docente');
  const resp = await chamarApiAutenticada('salvar_pesos_avaliacao', { roteiros: rots });
  estadoDocente = mesclarEstadoServidor(resp, estadoDocente.alunos);
  salvarPreviewSession(estadoDocente);
  return estadoDocente;
}

export async function salvarPesosAvaliacao(arg) {
  const lista = Array.isArray(arg) ? arg : (arg && arg.roteiros);
  return salvarRoteirosAvaliacao(lista || estadoDocente.roteiros);
}

export async function adicionarNovoRoteiro(dados) {
  const id = String((dados && dados.id) || gerarProximoIdRoteiro(estadoDocente.roteiros))
    .trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!id) throw new Error('Informe um identificador válido (ex.: R07).');
  if (estadoDocente.roteiros.some(r => r.id === id)) {
    throw new Error(`Já existe um roteiro com o código ${id}.`);
  }
  const titulo = String((dados && dados.titulo) || '').trim();
  if (!titulo) throw new Error('Informe o título do novo roteiro.');

  const numMatch = /^R(\d+)$/.exec(id);
  const codigoPadrao = numMatch ? `Roteiro ${numMatch[1]}` : id;
  const novo = normalizarRoteiro({
    id,
    codigo: String((dados && dados.codigo) || codigoPadrao).trim(),
    curto: String((dados && dados.curto) || id).trim(),
    titulo,
    descricao: String((dados && dados.descricao) || '').trim(),
    origem: dados && dados.origem ? dados.origem : 'repositorio',
    prazo: String((dados && dados.prazo) || '').trim(),
    peso: dados && dados.peso !== undefined && dados.peso !== '' ? dados.peso : 1,
    ativo: true,
    publicado: false
  }, estadoDocente.roteiros.length);

  const atualizada = [...estadoDocente.roteiros, novo];
  return salvarRoteirosAvaliacao(atualizada);
}

export async function restaurarRoteirosSemestrePadrao() {
  const existentes = new Map((estadoDocente.roteiros || []).map(r => [r.id, r]));
  const base = ROTEIROS_ENTREGA_PADRAO.map((pad, idx) => {
    const ant = existentes.get(pad.id);
    return normalizarRoteiro({
      ...pad,
      publicado: ant ? Boolean(ant.publicado) : false
    }, idx);
  });
  // Preserva roteiros extras criados manualmente (ex.: R07+)
  const idsPadrao = new Set(base.map(r => r.id));
  const extras = (estadoDocente.roteiros || []).filter(r => !idsPadrao.has(r.id) && r.id !== 'R06');
  return salvarRoteirosAvaliacao([...base, ...extras]);
}

export async function enviarLinkEntregaEstudante({ modo = 'individual', roteiroId = '', link = '', apenasVazios = false, usuarioAtual = null }) {
  const urlLimpa = urlSeguraEntrega(link);
  if (!urlLimpa) {
    throw new Error('Informe um link completo começando com https:// (ex.: https://github.com/seu-usuario/seu-repositorio).');
  }
  const modoNorm = modo === 'todos' ? 'todos' : 'individual';
  if (modoNorm === 'individual' && !String(roteiroId || '').trim()) {
    throw new Error('Selecione o roteiro/atividade para enviar o link.');
  }

  exigirSessaoGoogleOnline('estudante');
  const matricula = usuarioAtual && usuarioAtual.matricula ? String(usuarioAtual.matricula) : '';
  const resp = await chamarApiAutenticada('enviar_link_estudante', {
    modo: modoNorm,
    roteiroId: String(roteiroId || '').trim(),
    link: urlLimpa,
    apenasVazios: Boolean(apenasVazios),
    matricula
  });
  estadoAluno = {
    conectadoNuvem: true,
    ...(resp.minhas || resp)
  };
  return estadoAluno;
}

export async function removerRoteiroCustomizado(roteiroId) {
  const id = String(roteiroId || '').trim();
  const temEntregas = Object.values(estadoDocente.entregas || {}).some(e => e && e.roteiroId === id && (e.status || e.link || e.nota !== null));
  if (temEntregas) {
    throw new Error('Este roteiro já possui entregas ou notas lançadas. Desmarque "Ativo" para retirá-lo do cálculo sem perder o histórico.');
  }
  const restante = estadoDocente.roteiros.filter(r => r.id !== id);
  if (!restante.length) {
    throw new Error('Não é possível remover o último roteiro.');
  }
  return salvarRoteirosAvaliacao(restante);
}

export async function publicarAvaliacoes({ tipo, alvo, publicar }) {
  const pub = Boolean(publicar);
  exigirSessaoGoogleOnline('docente');
  const resp = await chamarApiAutenticada('publicar_avaliacoes', { tipo, alvo, publicar: pub });
  estadoDocente = mesclarEstadoServidor(resp, estadoDocente.alunos);
  salvarPreviewSession(estadoDocente);
  return estadoDocente;
}

export async function salvarDadosAlunoAvaliacao(alunoAtualizado) {
  const repo = String(alunoAtualizado.repoGithub !== undefined ? alunoAtualizado.repoGithub : '').trim();
  if (repo && !urlSeguraEntrega(repo)) {
    throw new Error('Informe a URL completa do repositório GitHub começando com https:// (ou deixe vazio).');
  }

  const atualizado = {
    ...alunoAtualizado,
    id: String(alunoAtualizado.id),
    repoGithub: repo,
    ativo: Boolean(alunoAtualizado.ativo)
  };

  const lista = estadoDocente.alunos.map(a =>
    a.id === atualizado.id ? { ...a, ...atualizado } : a
  );

  exigirSessaoGoogleOnline('docente');
  const resp = await chamarApiAutenticada('salvar_alunos_avaliacao', { alunos: [atualizado] });
  estadoDocente = mesclarEstadoServidor(resp, lista);
  salvarPreviewSession(estadoDocente);
  return estadoDocente;
}

export const salvarStatusAlunoAvaliacao = salvarDadosAlunoAvaliacao;

export async function importarRepositoriosLote(itens) {
  if (!Array.isArray(itens) || !itens.length) {
    throw new Error('Nenhum repositório válido encontrado para importar.');
  }
  const updates = itens.map(it => {
    const al = estadoDocente.alunos.find(a => a.id === String(it.alunoId));
    const repo = String(it.repoGithub || '').trim();
    if (repo && !urlSeguraEntrega(repo)) {
      throw new Error(`URL inválida para ${al ? al.nome : it.alunoId}: use https://...`);
    }
    return {
      ...(al || { id: String(it.alunoId), ativo: true }),
      id: String(it.alunoId),
      repoGithub: repo
    };
  });

  const mapa = new Map(updates.map(u => [u.id, u]));
  const lista = estadoDocente.alunos.map(a => mapa.has(a.id) ? { ...a, ...mapa.get(a.id) } : a);

  exigirSessaoGoogleOnline('docente');
  const resp = await chamarApiAutenticada('salvar_alunos_avaliacao', { alunos: updates });
  estadoDocente = mesclarEstadoServidor(resp, lista);
  salvarPreviewSession(estadoDocente);
  return { estado: estadoDocente, total: updates.length };
}

export async function notificarAvaliacaoIndividual({ alunoId, assunto, mensagem }) {
  exigirSessaoGoogleOnline('docente');
  return chamarApiAutenticada('notificar_avaliacao_individual', { alunoId, assunto, mensagem });
}

export async function criarAvisoDirecionado({ alvoTipo = 'turma', alunoId = '', titulo = '', mensagem = '', linkAcao = '' }) {
  const tit = String(titulo || '').trim();
  const msg = String(mensagem || '').trim();
  if (!tit || !msg) {
    throw new Error('Informe o título e a mensagem do aviso direcionado.');
  }
  const tipo = alvoTipo === 'aluno' ? 'aluno' : 'turma';
  if (tipo === 'aluno' && !String(alunoId || '').trim()) {
    throw new Error('Selecione o estudante destinatário.');
  }
  const link = String(linkAcao || '').trim();
  if (link && !/^https?:\/\/|^#tab-/i.test(link)) {
    throw new Error('Link de ação inválido. Use https://... ou um atalho #tab-... (ou deixe vazio).');
  }
  exigirSessaoGoogleOnline('docente');
  const resp = await chamarApiAutenticada('criar_aviso_direcionado', {
    alvoTipo: tipo,
    alunoId: tipo === 'aluno' ? String(alunoId).trim() : '',
    titulo: tit,
    mensagem: msg,
    linkAcao: link
  });
  estadoDocente = mesclarEstadoServidor(resp, estadoDocente.alunos);
  salvarPreviewSession(estadoDocente);
  return estadoDocente;
}

export async function removerAvisoDirecionado(avisoId) {
  const id = String(avisoId || '').trim();
  if (!id) throw new Error('Informe o aviso a encerrar.');
  exigirSessaoGoogleOnline('docente');
  const resp = await chamarApiAutenticada('remover_aviso_direcionado', { avisoId: id });
  estadoDocente = mesclarEstadoServidor(resp, estadoDocente.alunos);
  salvarPreviewSession(estadoDocente);
  return estadoDocente;
}

export async function registrarVistoPendencia({ itemId, acaoVisto = 'visto', usuarioAtual = null }) {
  const id = String(itemId || '').trim();
  if (!id) throw new Error('Pendência inválida.');
  exigirSessaoGoogleOnline('estudante');
  const matricula = usuarioAtual && usuarioAtual.matricula ? String(usuarioAtual.matricula) : '';
  const resp = await chamarApiAutenticada('registrar_visto_pendencia', {
    itemId: id,
    acaoVisto: acaoVisto === 'resolvido' ? 'resolvido' : 'visto',
    matricula
  });
  estadoAluno = {
    conectadoNuvem: true,
    ...(resp.minhas || resp)
  };
  return estadoAluno;
}

/**
 * Monta a lista consolidada de pendências e avisos não marcados como vistos/resolvidos
 * para o estudante autenticado.
 */
export function montarPendenciasEstudante(estadoAl = estadoAluno, demandasLista = [], usuario = null) {
  if (!estadoAl || !estadoAl.vinculado) {
    return { itens: [], totalNaoVistos: 0, totalEntregasFaltando: 0 };
  }

  const vistosSet = new Set((estadoAl.vistos || []).map(v => String(v.itemId || '')));
  const itens = [];

  // 1. Avisos direcionados do professor (individuais primeiro, depois da turma)
  const avisosAtivos = (estadoAl.avisos || []).filter(av => av && av.ativo !== false);
  const avisosOrdenados = avisosAtivos.slice().sort((a, b) => {
    if (a.alvoTipo !== b.alvoTipo) return a.alvoTipo === 'aluno' ? -1 : 1;
    return String(b.criadoEm || '').localeCompare(String(a.criadoEm || ''));
  });
  avisosOrdenados.forEach(av => {
    const itemId = `aviso:${av.id}`;
    if (vistosSet.has(itemId)) return;
    itens.push({
      itemId,
      categoria: av.alvoTipo === 'aluno' ? 'aviso_individual' : 'aviso_turma',
      rotuloCategoria: av.alvoTipo === 'aluno' ? 'Aviso Direcionado a Você' : 'Aviso da Turma',
      prioridade: av.alvoTipo === 'aluno' ? 'alta' : 'media',
      titulo: av.titulo,
      mensagem: av.mensagem,
      data: av.criadoEm || '',
      autor: av.docente || 'Prof. André Moraes',
      linkAcao: av.linkAcao || '',
      tabDestino: av.linkAcao && av.linkAcao.startsWith('#tab-') ? av.linkAcao.slice(1) : '',
      rotuloBotaoAcao: av.linkAcao ? 'Abrir link / aba' : '',
      rotuloBotaoVisto: av.alvoTipo === 'aluno' ? 'Marcar como resolvido' : 'Marcar como visto',
      acaoVisto: av.alvoTipo === 'aluno' ? 'resolvido' : 'visto'
    });
  });

  // 2. Entregas de roteiros ainda em aberto ou não entregues (sem link)
  const faltantes = (estadoAl.entregas || []).filter(ent => {
    const st = normalizarStatusEntrega(ent.status);
    const temLink = Boolean(urlSeguraEntrega(ent.link));
    return (st === '' || st === 'nao_entregue') && !temLink;
  });
  if (faltantes.length > 0) {
    const assinatura = faltantes.map(f => f.roteiroId).sort().join(',');
    const itemId = `entregas_pendentes:${assinatura}`;
    if (!vistosSet.has(itemId)) {
      const listaCurta = faltantes.map(f => f.curto || f.roteiroId);
      itens.push({
        itemId,
        categoria: 'entregas',
        rotuloCategoria: 'Entregas Pendentes',
        prioridade: 'alta',
        titulo: `${faltantes.length} atividade(s) ainda sem link enviado`,
        mensagem: `Atividades pendentes na aba Avaliação/Entregas: ${listaCurta.join(', ')}. Você pode enviar um único repositório GitHub para todas ou links individuais.`,
        badges: listaCurta,
        tabDestino: 'tab-avaliacao',
        rotuloBotaoAcao: 'Ir para Avaliação/Entregas',
        rotuloBotaoVisto: 'Ciente (lembrar depois)',
        acaoVisto: 'visto'
      });
    }
  }

  // 3. Respostas do professor a recados do estudante e recados docentes fixados no Mural
  const emailLow = String((usuario && usuario.email) || '').toLowerCase().trim();
  const nomeNorm = removerAcentos((estadoAl.aluno && estadoAl.aluno.nome) || (usuario && usuario.nome) || '');
  const matStr = String((estadoAl.aluno && estadoAl.aluno.matricula) || (usuario && usuario.matricula) || '').trim();

  (Array.isArray(demandasLista) ? demandasLista : []).forEach(d => {
    if (!d || !d.id || d.concluida) return;
    const ehRecado = d.tipo === 'recado_equipe' || String(d.id).startsWith('REC-');
    if (ehRecado && d.respostaDocente) {
      const ehDoAluno =
        (emailLow && d.autorEmail && String(d.autorEmail).toLowerCase().trim() === emailLow) ||
        (matStr && d.autorMatricula && String(d.autorMatricula).trim() === matStr) ||
        (nomeNorm && d.autorNome && removerAcentos(d.autorNome) === nomeNorm);
      if (ehDoAluno) {
        const itemId = `resp_mural:${d.id}`;
        if (!vistosSet.has(itemId)) {
          itens.push({
            itemId,
            categoria: 'resposta_mural',
            rotuloCategoria: 'Resposta do Professor',
            prioridade: 'alta',
            titulo: `Resposta ao seu recado: ${d.titulo || d.id}`,
            mensagem: String(d.respostaDocente),
            tabDestino: 'tab-mural',
            rotuloBotaoAcao: 'Ver no Mural',
            rotuloBotaoVisto: 'Marcar como visto',
            acaoVisto: 'visto'
          });
        }
      }
    } else if (ehRecado && d.origem === 'docente' && d.fixadaMural) {
      const itemId = `mural:${d.id}`;
      if (!vistosSet.has(itemId)) {
        itens.push({
          itemId,
          categoria: 'mural_docente',
          rotuloCategoria: 'Recado Fixado do Professor',
          prioridade: 'media',
          titulo: d.titulo || 'Aviso no Mural',
          mensagem: String(d.descricao || '').slice(0, 320) + (String(d.descricao || '').length > 320 ? '…' : ''),
          linkAcao: d.linkApoio || '',
          tabDestino: d.linkApoio && String(d.linkApoio).includes('#tab-avaliacao') ? 'tab-avaliacao' : 'tab-mural',
          rotuloBotaoAcao: d.linkApoio && String(d.linkApoio).includes('#tab-avaliacao') ? 'Abrir Avaliação/Entregas' : 'Abrir Mural',
          rotuloBotaoVisto: 'Marcar como visto',
          acaoVisto: 'visto'
        });
      }
    }
  });

  return {
    itens,
    totalNaoVistos: itens.length,
    totalEntregasFaltando: faltantes.length
  };
}

function localizarEstudante(termo, alunos) {
  const alvo = removerAcentos(termo);
  if (!alvo) return null;
  let m = alunos.find(a => String(a.id) === String(termo).trim() || (a.matricula && String(a.matricula) === String(termo).trim()));
  if (m) return m;
  m = alunos.find(a => removerAcentos(a.nome) === alvo);
  if (m) return m;
  const palavras = alvo.split(/\s+/).filter(Boolean);
  m = alunos.find(a => {
    const norm = removerAcentos(a.nome);
    return palavras.every(p => norm.includes(p));
  });
  return m || null;
}

/**
 * Converte JSON ou texto tabular ("Nome; status; link; data; observacao; nota") em lista de entregas.
 */
export function parsearLoteEntregas(texto, alunos = estadoDocente.alunos) {
  const bruto = String(texto || '').trim();
  if (!bruto) return { itens: [], naoEncontrados: [] };

  let registrosRaw = [];
  if (bruto.startsWith('[') || bruto.startsWith('{')) {
    const parsed = JSON.parse(bruto);
    registrosRaw = Array.isArray(parsed) ? parsed : (parsed.entregas || []);
  } else {
    registrosRaw = bruto.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(linha => {
      const partes = linha.split(/[;\t]/).map(x => x.trim());
      return {
        nome: partes[0] || '',
        status: partes[1] || '',
        link: partes[2] || '',
        data: partes[3] || '',
        observacao: partes[4] || '',
        nota: partes[5] || ''
      };
    });
  }

  const itens = [];
  const naoEncontrados = [];

  registrosRaw.forEach(reg => {
    const chaveBusca = reg.alunoId || reg.matricula || reg.nome || '';
    const al = localizarEstudante(chaveBusca, alunos);
    if (!al) {
      if (chaveBusca) naoEncontrados.push(String(chaveBusca));
      return;
    }
    itens.push({
      alunoId: String(al.id),
      alunoNome: al.nome,
      status: normalizarStatusEntrega(reg.status),
      link: String(reg.link || '').trim(),
      data: String(reg.data || '').trim(),
      observacao: String(reg.observacao || '').trim(),
      nota: reg.nota === undefined || reg.nota === null ? '' : String(reg.nota).trim()
    });
  });

  return { itens, naoEncontrados };
}

/**
 * Converte texto tabular ("Nome; https://github.com/usuario/repo") ou JSON em lista de repositórios.
 */
export function parsearLoteRepositorios(texto, alunos = estadoDocente.alunos) {
  const bruto = String(texto || '').trim();
  if (!bruto) return { itens: [], naoEncontrados: [] };

  let registrosRaw = [];
  if (bruto.startsWith('[') || bruto.startsWith('{')) {
    const parsed = JSON.parse(bruto);
    registrosRaw = Array.isArray(parsed) ? parsed : (parsed.repositorios || parsed.alunos || []);
  } else {
    registrosRaw = bruto.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(linha => {
      const partes = linha.split(/[;\t]/).map(x => x.trim());
      return {
        nome: partes[0] || '',
        repoGithub: partes[1] || ''
      };
    });
  }

  const itens = [];
  const naoEncontrados = [];
  registrosRaw.forEach(reg => {
    const chaveBusca = reg.alunoId || reg.matricula || reg.nome || '';
    const al = localizarEstudante(chaveBusca, alunos);
    if (!al) {
      if (chaveBusca) naoEncontrados.push(String(chaveBusca));
      return;
    }
    const repo = String(reg.repoGithub || reg.repo || reg.link || '').trim();
    itens.push({
      alunoId: String(al.id),
      alunoNome: al.nome,
      repoGithub: repo
    });
  });

  return { itens, naoEncontrados };
}

export { ORIGENS_ROTEIRO, STATUS_ENTREGA_MAP };
