import { Menu } from '../models.js';
import { ensureMenuPermission } from './menus.js';

export const DEFAULT_MENUS = [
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

/**
 * Creates any missing default menus (and their view permissions) for a project.
 * The sample Products module belongs only to the seeded project.
 */
export async function createDefaultMenus(projectId, { session = null, includeSample = false } = {}) {
  const create = async (def, parentId) => {
    const { children = [], ...data } = def;
    const menu = await Menu.findOneAndUpdate(
      { projectId, slug: def.slug },
      { $setOnInsert: { ...data, parentId, isActive: true } },
      { upsert: true, returnDocument: 'after', session },
    );
    await ensureMenuPermission(projectId, menu, session);
    for (const child of children) await create(child, menu._id);
  };
  for (const def of DEFAULT_MENUS) {
    if (includeSample || def.slug !== 'products') await create(def, null);
  }
}
