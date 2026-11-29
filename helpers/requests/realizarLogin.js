import http from 'k6/http';

const urlBase = __ENV.BASE_URL || 'http://localhost:3000';

function realizarLogin(email, senha) {
  return http.post(
    `${urlBase}/auth/login`,
    JSON.stringify({
      email: email,
      password: senha,
    }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { endpoint: 'post_login' },
    }
  );
}

export default realizarLogin;