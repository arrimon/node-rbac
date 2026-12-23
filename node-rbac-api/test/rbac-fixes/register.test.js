import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp } from './helpers.js';

const body = { name: 'New Person', email: 'new@test.local', password: 'Secret12345!' };

test('registration is off by default', async () => {
  const app = await startTestApp();
  assert.equal((await app.request('POST', '/register', { body })).status, 403);
  await app.stop();
});

test('registered users get no permissions', async () => {
  const app = await startTestApp({ ALLOW_REGISTRATION: 'true' });
  const res = await app.request('POST', '/register', {
    body: { ...body, isSuperAdmin: true, roleIds: ['000000000000000000000000'] },
  });
  assert.equal(res.status, 201);
  const token = await app.login(body.email, body.password);
  const me = await app.request('GET', '/me', { token });
  assert.equal(me.body.user.isSuperAdmin, false);
  assert.deepEqual(me.body.permissions, []);
  assert.equal((await app.request('GET', '/admin/users', { token })).status, 403);
  assert.equal((await app.request('POST', '/register', { body })).status, 409);
  await app.stop();
});
