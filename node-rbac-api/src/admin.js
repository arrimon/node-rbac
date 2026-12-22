import { Router } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { User, Role, Membership, Permission, AuditLog } from './models.js';
import { auth, authorize } from './auth.js';

export const admin = Router();
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

// নিজের কাছে নেই, এমন অনুমতি অন্যকে দেওয়া বা বদলানো যাবে না
async function check(req, keys) {
  const found = await Permission.countDocuments({
    projectId: req.app.locals.projectId, key: { $in: keys } });
  if (found !== new Set(keys).size) fail(400, 'Invalid permission');
  if (keys.some(k => !req.perms.has(k))) fail(403, 'You do not have this permission');
}

const log = (req, action, targetId, before, after) => AuditLog.create({
  actorId: req.userId, projectId: req.app.locals.projectId,
  action, targetId, before, after });

const roleBody = z.object({
  name: z.string().min(2), permissions: z.array(z.string()) });

admin.post('/roles', auth, authorize('role.manage'), async (req, res) => {
  const data = roleBody.parse(req.body);
  await check(req, data.permissions);
  const role = await Role.create({ ...data, projectId: req.app.locals.projectId });
  await log(req, 'role.create', role._id, null, data);
  res.status(201).json(role);
});

admin.put('/roles/:id', auth, authorize('role.manage'), async (req, res) => {
  const data = roleBody.parse(req.body);
  const role = await Role.findOne({
    _id: req.params.id, projectId: req.app.locals.projectId });
  if (!role) fail(404, 'Role not found');
  const before = role.toObject();
  await check(req, [...before.permissions, ...data.permissions]);
  await role.set(data).save();
  await log(req, 'role.update', role._id, before, data);
  res.json(role);
});

admin.post('/users', auth, authorize('user.manage'), async (req, res) => {
  const { name, email, password } = z.object({
    name: z.string(), email: z.string().email(), password: z.string().min(8),
  }).parse(req.body);
  const user = await User.create({
    name, email, passwordHash: await bcrypt.hash(password, 12) });
  await log(req, 'user.create', user._id, null, { name, email });
  res.status(201).json({ id: user._id });
});

// User-কে role, বাড়তি অনুমতি ও নিষেধ দেওয়া
admin.put('/users/:id/access', auth, authorize('user.manage'), async (req, res) => {
  const data = z.object({
    roleIds: z.array(z.string()).default([]),
    allow: z.array(z.object({
      key: z.string(), expiresAt: z.coerce.date().optional() })).default([]),
    deny: z.array(z.string()).default([]),
  }).parse(req.body);

  const projectId = req.app.locals.projectId;
  if (!(await User.exists({ _id: req.params.id }))) fail(404, 'User not found');
  const filter = { userId: req.params.id, projectId };
  const before = await Membership.findOne(filter).lean();
  const roles = await Role.find({ _id: { $in: data.roleIds }, projectId });
  if (roles.length !== new Set(data.roleIds).size) fail(400, 'Invalid role');
  const oldRoles = await Role.find({ _id: { $in: before?.roleIds ?? [] } });

  await check(req, [
    ...[...roles, ...oldRoles].flatMap(r => r.permissions),
    ...[...data.allow, ...(before?.allow ?? [])].map(a => a.key),
    ...data.deny, ...(before?.deny ?? []),
  ]);

  const saved = await Membership.findOneAndUpdate(
    filter, data, { upsert: true, returnDocument: 'after' });
  await log(req, 'access.update', saved.userId, before, data);
  res.json(saved);
});
