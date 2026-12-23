import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { Project, User, Permission, Role, Menu, Membership } from './models.js';
import { loadConfig } from './config.js';
import { assertReplicaSet } from './db.js';
import { SYSTEM_PERMISSIONS } from './rbac/constants.js';
import { ensureMenuPermission } from './rbac/menus.js';
import { createDefaultMenus } from './rbac/defaultMenus.js';

const config = loadConfig();

const save = (Model, filter, data = {}) => Model.findOneAndUpdate(
  filter,
  { $setOnInsert: data },
  { upsert: true, returnDocument: 'after' },
);

export async function runSeed({
  mongoUrl = config.mongoUrl,
  projectKey = config.projectKey,
  projectName = config.projectName,
  adminEmail = process.env.ADMIN_EMAIL,
  adminPassword = process.env.ADMIN_PASSWORD,
  disconnect = true,
} = {}) {
  if (!mongoUrl) {
    throw new Error('MONGO_URL environment variable is required');
  }
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(mongoUrl);
  }
  await assertReplicaSet(mongoose.connection);

  const project = await save(Project, { key: projectKey }, {
    name: projectName,
    description: `${projectName} default project`,
    isActive: true,
  });

  // Upgrade any legacy menu missing a slug/permission (e.g., original /products)
  const legacyProductMenu = await Menu.findOne({ projectId: project._id, path: '/products' });
  if (legacyProductMenu && !legacyProductMenu.slug) {
    legacyProductMenu.slug = 'products';
    legacyProductMenu.icon = legacyProductMenu.icon || 'Package';
    legacyProductMenu.permission = 'menu.products.view';
    await legacyProductMenu.save();
    await ensureMenuPermission(project._id, legacyProductMenu);
  }

  // 1. System module permissions
  for (const perm of SYSTEM_PERMISSIONS) {
    await save(Permission, { projectId: project._id, key: perm.key }, {
      module: perm.module,
      label: perm.label,
      isSystem: true,
      isActive: true,
    });
  }

  // 2. Menus + automatic menu.<slug>.view permissions
  await createDefaultMenus(project._id, { includeSample: true });

  // Projects created earlier without any menu get the defaults too
  for (const other of await Project.find({ _id: { $ne: project._id } })) {
    if (!(await Menu.exists({ projectId: other._id }))) await createDefaultMenus(other._id);
  }

  // 3. Default roles (safe to re-run — never overwrites customized permissions)
  const allActivePerms = await Permission.find({ projectId: project._id, isActive: true }).distinct('key');
  const adminPerms = allActivePerms.filter((k) => !k.startsWith('project.') && k !== 'menu.settings_projects.view');

  await save(Role, { projectId: project._id, name: 'Admin' }, {
    description: 'Project administrator with user, role, menu, and audit access',
    permissions: adminPerms,
    isSystem: true,
    isActive: true,
  });

  await save(Role, { projectId: project._id, name: 'Editor' }, {
    description: 'Can view, create, and update products',
    permissions: [
      'menu.welcome.view',
      'menu.products.view',
      'product.view',
      'product.create',
      'product.update',
    ],
    isSystem: false,
    isActive: true,
  });

  await save(Role, { projectId: project._id, name: 'Viewer' }, {
    description: 'Read-only access to products',
    permissions: [
      'menu.welcome.view',
      'menu.products.view',
      'product.view',
    ],
    isSystem: false,
    isActive: true,
  });

  // 4. Initial Super Admin
  const normalizedEmail = String(adminEmail || '').trim().toLowerCase();
  if (!normalizedEmail) {
    throw new Error('ADMIN_EMAIL environment variable is required');
  }
  let adminUser = await User.findOne({ email: normalizedEmail });
  if (!adminUser) {
    if (!adminPassword) {
      throw new Error('ADMIN_PASSWORD environment variable is required to create the initial super admin');
    }
    const passwordHash = await bcrypt.hash(adminPassword, config.bcryptRounds);
    adminUser = await User.create({
      name: 'Super Admin',
      email: normalizedEmail,
      passwordHash,
      isSuperAdmin: true,
      isActive: true,
    });
  }

  await save(Membership, { userId: adminUser._id, projectId: project._id }, {
    roleIds: [],
    allow: [],
    deny: [],
    isActive: true,
  });

  if (disconnect) {
    await mongoose.disconnect();
  }
}

// Run when executed directly via CLI
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'))) {
  await runSeed();
  console.log('Seed completed');
}
