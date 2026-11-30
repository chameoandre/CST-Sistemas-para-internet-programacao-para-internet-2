import { escapeHtml, formatarMoeda } from '../utils/formatters.js';

export function renderizarCards(servicos) {
  document.getElementById('vitrineContainer').innerHTML = servicos.map(item => `
    <div class="col-md-6 col-lg-4"><article class="card h-100 shadow-sm">
      <div class="card-body">
        <span class="badge text-bg-success">${escapeHtml(item.categoria)}</span>
        <h2 class="h5 mt-3">${escapeHtml(item.nome)}</h2>
        <p>${escapeHtml(item.bairro)} · ${formatarMoeda(item.precoBase)}</p>
        <p class="card-text">${escapeHtml(item.descricao)}</p>
        <p>Telefone: ${escapeHtml(item.telefone)}</p>
        <button type="button" class="btn btn-outline-primary btn-sm"
          data-acao="editar" data-id="${item.id}">Editar</button>
        <button type="button" class="btn btn-outline-danger btn-sm"
          data-acao="excluir" data-id="${item.id}">Excluir</button>
      </div>
    </article></div>
  `).join('') || '<p>Nenhum serviço encontrado.</p>';
}

export function exibirMensagem(texto, tipo = 'success') {
  const mensagem = document.getElementById('mensagem');
  mensagem.className = `alert alert-${tipo}`;
  mensagem.textContent = texto;
}

export function exibirCarregamento() {
  document.getElementById('vitrineContainer').innerHTML = `
    <div role="status" class="p-4">
      <span class="spinner-border spinner-border-sm" aria-hidden="true"></span>
      Consultando o banco de dados
    </div>`;
}
