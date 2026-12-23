import { cookies } from 'next/headers';
import { APP_CONFIG } from '@/src/config/app.config';
import { clientIpHeaders } from '@/src/lib/client-ip';

export async function POST(req) {
  let res;
  try {
    res = await fetch(`${process.env.API_URL}/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Project-Key': APP_CONFIG.projectKey,
        ...clientIpHeaders(req.headers),
      },
      body: await req.text(),
    });
  } catch {
    return Response.json(
      { message: 'Backend API is unreachable. Start node-rbac-api first.' },
      { status: 503 },
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = res.status === 429
      ? 'Too many attempts. Try again later.'
      : data.message || 'Login failed';
    return Response.json({ message }, { status: res.status });
  }

  const store = await cookies();
  store.set(APP_CONFIG.cookies.token, data.token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 8 * 60 * 60,
    path: '/',
  });

  // Always start in the default project, so a stale or deactivated one cannot lock the user out
  store.set(APP_CONFIG.cookies.projectKey, APP_CONFIG.projectKey, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 24 * 60 * 60,
    path: '/',
  });

  return Response.json({ ok: true, user: data.user });
}
