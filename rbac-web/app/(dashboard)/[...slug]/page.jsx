'use client';

import { usePathname } from 'next/navigation';
import { useRbac } from '@/src/rbac/RbacProvider';
import { RouteGuard } from '@/src/rbac/RouteGuard';
import { EmptyState, PageHeader } from '@/src/components/ui/Primitives';

function findMenu(menus, path) {
  for (const menu of menus) {
    if (menu.path === path) return menu;
    const child = findMenu(menu.children || [], path);
    if (child) return child;
  }
  return null;
}

/**
 * Shown for menus created in Settings that do not have their own page yet.
 * Add app/(dashboard)/<path>/page.jsx to replace it.
 */
export default function PlaceholderPage() {
  const pathname = usePathname();
  const { menus } = useRbac();
  const menu = findMenu(menus, pathname);

  return (
    <RouteGuard menuPath={pathname}>
      {menu ? (
        <div className="space-y-6">
          <PageHeader title={menu.title} description={`Menu path: ${menu.path}`} icon={menu.icon} />
          <EmptyState
            icon={menu.icon}
            title="This page is not built yet"
            description={`Create app/(dashboard)${menu.path}/page.jsx to add its content.`}
          />
        </div>
      ) : (
        <EmptyState icon="Layers" title="Page not found" description="No menu uses this address." />
      )}
    </RouteGuard>
  );
}
