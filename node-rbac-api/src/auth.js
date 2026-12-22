import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { User, Session } from './models.js';
import { getPermissions } from './permissions.js';

const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');

export async function login(req, res) {
  const { email, password } = z.object({
    email: z.string().email(), password: z.string(),
  }).parse(req.body);

  const user = await User.findOne({ email: email.toLowerCase() })
    .select('+passwordHash');
  if (!user?.isActive || !(await bcrypt.compare(password, user.passwordHash)))
    return res.status(401).json({ message: 'Invalid email or password' });

  const token = crypto.randomBytes(32).toString('hex');
  await Session.create({ userId: user._id, tokenHash: hash(token),
    expiresAt: new Date(Date.now() + 8 * 3600 * 1000) });
  res.json({ token });
}

export async function auth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  const session = token && await Session.findOne({
    tokenHash: hash(token), expiresAt: { $gt: new Date() } });
  if (!session) return res.status(401).json({ message: 'Please log in' });
  req.userId = session.userId;
  req.sessionId = session._id;
  next();
}

export const authorize = (key) => async (req, res, next) => {
  req.perms = await getPermissions(req.userId, req.app.locals.projectId);
  if (!req.perms.has(key))
    return res.status(403).json({ message: 'Permission denied' });
  next();
};
