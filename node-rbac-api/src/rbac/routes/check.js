import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { User, Project, Session } from '../../models.js';
import { extractBearerToken, hashToken } from '../../auth.js';
import { getPermissions } from '../../permissions.js';
import { emailSchema, objectIdSchema } from '../validation.js';
import { fail } from '../../errors.js';

export const checkRouter = Router();

function safeKeyEqual(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const checkBodySchema = z.object({
  userId: objectIdSchema.optional(),
  email: emailSchema.optional(),
  projectKey: z.string().trim().toLowerCase().min(2).max(60).optional(),
  permission: z.string().trim().toLowerCase().min(3).optional(),
  permissions: z.array(z.string().trim().toLowerCase().min(3)).max(50).optional(),
});

/**
 * Endpoint other projects can call to verify a user's permissions.
 * Auth: either X-Service-Key header matching SERVICE_API_KEY env,
 *       or a valid user Bearer token (checking self, or with user.view permission).
 */
checkRouter.post('/check', async (req, res) => {
  const data = checkBodySchema.parse(req.body);
  const serviceKeyHeader = String(req.headers['x-service-key'] || '');
  const expectedServiceKey = req.app.locals.config?.serviceApiKey || '';
  const isServiceCall = Boolean(expectedServiceKey && safeKeyEqual(serviceKeyHeader, expectedServiceKey));

  const projectKey = String(req.headers['x-project-key'] || data.projectKey || req.app.locals.projectKey || '')
    .trim()
    .toLowerCase();
  if (!projectKey) fail(400, 'X-Project-Key header or projectKey is required', 'MISSING_PROJECT_KEY');

  const project = await Project.findOne({ key: projectKey, isActive: true }).lean();
  if (!project) fail(404, 'Project not found or inactive', 'PROJECT_NOT_FOUND');

  let callerUser = null;
  if (!isServiceCall) {
    const token = extractBearerToken(req);
    if (!token) fail(401, 'Valid X-Service-Key or Bearer token required', 'UNAUTHORIZED');
    const session = await Session.findOne({
      tokenHash: hashToken(token),
      expiresAt: { $gt: new Date() },
    }).lean();
    if (!session) fail(401, 'Invalid or expired token', 'SESSION_EXPIRED');
    callerUser = await User.findById(session.userId).select('-passwordHash').lean();
    if (!callerUser?.isActive) fail(401, 'Account is inactive', 'ACCOUNT_INACTIVE');
  }

  let targetUser = null;
  if (data.userId) {
    targetUser = await User.findById(data.userId).select('-passwordHash').lean();
  } else if (data.email) {
    targetUser = await User.findOne({ email: data.email }).select('-passwordHash').lean();
  } else if (callerUser) {
    targetUser = callerUser;
  } else {
    fail(400, 'userId or email is required for service checks', 'MISSING_TARGET_USER');
  }

  if (!isServiceCall && targetUser && String(targetUser._id) !== String(callerUser._id)) {
    const callerPerms = await getPermissions(callerUser._id, project._id);
    if (!callerUser.isSuperAdmin && !callerPerms.has('user.view') && !callerPerms.has('user.manage')) {
      fail(403, 'Not authorized to check another user\'s permissions', 'PERMISSION_DENIED');
    }
  }

  const keys = [
    ...(data.permission ? [data.permission] : []),
    ...(data.permissions || []),
  ];
  const uniqueKeys = [...new Set(keys)];
  if (!uniqueKeys.length) {
    fail(400, 'Provide permission or permissions to check', 'MISSING_PERMISSIONS');
  }

  if (!targetUser?.isActive) {
    const results = Object.fromEntries(uniqueKeys.map((k) => [k, false]));
    return res.json({
      allowed: false,
      permissions: results,
      userId: targetUser?._id || null,
      projectKey: project.key,
    });
  }

  if (targetUser.isSuperAdmin) {
    const results = Object.fromEntries(uniqueKeys.map((k) => [k, true]));
    return res.json({
      allowed: true,
      permissions: results,
      userId: targetUser._id,
      projectKey: project.key,
    });
  }

  const perms = await getPermissions(targetUser._id, project._id);
  const results = Object.fromEntries(uniqueKeys.map((k) => [k, perms.has(k)]));
  const allowed = uniqueKeys.every((k) => results[k]);

  return res.json({
    allowed,
    permissions: results,
    userId: targetUser._id,
    projectKey: project.key,
  });
});
