import { Router } from 'express';
import { z } from 'zod';
import { AuditLog, User } from '../../models.js';
import { auth, authorize, requireProjectMembership, resolveProject } from '../../auth.js';
import {
  escapeRegex,
  formatPaginated,
  objectIdSchema,
  parsePagination,
} from '../validation.js';

export const auditLogsRouter = Router();

auditLogsRouter.use(auth, resolveProject, requireProjectMembership);

auditLogsRouter.get('/', authorize('audit.view'), async (req, res) => {
  const { page, limit, skip, search } = parsePagination(req.query);
  const querySchema = z.object({
    action: z.string().trim().max(100).optional(),
    actorId: objectIdSchema.optional(),
    targetId: objectIdSchema.optional(),
    targetType: z.string().trim().max(60).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    scope: z.enum(['project', 'all']).optional().default('project'),
  });
  const filters = querySchema.parse(req.query);

  const filter = {};
  if (!(filters.scope === 'all' && req.user?.isSuperAdmin)) {
    filter.projectId = req.projectId;
  }
  if (filters.action) {
    filter.action = new RegExp(escapeRegex(filters.action), 'i');
  }
  if (filters.actorId) filter.actorId = filters.actorId;
  if (filters.targetId) filter.targetId = filters.targetId;
  if (filters.targetType) filter.targetType = filters.targetType;
  if (filters.from || filters.to) {
    filter.createdAt = {};
    if (filters.from) filter.createdAt.$gte = filters.from;
    if (filters.to) filter.createdAt.$lte = filters.to;
  }

  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    const actorIds = await User.find({ $or: [{ name: rx }, { email: rx }] }).distinct('_id');
    filter.$or = [
      { action: rx },
      { targetType: rx },
      { actorId: { $in: actorIds } },
    ];
  }

  const [items, total, actions] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('actorId', 'name email isSuperAdmin')
      .populate('projectId', 'key name')
      .lean(),
    AuditLog.countDocuments(filter),
    AuditLog.distinct('action', filter.projectId ? { projectId: filter.projectId } : {}),
  ]);

  res.json({
    ...formatPaginated(items, total, page, limit),
    actions: actions.sort(),
  });
});
