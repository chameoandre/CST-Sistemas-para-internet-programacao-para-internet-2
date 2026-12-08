/**
 * Serviço do Sistema Avaliativo (Padrão PI-II adaptado para ProgWeb 2).
 *
 * - Fonte de verdade na planilha Google privada via Apps Script autenticado (idToken).
 * - Nunca inventa notas: instrumentos sem lançamento permanecem nulos e sinalizam média "parcial".
 * - Estudantes marcados como ativo: false não entram no cálculo nem na exportação do SIGAA.
 * - Fallback local em memória/sessionStorage apenas para pré-visualização docente enquanto
 *   o Apps Script não for reimplantado; nenhum dado privado é gravado em arquivos do repositório.
 */

import {
  PESOS_INSTRUMENTOS_PADRAO,
  ROTEIROS_ENTREGA_PADRAO,
  PUBLICACAO_PADRAO,
  STATUS_ENTREGA_MAP
} from "../config/avaliacaoData.js";
import { ESTUDANTES_PADRAO, IDS_ESTUDANTES_INATIVOS_SIGAA } from "../config/constants.js";
import { chamarApiAutenticada } from "./apiService.js";
import { obterIdTokenGoogle, removerAcentos } from "./authService.js";

const SESSION_PREVIEW_KEY = 'progweb2_avaliacao_preview_docente_v1';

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
    ativo: a.ativo === undefined
      ? !IDS_ESTUDANTES_INATIVOS_SIGAA.includes(String(a.id))
      : Boolean(a.ativo)
  }));

  return {
    conectadoNuvem: false,
    fonte: 'local',
    avisoConexao: '',
    pesos: { ...PESOS_INSTRUMENTOS_PADRAO },
    roteiros: clonar(ROTEIROS_ENTREGA_PADRAO),
    publicacao: { ...PUBLICACAO_PADRAO },
    entregas: {},   // chave `${roteiroId}|${alunoId}`
    notas: {},      // chave `${instrumento}|${alunoId}`
    alunos,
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
      pesos: { ...base.pesos, ...(parsed.pesos || {}) },
      roteiros: Array.isArray(parsed.roteiros) && parsed.roteiros.length ? parsed.roteiros : base.roteiros,
      publicacao: { ...base.publicacao, ...(parsed.publicacao || {}) },
      entregas: parsed.entregas && typeof parsed.entregas === 'object' ? parsed.entregas : {},
      notas: parsed.notas && typeof parsed.notas === 'object' ? parsed.notas : {},
      alunos: Array.isArray(parsed.alunos) && parsed.alunos.length ? parsed.alunos : base.alunos,
      historico: Array.isArray(parsed.historico) ? parsed.historico : []
    };
  } catch (_) {
    return null;
  }
}

function salvarPreviewSession(estado) {
  try {
    sessionStorage.setItem(SESSION_PREVIEW_KEY, JSON.stringify({
      pesos: estado.pesos,
      roteiros: estado.roteiros,
      publicacao: estado.publicacao,
      entregas: estado.entregas,
      notas: estado.notas,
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

  const notasMap = {};
  if (Array.isArray(srv.notas)) {
    srv.notas.forEach(n => {
      if (!n || !n.instrumento || !n.alunoId) return;
      notasMap[`${n.instrumento}|${n.alunoId}`] = {
        instrumento: String(n.instrumento),
        alunoId: String(n.alunoId),
        nota: parseNota(n.nota),
        observacao: String(n.observacao || '').trim(),
        dimensoes: n.dimensoes && typeof n.dimensoes === 'object' ? n.dimensoes : null,
        atualizadoEm: String(n.atualizadoEm || ''),
        docente: String(n.docente || '')
      };
    });
  } else if (srv.notas && typeof srv.notas === 'object') {
    Object.assign(notasMap, srv.notas);
  }

  const alunosSrv = Array.isArray(srv.alunos) && srv.alunos.length
    ? srv.alunos.map(a => ({
        id: String(a.id),
        matricula: String(a.matricula || ''),
        nome: String(a.nome || ''),
        equipe: String(a.equipe || 'Sem equipe definida'),
        email: String(a.email || '').toLowerCase().trim(),
        ativo: String(a.ativo) !== 'false' && a.ativo !== false
      }))
    : base.alunos;

  const srvPesos = srv.pesos || {};
  const srvPub = srv.publicacao || {};
  return {
    conectadoNuvem: true,
    fonte: 'nuvem',
    avisoConexao: '',
    pesos: {
      A1: Number(srvPesos.A1 !== undefined ? srvPesos.A1 : base.pesos.A1),
      A2: Number(srvPesos.A2 !== undefined ? srvPesos.A2 : base.pesos.A2),
      A3: Number(srvPesos.A3 !== undefined ? srvPesos.A3 : base.pesos.A3),
      A4: Number(srvPesos.A4 !== undefined ? srvPesos.A4 : base.pesos.A4)
    },
    roteiros: Array.isArray(srv.roteiros) && srv.roteiros.length
      ? srv.roteiros.map(r => ({
          id: String(r.id),
          codigo: String(r.codigo || r.id),
          curto: String(r.curto || r.id),
          titulo: String(r.titulo || ''),
          prazo: String(r.prazo || ''),
          peso: Number(r.peso) || 0,
          ativo: r.ativo !== false && String(r.ativo) !== 'false',
          publicado: r.publicado === true || String(r.publicado) === 'sim' || String(r.publicado) === 'true'
        }))
      : base.roteiros,
    publicacao: {
      A1: Boolean(srvPub.A1),
      A2: Boolean(srvPub.A2),
      A3: Boolean(srvPub.A3),
      A4: Boolean(srvPub.A4),
      final: Boolean(srvPub.final)
    },
    entregas: entregasMap,
    notas: notasMap,
    alunos: alunosSrv,
    historico: Array.isArray(srv.historico) ? srv.historico : []
  };
}

// ============================================================================
// MOTOR DE CÁLCULO (SEM INVENTAR NOTAS)
// ============================================================================

export function calcularA4Estudante(alunoId, state = estadoDocente) {
  const id = String(alunoId);
  const manual = state.notas[`A4|${id}`];
  const ativos = (state.roteiros || []).filter(r => r.ativo && Number(r.peso) > 0);

  let somaPeso = 0;
  let somaNota = 0;
  let avaliados = 0;
  let entregues = 0;
  let pendentesConf = 0;
  let naoEntregues = 0;
  const porRoteiro = {};

  ativos.forEach(r => {
    const ent = state.entregas[`${r.id}|${id}`] || null;
    const nota = ent ? parseNota(ent.nota) : null;
    const status = ent ? normalizarStatusEntrega(ent.status) : '';
    if (status === 'entregue') entregues++;
    else if (status === 'pendente_conferencia') pendentesConf++;
    else if (status === 'nao_entregue') naoEntregues++;

    porRoteiro[r.id] = {
      roteiroId: r.id,
      nota,
      status,
      link: ent ? ent.link : '',
      data: ent ? ent.data : '',
      observacao: ent ? ent.observacao : ''
    };

    if (nota !== null) {
      somaPeso += Number(r.peso);
      somaNota += Number(r.peso) * nota;
      avaliados++;
    }
  });

  if (manual && parseNota(manual.nota) !== null) {
    return {
      nota: arredondar1(parseNota(manual.nota)),
      origem: 'manual',
      observacao: manual.observacao || '',
      avaliados,
      total: ativos.length,
      entregues,
      pendentesConf,
      naoEntregues,
      porRoteiro
    };
  }

  return {
    nota: somaPeso > 0 ? arredondar1(somaNota / somaPeso) : null,
    origem: 'roteiros',
    observacao: manual ? (manual.observacao || '') : '',
    avaliados,
    total: ativos.length,
    entregues,
    pendentesConf,
    naoEntregues,
    porRoteiro
  };
}

export function calcularFechamentoEstudante(aluno, state = estadoDocente) {
  const id = String(aluno.id);
  const nA1 = state.notas[`A1|${id}`] ? parseNota(state.notas[`A1|${id}`].nota) : null;
  const nA2 = state.notas[`A2|${id}`] ? parseNota(state.notas[`A2|${id}`].nota) : null;
  const nA3 = state.notas[`A3|${id}`] ? parseNota(state.notas[`A3|${id}`].nota) : null;
  const a4Info = calcularA4Estudante(id, state);
  const nA4 = a4Info.nota;

  const valores = { A1: nA1, A2: nA2, A3: nA3, A4: nA4 };
  const pesos = state.pesos || PESOS_INSTRUMENTOS_PADRAO;

  let pesoUsado = 0;
  let somaPonderada = 0;
  const faltando = [];

  ['A1', 'A2', 'A3', 'A4'].forEach(k => {
    const p = Number(pesos[k]) || 0;
    if (p <= 0) return;
    if (valores[k] === null) {
      faltando.push(k);
      return;
    }
    pesoUsado += p;
    somaPonderada += p * valores[k];
  });

  const mediaFinal = pesoUsado > 0 ? arredondar1(somaPonderada / pesoUsado) : null;
  const a4Incompleta = a4Info.origem === 'roteiros' && a4Info.total > 0 && a4Info.avaliados < a4Info.total;
  const parcial = mediaFinal !== null && (faltando.length > 0 || a4Incompleta);

  let situacao = 'sem_nota';
  if (mediaFinal !== null) {
    situacao = mediaFinal >= 6.0 ? 'aprovado' : 'recuperacao';
  }

  return {
    id,
    matricula: aluno.matricula || '',
    nome: aluno.nome,
    email: aluno.email || '',
    equipe: aluno.equipe || 'Sem equipe definida',
    ativo: aluno.ativo !== false,
    A1: nA1,
    A2: nA2,
    A3: nA3,
    A4: nA4,
    a4Info,
    pesoUsado,
    mediaFinal,
    parcial,
    faltando,
    situacao
  };
}

export function calcularFechamentoTurma(state = estadoDocente) {
  const ativos = (state.alunos || []).filter(a => a.ativo !== false);
  const linhas = ativos
    .slice()
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .map(a => calcularFechamentoEstudante(a, state));

  const comMedia = linhas.filter(l => l.mediaFinal !== null);
  const aprovados = comMedia.filter(l => l.mediaFinal >= 6.0).length;
  const recuperacao = comMedia.filter(l => l.mediaFinal < 6.0).length;
  const parciais = comMedia.filter(l => l.parcial).length;
  const semNota = linhas.length - comMedia.length;
  const mediaGeral = comMedia.length
    ? Math.round(((comMedia.reduce((t, l) => t + l.mediaFinal, 0) / comMedia.length) + 1e-9) * 100) / 100
    : null;

  return {
    linhas,
    totalAtivos: ativos.length,
    totalInativos: (state.alunos || []).length - ativos.length,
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
  const p = state.pesos || PESOS_INSTRUMENTOS_PADRAO;
  const cab = [
    'Matrícula',
    'Estudante',
    `A1 (${p.A1}%)`,
    `A2 (${p.A2}%)`,
    `A3 (${p.A3}%)`,
    `A4 (${p.A4}%)`,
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
      formatarNota(l.A1),
      formatarNota(l.A2),
      formatarNota(l.A3),
      formatarNota(l.A4),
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

function registrarHistoricoLocal(item, alvo, de, para, autor = 'Docente (sessão local)') {
  estadoDocente.historico.unshift({
    data: new Date().toISOString(),
    docente: autor,
    item,
    alvo,
    de: String(de !== undefined && de !== null ? de : ''),
    para: String(para !== undefined && para !== null ? para : '')
  });
  if (estadoDocente.historico.length > 100) {
    estadoDocente.historico = estadoDocente.historico.slice(0, 100);
  }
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
      prev.avisoConexao = err.message || 'Apps Script ainda não atualizado para o módulo de avaliações.';
      estadoDocente = prev;
      return estadoDocente;
    }
  }

  const prev = carregarPreviewSession(alunosBase) || criarEstadoInicial(alunosBase);
  prev.conectadoNuvem = false;
  prev.fonte = 'local';
  prev.avisoConexao = 'Faça login com sua conta Google docente para ler e gravar na planilha privada.';
  estadoDocente = prev;
  return estadoDocente;
}

export async function carregarMinhasAvaliacoes(usuarioAtual = null) {
  const token = obterIdTokenGoogle();
  if (token) {
    try {
      const resp = await chamarApiAutenticada('minhas_avaliacoes', {});
      estadoAluno = {
        conectadoNuvem: true,
        ...(resp.minhas || resp)
      };
      return estadoAluno;
    } catch (err) {
      // Fallback apenas para teste local da visão do estudante quando Apps Script ainda não foi reimplantado
      const prev = carregarPreviewSession();
      if (prev && usuarioAtual && (usuarioAtual.alunoId || usuarioAtual.email)) {
        estadoAluno = montarVisaoAlunoLocal(prev, usuarioAtual, err.message);
        return estadoAluno;
      }
      estadoAluno = {
        conectadoNuvem: false,
        vinculado: false,
        erro: err.message || 'Não foi possível consultar suas avaliações no servidor.'
      };
      return estadoAluno;
    }
  }

  const prev = carregarPreviewSession();
  if (prev && usuarioAtual && (usuarioAtual.alunoId || usuarioAtual.email)) {
    estadoAluno = montarVisaoAlunoLocal(prev, usuarioAtual, 'Modo de pré-visualização local (faça login Google para consultar a planilha oficial).');
    return estadoAluno;
  }

  estadoAluno = { conectadoNuvem: false, vinculado: false, precisaLogin: true };
  return estadoAluno;
}

function montarVisaoAlunoLocal(state, usuarioAtual, aviso) {
  const emailLow = String(usuarioAtual.email || '').toLowerCase().trim();
  const aluno = (state.alunos || []).find(a =>
    (usuarioAtual.alunoId && String(a.id) === String(usuarioAtual.alunoId)) ||
    (emailLow && a.email === emailLow)
  );
  if (!aluno) return { conectadoNuvem: false, vinculado: false, aviso };

  const calc = calcularFechamentoEstudante(aluno, state);
  const entregasAluno = (state.roteiros || [])
    .filter(r => r.ativo)
    .map(r => {
      const ent = state.entregas[`${r.id}|${aluno.id}`] || null;
      return {
        roteiroId: r.id,
        codigo: r.codigo,
        titulo: r.titulo,
        prazo: r.prazo,
        peso: r.peso,
        publicado: Boolean(r.publicado),
        status: ent ? ent.status : '',
        link: ent ? ent.link : '',
        data: ent ? ent.data : '',
        observacao: r.publicado && ent ? ent.observacao : '',
        nota: r.publicado && ent ? ent.nota : null
      };
    });

  const instrumentos = ['A1', 'A2', 'A3', 'A4'].map(k => {
    const pub = Boolean(state.publicacao[k]);
    const reg = state.notas[`${k}|${aluno.id}`] || null;
    return {
      id: k,
      peso: state.pesos[k],
      publicado: pub,
      nota: pub ? calc[k] : null,
      observacao: pub && reg ? reg.observacao : ''
    };
  });

  return {
    conectadoNuvem: false,
    aviso,
    vinculado: true,
    aluno: { id: aluno.id, nome: aluno.nome, matricula: aluno.matricula, ativo: aluno.ativo },
    pesos: state.pesos,
    entregas: entregasAluno,
    instrumentos,
    finalPublicado: Boolean(state.publicacao.final),
    final: state.publicacao.final ? {
      mediaFinal: calc.mediaFinal,
      parcial: calc.parcial,
      situacao: calc.situacao,
      faltando: calc.faltando
    } : null
  };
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

  const chave = `${roteiroId}|${alunoId}`;
  const ant = estadoDocente.entregas[chave];
  const novoReg = {
    roteiroId,
    alunoId,
    status: payload.status,
    link: payload.link,
    data: payload.data,
    observacao: payload.observacao,
    nota: notaNum,
    atualizadoEm: new Date().toISOString(),
    docente: 'Docente'
  };

  if (obterIdTokenGoogle() && estadoDocente.conectadoNuvem) {
    const resp = await chamarApiAutenticada('salvar_entrega_roteiro', payload);
    estadoDocente = mesclarEstadoServidor(resp, estadoDocente.alunos);
    salvarPreviewSession(estadoDocente);
    return estadoDocente;
  }

  estadoDocente.entregas[chave] = novoReg;
  const al = estadoDocente.alunos.find(a => a.id === alunoId);
  registrarHistoricoLocal(
    `Entrega ${roteiroId}`,
    al ? al.nome : alunoId,
    ant ? `${ant.status || 'em aberto'} (${formatarNota(ant.nota)})` : 'em aberto',
    `${novoReg.status || 'em aberto'} (${formatarNota(novoReg.nota)})`
  );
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

  if (obterIdTokenGoogle() && estadoDocente.conectadoNuvem) {
    const resp = await chamarApiAutenticada('importar_entregas_lote', {
      roteiroId,
      entregas: normalizados
    });
    estadoDocente = mesclarEstadoServidor(resp, estadoDocente.alunos);
    salvarPreviewSession(estadoDocente);
    return { estado: estadoDocente, total: normalizados.length };
  }

  normalizados.forEach(p => {
    estadoDocente.entregas[`${p.roteiroId}|${p.alunoId}`] = {
      roteiroId: p.roteiroId,
      alunoId: p.alunoId,
      status: p.status,
      link: p.link,
      data: p.data,
      observacao: p.observacao,
      nota: parseNota(p.nota),
      atualizadoEm: new Date().toISOString(),
      docente: 'Docente'
    };
  });
  registrarHistoricoLocal(`Importação em lote (${roteiroId})`, `${normalizados.length} estudantes`, '', `${normalizados.length} registro(s)`);
  salvarPreviewSession(estadoDocente);
  return { estado: estadoDocente, total: normalizados.length };
}

export async function salvarNotaInstrumento(dados) {
  const alunoId = String(dados.alunoId || '');
  const instrumento = String(dados.instrumento || '').toUpperCase();
  if (!['A1', 'A2', 'A3', 'A4'].includes(instrumento)) {
    throw new Error('Instrumento inválido.');
  }

  const notaStr = dados.nota === '' || dados.nota === null || dados.nota === undefined ? '' : String(dados.nota).trim();
  const notaNum = parseNota(notaStr);
  if (notaStr !== '' && notaNum === null) {
    throw new Error('Nota inválida. Use um valor entre 0,0 e 10,0.');
  }

  const payload = {
    alunoId,
    instrumento,
    nota: notaStr,
    observacao: String(dados.observacao || '').trim(),
    dimensoes: dados.dimensoes || null
  };

  if (obterIdTokenGoogle() && estadoDocente.conectadoNuvem) {
    const resp = await chamarApiAutenticada('salvar_nota_instrumento', payload);
    estadoDocente = mesclarEstadoServidor(resp, estadoDocente.alunos);
    salvarPreviewSession(estadoDocente);
    return estadoDocente;
  }

  const chave = `${instrumento}|${alunoId}`;
  const ant = estadoDocente.notas[chave];
  estadoDocente.notas[chave] = {
    instrumento,
    alunoId,
    nota: notaNum,
    observacao: payload.observacao,
    dimensoes: payload.dimensoes,
    atualizadoEm: new Date().toISOString(),
    docente: 'Docente'
  };
  const al = estadoDocente.alunos.find(a => a.id === alunoId);
  registrarHistoricoLocal(
    `Nota ${instrumento}`,
    al ? al.nome : alunoId,
    ant ? formatarNota(ant.nota) : '—',
    formatarNota(notaNum)
  );
  salvarPreviewSession(estadoDocente);
  return estadoDocente;
}

export async function salvarPesosAvaliacao({ pesos, roteiros }) {
  const p = {
    A1: Number(String(pesos.A1 !== undefined && pesos.A1 !== null ? pesos.A1 : 0).replace(',', '.')),
    A2: Number(String(pesos.A2 !== undefined && pesos.A2 !== null ? pesos.A2 : 0).replace(',', '.')),
    A3: Number(String(pesos.A3 !== undefined && pesos.A3 !== null ? pesos.A3 : 0).replace(',', '.')),
    A4: Number(String(pesos.A4 !== undefined && pesos.A4 !== null ? pesos.A4 : 0).replace(',', '.'))
  };
  const soma = p.A1 + p.A2 + p.A3 + p.A4;
  if (Object.values(p).some(v => Number.isNaN(v) || v < 0 || v > 100)) {
    throw new Error('Todos os pesos devem estar entre 0 e 100.');
  }
  if (Math.abs(soma - 100) > 0.01) {
    throw new Error(`Os pesos de A1, A2, A3 e A4 precisam somar 100%. Soma atual: ${soma}%.`);
  }

  const rots = (roteiros || estadoDocente.roteiros).map(r => ({
    id: String(r.id),
    codigo: String(r.codigo || r.id),
    curto: String(r.curto || r.id),
    titulo: String(r.titulo || ''),
    prazo: String(r.prazo || ''),
    peso: Math.max(0, Number(String(r.peso !== undefined && r.peso !== null ? r.peso : 0).replace(',', '.')) || 0),
    ativo: Boolean(r.ativo),
    publicado: Boolean(r.publicado)
  }));

  if (obterIdTokenGoogle() && estadoDocente.conectadoNuvem) {
    const resp = await chamarApiAutenticada('salvar_pesos_avaliacao', { pesos: p, roteiros: rots });
    estadoDocente = mesclarEstadoServidor(resp, estadoDocente.alunos);
    salvarPreviewSession(estadoDocente);
    return estadoDocente;
  }

  const antes = JSON.stringify(estadoDocente.pesos);
  estadoDocente.pesos = p;
  estadoDocente.roteiros = rots;
  registrarHistoricoLocal('Pesos & Roteiros', 'Configuração', antes, JSON.stringify(p));
  salvarPreviewSession(estadoDocente);
  return estadoDocente;
}

export async function publicarAvaliacoes({ tipo, alvo, publicar }) {
  const pub = Boolean(publicar);
  if (obterIdTokenGoogle() && estadoDocente.conectadoNuvem) {
    const resp = await chamarApiAutenticada('publicar_avaliacoes', { tipo, alvo, publicar: pub });
    estadoDocente = mesclarEstadoServidor(resp, estadoDocente.alunos);
    salvarPreviewSession(estadoDocente);
    return estadoDocente;
  }

  if (tipo === 'final') {
    estadoDocente.publicacao.final = pub;
  } else if (tipo === 'instrumento' && ['A1', 'A2', 'A3', 'A4'].includes(alvo)) {
    estadoDocente.publicacao[alvo] = pub;
  } else if (tipo === 'roteiro') {
    const r = estadoDocente.roteiros.find(x => x.id === alvo);
    if (r) r.publicado = pub;
  }
  registrarHistoricoLocal('Publicação', `${tipo}:${alvo || 'final'}`, pub ? 'rascunho' : 'publicada', pub ? 'publicada' : 'rascunho');
  salvarPreviewSession(estadoDocente);
  return estadoDocente;
}

export async function salvarStatusAlunoAvaliacao(alunoAtualizado) {
  const lista = estadoDocente.alunos.map(a =>
    a.id === String(alunoAtualizado.id)
      ? { ...a, ...alunoAtualizado, id: String(a.id), ativo: Boolean(alunoAtualizado.ativo) }
      : a
  );

  if (obterIdTokenGoogle() && estadoDocente.conectadoNuvem) {
    const resp = await chamarApiAutenticada('salvar_alunos_avaliacao', { alunos: [alunoAtualizado] });
    estadoDocente = mesclarEstadoServidor(resp, lista);
    salvarPreviewSession(estadoDocente);
    return estadoDocente;
  }

  estadoDocente.alunos = lista;
  registrarHistoricoLocal('Estudante', alunoAtualizado.nome || alunoAtualizado.id, '', alunoAtualizado.ativo ? 'ativo' : 'inativo');
  salvarPreviewSession(estadoDocente);
  return estadoDocente;
}

export async function notificarAvaliacaoIndividual({ alunoId, assunto, mensagem }) {
  if (!obterIdTokenGoogle()) {
    throw new Error('Faça login com sua conta Google docente para disparar e-mails via Apps Script.');
  }
  return chamarApiAutenticada('notificar_avaliacao_individual', { alunoId, assunto, mensagem });
}

/**
 * Converte JSON ou texto tabular ("Nome; status; link; data; observacao") em lista de entregas.
 */
export function parsearLoteEntregas(texto, alunos = estadoDocente.alunos) {
  const bruto = String(texto || '').trim();
  if (!bruto) return { itens: [], naoEncontrados: [] };

  const localizar = (termo) => {
    const alvo = removerAcentos(termo);
    if (!alvo) return null;
    // 1. Por ID ou matrícula exata
    let m = alunos.find(a => String(a.id) === String(termo).trim() || (a.matricula && String(a.matricula) === String(termo).trim()));
    if (m) return m;
    // 2. Nome completo exato
    m = alunos.find(a => removerAcentos(a.nome) === alvo);
    if (m) return m;
    // 3. Início do nome ou contém todas as palavras informadas
    const palavras = alvo.split(/\s+/).filter(Boolean);
    m = alunos.find(a => {
      const norm = removerAcentos(a.nome);
      return palavras.every(p => norm.includes(p));
    });
    return m || null;
  };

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
    const al = localizar(chaveBusca);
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

export { STATUS_ENTREGA_MAP };
