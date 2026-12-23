import mongoose from 'mongoose';
import { loadConfig } from './config.js';
import { Project } from './models.js';
import { createApp } from './app.js';
import { assertReplicaSet } from './db.js';

const config = loadConfig();
if (!config.mongoUrl) {
  throw new Error('MONGO_URL environment variable is required');
}

await mongoose.connect(config.mongoUrl);
await assertReplicaSet(mongoose.connection);
const project = await Project.findOne({ key: config.projectKey });
if (!project) {
  throw new Error(`Project "${config.projectKey}" not found. Run the seed script first.`);
}

const app = createApp({
  projectId: project._id,
  projectKey: project.key,
  config,
});

app.listen(config.port, () => {
  console.log(`RBAC API listening on http://localhost:${config.port}`);
});
