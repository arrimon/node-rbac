import mongoose from 'mongoose';
import { z } from 'zod';
import { DEFAULT_LIMIT, DEFAULT_PAGE, MAX_LIMIT } from './constants.js';
import { fail } from '../errors.js';

export const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => mongoose.isValidObjectId(val), { message: 'Invalid ID' });

export const optionalObjectIdSchema = z
  .union([objectIdSchema, z.null(), z.literal('')])
  .optional()
  .transform((val) => (val ? val : null));

export const projectKeySchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, 'Project key must be at least 2 characters')
  .max(60, 'Project key must be at most 60 characters')
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/, 'Project key must use lowercase letters, numbers, hyphens, or underscores');

export const permissionKeySchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Permission key must be at least 3 characters')
  .max(100, 'Permission key must be at most 100 characters')
  .regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/, 'Permission key must follow module.action format');

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, 'Slug must be at least 2 characters')
  .max(80, 'Slug must be at most 80 characters')
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/, 'Slug must use lowercase letters, numbers, hyphens, or underscores');

export const emailSchema = z.string().trim().toLowerCase().email('Invalid email address');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

export const booleanQuerySchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((val) => val === true || val === 'true' || val === '1');

export function parsePagination(query = {}) {
  const schema = z.object({
    page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
    search: z.string().trim().max(120).optional().default(''),
    includeInactive: booleanQuerySchema.optional().default(false),
    isActive: booleanQuerySchema.optional(),
  });
  const parsed = schema.parse(query);
  return {
    ...parsed,
    skip: (parsed.page - 1) * parsed.limit,
  };
}

export function escapeRegex(input) {
  return String(input).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function assertObjectId(id, label = 'ID') {
  if (!mongoose.isValidObjectId(id)) {
    fail(400, `Invalid ${label}`, 'INVALID_ID');
  }
  return id;
}

export function formatPaginated(items, total, page, limit) {
  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export function sanitizeForAudit(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object' && typeof value.toObject === 'function') {
    return sanitizeForAudit(value.toObject());
  }
  if (Array.isArray(value)) return value.map(sanitizeForAudit);
  if (typeof value === 'object') {
    if (value._bsontype === 'ObjectId') return String(value);
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (key === 'passwordHash' || key === 'tokenHash' || key === '__v') continue;
      out[key] = sanitizeForAudit(val);
    }
    return out;
  }
  return value;
}
