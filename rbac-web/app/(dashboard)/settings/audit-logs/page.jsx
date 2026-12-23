'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/src/lib/api';
import { RouteGuard } from '@/src/rbac/RouteGuard';
import { DataTable } from '@/src/components/ui/DataTable';
import { Modal } from '@/src/components/ui/Modal';
import { Badge, Button, Input, PageHeader, Select } from '@/src/components/ui/Primitives';

export default function AuditLogsPage() {
  const [items, setItems] = useState([]);
  const [actions, setActions] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '20',
      });
      if (search) qs.set('search', search);
      if (actionFilter) qs.set('action', actionFilter);
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const data = await apiRequest(`/admin/audit-logs?${qs.toString()}`);
      setItems(data.items || []);
      setActions(data.actions || []);
      setPagination(data.pagination || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, search, actionFilter, from, to]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const columns = [
    {
      key: 'action',
      label: 'Action',
      render: (l) => (
        <div>
          <Badge tone="violet" className="font-mono">{l.action}</Badge>
          {l.targetType && <p className="mt-1 text-[11px] text-slate-500">{l.targetType}</p>}
        </div>
      ),
    },
    {
      key: 'actor',
      label: 'Actor',
      render: (l) => (
        <div>
          <p className="text-xs font-medium text-white">{l.actorId?.name || 'System'}</p>
          <p className="text-[11px] text-slate-400">{l.actorId?.email || ''}</p>
        </div>
      ),
    },
    {
      key: 'createdAt',
      label: 'Timestamp',
      render: (l) => <span className="text-xs text-slate-400">{new Date(l.createdAt).toLocaleString()}</span>,
    },
    {
      key: 'diff',
      label: 'Changes',
      className: 'text-right',
      render: (l) => (
        <Button variant="secondary" size="sm" icon="Eye" onClick={() => setSelected(l)}>
          Inspect
        </Button>
      ),
    },
  ];

  return (
    <RouteGuard menuPath="/settings/audit-logs" permission="audit.view">
      <div className="space-y-6">
        <PageHeader
          title="Audit Logs"
          description="Immutable record of security and access changes written atomically with database transactions."
          icon="ScrollText"
        />

        <DataTable
          columns={columns}
          items={items}
          loading={loading}
          error={error}
          onRetry={load}
          search={search}
          onSearchChange={(v) => { setSearch(v); setPage(1); }}
          searchPlaceholder="Search action or actor..."
          pagination={pagination}
          onPageChange={setPage}
          toolbarExtra={
            <>
              <Select
                value={actionFilter}
                onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
                className="w-44 py-2 text-xs"
              >
                <option value="">All actions</option>
                {actions.map((a) => <option key={a} value={a}>{a}</option>)}
              </Select>
              <Input
                type="date"
                value={from}
                onChange={(e) => { setFrom(e.target.value); setPage(1); }}
                aria-label="From date"
                className="w-36 py-2 text-xs"
              />
              <Input
                type="date"
                value={to}
                onChange={(e) => { setTo(e.target.value); setPage(1); }}
                aria-label="To date"
                className="w-36 py-2 text-xs"
              />
            </>
          }
        />

        <Modal
          open={Boolean(selected)}
          onClose={() => setSelected(null)}
          title={selected ? `Audit Entry · ${selected.action}` : ''}
          description={selected ? `${selected.actorId?.name || 'System'} · ${new Date(selected.createdAt).toLocaleString()}` : ''}
          maxWidth="max-w-3xl"
        >
          {selected && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-rose-300">Before</p>
                <pre className="max-h-80 overflow-auto rounded-2xl border border-white/10 bg-slate-950/90 p-3 text-[11px] text-slate-300">
                  {JSON.stringify(selected.before ?? null, null, 2)}
                </pre>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">After</p>
                <pre className="max-h-80 overflow-auto rounded-2xl border border-white/10 bg-slate-950/90 p-3 text-[11px] text-slate-300">
                  {JSON.stringify(selected.after ?? null, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </RouteGuard>
  );
}
