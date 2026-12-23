'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/src/lib/api';
import { RouteGuard } from '@/src/rbac/RouteGuard';
import { Can } from '@/src/rbac/Can';
import { DataTable } from '@/src/components/ui/DataTable';
import { ConfirmDialog, Modal } from '@/src/components/ui/Modal';
import { Badge, Button, Field, Input, PageHeader, Select, Switch, Textarea } from '@/src/components/ui/Primitives';
import { useToast } from '@/src/components/ui/Toast';

export default function PermissionsPage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [modules, setModules] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ key: '', module: '', label: '', description: '' });
  const [saving, setSaving] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [deactivating, setDeactivating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '20',
        search,
        module: moduleFilter,
        includeInactive: String(includeInactive),
      });
      const data = await apiRequest(`/admin/permissions?${qs.toString()}`);
      setItems(data.items || []);
      setModules(data.modules || []);
      setPagination(data.pagination || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, search, moduleFilter, includeInactive]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm({ key: '', module: '', label: '', description: '' });
    setFormOpen(true);
  }

  function openEdit(perm) {
    setEditing(perm);
    setForm({
      key: perm.key,
      module: perm.module || '',
      label: perm.label || '',
      description: perm.description || '',
    });
    setFormOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/admin/permissions/${editing._id}`, {
          method: 'PUT',
          body: { module: form.module, label: form.label, description: form.description },
        });
        toast.success('Permission updated');
      } else {
        await apiRequest('/admin/permissions', { method: 'POST', body: form });
        toast.success('Permission created');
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
      await apiRequest(`/admin/permissions/${deactivateTarget._id}/deactivate`, { method: 'PATCH' });
      toast.success('Permission deactivated');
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
      key: 'key',
      label: 'Permission Key',
      render: (p) => (
        <div>
          <p className="font-mono text-xs text-white flex items-center gap-2">
            {p.key}
            {p.isSystem && <Badge tone="violet">System</Badge>}
          </p>
          {p.label && <p className="text-xs text-slate-400">{p.label}</p>}
        </div>
      ),
    },
    { key: 'module', label: 'Module', render: (p) => <Badge tone="cyan">{p.module}</Badge> },
    {
      key: 'status',
      label: 'Status',
      render: (p) => p.isActive ? <Badge tone="emerald">Active</Badge> : <Badge tone="rose">Inactive</Badge>,
    },
    {
      key: 'actions',
      label: 'Actions',
      className: 'text-right',
      render: (p) => (
        <div className="flex justify-end gap-1.5">
          <Can permission="permission.manage">
            <Button variant="ghost" size="sm" icon="Pencil" onClick={() => openEdit(p)} aria-label="Edit permission" />
            {p.isActive && (
              <Button
                variant="ghost"
                size="sm"
                icon="Ban"
                className="text-rose-300 hover:bg-rose-500/15"
                onClick={() => setDeactivateTarget(p)}
                aria-label="Deactivate permission"
              />
            )}
          </Can>
        </div>
      ),
    },
  ];

  return (
    <RouteGuard menuPath="/settings/permissions" permission={['permission.view', 'permission.manage']}>
      <div className="space-y-6">
        <PageHeader
          title="Permissions"
          description="Atomic module.action capabilities enforced by backend APIs and menu visibility."
          icon="KeyRound"
          actions={
            <Can superAdminOnly>
              <Button icon="Plus" onClick={openCreate}>New Permission</Button>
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
          onSearchChange={(v) => { setSearch(v); setPage(1); }}
          searchPlaceholder="Search permission keys..."
          pagination={pagination}
          onPageChange={setPage}
          toolbarExtra={
            <>
              <Select
                value={moduleFilter}
                onChange={(e) => { setModuleFilter(e.target.value); setPage(1); }}
                className="w-40 py-2 text-xs"
              >
                <option value="">All modules</option>
                {modules.map((m) => <option key={m} value={m}>{m}</option>)}
              </Select>
              <label className="flex items-center gap-2 text-xs text-slate-400">
                <Switch checked={includeInactive} onChange={(v) => { setIncludeInactive(v); setPage(1); }} label="Show inactive" />
                Inactive
              </label>
            </>
          }
        />

        <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Permission' : 'New Permission'}>
          <form onSubmit={handleSave} className="space-y-4">
            <Field label="Key" hint="Format: module.action (e.g. invoice.approve)">
              <Input
                value={form.key}
                disabled={Boolean(editing)}
                onChange={(e) => setForm((f) => ({ ...f, key: e.target.value }))}
                placeholder="invoice.approve"
                required
              />
            </Field>
            <Field label="Module">
              <Input
                value={form.module}
                onChange={(e) => setForm((f) => ({ ...f, module: e.target.value }))}
                placeholder="invoice"
              />
            </Field>
            <Field label="Label">
              <Input
                value={form.label}
                onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                placeholder="Approve invoices"
              />
            </Field>
            <Field label="Description">
              <Textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>{editing ? 'Save Changes' : 'Create Permission'}</Button>
            </div>
          </form>
        </Modal>

        <ConfirmDialog
          open={Boolean(deactivateTarget)}
          onClose={() => setDeactivateTarget(null)}
          onConfirm={handleDeactivate}
          loading={deactivating}
          title="Deactivate Permission?"
          description={deactivateTarget ? `Deactivating "${deactivateTarget.key}" immediately removes it from effective access checks.` : ''}
          confirmLabel="Deactivate"
        />
      </div>
    </RouteGuard>
  );
}
