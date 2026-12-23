import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, ADMIN } from './helpers.js';

let app;
let token;
before(async () => {
  app = await startTestApp();
  token = await app.login(ADMIN.email, ADMIN.password);
});
after(() => app.stop());

test('super admin can create a role, user and menu', async () => {
  const role = await app.request('POST', '/admin/roles', { token, body: { name: 'Sales', permissions: ['product.view'] } });
  assert.equal(role.status, 201);
  const user = await app.request('POST', '/admin/users', {
    token, body: { name: 'Karim', email: 'karim@test.local', password: 'Karim12345!', roleIds: [role.body._id] },
  });
  assert.equal(user.status, 201);
  const menu = await app.request('POST', '/admin/menus', { token, body: { title: 'Reports', path: '/reports' } });
  assert.equal(menu.status, 201);
});

test('a user without permission gets 403', async () => {
  const karim = await app.login('karim@test.local', 'Karim12345!');
  const res = await app.request('POST', '/admin/roles', { token: karim, body: { name: 'Nope', permissions: [] } });
  assert.equal(res.status, 403);
});
