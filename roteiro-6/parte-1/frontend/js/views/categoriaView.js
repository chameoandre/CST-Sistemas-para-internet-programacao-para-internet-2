import { escapeHtml } from '../utils/formatters.js';

export function renderizarCategorias(categorias) {
  document.getElementById('listaCategorias').innerHTML = categorias.map(item => `
    <tr>
      <td>${item.id}</td><td>${escapeHtml(item.nome)}</td>
      <td>
        <button type="button" class="btn btn-sm btn-outline-primary"
          data-acao="editar" data-id="${item.id}">Editar</button>
        <button type="button" class="btn btn-sm btn-outline-danger"
          data-acao="excluir" data-id="${item.id}">Excluir</button>
      </td>
    </tr>
  `).join('') || '<tr><td colspan="3">Nenhuma categoria cadastrada.</td></tr>';
}

export function exibirMensagem(texto, tipo = 'success') {
  const mensagem = document.getElementById('mensagem');
  mensagem.className = `alert alert-${tipo}`;
  mensagem.textContent = texto;
}
