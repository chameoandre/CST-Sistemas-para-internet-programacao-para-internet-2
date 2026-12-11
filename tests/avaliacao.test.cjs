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
    createElement() { return makeEl(); }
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
  assert.equal(ESTUDANTES_PADRAO.filter(a => a.ativo).length, 19);
  assert.equal(ESTUDANTES_PADRAO.filter(a => !a.ativo).length, 5);
  assert.equal(IDS_ESTUDANTES_INATIVOS_SIGAA.length, 5);

  // 2. Validar 8 atividades padrão do semestre + legendas + motor de cálculo
  const svcMod = await load(path.join(root, 'js/services/avaliacaoService.js'));
  await svcMod.evaluate();
  const svc = svcMod.namespace;

  const estado = svc.criarEstadoInicial(ESTUDANTES_PADRAO);
  assert.equal(estado.roteiros.length, 8, 'deve conter as 8 atividades oficiais do semestre');
  assert.deepEqual(
    estado.roteiros.map(r => r.id),
    ['R01', 'R02', 'R03', 'R04', 'R05', 'SNCT', 'R06P1', 'R06P2']
  );
  assert(estado.roteiros.every(r => r.peso === 1), 'todas iniciam com peso igual = 1');
  assert(estado.roteiros.every(r => r.descricao && r.descricao.length > 20), 'todas possuem legenda descritiva');
  assert.equal(estado.roteiros.find(r => r.id === 'R03').origem, 'sigaa');
  assert.equal(estado.roteiros.find(r => r.id === 'SNCT').origem, 'snct');
  assert.equal(svc.gerarProximoIdRoteiro(estado.roteiros), 'R07');

  const fechVazio = svc.calcularFechamentoTurma(estado);
  assert.equal(fechVazio.totalAtivos, 19);
  assert.equal(fechVazio.totalInativos, 5);
  assert.equal(fechVazio.semNota, 19);
  assert.equal(fechVazio.mediaGeral, null);

  // Notas reais com pesos iguais (= 1) + inativo ignorado
  estado.entregas['R03|1'] = { roteiroId: 'R03', alunoId: '1', status: 'entregue', link: 'https://example.com', data: '2026-10-01', observacao: '', nota: 9.0 };
  estado.entregas['R06P1|1'] = { roteiroId: 'R06P1', alunoId: '1', status: 'entregue', link: '', data: '', observacao: '', nota: 7.0 };
  estado.entregas['R03|2'] = { roteiroId: 'R03', alunoId: '2', status: 'entregue', link: '', data: '', observacao: 'inativo', nota: 10.0 };

  const fech1 = svc.calcularFechamentoTurma(estado);
  const ant = fech1.linhas.find(l => l.id === '1');
  assert.equal(fech1.linhas.find(l => l.id === '2'), undefined, 'inativo não entra no fechamento');
  assert.equal(ant.mediaFinal, 8.0, 'média com pesos iguais: (9 + 7)/2 = 8.0');
  assert.equal(ant.avaliados, 2);
  assert.equal(ant.totalRoteiros, 8);
  assert.equal(ant.parcial, true);

  // Pesos customizados por atividade
  estado.roteiros.find(r => r.id === 'R03').peso = 3;
  assert.equal(svc.calcularFechamentoTurma(estado).linhas.find(l => l.id === '1').mediaFinal, 8.5);

  // Envio pelo estudante (local fallback): link único para todos + link individual
  const usuarioAlunoTeste = { alunoId: '1', email: 'antonioduarte1991@hotmail.com', nome: 'Antonio' };
  const resTodos = await svc.enviarLinkEntregaEstudante({
    modo: 'todos',
    link: 'https://github.com/estudante-exemplo-1/progweb2-todos',
    usuarioAtual: usuarioAlunoTeste
  });
  assert.equal(resTodos.vinculado, true);
  assert.equal(resTodos.aluno.repoGithub, 'https://github.com/estudante-exemplo-1/progweb2-todos');
  assert.equal(resTodos.entregas.length, 8);
  assert(resTodos.entregas.every(e => e.link === 'https://github.com/estudante-exemplo-1/progweb2-todos'));
  assert(resTodos.entregas.every(e => e.status === 'pendente_conferencia'));

  const resIndiv = await svc.enviarLinkEntregaEstudante({
    modo: 'individual',
    roteiroId: 'R06P2',
    link: 'https://github.com/estudante-exemplo-1/vitrine-mariadb',
    usuarioAtual: usuarioAlunoTeste
  });
  assert.equal(resIndiv.entregas.find(e => e.roteiroId === 'R06P2').link, 'https://github.com/estudante-exemplo-1/vitrine-mariadb');
  assert.equal(resIndiv.entregas.find(e => e.roteiroId === 'R01').link, 'https://github.com/estudante-exemplo-1/progweb2-todos');

  // Exportação TSV SIGAA: cabeçalho com as 8 atividades + 19 ativos
  const tsv = svc.gerarTSVSigaa(estado);
  const linhasTsv = tsv.trim().split('\n');
  assert.equal(linhasTsv.length, 20);
  assert(linhasTsv[0].includes('SNCT (p.1)') && linhasTsv[0].includes('R06-P1 (p.1)') && linhasTsv[0].includes('R06-P2 (p.1)'));
  assert(!tsv.includes('Arthur Bressan Silva'));

  // 3. Validar renderização da view (Estudante com envio de link + Legenda; Docente com 5 sub-abas + Legenda)
  const viewMod = await load(path.join(root, 'js/views/avaliacaoView.js'));
  await viewMod.evaluate();
  const view = viewMod.namespace;

  let modoDocente = false;
  let usuarioAtual = null;
  view.inicializarSistemaAvaliacao({
    obterAlunos: () => ESTUDANTES_PADRAO,
    obterUsuario: () => usuarioAtual,
    ehDocente: () => modoDocente,
    aoAtualizarAlunos: () => {},
    iniciarLoginGoogle: () => {}
  });
  assert(rootEl.innerHTML.includes('Acesso Individual'));
  assert(!rootEl.innerHTML.includes('Prova Teórica'));

  // Visão Estudante autenticado: mostra formulário de link único, botões individuais e legenda das colunas
  usuarioAtual = usuarioAlunoTeste;
  view.renderizarAbaAvaliacao();
  assert(rootEl.innerHTML.includes('formAvalAlunoRepoUnico'), 'estudante deve ver formulário de repositório único');
  assert(rootEl.innerHTML.includes('data-aluno-edit-link="R06P2"'), 'estudante deve ver botão de link individual por roteiro');
  assert(rootEl.innerHTML.includes('Legenda das Colunas (8 atividades do semestre)'), 'estudante deve ver legenda das colunas');

  // Visão Docente: 5 sub-abas + legenda nas tabelas Entregas e Fechamento
  modoDocente = true;
  ['entregas', 'fechamento', 'config', 'alunos', 'matriz'].forEach(aba => {
    view.trocarSubAbaAvaliacao(aba);
    assert(rootEl.innerHTML.length > 200, `sub-aba docente ${aba} deve renderizar`);
  });
  view.trocarSubAbaAvaliacao('entregas');
  assert(rootEl.innerHTML.includes('Legenda das Colunas (8 atividades do semestre)'), 'entregas docente deve exibir legenda');
  assert(rootEl.innerHTML.includes('R06-P1') && rootEl.innerHTML.includes('R06-P2') && rootEl.innerHTML.includes('SNCT'));
  view.trocarSubAbaAvaliacao('fechamento');
  assert(rootEl.innerHTML.includes('Legenda das Colunas (8 atividades do semestre)'), 'fechamento docente deve exibir legenda');
  assert(!rootEl.innerHTML.includes('Arthur Bressan Silva'));

  // 4. Validar backend apps-script/Code.gs (segurança de enviar_link_estudante + preservação de status/nota docente)
  const sheets = new Map();
  function criarAbaFake(nome) {
    const rows = [];
    const aba = {
      _rows: rows,
      getLastRow: () => rows.length,
      getLastColumn: () => rows[0] ? rows[0].length : 0,
      appendRow: r => rows.push(r.slice()),
      getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }),
      getRange: (r, c) => ({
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

  // 4a. doGet público continua sem expor avaliacoes nem estudantes
  const getOut = JSON.parse(backendCtx.doGet({})._txt);
  assert.deepEqual(getOut.avaliacoes, []);
  assert.deepEqual(getOut.estudantes, []);

  // 4b. Docente lança R03 já conferida ('entregue', nota 9.5, obs 'Excelente')
  JSON.parse(backendCtx.doPost({
    postData: { contents: JSON.stringify({
      acao: 'salvar_entrega_roteiro',
      idToken: 'docente-token',
      alunoId: '1',
      roteiroId: 'R03',
      status: 'entregue',
      link: 'https://example.com/r03-sigaa',
      data: '2026-10-01',
      observacao: 'Excelente',
      nota: '9,5'
    }) }
  })._txt);

  // 4c. Estudante envia repositório único para todos (mesmo tentando passar alunoId de colega, ignora e usa o próprio email!)
  const postTodos = JSON.parse(backendCtx.doPost({
    postData: { contents: JSON.stringify({
      acao: 'enviar_link_estudante',
      idToken: 'aluno-token',
      alunoId: '5', // tentativa de spoofing deve ser ignorada
      modo: 'todos',
      link: 'https://github.com/estudante-exemplo-1/meu-repo-geral',
      apenasVazios: false
    }) }
  })._txt);
  assert.equal(postTodos.ok, true);
  assert.equal(postTodos.minhas.aluno.id, '1', 'servidor deve usar sempre o aluno do idToken');
  assert.equal(postTodos.minhas.aluno.repoGithub, 'https://github.com/estudante-exemplo-1/meu-repo-geral');
  assert.equal(postTodos.minhas.entregas.length, 8);

  // R01 (era vazio) virou pendente_conferencia com o link
  const r01Srv = postTodos.minhas.entregas.find(e => e.roteiroId === 'R01');
  assert.equal(r01Srv.status, 'pendente_conferencia');
  assert.equal(r01Srv.link, 'https://github.com/estudante-exemplo-1/meu-repo-geral');

  // R03 (já era 'entregue' pelo docente) PRESERVOU status 'entregue', nota 9.5 e observação 'Excelente'
  const r03Srv = postTodos.minhas.entregas.find(e => e.roteiroId === 'R03');
  assert.equal(r03Srv.status, 'entregue', 'entrega já conferida não pode regredir para pendente');
  const painelDoc = JSON.parse(backendCtx.doPost({
    postData: { contents: JSON.stringify({ acao: 'avaliacao_painel', idToken: 'docente-token' }) }
  })._txt);
  const entR03Doc = painelDoc.avaliacao.entregas.find(e => e.roteiroId === 'R03' && e.alunoId === '1');
  assert.equal(entR03Doc.nota, 9.5, 'nota docente preservada intacta');
  assert.equal(entR03Doc.observacao, 'Excelente', 'observação docente preservada intacta');
  assert.equal(painelDoc.avaliacao.entregas.filter(e => e.alunoId === '5').length, 0, 'nenhum outro estudante foi afetado');

  // 4d. Estudante envia link individual para R06P2
  const postIndiv = JSON.parse(backendCtx.doPost({
    postData: { contents: JSON.stringify({
      acao: 'enviar_link_estudante',
      idToken: 'aluno-token',
      modo: 'individual',
      roteiroId: 'R06P2',
      link: 'https://github.com/estudante-exemplo-1/vitrine-mariadb'
    }) }
  })._txt);
  assert.equal(postIndiv.ok, true);
  assert.equal(postIndiv.minhas.entregas.find(e => e.roteiroId === 'R06P2').link, 'https://github.com/estudante-exemplo-1/vitrine-mariadb');
  assert.equal(postIndiv.minhas.entregas.find(e => e.roteiroId === 'R01').link, 'https://github.com/estudante-exemplo-1/meu-repo-geral');

  console.log('avaliacao.test.cjs: todos os testes passaram (8 atividades do semestre, legenda das colunas, envio de link único/individual pelo estudante e segurança Apps Script).');
})();
