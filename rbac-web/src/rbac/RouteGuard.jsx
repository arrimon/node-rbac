'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { useRbac } from './RbacProvider';
import { Icon } from '@/src/components/ui/Icon';

export function RouteGuard({ menuPath, permission, superAdminOnly = false, children }) {
  const { can, canViewPath, isSuperAdmin } = useRbac();

  const allowedBySuper = !superAdminOnly || isSuperAdmin;
  const allowedByMenu = !menuPath || canViewPath(menuPath);
  const allowedByPerm = !permission || can(permission);

  if (allowedBySuper && allowedByMenu && allowedByPerm) {
    return children;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto flex max-w-lg flex-col items-center justify-center rounded-3xl border border-danger/20 bg-card-2 px-5 py-12 text-center backdrop-blur-xl sm:px-8 sm:py-16"
    >
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-danger/30 bg-danger/15 text-danger">
        <Icon name="Lock" className="h-7 w-7" />
      </div>
      <p className="mt-5 text-xs font-semibold uppercase tracking-[0.25em] text-danger">403 Forbidden</p>
      <h1 className="mt-2 text-2xl font-bold text-foreground">Access Denied</h1>
      <p className="mt-2 text-sm text-muted">
        You do not have permission to view this page, or the menu item has been hidden or disabled for your account.
      </p>
      <Link
        href="/welcome"
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-primary to-accent px-5 py-2.5 text-sm font-medium text-on-primary shadow-lg shadow-primary/40 transition hover:brightness-110"
      >
        <Icon name="Home" className="h-4 w-4" />
        Back to Welcome
      </Link>
    </motion.div>
  );
}
