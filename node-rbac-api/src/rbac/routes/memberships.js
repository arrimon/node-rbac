import { Router } from 'express';
import { z } from 'zod';
import { Membership, Role, User } from '../../models.js';
import { auth, authorize, requireProjectMembership, resolveProject } from '../../auth.js';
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
  parsePagination,
} from '../validation.js';
import { fail } from '../../errors.js';

export const membershipsRouter = Router();

const upsertMembershipSchema = z.object({
  userId: objectIdSchema,
  roleIds: z.array(objectIdSchema).default([]),
  allow: z.array(z.object({
    key: z.string().trim().toLowerCase().min(3),
    expiresAt: z.union([z.coerce.date(), z.null()]).optional().default(null),
  })).default([]),
  deny: z.array(z.string().trim().toLowerCase().min(3)).default([]),
  isActive: z.boolean().optional().default(true),
});

const updateMembershipSchema = upsertMembershipSchema.omit({ userId: true }).partial();

membershipsRouter.use(auth, resolveProject, requireProjectMembership);

membershipsRouter.get('/', authorize(['user.view', 'user.manage']), async (req, res) => {
  const { page, limit, skip, search, includeInactive, isActive } = parsePagination(req.query);
  const filter = { projectId: req.projectId };
  if (typeof isActive === 'boolean') {
    filter.isActive = isActive;
  } else if (!includeInactive) {
    filter.isActive = true;
  }

  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    const matchingUserIds = await User.find({ $or: [{ name: rx }, { email: rx }] }).distinct('_id');
    filter.userId = { $in: matchingUserIds };
  }

  const [items, total] = await Promise.all([
    Membership.find(filter)
      .populate('userId', 'name email isSuperAdmin isActive')
      .populate('roleIds', 'name description isActive')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Membership.countDocuments(filter),
  ]);

  res.json(formatPaginated(items, total, page, limit));
});

membershipsRouter.get('/:id', authorize(['user.view', 'user.manage']), async (req, res) => {
  assertObjectId(req.params.id, 'membership ID');
  const doc = await Membership.findOne({ _id: req.params.id, projectId: req.projectId })
    .populate('userId', 'name email isSuperAdmin isActive')
    .populate('roleIds', 'name description isActive permissions')
    .lean();
  if (!doc) fail(404, 'Membership not found', 'MEMBERSHIP_NOT_FOUND');
  res.json(doc);
});

membershipsRouter.post('/', authorize('user.manage'), async (req, res) => {
  const data = upsertMembershipSchema.parse(req.body);
  assertNotSelfAccessChange(req, data.userId);
  await assertUserInScope(req, data.userId);

  const saved = await withTransaction(async (session) => {
    const targetUser = await User.findById(data.userId).select('-passwordHash').session(session);
    assertCanModifyUser(req, targetUser);

    const uniqueRoleIds = [...new Set(data.roleIds)];
    const roles = uniqueRoleIds.length
      ? await Role.find({ _id: { $in: uniqueRoleIds }, projectId: req.projectId, isActive: true }).session(session)
      : [];
    if (roles.length !== uniqueRoleIds.length) {
      fail(400, 'One or more roles are invalid or inactive', 'INVALID_ROLE');
    }

    const before = await Membership.findOne({ userId: data.userId, projectId: req.projectId }).session(session).lean();
    const oldRoles = before?.roleIds?.length
      ? await Role.find({ _id: { $in: before.roleIds }, projectId: req.projectId }).session(session)
      : [];

    await assertPermissionsValidAndOwned(req, [
      ...roles.flatMap((r) => r.permissions),
      ...data.allow.map((a) => a.key),
      ...data.deny,
    ], { session, allowInactive: false });

    await assertPermissionsValidAndOwned(req, [
      ...oldRoles.flatMap((r) => r.permissions),
      ...(before?.allow || []).map((a) => a.key),
      ...(before?.deny || []),
    ], { session, allowInactive: true });

    const membership = await Membership.findOneAndUpdate(
      { userId: data.userId, projectId: req.projectId },
      { $set: { roleIds: uniqueRoleIds, allow: data.allow, deny: [...new Set(data.deny)], isActive: data.isActive } },
      { upsert: true, returnDocument: 'after', session },
    );

    await writeAuditLog(req, {
      action: before ? 'membership.update' : 'membership.create',
      targetType: 'Membership',
      targetId: membership._id,
      before,
      after: membership,
    }, session);

    return membership;
  });

  res.status(201).json(saved);
});

membershipsRouter.put('/:id', authorize('user.manage'), async (req, res) => {
  assertObjectId(req.params.id, 'membership ID');
  const data = updateMembershipSchema.parse(req.body);

  const updated = await withTransaction(async (session) => {
    const membership = await Membership.findOne({ _id: req.params.id, projectId: req.projectId }).session(session);
    if (!membership) fail(404, 'Membership not found', 'MEMBERSHIP_NOT_FOUND');
    assertNotSelfAccessChange(req, membership.userId);

    const targetUser = await User.findById(membership.userId).select('-passwordHash').session(session);
    assertCanModifyUser(req, targetUser);

    const before = membership.toObject();
    const nextRoleIds = data.roleIds !== undefined ? [...new Set(data.roleIds)] : before.roleIds.map(String);
    const nextAllow = data.allow !== undefined ? data.allow : before.allow;
    const nextDeny = data.deny !== undefined ? [...new Set(data.deny)] : before.deny;

    const newRoles = nextRoleIds.length
      ? await Role.find({ _id: { $in: nextRoleIds }, projectId: req.projectId, isActive: true }).session(session)
      : [];
    if (data.roleIds !== undefined && newRoles.length !== nextRoleIds.length) {
      fail(400, 'One or more roles are invalid or inactive', 'INVALID_ROLE');
    }
    const oldRoles = before.roleIds?.length
      ? await Role.find({ _id: { $in: before.roleIds }, projectId: req.projectId }).session(session)
      : [];

    await assertPermissionsValidAndOwned(req, [
      ...newRoles.flatMap((r) => r.permissions),
      ...nextAllow.map((a) => a.key),
      ...nextDeny,
    ], { session, allowInactive: false });

    await assertPermissionsValidAndOwned(req, [
      ...oldRoles.flatMap((r) => r.permissions),
      ...(before.allow || []).map((a) => a.key),
      ...(before.deny || []),
    ], { session, allowInactive: true });

    membership.set({
      roleIds: nextRoleIds,
      allow: nextAllow,
      deny: nextDeny,
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
    });
    await membership.save({ session });

    await writeAuditLog(req, {
      action: 'membership.update',
      targetType: 'Membership',
      targetId: membership._id,
      before,
      after: membership,
    }, session);

    return membership;
  });

  res.json(updated);
});

async function deactivateMembership(req, res) {
  assertObjectId(req.params.id, 'membership ID');

  const updated = await withTransaction(async (session) => {
    const membership = await Membership.findOne({ _id: req.params.id, projectId: req.projectId }).session(session);
    if (!membership) fail(404, 'Membership not found', 'MEMBERSHIP_NOT_FOUND');
    assertNotSelfAccessChange(req, membership.userId);

    const targetUser = await User.findById(membership.userId).select('-passwordHash').session(session);
    assertCanModifyUser(req, targetUser);

    const oldRoles = membership.roleIds?.length
      ? await Role.find({ _id: { $in: membership.roleIds }, projectId: req.projectId }).session(session)
      : [];
    await assertPermissionsValidAndOwned(req, [
      ...oldRoles.flatMap((r) => r.permissions),
      ...(membership.allow || []).map((a) => a.key),
      ...(membership.deny || []),
    ], { session, allowInactive: true });

    const before = membership.toObject();
    membership.isActive = false;
    await membership.save({ session });

    await writeAuditLog(req, {
      action: 'membership.deactivate',
      targetType: 'Membership',
      targetId: membership._id,
      before,
      after: membership,
    }, session);

    return membership;
  });

  res.json(updated);
}

membershipsRouter.patch('/:id/deactivate', authorize('user.manage'), deactivateMembership);
membershipsRouter.delete('/:id', authorize('user.manage'), deactivateMembership);
