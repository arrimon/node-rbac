import { Router } from 'express';
import { projectsRouter } from './rbac/routes/projects.js';
import { permissionsRouter } from './rbac/routes/permissions.js';
import { rolesRouter } from './rbac/routes/roles.js';
import { usersRouter } from './rbac/routes/users.js';
import { membershipsRouter } from './rbac/routes/memberships.js';
import { menusRouter, menuAccessRouter } from './rbac/routes/menus.js';
import { auditLogsRouter } from './rbac/routes/auditLogs.js';

export const admin = Router();

admin.use('/projects', projectsRouter);
admin.use('/permissions', permissionsRouter);
admin.use('/roles', rolesRouter);
admin.use('/users', usersRouter);
admin.use('/memberships', membershipsRouter);
admin.use('/menus', menusRouter);
admin.use('/menu-access', menuAccessRouter);
admin.use('/audit-logs', auditLogsRouter);
