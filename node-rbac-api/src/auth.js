import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { User, Session, Project, Membership } from './models.js';
import { getPermissions } from './permissions.js';
import { fail } from './errors.js';
import { emailSchema } from './rbac/validation.js';

export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

export function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

export async function login(req, res) {
  const { email, password } = z.object({
    email: emailSchema,
    password: z.string().min(1, 'Password is required'),
  }).parse(req.body);

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user?.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({
      message: 'Invalid email or password',
      code: 'INVALID_CREDENTIALS',
    });
  }

  const ttlHours = req.app.locals.config?.sessionTtlHours || 8;
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000);

  await Promise.all([
    Session.create({
      userId: user._id,
      tokenHash: hashToken(token),
      expiresAt,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
      ip: String(req.clientIp || req.ip || '').slice(0, 80),
    }),
    User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } }),
  ]);

  return res.json({
    token,
    expiresAt: expiresAt.toISOString(),
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      isSuperAdmin: user.isSuperAdmin,
    },
  });
}

export async function logout(req, res) {
  if (req.sessionId) {
    await Session.deleteOne({ _id: req.sessionId });
  }
  return res.sendStatus(204);
}

export async function auth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ message: 'Please log in', code: 'UNAUTHORIZED' });
  }

  const session = await Session.findOne({
    tokenHash: hashToken(token),
    expiresAt: { $gt: new Date() },
  }).lean();
  if (!session) {
    return res.status(401).json({ message: 'Please log in', code: 'SESSION_EXPIRED' });
  }

  const user = await User.findById(session.userId).select('-passwordHash').lean();
  if (!user?.isActive) {
    await Session.deleteMany({ userId: session.userId });
    return res.status(401).json({ message: 'Account is inactive', code: 'ACCOUNT_INACTIVE' });
  }

  req.userId = user._id;
  req.user = user;
  req.sessionId = session._id;
  return next();
}

/**
 * Resolves the target project from X-Project-Key header (or app default).
 */
export async function resolveProject(req, res, next) {
  const headerKey = String(req.headers['x-project-key'] || '').trim().toLowerCase();
  const projectKey = headerKey || req.app.locals.projectKey || '';

  let project = null;
  if (projectKey) {
    project = await Project.findOne({ key: projectKey }).lean();
  } else if (req.app.locals.projectId) {
    project = await Project.findById(req.app.locals.projectId).lean();
  }

  if (!project) {
    return next(Object.assign(new Error('Project not found'), {
      status: 404,
      code: 'PROJECT_NOT_FOUND',
    }));
  }
  if (!project.isActive) {
    return next(Object.assign(new Error('Project is inactive'), {
      status: 403,
      code: 'PROJECT_INACTIVE',
    }));
  }

  req.project = project;
  req.projectId = project._id;
  return next();
}

/**
 * Ensures non-super-admins have an active membership in the resolved project.
 */
export async function requireProjectMembership(req, res, next) {
  if (req.user?.isSuperAdmin) return next();
  const membership = await Membership.findOne({
    userId: req.userId,
    projectId: req.projectId,
    isActive: true,
  }).lean();
  if (!membership) {
    fail(403, 'You do not have access to this project', 'PROJECT_ACCESS_DENIED');
  }
  req.membership = membership;
  return next();
}

/**
 * Permission guard middleware. Accepts a single key or an array of keys (any match).
 */
export const authorize = (keyOrKeys) => async (req, res, next) => {
  const projectId = req.projectId || req.app.locals.projectId;
  if (!req.perms) {
    req.perms = await getPermissions(req.userId, projectId);
  }

  // Super admin always has full access automatically
  if (req.user?.isSuperAdmin && req.user?.isActive) {
    return next();
  }

  const required = Array.isArray(keyOrKeys) ? keyOrKeys : [keyOrKeys];
  const allowed = required.some((k) => req.perms.has(k));
  if (!allowed) {
    return res.status(403).json({
      message: 'Permission denied',
      code: 'PERMISSION_DENIED',
    });
  }
  return next();
};
