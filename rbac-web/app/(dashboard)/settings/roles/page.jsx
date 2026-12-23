'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '@/src/lib/api';
import { RouteGuard } from '@/src/rbac/RouteGuard';
import { Can } from '@/src/rbac/Can';
import { useRbac } from '@/src/rbac/RbacProvider';
import { DataTable } from '@/src/components/ui/DataTable';
import { ConfirmDialog, Modal } from '@/src/components/ui/Modal';
import { Badge, Button, Field, Input, PageHeader, Switch, Textarea } from '@/src/components/ui/Primitives';
import { useToast } from '@/src/components/ui/Toast';

export default function RolesPage() {
  const { can, isSuperAdmin } = useRbac();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [allPerms, setAllPerms] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', permissions: [] });
  const [saving, setSaving] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [deactivating, setDeactivating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '15',
        search,
        includeInactive: String(includeInactive),
      });
      const data = await apiRequest(`/admin/roles?${qs.toString()}`);
      setItems(data.items || []);
      setPagination(data.pagination || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, search, includeInactive]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    apiRequest('/admin/permissions/all')
      .then((d) => setAllPerms(d.items || []))
      .catch(() => {});
  }, []);

  const groupedPerms = useMemo(() => {
    const map = {};
    for (const p of allPerms) {
      const mod = p.module || 'other';
      if (!map[mod]) map[mod] = [];
      map[mod].push(p);
    }
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [allPerms]);

  function openCreate() {
    setEditing(null);
    setForm({ name: '', description: '', permissions: [] });
    setFormOpen(true);
  }

  function openEdit(role) {
    setEditing(role);
    setForm({
      name: role.name || '',
      description: role.description || '',
      permissions: [...(role.permissions || [])],
    });
    setFormOpen(true);
  }

  function togglePerm(key) {
    if (!isSuperAdmin && !can(key)) return;
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(key)
        ? f.permissions.filter((k) => k !== key)
        : [...f.permissions, key],
    }));
  }

  function toggleModule(perms) {
    const ownedKeys = perms.filter((p) => isSuperAdmin || can(p.key)).map((p) => p.key);
    const allSelected = ownedKeys.length > 0 && ownedKeys.every((k) => form.permissions.includes(k));
    setForm((f) => {
      const set = new Set(f.permissions);
      for (const k of ownedKeys) {
        if (allSelected) set.delete(k);
        else set.add(k);
      }
      return { ...f, permissions: [...set] };
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/admin/roles/${editing._id}`, { method: 'PUT', body: form });
        toast.success('Role updated');
      } else {
        await apiRequest('/admin/roles', { method: 'POST', body: form });
        toast.success('Role created');
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate() {
    if (!deactivateTarget) return;
    setDeactivating(true);
    try {
      await apiRequest(`/admin/roles/${deactivateTarget._id}/deactivate`, { method: 'PATCH' });
      toast.success('Role deactivated');
      setDeactivateTarget(null);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeactivating(false);
    }
  }

  const columns = [
    {
      key: 'name',
      label: 'Role',
      render: (r) => (
        <div>
          <p className="font-medium text-white flex items-center gap-2">
            {r.name}
            {r.isSystem && <Badge tone="violet">System</Badge>}
          </p>
          {r.description && <p className="text-xs text-slate-400">{r.description}</p>}
        </div>
      ),
    },
    {
      key: 'permissions',
      label: 'Permissions',
      render: (r) => <Badge tone="cyan">{(r.permissions || []).length} assigned</Badge>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => r.isActive ? <Badge tone="emerald">Active</Badge> : <Badge tone="rose">Inactive</Badge>,
    },
    {
      key: 'actions',
      label: 'Actions',
      className: 'text-right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          <Can permission="role.manage">
            <Button variant="ghost" size="sm" icon="Pencil" onClick={() => openEdit(r)} aria-label="Edit role" />
            {r.isActive && (
              <Button
                variant="ghost"
                size="sm"
                icon="Ban"
                className="text-rose-300 hover:bg-rose-500/15"
                onClick={() => setDeactivateTarget(r)}
                aria-label="Deactivate role"
              />
            )}
          </Can>
        </div>
      ),
    },
  ];

  return (
    <RouteGuard menuPath="/settings/roles" permission={['role.view', 'role.manage']}>
      <div className="space-y-6">
        <PageHeader
          title="Roles"
          description="Group permissions by module and assign reusable roles to users."
          icon="Shield"
          actions={
            <Can permission="role.manage">
              <Button icon="Plus" onClick={openCreate}>New Role</Button>
            </Can>
          }
        />

        <DataTable
          columns={columns}
          items={items}
          loading={loading}
          error={error}
          onRetry={load}
          search={search}
          onSearchChange={(val) => { setSearch(val); setPage(1); }}
          searchPlaceholder="Search roles..."
          pagination={pagination}
          onPageChange={setPage}
          toolbarExtra={
            <label className="flex items-center gap-2 text-xs text-slate-400">
              <Switch checked={includeInactive} onChange={(v) => { setIncludeInactive(v); setPage(1); }} label="Show inactive" />
              Show inactive
            </label>
          }
        />

        <Modal
          open={formOpen}
          onClose={() => setFormOpen(false)}
          title={editing ? `Edit Role · ${editing.name}` : 'Create Role'}
          description="Permissions you do not own are locked to prevent privilege escalation."
          maxWidth="max-w-3xl"
        >
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Role Name">
                <Input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  required
                />
              </Field>
              <Field label="Description">
                <Textarea
                  rows={1}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
              </Field>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Permission Matrix ({form.permissions.length} selected)
                </h3>
              </div>

              <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1">
                {groupedPerms.map(([mod, perms]) => {
                  const ownedKeys = perms.filter((p) => isSuperAdmin || can(p.key)).map((p) => p.key);
                  const allOn = ownedKeys.length > 0 && ownedKeys.every((k) => form.permissions.includes(k));
                  return (
                    <div key={mod} className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                          {mod}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleModule(perms)}
                          disabled={ownedKeys.length === 0}
                          className="text-xs text-cyan-400 transition hover:underline disabled:opacity-40"
                        >
                          {allOn ? 'Clear module' : 'Select all'}
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {perms.map((p) => {
                          const locked = !isSuperAdmin && !can(p.key);
                          const checked = form.permissions.includes(p.key);
                          return (
                            <label
                              key={p._id}
                              className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs transition ${
                                checked
                                  ? 'border-cyan-400/40 bg-cyan-500/10 text-white'
                                  : 'border-white/[0.07] bg-white/[0.02] text-slate-300'
                              } ${locked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer hover:bg-white/[0.06]'}`}
                            >
                              <div className="min-w-0">
                                <p className="truncate font-mono text-[11px]">{p.key}</p>
                                {p.label && <p className="truncate text-[10px] text-slate-400">{p.label}</p>}
                              </div>
                              <Switch
                                checked={checked}
                                disabled={locked}
                                onChange={() => togglePerm(p.key)}
                                label={p.key}
                              />
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>{editing ? 'Save Role' : 'Create Role'}</Button>
            </div>
          </form>
        </Modal>

        <ConfirmDialog
          open={Boolean(deactivateTarget)}
          onClose={() => setDeactivateTarget(null)}
          onConfirm={handleDeactivate}
          loading={deactivating}
          title="Deactivate Role?"
          description={deactivateTarget ? `Users holding "${deactivateTarget.name}" will immediately lose permissions granted only by this role.` : ''}
          confirmLabel="Deactivate"
        />
      </div>
    </RouteGuard>
  );
}
