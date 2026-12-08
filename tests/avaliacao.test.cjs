/* Executar: node --experimental-vm-modules tests/avaliacao.test.cjs */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.resolve(__dirname, '..');

function criarDomMinimo() {
  const elements = new Map();
  function makeEl(id = '') {
    const el = {
      id,
      innerHTML: '',
      textContent: '',
      className: '',
      style: {},
      dataset: {},
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        contains(c) { return this._set.has(c); }
      },
      addEventListener() {},
      querySelector() { return null; },
      querySelectorAll() { return []; },
      appendChild(child) {
        if (child && child.id) elements.set(child.id, child);
        return child;
      }
    };
    if (id) elements.set(id, el);
    return el;
  }
  const rootEl = makeEl('avaliacaoRootContainer');
  const document = {
    body: makeEl('body'),
    getElementById(id) { return elements.get(id) || null; },
    createElement(tag) { return makeEl(); }
  };
  return { document, rootEl };
}

(async () => {
  const local = new Map();
  const sess = new Map();
  const { document, rootEl } = criarDomMinimo();

  const context = vm.createContext({
    console,
    Date,
    URL,
    document,
    window: { PROGWEB2_CONFIG: { apiUrl: 'https://backend.test/exec', googleClientId: 'test-client' } },
    localStorage: {
      getItem: k => local.get(k) || null,
      setItem: (k, v) => local.set(k, String(v)),
      removeItem: k => local.delete(k)
    },
    sessionStorage: {
      getItem: k => sess.get(k) || null,
      setItem: (k, v) => sess.set(k, String(v)),
      removeItem: k => sess.delete(k)
    },
    fetch: async () => ({ ok: true, text: async () => JSON.stringify({ ok: false, erro: 'offline test' }), json: async () => ({ ok: false }) })
  });

  const modules = new Map();
  async function load(file) {
    if (modules.has(file)) return modules.get(file);
    const mod = new vm.SourceTextModule(fs.readFileSync(file, 'utf8'), { context, identifier: file });
    modules.set(file, mod);
    await mod.link(specifier => load(path.resolve(path.dirname(file), specifier.split('?')[0])));
    return mod;
  }

  // 1. Validar constantes da turma SIGAA (19 ativos + 5 inativos)
  const constMod = await load(path.join(root, 'js/config/constants.js'));
  await constMod.evaluate();
  const { ESTUDANTES_PADRAO, IDS_ESTUDANTES_INATIVOS_SIGAA } = constMod.namespace;
  assert.equal(ESTUDANTES_PADRAO.length, 24);
  const ativos = ESTUDANTES_PADRAO.filter(a => a.ativo);
  const inativos = ESTUDANTES_PADRAO.filter(a => !a.ativo);
  assert.equal(ativos.length, 19);
  assert.equal(inativos.length, 5);
  assert.deepEqual(
    inativos.map(a => a.nome).sort(),
    [
      'Arthur Bressan Silva',
      'Gustavo Freitas Lima',
      'Henrique de Souza Figueredo',
      'Igor Goncalves Pinheiro',
      'Victor Fioravante Xavier'
    ]
  );
  assert.equal(IDS_ESTUDANTES_INATIVOS_SIGAA.length, 5);

  // 2. Validar motor de cálculo (sem inventar notas, exclusão de inativos, pesos editáveis)
  const svcMod = await load(path.join(root, 'js/services/avaliacaoService.js'));
  await svcMod.evaluate();
  const svc = svcMod.namespace;

  const estado = svc.criarEstadoInicial(ESTUDANTES_PADRAO);
  const fechVazio = svc.calcularFechamentoTurma(estado);
  assert.equal(fechVazio.totalAtivos, 19);
  assert.equal(fechVazio.totalInativos, 5);
  assert.equal(fechVazio.semNota, 19);
  assert.equal(fechVazio.mediaGeral, null);

  // Notas reais + inativo ignorado
  estado.entregas['R03|1'] = { roteiroId: 'R03', alunoId: '1', status: 'entregue', link: 'https://example.com', data: '2026-10-01', observacao: '', nota: 9.0 };
  estado.entregas['R04|1'] = { roteiroId: 'R04', alunoId: '1', status: 'entregue', link: '', data: '', observacao: '', nota: 6.0 };
  estado.notas['A1|1'] = { instrumento: 'A1', alunoId: '1', nota: 8.0, observacao: '' };
  estado.notas['A1|2'] = { instrumento: 'A1', alunoId: '2', nota: 10.0, observacao: 'inativo' };

  const fech1 = svc.calcularFechamentoTurma(estado);
  const ant = fech1.linhas.find(l => l.id === '1');
  assert.equal(fech1.linhas.find(l => l.id === '2'), undefined, 'inativo não entra no fechamento');
  assert.equal(ant.A4, 8.0, 'A4 ponderada: (2*9 + 1*6)/3 = 8.0');
  assert.equal(ant.mediaFinal, 8.0);
  assert.equal(ant.parcial, true);

  // Pesos customizados
  estado.pesos = { A1: 30, A2: 10, A3: 40, A4: 20 };
  estado.notas['A2|1'] = { instrumento: 'A2', alunoId: '1', nota: 10.0, observacao: '' };
  estado.notas['A3|1'] = { instrumento: 'A3', alunoId: '1', nota: 7.0, observacao: '' };
  const fech2 = svc.calcularFechamentoTurma(estado);
  assert.equal(fech2.linhas.find(l => l.id === '1').mediaFinal, 7.8);

  // Exportação TSV SIGAA: cabeçalho + 19 ativos
  const tsv = svc.gerarTSVSigaa(estado);
  const linhasTsv = tsv.trim().split('\n');
  assert.equal(linhasTsv.length, 20);
  assert(!tsv.includes('Arthur Bressan Silva'));

  // Parser de importação em lote
  const lote = svc.parsearLoteEntregas(
    'Antonio Duarte de Avila Neto; entregue; https://example.com/a; 2026-10-01; OK\n' +
    'Bernardo Luz da Silva; nao_entregue; ; ; Não entregou\n' +
    'Rafael Bittencourt Fenianos; pendente_conferencia; ; 2026-10-01; Arquivo sem link',
    estado.alunos
  );
  assert.equal(lote.itens.length, 3);
  assert.equal(lote.naoEncontrados.length, 0);
  assert.equal(lote.itens[2].status, 'pendente_conferencia');

  // 3. Validar renderização da view nas visões Estudante e Docente
  const viewMod = await load(path.join(root, 'js/views/avaliacaoView.js'));
  await viewMod.evaluate();
  const view = viewMod.namespace;

  // 3a. Visão Estudante (sem login) -> exige login, não expõe alunos/notas
  let modoDocente = false;
  view.inicializarSistemaAvaliacao({
    obterAlunos: () => ESTUDANTES_PADRAO,
    obterUsuario: () => null,
    ehDocente: () => modoDocente,
    aoAtualizarAlunos: () => {},
    iniciarLoginGoogle: () => {}
  });
  assert(rootEl.innerHTML.includes('Acesso Individual'), 'estudante anônimo deve ver tela de privacidade');
  assert(rootEl.innerHTML.includes('20%') && rootEl.innerHTML.includes('35%') && rootEl.innerHTML.includes('25%'));
  assert(!rootEl.innerHTML.includes('Antonio Duarte de Avila Neto'), 'estudante anônimo não deve ver lista de colegas');

  // 3b. Visão Docente -> todas as 6 sub-abas renderizam sem erro
  modoDocente = true;
  ['entregas', 'notas', 'fechamento', 'config', 'alunos', 'matriz'].forEach(aba => {
    view.trocarSubAbaAvaliacao(aba);
    assert(rootEl.innerHTML.length > 200, `sub-aba docente ${aba} deve renderizar conteúdo`);
  });
  view.trocarSubAbaAvaliacao('fechamento');
  assert(rootEl.innerHTML.includes('19 ativos'), 'fechamento deve listar 19 ativos');
  assert(!rootEl.innerHTML.includes('Arthur Bressan Silva'), 'inativo não aparece na tabela de fechamento');
  view.trocarSubAbaAvaliacao('alunos');
  assert(rootEl.innerHTML.includes('19 ativos') && rootEl.innerHTML.includes('5 inativos'), 'aba Turma SIGAA deve separar 19 ativos e 5 inativos');

  // 4. Validar backend apps-script/Code.gs (privacidade do doGet + ações autenticadas)
  const sheets = new Map();
  function criarAbaFake(nome) {
    const rows = [];
    const aba = {
      _rows: rows,
      getLastRow: () => rows.length,
      getLastColumn: () => rows[0] ? rows[0].length : 0,
      appendRow: r => rows.push(r.slice()),
      getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }),
      getRange: (r, c, nr = 1, nc = 1) => ({
        setValue: v => { while (rows.length < r) rows.push([]); rows[r - 1][c - 1] = v; },
        setValues: vals => {
          vals.forEach((line, i) => {
            while (rows.length < r + i) rows.push([]);
            line.forEach((v, j) => { rows[r + i - 1][c + j - 1] = v; });
          });
        },
        setBackground() {}, setFontColor() {}, setFontWeight() {}
      }),
      setFrozenRows() {}
    };
    sheets.set(nome, aba);
    return aba;
  }
  const fakeSs = {
    getId: () => 'fake-sheet-id',
    getUrl: () => 'https://docs.google.com/spreadsheets/d/fake-sheet-id',
    getSheetByName: nome => sheets.get(nome) || null,
    insertSheet: nome => criarAbaFake(nome)
  };
  const propsMap = new Map();
  const cacheMap = new Map();
  const backendCtx = vm.createContext({
    console,
    Date,
    Logger: { log: () => {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => propsMap.get(k) || null,
        setProperty: (k, v) => propsMap.set(k, v)
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: k => cacheMap.get(k) || null,
        put: (k, v) => cacheMap.set(k, v)
      })
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    SpreadsheetApp: {
      create: () => fakeSs,
      openById: () => fakeSs,
      getActiveSpreadsheet: () => fakeSs
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      computeDigest: (_alg, s) => s,
      base64EncodeWebSafe: s => Buffer.from(String(s)).toString('base64')
    },
    UrlFetchApp: {
      fetch: url => {
        const isDoc = String(url).includes('docente-token');
        const email = isDoc ? 'andre.moraes@ifsc.edu.br' : 'antonioduarte1991@hotmail.com';
        return {
          getResponseCode: () => 200,
          getContentText: () => JSON.stringify({
            aud: '827223670130-f312ur39hg8bamvbce5noc0iaajq8b1a.apps.googleusercontent.com',
            iss: 'https://accounts.google.com',
            email_verified: 'true',
            email,
            name: isDoc ? 'Prof. André Moraes' : 'Antonio Duarte de Avila Neto',
            exp: Math.floor(Date.now() / 1000) + 3600
          })
        };
      }
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: txt => ({ _txt: txt, setMimeType() { return this; } })
    }
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'apps-script/Code.gs'), 'utf8'), backendCtx);
  backendCtx.instalar();

  // 4a. doGet público NÃO devolve avaliacoes nem estudantes
  const getOut = JSON.parse(backendCtx.doGet({})._txt);
  assert.equal(getOut.ok, true);
  assert.deepEqual(getOut.avaliacoes, [], 'doGet público nunca deve expor avaliacoes');
  assert.deepEqual(getOut.estudantes, [], 'doGet público nunca deve expor estudantes/e-mails');

  // 4b. Aluno tentando acessar painel docente é bloqueado
  const postNegado = JSON.parse(backendCtx.doPost({ postData: { contents: JSON.stringify({ acao: 'avaliacao_painel', idToken: 'aluno-token' }) } })._txt);
  assert.equal(postNegado.ok, false);
  assert(/restrito ao docente/i.test(postNegado.erro));

  // 4c. Docente consegue salvar entrega, salvar nota, publicar e aluno vê apenas o que foi publicado
  const postEnt = JSON.parse(backendCtx.doPost({
    postData: { contents: JSON.stringify({
      acao: 'salvar_entrega_roteiro',
      idToken: 'docente-token',
      alunoId: '1',
      roteiroId: 'R03',
      status: 'entregue',
      link: 'https://example.com/calc',
      data: '2026-10-01',
      observacao: 'Muito bom',
      nota: '9,5'
    }) }
  })._txt);
  assert.equal(postEnt.ok, true);
  assert.equal(postEnt.avaliacao.entregas.length, 1);

  // Antes de publicar R03: aluno vê status/link mas nota fica null (rascunho)
  const minhasAntes = JSON.parse(backendCtx.doPost({ postData: { contents: JSON.stringify({ acao: 'minhas_avaliacoes', idToken: 'aluno-token' }) } })._txt);
  assert.equal(minhasAntes.ok, true);
  assert.equal(minhasAntes.minhas.vinculado, true);
  const r03Antes = minhasAntes.minhas.entregas.find(e => e.roteiroId === 'R03');
  assert.equal(r03Antes.status, 'entregue');
  assert.equal(r03Antes.nota, null, 'nota em rascunho não vaza para aluno');

  // Após docente publicar R03: aluno passa a ver nota 9.5
  const pubR03 = JSON.parse(backendCtx.doPost({
    postData: { contents: JSON.stringify({ acao: 'publicar_avaliacoes', idToken: 'docente-token', tipo: 'roteiro', alvo: 'R03', publicar: true }) }
  })._txt);
  assert.equal(pubR03.ok, true);
  const minhasDepois = JSON.parse(backendCtx.doPost({ postData: { contents: JSON.stringify({ acao: 'minhas_avaliacoes', idToken: 'aluno-token' }) } })._txt);
  const r03Depois = minhasDepois.minhas.entregas.find(e => e.roteiroId === 'R03');
  assert.equal(r03Depois.nota, 9.5, 'após publicação aluno vê a própria nota');

  console.log('avaliacao.test.cjs: todos os testes passaram (frontend, visões estudante/docente, fechamento SIGAA e privacidade Apps Script).');
})();
