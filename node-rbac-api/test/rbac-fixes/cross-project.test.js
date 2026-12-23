import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, ADMIN } from './helpers.js';

let app;
let root;
let attacker;
const ids = {};

before(async () => {
  app = await startTestApp();
  root = await app.login(ADMIN.email, ADMIN.password);
  const post = async (path, body, projectKey = 'inventory') => {
    const res = await app.request('POST', path, { token: root, projectKey, body });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body;
  };
  const user = async (name, roleIds, projectKey) => (await post('/admin/users', {
    name, email: `${name}@test.local`, password: 'Secret12345!', roleIds,
  }, projectKey))._id;

  await post('/admin/projects', { key: 'school', name: 'School' });
  const manager = await post('/admin/roles', { name: 'UserManager', permissions: ['user.view', 'user.manage'] });
  const boss = await post('/admin/roles', { name: 'Boss', permissions: ['user.manage'] }, 'school');

  await user('attacker', [manager._id], 'inventory');
  ids.outsider = await user('outsider', [boss._id], 'school');
  ids.both = await user('both', [], 'inventory');
  await app.request('PUT', `/admin/users/${ids.both}/access`, { token: root, projectKey: 'school', body: { roleIds: [boss._id] } });
  ids.local = await user('local', [], 'inventory');
  attacker = await app.login('attacker@test.local', 'Secret12345!');
});
after(() => app.stop());

const reset = (id) => app.request('POST', `/admin/users/${id}/reset-password`, { token: attacker, body: { newPassword: 'Changed12345!' } });

test('cannot see or reset a user from another project', async () => {
  const list = await app.request('GET', '/admin/users', { token: attacker });
  assert.ok(!list.body.items.some((u) => u._id === ids.outsider));
  assert.equal((await reset(ids.outsider)).status, 404);
});

test('cannot take over a shared user who has rights elsewhere', async () => {
  assert.equal((await reset(ids.both)).status, 403);
  const update = await app.request('PUT', `/admin/users/${ids.both}`, { token: attacker, body: { email: 'evil@test.local' } });
  assert.equal(update.status, 403);
  const off = await app.request('PATCH', `/admin/users/${ids.both}/deactivate`, { token: attacker });
  assert.equal(off.status, 403);
});

test('can still manage an ordinary user of the own project', async () => {
  assert.equal((await reset(ids.local)).status, 200);
});
