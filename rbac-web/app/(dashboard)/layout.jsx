import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerAuthContext, serverApiFetch } from '@/src/lib/server-api';
import { DashboardShell } from '@/src/components/layout/DashboardShell';

async function DashboardAuthLoader({ children }) {
  const { token, projectKey } = await getServerAuthContext();
  if (!token) redirect('/login');

  const result = await serverApiFetch('/me', { token, projectKey });
  if (result.status === 401) redirect('/login');

  if (!result.ok) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-100">
        <div className="max-w-md rounded-3xl border border-white/10 bg-white/[0.04] p-8 text-center backdrop-blur-xl">
          <h1 className="text-xl font-bold text-white">Unable to reach API</h1>
          <p className="mt-2 text-sm text-slate-400">
            {result.data?.message || 'Make sure node-rbac-api is running and MongoDB is seeded.'}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/welcome"
              className="rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-sm font-medium text-white"
            >
              Retry
            </Link>
            <Link
              href="/login"
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200 hover:bg-white/10"
            >
              Sign In
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return <DashboardShell initialData={result.data}>{children}</DashboardShell>;
}

function ShellFallback() {
  return (
    <div className="flex min-h-screen bg-slate-950 text-white">
      <div className="hidden w-64 shrink-0 border-r border-white/[0.08] p-4 lg:block">
        <div className="h-10 animate-pulse rounded-xl bg-white/[0.06]" />
        <div className="mt-6 space-y-2.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-9 animate-pulse rounded-xl bg-white/[0.04]" />
          ))}
        </div>
      </div>
      <div className="flex-1 p-6">
        <div className="h-10 w-48 animate-pulse rounded-xl bg-white/[0.06]" />
        <div className="mt-6 h-48 animate-pulse rounded-3xl bg-white/[0.04]" />
      </div>
    </div>
  );
}

export default function DashboardLayout({ children }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <DashboardAuthLoader>{children}</DashboardAuthLoader>
    </Suspense>
  );
}
