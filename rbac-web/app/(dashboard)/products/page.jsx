'use client';

import { RouteGuard } from '@/src/rbac/RouteGuard';
import { Can } from '@/src/rbac/Can';
import { Button, EmptyState, GlassCard, PageHeader } from '@/src/components/ui/Primitives';
import { useToast } from '@/src/components/ui/Toast';

export default function ProductsPage() {
  const toast = useToast();

  return (
    <RouteGuard menuPath="/products" permission="product.view">
      <div className="space-y-6">
        <PageHeader
          title="Products"
          description="Sample business module demonstrating permission-gated actions and route protection."
          icon="Package"
          actions={
            <Can permission="product.create">
              <Button icon="Plus" onClick={() => toast.info('Connect your product API to create items.')}>
                New Product
              </Button>
            </Can>
          }
        />

        <GlassCard className="p-6">
          <EmptyState
            icon="Package"
            title="Products Module Starter"
            description="This page is protected by both its menu visibility permission (menu.products.view) and its module permission (product.view)."
          />
        </GlassCard>
      </div>
    </RouteGuard>
  );
}
