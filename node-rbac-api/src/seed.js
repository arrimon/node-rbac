import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { Project, User, Permission, Role, Menu, Membership } from './models.js';
import { loadConfig } from './config.js';
import { assertReplicaSet } from './db.js';
import { SYSTEM_PERMISSIONS } from './rbac/constants.js';
import { buildMenuPermissionKey, ensureMenuPermission } from './rbac/menus.js';

const config = loadConfig();

const DEFAULT_MENUS = [
  {
    slug: 'welcome',
    title: 'Welcome',
    path: '/welcome',
    icon: 'Sparkles',
    order: 0,
    isSystem: true,
    permission: 'menu.welcome.view',
  },
  {
    slug: 'products',
    title: 'Products',
    path: '/products',
    icon: 'Package',
    order: 10,
    isSystem: false,
    permission: 'menu.products.view',
  },
  {
    slug: 'settings',
    title: 'Settings',
    path: '',
    icon: 'Settings',
    order: 100,
    isSystem: true,
    permission: 'menu.settings.view',
    children: [
      { slug: 'settings-users', title: 'Users', path: '/settings/users', icon: 'Users', order: 10, isSystem: true, permission: 'menu.settings_users.view' },
      { slug: 'settings-roles', title: 'Roles', path: '/settings/roles', icon: 'Shield', order: 20, isSystem: true, permission: 'menu.settings_roles.view' },
      { slug: 'settings-permissions', title: 'Permissions', path: '/settings/permissions', icon: 'KeyRound', order: 30, isSystem: true, permission: 'menu.settings_permissions.view' },
      { slug: 'settings-menus', title: 'Menus', path: '/settings/menus', icon: 'ListTree', order: 40, isSystem: true, permission: 'menu.settings_menus.view' },
      { slug: 'settings-menu-access', title: 'Menu Access', path: '/settings/menu-access', icon: 'ToggleRight', order: 50, isSystem: true, permission: 'menu.settings_menu_access.view' },
      { slug: 'settings-user-access', title: 'User Access', path: '/settings/user-access', icon: 'UserCog', order: 60, isSystem: true, permission: 'menu.settings_user_access.view' },
      { slug: 'settings-projects', title: 'Projects', path: '/settings/projects', icon: 'FolderKanban', order: 70, isSystem: true, permission: 'menu.settings_projects.view' },
      { slug: 'settings-audit-logs', title: 'Audit Logs', path: '/settings/audit-logs', icon: 'ScrollText', order: 80, isSystem: true, permission: 'menu.settings_audit_logs.view' },
    ],
  },
];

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
  for (const def of DEFAULT_MENUS) {
    const parentPermission = def.permission || buildMenuPermissionKey(def.slug);
    const parentDoc = await save(Menu, { projectId: project._id, slug: def.slug }, {
      parentId: null,
      title: def.title,
      path: def.path,
      icon: def.icon,
      permission: parentPermission,
      order: def.order,
      isSystem: def.isSystem,
      isActive: true,
    });
    await ensureMenuPermission(project._id, parentDoc);

    for (const child of def.children || []) {
      const childPermission = child.permission || buildMenuPermissionKey(child.slug);
      const childDoc = await save(Menu, { projectId: project._id, slug: child.slug }, {
        parentId: parentDoc._id,
        title: child.title,
        path: child.path,
        icon: child.icon,
        permission: childPermission,
        order: child.order,
        isSystem: child.isSystem,
        isActive: true,
      });
      await ensureMenuPermission(project._id, childDoc);
    }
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
