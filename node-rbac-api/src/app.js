import express from 'express';
import helmet from 'helmet';
import { loadConfig } from './config.js';
import { login, logout, auth } from './auth.js';
import { admin } from './admin.js';
import { register, registerStatus } from './register.js';
import { meRouter } from './rbac/routes/me.js';
import { checkRouter } from './rbac/routes/check.js';
import { errorHandler, notFoundHandler } from './errors.js';
import { clientIp, createLimiters } from './rateLimit.js';

export function createApp({ projectId = null, projectKey = '', config = loadConfig() } = {}) {
  const app = express();
  app.locals.projectId = projectId;
  app.locals.projectKey = projectKey || config.projectKey;
  app.locals.config = config;

  // Set TRUST_PROXY=1 only when a reverse proxy sits directly in front of the API
  app.set('trust proxy', config.trustProxy);
  app.use(helmet());
  app.use(express.json({ limit: '1mb' }));
  app.use(clientIp(config.proxySecret));

  const limiters = createLimiters(config.rateLimit);

  app.get('/health', (_req, res) => {
    res.json({ ok: true, status: 'up' });
  });

  app.post('/login', limiters.login, login);
  app.post('/logout', limiters.api, auth, logout);
  app.get('/register/status', registerStatus);
  app.post('/register', limiters.register, register);

  // Each limiter is mounted only on its own paths
  app.use(['/me', '/admin'], limiters.api);
  app.use('/check', limiters.check);

  app.use('/', meRouter);
  app.use('/', checkRouter);
  app.use('/admin', admin);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
