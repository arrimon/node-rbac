import { Permission, User, Session, Membership } from '../models.js';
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
 * Non-super-admins only see and manage users who belong to the current project.
 */
export async function assertUserInScope(req, userId) {
  if (req.user?.isSuperAdmin || String(req.userId) === String(userId)) return;
  const member = await Membership.exists({ userId, projectId: req.projectId });
  if (!member) fail(404, 'User not found', 'USER_NOT_FOUND');
}

/**
 * Accounts are shared by all projects, so account-level actions (update,
 * deactivate, password reset) require equal or higher rights in EVERY project
 * the target belongs to, not only the current one.
 */
export async function assertCanManageAccount(req, targetUser) {
  assertCanModifyUser(req, targetUser);
  if (req.user?.isSuperAdmin || String(req.userId) === String(targetUser._id)) return;
  await assertUserInScope(req, targetUser._id);

  const deny = () => fail(403, 'This user has access that you do not have, ask a super admin', 'HIGHER_PRIVILEGE_TARGET');
  const memberships = await Membership.find({ userId: targetUser._id }).select('projectId').lean();

  for (const { projectId } of memberships) {
    const [actorMember, actorPerms, targetPerms] = await Promise.all([
      Membership.exists({ userId: req.userId, projectId, isActive: true }),
      getPermissions(req.userId, projectId),
      getPermissions(targetUser._id, projectId),
    ]);
    if (!actorMember) deny();
    const otherProject = String(projectId) !== String(req.projectId);
    if (otherProject && !actorPerms.has('user.manage')) deny();
    if ([...targetPerms].some((key) => !actorPerms.has(key))) deny();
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
