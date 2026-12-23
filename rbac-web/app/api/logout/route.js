import { cookies } from 'next/headers';
import { APP_CONFIG } from '@/src/config/app.config';

export async function POST() {
  const store = await cookies();
  const token = store.get(APP_CONFIG.cookies.token)?.value;
  if (token) {
    await fetch(`${process.env.API_URL}/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }
  store.delete(APP_CONFIG.cookies.token);
  return Response.json({ ok: true });
}
