'use client';

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { apiRequest } from '@/src/lib/api';

const RbacContext = createContext(null);

function flattenMenuPaths(menus, out = new Set()) {
  for (const menu of menus || []) {
    if (menu.path) out.add(menu.path);
    if (menu.children?.length) flattenMenuPaths(menu.children, out);
  }
  return out;
}

export function RbacProvider({ initialData, children }) {
  const [session, setSession] = useState(initialData);

  const refresh = useCallback(async () => {
    const data = await apiRequest('/me');
    setSession(data);
    return data;
  }, []);

  const permSet = useMemo(() => new Set(session?.permissions || []), [session?.permissions]);
  const menuPaths = useMemo(() => flattenMenuPaths(session?.menus || []), [session?.menus]);

  const can = useCallback((permission) => {
    if (!permission) return true;
    if (session?.user?.isSuperAdmin) return true;
    if (Array.isArray(permission)) {
      return permission.some((p) => permSet.has(p));
    }
    return permSet.has(permission);
  }, [permSet, session?.user?.isSuperAdmin]);

  const canViewPath = useCallback((path) => {
    if (!path) return true;
    if (session?.user?.isSuperAdmin) return true;
    return menuPaths.has(path);
  }, [menuPaths, session?.user?.isSuperAdmin]);

  const value = useMemo(() => ({
    user: session?.user || null,
    project: session?.project || null,
    projects: session?.projects || [],
    roles: session?.roles || [],
    permissions: session?.permissions || [],
    menus: session?.menus || [],
    isSuperAdmin: Boolean(session?.user?.isSuperAdmin),
    can,
    canViewPath,
    refresh,
  }), [session, can, canViewPath, refresh]);

  return <RbacContext.Provider value={value}>{children}</RbacContext.Provider>;
}

export function useRbac() {
  const ctx = useContext(RbacContext);
  if (!ctx) throw new Error('useRbac must be used within RbacProvider');
  return ctx;
}

export function usePermission(permission) {
  const { can, isSuperAdmin, permissions } = useRbac();
  if (permission !== undefined) return can(permission);
  return { can, isSuperAdmin, permissions };
}
