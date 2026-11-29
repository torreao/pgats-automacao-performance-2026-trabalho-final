import { sleep, check } from 'k6';
import http from 'k6/http';
import exec from 'k6/execution';
import { SharedArray } from 'k6/data';
import { Trend, Counter, Rate, Gauge } from 'k6/metrics';

import cadastrarUsuario from '../helpers/requests/cadastrarUsuario.js';
import realizarLogin from '../helpers/requests/realizarLogin.js';
import listarProdutos from '../helpers/requests/listarProdutos.js';
import buscarProdutos from '../helpers/requests/buscarProdutos.js';
import adicionarCarrinho from '../helpers/requests/adicionarCarrinho.js';
import { criarPedido, listarPedidos } from '../helpers/requests/pedidos.js';

const urlBase = __ENV.BASE_URL || 'http://localhost:3000';

const duracaoListarProdutos = new Trend('custom_duracao_listar_produtos');
const duracaoBuscarProdutos = new Trend('custom_duracao_buscar_produtos');
const duracaoCriarPedido = new Trend('custom_duracao_criar_pedido');
const taxaErroCriarPedido = new Rate('custom_taxa_erro_criar_pedido');
const taxaErroListarPedidos = new Rate('custom_taxa_erro_listar_pedidos');
const totalPedidosCriados = new Counter('custom_total_pedidos_criados');
const tamanhoUltimaResposta = new Gauge('custom_tamanho_ultima_resposta');

const massaBusca = new SharedArray('massaBusca', () =>
  JSON.parse(open('../fixtures/massaDeDados.json'))
);

export const options = {
  scenarios: {
    fluxo_compra_modelo_fechado: {
      executor: 'ramping-vus',
      exec: 'fluxoCompraUsuarioNovo',
      startVUs: 0,
      stages: [
        { duration: '10s', target: 15 },
        { duration: '20s', target: 15 },
        { duration: '10s', target: 0 },
      ],
    },
    vitrine_modelo_aberto: {
      executor: 'constant-arrival-rate',
      exec: 'fluxoNavegacaoVitrine',
      rate: 35,
      timeUnit: '1s',
      duration: '25s',
      preAllocatedVUs: 30,
      maxVUs: 80,
      startTime: '5s',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<400'],
    http_req_failed: ['rate<0.05'],
    'http_req_duration{endpoint:get_listar_produtos}': ['p(95)<400'],
    'http_req_duration{endpoint:get_buscar_produtos}': ['p(95)<400'],
    'http_req_failed{endpoint:post_criar_pedido}': ['rate<0.05'],
    'http_req_failed{endpoint:get_listar_pedidos}': ['rate<0.05'],
  },
};

export function setup() {
  const respostaLogin = realizarLogin('admin@ecommerce.local', '123456');
  return { tokenAdmin: respostaLogin.json('token') };
}

export function fluxoCompraUsuarioNovo() {
  const itemMassa = massaBusca[Math.floor(Math.random() * massaBusca.length)];
  const identificadorUnico = `${exec.vu.idInTest}_${exec.vu.iterationInInstance}_${Date.now()}`;
  const nomeUnico = `Cliente ${identificadorUnico}`;
  const emailUnico = `cliente_${identificadorUnico}@ecommerce.local`;
  const senha = 'Senha@123';

  const respostaCadastro = cadastrarUsuario(nomeUnico, emailUnico, senha);
  check(respostaCadastro, {
    'POST /auth/register - status deve ser 201': (r) => r.status === 201,
    'POST /auth/register - latência dentro do SLO (400ms)': (r) => r.timings.duration <= 400,
  });
  sleep(0.3);

  const respostaLogin = realizarLogin(emailUnico, senha);
  check(respostaLogin, {
    'POST /auth/login - status deve ser 200': (r) => r.status === 200,
    'POST /auth/login - latência dentro do SLO (400ms)': (r) => r.timings.duration <= 400,
  });
  const token = respostaLogin.json('token');
  sleep(0.3);

  const respostaCarrinho = adicionarCarrinho(itemMassa.produtoId, 1, token);
  check(respostaCarrinho, {
    'POST /cart/items - status deve ser 201': (r) => r.status === 201,
    'POST /cart/items - latência dentro do SLO (400ms)': (r) => r.timings.duration <= 400,
  });
  sleep(0.3);

  const respostaPedido = criarPedido(token);
  check(respostaPedido, {
    'POST /orders - status deve ser 201': (r) => r.status === 201,
    'POST /orders - latência dentro do SLO (400ms)': (r) => r.timings.duration <= 400,
  });
  duracaoCriarPedido.add(respostaPedido.timings.duration);
  taxaErroCriarPedido.add(respostaPedido.status !== 201);
  if (respostaPedido.status === 201) {
    totalPedidosCriados.add(1);
  }
  sleep(0.3);

  const respostaListaPedidos = listarPedidos(token);
  check(respostaListaPedidos, {
    'GET /orders - status deve ser 200': (r) => r.status === 200,
    'GET /orders - latência dentro do SLO (400ms)': (r) => r.timings.duration <= 400,
  });
  taxaErroListarPedidos.add(respostaListaPedidos.status !== 200);
}

export function fluxoNavegacaoVitrine(data) {
  const itemMassa = massaBusca[Math.floor(Math.random() * massaBusca.length)];

  const respostaPerfilAdmin = http.get(`${urlBase}/auth/me`, {
    headers: { Authorization: `Bearer ${data.tokenAdmin}` },
    tags: { endpoint: 'get_auth_me' },
  });
  check(respostaPerfilAdmin, {
    'GET /auth/me (token setup) - status deve ser 200': (r) => r.status === 200,
  });

  const respostaProdutos = listarProdutos();
  check(respostaProdutos, {
    'GET /products - status deve ser 200': (r) => r.status === 200,
    'GET /products - latência dentro do SLO (400ms)': (r) => r.timings.duration <= 400,
  });
  duracaoListarProdutos.add(respostaProdutos.timings.duration);
  tamanhoUltimaResposta.add(respostaProdutos.body ? respostaProdutos.body.length : 0);

  const respostaBusca = buscarProdutos(itemMassa.termo, itemMassa.categoria);
  check(respostaBusca, {
    'GET /search/products - status deve ser 200': (r) => r.status === 200,
    'GET /search/products - latência dentro do SLO (400ms)': (r) => r.timings.duration <= 400,
  });
  duracaoBuscarProdutos.add(respostaBusca.timings.duration);
}