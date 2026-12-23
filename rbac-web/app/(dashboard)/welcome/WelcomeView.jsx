'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { useRbac } from '@/src/rbac/RbacProvider';
import { apiRequest } from '@/src/lib/api';
import { Icon } from '@/src/components/ui/Icon';
import { Badge, GlassCard } from '@/src/components/ui/Primitives';

function useCountUp(target, duration = 700) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (typeof target !== 'number' || !Number.isFinite(target)) return undefined;
    const start = performance.now();
    let raf;
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setVal(Math.round(target * eased));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}

function StatCard({ label, value, icon, gradient, delay = 0 }) {
  const animated = useCountUp(value);
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
      whileHover={{ y: -4 }}
      className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl transition hover:border-white/20"
    >
      <div className={`pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full opacity-20 blur-2xl transition group-hover:opacity-35 ${gradient}`} />
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-white tabular-nums">{animated}</p>
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-white ${gradient}`}>
          <Icon name={icon} className="h-5 w-5" />
        </div>
      </div>
    </motion.div>
  );
}

function flattenQuickActions(menus, out = []) {
  for (const m of menus || []) {
    if (m.path && m.path !== '/welcome') {
      out.push(m);
    }
    if (m.children?.length) flattenQuickActions(m.children, out);
  }
  return out;
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function formatRelative(dateStr) {
  if (!dateStr) return '';
  const diff = Math.max(0, Date.now() - new Date(dateStr).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function WelcomeView() {
  const { user, roles, project, menus, isSuperAdmin } = useRbac();
  const [dashboard, setDashboard] = useState({ stats: {}, recentActivity: null });
  const [loading, setLoading] = useState(true);
  const [greeting, setGreeting] = useState('Welcome back');

  useEffect(() => {
    const id = requestAnimationFrame(() => setGreeting(getGreeting()));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest('/me/dashboard')
      .then((data) => {
        if (active) setDashboard(data || { stats: {}, recentActivity: null });
      })
      .catch(() => {
        if (active) setDashboard({ stats: {}, recentActivity: null });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [project?.key]);

  const quickActions = useMemo(() => flattenQuickActions(menus), [menus]);

  const statDefs = [
    { key: 'activeUsers', label: 'Active Users', icon: 'Users', gradient: 'bg-gradient-to-br from-violet-600 to-indigo-500' },
    { key: 'activeRoles', label: 'Active Roles', icon: 'Shield', gradient: 'bg-gradient-to-br from-cyan-500 to-sky-500' },
    { key: 'activePermissions', label: 'Permissions', icon: 'KeyRound', gradient: 'bg-gradient-to-br from-fuchsia-600 to-violet-500' },
    { key: 'activeMenus', label: 'Menus', icon: 'ListTree', gradient: 'bg-gradient-to-br from-emerald-500 to-cyan-500' },
    { key: 'activeProjects', label: 'Projects', icon: 'FolderKanban', gradient: 'bg-gradient-to-br from-amber-500 to-orange-500' },
    { key: 'activeSessions', label: 'Active Sessions', icon: 'Activity', gradient: 'bg-gradient-to-br from-rose-500 to-pink-500' },
  ].filter((def) => typeof dashboard.stats?.[def.key] === 'number');

  return (
    <div className="space-y-6">
      {/* Animated gradient hero */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-violet-600/25 via-slate-900/80 to-cyan-500/20 p-7 sm:p-9 backdrop-blur-xl"
      >
        <motion.div
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-cyan-500/25 blur-3xl"
          animate={{ x: [0, -25, 0], y: [0, 20, 0] }}
          transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="pointer-events-none absolute -bottom-20 left-10 h-64 w-64 rounded-full bg-violet-600/30 blur-3xl"
          animate={{ x: [0, 30, 0], y: [0, -18, 0] }}
          transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
        />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs font-medium text-cyan-200">
              <Icon name="Sparkles" className="h-3.5 w-3.5" />
              <span>{project?.name || 'Workspace'}</span>
            </div>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {greeting},{' '}
              <span className="bg-gradient-to-r from-violet-300 via-white to-cyan-300 bg-clip-text text-transparent">
                {user?.name || 'there'}
              </span>
            </h1>
            <p className="mt-2 max-w-xl text-sm text-slate-300">
              Everything you can access for this project is ready in your sidebar and quick actions below.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {isSuperAdmin && <Badge tone="violet"><Icon name="Shield" className="h-3 w-3" /> Super Admin</Badge>}
              {(roles || []).map((r) => (
                <Badge key={r._id} tone="cyan">{r.name}</Badge>
              ))}
              {!isSuperAdmin && (!roles || roles.length === 0) && (
                <Badge tone="slate">Member</Badge>
              )}
            </div>
          </div>

          {quickActions.some((m) => m.path === '/settings/menu-access') && (
            <Link
              href="/settings/menu-access"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-violet-950/40 transition hover:brightness-110"
            >
              <Icon name="ToggleRight" className="h-4 w-4" />
              Manage Menu Access
            </Link>
          )}
        </div>
      </motion.section>

      {/* Permission-gated real stat cards */}
      {!loading && statDefs.length > 0 && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {statDefs.map((def, i) => (
            <StatCard
              key={def.key}
              label={def.label}
              value={dashboard.stats[def.key]}
              icon={def.icon}
              gradient={def.gradient}
              delay={i * 0.05}
            />
          ))}
        </section>
      )}

      {loading && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
          ))}
        </section>
      )}

      {/* Quick actions + Recent activity */}
      <div className={`grid gap-6 ${Array.isArray(dashboard.recentActivity) ? 'lg:grid-cols-5' : 'lg:grid-cols-1'}`}>
        <section className={Array.isArray(dashboard.recentActivity) ? 'lg:col-span-3' : ''}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Quick Actions</h2>
            <span className="text-xs text-slate-500">{quickActions.length} accessible</span>
          </div>

          {quickActions.length === 0 ? (
            <GlassCard className="p-8 text-center text-sm text-slate-400">
              No modules are assigned to your account in this project yet.
            </GlassCard>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {quickActions.map((menu, i) => (
                <motion.div
                  key={menu._id || menu.path}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.08 + i * 0.04 }}
                  whileHover={{ y: -3 }}
                >
                  <Link
                    href={menu.path}
                    className="group flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-xl transition hover:border-violet-400/40 hover:bg-white/[0.07]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-violet-600/25 to-cyan-500/20 text-cyan-200 transition group-hover:scale-105">
                        <Icon name={menu.icon || 'Circle'} className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{menu.title}</p>
                        <p className="truncate text-xs text-slate-500">{menu.path}</p>
                      </div>
                    </div>
                    <Icon
                      name="ArrowRight"
                      className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-1 group-hover:text-cyan-300"
                    />
                  </Link>
                </motion.div>
              ))}
            </div>
          )}
        </section>

        {Array.isArray(dashboard.recentActivity) && (
          <section className="lg:col-span-2">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Recent Activity</h2>
              <Link href="/settings/audit-logs" className="text-xs text-cyan-400 hover:underline">
                View all
              </Link>
            </div>
            <GlassCard className="divide-y divide-white/[0.06] overflow-hidden">
              {dashboard.recentActivity.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">No activity recorded yet.</p>
              ) : (
                dashboard.recentActivity.map((log) => (
                  <div key={log._id} className="flex items-start justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-100">{log.action}</p>
                      <p className="truncate text-[11px] text-slate-400">
                        {log.actor?.name || 'System'}
                        {log.targetType ? ` · ${log.targetType}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-500">{formatRelative(log.createdAt)}</span>
                  </div>
                ))
              )}
            </GlassCard>
          </section>
        )}
      </div>
    </div>
  );
}
