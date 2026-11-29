import http from 'k6/http';

const urlBase = __ENV.BASE_URL || 'http://localhost:3000';

function buscarProdutos(termo, categoria) {
  return http.get(
    `${urlBase}/search/products?q=${encodeURIComponent(termo)}&category=${encodeURIComponent(categoria)}&limit=10`,
    {
      tags: { endpoint: 'get_buscar_produtos' },
    }
  );
}

export default buscarProdutos;