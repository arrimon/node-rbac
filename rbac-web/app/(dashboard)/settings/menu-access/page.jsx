'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/src/lib/api';
import { RouteGuard } from '@/src/rbac/RouteGuard';
import { Can } from '@/src/rbac/Can';
import { useRbac } from '@/src/rbac/RbacProvider';
import { Icon } from '@/src/components/ui/Icon';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  GlassCard,
  PageHeader,
  Select,
  SkeletonRows,
  Switch,
} from '@/src/components/ui/Primitives';
import { useToast } from '@/src/components/ui/Toast';

function flattenWithDepth(nodes, depth = 0, out = []) {
  for (const node of nodes || []) {
    out.push({ ...node, depth });
    if (node.children?.length) flattenWithDepth(node.children, depth + 1, out);
  }
  return out;
}

function PreviewTree({ menus, depth = 0 }) {
  return (
    <div className="space-y-1">
      {(menus || []).map((m) => (
        <div key={m._id}>
          <div
            className="flex items-center gap-2.5 rounded-xl bg-card px-3 py-2 text-xs text-foreground"
            style={{ marginLeft: depth ? `clamp(0px, ${depth * 12}px, 16vw)` : undefined }}
          >
            <Icon name={m.icon || 'Circle'} className="h-3.5 w-3.5 text-accent-text" />
            <span className="truncate font-medium">{m.title}</span>
            {m.path && <span className="ml-auto truncate font-mono text-[10px] text-subtle">{m.path}</span>}
          </div>
          {m.children?.length > 0 && <div className="mt-1"><PreviewTree menus={m.children} depth={depth + 1} /></div>}
        </div>
      ))}
    </div>
  );
}

export default function MenuAccessPage() {
  const { refresh } = useRbac();
  const toast = useToast();
  const [tree, setTree] = useState([]);
  const [roles, setRoles] = useState([]);
  const [matrix, setMatrix] = useState({});
  const [pendingKey, setPendingKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Per-user override & live sidebar preview
  const [users, setUsers] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [matrixData, userData] = await Promise.all([
        apiRequest('/admin/menu-access'),
        apiRequest('/admin/users?limit=100'),
      ]);
      setTree(matrixData.tree || []);
      setRoles(matrixData.roles || []);
      setMatrix(matrixData.matrix || {});
      setUsers(userData.items || []);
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

  const loadPreview = useCallback(async (userId) => {
    if (!userId) {
      setPreview(null);
      return;
    }
    setPreviewLoading(true);
    try {
      const data = await apiRequest(`/admin/users/${userId}/menu-preview`);
      setPreview(data);
    } catch (err) {
      toast.error(err.message);
      setPreview(null);
    } finally {
      setPreviewLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const t = setTimeout(() => loadPreview(selectedUserId), 0);
    return () => clearTimeout(t);
  }, [selectedUserId, loadPreview]);

  async function toggleCell(roleId, menuId, nextValue) {
    const key = `${roleId}:${menuId}`;
    setPendingKey(key);
    // Optimistic update
    setMatrix((prev) => ({
      ...prev,
      [roleId]: { ...(prev[roleId] || {}), [menuId]: nextValue },
    }));
    try {
      await apiRequest('/admin/menu-access', {
        method: 'PUT',
        body: { updates: [{ roleId, menuId, allowed: nextValue }] },
      });
      toast.success('Menu access updated');
      await refresh();
      if (selectedUserId) await loadPreview(selectedUserId);
    } catch (err) {
      setMatrix((prev) => ({
        ...prev,
        [roleId]: { ...(prev[roleId] || {}), [menuId]: !nextValue },
      }));
      toast.error(err.message);
    } finally {
      setPendingKey('');
    }
  }

  async function applyOverride(menuId, mode) {
    if (!selectedUserId) return;
    try {
      await apiRequest('/admin/menu-access/user-override', {
        method: 'PUT',
        body: { userId: selectedUserId, menuId, mode },
      });
      toast.success(`Override set to "${mode}"`);
      await loadPreview(selectedUserId);
      await refresh();
    } catch (err) {
      toast.error(err.message);
    }
  }

  const orderedMenus = flattenWithDepth(tree);

  return (
    <RouteGuard menuPath="/settings/menu-access" permission={['menu.view', 'menu.manage']}>
      <div className="space-y-6">
        <PageHeader
          title="Menu Access"
          description="Control which roles see each sidebar menu, set per-user overrides, and preview any user's sidebar."
          icon="ToggleRight"
        />

        {/* Matrix: Menus x Roles */}
        <GlassCard className="overflow-hidden">
          <div className="border-b border-line px-4 py-3.5 sm:px-5">
            <h2 className="text-sm font-semibold text-foreground">Menus × Roles Matrix</h2>
            <p className="text-xs text-muted">
              Toggle visibility without touching code. Parents auto-hide when all children are hidden.
            </p>
          </div>

          {loading ? (
            <SkeletonRows rows={6} />
          ) : error ? (
            <div className="p-4"><ErrorState message={error} onRetry={load} /></div>
          ) : orderedMenus.length === 0 || roles.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon="ToggleRight"
                title="Need both menus and roles"
                description="Create at least one menu and one active role to configure the visibility matrix."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-card-2 text-xs uppercase tracking-wider text-muted">
                  <tr>
                    <th className="sticky left-0 z-10 bg-surface/95 px-4 py-3 font-medium sm:px-5">Menu Item</th>
                    {roles.map((role) => (
                      <th key={role._id} className="px-4 py-3 text-center font-medium whitespace-nowrap">
                        {role.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {orderedMenus.map((menu) => (
                    <tr key={menu._id} className="transition hover:bg-card-2">
                      <td className="sticky left-0 z-10 bg-surface/90 px-4 py-3 sm:px-5">
                        <div className="flex items-center gap-2.5" style={{ paddingLeft: menu.depth ? `clamp(0px, ${menu.depth * 16}px, 18vw)` : undefined }}>
                          <Icon name={menu.icon || 'Circle'} className="h-4 w-4 shrink-0 text-accent-text" />
                          <div className="min-w-0">
                            <p className="flex items-center gap-2 font-medium text-foreground">
                              {menu.title}
                              {!menu.isActive && <Badge tone="rose">Disabled</Badge>}
                            </p>
                            {menu.permission && (
                              <p className="font-mono text-[10px] text-subtle">{menu.permission}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      {roles.map((role) => {
                        const checked = Boolean(matrix[role._id]?.[menu._id]);
                        const busy = pendingKey === `${role._id}:${menu._id}`;
                        return (
                          <td key={role._id} className="px-4 py-3 text-center">
                            <div className="inline-flex justify-center">
                              <Switch
                                checked={checked}
                                disabled={busy || !menu.permission}
                                onChange={(val) => toggleCell(role._id, menu._id, val)}
                                label={`${role.name} - ${menu.title}`}
                              />
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </GlassCard>

        {/* Per-user override + Live sidebar preview */}
        <div className="grid gap-6 lg:grid-cols-5">
          <GlassCard className="p-4 lg:col-span-3 space-y-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Per-User Menu Override</h2>
                <p className="text-xs text-muted">Show (allow) or hide (deny) a specific menu for one user. Deny always wins.</p>
              </div>
              <div className="w-full sm:w-64">
                <Field label="Select User">
                  <Select value={selectedUserId} onChange={(e) => setSelectedUserId(e.target.value)}>
                    <option value="">Choose a user...</option>
                    {users.map((u) => (
                      <option key={u._id} value={u._id}>{u.name} ({u.email})</option>
                    ))}
                  </Select>
                </Field>
              </div>
            </div>

            {!selectedUserId ? (
              <EmptyState icon="UserCog" title="Pick a user" description="Select a user above to override their menus and preview their sidebar." />
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {orderedMenus.filter((m) => m.permission).map((menu) => {
                  const isDenied = preview?.deny?.includes(menu.permission);
                  const isAllowed = preview?.allow?.some((a) => a.key === menu.permission);
                  const currentMode = isDenied ? 'deny' : isAllowed ? 'allow' : 'inherit';
                  return (
                    <div
                      key={menu._id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-card-2 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2 min-w-0" style={{ paddingLeft: menu.depth ? `clamp(0px, ${menu.depth * 12}px, 16vw)` : undefined }}>
                        <Icon name={menu.icon || 'Circle'} className="h-3.5 w-3.5 text-accent-text" />
                        <span className="truncate text-xs font-medium text-foreground">{menu.title}</span>
                      </div>
                      <Can permission="menu.manage">
                        <div className="flex items-center gap-1">
                          {['inherit', 'allow', 'deny'].map((mode) => (
                            <Button
                              key={mode}
                              size="sm"
                              variant={currentMode === mode ? (mode === 'deny' ? 'danger' : mode === 'allow' ? 'primary' : 'secondary') : 'ghost'}
                              onClick={() => applyOverride(menu._id, mode)}
                              className="capitalize text-[11px] px-2.5 py-1"
                            >
                              {mode}
                            </Button>
                          ))}
                        </div>
                      </Can>
                    </div>
                  );
                })}
              </div>
            )}
          </GlassCard>

          <GlassCard className="p-4 lg:col-span-2 space-y-4 sm:p-5">
            <div>
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Icon name="Eye" className="h-4 w-4 text-accent-text" />
                View Sidebar As User
              </h2>
              <p className="text-xs text-muted">Live preview calculated by the backend.</p>
            </div>

            {previewLoading ? (
              <SkeletonRows rows={4} />
            ) : !preview ? (
              <EmptyState icon="Eye" title="No preview loaded" description="Select a user on the left to preview their visible sidebar." />
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card-2 px-3 py-2">
                  <span className="text-xs font-semibold text-foreground">{preview.user?.name}</span>
                  {preview.user?.isSuperAdmin && <Badge tone="violet">Super Admin</Badge>}
                  {(preview.roles || []).map((r) => <Badge key={r._id} tone="cyan">{r.name}</Badge>)}
                </div>
                {preview.menus?.length ? (
                  <PreviewTree menus={preview.menus} />
                ) : (
                  <p className="text-xs text-subtle">This user sees no menu items in the current project.</p>
                )}
              </div>
            )}
          </GlassCard>
        </div>
      </div>
    </RouteGuard>
  );
}
