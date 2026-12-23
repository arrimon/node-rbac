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

test('menu access matrix and user override can be saved', async () => {
  const role = (await app.request('GET', '/admin/roles?search=Viewer', { token })).body.items[0];
  const menus = (await app.request('GET', '/admin/menus?tree=true', { token })).body.items;
  const menu = menus.find((m) => m.slug === 'settings-users');
  const matrix = await app.request('PUT', '/admin/menu-access', {
    token, body: { updates: [{ roleId: role._id, menuId: menu._id, allowed: true }] },
  });
  assert.equal(matrix.status, 200, JSON.stringify(matrix.body));
  const user = await app.request('POST', '/admin/users', {
    token, body: { name: 'Karim', email: 'karim@test.local', password: 'Karim12345!' },
  });
  const override = await app.request('PUT', '/admin/menu-access/user-override', {
    token, body: { userId: user.body._id, menuId: menu._id, mode: 'allow' },
  });
  assert.equal(override.status, 200, JSON.stringify(override.body));
});

test('a permission can be created with an empty module field', async () => {
  const res = await app.request('POST', '/admin/permissions', { token, body: { key: 'invoice.approve', module: '' } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.module, 'invoice');
});

test('a new project gets the Settings menus', async () => {
  const res = await app.request('POST', '/admin/projects', { token, body: { key: 'school', name: 'School' } });
  assert.equal(res.status, 201);
  const me = await app.request('GET', '/me', { token, projectKey: 'school' });
  assert.ok(me.body.menus.some((m) => m.title === 'Settings' && m.children.length >= 8));
});

test('the default project cannot be deactivated', async () => {
  const list = await app.request('GET', '/admin/projects?search=inventory', { token });
  const res = await app.request('PATCH', `/admin/projects/${list.body.items[0]._id}/deactivate`, { token });
  assert.equal(res.status, 409);
});
