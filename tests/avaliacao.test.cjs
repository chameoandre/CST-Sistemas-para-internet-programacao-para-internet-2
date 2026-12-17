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
      setAttribute(k, v) { if (k === 'open') this.open = true; },
      removeAttribute(k) { if (k === 'open') this.open = false; },
      showModal() { this.open = true; },
      close() { this.open = false; },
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

function criarBackendFake() {
  const sheets = new Map();
  function criarAbaFake(nome) {
    const rows = [];
    const aba = {
      _rows: rows,
      getLastRow: () => rows.length,
      getLastColumn: () => rows[0] ? rows[0].length : 0,
      getMaxColumns: () => Math.max(rows[0] ? rows[0].length : 0, 6),
      insertColumnsAfter() {},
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
        const u = String(url);
        let email = 'antonioduarte1991@hotmail.com';
        let name = 'Antonio Duarte de Avila Neto';
        if (u.includes('docente-token')) {
          email = 'andre.moraes@ifsc.edu.br';
          name = 'Prof. André Moraes';
        } else if (u.includes('aluno-gmail-token')) {
          // Simula estudante cujo SIGAA tem Hotmail, mas loga com Gmail pessoal verificado
          email = 'antonio.duarte.pessoal@gmail.com';
          name = 'Antonio Duarte de Avila Neto';
        }
        return {
          getResponseCode: () => 200,
          getContentText: () => JSON.stringify({
            aud: '827223670130-f312ur39hg8bamvbce5noc0iaajq8b1a.apps.googleusercontent.com',
            iss: 'https://accounts.google.com',
            email_verified: 'true',
            email,
            name,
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
  return { backendCtx, sheets };
}

(async () => {
  const { backendCtx, sheets } = criarBackendFake();
  let simularOffline = false;
  const chamadasOnline = [];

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
    fetch: async (_url, opts) => {
      if (simularOffline) {
        throw new Error('Falha de rede simulada');
      }
      const parsed = JSON.parse(opts.body);
      chamadasOnline.push(parsed.acao);
      const out = backendCtx.doPost({ postData: { contents: opts.body } })._txt;
      return { ok: true, text: async () => out, json: async () => JSON.parse(out) };
    }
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

  const authMod = await load(path.join(root, 'js/services/authService.js'));
  await authMod.evaluate();
  const auth = authMod.namespace;

  const svcMod = await load(path.join(root, 'js/services/avaliacaoService.js'));
  await svcMod.evaluate();
  const svc = svcMod.namespace;

  // 2. Validar 8 atividades padrão + motor de cálculo puro
  const estado = svc.criarEstadoInicial(ESTUDANTES_PADRAO);
  assert.equal(estado.roteiros.length, 8);
  assert.deepEqual(estado.roteiros.map(r => r.id), ['R01', 'R02', 'R03', 'R04', 'R05', 'SNCT', 'R06P1', 'R06P2']);
  assert(estado.roteiros.every(r => r.peso === 1));
  assert(estado.roteiros.every(r => r.descricao && r.descricao.length > 20));
  assert.equal(svc.gerarProximoIdRoteiro(estado.roteiros), 'R07');

  estado.entregas['R03|1'] = { roteiroId: 'R03', alunoId: '1', status: 'entregue', link: 'https://example.com', data: '2026-10-01', observacao: '', nota: 9.0 };
  estado.entregas['R06P1|1'] = { roteiroId: 'R06P1', alunoId: '1', status: 'entregue', link: '', data: '', observacao: '', nota: 7.0 };
  estado.entregas['R03|2'] = { roteiroId: 'R03', alunoId: '2', status: 'entregue', link: '', data: '', observacao: 'inativo', nota: 10.0 };
  const fech1 = svc.calcularFechamentoTurma(estado);
  assert.equal(fech1.linhas.find(l => l.id === '2'), undefined, 'inativo não entra no fechamento');
  assert.equal(fech1.linhas.find(l => l.id === '1').mediaFinal, 8.0);
  assert.equal(fech1.linhas.find(l => l.id === '1').situacao, 'parcial');
  assert.equal(fech1.aprovados, 0, 'média parcial não conta como aprovação');
  assert.equal(fech1.recuperacao, 0, 'média parcial não conta como recuperação');
  const completo = svc.criarEstadoInicial(ESTUDANTES_PADRAO);
  completo.roteiros.forEach((r, i) => {
    completo.entregas[`${r.id}|1`] = { nota: i === 0 ? 0 : 8, status: i === 0 ? 'nao_entregue' : 'entregue' };
  });
  const finalCompleto = svc.calcularFechamentoTurma(completo);
  assert.equal(finalCompleto.linhas.find(l => l.id === '1').mediaFinal, 7.0, 'zero lançado entra no denominador das oito atividades');
  assert.equal(finalCompleto.linhas.find(l => l.id === '1').parcial, false);
  assert.equal(finalCompleto.aprovados, 1);
  completo.roteiros.forEach(r => { completo.entregas[`${r.id}|1`].nota = 0; });
  const finalZero = svc.calcularFechamentoTurma(completo);
  assert.equal(finalZero.linhas.find(l => l.id === '1').mediaFinal, 0);
  assert.equal(finalZero.recuperacao, 1);


  const tsv = svc.gerarTSVSigaa(estado);
  assert.equal(tsv.trim().split('\n').length, 20);
  assert(tsv.includes('SNCT (p.1)') && tsv.includes('R06-P1 (p.1)') && tsv.includes('R06-P2 (p.1)'));

  // 3. GARANTIA DE GRAVAÇÃO ONLINE OBRIGATÓRIA (nunca grava silenciosamente só no navegador)
  // 3a. Sem sessão Google -> deve rejeitar TODAS as gravações
  await assert.rejects(
    () => svc.salvarEntregaRoteiro({ alunoId: '1', roteiroId: 'R03', status: 'entregue', link: 'https://example.com' }),
    /Sessão Google/i,
    'docente sem login Google não pode gravar apenas localmente'
  );
  await assert.rejects(
    () => svc.enviarLinkEntregaEstudante({ modo: 'todos', link: 'https://github.com/estudante-exemplo-1/repo' }),
    /Sessão Google/i,
    'estudante sem login Google não pode gravar apenas localmente'
  );

  // 3b. Sessão Google expirada em cache -> após novo login no localStorage, obterIdTokenGoogle() enxerga o token novo
  local.set('progweb2_google_session_v1', JSON.stringify({ email: 'andre.moraes@ifsc.edu.br', idToken: 'expirado', tokenExp: 1000 }));
  assert.equal(auth.obterIdTokenGoogle(), '', 'token expirado deve retornar vazio');
  local.set('progweb2_google_session_v1', JSON.stringify({
    email: 'andre.moraes@ifsc.edu.br',
    idToken: 'docente-token',
    tokenExp: Math.floor(Date.now() / 1000) + 3600
  }));
  assert.equal(auth.obterIdTokenGoogle(), 'docente-token', 'token novo no localStorage deve ser lido imediatamente sem cache obsoleto');

  // 3c. Com falha de rede online -> deve rejeitar (não mascarar erro salvando só no localStorage)
  simularOffline = true;
  await assert.rejects(
    () => svc.salvarEntregaRoteiro({ alunoId: '1', roteiroId: 'R03', status: 'entregue', link: 'https://example.com' }),
    /Falha de rede simulada/i
  );
  simularOffline = false;

  // 3d. Fluxo real online do docente -> grava na aba Aval_Entregas do servidor
  await svc.carregarPainelDocente(ESTUDANTES_PADRAO);
  assert.equal(svc.obterEstadoDocente().conectadoNuvem, true);
  await svc.salvarEntregaRoteiro({
    alunoId: '1',
    roteiroId: 'R03',
    status: 'entregue',
    link: 'https://example.com/r03-sigaa',
    data: '2026-10-01',
    observacao: 'Excelente',
    nota: '9,5'
  });
  assert(chamadasOnline.includes('salvar_entrega_roteiro'));
  assert(sheets.get('Aval_Entregas')._rows.length >= 2, 'entrega docente deve estar gravada na aba Aval_Entregas online');

  // 4. Fluxo real online do estudante (inclusive com Gmail diferente do Hotmail do SIGAA!)
  local.set('progweb2_google_session_v1', JSON.stringify({
    email: 'antonio.duarte.pessoal@gmail.com',
    nome: 'Antonio Duarte de Avila Neto',
    matricula: '202510706080',
    idToken: 'aluno-gmail-token',
    tokenExp: Math.floor(Date.now() / 1000) + 3600
  }));
  const minhasOnline = await svc.carregarMinhasAvaliacoes({
    email: 'antonio.duarte.pessoal@gmail.com',
    matricula: '202510706080'
  });
  assert.equal(minhasOnline.conectadoNuvem, true);
  assert.equal(minhasOnline.vinculado, true, 'estudante com Hotmail no SIGAA deve vincular via Google verificado');
  assert(minhasOnline.entregas.every(e => e.percentual === 12.5), 'backend mantém 12,5% por atividade');

  const aposEnvioTodos = await svc.enviarLinkEntregaEstudante({
    modo: 'todos',
    link: 'https://github.com/estudante-exemplo-1/meu-repo-geral',
    apenasVazios: false,
    usuarioAtual: { matricula: '202510706080' }
  });
  assert.equal(aposEnvioTodos.conectadoNuvem, true);
  assert.equal(aposEnvioTodos.entregas.length, 8);
  assert.equal(aposEnvioTodos.entregas.find(e => e.roteiroId === 'R01').status, 'pendente_conferencia');
  assert.equal(aposEnvioTodos.entregas.find(e => e.roteiroId === 'R03').status, 'entregue', 'entrega conferida preservada');
  assert(sheets.get('Aval_Entregas')._rows.length >= 9, 'todas as 8 entregas gravadas online na aba Aval_Entregas');

  // Envio individual online em R06P2
  const aposEnvioIndiv = await svc.enviarLinkEntregaEstudante({
    modo: 'individual',
    roteiroId: 'R06P2',
    link: 'https://github.com/estudante-exemplo-1/vitrine-mariadb',
    usuarioAtual: { matricula: '202510706080' }
  });
  assert.equal(aposEnvioIndiv.entregas.find(e => e.roteiroId === 'R06P2').link, 'https://github.com/estudante-exemplo-1/vitrine-mariadb');

  // Conferir que nota 9.5 e observação docente em R03 ficaram intactas na planilha online
  const rowR03 = sheets.get('Aval_Entregas')._rows.find(r => r[0] === 'R03|1');
  assert.equal(String(rowR03[7]), '9.5', 'nota docente preservada online');
  assert.equal(String(rowR03[6]), 'Excelente', 'observação docente preservada online');

  // 5. Privacidade do doGet público continua intacta
  const getOut = JSON.parse(backendCtx.doGet({})._txt);
  assert.deepEqual(getOut.avaliacoes, []);
  assert.deepEqual(getOut.estudantes, []);

  // 6. Validar renderização da view (Estudante conectado online + Docente)
  const viewMod = await load(path.join(root, 'js/views/avaliacaoView.js'));
  await viewMod.evaluate();
  const view = viewMod.namespace;

  let modoDocente = false;
  let usuarioAtual = { alunoId: '1', email: 'antonio.duarte.pessoal@gmail.com', matricula: '202510706080' };
  view.inicializarSistemaAvaliacao({
    obterAlunos: () => ESTUDANTES_PADRAO,
    obterUsuario: () => usuarioAtual,
    ehDocente: () => modoDocente,
    aoAtualizarAlunos: () => {},
    iniciarLoginGoogle: () => {}
  });
  assert(rootEl.innerHTML.includes('Conectado à planilha oficial online'));
  assert(rootEl.innerHTML.includes('formAvalAlunoRepoUnico'));
  assert(rootEl.innerHTML.includes('Legenda das Colunas (8 atividades do semestre)'));

  modoDocente = true;
  ['entregas', 'fechamento', 'config', 'alunos', 'matriz'].forEach(aba => {
    view.trocarSubAbaAvaliacao(aba);
    assert(rootEl.innerHTML.length > 200);
    if (aba === 'config' || aba === 'fechamento') assert(rootEl.innerHTML.includes('12,5%'), 'percentual exibido sem arredondar para 13%');
  });

  // 7. Fluxo completo de Avisos Direcionados + Sobreposição <dialog> + Visto/Resolvido online
  local.set('progweb2_google_session_v1', JSON.stringify({
    email: 'andre.moraes@ifsc.edu.br',
    idToken: 'docente-token',
    tokenExp: Math.floor(Date.now() / 1000) + 3600
  }));
  await svc.criarAvisoDirecionado({
    alvoTipo: 'aluno',
    alunoId: '1',
    titulo: 'Regularizar repositório do Roteiro 06',
    mensagem: 'Verifique se a pasta parte-2 está pública no GitHub.',
    linkAcao: '#tab-avaliacao'
  });
  assert(sheets.get('Aval_Avisos')._rows.length >= 2, 'aviso direcionado gravado online em Aval_Avisos');

  // Estudante loga online -> vê aviso direcionado na sobreposição
  local.set('progweb2_google_session_v1', JSON.stringify({
    email: 'antonio.duarte.pessoal@gmail.com',
    nome: 'Antonio Duarte de Avila Neto',
    matricula: '202510706080',
    idToken: 'aluno-gmail-token',
    tokenExp: Math.floor(Date.now() / 1000) + 3600
  }));
  await svc.carregarMinhasAvaliacoes({ email: 'antonio.duarte.pessoal@gmail.com', matricula: '202510706080' });
  const pendAntes = svc.montarPendenciasEstudante(svc.obterEstadoAluno(), [], usuarioAtual);
  const avisoPend = pendAntes.itens.find(it => it.categoria === 'aviso_individual');
  assert(avisoPend, 'estudante deve receber o aviso direcionado individual');

  const overlayMod = await load(path.join(root, 'js/views/pendenciasOverlayView.js'));
  await overlayMod.evaluate();
  const overlay = overlayMod.namespace;
  overlay.inicializarOverlayPendencias({
    obterUsuario: () => usuarioAtual,
    ehDocente: () => false,
    obterDemandas: () => [],
    abrirAba: () => {}
  });
  overlay.avaliarPendenciasEstudante({ abrirAutomaticamente: true });
  const dlg = document.getElementById('dialogPendenciasEstudante');
  assert(dlg && dlg.open === true, 'dialog de sobreposição deve abrir automaticamente para pendências');
  assert(dlg.innerHTML.includes('Regularizar repositório do Roteiro 06'));

  // Estudante marca como resolvido online -> grava em Aval_Vistos e desaparece das pendências
  await svc.registrarVistoPendencia({ itemId: avisoPend.itemId, acaoVisto: 'resolvido', usuarioAtual });
  assert(sheets.get('Aval_Vistos')._rows.length >= 2, 'visto/resolvido gravado online em Aval_Vistos');
  const pendDepois = svc.montarPendenciasEstudante(svc.obterEstadoAluno(), [], usuarioAtual);
  assert.equal(pendDepois.itens.find(it => it.itemId === avisoPend.itemId), undefined, 'aviso marcado como resolvido para de aparecer');

  // Docente recarrega painel e vê ciência registrada
  local.set('progweb2_google_session_v1', JSON.stringify({
    email: 'andre.moraes@ifsc.edu.br',
    idToken: 'docente-token',
    tokenExp: Math.floor(Date.now() / 1000) + 3600
  }));
  await svc.carregarPainelDocente(ESTUDANTES_PADRAO);
  assert(svc.obterEstadoDocente().vistos.some(v => v.itemId === avisoPend.itemId && v.acao === 'resolvido'));

  console.log('avaliacao.test.cjs: todos os testes passaram (gravação online obrigatória, overlay <dialog> de pendências, avisos direcionados, vistos online, 8 atividades e segurança Apps Script).');
})();
