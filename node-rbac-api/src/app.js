import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { loadConfig } from './config.js';
import { login, logout, auth } from './auth.js';
import { admin } from './admin.js';
import { meRouter } from './rbac/routes/me.js';
import { checkRouter } from './rbac/routes/check.js';
import { errorHandler, notFoundHandler } from './errors.js';

export function createApp({ projectId = null, projectKey = '', config = loadConfig() } = {}) {
  const app = express();
  app.locals.projectId = projectId;
  app.locals.projectKey = projectKey || config.projectKey;
  app.locals.config = config;

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(express.json({ limit: '1mb' }));

  const loginLimiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    limit: config.rateLimit.loginMax,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Too many login attempts. Please try again later.', code: 'RATE_LIMITED' },
  });

  const apiLimiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    limit: config.rateLimit.apiMax,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Too many requests. Please slow down.', code: 'RATE_LIMITED' },
  });

  const checkLimiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    limit: config.rateLimit.checkMax,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Too many permission checks. Please slow down.', code: 'RATE_LIMITED' },
  });

  app.get('/health', (_req, res) => {
    res.json({ ok: true, status: 'up' });
  });

  app.post('/login', loginLimiter, login);
  app.post('/logout', auth, logout);

  app.use('/', apiLimiter, meRouter);
  app.use('/', checkLimiter, checkRouter);
  app.use('/admin', apiLimiter, admin);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
