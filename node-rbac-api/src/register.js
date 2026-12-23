import bcrypt from 'bcrypt';
import { z } from 'zod';
import { User, Membership } from './models.js';
import { withTransaction, writeAuditLog } from './rbac/transactions.js';
import { emailSchema, passwordSchema } from './rbac/validation.js';
import { fail } from './errors.js';

// Only these fields are read: roles and isSuperAdmin from the client are ignored
const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: emailSchema,
  password: passwordSchema,
});

export function registerStatus(req, res) {
  res.json({ enabled: Boolean(req.app.locals.config.allowRegistration) });
}

export async function register(req, res) {
  const { config, projectId } = req.app.locals;
  if (!config.allowRegistration) fail(403, 'Registration is disabled', 'REGISTRATION_DISABLED');

  const data = registerSchema.parse(req.body);
  const passwordHash = await bcrypt.hash(data.password, config.bcryptRounds);

  await withTransaction(async (session) => {
    const [user] = await User.create([{ name: data.name, email: data.email, passwordHash }], { session });
    // A membership with no roles: the admin sees the user and can assign access
    await Membership.create([{ userId: user._id, projectId, roleIds: [] }], { session });
    req.userId = user._id;
    await writeAuditLog(req, {
      action: 'user.register',
      targetType: 'User',
      targetId: user._id,
      projectId,
      after: { name: user.name, email: user.email },
    }, session);
  });

  res.status(201).json({ message: 'Account created. An admin needs to give you access.' });
}
