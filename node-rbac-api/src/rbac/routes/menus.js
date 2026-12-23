import { Router } from 'express';
import { z } from 'zod';
import { Menu, Role, Membership, User } from '../../models.js';
import { auth, authorize, requireProjectMembership, resolveProject } from '../../auth.js';
import {
  buildFullMenuTree,
  buildMenuPermissionKey,
  ensureMenuPermission,
  isProtectedSettingsMenu,
  toMenuSlug,
} from '../menus.js';
import {
  assertCanModifyUser,
  assertNotSelfAccessChange,
  assertPermissionsValidAndOwned,
  assertUserInScope,
} from '../guards.js';
import { withTransaction, writeAuditLog } from '../transactions.js';
import {
  assertObjectId,
  escapeRegex,
  formatPaginated,
  objectIdSchema,
  optionalObjectIdSchema,
  parsePagination,
  permissionKeySchema,
} from '../validation.js';
import { fail } from '../../errors.js';

export const menusRouter = Router();
export const menuAccessRouter = Router();

const createMenuSchema = z.object({
  title: z.string().trim().min(1, 'Menu title is required').max(80),
  slug: z.string().trim().max(80).optional(),
  path: z.string().trim().max(200).optional().default(''),
  icon: z.string().trim().max(60).optional().default('Circle'),
  parentId: optionalObjectIdSchema,
  permission: z.union([permissionKeySchema, z.null(), z.literal('')]).optional(),
  order: z.coerce.number().int().min(0).max(10000).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

const updateMenuSchema = z.object({
  title: z.string().trim().min(1).max(80).optional(),
  slug: z.string().trim().max(80).optional(),
  path: z.string().trim().max(200).optional(),
  icon: z.string().trim().max(60).optional(),
  parentId: optionalObjectIdSchema,
  permission: z.union([permissionKeySchema, z.null(), z.literal('')]).optional(),
  order: z.coerce.number().int().min(0).max(10000).optional(),
  isActive: z.boolean().optional(),
});

const reorderSchema = z.object({
  items: z.array(z.object({
    id: objectIdSchema,
    parentId: optionalObjectIdSchema,
    order: z.coerce.number().int().min(0).max(10000),
  })).min(1, 'At least one menu item is required'),
});

async function assertNoParentCycle(projectId, menuId, nextParentId, session) {
  if (!nextParentId) return;
  if (String(menuId) === String(nextParentId)) {
    fail(400, 'A menu cannot be its own parent', 'MENU_CYCLE');
  }
  const all = await Menu.find({ projectId }).select('_id parentId').session(session).lean();
  const parentById = new Map(all.map((m) => [String(m._id), m.parentId ? String(m.parentId) : null]));

  if (!parentById.has(String(nextParentId))) {
    fail(400, 'Parent menu not found in this project', 'INVALID_PARENT_MENU');
  }

  let cursor = String(nextParentId);
  const visited = new Set([String(menuId)]);
  while (cursor) {
    if (visited.has(cursor)) {
      fail(400, 'Menu nesting cannot create a cycle', 'MENU_CYCLE');
    }
    visited.add(cursor);
    cursor = parentById.get(cursor) || null;
  }
}

menusRouter.use(auth, resolveProject, requireProjectMembership);

menusRouter.get('/', authorize(['menu.view', 'menu.manage']), async (req, res) => {
  const { page, limit, skip, search, includeInactive, isActive } = parsePagination(req.query);
  const filter = { projectId: req.projectId };
  if (typeof isActive === 'boolean') {
    filter.isActive = isActive;
  } else if (!includeInactive) {
    filter.isActive = true;
  }

  if (req.query.tree === 'true') {
    const all = await Menu.find(filter).sort({ order: 1, title: 1 }).lean();
    return res.json({ items: all, tree: buildFullMenuTree(all) });
  }

  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: rx }, { path: rx }, { slug: rx }, { permission: rx }];
  }

  const [items, total] = await Promise.all([
    Menu.find(filter).sort({ order: 1, title: 1 }).skip(skip).limit(limit).lean(),
    Menu.countDocuments(filter),
  ]);

  return res.json(formatPaginated(items, total, page, limit));
});

// Put /reorder before /:id so Express doesn't match "reorder" as :id
menusRouter.put('/reorder', authorize('menu.manage'), async (req, res) => {
  const { items } = reorderSchema.parse(req.body);

  const updated = await withTransaction(async (session) => {
    const ids = items.map((i) => i.id);
    const existing = await Menu.find({ _id: { $in: ids }, projectId: req.projectId }).session(session).lean();
    if (existing.length !== new Set(ids).size) {
      fail(400, 'One or more menu items are invalid', 'INVALID_MENU');
    }

    const allMenus = await Menu.find({ projectId: req.projectId }).select('_id parentId').session(session).lean();
    const proposedParent = new Map(allMenus.map((m) => [String(m._id), m.parentId ? String(m.parentId) : null]));
    for (const item of items) {
      proposedParent.set(String(item.id), item.parentId ? String(item.parentId) : null);
    }

    // Verify no cycles exist in proposed tree
    for (const id of proposedParent.keys()) {
      let cur = proposedParent.get(id);
      const seen = new Set([id]);
      while (cur) {
        if (seen.has(cur)) {
          fail(400, 'Reorder would create a circular menu structure', 'MENU_CYCLE');
        }
        seen.add(cur);
        cur = proposedParent.get(cur) || null;
      }
    }

    const ops = items.map((item) => ({
      updateOne: {
        filter: { _id: item.id, projectId: req.projectId },
        update: { $set: { parentId: item.parentId || null, order: item.order } },
      },
    }));
    await Menu.bulkWrite(ops, { session });

    const after = await Menu.find({ projectId: req.projectId }).sort({ order: 1, title: 1 }).session(session).lean();
    await writeAuditLog(req, {
      action: 'menu.reorder',
      targetType: 'Menu',
      before: existing.map((m) => ({ _id: m._id, parentId: m.parentId, order: m.order })),
      after: items,
    }, session);

    return after;
  });

  res.json({ items: updated, tree: buildFullMenuTree(updated) });
});

menusRouter.get('/:id', authorize(['menu.view', 'menu.manage']), async (req, res) => {
  assertObjectId(req.params.id, 'menu ID');
  const menu = await Menu.findOne({ _id: req.params.id, projectId: req.projectId }).lean();
  if (!menu) fail(404, 'Menu not found', 'MENU_NOT_FOUND');
  res.json(menu);
});

menusRouter.post('/', authorize('menu.manage'), async (req, res) => {
  const data = createMenuSchema.parse(req.body);

  const created = await withTransaction(async (session) => {
    if (data.parentId) {
      const parent = await Menu.findOne({ _id: data.parentId, projectId: req.projectId }).session(session).lean();
      if (!parent) fail(400, 'Parent menu not found', 'INVALID_PARENT_MENU');
    }

    const rawSlug = data.slug ? toMenuSlug(data.slug) : toMenuSlug(data.title);
    const slug = rawSlug ? rawSlug.replace(/_/g, '-') : `menu-${Date.now()}`;
    const permissionKey = data.permission
      ? data.permission
      : buildMenuPermissionKey(slug);

    const menuDoc = {
      projectId: req.projectId,
      parentId: data.parentId || null,
      slug,
      title: data.title,
      path: data.path || '',
      icon: data.icon || 'Circle',
      permission: permissionKey,
      order: data.order,
      isActive: data.isActive,
    };

    const [menu] = await Menu.create([menuDoc], { session });
    await ensureMenuPermission(req.projectId, menu, session);

    await writeAuditLog(req, {
      action: 'menu.create',
      targetType: 'Menu',
      targetId: menu._id,
      before: null,
      after: menu,
    }, session);

    return menu;
  });

  res.status(201).json(created);
});

menusRouter.put('/:id', authorize('menu.manage'), async (req, res) => {
  assertObjectId(req.params.id, 'menu ID');
  const data = updateMenuSchema.parse(req.body);

  const updated = await withTransaction(async (session) => {
    const menu = await Menu.findOne({ _id: req.params.id, projectId: req.projectId }).session(session);
    if (!menu) fail(404, 'Menu not found', 'MENU_NOT_FOUND');

    if (data.isActive === false && isProtectedSettingsMenu(menu) && !req.user?.isSuperAdmin) {
      fail(403, 'Only a super admin can disable Settings menus', 'SETTINGS_MENU_PROTECTED');
    }

    if (data.parentId !== undefined) {
      await assertNoParentCycle(req.projectId, menu._id, data.parentId, session);
    }

    const before = menu.toObject();
    if (data.slug !== undefined) {
      menu.slug = data.slug ? toMenuSlug(data.slug).replace(/_/g, '-') : menu.slug;
    }
    if (data.title !== undefined) menu.title = data.title;
    if (data.path !== undefined) menu.path = data.path;
    if (data.icon !== undefined) menu.icon = data.icon;
    if (data.parentId !== undefined) menu.parentId = data.parentId || null;
    if (data.order !== undefined) menu.order = data.order;
    if (data.isActive !== undefined) menu.isActive = data.isActive;
    if (data.permission !== undefined) {
      menu.permission = data.permission ? data.permission : buildMenuPermissionKey(menu.slug || menu.title);
    }

    await menu.save({ session });
    await ensureMenuPermission(req.projectId, menu, session);

    await writeAuditLog(req, {
      action: 'menu.update',
      targetType: 'Menu',
      targetId: menu._id,
      before,
      after: menu,
    }, session);

    return menu;
  });

  res.json(updated);
});

async function deactivateMenu(req, res) {
  assertObjectId(req.params.id, 'menu ID');

  const updated = await withTransaction(async (session) => {
    const menu = await Menu.findOne({ _id: req.params.id, projectId: req.projectId }).session(session);
    if (!menu) fail(404, 'Menu not found', 'MENU_NOT_FOUND');

    if (isProtectedSettingsMenu(menu) && !req.user?.isSuperAdmin) {
      fail(403, 'Only a super admin can disable Settings menus', 'SETTINGS_MENU_PROTECTED');
    }

    const before = menu.toObject();
    menu.isActive = false;
    await menu.save({ session });

    await writeAuditLog(req, {
      action: 'menu.deactivate',
      targetType: 'Menu',
      targetId: menu._id,
      before,
      after: menu,
    }, session);

    return menu;
  });

  res.json(updated);
}

menusRouter.patch('/:id/deactivate', authorize('menu.manage'), deactivateMenu);
menusRouter.delete('/:id', authorize('menu.manage'), deactivateMenu);

// ---------- Menu Access Matrix (Settings > Menu Access) ----------
menuAccessRouter.use(auth, resolveProject, requireProjectMembership);

menuAccessRouter.get('/', authorize(['menu.manage', 'menu.view']), async (req, res) => {
  const [menus, roles] = await Promise.all([
    Menu.find({ projectId: req.projectId }).sort({ order: 1, title: 1 }).lean(),
    Role.find({ projectId: req.projectId, isActive: true }).sort({ name: 1 }).lean(),
  ]);

  const matrix = {};
  for (const role of roles) {
    const permSet = new Set(role.permissions || []);
    matrix[String(role._id)] = {};
    for (const menu of menus) {
      matrix[String(role._id)][String(menu._id)] = menu.permission
        ? permSet.has(menu.permission)
        : true;
    }
  }

  res.json({
    menus,
    tree: buildFullMenuTree(menus),
    roles: roles.map((r) => ({
      _id: r._id,
      name: r.name,
      description: r.description || '',
      permissionsCount: (r.permissions || []).length,
    })),
    matrix,
  });
});

const matrixUpdateSchema = z.object({
  updates: z.array(z.object({
    roleId: objectIdSchema,
    menuId: objectIdSchema,
    allowed: z.boolean(),
  })).min(1, 'At least one matrix update is required'),
});

menuAccessRouter.put('/', authorize('menu.manage'), async (req, res) => {
  const { updates } = matrixUpdateSchema.parse(req.body);

  const summary = await withTransaction(async (session) => {
    const menuIds = [...new Set(updates.map((u) => u.menuId))];
    const roleIds = [...new Set(updates.map((u) => u.roleId))];

    // Operations inside one transaction must run one at a time
    const menus = await Menu.find({ _id: { $in: menuIds }, projectId: req.projectId }).session(session);
    const roles = await Role.find({ _id: { $in: roleIds }, projectId: req.projectId, isActive: true }).session(session);

    const menuMap = new Map(menus.map((m) => [String(m._id), m]));
    const roleMap = new Map(roles.map((r) => [String(r._id), r]));

    if (menuMap.size !== menuIds.length) fail(400, 'One or more menus are invalid', 'INVALID_MENU');
    if (roleMap.size !== roleIds.length) fail(400, 'One or more roles are invalid', 'INVALID_ROLE');

    // Ensure every menu's view permission exists and actor owns it
    const touchedKeys = [];
    for (const menu of menus) {
      const key = await ensureMenuPermission(req.projectId, menu, session);
      if (key) touchedKeys.push(key);
    }
    await assertPermissionsValidAndOwned(req, touchedKeys, { session, allowInactive: true });

    const beforeSnapshots = {};
    for (const role of roles) {
      beforeSnapshots[String(role._id)] = [...role.permissions];
    }

    for (const { roleId, menuId, allowed } of updates) {
      const role = roleMap.get(String(roleId));
      const menu = menuMap.get(String(menuId));
      if (!menu.permission) continue;
      const permSet = new Set(role.permissions || []);
      if (allowed) {
        permSet.add(menu.permission);
      } else {
        permSet.delete(menu.permission);
      }
      role.permissions = [...permSet];
    }

    const afterSnapshots = {};
    for (const role of roles) {
      await role.save({ session });
      afterSnapshots[String(role._id)] = [...role.permissions];
    }

    await writeAuditLog(req, {
      action: 'menu_access.matrix_update',
      targetType: 'Role',
      before: beforeSnapshots,
      after: afterSnapshots,
      meta: { updatesCount: updates.length },
    }, session);

    return { updatedRoles: roles.length, updatesCount: updates.length };
  });

  res.json(summary);
});

const userOverrideSchema = z.object({
  userId: objectIdSchema,
  menuId: objectIdSchema,
  mode: z.enum(['allow', 'deny', 'inherit']),
  expiresAt: z.union([z.coerce.date(), z.null()]).optional().default(null),
});

menuAccessRouter.put('/user-override', authorize('menu.manage'), async (req, res) => {
  const { userId, menuId, mode, expiresAt } = userOverrideSchema.parse(req.body);
  assertNotSelfAccessChange(req, userId);
  await assertUserInScope(req, userId);

  const saved = await withTransaction(async (session) => {
    const targetUser = await User.findById(userId).select('-passwordHash').session(session);
    const menu = await Menu.findOne({ _id: menuId, projectId: req.projectId }).session(session);
    assertCanModifyUser(req, targetUser);
    if (!menu) fail(404, 'Menu not found', 'MENU_NOT_FOUND');

    const permKey = await ensureMenuPermission(req.projectId, menu, session);
    if (!permKey) fail(400, 'This menu has no view permission to override', 'NO_MENU_PERMISSION');

    await assertPermissionsValidAndOwned(req, [permKey], { session, allowInactive: true });

    const filter = { userId: targetUser._id, projectId: req.projectId };
    const before = await Membership.findOne(filter).session(session).lean();

    const nextAllow = (before?.allow || []).filter((a) => a.key !== permKey);
    const nextDeny = (before?.deny || []).filter((k) => k !== permKey);

    if (mode === 'allow') {
      nextAllow.push({ key: permKey, expiresAt: expiresAt || null });
    } else if (mode === 'deny') {
      nextDeny.push(permKey);
    }

    const membership = await Membership.findOneAndUpdate(
      filter,
      {
        $set: {
          allow: nextAllow,
          deny: nextDeny,
          isActive: before ? before.isActive : true,
        },
        $setOnInsert: {
          userId: targetUser._id,
          projectId: req.projectId,
          roleIds: [],
        },
      },
      { upsert: true, returnDocument: 'after', session },
    );

    await writeAuditLog(req, {
      action: 'menu_access.user_override',
      targetType: 'Membership',
      targetId: targetUser._id,
      before,
      after: { menuId: menu._id, permission: permKey, mode, expiresAt },
    }, session);

    return { membership, permission: permKey, mode };
  });

  res.json(saved);
});
