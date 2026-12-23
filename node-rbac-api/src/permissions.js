import { User, Project, Permission, Membership, Role } from './models.js';

/**
 * Returns a Set of active effective permission keys for a user inside a project.
 * Final access = role permissions + active user allow (optional expiry) - user deny.
 * Deny always wins. Super admin gets all active permissions.
 */
export async function getPermissions(userId, projectId) {
  const [user, project] = await Promise.all([
    User.findById(userId).lean(),
    Project.findById(projectId).lean(),
  ]);
  if (!user?.isActive || !project?.isActive) return new Set();

  const all = await Permission.find({ projectId, isActive: true }).distinct('key');
  if (user.isSuperAdmin) return new Set(all);

  const m = await Membership.findOne({ userId, projectId, isActive: true }).lean();
  if (!m) return new Set();

  const roles = await Role.find({
    _id: { $in: m.roleIds }, projectId, isActive: true,
  }).lean();

  const perms = new Set(roles.flatMap((r) => r.permissions));
  const now = new Date();
  (m.allow || [])
    .filter((a) => !a.expiresAt || new Date(a.expiresAt) > now)
    .forEach((a) => perms.add(a.key));
  (m.deny || []).forEach((k) => perms.delete(k));

  return new Set(all.filter((k) => perms.has(k)));
}

/**
 * Detailed access breakdown for admin previews and /me responses.
 */
export async function getEffectiveAccess(userId, projectId) {
  const [user, project] = await Promise.all([
    User.findById(userId).select('-passwordHash').lean(),
    Project.findById(projectId).lean(),
  ]);

  if (!user || !project) {
    return {
      isSuperAdmin: false,
      isActive: false,
      hasMembership: false,
      roles: [],
      rolePermissions: [],
      allow: [],
      expiredAllow: [],
      deny: [],
      effective: [],
      sources: {},
    };
  }

  const allDocs = await Permission.find({ projectId, isActive: true })
    .sort({ module: 1, key: 1 })
    .lean();
  const activeKeySet = new Set(allDocs.map((p) => p.key));

  if (!user.isActive || !project.isActive) {
    return {
      isSuperAdmin: Boolean(user.isSuperAdmin),
      isActive: Boolean(user.isActive && project.isActive),
      hasMembership: false,
      roles: [],
      rolePermissions: [],
      allow: [],
      expiredAllow: [],
      deny: [],
      effective: [],
      sources: {},
    };
  }

  const membership = await Membership.findOne({ userId, projectId }).lean();
  const roles = membership?.isActive
    ? await Role.find({ _id: { $in: membership.roleIds }, projectId, isActive: true })
      .select('name description permissions isSystem isActive')
      .sort({ name: 1 })
      .lean()
    : [];

  if (user.isSuperAdmin) {
    const effective = [...activeKeySet].sort();
    const sources = {};
    for (const key of effective) {
      sources[key] = { granted: true, source: 'super_admin' };
    }
    return {
      isSuperAdmin: true,
      isActive: true,
      hasMembership: Boolean(membership?.isActive),
      roles: roles.map((r) => ({ _id: r._id, name: r.name, description: r.description })),
      rolePermissions: [],
      allow: [],
      expiredAllow: [],
      deny: [],
      effective,
      sources,
    };
  }

  if (!membership?.isActive) {
    return {
      isSuperAdmin: false,
      isActive: true,
      hasMembership: false,
      roles: [],
      rolePermissions: [],
      allow: [],
      expiredAllow: [],
      deny: [],
      effective: [],
      sources: {},
    };
  }

  const now = new Date();
  const rolePermSet = new Set();
  const roleNamesByKey = new Map();
  for (const role of roles) {
    for (const key of role.permissions || []) {
      rolePermSet.add(key);
      if (!roleNamesByKey.has(key)) roleNamesByKey.set(key, []);
      roleNamesByKey.get(key).push(role.name);
    }
  }

  const activeAllow = [];
  const expiredAllow = [];
  const activeAllowKeys = new Set();
  for (const entry of membership.allow || []) {
    const isExpired = entry.expiresAt && new Date(entry.expiresAt) <= now;
    if (isExpired) {
      expiredAllow.push({ key: entry.key, expiresAt: entry.expiresAt });
    } else {
      activeAllow.push({ key: entry.key, expiresAt: entry.expiresAt || null });
      activeAllowKeys.add(entry.key);
    }
  }

  const denyList = [...new Set(membership.deny || [])];
  const denySet = new Set(denyList);

  const effectiveSet = new Set([...rolePermSet, ...activeAllowKeys]);
  for (const key of denySet) effectiveSet.delete(key);

  const effective = [...activeKeySet].filter((k) => effectiveSet.has(k)).sort();
  const sources = {};
  for (const key of activeKeySet) {
    if (denySet.has(key)) {
      sources[key] = { granted: false, source: 'deny' };
    } else if (activeAllowKeys.has(key)) {
      sources[key] = {
        granted: true,
        source: rolePermSet.has(key) ? 'role+allow' : 'allow',
        roles: roleNamesByKey.get(key) || [],
      };
    } else if (rolePermSet.has(key)) {
      sources[key] = {
        granted: true,
        source: 'role',
        roles: roleNamesByKey.get(key) || [],
      };
    } else {
      const expired = expiredAllow.find((a) => a.key === key);
      if (expired) {
        sources[key] = { granted: false, source: 'expired_allow', expiresAt: expired.expiresAt };
      }
    }
  }

  return {
    isSuperAdmin: false,
    isActive: true,
    hasMembership: true,
    roles: roles.map((r) => ({ _id: r._id, name: r.name, description: r.description })),
    rolePermissions: [...rolePermSet].sort(),
    allow: activeAllow,
    expiredAllow,
    deny: denyList,
    effective,
    sources,
  };
}
