export class ApiError extends Error {
  constructor(status, message, code = undefined, details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function fail(status, message, code, details) {
  throw new ApiError(status, message, code, details);
}

function defaultCode(status) {
  switch (status) {
    case 400: return 'BAD_REQUEST';
    case 401: return 'UNAUTHORIZED';
    case 403: return 'FORBIDDEN';
    case 404: return 'NOT_FOUND';
    case 409: return 'CONFLICT';
    case 429: return 'RATE_LIMITED';
    default: return status >= 500 ? 'INTERNAL_ERROR' : 'ERROR';
  }
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err?.name === 'ZodError') {
    const issues = (err.issues || []).map((issue) => ({
      path: Array.isArray(issue.path) ? issue.path.join('.') : '',
      message: issue.message,
    }));
    return res.status(400).json({
      message: issues[0]?.message || 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: issues,
    });
  }

  if (err?.code === 11000) {
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    const label = fields.length ? ` (${fields.join(', ')})` : '';
    return res.status(409).json({
      message: `Resource already exists${label}`,
      code: 'DUPLICATE_KEY',
      details: fields.length ? { fields } : undefined,
    });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      message: `Invalid ${err.path || 'identifier'}`,
      code: 'INVALID_ID',
    });
  }

  const status = Number.isInteger(err?.status) ? err.status : 500;
  if (status >= 500) {
    console.error(err);
  }

  const payload = {
    message: status >= 500 ? 'Internal server error' : (err?.message || 'Request failed'),
    code: status >= 500 ? 'INTERNAL_ERROR' : (err?.code || defaultCode(status)),
  };
  if (status < 500 && err?.details !== undefined) {
    payload.details = err.details;
  }

  return res.status(status).json(payload);
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    message: 'Route not found',
    code: 'NOT_FOUND',
  });
}
