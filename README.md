# Trabalho Final de Testes de Performance com K6 - API de eCommerce

Projeto de testes de performance implementado com **Grafana K6** (nativo, sem dependências de extensões externas) sobre a `ecommerce_performance_lab_api`, validando o SLO de **400 ms** e identificando endpoints com degradação de latência e taxa de erro sob carga.

## Ambiente e Execução

* **Alvo:** `ecommerce_performance_lab_api` executando localmente em `http://localhost:3000`.
* **Comando de execução (gerando o relatório HTML do Web Dashboard):**

    set "K6_WEB_DASHBOARD=true" && set "K6_WEB_DASHBOARD_EXPORT=dashboard.html" && k6 run -e BASE_URL=http://localhost:3000 tests/testePerformance.js

## Mapeamento dos Conceitos Aplicados

1. **Ramp-up e Ramp-down (`stages`)**: Configurado em `tests/testePerformance.js` dentro de `options.scenarios.fluxo_compra_modelo_fechado.stages` (sobe de 0 para 15 VUs em 10s, sustenta 15 VUs por 20s e reduz até 0 VUs em 10s).
2. **Think Time (`sleep`)**: Aplicado em `tests/testePerformance.js` na função `fluxoCompraUsuarioNovo()` (`sleep(0.3)`) entre as chamadas de cadastro, login, carrinho e pedido para simular o tempo de pausa de um usuário real.
3. **Checks**: Implementados em `tests/testePerformance.js` com a função `check()` validando os códigos de retorno HTTP (`200` e `201`) e o cumprimento individual do SLO (`<= 400 ms`) em todas as etapas do fluxo.
4. **Thresholds**: Definidos em `tests/testePerformance.js` no objeto `options.thresholds`, exigindo latência `p(95)<400` para `http_req_duration` (global e por endpoint) e taxa de falhas `rate<0.05` para `http_req_failed`.
5. **Geração dinâmica de dados únicos**: Implementada em `tests/testePerformance.js` dentro de `fluxoCompraUsuarioNovo()`, combinando `exec.vu.idInTest`, `exec.vu.iterationInInstance` e `Date.now()` para gerar nomes e e-mails exclusivos a cada cadastro (`POST /auth/register`), evitando conflito de duplicidade (HTTP 409).
6. **Reaproveitamento de dados de outra request**: Implementado em `tests/testePerformance.js`, onde o `token` JWT retornado por `POST /auth/login` é extraído com `respostaLogin.json('token')` e enviado no cabeçalho `Authorization: Bearer` das requisições `POST /cart/items`, `POST /orders` e `GET /orders` (além do reaproveitamento do token gerado no `setup()`).
7. **Variáveis de ambiente**: Utilizadas nos arquivos da pasta `helpers/requests/` e em `tests/testePerformance.js` através de `__ENV.BASE_URL || 'http://localhost:3000'`.
8. **Leitura de massa externa com `SharedArray`**: Configurada em `tests/testePerformance.js` (`const massaBusca = new SharedArray(...)`), carregando o arquivo `fixtures/massaDeDados.json` (com IDs e categorias existentes no `seed()` da API) uma única vez em memória.
9. **Uso da função `setup`**: Implementada em `tests/testePerformance.js` (`export function setup()`), executada uma única vez antes dos cenários de carga para autenticar o usuário `admin@ecommerce.local` e repassar `data.tokenAdmin` para validar `GET /auth/me` no cenário aberto.
10. **Criação de métricas customizadas**: Declaradas no início de `tests/testePerformance.js` utilizando `k6/metrics`: `Trend` (`custom_duracao_listar_produtos`, `custom_duracao_buscar_produtos`, `custom_duracao_criar_pedido`), `Rate` (`custom_taxa_erro_criar_pedido`, `custom_taxa_erro_listar_pedidos` — contabilizando `true` quando ocorre falha de status, em total alinhamento com a métrica nativa `http_req_failed`), `Counter` (`custom_total_pedidos_criados`) e `Gauge` (`custom_tamanho_ultima_resposta`).
11. **Aplicação de carga com modelo fechado**: Configurada em `tests/testePerformance.js` no cenário `fluxo_compra_modelo_fechado` usando o executor `ramping-vus`, no qual a carga é determinada pelo número de Usuários Virtuais simultâneos.
12. **Aplicação de carga com modelo aberto**: Configurada em `tests/testePerformance.js` no cenário `vitrine_modelo_aberto` usando o executor `constant-arrival-rate` (`rate: 35` iterações/s durante 25s), mantendo uma taxa constante de requisições independente do tempo de resposta da API.
13. **Modularização de testes**: Código organizado em `fixtures/` (massa de dados), `helpers/requests/` (funções isoladas por endpoint HTTP) e `tests/` (orquestração dos cenários, métricas e validações).

## Bônus: Endpoints com Lentidão e Erros Acima do Esperado (SLO > 400 ms)

### Como a carga atingiu os limiares da API
O cenário aberto (`vitrine_modelo_aberto`) executa **35 iterações/s** com **3 requisições HTTP por iteração** (`GET /auth/me`, `GET /products` e `GET /search/products`), gerando **105 req/s** por si só, somadas às requisições do cenário fechado (até 15 VUs simultâneos). Na execução registrada no relatório `dashboard.html` (`857` iterações concluídas, `3.3k` requisições HTTP a uma média de `79.28 req/s`, atingindo picos acima de `115 req/s`), essa vazão ativou os perfis de degradação da API (`> 10`, `> 30`, `> 60` e `> 100 req/s`), revelando **4 endpoints** fora do SLO de 400 ms ou com erros HTTP 503:

1. **`GET /products` (Lentidão Gradual)**:
   * **Problema observado:** Ao ultrapassar 60 req/s, o tempo de resposta sobe para ~800 ms (e chega a ~2500 ms acima de 100 req/s), violando o limite de 400 ms.
   * **Resultado medido (`p(95)`):** `2520 ms` / `2.52s` (`custom_duracao_listar_produtos` no `dashboard.html`).

2. **`GET /search/products` (Lentidão Abrupta)**:
   * **Problema observado:** Acima de 60 req/s, a latência salta abruptamente de 50 ms para ~2000 ms, estourando o SLO de 400 ms.
   * **Resultado medido (`p(95)`):** `2020 ms` / `2.02s` (`custom_duracao_buscar_produtos` no `dashboard.html`).

3. **`POST /orders` (Falha Abrupta - HTTP 503)**:
   * **Problema observado:** Acima de 10 req/s, o endpoint passa a retornar erro **HTTP 503** (`Falha temporária ao processar a solicitação`) em aproximadamente 90% das tentativas.
   * **Taxa de erro medida (`custom_taxa_erro_criar_pedido`):** `92.5%` (apenas `26` pedidos concluídos com sucesso em `custom_total_pedidos_criados`).

4. **`GET /orders` (Falha Gradual - HTTP 503)**:
   * **Problema observado:** Acima de 30 req/s, passa a falhar progressivamente com **HTTP 503** (15% entre 31–60 req/s e 30% entre 61–100 req/s).
   * **Taxa de erro medida (`custom_taxa_erro_listar_pedidos`):** `49.0%`.