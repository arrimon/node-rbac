import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { Project, Menu, Permission, Session } from './models.js';
import { getPermissions } from './permissions.js';
import { login, auth } from './auth.js';
import { admin } from './admin.js';

await mongoose.connect(process.env.MONGO_URL);
const project = await Project.findOne({ key: process.env.PROJECT_KEY });
if (!project) throw new Error('Run the seed script first');

const app = express();
app.locals.projectId = project._id;
app.use(helmet(), express.json());

app.post('/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10 }), login);
app.post('/logout', auth, async (req, res) => {
  await Session.deleteOne({ _id: req.sessionId });
  res.sendStatus(204);
});

app.get('/me/menus', auth, async (req, res) => {
  const perms = await getPermissions(req.userId, project._id);
  const menus = await Menu.find({ projectId: project._id, isActive: true })
    .sort('order').lean();
  const build = (parentId) => menus
    .filter(m => String(m.parentId) === String(parentId))
    .map(m => ({ ...m, children: build(m._id) }))
    .filter(m => m.permission ? perms.has(m.permission) : m.path || m.children.length);
  res.json({ menus: build(null), permissions: [...perms] });
});

app.use('/admin', admin);

app.use((err, req, res, next) => {
  const status = err.status || (err.code === 11000 ? 409
    : ['ZodError', 'CastError'].includes(err.name) ? 400 : 500);
  if (status === 500) console.error(err);
  res.status(status).json({ message: status === 500 ? 'Internal server error' : err.message });
});

app.listen(3000, () => console.log('http://localhost:3000'));
