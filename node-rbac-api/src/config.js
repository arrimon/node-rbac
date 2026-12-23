const toInt = (val, fallback) => {
  const n = Number.parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export function loadConfig(env = process.env) {
  return {
    nodeEnv: env.NODE_ENV || 'development',
    port: toInt(env.PORT, 3000),
    mongoUrl: env.MONGO_URL || '',
    projectKey: (env.PROJECT_KEY || 'inventory').trim().toLowerCase(),
    projectName: (env.PROJECT_NAME || 'Inventory').trim(),
    corsOrigin: env.CORS_ORIGIN || '',
    serviceApiKey: env.SERVICE_API_KEY || '',
    allowRegistration: env.ALLOW_REGISTRATION === 'true',
    proxySecret: env.PROXY_SECRET || '',
    trustProxy: toInt(env.TRUST_PROXY, 0),
    sessionTtlHours: toInt(env.SESSION_TTL_HOURS, 8),
    bcryptRounds: toInt(env.BCRYPT_ROUNDS, 12),
    rateLimit: {
      windowMs: toInt(env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
      loginMax: toInt(env.RATE_LIMIT_LOGIN_MAX, 10),
      loginIpMax: toInt(env.RATE_LIMIT_LOGIN_IP_MAX, 100),
      loginEmailMax: toInt(env.RATE_LIMIT_LOGIN_EMAIL_MAX, 30),
      apiMax: toInt(env.RATE_LIMIT_API_MAX, 600),
      ipMax: toInt(env.RATE_LIMIT_IP_MAX, 5000),
      registerMax: toInt(env.RATE_LIMIT_REGISTER_MAX, 5),
      checkMax: toInt(env.RATE_LIMIT_CHECK_MAX, 120),
    },
  };
}
