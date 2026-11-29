import http from 'k6/http';

const urlBase = __ENV.BASE_URL || 'http://localhost:3000';

function adicionarCarrinho(produtoId, quantidade, token) {
  return http.post(
    `${urlBase}/cart/items`,
    JSON.stringify({
      productId: produtoId,
      quantity: quantidade,
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      tags: { endpoint: 'post_adicionar_carrinho' },
    }
  );
}

export default adicionarCarrinho;