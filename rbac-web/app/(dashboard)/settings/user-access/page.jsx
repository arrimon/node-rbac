'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { apiRequest } from '@/src/lib/api';
import { RouteGuard } from '@/src/rbac/RouteGuard';
import { Can } from '@/src/rbac/Can';
import { useRbac } from '@/src/rbac/RbacProvider';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  GlassCard,
  Input,
  PageHeader,
  Select,
  SkeletonRows,
  Switch,
} from '@/src/components/ui/Primitives';
import { useToast } from '@/src/components/ui/Toast';

function UserAccessContent() {
  const searchParams = useSearchParams();
  const initialUserId = searchParams.get('userId') || '';
  const { refresh } = useRbac();
  const toast = useToast();

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [allPerms, setAllPerms] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState(initialUserId);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [roleIds, setRoleIds] = useState([]);
  const [allowList, setAllowList] = useState([]);
  const [denyList, setDenyList] = useState([]);
  const [isActive, setIsActive] = useState(true);
  const [effective, setEffective] = useState(null);

  const [newAllowKey, setNewAllowKey] = useState('');
  const [newAllowExpiry, setNewAllowExpiry] = useState('');
  const [newDenyKey, setNewDenyKey] = useState('');

  useEffect(() => {
    Promise.all([
      apiRequest('/admin/users?limit=100'),
      apiRequest('/admin/roles?limit=100'),
      apiRequest('/admin/permissions/all'),
    ])
      .then(([u, r, p]) => {
        setUsers(u.items || []);
        setRoles(r.items || []);
        setAllPerms(p.items || []);
      })
      .catch((err) => toast.error(err.message));
  }, [toast]);

  const loadAccess = useCallback(async (userId) => {
    if (!userId) {
      setEffective(null);
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest(`/admin/users/${userId}/access`);
      const m = data.membership || {};
      setRoleIds((m.roleIds || []).map(String));
      setAllowList((m.allow || []).map((a) => ({
        key: a.key,
        expiresAt: a.expiresAt ? new Date(a.expiresAt).toISOString().slice(0, 16) : '',
      })));
      setDenyList([...(m.deny || [])]);
      setIsActive(m.isActive !== false);
      setEffective(data.effective || null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const t = setTimeout(() => loadAccess(selectedUserId), 0);
    return () => clearTimeout(t);
  }, [selectedUserId, loadAccess]);

  function addAllow() {
    if (!newAllowKey) return;
    setAllowList((prev) => {
      const filtered = prev.filter((a) => a.key !== newAllowKey);
      return [...filtered, { key: newAllowKey, expiresAt: newAllowExpiry }];
    });
    setNewAllowKey('');
    setNewAllowExpiry('');
  }

  function addDeny() {
    if (!newDenyKey) return;
    setDenyList((prev) => (prev.includes(newDenyKey) ? prev : [...prev, newDenyKey]));
    setNewDenyKey('');
  }

  async function handleSave() {
    if (!selectedUserId) return;
    setSaving(true);
    try {
      const data = await apiRequest(`/admin/users/${selectedUserId}/access`, {
        method: 'PUT',
        body: {
          roleIds,
          allow: allowList.map((a) => ({
            key: a.key,
            expiresAt: a.expiresAt ? new Date(a.expiresAt).toISOString() : null,
          })),
          deny: denyList,
          isActive,
        },
      });
      setEffective(data.effective || null);
      toast.success('User access updated');
      await refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Access"
        description="Assign roles, temporary allow overrides with expiry, and explicit denies (deny always wins)."
        icon="UserCog"
        actions={
          selectedUserId && (
            <Can permission="user.manage">
              <Button icon="Check" loading={saving} onClick={handleSave}>Save Access</Button>
            </Can>
          )
        }
      />

      <GlassCard className="p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full sm:max-w-md">
            <Field label="Select User">
              <Select value={selectedUserId} onChange={(e) => setSelectedUserId(e.target.value)}>
                <option value="">Choose a user...</option>
                {users.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name} — {u.email}{u.isSuperAdmin ? ' (Super Admin)' : ''}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {selectedUserId && (
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Switch checked={isActive} onChange={setIsActive} label="Project membership active" />
              Membership active
            </div>
          )}
        </div>
      </GlassCard>

      {!selectedUserId ? (
        <GlassCard className="p-8">
          <EmptyState icon="UserCog" title="No user selected" description="Pick a user above to manage their project roles, overrides, and effective access." />
        </GlassCard>
      ) : loading ? (
        <GlassCard><SkeletonRows rows={6} /></GlassCard>
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          {/* Editor column */}
          <div className="space-y-6 lg:col-span-3">
            {/* Roles */}
            <GlassCard className="p-5 space-y-3">
              <h2 className="text-sm font-semibold text-white">Assigned Roles</h2>
              <div className="flex flex-wrap gap-2">
                {roles.length === 0 ? (
                  <p className="text-xs text-slate-500">No active roles in this project.</p>
                ) : (
                  roles.map((r) => {
                    const checked = roleIds.includes(String(r._id));
                    return (
                      <button
                        key={r._id}
                        type="button"
                        onClick={() => setRoleIds((prev) => (
                          checked ? prev.filter((id) => id !== String(r._id)) : [...prev, String(r._id)]
                        ))}
                        className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                          checked
                            ? 'border-cyan-400/50 bg-gradient-to-r from-violet-600/25 to-cyan-500/25 text-white'
                            : 'border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/[0.07]'
                        }`}
                      >
                        {r.name}
                      </button>
                    );
                  })
                )}
              </div>
            </GlassCard>

            {/* Extra Allow with optional expiry */}
            <GlassCard className="p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-emerald-300">Extra Allow (Optional Expiry)</h2>
                <p className="text-xs text-slate-400">Grants permissions beyond assigned roles. Leave expiry empty for permanent allow.</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-[1fr_190px_auto]">
                <Select value={newAllowKey} onChange={(e) => setNewAllowKey(e.target.value)}>
                  <option value="">Select permission...</option>
                  {allPerms.map((p) => (
                    <option key={p._id} value={p.key}>{p.key}</option>
                  ))}
                </Select>
                <Input
                  type="datetime-local"
                  value={newAllowExpiry}
                  onChange={(e) => setNewAllowExpiry(e.target.value)}
                  aria-label="Allow expiry"
                />
                <Button variant="secondary" icon="Plus" onClick={addAllow} disabled={!newAllowKey}>Add</Button>
              </div>

              {allowList.length === 0 ? (
                <p className="text-xs text-slate-500">No extra allow overrides.</p>
              ) : (
                <div className="space-y-2">
                  {allowList.map((item) => (
                    <div key={item.key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs">
                      <span className="font-mono text-emerald-200">{item.key}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400">{item.expiresAt ? `Expires ${item.expiresAt.replace('T', ' ')}` : 'Permanent'}</span>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon="X"
                          onClick={() => setAllowList((prev) => prev.filter((a) => a.key !== item.key))}
                          aria-label={`Remove ${item.key}`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>

            {/* Explicit Deny */}
            <GlassCard className="p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-rose-300">Explicit Deny (Always Wins)</h2>
                <p className="text-xs text-slate-400">Blocks permissions even if granted by a role or allow override.</p>
              </div>
              <div className="flex gap-2">
                <Select value={newDenyKey} onChange={(e) => setNewDenyKey(e.target.value)}>
                  <option value="">Select permission...</option>
                  {allPerms.map((p) => (
                    <option key={p._id} value={p.key}>{p.key}</option>
                  ))}
                </Select>
                <Button variant="danger" icon="Ban" onClick={addDeny} disabled={!newDenyKey}>Deny</Button>
              </div>

              {denyList.length === 0 ? (
                <p className="text-xs text-slate-500">No explicit denies.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {denyList.map((key) => (
                    <span
                      key={key}
                      className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 font-mono text-xs text-rose-200"
                    >
                      {key}
                      <button
                        type="button"
                        onClick={() => setDenyList((prev) => prev.filter((k) => k !== key))}
                        className="opacity-70 hover:opacity-100"
                        aria-label={`Remove deny ${key}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </GlassCard>
          </div>

          {/* Effective permission preview */}
          <GlassCard className="p-5 lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Effective Access Preview</h2>
              <Badge tone="cyan">{effective?.effective?.length || 0} granted</Badge>
            </div>
            <p className="text-xs text-slate-400">
              Calculated server-side: roles + active allow − deny.
            </p>

            {effective?.isSuperAdmin && (
              <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 py-2 text-xs text-violet-200">
                Super Admin holds all active permissions in every project.
              </div>
            )}

            <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
              {Object.entries(effective?.sources || {}).length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No active or overridden permissions yet.</p>
              ) : (
                Object.entries(effective.sources).map(([key, info]) => {
                  const tone = info.source === 'deny'
                    ? 'rose'
                    : info.source === 'expired_allow'
                      ? 'amber'
                      : info.source === 'super_admin'
                        ? 'violet'
                        : info.source === 'allow' || info.source === 'role+allow'
                          ? 'emerald'
                          : 'cyan';
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs"
                    >
                      <span className="truncate font-mono text-[11px] text-slate-200">{key}</span>
                      <Badge tone={tone} className="shrink-0 capitalize">
                        {info.source.replace('_', ' ')}
                      </Badge>
                    </div>
                  );
                })
              )}
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
}

export default function UserAccessPage() {
  return (
    <RouteGuard menuPath="/settings/user-access" permission={['user.view', 'user.manage']}>
      <Suspense fallback={<GlassCard><SkeletonRows rows={6} /></GlassCard>}>
        <UserAccessContent />
      </Suspense>
    </RouteGuard>
  );
}
