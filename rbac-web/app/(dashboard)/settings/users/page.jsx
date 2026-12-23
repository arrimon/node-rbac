'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiRequest } from '@/src/lib/api';
import { RouteGuard } from '@/src/rbac/RouteGuard';
import { Can } from '@/src/rbac/Can';
import { useRbac } from '@/src/rbac/RbacProvider';
import { DataTable } from '@/src/components/ui/DataTable';
import { ConfirmDialog, Modal } from '@/src/components/ui/Modal';
import { Badge, Button, Field, Input, PageHeader, Switch } from '@/src/components/ui/Primitives';
import { useToast } from '@/src/components/ui/Toast';

export default function UsersPage() {
  const { isSuperAdmin } = useRbac();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [roles, setRoles] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', password: '', isSuperAdmin: false, roleIds: [] });
  const [saving, setSaving] = useState(false);

  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);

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
      const data = await apiRequest(`/admin/users?${qs.toString()}`);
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
    apiRequest('/admin/roles?limit=100')
      .then((d) => setRoles(d.items || []))
      .catch(() => {});
  }, []);

  function openCreate() {
    setEditing(null);
    setForm({ name: '', email: '', password: '', isSuperAdmin: false, roleIds: [] });
    setFormOpen(true);
  }

  function openEdit(user) {
    setEditing(user);
    setForm({
      name: user.name || '',
      email: user.email || '',
      password: '',
      isSuperAdmin: Boolean(user.isSuperAdmin),
      roleIds: [],
    });
    setFormOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/admin/users/${editing._id}`, {
          method: 'PUT',
          body: {
            name: form.name,
            email: form.email,
            ...(isSuperAdmin ? { isSuperAdmin: form.isSuperAdmin } : {}),
          },
        });
        toast.success('User updated');
      } else {
        await apiRequest('/admin/users', {
          method: 'POST',
          body: {
            name: form.name,
            email: form.email,
            password: form.password,
            roleIds: form.roleIds,
            ...(isSuperAdmin ? { isSuperAdmin: form.isSuperAdmin } : {}),
          },
        });
        toast.success('User created');
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    if (!resetTarget) return;
    setResetting(true);
    try {
      await apiRequest(`/admin/users/${resetTarget._id}/reset-password`, {
        method: 'POST',
        body: { newPassword },
      });
      toast.success('Password reset and sessions revoked');
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setResetting(false);
    }
  }

  async function handleDeactivate() {
    if (!deactivateTarget) return;
    setDeactivating(true);
    try {
      await apiRequest(`/admin/users/${deactivateTarget._id}/deactivate`, { method: 'PATCH' });
      toast.success('User deactivated and sessions revoked');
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
      label: 'User',
      render: (u) => (
        <div>
          <p className="font-medium text-white flex items-center gap-2">
            {u.name}
            {u.isSuperAdmin && <Badge tone="violet">Super Admin</Badge>}
          </p>
          <p className="text-xs text-slate-400">{u.email}</p>
        </div>
      ),
    },
    {
      key: 'roles',
      label: 'Roles',
      render: (u) => (
        <div className="flex flex-wrap gap-1">
          {(u.membership?.roles || []).length > 0 ? (
            u.membership.roles.map((r) => <Badge key={r._id} tone="cyan">{r.name}</Badge>)
          ) : (
            <span className="text-xs text-slate-500">No project role</span>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (u) => u.isActive ? <Badge tone="emerald">Active</Badge> : <Badge tone="rose">Inactive</Badge>,
    },
    {
      key: 'actions',
      label: 'Actions',
      className: 'text-right',
      render: (u) => (
        <div className="flex items-center justify-end gap-1.5">
          <Can permission="user.manage">
            <Link
              href={`/settings/user-access?userId=${u._id}`}
              className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-cyan-200 transition hover:bg-white/10"
            >
              Access
            </Link>
            <Button variant="ghost" size="sm" icon="Pencil" onClick={() => openEdit(u)} aria-label="Edit user" />
          </Can>
          <Can permission={['user.reset_password', 'user.manage']}>
            <Button
              variant="ghost"
              size="sm"
              icon="Key"
              onClick={() => { setResetTarget(u); setNewPassword(''); }}
              aria-label="Reset password"
            />
          </Can>
          <Can permission="user.manage">
            {u.isActive && (
              <Button
                variant="ghost"
                size="sm"
                icon="Ban"
                className="text-rose-300 hover:bg-rose-500/15 hover:text-rose-200"
                onClick={() => setDeactivateTarget(u)}
                aria-label="Deactivate user"
              />
            )}
          </Can>
        </div>
      ),
    },
  ];

  return (
    <RouteGuard menuPath="/settings/users" permission={['user.view', 'user.manage']}>
      <div className="space-y-6">
        <PageHeader
          title="Users"
          description="Create accounts, assign starter roles, reset passwords, and deactivate users."
          icon="Users"
          actions={
            <Can permission="user.manage">
              <Button icon="Plus" onClick={openCreate}>New User</Button>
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
          searchPlaceholder="Search by name or email..."
          pagination={pagination}
          onPageChange={setPage}
          toolbarExtra={
            <label className="flex items-center gap-2 text-xs text-slate-400">
              <Switch checked={includeInactive} onChange={(v) => { setIncludeInactive(v); setPage(1); }} label="Show inactive" />
              Show inactive
            </label>
          }
        />

        <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit User' : 'Create User'}>
          <form onSubmit={handleSave} className="space-y-4">
            <Field label="Full Name">
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
              />
            </Field>
            <Field label="Email">
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                required
              />
            </Field>
            {!editing && (
              <>
                <Field label="Initial Password" hint="Minimum 8 characters">
                  <Input
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    minLength={8}
                    required
                  />
                </Field>
                {roles.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Assign Roles (current project)</span>
                    <div className="flex flex-wrap gap-2">
                      {roles.map((r) => {
                        const checked = form.roleIds.includes(r._id);
                        return (
                          <button
                            key={r._id}
                            type="button"
                            onClick={() => setForm((f) => ({
                              ...f,
                              roleIds: checked
                                ? f.roleIds.filter((id) => id !== r._id)
                                : [...f.roleIds, r._id],
                            }))}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                              checked
                                ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                                : 'border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/[0.07]'
                            }`}
                          >
                            {r.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
            {isSuperAdmin && (
              <div className="flex items-center justify-between rounded-xl border border-violet-500/20 bg-violet-500/5 px-4 py-3">
                <div>
                  <p className="text-xs font-medium text-violet-200">Super Admin</p>
                  <p className="text-[11px] text-slate-400">Grants all active permissions across all projects</p>
                </div>
                <Switch
                  checked={form.isSuperAdmin}
                  onChange={(v) => setForm((f) => ({ ...f, isSuperAdmin: v }))}
                  label="Toggle super admin"
                />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>{editing ? 'Save Changes' : 'Create User'}</Button>
            </div>
          </form>
        </Modal>

        <Modal
          open={Boolean(resetTarget)}
          onClose={() => setResetTarget(null)}
          title="Reset Password"
          description={resetTarget ? `Sets a new password for ${resetTarget.email} and revokes all active sessions.` : ''}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleResetPassword} className="space-y-4">
            <Field label="New Password" hint="Minimum 8 characters">
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
                required
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setResetTarget(null)}>Cancel</Button>
              <Button type="submit" variant="danger" loading={resetting} icon="Key">Reset Password</Button>
            </div>
          </form>
        </Modal>

        <ConfirmDialog
          open={Boolean(deactivateTarget)}
          onClose={() => setDeactivateTarget(null)}
          onConfirm={handleDeactivate}
          loading={deactivating}
          title="Deactivate User?"
          description={deactivateTarget ? `${deactivateTarget.name} (${deactivateTarget.email}) will be signed out of all active sessions immediately.` : ''}
          confirmLabel="Deactivate"
        />
      </div>
    </RouteGuard>
  );
}
