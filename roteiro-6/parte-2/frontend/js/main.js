import { obterServicos, salvarServico, atualizarServico, removerServico }
  from './services/vitrineService.js';
import { renderizarCards, exibirMensagem, exibirCarregamento }
  from './views/vitrineView.js';

const form = document.getElementById('formCadastro');
const modalEl = document.getElementById('modalCadastro');
const idCampo = document.getElementById('servicoId');
const salvar = document.getElementById('btnSalvar');
const filtro = document.getElementById('filtroCategoria');
const erroFormulario = document.getElementById('erroFormulario');
const campos = ['nome', 'categoria', 'bairro', 'precoBase', 'telefone', 'descricao'];
let servicos = [];

function renderizar() {
  const filtrados = filtro.value === 'todas' ? servicos
    : servicos.filter(item => item.categoria === filtro.value);
  renderizarCards(filtrados);
  document.getElementById('totalServicosBadge').textContent = `${servicos.length} serviços`;
}

async function atualizarLista() {
  exibirCarregamento();
  try {
    servicos = await obterServicos();
    renderizar();
    return true;
  } catch (erro) {
    servicos = [];
    renderizar();
    exibirMensagem(erro.message, 'danger');
    return false;
  }
}

form.addEventListener('submit', async evento => {
  evento.preventDefault();
  salvar.disabled = true;
  erroFormulario.textContent = '';
  const dados = Object.fromEntries(campos.map(campo => [
    campo, document.getElementById(campo).value.trim()
  ]));
  dados.precoBase = Number(dados.precoBase);
  try {
    if (idCampo.value) await atualizarServico(idCampo.value, dados);
    else await salvarServico(dados);
    bootstrap.Modal.getOrCreateInstance(modalEl).hide();
    if (await atualizarLista()) exibirMensagem('Serviço gravado no MariaDB.');
  } catch (erro) {
    erroFormulario.textContent = erro.message;
    exibirMensagem(erro.message, 'danger');
  } finally {
    salvar.disabled = false;
  }
});

modalEl.addEventListener('hidden.bs.modal', () => {
  form.reset();
  idCampo.value = '';
  erroFormulario.textContent = '';
});
filtro.addEventListener('change', renderizar);
document.getElementById('btnRecarregar').addEventListener('click', async () => {
  if (await atualizarLista()) exibirMensagem('Lista consultada no MariaDB.');
});

document.getElementById('vitrineContainer').addEventListener('click', async evento => {
  const botao = evento.target.closest('button[data-acao]');
  if (!botao) return;
  const item = servicos.find(servico => servico.id === Number(botao.dataset.id));
  if (!item) return;
  if (botao.dataset.acao === 'editar') {
    idCampo.value = item.id;
    campos.forEach(campo => { document.getElementById(campo).value = item[campo]; });
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
    return;
  }
  if (!window.confirm(`Excluir "${item.nome}" do banco de dados?`)) return;
  botao.disabled = true;
  try {
    await removerServico(item.id);
    if (await atualizarLista()) exibirMensagem('Serviço excluído do MariaDB.');
  } catch (erro) {
    exibirMensagem(erro.message, 'danger');
  } finally {
    botao.disabled = false;
  }
});

if (await atualizarLista()) exibirMensagem('Conectado à API e ao MariaDB.');
