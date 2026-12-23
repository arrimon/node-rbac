/**
 * Tells the API the real browser IP, so rate limits are not shared by everyone.
 * Needs the same PROXY_SECRET in both apps. In production, put a reverse proxy in
 * front of Next.js that sets X-Forwarded-For, otherwise a client can fake it.
 */
export function clientIpHeaders(headers) {
  const secret = process.env.PROXY_SECRET;
  const ip = String(headers.get('x-forwarded-for') || '').split(',').pop().trim();
  return secret && ip ? { 'X-Proxy-Secret': secret, 'X-Client-IP': ip } : {};
}
