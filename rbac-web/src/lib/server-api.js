import { cookies, headers as nextHeaders } from 'next/headers';
import { APP_CONFIG } from '@/src/config/app.config';
import { clientIpHeaders } from '@/src/lib/client-ip';

export async function getServerAuthContext() {
  const store = await cookies();
  const token = store.get(APP_CONFIG.cookies.token)?.value || '';
  const projectKey = store.get(APP_CONFIG.cookies.projectKey)?.value || APP_CONFIG.projectKey;
  return { token, projectKey };
}

export async function serverApiFetch(path, { method = 'GET', body, token, projectKey } = {}) {
  const ctx = token ? { token, projectKey: projectKey || APP_CONFIG.projectKey } : await getServerAuthContext();
  if (!ctx.token) {
    return { ok: false, status: 401, data: { message: 'Please log in' } };
  }

  const headers = {
    Authorization: `Bearer ${ctx.token}`,
    'X-Project-Key': ctx.projectKey,
    ...clientIpHeaders(await nextHeaders()),
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const res = await fetch(`${process.env.API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
    const data = res.status === 204 ? null : await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 503, data: { message: 'Backend API is unreachable' } };
  }
}
