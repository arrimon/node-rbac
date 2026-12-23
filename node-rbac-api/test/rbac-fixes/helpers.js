import mongoose from 'mongoose';
import { runSeed } from '../../src/seed.js';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import { Project } from '../../src/models.js';

export const ADMIN = { email: 'admin@test.local', password: 'Test-pass-12345' };

const MONGO_URL = process.env.MONGO_TEST_URL
  || 'mongodb://127.0.0.1:27017/rbac_test?replicaSet=rs0&directConnection=true';

export async function startTestApp(env = {}) {
  await mongoose.connect(MONGO_URL);
  // Safety: never wipe a real database
  if (!mongoose.connection.name.endsWith('_test')) {
    throw new Error('MONGO_TEST_URL database name must end with "_test"');
  }
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await runSeed({
    mongoUrl: MONGO_URL,
    projectKey: 'inventory',
    projectName: 'Inventory',
    adminEmail: ADMIN.email,
    adminPassword: ADMIN.password,
    disconnect: false,
  });
  const project = await Project.findOne({ key: 'inventory' });
  const config = loadConfig({ BCRYPT_ROUNDS: '4', ...env });
  const server = createApp({ projectId: project._id, projectKey: project.key, config }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;

  async function request(method, path, { token, body, projectKey, headers = {} } = {}) {
    const res = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(projectKey ? { 'X-Project-Key': projectKey } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  }

  const login = async (email, password) => (await request('POST', '/login', { body: { email, password } })).body.token;

  async function stop() {
    server.close();
    await mongoose.disconnect();
  }

  return { request, login, stop };
}
