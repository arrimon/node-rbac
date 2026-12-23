import crypto from 'node:crypto';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';

const sha = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

/**
 * Browsers reach this API through Next.js, so req.ip is the Next.js server.
 * Next.js sends the real IP in X-Client-IP, which is trusted only with the shared secret.
 */
export function clientIp(secret) {
  return (req, _res, next) => {
    const given = req.headers['x-proxy-secret'];
    const trusted = Boolean(secret && given && sha(given) === sha(secret));
    req.clientIp = (trusted && String(req.headers['x-client-ip'] || '').trim()) || req.ip || '';
    next();
  };
}

const ipKey = (req) => ipKeyGenerator(req.clientIp || '127.0.0.1');
const emailOf = (req) => String(req.body?.email || '').trim().toLowerCase().slice(0, 200);

export function createLimiters(limits) {
  const make = (limit, keyGenerator, message, extra = {}) => rateLimit({
    windowMs: limits.windowMs,
    limit,
    keyGenerator,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message, code: 'RATE_LIMITED' },
    ...extra,
  });
  const loginMessage = 'Too many login attempts. Please try again later.';
  const failedOnly = { skipSuccessfulRequests: true };

  return {
    // Only failed logins count
    login: [
      make(limits.loginIpMax, ipKey, loginMessage, failedOnly),
      make(limits.loginEmailMax, emailOf, loginMessage, failedOnly),
      make(limits.loginMax, (req) => `${emailOf(req)}|${ipKey(req)}`, loginMessage, failedOnly),
    ],
    // High ceiling per IP, then a separate budget for each logged-in session
    api: [
      make(limits.ipMax, ipKey, 'Too many requests. Please slow down.'),
      make(limits.apiMax, (req) => (req.headers.authorization
        ? sha(req.headers.authorization)
        : ipKey(req)), 'Too many requests. Please slow down.'),
    ],
    check: make(limits.checkMax, ipKey, 'Too many permission checks. Please slow down.'),
    register: make(limits.registerMax, ipKey, 'Too many sign-up attempts. Please try again later.', {
      windowMs: 60 * 60 * 1000,
    }),
  };
}
