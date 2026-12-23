/**
 * Browser-side helper: always talks ONLY to Next.js route handlers (/api/proxy/...).
 */
export async function apiRequest(path, { method = 'GET', body } = {}) {
  const clean = path.startsWith('/') ? path.slice(1) : path;
  const res = await fetch(`/api/proxy/${clean}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data?.code;
    err.details = data?.details;
    throw err;
  }
  return data;
}
