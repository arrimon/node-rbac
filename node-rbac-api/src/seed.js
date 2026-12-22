import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { Project, User, Permission, Menu } from './models.js';

await mongoose.connect(process.env.MONGO_URL);
const save = (Model, filter, data = {}) => Model.findOneAndUpdate(
  filter, { $setOnInsert: data }, { upsert: true, returnDocument: 'after' });

const project = await save(Project, { key: process.env.PROJECT_KEY }, { name: 'Inventory' });

for (const key of ['role.manage', 'user.manage', 'product.view', 'product.create'])
  await save(Permission, { projectId: project._id, key }, { module: key.split('.')[0] });

await save(User, { email: process.env.ADMIN_EMAIL.toLowerCase() }, {
  name: 'Super Admin', isSuperAdmin: true,
  passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12) });

await save(Menu, { projectId: project._id, path: '/products' },
  { title: 'Product', permission: 'product.view' });

await mongoose.disconnect();
console.log('Seed completed');
