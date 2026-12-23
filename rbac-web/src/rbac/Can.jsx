'use client';

import { useRbac } from './RbacProvider';

export function Can({ permission, superAdminOnly = false, fallback = null, children }) {
  const { can, isSuperAdmin } = useRbac();
  if (superAdminOnly && !isSuperAdmin) return fallback;
  if (permission && !can(permission)) return fallback;
  return children;
}
