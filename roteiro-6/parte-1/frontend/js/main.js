import { obterCategorias, salvarCategoria, removerCategoria }
  from './services/categoriaService.js';
import { renderizarCategorias, exibirMensagem } from './views/categoriaView.js';

const form = document.getElementById('formCategoria');
const idCampo = document.getElementById('categoriaId');
const nomeCampo = document.getElementById('nome');
const salvar = document.getElementById('btnSalvar');
let categorias = [];

function limparFormulario() {
  form.reset();
  idCampo.value = '';
  salvar.textContent = 'Salvar';
}

async function atualizarLista() {
  try {
    categorias = await obterCategorias();
    renderizarCategorias(categorias);
    return true;
  } catch (erro) {
    exibirMensagem(erro.message, 'danger');
    return false;
  }
}

form.addEventListener('submit', async evento => {
  evento.preventDefault();
  salvar.disabled = true;
  try {
    await salvarCategoria(idCampo.value, nomeCampo.value.trim());
    limparFormulario();
    if (await atualizarLista()) exibirMensagem('Categoria gravada no MariaDB.');
  } catch (erro) {
    exibirMensagem(erro.message, 'danger');
  } finally {
    salvar.disabled = false;
  }
});

document.getElementById('btnCancelar').addEventListener('click', limparFormulario);
document.getElementById('btnRecarregar').addEventListener('click', async () => {
  if (await atualizarLista()) exibirMensagem('Lista consultada no MariaDB.');
});

document.getElementById('listaCategorias').addEventListener('click', async evento => {
  const botao = evento.target.closest('button[data-acao]');
  if (!botao) return;
  const item = categorias.find(categoria => categoria.id === Number(botao.dataset.id));
  if (!item) return;
  if (botao.dataset.acao === 'editar') {
    idCampo.value = item.id;
    nomeCampo.value = item.nome;
    salvar.textContent = 'Salvar alterações';
    nomeCampo.focus();
    return;
  }
  if (!window.confirm(`Excluir a categoria "${item.nome}"?`)) return;
  botao.disabled = true;
  try {
    await removerCategoria(item.id);
    if (idCampo.value === String(item.id)) limparFormulario();
    if (await atualizarLista()) exibirMensagem('Categoria excluída do MariaDB.');
  } catch (erro) {
    exibirMensagem(erro.message, 'danger');
  } finally {
    botao.disabled = false;
  }
});

if (await atualizarLista()) exibirMensagem('Conectado. A lista foi consultada no MariaDB.');
