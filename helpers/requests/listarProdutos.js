import http from 'k6/http';

const urlBase = __ENV.BASE_URL || 'http://localhost:3000';

function listarProdutos() {
  return http.get(`${urlBase}/products?page=1&limit=20`, {
    tags: { endpoint: 'get_listar_produtos' },
  });
}

export default listarProdutos;