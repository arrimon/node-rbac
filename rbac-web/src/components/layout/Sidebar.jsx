'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import { APP_CONFIG } from '@/src/config/app.config';
import { Icon } from '@/src/components/ui/Icon';

function hasActiveDescendant(menu, pathname) {
  if (!menu.children?.length) return false;
  return menu.children.some(
    (c) => (c.path && (pathname === c.path || pathname.startsWith(`${c.path}/`))) || hasActiveDescendant(c, pathname),
  );
}

function SidebarItem({ menu, pathname, collapsed, depth = 0, onNavigate }) {
  const hasChildren = Boolean(menu.children?.length);
  const isActive = Boolean(menu.path && (pathname === menu.path || pathname.startsWith(`${menu.path}/`)));
  const childActive = hasActiveDescendant(menu, pathname);
  const [openOverride, setOpenOverride] = useState(null);
  const expanded = openOverride !== null ? openOverride : (childActive || menu.slug === 'settings');

  const baseClass = `group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
    isActive
      ? 'bg-gradient-to-r from-primary/30 to-accent/20 text-foreground shadow-inner shadow-primary/20'
      : childActive && !expanded
        ? 'bg-card-hover text-foreground'
        : 'text-muted hover:bg-card hover:text-foreground'
  }`;

  const iconEl = (
    <span className={`flex h-5 w-5 shrink-0 items-center justify-center ${isActive ? 'text-accent-text' : 'text-muted group-hover:text-foreground'}`}>
      <Icon name={menu.icon || 'Circle'} className="h-[18px] w-[18px]" />
    </span>
  );

  if (hasChildren) {
    return (
      <div className="space-y-0.5">
        <button
          type="button"
          onClick={() => setOpenOverride(!expanded)}
          title={collapsed ? menu.title : undefined}
          className={`${baseClass} ${collapsed ? 'justify-center px-2' : ''}`}
          style={!collapsed && depth > 0 ? { paddingLeft: `${depth * 14 + 12}px` } : undefined}
        >
          {iconEl}
          {!collapsed && (
            <>
              <span className="flex-1 truncate text-left">{menu.title}</span>
              <motion.span animate={{ rotate: expanded ? 180 : 0 }} transition={{ duration: 0.2 }}>
                <Icon name="ChevronDown" className="h-4 w-4 text-subtle" />
              </motion.span>
            </>
          )}
        </button>

        <AnimatePresence initial={false}>
          {expanded && !collapsed && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: 'easeInOut' }}
              className="overflow-hidden"
            >
              <div className="ml-3 space-y-0.5 border-l border-line pl-2 py-0.5">
                {menu.children.map((child) => (
                  <SidebarItem
                    key={child._id || child.slug || child.title}
                    menu={child}
                    pathname={pathname}
                    collapsed={false}
                    depth={0}
                    onNavigate={onNavigate}
                  />
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {collapsed && (
          <div className="hidden" aria-hidden="true" />
        )}
      </div>
    );
  }

  return (
    <Link
      href={menu.path || '#'}
      onClick={onNavigate}
      title={collapsed ? menu.title : undefined}
      className={`${baseClass} ${collapsed ? 'justify-center px-2' : ''}`}
      style={!collapsed && depth > 0 ? { paddingLeft: `${depth * 14 + 12}px` } : undefined}
    >
      {isActive && (
        <motion.span
          layoutId="sidebar-active-pill"
          className="absolute inset-y-1.5 left-0 w-1 rounded-full bg-gradient-to-b from-primary to-accent"
        />
      )}
      {iconEl}
      {!collapsed && <span className="truncate">{menu.title}</span>}
    </Link>
  );
}

function SidebarContent({
  menus,
  user,
  roles,
  project,
  collapsed,
  onToggleCollapse,
  onLogout,
  onNavigate,
  isMobile = false,
}) {
  const pathname = usePathname();
  const initials = (user?.name || user?.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="flex h-full flex-col bg-surface/90 backdrop-blur-xl">
      {/* Brand header */}
      <div className={`flex h-16 shrink-0 items-center border-b border-line px-4 ${collapsed ? 'justify-center' : 'justify-between'}`}>
        <Link href="/welcome" onClick={onNavigate} className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent text-on-primary shadow-lg shadow-primary/60">
            <Icon name="Shield" className="h-4.5 w-4.5" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-foreground">{APP_CONFIG.name}</p>
              <p className="truncate text-[11px] text-muted">{project?.name || APP_CONFIG.projectKey}</p>
            </div>
          )}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={onNavigate}
            className="rounded-lg p-1.5 text-muted hover:bg-card-hover hover:text-foreground"
            aria-label="Close navigation menu"
          >
            <Icon name="X" className="h-5 w-5" />
          </button>
        ) : !collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="rounded-lg p-1.5 text-muted transition hover:bg-card-hover hover:text-foreground"
            aria-label="Collapse sidebar"
          >
            <Icon name="PanelLeftClose" className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Expand button when collapsed on desktop */}
      {!isMobile && collapsed && (
        <div className="flex justify-center border-b border-line-soft py-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="rounded-lg p-1.5 text-muted transition hover:bg-card-hover hover:text-foreground"
            aria-label="Expand sidebar"
          >
            <Icon name="PanelLeftOpen" className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Navigation items */}
      <nav aria-label="Main Navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {menus.length === 0 ? (
          !collapsed && (
            <p className="px-3 py-4 text-xs text-subtle">
              No menu items assigned for this project yet.
            </p>
          )
        ) : (
          menus.map((menu) => (
            <SidebarItem
              key={menu._id || menu.slug || menu.title}
              menu={menu}
              pathname={pathname}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          ))
        )}
      </nav>

      {/* Bottom user info & logout */}
      <div className="shrink-0 border-t border-line p-3">
        <div className={`flex items-center gap-3 rounded-2xl border border-line bg-card-2 p-2.5 ${collapsed ? 'justify-center' : ''}`}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary/40 to-accent/40 text-xs font-bold text-foreground border border-line">
            {initials}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-foreground">{user?.name || 'User'}</p>
              <p className="truncate text-[11px] text-muted">
                {user?.isSuperAdmin ? 'Super Admin' : (roles?.[0]?.name || user?.email)}
              </p>
            </div>
          )}
          {!collapsed && (
            <button
              type="button"
              onClick={onLogout}
              title="Log out"
              aria-label="Log out"
              className="rounded-lg p-1.5 text-muted transition hover:bg-danger/15 hover:text-danger"
            >
              <Icon name="LogOut" className="h-4 w-4" />
            </button>
          )}
        </div>
        {collapsed && (
          <button
            type="button"
            onClick={onLogout}
            title="Log out"
            aria-label="Log out"
            className="mt-2 flex w-full items-center justify-center rounded-xl p-2 text-muted transition hover:bg-danger/15 hover:text-danger"
          >
            <Icon name="LogOut" className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

export function Sidebar({
  menus,
  user,
  roles,
  project,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onLogout,
}) {
  return (
    <>
      {/* Desktop fixed sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 72 : 244 }}
        transition={{ duration: 0.22, ease: 'easeInOut' }}
        className="sticky top-0 hidden h-screen shrink-0 border-r border-line lg:block"
      >
        <SidebarContent
          menus={menus}
          user={user}
          roles={roles}
          project={project}
          collapsed={collapsed}
          onToggleCollapse={onToggleCollapse}
          onLogout={onLogout}
        />
      </motion.aside>

      {/* Mobile slide-in drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseMobile}
              className="absolute inset-0 bg-background/75 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              className="relative z-10 h-full w-[min(18rem,85vw)] border-r border-line shadow-2xl"
            >
              <SidebarContent
                menus={menus}
                user={user}
                roles={roles}
                project={project}
                collapsed={false}
                isMobile
                onNavigate={onCloseMobile}
                onLogout={onLogout}
              />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
