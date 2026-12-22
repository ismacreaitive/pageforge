import { verifySession, getCookie } from './lib/session.js';

export const config = {
  matcher: ['/((?!api/auth/|login\\.html|reset-password\\.html|favicon\\.ico).*)']
};

const PUBLIC = [/^\/login\.html$/, /^\/reset-password\.html$/, /^\/api\/auth\//, /^\/favicon\.ico$/, /^\/forge-logo\.svg$/];
const INJECT = '<link rel="stylesheet" href="/forge-mobile.css"><script type="module" src="/forge-cloud.js"></script><script type="module" src="/forge-media.js"></script>';
const INTERNAL_HEADER = 'x-pf-internal';

export default async function middleware(request) {
  const secret = process.env.SESSION_SECRET || '';
  if (secret && request.headers.get(INTERNAL_HEADER) === secret) return undefined;
  const url = new URL(request.url);
  const path = url.pathname;
  if (PUBLIC.some(re => re.test(path))) return undefined;
  const token = getCookie(request.headers.get('cookie') || '', 'pf_session');
  const session = await verifySession(token, secret, process.env);
  if (!session) {
    if (path.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'Please sign in to continue.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
      });
    }
    const login = new URL('/login.html', request.url);
    login.searchParams.set('next', path + url.search);
    return Response.redirect(login.toString(), 302);
  }
  if (path.startsWith('/api/') || request.method !== 'GET') return undefined;
  const isHtml = path === '/' || /\.x?html?$/i.test(path);
  if (!isHtml) return undefined;
  const headers = new Headers(request.headers);
  headers.set(INTERNAL_HEADER, secret);
  const res = await fetch(new Request(request.url, { headers }));
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('text/html')) return res;
  const html = await res.text();
  const out = /<head[^>]*>/i.test(html)
    ? html.replace(/<head[^>]*>/i, m => m + INJECT)
    : INJECT + html;
  const outHeaders = new Headers(res.headers);
  outHeaders.delete('content-length');
  outHeaders.delete('content-encoding');
  return new Response(out, { status: res.status, statusText: res.statusText, headers: outHeaders });
}
