const API = 'http://127.0.0.1:5000/api';

async function requisitar(caminho, metodo = 'GET', dados) {
  let resposta;
  try {
    resposta = await fetch(`${API}${caminho}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json' },
      body: dados === undefined ? undefined : JSON.stringify(dados)
    });
  } catch (erro) {
    throw new Error('API inacessível. Confira o Flask, a porta e o endereço do frontend.');
  }
  if (resposta.status === 204) return null;
  const resultado = await resposta.json();
  if (!resposta.ok) {
    throw new Error(resultado.erro || `Operação recusada: HTTP ${resposta.status}.`);
  }
  return resultado;
}


export function obterServicos() {
  return requisitar('/servicos');
}

export function salvarServico(dados) {
  return requisitar('/servicos', 'POST', dados);
}

export function atualizarServico(id, dados) {
  return requisitar(`/servicos/${id}`, 'PUT', dados);
}

export function removerServico(id) {
  return requisitar(`/servicos/${id}`, 'DELETE');
}
