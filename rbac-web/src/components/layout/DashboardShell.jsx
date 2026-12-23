'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { APP_CONFIG } from '@/src/config/app.config';
import { RbacProvider, useRbac } from '@/src/rbac/RbacProvider';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { ChangePasswordModal } from './ChangePasswordModal';

function ShellInner({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, roles, project, projects, menus, refresh } = useRbac();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        const saved = window.localStorage.getItem(APP_CONFIG.storageKeys.sidebarCollapsed);
        if (saved === 'true') setCollapsed(true);
      } catch {
        // Ignore storage restrictions
      }
    });
    return () => cancelAnimationFrame(id);
  }, []);

  function toggleCollapse() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(APP_CONFIG.storageKeys.sidebarCollapsed, String(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  }

  async function handleLogout() {
    await fetch('/api/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="relative flex min-h-screen bg-background text-foreground">
      {/* Subtle ambient background glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-primary/[0.12] blur-3xl" />
        <div className="absolute -bottom-32 -right-32 h-[420px] w-[420px] rounded-full bg-accent/[0.09] blur-3xl" />
      </div>

      <Sidebar
        menus={menus}
        user={user}
        roles={roles}
        project={project}
        collapsed={collapsed}
        onToggleCollapse={toggleCollapse}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onLogout={handleLogout}
      />

      <div className="relative flex min-w-0 flex-1 flex-col">
        <Topbar
          user={user}
          roles={roles}
          project={project}
          projects={projects}
          onOpenMobile={() => setMobileOpen(true)}
          onOpenPassword={() => setPasswordOpen(true)}
          onLogout={handleLogout}
          onProjectSwitched={refresh}
        />

        <motion.main
          key={pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="w-full flex-1 px-3 py-4 sm:px-4 sm:py-5 lg:px-5"
        >
          <div className="w-full min-w-0">{children}</div>
        </motion.main>
      </div>

      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  );
}

export function DashboardShell({ initialData, children }) {
  return (
    <RbacProvider initialData={initialData}>
      <ShellInner>{children}</ShellInner>
    </RbacProvider>
  );
}
