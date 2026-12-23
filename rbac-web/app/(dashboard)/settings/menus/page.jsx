'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/src/lib/api';
import { MENU_ICON_OPTIONS } from '@/src/config/app.config';
import { RouteGuard } from '@/src/rbac/RouteGuard';
import { Can } from '@/src/rbac/Can';
import { useRbac } from '@/src/rbac/RbacProvider';
import { ConfirmDialog, Modal } from '@/src/components/ui/Modal';
import { Icon } from '@/src/components/ui/Icon';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  GlassCard,
  Input,
  PageHeader,
  Select,
  SkeletonRows,
  Switch,
} from '@/src/components/ui/Primitives';
import { useToast } from '@/src/components/ui/Toast';

export default function MenusPage() {
  const { refresh } = useRbac();
  const toast = useToast();
  const [flat, setFlat] = useState([]);
  const [tree, setTree] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    title: '',
    slug: '',
    path: '',
    icon: 'Circle',
    parentId: '',
    order: 0,
    isActive: true,
  });
  const [saving, setSaving] = useState(false);
  const [disableTarget, setDisableTarget] = useState(null);
  const [disabling, setDisabling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/admin/menus?tree=true&includeInactive=true');
      setFlat(data.items || []);
      setTree(data.tree || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  function openCreate(parentId = '') {
    setEditing(null);
    setForm({ title: '', slug: '', path: '', icon: 'Circle', parentId, order: 10, isActive: true });
    setFormOpen(true);
  }

  function openEdit(menu) {
    setEditing(menu);
    setForm({
      title: menu.title || '',
      slug: menu.slug || '',
      path: menu.path || '',
      icon: menu.icon || 'Circle',
      parentId: menu.parentId || '',
      order: menu.order ?? 0,
      isActive: Boolean(menu.isActive),
    });
    setFormOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        parentId: form.parentId || null,
        order: Number(form.order) || 0,
      };
      if (editing) {
        await apiRequest(`/admin/menus/${editing._id}`, { method: 'PUT', body: payload });
        toast.success('Menu updated');
      } else {
        await apiRequest('/admin/menus', { method: 'POST', body: payload });
        toast.success('Menu created with auto view permission');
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

  async function handleToggleActive(menu) {
    try {
      await apiRequest(`/admin/menus/${menu._id}`, {
        method: 'PUT',
        body: { isActive: !menu.isActive },
      });
      toast.success(menu.isActive ? 'Menu disabled globally' : 'Menu enabled');
      await load();
      await refresh();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function moveSibling(siblings, index, direction) {
    const swapIndex = index + direction;
    if (swapIndex < 0 || swapIndex >= siblings.length) return;
    const reordered = [...siblings];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(swapIndex, 0, moved);
    const items = reordered.map((m, i) => ({
      id: m._id,
      parentId: m.parentId || null,
      order: (i + 1) * 10,
    }));
    try {
      await apiRequest('/admin/menus/reorder', { method: 'PUT', body: { items } });
      toast.success('Menu order saved');
      await load();
      await refresh();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleDisableConfirm() {
    if (!disableTarget) return;
    setDisabling(true);
    try {
      await apiRequest(`/admin/menus/${disableTarget._id}/deactivate`, { method: 'PATCH' });
      toast.success('Menu disabled for everyone');
      setDisableTarget(null);
      await load();
      await refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDisabling(false);
    }
  }

  function renderTree(nodes, depth = 0) {
    return nodes.map((menu, index) => (
      <div key={menu._id} className="space-y-2">
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition ${
            menu.isActive
              ? 'border-white/10 bg-white/[0.03] hover:bg-white/[0.05]'
              : 'border-rose-500/20 bg-rose-500/[0.04] opacity-75'
          }`}
          style={{ marginLeft: `${depth * 24}px` }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-violet-600/20 to-cyan-500/20 text-cyan-200">
              <Icon name={menu.icon || 'Circle'} className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-white">{menu.title}</span>
                {menu.isSystem && <Badge tone="violet">System</Badge>}
                {!menu.isActive && <Badge tone="rose">Disabled</Badge>}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                {menu.path ? <span className="font-mono text-[11px]">{menu.path}</span> : <span>Group container</span>}
                {menu.permission && (
                  <span className="rounded-md bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                    {menu.permission}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Can permission="menu.manage">
              <Switch
                checked={menu.isActive}
                onChange={() => handleToggleActive(menu)}
                label={`Toggle ${menu.title}`}
              />
              <Button
                variant="ghost"
                size="sm"
                icon="ArrowUp"
                disabled={index === 0}
                onClick={() => moveSibling(nodes, index, -1)}
                aria-label="Move up"
              />
              <Button
                variant="ghost"
                size="sm"
                icon="ArrowDown"
                disabled={index === nodes.length - 1}
                onClick={() => moveSibling(nodes, index, 1)}
                aria-label="Move down"
              />
              <Button variant="ghost" size="sm" icon="Plus" onClick={() => openCreate(menu._id)} aria-label="Add child menu" />
              <Button variant="ghost" size="sm" icon="Pencil" onClick={() => openEdit(menu)} aria-label="Edit menu" />
              {menu.isActive && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon="Ban"
                  className="text-rose-300 hover:bg-rose-500/15"
                  onClick={() => setDisableTarget(menu)}
                  aria-label="Disable menu"
                />
              )}
            </Can>
          </div>
        </div>

        {menu.children?.length > 0 && (
          <div className="space-y-2">{renderTree(menu.children, depth + 1)}</div>
        )}
      </div>
    ));
  }

  return (
    <RouteGuard menuPath="/settings/menus" permission={['menu.view', 'menu.manage']}>
      <div className="space-y-6">
        <PageHeader
          title="Menus"
          description="Edit sidebar hierarchy, reorder items, pick icons, or disable menus globally."
          icon="ListTree"
          actions={
            <Can permission="menu.manage">
              <Button icon="Plus" onClick={() => openCreate('')}>New Menu</Button>
            </Can>
          }
        />

        <GlassCard className="p-4 sm:p-5">
          {loading ? (
            <SkeletonRows rows={6} />
          ) : error ? (
            <ErrorState message={error} onRetry={load} />
          ) : tree.length === 0 ? (
            <EmptyState
              icon="ListTree"
              title="No menus configured"
              description="Create your first navigation item to build the sidebar."
            />
          ) : (
            <div className="space-y-2.5">{renderTree(tree)}</div>
          )}
        </GlassCard>

        <Modal
          open={formOpen}
          onClose={() => setFormOpen(false)}
          title={editing ? `Edit Menu · ${editing.title}` : 'Create Menu'}
          description="A view permission (menu.<slug>.view) is created automatically."
        >
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Title">
                <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required />
              </Field>
              <Field label="Slug" hint="Optional, auto-generated from title">
                <Input value={form.slug} onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))} placeholder="reports" />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Path" hint="Leave empty for a parent group">
                <Input value={form.path} onChange={(e) => setForm((f) => ({ ...f, path: e.target.value }))} placeholder="/reports" />
              </Field>
              <Field label="Order">
                <Input type="number" min={0} value={form.order} onChange={(e) => setForm((f) => ({ ...f, order: e.target.value }))} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Parent Menu">
                <Select value={form.parentId} onChange={(e) => setForm((f) => ({ ...f, parentId: e.target.value }))}>
                  <option value="">None (Top level)</option>
                  {flat
                    .filter((m) => !editing || m._id !== editing._id)
                    .map((m) => (
                      <option key={m._id} value={m._id}>{m.title}</option>
                    ))}
                </Select>
              </Field>
              <Field label="Icon">
                <div className="flex items-center gap-2">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-cyan-200">
                    <Icon name={form.icon} className="h-4 w-4" />
                  </div>
                  <Select value={form.icon} onChange={(e) => setForm((f) => ({ ...f, icon: e.target.value }))}>
                    {MENU_ICON_OPTIONS.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </Select>
                </div>
              </Field>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <span className="text-xs text-slate-300">Visible (globally enabled)</span>
              <Switch checked={form.isActive} onChange={(v) => setForm((f) => ({ ...f, isActive: v }))} label="Menu active" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>{editing ? 'Save Menu' : 'Create Menu'}</Button>
            </div>
          </form>
        </Modal>

        <ConfirmDialog
          open={Boolean(disableTarget)}
          onClose={() => setDisableTarget(null)}
          onConfirm={handleDisableConfirm}
          loading={disabling}
          title="Disable Menu Globally?"
          description={disableTarget ? `"${disableTarget.title}" will be hidden for non-super-admins. Super admins can never be locked out of Settings.` : ''}
          confirmLabel="Disable"
        />
      </div>
    </RouteGuard>
  );
}
