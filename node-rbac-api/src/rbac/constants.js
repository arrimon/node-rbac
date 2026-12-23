export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

export const SYSTEM_PERMISSIONS = [
  // Project management (super-admin only enforced in route guards too)
  { module: 'project', key: 'project.view', label: 'View projects' },
  { module: 'project', key: 'project.manage', label: 'Manage projects' },

  // Users
  { module: 'user', key: 'user.view', label: 'View users' },
  { module: 'user', key: 'user.manage', label: 'Manage users' },
  { module: 'user', key: 'user.reset_password', label: 'Reset user passwords' },

  // Roles
  { module: 'role', key: 'role.view', label: 'View roles' },
  { module: 'role', key: 'role.manage', label: 'Manage roles' },

  // Permissions
  { module: 'permission', key: 'permission.view', label: 'View permissions' },
  { module: 'permission', key: 'permission.manage', label: 'Manage permissions' },

  // Menus & menu access
  { module: 'menu', key: 'menu.view', label: 'View menus' },
  { module: 'menu', key: 'menu.manage', label: 'Manage menus and menu access' },

  // Audit logs
  { module: 'audit', key: 'audit.view', label: 'View audit logs' },

  // Sample business module
  { module: 'product', key: 'product.view', label: 'View products' },
  { module: 'product', key: 'product.create', label: 'Create products' },
  { module: 'product', key: 'product.update', label: 'Update products' },
  { module: 'product', key: 'product.delete', label: 'Delete products' },
];

export const SETTINGS_ROOT_SLUG = 'settings';

export const PROTECTED_SETTINGS_SLUGS = new Set([
  'settings',
  'settings-menus',
  'settings-menu-access',
  'settings-roles',
  'settings-users',
  'settings-user-access',
  'settings-permissions',
  'settings-projects',
  'settings-audit-logs',
]);

export const REDACTED_FIELDS = ['passwordHash', 'tokenHash'];
