import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, ADMIN } from './helpers.js';

let app;
before(async () => {
  app = await startTestApp({ PROXY_SECRET: 'test-secret' });
});
after(() => app.stop());

test('admin panel can make many requests', async () => {
  const token = await app.login(ADMIN.email, ADMIN.password);
  for (let i = 0; i < 200; i += 1) {
    const res = await app.request('GET', '/admin/roles', { token });
    assert.equal(res.status, 200, `request ${i + 1}`);
  }
});

const attempt = (email, ip, secret = 'test-secret') => app.request('POST', '/login', {
  body: { email, password: 'wrong-password' },
  headers: { 'X-Client-IP': ip, 'X-Proxy-Secret': secret },
});

test('login is limited per email and IP', async () => {
  for (let i = 0; i < 10; i += 1) assert.equal((await attempt('a@test.local', '10.0.0.1')).status, 401);
  assert.equal((await attempt('a@test.local', '10.0.0.1')).status, 429);
  assert.equal((await attempt('a@test.local', '10.0.0.2')).status, 401);
  assert.equal((await attempt('b@test.local', '10.0.0.1')).status, 401);
});

test('a client IP without the secret is ignored', async () => {
  for (let i = 0; i < 10; i += 1) await attempt('c@test.local', `10.1.0.${i}`, 'wrong');
  assert.equal((await attempt('c@test.local', '10.1.0.99', 'wrong')).status, 429);
});
