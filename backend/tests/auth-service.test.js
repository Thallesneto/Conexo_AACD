import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import { createAuthService } from '../src/auth-service.js';

const password = 'Teste-1234!';
const senha_hash = await bcrypt.hash(password, 4);
function fixture(perfil, extra = {}) {
  const row = {
    id: 1, email: 'conta@example.org', senha_hash, perfil,
    homologado: 1, ...extra
  };
  const auth = createAuthService({ byEmail: async () => [row] }, {}, {});
  return { row, auth };
}

for (const perfil of ['aacd', 'parceiro']) {
  const opposite = perfil === 'aacd' ? 'parceiro' : 'aacd';
  test(`${perfil}: entra pela opção correspondente com perfil vindo do banco`, async () => {
    const { auth } = fixture(perfil);
    const user = await auth.login({ email: 'conta@example.org', password, perfil });
    assert.equal(user.perfil, perfil);
    assert.ok(!('senha_hash' in user));
  });
  test(`${perfil}: recusa a opção ${opposite}`, async () => {
    const { auth } = fixture(perfil);
    await assert.rejects(
      auth.login({ email: 'conta@example.org', password, perfil: opposite }),
      (error) => error.status === 403 && error.code === 'LOGIN_PROFILE_MISMATCH'
    );
  });
  test(`${perfil}: senha incorreta continua retornando erro de credenciais`, async () => {
    const { auth } = fixture(perfil);
    await assert.rejects(
      auth.login({ email: 'conta@example.org', password: 'errada', perfil: opposite }),
      (error) => error.status === 401 && error.message === 'Email ou senha inválidos.'
    );
  });
  test(`${perfil}: preserva a situação de homologação`, async () => {
    const { auth } = fixture(perfil, { homologado: 0 });
    const user = await auth.login({ email: 'conta@example.org', password, perfil });
    assert.equal(user.homologado, false);
  });
}

test('perfil ausente ou inválido é rejeitado antes de consultar o banco', async () => {
  const auth = createAuthService({ byEmail: () => assert.fail('consulta indevida') }, {}, {});
  for (const perfil of [undefined, null, '', 'admin', 'AACD', {}, ['aacd']]) {
    await assert.rejects(
      auth.login({ email: 'conta@example.org', password, perfil }),
      (error) => error.status === 422
    );
  }
});

test('conta inexistente não revela divergência de perfil', async () => {
  const auth = createAuthService({ byEmail: async () => [] }, {}, {});
  await assert.rejects(
    auth.login({ email: 'ausente@example.org', password, perfil: 'aacd' }),
    (error) => error.status === 401
  );
});

test('email ambíguo continua impedido de entrar', async () => {
  const auth = createAuthService({ byEmail: async () => [{}, {}] }, {}, {});
  await assert.rejects(
    auth.login({ email: 'conta@example.org', password, perfil: 'aacd' }),
    (error) => error.status === 409 && error.code === 'AMBIGUOUS_EMAIL'
  );
});
