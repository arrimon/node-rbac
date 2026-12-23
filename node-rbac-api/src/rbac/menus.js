import { Menu, Permission } from '../models.js';
import { PROTECTED_SETTINGS_SLUGS } from './constants.js';
import { getPermissions } from '../permissions.js';

/**
 * Normalizes text into a URL/permission-safe slug (lowercase a-z, 0-9, underscore).
 */
export function toMenuSlug(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Generates the automatic view permission key for a menu item, e.g. menu.users.view.
 */
export function buildMenuPermissionKey(slugOrTitle) {
  const normalized = toMenuSlug(slugOrTitle) || 'item';
  return `menu.${normalized}.view`;
}

/**
 * Ensures the auto view permission (e.g. menu.users.view) exists for a menu item.
 */
export async function ensureMenuPermission(projectId, menu, session = null) {
  const key = menu.permission || buildMenuPermissionKey(menu.slug || menu.title);
  if (!key.startsWith('menu.')) return key;

  const update = {
    $setOnInsert: {
      projectId,
      module: 'menu',
      key,
      label: `View ${menu.title} menu`,
      description: `Controls visibility of the "${menu.title}" sidebar menu item`,
      isSystem: Boolean(menu.isSystem),
      isActive: true,
    },
  };
  const opts = { upsert: true, returnDocument: 'after' };
  if (session) opts.session = session;
  await Permission.findOneAndUpdate({ projectId, key }, update, opts);
  return key;
}

/**
 * Checks whether a menu slug belongs to the protected Settings subtree.
 */
export function isProtectedSettingsMenu(menu) {
  if (!menu) return false;
  if (menu.slug && PROTECTED_SETTINGS_SLUGS.has(menu.slug)) return true;
  if (typeof menu.path === 'string' && menu.path.startsWith('/settings')) return true;
  return false;
}

/**
 * Builds the visible nested menu tree for a user.
 * - Filters out disabled menus (except protected Settings menus for super admins).
 * - Filters out menus whose permission the user lacks (except protected Settings for super admins).
 * - Automatically hides a parent menu when none of its children are visible.
 */
export function buildVisibleMenuTree(allMenus, perms, { isSuperAdmin = false } = {}) {
  const sorted = [...allMenus].sort((a, b) => {
    const orderDiff = (a.order ?? 0) - (b.order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return String(a.title || '').localeCompare(String(b.title || ''));
  });

  const childrenMap = new Map();
  for (const menu of sorted) {
    const parentKey = menu.parentId ? String(menu.parentId) : 'root';
    if (!childrenMap.has(parentKey)) childrenMap.set(parentKey, []);
    childrenMap.get(parentKey).push(menu);
  }

  const visit = (parentKey) => {
    const siblings = childrenMap.get(parentKey) || [];
    const result = [];

    for (const menu of siblings) {
      const protectedForSuper = isSuperAdmin && isProtectedSettingsMenu(menu);
      if (!menu.isActive && !protectedForSuper) continue;

      const rawChildren = childrenMap.get(String(menu._id)) || [];
      const visibleChildren = visit(String(menu._id));

      // Hide parent containers when none of their children are visible
      if (rawChildren.length > 0 && visibleChildren.length === 0) {
        continue;
      }

      const hasPermission = isSuperAdmin || !menu.permission || perms.has(menu.permission);
      if (!hasPermission) {
        // Parent group may still appear only if it has visible children?
        // Requirement: parent menu hidden when none of its children are visible,
        // and user must have menu permission for leaf menus.
        if (visibleChildren.length === 0) continue;
      }

      if (!menu.path && visibleChildren.length === 0) continue;

      result.push({
        _id: menu._id,
        parentId: menu.parentId || null,
        slug: menu.slug || null,
        title: menu.title,
        path: menu.path || '',
        icon: menu.icon || 'Circle',
        permission: menu.permission || null,
        order: menu.order ?? 0,
        isSystem: Boolean(menu.isSystem),
        isActive: Boolean(menu.isActive),
        children: visibleChildren,
      });
    }

    return result;
  };

  return visit('root');
}

/**
 * Builds the full nested menu tree (for Settings > Menus editor).
 */
export function buildFullMenuTree(allMenus) {
  const sorted = [...allMenus].sort((a, b) => {
    const orderDiff = (a.order ?? 0) - (b.order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return String(a.title || '').localeCompare(String(b.title || ''));
  });

  const childrenMap = new Map();
  for (const menu of sorted) {
    const parentKey = menu.parentId ? String(menu.parentId) : 'root';
    if (!childrenMap.has(parentKey)) childrenMap.set(parentKey, []);
    childrenMap.get(parentKey).push(menu);
  }

  const visit = (parentKey) => (childrenMap.get(parentKey) || []).map((menu) => ({
    ...menu,
    children: visit(String(menu._id)),
  }));

  return visit('root');
}

/**
 * Returns the visible sidebar menus for a specific user inside a project.
 */
export async function getVisibleMenusForUser(userId, projectId, { isSuperAdmin = false, perms = null } = {}) {
  const effectivePerms = perms || await getPermissions(userId, projectId);
  const menus = await Menu.find({ projectId }).sort({ order: 1, title: 1 }).lean();
  return buildVisibleMenuTree(menus, effectivePerms, { isSuperAdmin });
}
