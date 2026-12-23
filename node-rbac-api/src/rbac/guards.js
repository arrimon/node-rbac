import { Permission, User, Session } from '../models.js';
import { getPermissions } from '../permissions.js';
import { fail } from '../errors.js';

/**
 * Middleware: allows only active super admins.
 */
export function requireSuperAdmin(req, res, next) {
  if (!req.user?.isSuperAdmin) {
    return next(Object.assign(new Error('Super admin access required'), {
      status: 403,
      code: 'SUPER_ADMIN_REQUIRED',
    }));
  }
  return next();
}

/**
 * Verifies every permission key exists in the project and that a non-super-admin
 * actor possesses every key they are granting, removing, or modifying.
 */
export async function assertPermissionsValidAndOwned(req, keys, {
  projectId = req.projectId,
  session = null,
  requireExist = true,
  allowInactive = false,
} = {}) {
  const uniqueKeys = [...new Set((keys || []).filter(Boolean))];
  if (!uniqueKeys.length) return;

  if (requireExist) {
    const filter = { projectId, key: { $in: uniqueKeys } };
    if (!allowInactive) filter.isActive = true;
    const query = Permission.countDocuments(filter);
    if (session) query.session(session);
    const found = await query;
    if (found !== uniqueKeys.length) {
      fail(400, 'One or more permissions are invalid or inactive', 'INVALID_PERMISSION');
    }
  }

  if (req.user?.isSuperAdmin) return;

  const missing = uniqueKeys.filter((k) => !req.perms?.has(k));
  if (missing.length) {
    fail(403, 'You cannot grant, remove, or edit permissions you do not have', 'ESCALATION_DENIED', {
      missingPermissions: missing,
    });
  }
}

/**
 * Non-super-admins cannot modify a super admin account.
 */
export function assertCanModifyUser(req, targetUser) {
  if (!targetUser) fail(404, 'User not found', 'USER_NOT_FOUND');
  if (targetUser.isSuperAdmin && !req.user?.isSuperAdmin) {
    fail(403, 'Only a super admin can modify a super admin account', 'SUPER_ADMIN_PROTECTED');
  }
}

/**
 * Non-super-admins cannot modify their own access / membership / roles.
 */
export function assertNotSelfAccessChange(req, targetUserId) {
  if (!req.user?.isSuperAdmin && String(req.userId) === String(targetUserId)) {
    fail(403, 'You cannot modify your own access', 'SELF_ACCESS_DENIED');
  }
}

/**
 * Non-super-admins cannot reset the password of someone with permissions they lack.
 */
export async function assertCanResetPassword(req, targetUser, projectId = req.projectId) {
  assertCanModifyUser(req, targetUser);
  if (req.user?.isSuperAdmin) return;

  const actorPerms = req.perms || await getPermissions(req.userId, projectId);
  const targetPerms = await getPermissions(targetUser._id, projectId);
  for (const key of targetPerms) {
    if (!actorPerms.has(key)) {
      fail(403, 'You cannot reset the password of a user with more permissions than you', 'HIGHER_PRIVILEGE_TARGET');
    }
  }
}

/**
 * Prevents deactivating or demoting the last active super admin.
 */
export async function assertNotLastActiveSuperAdmin(targetUser, { nextIsActive, nextIsSuperAdmin, session = null } = {}) {
  if (!targetUser?.isSuperAdmin || !targetUser?.isActive) return;

  const willDeactivate = nextIsActive === false;
  const willDemote = nextIsSuperAdmin === false;
  if (!willDeactivate && !willDemote) return;

  const query = User.countDocuments({
    _id: { $ne: targetUser._id },
    isSuperAdmin: true,
    isActive: true,
  });
  if (session) query.session(session);
  const remaining = await query;

  if (remaining === 0) {
    fail(409, 'The last active super admin cannot be deactivated or demoted', 'LAST_SUPER_ADMIN');
  }
}

/**
 * Deletes all active sessions for a user (logout everywhere).
 */
export async function revokeUserSessions(userId, session = null) {
  const query = Session.deleteMany({ userId });
  if (session) query.session(session);
  return query;
}
