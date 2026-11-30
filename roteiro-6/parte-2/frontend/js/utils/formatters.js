export function escapeHtml(valor) {
  const entidades = {
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  };
  return String(valor).replace(/[&<>"']/g, caractere => entidades[caractere]);
}


export function formatarMoeda(valor) {
  return Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
