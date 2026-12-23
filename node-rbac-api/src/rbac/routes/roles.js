import { Router } from 'express';
import { z } from 'zod';
import { Role } from '../../models.js';
import { auth, authorize, requireProjectMembership, resolveProject } from '../../auth.js';
import { assertPermissionsValidAndOwned } from '../guards.js';
import { withTransaction, writeAuditLog } from '../transactions.js';
import {
  assertObjectId,
  escapeRegex,
  formatPaginated,
  parsePagination,
} from '../validation.js';
import { fail } from '../../errors.js';

export const rolesRouter = Router();

const createRoleSchema = z.object({
  name: z.string().trim().min(2, 'Role name must be at least 2 characters').max(80),
  description: z.string().trim().max(300).optional().default(''),
  permissions: z.array(z.string().trim().toLowerCase()).default([]),
});

const updateRoleSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).optional(),
  permissions: z.array(z.string().trim().toLowerCase()).optional(),
  isActive: z.boolean().optional(),
});

rolesRouter.use(auth, resolveProject, requireProjectMembership);

rolesRouter.get('/', authorize(['role.view', 'role.manage', 'user.view', 'user.manage', 'menu.manage']), async (req, res) => {
  const { page, limit, skip, search, includeInactive, isActive } = parsePagination(req.query);
  const filter = { projectId: req.projectId };
  if (typeof isActive === 'boolean') {
    filter.isActive = isActive;
  } else if (!includeInactive) {
    filter.isActive = true;
  }
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { description: rx }];
  }

  const [items, total] = await Promise.all([
    Role.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Role.countDocuments(filter),
  ]);

  res.json(formatPaginated(items, total, page, limit));
});

rolesRouter.get('/:id', authorize(['role.view', 'role.manage']), async (req, res) => {
  assertObjectId(req.params.id, 'role ID');
  const role = await Role.findOne({ _id: req.params.id, projectId: req.projectId }).lean();
  if (!role) fail(404, 'Role not found', 'ROLE_NOT_FOUND');
  res.json(role);
});

rolesRouter.post('/', authorize('role.manage'), async (req, res) => {
  const data = createRoleSchema.parse(req.body);
  const uniquePerms = [...new Set(data.permissions)];

  const created = await withTransaction(async (session) => {
    await assertPermissionsValidAndOwned(req, uniquePerms, { session });
    const [role] = await Role.create([{
      ...data,
      permissions: uniquePerms,
      projectId: req.projectId,
    }], { session });
    await writeAuditLog(req, {
      action: 'role.create',
      targetType: 'Role',
      targetId: role._id,
      before: null,
      after: role,
    }, session);
    return role;
  });

  res.status(201).json(created);
});

rolesRouter.put('/:id', authorize('role.manage'), async (req, res) => {
  assertObjectId(req.params.id, 'role ID');
  const data = updateRoleSchema.parse(req.body);

  const updated = await withTransaction(async (session) => {
    const role = await Role.findOne({ _id: req.params.id, projectId: req.projectId }).session(session);
    if (!role) fail(404, 'Role not found', 'ROLE_NOT_FOUND');
    const before = role.toObject();

    const nextPerms = data.permissions !== undefined
      ? [...new Set(data.permissions)]
      : before.permissions;

    // Actor must own every permission being added or removed
    await assertPermissionsValidAndOwned(req, [...before.permissions, ...nextPerms], {
      session,
      allowInactive: true,
    });
    if (data.permissions !== undefined) {
      await assertPermissionsValidAndOwned(req, nextPerms, { session, allowInactive: false });
    }

    role.set({ ...data, permissions: nextPerms });
    await role.save({ session });
    await writeAuditLog(req, {
      action: 'role.update',
      targetType: 'Role',
      targetId: role._id,
      before,
      after: role,
    }, session);
    return role;
  });

  res.json(updated);
});

async function deactivateRole(req, res) {
  assertObjectId(req.params.id, 'role ID');

  const updated = await withTransaction(async (session) => {
    const role = await Role.findOne({ _id: req.params.id, projectId: req.projectId }).session(session);
    if (!role) fail(404, 'Role not found', 'ROLE_NOT_FOUND');
    await assertPermissionsValidAndOwned(req, role.permissions, { session, allowInactive: true });
    const before = role.toObject();
    role.isActive = false;
    await role.save({ session });
    await writeAuditLog(req, {
      action: 'role.deactivate',
      targetType: 'Role',
      targetId: role._id,
      before,
      after: role,
    }, session);
    return role;
  });

  res.json(updated);
}

rolesRouter.patch('/:id/deactivate', authorize('role.manage'), deactivateRole);
rolesRouter.delete('/:id', authorize('role.manage'), deactivateRole);
