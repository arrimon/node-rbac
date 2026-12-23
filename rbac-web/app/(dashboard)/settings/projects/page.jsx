'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/src/lib/api';
import { RouteGuard } from '@/src/rbac/RouteGuard';
import { useRbac } from '@/src/rbac/RbacProvider';
import { DataTable } from '@/src/components/ui/DataTable';
import { ConfirmDialog, Modal } from '@/src/components/ui/Modal';
import { Badge, Button, Field, Input, PageHeader, Switch, Textarea } from '@/src/components/ui/Primitives';
import { useToast } from '@/src/components/ui/Toast';

export default function ProjectsPage() {
  const { refresh } = useRbac();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ key: '', name: '', description: '' });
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
      const data = await apiRequest(`/admin/projects?${qs.toString()}`);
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

  function openCreate() {
    setEditing(null);
    setForm({ key: '', name: '', description: '' });
    setFormOpen(true);
  }

  function openEdit(proj) {
    setEditing(proj);
    setForm({ key: proj.key, name: proj.name || '', description: proj.description || '' });
    setFormOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/admin/projects/${editing._id}`, { method: 'PUT', body: form });
        toast.success('Project updated');
      } else {
        await apiRequest('/admin/projects', { method: 'POST', body: form });
        toast.success('Project created with starter system permissions');
      }
      setFormOpen(false);
      await load();
      await refresh();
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
      await apiRequest(`/admin/projects/${deactivateTarget._id}/deactivate`, { method: 'PATCH' });
      toast.success('Project deactivated');
      setDeactivateTarget(null);
      await load();
      await refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeactivating(false);
    }
  }

  const columns = [
    {
      key: 'name',
      label: 'Project',
      render: (p) => (
        <div>
          <p className="font-medium text-white">{p.name}</p>
          {p.description && <p className="text-xs text-slate-400">{p.description}</p>}
        </div>
      ),
    },
    { key: 'key', label: 'Key', render: (p) => <Badge tone="cyan" className="font-mono">{p.key}</Badge> },
    { key: 'status', label: 'Status', render: (p) => p.isActive ? <Badge tone="emerald">Active</Badge> : <Badge tone="rose">Inactive</Badge> },
    {
      key: 'actions',
      label: 'Actions',
      className: 'text-right',
      render: (p) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="ghost" size="sm" icon="Pencil" onClick={() => openEdit(p)} aria-label="Edit project" />
          {p.isActive && (
            <Button
              variant="ghost"
              size="sm"
              icon="Ban"
              className="text-rose-300 hover:bg-rose-500/15"
              onClick={() => setDeactivateTarget(p)}
              aria-label="Deactivate project"
            />
          )}
        </div>
      ),
    },
  ];

  return (
    <RouteGuard menuPath="/settings/projects" superAdminOnly>
      <div className="space-y-6">
        <PageHeader
          title="Projects"
          description="Super-admin only. Manage multi-project tenants isolated by X-Project-Key."
          icon="FolderKanban"
          actions={<Button icon="Plus" onClick={openCreate}>New Project</Button>}
        />

        <DataTable
          columns={columns}
          items={items}
          loading={loading}
          error={error}
          onRetry={load}
          search={search}
          onSearchChange={(v) => { setSearch(v); setPage(1); }}
          searchPlaceholder="Search projects..."
          pagination={pagination}
          onPageChange={setPage}
          toolbarExtra={
            <label className="flex items-center gap-2 text-xs text-slate-400">
              <Switch checked={includeInactive} onChange={(v) => { setIncludeInactive(v); setPage(1); }} label="Show inactive" />
              Show inactive
            </label>
          }
        />

        <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Project' : 'New Project'}>
          <form onSubmit={handleSave} className="space-y-4">
            <Field label="Project Key" hint="Lowercase slug used in X-Project-Key header (e.g. billing-app)">
              <Input
                value={form.key}
                onChange={(e) => setForm((f) => ({ ...f, key: e.target.value }))}
                placeholder="billing-app"
                required
              />
            </Field>
            <Field label="Name">
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Billing App"
                required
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
              <Button type="submit" loading={saving}>{editing ? 'Save Changes' : 'Create Project'}</Button>
            </div>
          </form>
        </Modal>

        <ConfirmDialog
          open={Boolean(deactivateTarget)}
          onClose={() => setDeactivateTarget(null)}
          onConfirm={handleDeactivate}
          loading={deactivating}
          title="Deactivate Project?"
          description={deactivateTarget ? `Access to "${deactivateTarget.name}" (${deactivateTarget.key}) will stop immediately for all users.` : ''}
          confirmLabel="Deactivate"
        />
      </div>
    </RouteGuard>
  );
}
