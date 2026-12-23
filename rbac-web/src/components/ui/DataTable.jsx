'use client';

import { Icon } from './Icon';
import { Button, EmptyState, ErrorState, GlassCard, Input, SkeletonRows } from './Primitives';

export function DataTable({
  columns,
  items = [],
  loading = false,
  error = '',
  onRetry,
  search,
  onSearchChange,
  searchPlaceholder = 'Search...',
  toolbarExtra,
  pagination,
  onPageChange,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or create a new item.',
  rowKey = (item) => item._id,
}) {
  return (
    <GlassCard className="overflow-hidden">
      {(onSearchChange || toolbarExtra) && (
        <div className="flex flex-col gap-3 border-b border-line p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          {onSearchChange && (
            <div className="relative w-full sm:max-w-xs">
              <Icon name="Search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
              <Input
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="pl-9 py-2"
              />
            </div>
          )}
          {toolbarExtra && <div className="flex flex-wrap items-center gap-2">{toolbarExtra}</div>}
        </div>
      )}

      {loading ? (
        <SkeletonRows />
      ) : error ? (
        <div className="p-4">
          <ErrorState message={error} onRetry={onRetry} />
        </div>
      ) : items.length === 0 ? (
        <div className="p-4">
          <EmptyState title={emptyTitle} description={emptyDescription} />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-card-2 text-xs uppercase tracking-wider text-muted">
              <tr>
                {columns.map((col) => (
                  <th key={col.key} className={`px-4 py-3 font-medium ${col.className || ''}`}>
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {items.map((item) => (
                <tr key={rowKey(item)} className="transition hover:bg-card-2">
                  {columns.map((col) => (
                    <td key={col.key} className={`px-4 py-3.5 align-middle text-foreground ${col.className || ''}`}>
                      {col.render ? col.render(item) : item[col.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="flex flex-col gap-3 border-t border-line px-4 py-3 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <span>
            Page <strong className="text-foreground">{pagination.page}</strong> of{' '}
            <strong className="text-foreground">{pagination.totalPages}</strong> ({pagination.total} total)
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange?.(pagination.page - 1)}
            >
              Prev
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange?.(pagination.page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </GlassCard>
  );
}
