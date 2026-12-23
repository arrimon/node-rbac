import { Router } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import {
  User,
  Project,
  Membership,
  Role,
  Permission,
  Menu,
  Session,
  AuditLog,
} from '../../models.js';
import { auth, resolveProject } from '../../auth.js';
import { getEffectiveAccess, getPermissions } from '../../permissions.js';
import { getVisibleMenusForUser } from '../menus.js';
import { withTransaction, writeAuditLog } from '../transactions.js';
import { revokeUserSessions } from '../guards.js';
import { passwordSchema } from '../validation.js';
import { fail } from '../../errors.js';

export const meRouter = Router();

async function listMyProjects(user) {
  if (user.isSuperAdmin) {
    return Project.find({ isActive: true })
      .select('key name description isActive')
      .sort({ name: 1 })
      .lean();
  }
  const memberships = await Membership.find({ userId: user._id, isActive: true })
    .distinct('projectId');
  return Project.find({ _id: { $in: memberships }, isActive: true })
    .select('key name description isActive')
    .sort({ name: 1 })
    .lean();
}

meRouter.get('/me', auth, resolveProject, async (req, res) => {
  const [projects, access] = await Promise.all([
    listMyProjects(req.user),
    getEffectiveAccess(req.userId, req.projectId),
  ]);

  const permsSet = new Set(access.effective);
  const menus = await getVisibleMenusForUser(req.userId, req.projectId, {
    isSuperAdmin: req.user.isSuperAdmin,
    perms: permsSet,
  });

  res.json({
    user: {
      _id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      isSuperAdmin: Boolean(req.user.isSuperAdmin),
      isActive: Boolean(req.user.isActive),
      lastLoginAt: req.user.lastLoginAt || null,
    },
    project: {
      _id: req.project._id,
      key: req.project.key,
      name: req.project.name,
      description: req.project.description || '',
    },
    projects,
    roles: access.roles,
    permissions: access.effective,
    menus,
  });
});

meRouter.get('/me/menus', auth, resolveProject, async (req, res) => {
  const [access] = await Promise.all([
    getEffectiveAccess(req.userId, req.projectId),
  ]);
  const permsSet = new Set(access.effective);
  const menus = await getVisibleMenusForUser(req.userId, req.projectId, {
    isSuperAdmin: req.user.isSuperAdmin,
    perms: permsSet,
  });

  res.json({
    menus,
    permissions: access.effective,
    roles: access.roles,
    project: {
      _id: req.project._id,
      key: req.project.key,
      name: req.project.name,
    },
  });
});

meRouter.get('/me/dashboard', auth, resolveProject, async (req, res) => {
  const perms = await getPermissions(req.userId, req.projectId);
  const isSuper = Boolean(req.user.isSuperAdmin);
  const stats = {};
  const tasks = [];
  // Non-super-admins only get counts for their own project
  const memberIds = isSuper
    ? null
    : await Membership.find({ projectId: req.projectId }).distinct('userId');

  if (isSuper || perms.has('user.view') || perms.has('user.manage')) {
    tasks.push(
      User.countDocuments({ isActive: true, ...(memberIds && { _id: { $in: memberIds } }) }).then((count) => { stats.activeUsers = count; }),
    );
  }
  if (isSuper || perms.has('role.view') || perms.has('role.manage')) {
    tasks.push(
      Role.countDocuments({ projectId: req.projectId, isActive: true }).then((count) => { stats.activeRoles = count; }),
    );
  }
  if (isSuper || perms.has('permission.view') || perms.has('permission.manage')) {
    tasks.push(
      Permission.countDocuments({ projectId: req.projectId, isActive: true }).then((count) => { stats.activePermissions = count; }),
    );
  }
  if (isSuper || perms.has('menu.view') || perms.has('menu.manage')) {
    tasks.push(
      Menu.countDocuments({ projectId: req.projectId, isActive: true }).then((count) => { stats.activeMenus = count; }),
    );
  }
  if (isSuper || perms.has('project.view') || perms.has('project.manage')) {
    tasks.push(
      Project.countDocuments({ isActive: true }).then((count) => { stats.activeProjects = count; }),
    );
  }
  if (isSuper || perms.has('user.manage')) {
    tasks.push(
      Session.countDocuments({ expiresAt: { $gt: new Date() }, ...(memberIds && { userId: { $in: memberIds } }) }).then((count) => { stats.activeSessions = count; }),
    );
  }

  let recentActivity = null;
  if (isSuper || perms.has('audit.view')) {
    tasks.push(
      AuditLog.find({ projectId: req.projectId })
        .sort({ createdAt: -1 })
        .limit(8)
        .populate('actorId', 'name email')
        .lean()
        .then((logs) => {
          recentActivity = logs.map((l) => ({
            _id: l._id,
            action: l.action,
            targetType: l.targetType || '',
            targetId: l.targetId || null,
            actor: l.actorId ? { name: l.actorId.name, email: l.actorId.email } : null,
            createdAt: l.createdAt,
          }));
        }),
    );
  }

  await Promise.all(tasks);

  res.json({
    stats,
    recentActivity,
  });
});

meRouter.post('/me/password', auth, async (req, res) => {
  const { currentPassword, newPassword } = z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordSchema,
  }).parse(req.body);

  if (currentPassword === newPassword) {
    fail(400, 'New password must be different from current password', 'SAME_PASSWORD');
  }

  const user = await User.findById(req.userId).select('+passwordHash');
  if (!user?.isActive || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    fail(400, 'Current password is incorrect', 'INVALID_CURRENT_PASSWORD');
  }

  const rounds = req.app.locals.config?.bcryptRounds || 12;
  const passwordHash = await bcrypt.hash(newPassword, rounds);

  await withTransaction(async (session) => {
    await User.updateOne(
      { _id: user._id },
      { $set: { passwordHash, passwordChangedAt: new Date() } },
      { session },
    );
    await revokeUserSessions(user._id, session);
    await writeAuditLog(req, {
      action: 'user.password_change',
      targetType: 'User',
      targetId: user._id,
      projectId: null,
    }, session);
  });

  res.json({ message: 'Password updated. Please log in again.' });
});
