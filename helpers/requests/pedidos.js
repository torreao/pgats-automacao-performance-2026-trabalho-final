import http from 'k6/http';

const urlBase = __ENV.BASE_URL || 'http://localhost:3000';

export function criarPedido(token) {
  return http.post(`${urlBase}/orders`, null, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    tags: { endpoint: 'post_criar_pedido' },
  });
}

export function listarPedidos(token) {
  return http.get(`${urlBase}/orders`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    tags: { endpoint: 'get_listar_pedidos' },
  });
}