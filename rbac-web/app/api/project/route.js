import { cookies } from 'next/headers';
import { APP_CONFIG } from '@/src/config/app.config';

export async function POST(req) {
  const { projectKey } = await req.json().catch(() => ({}));
  const clean = String(projectKey || '').trim().toLowerCase();
  if (!clean) {
    return Response.json({ message: 'Project key is required' }, { status: 400 });
  }

  (await cookies()).set(APP_CONFIG.cookies.projectKey, clean, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 24 * 60 * 60,
    path: '/',
  });

  return Response.json({ ok: true, projectKey: clean });
}
