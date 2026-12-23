'use client';

import { useState, useRef, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import { Icon } from '@/src/components/ui/Icon';
import { useToast } from '@/src/components/ui/Toast';

function formatSegment(seg) {
  return seg
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function Topbar({ user, roles, project, projects, onOpenMobile, onOpenPassword, onLogout, onProjectSwitched }) {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const [profileOpen, setProfileOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const onClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const segments = pathname.split('/').filter(Boolean);

  async function handleProjectChange(e) {
    const nextKey = e.target.value;
    if (!nextKey || nextKey === project?.key) return;
    setSwitching(true);
    try {
      const res = await fetch('/api/project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectKey: nextKey }),
      });
      if (!res.ok) throw new Error('Failed to switch project');
      await onProjectSwitched?.();
      router.refresh();
      toast.success(`Switched to ${nextKey}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSwitching(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-white/[0.08] bg-slate-950/75 px-4 backdrop-blur-xl sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Open navigation menu"
        >
          <Icon name="Menu" className="h-5 w-5" />
        </button>

        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
          <span className="hidden text-slate-500 sm:inline">{project?.name || 'Workspace'}</span>
          {segments.map((seg, i) => (
            <span key={`${seg}-${i}`} className="flex min-w-0 items-center gap-1.5">
              {(i > 0 || true) && (
                <Icon name="ChevronRight" className={`h-3.5 w-3.5 shrink-0 text-slate-600 ${i === 0 ? 'hidden sm:block' : ''}`} />
              )}
              <span className={`truncate ${i === segments.length - 1 ? 'font-medium text-white' : 'text-slate-400'}`}>
                {formatSegment(seg)}
              </span>
            </span>
          ))}
        </nav>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        {/* Project switcher */}
        {projects?.length > 1 ? (
          <div className="relative flex items-center">
            <Icon name="FolderKanban" className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-cyan-400" />
            <select
              value={project?.key || ''}
              onChange={handleProjectChange}
              disabled={switching}
              aria-label="Switch project"
              className="rounded-xl border border-white/10 bg-white/[0.04] py-1.5 pl-8 pr-7 text-xs font-medium text-slate-200 outline-none transition hover:bg-white/[0.08] focus:border-violet-400"
            >
              {projects.map((p) => (
                <option key={p._id} value={p.key} className="bg-slate-900 text-white">
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        ) : project ? (
          <span className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-300 sm:inline-flex">
            <Icon name="FolderKanban" className="h-3.5 w-3.5 text-cyan-400" />
            {project.name}
          </span>
        ) : null}

        {/* Profile menu */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-left transition hover:bg-white/[0.08]"
            aria-expanded={profileOpen}
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-cyan-500 text-xs font-bold text-white">
              {(user?.name || 'U')[0].toUpperCase()}
            </div>
            <div className="hidden sm:block">
              <p className="max-w-[120px] truncate text-xs font-medium text-white leading-none">{user?.name || 'User'}</p>
              <p className="mt-0.5 text-[10px] text-slate-400 leading-none">
                {user?.isSuperAdmin ? 'Super Admin' : (roles?.[0]?.name || 'Member')}
              </p>
            </div>
            <Icon name="ChevronDown" className="h-3.5 w-3.5 text-slate-400" />
          </button>

          <AnimatePresence>
            {profileOpen && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-white/10 bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur-xl"
              >
                <div className="border-b border-white/[0.08] px-3 py-2.5">
                  <p className="truncate text-xs font-semibold text-white">{user?.name}</p>
                  <p className="truncate text-[11px] text-slate-400">{user?.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onOpenPassword?.();
                  }}
                  className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-slate-200 transition hover:bg-white/[0.08]"
                >
                  <Icon name="Key" className="h-3.5 w-3.5 text-violet-300" />
                  Change Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onLogout?.();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-rose-300 transition hover:bg-rose-500/15"
                >
                  <Icon name="LogOut" className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
