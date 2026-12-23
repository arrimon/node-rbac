import mongoose from 'mongoose';
const { Schema, model } = mongoose;

const id = (ref) => ({ type: Schema.Types.ObjectId, ref, required: true });
const opts = { timestamps: true };

const stripSecrets = (_doc, ret) => {
  delete ret.passwordHash;
  delete ret.tokenHash;
  delete ret.__v;
  return ret;
};

export const Project = model('Project', new Schema({
  key: { type: String, required: true, unique: true, lowercase: true, trim: true }, // "inventory"
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '', trim: true },
  isActive: { type: Boolean, default: true },
}, opts));

export const User = model('User', new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  isSuperAdmin: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  lastLoginAt: { type: Date, default: null },
  passwordChangedAt: { type: Date, default: null },
}, {
  ...opts,
  toJSON: { transform: stripSecrets },
  toObject: { transform: stripSecrets },
}));

export const Permission = model('Permission', new Schema({
  projectId: id('Project'),
  module: { type: String, required: true, lowercase: true, trim: true }, // "product"
  key: { type: String, required: true, lowercase: true, trim: true },    // "product.create"
  label: { type: String, default: '', trim: true },                      // "Create products"
  description: { type: String, default: '', trim: true },
  isSystem: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
}, opts).index({ projectId: 1, key: 1 }, { unique: true }));

export const Role = model('Role', new Schema({
  projectId: id('Project'),
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '', trim: true },
  permissions: { type: [String], default: [] },
  isSystem: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
}, opts).index({ projectId: 1, name: 1 }, { unique: true }));

const allowItemSchema = new Schema({
  key: { type: String, required: true, lowercase: true, trim: true },
  expiresAt: { type: Date, default: null }, // null = permanent
}, { _id: false });

export const Membership = model('Membership', new Schema({
  userId: id('User'),
  projectId: id('Project'),
  roleIds: [{ type: Schema.Types.ObjectId, ref: 'Role' }],
  allow: { type: [allowItemSchema], default: [] },
  deny: { type: [String], default: [] },
  isActive: { type: Boolean, default: true },
}, opts).index({ userId: 1, projectId: 1 }, { unique: true }));

export const Menu = model('Menu', new Schema({
  projectId: id('Project'),
  parentId: { type: Schema.Types.ObjectId, ref: 'Menu', default: null },
  slug: { type: String, trim: true, lowercase: true, default: null },
  title: { type: String, required: true, trim: true },
  path: { type: String, default: '', trim: true },
  icon: { type: String, default: 'Circle', trim: true },
  permission: { type: String, default: null, trim: true, lowercase: true }, // e.g. "menu.users.view"
  order: { type: Number, default: 0 },
  isSystem: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
}, opts)
  .index({ projectId: 1, order: 1 })
  .index({ projectId: 1, slug: 1 }, { unique: true, sparse: true }));

export const Session = model('Session', new Schema({
  userId: id('User'),
  tokenHash: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true },
  userAgent: { type: String, default: '' },
  ip: { type: String, default: '' },
}, {
  ...opts,
  toJSON: { transform: stripSecrets },
  toObject: { transform: stripSecrets },
})
  .index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  .index({ userId: 1 })
  .index({ tokenHash: 1 }, { unique: true }));

export const AuditLog = model('AuditLog', new Schema({
  actorId: id('User'),
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
  action: { type: String, required: true, trim: true }, // "role.update"
  targetType: { type: String, default: '', trim: true },
  targetId: { type: Schema.Types.ObjectId, default: null },
  before: { type: Schema.Types.Mixed, default: null },
  after: { type: Schema.Types.Mixed, default: null },
  meta: { type: Schema.Types.Mixed, default: null },
}, opts)
  .index({ projectId: 1, createdAt: -1 })
  .index({ actorId: 1, createdAt: -1 })
  .index({ action: 1, createdAt: -1 }));
