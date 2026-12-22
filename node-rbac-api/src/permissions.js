import { User, Project, Permission, Membership, Role } from './models.js';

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

  const perms = new Set(roles.flatMap(r => r.permissions));
  const now = new Date();
  m.allow.filter(a => !a.expiresAt || a.expiresAt > now)
         .forEach(a => perms.add(a.key));
  m.deny.forEach(k => perms.delete(k));

  return new Set(all.filter(k => perms.has(k)));
}