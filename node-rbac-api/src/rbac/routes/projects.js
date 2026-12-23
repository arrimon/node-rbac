import { Router } from 'express';
import { z } from 'zod';
import { Project, Permission } from '../../models.js';
import { auth, requireProjectMembership } from '../../auth.js';
import { requireSuperAdmin } from '../guards.js';
import { SYSTEM_PERMISSIONS } from '../constants.js';
import { createDefaultMenus } from '../defaultMenus.js';
import { withTransaction, writeAuditLog } from '../transactions.js';
import {
  assertObjectId,
  escapeRegex,
  formatPaginated,
  parsePagination,
  projectKeySchema,
} from '../validation.js';
import { fail } from '../../errors.js';

export const projectsRouter = Router();

const createProjectSchema = z.object({
  key: projectKeySchema,
  name: z.string().trim().min(2, 'Project name must be at least 2 characters').max(80),
  description: z.string().trim().max(300).optional().default(''),
});

const updateProjectSchema = z.object({
  key: projectKeySchema.optional(),
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).optional(),
  isActive: z.boolean().optional(),
});

// Deactivating or renaming the server's own project would lock everyone out
function assertNotDefaultProject(req, project, changes) {
  const isDefault = String(project._id) === String(req.app.locals.projectId);
  const breaks = changes.isActive === false || (changes.key && changes.key !== project.key);
  if (isDefault && breaks) {
    fail(409, 'The default project cannot be deactivated or renamed', 'DEFAULT_PROJECT_PROTECTED');
  }
}

// Only super admins manage projects
projectsRouter.use(auth, requireSuperAdmin, requireProjectMembership);

projectsRouter.get('/', async (req, res) => {
  const { page, limit, skip, search, includeInactive, isActive } = parsePagination(req.query);
  const filter = {};
  if (typeof isActive === 'boolean') {
    filter.isActive = isActive;
  } else if (!includeInactive) {
    filter.isActive = true;
  }
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ key: rx }, { name: rx }, { description: rx }];
  }

  const [items, total] = await Promise.all([
    Project.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Project.countDocuments(filter),
  ]);

  res.json(formatPaginated(items, total, page, limit));
});

projectsRouter.get('/:id', async (req, res) => {
  assertObjectId(req.params.id, 'project ID');
  const project = await Project.findById(req.params.id).lean();
  if (!project) fail(404, 'Project not found', 'PROJECT_NOT_FOUND');
  res.json(project);
});

projectsRouter.post('/', async (req, res) => {
  const data = createProjectSchema.parse(req.body);

  const created = await withTransaction(async (session) => {
    const [project] = await Project.create([data], { session });
    // Bootstrap core RBAC permissions for the new project
    const permDocs = SYSTEM_PERMISSIONS.map((p) => ({
      ...p,
      projectId: project._id,
      isSystem: true,
      isActive: true,
    }));
    await Permission.insertMany(permDocs, { session });
    await createDefaultMenus(project._id, { session });
    await writeAuditLog(req, {
      action: 'project.create',
      targetType: 'Project',
      targetId: project._id,
      projectId: project._id,
      before: null,
      after: project,
    }, session);
    return project;
  });

  res.status(201).json(created);
});

projectsRouter.put('/:id', async (req, res) => {
  assertObjectId(req.params.id, 'project ID');
  const data = updateProjectSchema.parse(req.body);

  const updated = await withTransaction(async (session) => {
    const project = await Project.findById(req.params.id).session(session);
    if (!project) fail(404, 'Project not found', 'PROJECT_NOT_FOUND');
    assertNotDefaultProject(req, project, data);
    const before = project.toObject();
    project.set(data);
    await project.save({ session });
    await writeAuditLog(req, {
      action: 'project.update',
      targetType: 'Project',
      targetId: project._id,
      projectId: project._id,
      before,
      after: project,
    }, session);
    return project;
  });

  res.json(updated);
});

projectsRouter.patch('/:id/deactivate', async (req, res) => {
  assertObjectId(req.params.id, 'project ID');

  const updated = await withTransaction(async (session) => {
    const project = await Project.findById(req.params.id).session(session);
    if (!project) fail(404, 'Project not found', 'PROJECT_NOT_FOUND');
    assertNotDefaultProject(req, project, { isActive: false });
    const before = project.toObject();
    project.isActive = false;
    await project.save({ session });
    await writeAuditLog(req, {
      action: 'project.deactivate',
      targetType: 'Project',
      targetId: project._id,
      projectId: project._id,
      before,
      after: project,
    }, session);
    return project;
  });

  res.json(updated);
});

projectsRouter.delete('/:id', async (req, res) => {
  assertObjectId(req.params.id, 'project ID');

  const updated = await withTransaction(async (session) => {
    const project = await Project.findById(req.params.id).session(session);
    if (!project) fail(404, 'Project not found', 'PROJECT_NOT_FOUND');
    assertNotDefaultProject(req, project, { isActive: false });
    const before = project.toObject();
    project.isActive = false;
    await project.save({ session });
    await writeAuditLog(req, {
      action: 'project.deactivate',
      targetType: 'Project',
      targetId: project._id,
      projectId: project._id,
      before,
      after: project,
    }, session);
    return project;
  });

  res.json(updated);
});
