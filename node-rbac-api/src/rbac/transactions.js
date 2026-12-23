import mongoose from 'mongoose';
import { AuditLog } from '../models.js';
import { sanitizeForAudit } from './validation.js';

/**
 * Runs work inside a MongoDB transaction (requires a replica set).
 * Always passes the active Mongoose ClientSession to the callback.
 */
export async function withTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

/**
 * Writes an AuditLog entry inside the given transaction session (if provided),
 * stripping passwordHash / tokenHash before storing.
 */
export async function writeAuditLog(req, {
  action,
  targetType = '',
  targetId = null,
  projectId = undefined,
  before = null,
  after = null,
  meta = null,
}, session = null) {
  const doc = {
    actorId: req.userId,
    projectId: projectId !== undefined ? projectId : (req.projectId || req.app?.locals?.projectId || null),
    action,
    targetType,
    targetId,
    before: sanitizeForAudit(before),
    after: sanitizeForAudit(after),
    meta: meta ? sanitizeForAudit(meta) : {
      ip: req.clientIp || req.ip || '',
      userAgent: req.headers?.['user-agent'] || '',
    },
  };
  const [created] = await AuditLog.create([doc], session ? { session } : undefined);
  return created;
}
