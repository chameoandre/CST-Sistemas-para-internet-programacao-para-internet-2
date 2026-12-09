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

  // 2. Validar motor de cálculo (100% Roteiros, pesos iguais padrão = 1, sem Prova Teórica, sem inventar notas)
  const svcMod = await load(path.join(root, 'js/services/avaliacaoService.js'));
  await svcMod.evaluate();
  const svc = svcMod.namespace;

  const estado = svc.criarEstadoInicial(ESTUDANTES_PADRAO);
  assert.equal(estado.roteiros.length, 6);
  assert(estado.roteiros.every(r => r.peso === 1), 'todos os roteiros iniciam com peso igual = 1');
  assert.equal(estado.roteiros.find(r => r.id === 'R03').origem, 'sigaa');

  const fechVazio = svc.calcularFechamentoTurma(estado);
  assert.equal(fechVazio.totalAtivos, 19);
  assert.equal(fechVazio.totalInativos, 5);
  assert.equal(fechVazio.semNota, 19);
  assert.equal(fechVazio.mediaGeral, null);

  // Notas reais com pesos iguais (= 1) + inativo ignorado
  estado.entregas['R03|1'] = { roteiroId: 'R03', alunoId: '1', status: 'entregue', link: 'https://example.com', data: '2026-10-01', observacao: '', nota: 9.0 };
  estado.entregas['R04|1'] = { roteiroId: 'R04', alunoId: '1', status: 'entregue', link: '', data: '', observacao: '', nota: 7.0 };
  estado.entregas['R03|2'] = { roteiroId: 'R03', alunoId: '2', status: 'entregue', link: '', data: '', observacao: 'inativo', nota: 10.0 };

  const fech1 = svc.calcularFechamentoTurma(estado);
  const ant = fech1.linhas.find(l => l.id === '1');
  assert.equal(fech1.linhas.find(l => l.id === '2'), undefined, 'inativo não entra no fechamento');
  assert.equal(ant.mediaFinal, 8.0, 'média com pesos iguais: (9 + 7)/2 = 8.0');
  assert.equal(ant.avaliados, 2);
  assert.equal(ant.totalRoteiros, 6);
  assert.equal(ant.parcial, true);

  // Pesos customizados por roteiro (R03 peso 3, R04 peso 1 -> (3*9 + 1*7)/4 = 8.5)
  estado.roteiros.find(r => r.id === 'R03').peso = 3;
  const fech2 = svc.calcularFechamentoTurma(estado);
  assert.equal(fech2.linhas.find(l => l.id === '1').mediaFinal, 8.5);

  // Adicionar novo roteiro dinamicamente (R07)
  assert.equal(svc.gerarProximoIdRoteiro(estado.roteiros), 'R07');
  await svc.adicionarNovoRoteiro({
    id: 'R07',
    codigo: 'Roteiro 07',
    curto: 'R07',
    titulo: 'Autenticação e Deploy',
    origem: 'repositorio',
    peso: 1
  });
  const docPosAdd = svc.obterEstadoDocente();
  assert.equal(docPosAdd.roteiros.length, 7);
  assert.equal(docPosAdd.roteiros[6].id, 'R07');

  // Cadastrar repositório principal por estudante (em memória/sessão privada)
  await svc.salvarDadosAlunoAvaliacao({
    ...docPosAdd.alunos.find(a => a.id === '1'),
    repoGithub: 'https://github.com/estudante-exemplo-1/progweb2'
  });
  assert.equal(
    svc.obterEstadoDocente().alunos.find(a => a.id === '1').repoGithub,
    'https://github.com/estudante-exemplo-1/progweb2'
  );

  // Exportação TSV SIGAA: cabeçalho dinâmico com roteiros + 19 ativos (sem Prova Teórica / A1)
  const tsv = svc.gerarTSVSigaa(estado);
  const linhasTsv = tsv.trim().split('\n');
  assert.equal(linhasTsv.length, 20);
  assert(linhasTsv[0].includes('R03 · SIGAA (p.3)'));
  assert(!linhasTsv[0].includes('A1'));
  assert(!tsv.includes('Arthur Bressan Silva'));

  // Parser de importação em lote (entregas + repositórios)
  const lote = svc.parsearLoteEntregas(
    'Antonio Duarte de Avila Neto; entregue; https://example.com/a; 2026-10-01; OK\n' +
    'Bernardo Luz da Silva; nao_entregue; ; ; Não entregou\n' +
    'Rafael Bittencourt Fenianos; pendente_conferencia; ; 2026-10-01; Arquivo sem link',
    estado.alunos
  );
  assert.equal(lote.itens.length, 3);
  assert.equal(lote.naoEncontrados.length, 0);
  assert.equal(lote.itens[2].status, 'pendente_conferencia');

  const loteRepos = svc.parsearLoteRepositorios(
    'Antonio Duarte de Avila Neto; https://github.com/estudante-exemplo-1/progweb2\n' +
    'Sabrina Moro Villela Pacheco; https://github.com/estudante-exemplo-2/progweb2',
    estado.alunos
  );
  assert.equal(loteRepos.itens.length, 2);
  assert.equal(loteRepos.naoEncontrados.length, 0);

  // 3. Validar renderização da view nas visões Estudante e Docente
  const viewMod = await load(path.join(root, 'js/views/avaliacaoView.js'));
  await viewMod.evaluate();
  const view = viewMod.namespace;

  // 3a. Visão Estudante (sem login) -> exige login, não expõe alunos/notas, sem menção a Prova Teórica
  let modoDocente = false;
  view.inicializarSistemaAvaliacao({
    obterAlunos: () => ESTUDANTES_PADRAO,
    obterUsuario: () => null,
    ehDocente: () => modoDocente,
    aoAtualizarAlunos: () => {},
    iniciarLoginGoogle: () => {}
  });
  assert(rootEl.innerHTML.includes('Acesso Individual'), 'estudante anônimo deve ver tela de privacidade');
  assert(rootEl.innerHTML.includes('100% PRÁTICO'), 'panorama deve indicar avaliação 100% prática');
  assert(!rootEl.innerHTML.includes('Prova Teórica'), 'não deve exibir Prova Teórica');
  assert(!rootEl.innerHTML.includes('Antonio Duarte de Avila Neto'), 'estudante anônimo não deve ver lista de colegas');

  // 3b. Visão Docente -> todas as 5 sub-abas renderizam sem erro
  modoDocente = true;
  ['entregas', 'fechamento', 'config', 'alunos', 'matriz'].forEach(aba => {
    view.trocarSubAbaAvaliacao(aba);
    assert(rootEl.innerHTML.length > 200, `sub-aba docente ${aba} deve renderizar conteúdo`);
  });
  view.trocarSubAbaAvaliacao('fechamento');
  assert(rootEl.innerHTML.includes('19 ativos'), 'fechamento deve listar 19 ativos');
  assert(rootEl.innerHTML.includes('R07'), 'fechamento deve incluir roteiro adicionado dinamicamente');
  assert(!rootEl.innerHTML.includes('Arthur Bressan Silva'), 'inativo não aparece na tabela de fechamento');
  view.trocarSubAbaAvaliacao('alunos');
  assert(rootEl.innerHTML.includes('19 ativos') && rootEl.innerHTML.includes('5 inativos'), 'aba Turma deve separar 19 ativos e 5 inativos');
  assert(rootEl.innerHTML.includes('Repositório GitHub Principal'), 'aba Turma deve exibir coluna de repositórios');

  // 4. Validar backend apps-script/Code.gs (privacidade do doGet + ações autenticadas + repoGithub + novo roteiro)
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

  // 4a. doGet público NÃO devolve avaliacoes nem estudantes/repos
  const getOut = JSON.parse(backendCtx.doGet({})._txt);
  assert.equal(getOut.ok, true);
  assert.deepEqual(getOut.avaliacoes, [], 'doGet público nunca deve expor avaliacoes');
  assert.deepEqual(getOut.estudantes, [], 'doGet público nunca deve expor estudantes/e-mails/repositórios');

  // 4b. Aluno tentando acessar painel docente é bloqueado
  const postNegado = JSON.parse(backendCtx.doPost({ postData: { contents: JSON.stringify({ acao: 'avaliacao_painel', idToken: 'aluno-token' }) } })._txt);
  assert.equal(postNegado.ok, false);
  assert(/restrito ao docente/i.test(postNegado.erro));

  // 4c. Docente salva repositório GitHub do estudante, adiciona R07, lança entrega/nota e publica
  const postRepo = JSON.parse(backendCtx.doPost({
    postData: { contents: JSON.stringify({
      acao: 'salvar_alunos_avaliacao',
      idToken: 'docente-token',
      alunos: [{ id: '1', ativo: true, repoGithub: 'https://github.com/estudante-exemplo-1/progweb2' }]
    }) }
  })._txt);
  assert.equal(postRepo.ok, true);
  assert.equal(postRepo.avaliacao.alunos.find(a => a.id === '1').repoGithub, 'https://github.com/estudante-exemplo-1/progweb2');

  const roteirosComR07 = postRepo.avaliacao.roteiros.concat([{
    id: 'R07', codigo: 'Roteiro 07', curto: 'R07', titulo: 'Projeto Final no Repositório', origem: 'repositorio', prazo: '', peso: 1, ativo: true, publicado: false
  }]);
  const postRot = JSON.parse(backendCtx.doPost({
    postData: { contents: JSON.stringify({ acao: 'salvar_pesos_avaliacao', idToken: 'docente-token', roteiros: roteirosComR07 }) }
  })._txt);
  assert.equal(postRot.ok, true);
  assert.equal(postRot.avaliacao.roteiros.length, 7);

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

  // Antes de publicar R03: aluno vê status/link/repo, mas nota fica null (rascunho)
  const minhasAntes = JSON.parse(backendCtx.doPost({ postData: { contents: JSON.stringify({ acao: 'minhas_avaliacoes', idToken: 'aluno-token' }) } })._txt);
  assert.equal(minhasAntes.ok, true);
  assert.equal(minhasAntes.minhas.vinculado, true);
  assert.equal(minhasAntes.minhas.aluno.repoGithub, 'https://github.com/estudante-exemplo-1/progweb2');
  const r03Antes = minhasAntes.minhas.entregas.find(e => e.roteiroId === 'R03');
  assert.equal(r03Antes.status, 'entregue');
  assert.equal(r03Antes.nota, null, 'nota em rascunho não vaza para aluno');

  // Após docente publicar R03 e média final: aluno passa a ver nota 9.5 e média final 9.5 (parcial)
  JSON.parse(backendCtx.doPost({
    postData: { contents: JSON.stringify({ acao: 'publicar_avaliacoes', idToken: 'docente-token', tipo: 'roteiro', alvo: 'R03', publicar: true }) }
  })._txt);
  JSON.parse(backendCtx.doPost({
    postData: { contents: JSON.stringify({ acao: 'publicar_avaliacoes', idToken: 'docente-token', tipo: 'final', alvo: 'final', publicar: true }) }
  })._txt);

  const minhasDepois = JSON.parse(backendCtx.doPost({ postData: { contents: JSON.stringify({ acao: 'minhas_avaliacoes', idToken: 'aluno-token' }) } })._txt);
  assert.equal(minhasDepois.minhas.entregas.find(e => e.roteiroId === 'R03').nota, 9.5);
  assert.equal(minhasDepois.minhas.final.mediaFinal, 9.5);
  assert.equal(minhasDepois.minhas.final.parcial, true);
  assert.equal(minhasDepois.minhas.final.totalRoteiros, 7);

  console.log('avaliacao.test.cjs: todos os testes passaram (100% roteiros, pesos iguais/editáveis, + novo roteiro, repo privado e privacidade Apps Script).');
})();
