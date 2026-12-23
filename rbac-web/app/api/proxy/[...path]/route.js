import { cookies } from 'next/headers';
import { APP_CONFIG } from '@/src/config/app.config';
import { clientIpHeaders } from '@/src/lib/client-ip';

async function forward(req, context) {
  const { path = [] } = await context.params;
  const store = await cookies();
  const token = store.get(APP_CONFIG.cookies.token)?.value;
  if (!token) {
    return Response.json({ message: 'Please log in', code: 'UNAUTHORIZED' }, { status: 401 });
  }

  const projectKey = store.get(APP_CONFIG.cookies.projectKey)?.value || APP_CONFIG.projectKey;
  const url = new URL(req.url);
  const targetPath = path.map(encodeURIComponent).join('/');
  const targetUrl = `${process.env.API_URL}/${targetPath}${url.search}`;

  const headers = {
    Authorization: `Bearer ${token}`,
    'X-Project-Key': projectKey,
    ...clientIpHeaders(req.headers),
  };

  let body;
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'DELETE') {
    const text = await req.text();
    if (text) {
      headers['Content-Type'] = req.headers.get('content-type') || 'application/json';
      body = text;
    }
  } else if (req.method === 'DELETE') {
    const text = await req.text();
    if (text) {
      headers['Content-Type'] = req.headers.get('content-type') || 'application/json';
      body = text;
    }
  }

  try {
    const res = await fetch(targetUrl, {
      method: req.method,
      headers,
      body,
      cache: 'no-store',
    });

    if (res.status === 204) {
      return new Response(null, { status: 204 });
    }

    const data = await res.json().catch(() => ({}));
    return Response.json(data, { status: res.status });
  } catch {
    return Response.json(
      { message: 'Backend API is unreachable. Check that node-rbac-api is running.', code: 'API_UNREACHABLE' },
      { status: 503 },
    );
  }
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
