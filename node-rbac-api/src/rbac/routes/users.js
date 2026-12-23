import { Router } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { User, Role, Membership } from '../../models.js';
import { auth, authorize, requireProjectMembership, resolveProject } from '../../auth.js';
import { getEffectiveAccess } from '../../permissions.js';
import { getVisibleMenusForUser } from '../menus.js';
import {
  assertCanManageAccount,
  assertCanModifyUser,
  assertNotLastActiveSuperAdmin,
  assertNotSelfAccessChange,
  assertPermissionsValidAndOwned,
  assertUserInScope,
  revokeUserSessions,
} from '../guards.js';
import { withTransaction, writeAuditLog } from '../transactions.js';
import {
  assertObjectId,
  emailSchema,
  escapeRegex,
  formatPaginated,
  objectIdSchema,
  parsePagination,
  passwordSchema,
} from '../validation.js';
import { fail } from '../../errors.js';

export const usersRouter = Router();

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: emailSchema,
  password: passwordSchema,
  isSuperAdmin: z.boolean().optional().default(false),
  roleIds: z.array(objectIdSchema).optional().default([]),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: emailSchema.optional(),
  isSuperAdmin: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

const resetPasswordSchema = z.object({
  newPassword: passwordSchema,
});

const accessSchema = z.object({
  roleIds: z.array(objectIdSchema).default([]),
  allow: z.array(z.object({
    key: z.string().trim().toLowerCase().min(3),
    expiresAt: z.union([z.coerce.date(), z.null()]).optional().default(null),
  })).default([]),
  deny: z.array(z.string().trim().toLowerCase().min(3)).default([]),
  isActive: z.boolean().optional().default(true),
});

usersRouter.use(auth, resolveProject, requireProjectMembership);

usersRouter.get('/', authorize(['user.view', 'user.manage', 'menu.manage']), async (req, res) => {
  const { page, limit, skip, search, includeInactive, isActive } = parsePagination(req.query);
  const filter = {};
  if (!req.user?.isSuperAdmin) {
    filter._id = { $in: await Membership.find({ projectId: req.projectId }).distinct('userId') };
  }
  if (typeof isActive === 'boolean') {
    filter.isActive = isActive;
  } else if (!includeInactive) {
    filter.isActive = true;
  }
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('-passwordHash')
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  const userIds = users.map((u) => u._id);
  const memberships = await Membership.find({
    userId: { $in: userIds },
    projectId: req.projectId,
  })
    .populate('roleIds', 'name isActive')
    .lean();
  const membershipMap = new Map(memberships.map((m) => [String(m.userId), m]));

  const items = users.map((u) => {
    const m = membershipMap.get(String(u._id));
    return {
      ...u,
      membership: m
        ? {
          _id: m._id,
          isActive: m.isActive,
          roles: (m.roleIds || []).filter(Boolean).map((r) => ({ _id: r._id, name: r.name, isActive: r.isActive })),
          allowCount: (m.allow || []).length,
          denyCount: (m.deny || []).length,
        }
        : null,
    };
  });

  res.json(formatPaginated(items, total, page, limit));
});

usersRouter.get('/:id', authorize(['user.view', 'user.manage']), async (req, res) => {
  assertObjectId(req.params.id, 'user ID');
  await assertUserInScope(req, req.params.id);
  const user = await User.findById(req.params.id).select('-passwordHash').lean();
  if (!user) fail(404, 'User not found', 'USER_NOT_FOUND');

  const access = await getEffectiveAccess(user._id, req.projectId);
  res.json({ ...user, access });
});

usersRouter.post('/', authorize('user.manage'), async (req, res) => {
  const data = createUserSchema.parse(req.body);
  if (data.isSuperAdmin && !req.user?.isSuperAdmin) {
    fail(403, 'Only a super admin can grant super admin status', 'SUPER_ADMIN_REQUIRED');
  }

  const rounds = req.app.locals.config?.bcryptRounds || 12;
  const passwordHash = await bcrypt.hash(data.password, rounds);

  const created = await withTransaction(async (session) => {
    const uniqueRoleIds = [...new Set(data.roleIds)];
    if (uniqueRoleIds.length) {
      const roles = await Role.find({
        _id: { $in: uniqueRoleIds },
        projectId: req.projectId,
        isActive: true,
      }).session(session);
      if (roles.length !== uniqueRoleIds.length) {
        fail(400, 'One or more roles are invalid or inactive', 'INVALID_ROLE');
      }
      await assertPermissionsValidAndOwned(req, roles.flatMap((r) => r.permissions), { session });
    }

    const [user] = await User.create([{
      name: data.name,
      email: data.email,
      passwordHash,
      isSuperAdmin: data.isSuperAdmin,
    }], { session });

    await Membership.create([{
      userId: user._id,
      projectId: req.projectId,
      roleIds: uniqueRoleIds,
      allow: [],
      deny: [],
      isActive: true,
    }], { session });

    await writeAuditLog(req, {
      action: 'user.create',
      targetType: 'User',
      targetId: user._id,
      before: null,
      after: { name: user.name, email: user.email, isSuperAdmin: user.isSuperAdmin, roleIds: uniqueRoleIds },
    }, session);

    return user.toJSON();
  });

  res.status(201).json(created);
});

usersRouter.put('/:id', authorize('user.manage'), async (req, res) => {
  assertObjectId(req.params.id, 'user ID');
  const data = updateUserSchema.parse(req.body);

  if (data.isSuperAdmin !== undefined && !req.user?.isSuperAdmin) {
    fail(403, 'Only a super admin can change super admin status', 'SUPER_ADMIN_REQUIRED');
  }

  const updated = await withTransaction(async (session) => {
    const user = await User.findById(req.params.id).session(session);
    await assertCanManageAccount(req, user);
    await assertNotLastActiveSuperAdmin(user, {
      nextIsActive: data.isActive,
      nextIsSuperAdmin: data.isSuperAdmin,
      session,
    });

    const before = user.toObject();
    user.set(data);
    await user.save({ session });

    if (data.isActive === false) {
      await revokeUserSessions(user._id, session);
    }

    await writeAuditLog(req, {
      action: 'user.update',
      targetType: 'User',
      targetId: user._id,
      before,
      after: user,
    }, session);

    return user.toJSON();
  });

  res.json(updated);
});

async function deactivateUser(req, res) {
  assertObjectId(req.params.id, 'user ID');

  const updated = await withTransaction(async (session) => {
    const user = await User.findById(req.params.id).session(session);
    await assertCanManageAccount(req, user);
    await assertNotLastActiveSuperAdmin(user, { nextIsActive: false, session });

    const before = user.toObject();
    user.isActive = false;
    await user.save({ session });
    await revokeUserSessions(user._id, session);

    await writeAuditLog(req, {
      action: 'user.deactivate',
      targetType: 'User',
      targetId: user._id,
      before,
      after: user,
    }, session);

    return user.toJSON();
  });

  res.json(updated);
}

usersRouter.patch('/:id/deactivate', authorize('user.manage'), deactivateUser);
usersRouter.delete('/:id', authorize('user.manage'), deactivateUser);

usersRouter.post('/:id/reset-password', authorize(['user.reset_password', 'user.manage']), async (req, res) => {
  assertObjectId(req.params.id, 'user ID');
  const { newPassword } = resetPasswordSchema.parse(req.body);

  const targetUser = await User.findById(req.params.id).select('-passwordHash');
  await assertCanManageAccount(req, targetUser);

  const rounds = req.app.locals.config?.bcryptRounds || 12;
  const passwordHash = await bcrypt.hash(newPassword, rounds);

  await withTransaction(async (session) => {
    await User.updateOne(
      { _id: targetUser._id },
      { $set: { passwordHash, passwordChangedAt: new Date() } },
      { session },
    );
    await revokeUserSessions(targetUser._id, session);
    await writeAuditLog(req, {
      action: 'user.reset_password',
      targetType: 'User',
      targetId: targetUser._id,
      before: null,
      after: { sessionsRevoked: true },
    }, session);
  });

  res.json({ message: 'Password reset and all active sessions revoked.' });
});

usersRouter.get('/:id/access', authorize(['user.view', 'user.manage']), async (req, res) => {
  assertObjectId(req.params.id, 'user ID');
  await assertUserInScope(req, req.params.id);
  const user = await User.findById(req.params.id).select('-passwordHash').lean();
  if (!user) fail(404, 'User not found', 'USER_NOT_FOUND');

  const [membership, effective] = await Promise.all([
    Membership.findOne({ userId: user._id, projectId: req.projectId }).lean(),
    getEffectiveAccess(user._id, req.projectId),
  ]);

  res.json({
    user,
    membership: membership || {
      userId: user._id,
      projectId: req.projectId,
      roleIds: [],
      allow: [],
      deny: [],
      isActive: false,
    },
    effective,
  });
});

usersRouter.put('/:id/access', authorize('user.manage'), async (req, res) => {
  assertObjectId(req.params.id, 'user ID');
  const data = accessSchema.parse(req.body);
  assertNotSelfAccessChange(req, req.params.id);
  await assertUserInScope(req, req.params.id);

  const uniqueRoleIds = [...new Set(data.roleIds)];
  const uniqueDeny = [...new Set(data.deny)];

  // Deduplicate allow entries keeping latest expiry per key
  const allowMap = new Map();
  for (const entry of data.allow) {
    allowMap.set(entry.key, entry.expiresAt || null);
  }
  const normalizedAllow = [...allowMap.entries()].map(([key, expiresAt]) => ({ key, expiresAt }));

  const result = await withTransaction(async (session) => {
    const targetUser = await User.findById(req.params.id).select('-passwordHash').session(session);
    assertCanModifyUser(req, targetUser);

    const filter = { userId: targetUser._id, projectId: req.projectId };
    const before = await Membership.findOne(filter).session(session).lean();

    const newRoles = uniqueRoleIds.length
      ? await Role.find({ _id: { $in: uniqueRoleIds }, projectId: req.projectId, isActive: true }).session(session)
      : [];
    if (newRoles.length !== uniqueRoleIds.length) {
      fail(400, 'One or more roles are invalid or inactive', 'INVALID_ROLE');
    }

    const oldRoles = before?.roleIds?.length
      ? await Role.find({ _id: { $in: before.roleIds }, projectId: req.projectId }).session(session)
      : [];

    // Validate new keys exist & are active; actor must own all affected permissions
    await assertPermissionsValidAndOwned(req, [
      ...newRoles.flatMap((r) => r.permissions),
      ...normalizedAllow.map((a) => a.key),
      ...uniqueDeny,
    ], { session, allowInactive: false });

    await assertPermissionsValidAndOwned(req, [
      ...oldRoles.flatMap((r) => r.permissions),
      ...(before?.allow || []).map((a) => a.key),
      ...(before?.deny || []),
    ], { session, allowInactive: true });

    const payload = {
      roleIds: uniqueRoleIds,
      allow: normalizedAllow,
      deny: uniqueDeny,
      isActive: data.isActive,
    };

    const saved = await Membership.findOneAndUpdate(
      filter,
      { $set: payload, $setOnInsert: filter },
      { upsert: true, returnDocument: 'after', session },
    );

    await writeAuditLog(req, {
      action: 'access.update',
      targetType: 'Membership',
      targetId: targetUser._id,
      before,
      after: saved,
    }, session);

    return saved;
  });

  const effective = await getEffectiveAccess(req.params.id, req.projectId);
  res.json({ membership: result, effective });
});

// Preview: "view sidebar as this user"
usersRouter.get('/:id/menu-preview', authorize(['menu.manage', 'user.view', 'user.manage']), async (req, res) => {
  assertObjectId(req.params.id, 'user ID');
  await assertUserInScope(req, req.params.id);
  const user = await User.findById(req.params.id).select('-passwordHash').lean();
  if (!user) fail(404, 'User not found', 'USER_NOT_FOUND');

  const access = await getEffectiveAccess(user._id, req.projectId);
  const menus = await getVisibleMenusForUser(user._id, req.projectId, {
    isSuperAdmin: user.isSuperAdmin,
    perms: new Set(access.effective),
  });

  res.json({
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      isSuperAdmin: user.isSuperAdmin,
      isActive: user.isActive,
    },
    roles: access.roles,
    menus,
    deny: access.deny,
    allow: access.allow,
  });
});
