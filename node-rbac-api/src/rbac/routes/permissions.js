import { Router } from 'express';
import { z } from 'zod';
import { Permission } from '../../models.js';
import { auth, authorize, requireProjectMembership, resolveProject } from '../../auth.js';
import { assertPermissionsValidAndOwned } from '../guards.js';
import { withTransaction, writeAuditLog } from '../transactions.js';
import {
  assertObjectId,
  escapeRegex,
  formatPaginated,
  parsePagination,
  permissionKeySchema,
} from '../validation.js';
import { fail } from '../../errors.js';

export const permissionsRouter = Router();

// The form sends an empty string when the field is left blank
const moduleSchema = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().trim().toLowerCase().min(2).max(50).optional(),
);

const createPermissionSchema = z.object({
  key: permissionKeySchema,
  module: moduleSchema,
  label: z.string().trim().max(120).optional().default(''),
  description: z.string().trim().max(300).optional().default(''),
});

const updatePermissionSchema = z.object({
  label: z.string().trim().max(120).optional(),
  description: z.string().trim().max(300).optional(),
  module: moduleSchema,
  isActive: z.boolean().optional(),
});

permissionsRouter.use(auth, resolveProject, requireProjectMembership);

permissionsRouter.get('/', authorize(['permission.view', 'permission.manage', 'role.manage', 'role.view']), async (req, res) => {
  const { page, limit, skip, search, includeInactive, isActive } = parsePagination(req.query);
  const filter = { projectId: req.projectId };
  if (typeof isActive === 'boolean') {
    filter.isActive = isActive;
  } else if (!includeInactive) {
    filter.isActive = true;
  }
  const moduleFilter = String(req.query.module || '').trim().toLowerCase();
  if (moduleFilter) filter.module = moduleFilter;

  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ key: rx }, { module: rx }, { label: rx }, { description: rx }];
  }

  const [items, total, modules] = await Promise.all([
    Permission.find(filter).sort({ module: 1, key: 1 }).skip(skip).limit(limit).lean(),
    Permission.countDocuments(filter),
    Permission.distinct('module', { projectId: req.projectId }),
  ]);

  res.json({
    ...formatPaginated(items, total, page, limit),
    modules: modules.sort(),
  });
});

permissionsRouter.get('/all', authorize(['permission.view', 'permission.manage', 'role.view', 'role.manage', 'user.manage', 'menu.manage']), async (req, res) => {
  const includeInactive = req.query.includeInactive === 'true';
  const filter = { projectId: req.projectId };
  if (!includeInactive) filter.isActive = true;
  const items = await Permission.find(filter).sort({ module: 1, key: 1 }).lean();
  res.json({ items });
});

permissionsRouter.get('/:id', authorize(['permission.view', 'permission.manage']), async (req, res) => {
  assertObjectId(req.params.id, 'permission ID');
  const perm = await Permission.findOne({ _id: req.params.id, projectId: req.projectId }).lean();
  if (!perm) fail(404, 'Permission not found', 'PERMISSION_NOT_FOUND');
  res.json(perm);
});

permissionsRouter.post('/', authorize('permission.manage'), async (req, res) => {
  const data = createPermissionSchema.parse(req.body);
  const moduleName = data.module || data.key.split('.')[0];

  if (!req.user?.isSuperAdmin) {
    fail(403, 'Only a super admin can create new permissions', 'SUPER_ADMIN_REQUIRED');
  }

  const created = await withTransaction(async (session) => {
    const [perm] = await Permission.create([{
      ...data,
      module: moduleName,
      projectId: req.projectId,
    }], { session });
    await writeAuditLog(req, {
      action: 'permission.create',
      targetType: 'Permission',
      targetId: perm._id,
      before: null,
      after: perm,
    }, session);
    return perm;
  });

  res.status(201).json(created);
});

permissionsRouter.put('/:id', authorize('permission.manage'), async (req, res) => {
  assertObjectId(req.params.id, 'permission ID');
  const data = updatePermissionSchema.parse(req.body);

  const updated = await withTransaction(async (session) => {
    const perm = await Permission.findOne({ _id: req.params.id, projectId: req.projectId }).session(session);
    if (!perm) fail(404, 'Permission not found', 'PERMISSION_NOT_FOUND');
    await assertPermissionsValidAndOwned(req, [perm.key], { session, allowInactive: true });
    const before = perm.toObject();
    perm.set(data);
    await perm.save({ session });
    await writeAuditLog(req, {
      action: 'permission.update',
      targetType: 'Permission',
      targetId: perm._id,
      before,
      after: perm,
    }, session);
    return perm;
  });

  res.json(updated);
});

async function deactivatePermission(req, res) {
  assertObjectId(req.params.id, 'permission ID');

  const updated = await withTransaction(async (session) => {
    const perm = await Permission.findOne({ _id: req.params.id, projectId: req.projectId }).session(session);
    if (!perm) fail(404, 'Permission not found', 'PERMISSION_NOT_FOUND');
    await assertPermissionsValidAndOwned(req, [perm.key], { session, allowInactive: true });
    if (perm.isSystem && !req.user?.isSuperAdmin) {
      fail(403, 'Only a super admin can deactivate system permissions', 'SYSTEM_PERMISSION_PROTECTED');
    }
    const before = perm.toObject();
    perm.isActive = false;
    await perm.save({ session });
    await writeAuditLog(req, {
      action: 'permission.deactivate',
      targetType: 'Permission',
      targetId: perm._id,
      before,
      after: perm,
    }, session);
    return perm;
  });

  res.json(updated);
}

permissionsRouter.patch('/:id/deactivate', authorize('permission.manage'), deactivatePermission);
permissionsRouter.delete('/:id', authorize('permission.manage'), deactivatePermission);
