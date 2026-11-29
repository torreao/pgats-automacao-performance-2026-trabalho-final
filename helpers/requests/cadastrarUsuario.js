import http from 'k6/http';

const urlBase = __ENV.BASE_URL || 'http://localhost:3000';

function cadastrarUsuario(nome, email, senha) {
  return http.post(
    `${urlBase}/auth/register`,
    JSON.stringify({
      name: nome,
      email: email,
      password: senha,
    }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { endpoint: 'post_cadastrar_usuario' },
    }
  );
}

export default cadastrarUsuario;