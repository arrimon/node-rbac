import mongoose from 'mongoose';
const { Schema, model } = mongoose;

const id = (ref) => ({ type: Schema.Types.ObjectId, ref, required: true });
const opts = { timestamps: true };

export const Project = model('Project', new Schema({
  key: { type: String, required: true, unique: true }, // "inventory"
  name: String,
  isActive: { type: Boolean, default: true },
}, opts));

export const User = model('User', new Schema({
  name: String,
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true, select: false },
  isSuperAdmin: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
}, opts));

export const Permission = model('Permission', new Schema({
  projectId: id('Project'),
  module: String,                          // "product"
  key: { type: String, required: true },   // "product.create"
  label: String,                           // "পণ্য যোগ করা"
  isActive: { type: Boolean, default: true },
}, opts).index({ projectId: 1, key: 1 }, { unique: true }));

export const Role = model('Role', new Schema({
  projectId: id('Project'),
  name: { type: String, required: true },
  permissions: [String],
  isActive: { type: Boolean, default: true },
}, opts).index({ projectId: 1, name: 1 }, { unique: true }));

export const Membership = model('Membership', new Schema({
  userId: id('User'),
  projectId: id('Project'),
  roleIds: [{ type: Schema.Types.ObjectId, ref: 'Role' }],
  allow: [{ key: String, expiresAt: Date }], // তারিখ না দিলে স্থায়ী
  deny: [String],
  isActive: { type: Boolean, default: true },
}, opts).index({ userId: 1, projectId: 1 }, { unique: true }));

export const Menu = model('Menu', new Schema({
  projectId: id('Project'),
  parentId: { type: Schema.Types.ObjectId, ref: 'Menu', default: null },
  title: String,
  path: String,
  icon: String,
  permission: { type: String, default: null }, // null = আলাদা অনুমতি লাগে না
  order: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
}, opts).index({ projectId: 1, order: 1 }));

export const Session = model('Session', new Schema({
  userId: id('User'),
  tokenHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
}, opts).index({ expiresAt: 1 }, { expires: 0 })); // মেয়াদ শেষে মুছে যাবে

export const AuditLog = model('AuditLog', new Schema({
  actorId: id('User'),   // কে করল
  projectId: { type: Schema.Types.ObjectId, ref: 'Project' },
  action: String,        // "role.update"
  targetId: Schema.Types.ObjectId,
  before: Schema.Types.Mixed,
  after: Schema.Types.Mixed,
}, opts));