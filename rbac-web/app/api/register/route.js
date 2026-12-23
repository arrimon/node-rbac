import { connection } from 'next/server';
import { clientIpHeaders } from '@/src/lib/client-ip';

const unreachable = () => Response.json(
  { message: 'Backend API is unreachable. Start node-rbac-api first.' },
  { status: 503 },
);

export async function GET() {
  await connection();
  try {
    const res = await fetch(`${process.env.API_URL}/register/status`, { cache: 'no-store' });
    return Response.json(await res.json(), { status: res.status });
  } catch {
    return unreachable();
  }
}

export async function POST(req) {
  try {
    const res = await fetch(`${process.env.API_URL}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...clientIpHeaders(req.headers) },
      body: await req.text(),
    });
    return Response.json(await res.json().catch(() => ({})), { status: res.status });
  } catch {
    return unreachable();
  }
}
