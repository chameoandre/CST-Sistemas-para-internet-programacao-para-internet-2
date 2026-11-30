/* Executar: node --experimental-vm-modules tests/cronograma.test.cjs */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.resolve(__dirname, '..');

(async () => {
  const local = new Map();
  let remoto = null;
  let serial = 0;
  let requests = 0;
  const context = vm.createContext({
    console, Date, window: { PROGWEB2_CONFIG: { apiUrl: 'https://backend.test/exec' } },
    localStorage: {
      getItem: key => local.get(key) || null,
      setItem: (key, value) => local.set(key, value), removeItem: key => local.delete(key)
    },
    AbortSignal: { timeout: () => undefined },
    crypto: { randomUUID: () => `versao-teste-${++serial}` },
    fetch: async () => {
      requests++;
      return { ok: true, json: async () => ({ ok: true, demandas: remoto ? [remoto] : [] }) };
    }
  });
  const modules = new Map();
  async function load(file) {
    if (modules.has(file)) return modules.get(file);
    const module = new vm.SourceTextModule(fs.readFileSync(file, 'utf8'), { context, identifier: file });
    modules.set(file, module);
    await module.link(specifier => load(path.resolve(path.dirname(file), specifier.split('?')[0])));
    return module;
  }
  const module = await load(path.join(root, 'js/services/cronogramaService.js'));
  await module.evaluate();
  const service = module.namespace;
  const data = modules.get(path.join(root, 'js/config/cronogramaData.js')).namespace;
  const initial = data.criarCronogramaPadrao();
  assert.equal(initial.etapaAtual, 'roteiro-06-parte-1');
  assert(initial.concluidas.includes('snct-execucao'));
  assert.equal(data.ETAPAS_CRONOGRAMA[6].id, 'snct-execucao');
  const historyModule = await load(path.join(root, 'js/config/cronogramaHistoricoData.js'));
  await historyModule.evaluate();
  const history = historyModule.namespace;
  assert.equal(history.TOPICOS_SIGAA.length, 8);
  assert.equal(history.DIAS_CALENDARIO_SIGAA.filter(d => d.marcacao === 'verde').length, 33);
  assert.equal(history.DIAS_CALENDARIO_SIGAA.filter(d => d.marcacao === 'azul-sem-verde').length, 8);
  assert.equal(history.PLANEJAMENTO_ANTERIOR.length, 20);
  assert(history.PLANEJAMENTO_ANTERIOR.some(item => item.titulo.includes('Vite')));
  assert(history.PLANEJAMENTO_ANTERIOR.some(item => item.titulo.includes('Single Page')));
  assert.equal(history.topicosNaData('2026-08-18').length, 2, 'preservar a sobreposição dos tópicos');
  assert.equal(history.topicosNaData('2026-08-04').length, 0, 'não atribuir conteúdo por adivinhação');
  assert(!history.DIAS_CALENDARIO_SIGAA.some(d => d.data === '2026-10-28'));
  assert(history.TOPICOS_SIGAA.find(t => t.inicio === '2026-10-27').titulo.includes('SNCT'));
  assert(!history.TOPICOS_SIGAA.some(t => t.titulo.includes('MariaDB')));
  for (const dia of history.DIAS_CALENDARIO_SIGAA) {
    assert([2, 3].includes(new Date(dia.data + 'T12:00:00Z').getUTCDay()));
  }
  const old = { ...initial, versaoId: 'versao-existente' };
  delete old.datasEtapas;
  assert.equal(service.normalizarCronograma(old).versaoId, 'versao-existente');
  assert.equal(JSON.stringify(service.normalizarCronograma(old).datasEtapas), '{}');
  for (const periodo of [
    { inicio: '2026-02-30', fim: '' },
    { inicio: '2026-12-02', fim: '2026-12-01' },
    { inicio: '', fim: '2026-12-01' }
  ]) assert.throws(() => service.normalizarCronograma({ ...initial,
    datasEtapas: { [initial.etapaAtual]: periodo } }));
  const dated = service.normalizarCronograma({ ...initial, datasEtapas: {
    [initial.etapaAtual]: { inicio: '2026-12-01', fim: '2026-12-02' }
  } });
  assert.equal(dated.datasEtapas[initial.etapaAtual].inicio, '2026-12-01');

  assert.throws(() => service.normalizarCronograma({ ...initial, etapaAtual: 'inexistente' }));
  assert.throws(() => service.normalizarCronograma({ ...initial, pontoAtual: 'x'.repeat(181) }));
  assert.throws(() => service.normalizarCronograma({ ...initial, orientacao: 'x'.repeat(1201) }));
  assert.throws(() => service.normalizarCronograma({ ...initial, atualizadoEm: 'data inválida' }));
  const normalized = service.normalizarCronograma({ ...initial, concluidas: [initial.etapaAtual, 'roteiro-01', 'roteiro-01'] });
  assert.equal(JSON.stringify(normalized.concluidas), '["roteiro-01"]');
  const record = service.criarRegistroCronograma(initial);
  assert.equal(record.id, 'CFG-CRONOGRAMA-UC');
  assert.equal(record.notificarEmail, false);
  assert.equal(record.pontos, 0);
  assert(record.descricao.length < 4000);
  assert.equal(service.ehRegistroCronograma(record), true);
  assert.equal(service.ehRegistroCronograma({ id: 'DEM-01' }), false);
  service.salvarRascunhoCronograma({ ...initial, pontoAtual: 'Ainda não publicado' });
  assert.notEqual(service.carregarCronograma().pontoAtual, 'Ainda não publicado');
  assert.equal(service.carregarRascunhoCronograma().pontoAtual, 'Ainda não publicado');

  let posted;
  const confirmed = await service.publicarCronograma(dated, async (action, payload) => {
    assert.equal(action, 'criarDemanda');
    assert.equal(payload.notificarEmail, false);
    assert.equal(payload.destinatariosEmails.length, 0);
    posted = payload.demanda;
    remoto = posted;
    return { ok: true };
  }, '');
  assert(confirmed.versaoId);
  assert.equal(confirmed.datasEtapas[initial.etapaAtual].fim, '2026-12-02');
  assert.equal(confirmed.etapaAtual, initial.etapaAtual);
  service.guardarCronogramaConfirmado(confirmed);
  assert.equal(service.carregarCronograma().versaoId, confirmed.versaoId);
  await assert.rejects(service.publicarCronograma(initial, async () => {
    throw new Error('Não deveria enviar uma versão conflitante');
  }, ''), /mudou em outro acesso/);
  await assert.rejects(service.publicarCronograma(confirmed, async () => ({ ok: true, fallbackNoCors: true }),
    confirmed.versaoId), /não confirmada/);
  service.limparRascunhoCronograma();
  assert.equal(service.carregarRascunhoCronograma(), null);
  assert(requests >= 5);

  // Exercitar o escritor e o leitor reais do Apps Script com a mesma linha da aba Demandas.
  const backend = vm.createContext({ console, Logger: { log: () => {} } });
  vm.runInContext(fs.readFileSync(path.join(root, 'apps-script/Code.gs'), 'utf8'), backend);
  const rows = [JSON.parse(JSON.stringify(backend.CAB_DEMANDAS))];
  const sheet = {
    getLastRow: () => rows.length, getLastColumn: () => rows[0].length,
    getDataRange: () => ({ getValues: () => rows.map(row => row.slice()) }),
    appendRow: row => rows.push(row.slice()),
    getRange: (row, col, nr, nc) => ({ setValues: values => {
      values.forEach((value, i) => {
        if (!rows[row - 1 + i]) rows[row - 1 + i] = [];
        value.forEach((item, j) => { rows[row - 1 + i][col - 1 + j] = item; });
      });
    } })
  };
  const ss = { getSheetByName: name => name === 'Demandas' ? sheet : null };
  backend.obterOuCriarAba = () => sheet;
  backend.resolverEmailsDestinatarios_ = () => { throw new Error('Não deve resolver destinatários'); };
  backend.enviarEmailDemanda_ = () => { throw new Error('Não deve enviar e-mails'); };
  let result = backend.criarOuSalvarDemanda_(ss, { ...posted, notificarEmail: false });
  assert.equal(result.ok, true);
  assert.equal(result.totalEnviados, 0);
  backend.criarOuSalvarDemanda_(ss, { ...posted, notificarEmail: false });
  assert.equal(rows.length, 2, 'upsert atualiza a linha em vez de duplicá-la');
  const returned = backend.lerDemandasPublicas_(ss);
  const extracted = service.extrairCronograma(returned);
  assert.equal(extracted.versaoId, confirmed.versaoId);
  assert.equal(extracted.pontoAtual, initial.pontoAtual);
  assert.equal(extracted.datasEtapas[initial.etapaAtual].inicio, '2026-12-01');
  console.log('OK: validação, rascunho isolado, publicação confirmada, conflito, resposta opaca e contrato Apps Script sem e-mails, datas válidas e preservação dos registros SIGAA e do planejamento anterior.');
})().catch(error => { console.error(error); process.exitCode = 1; });
