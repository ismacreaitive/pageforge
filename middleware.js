import { verifySession, getCookie } from './lib/session.js';

export const config = {
  matcher: ['/((?!api/auth/|login\\.html|reset-password\\.html|favicon\\.ico).*)']
};

const PUBLIC = [/^\/login\.html$/, /^\/reset-password\.html$/, /^\/api\/auth\//, /^\/favicon\.ico$/];

export default async function middleware(request) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (PUBLIC.some(re => re.test(path))) return undefined;
  const token = getCookie(request.headers.get('cookie') || '', 'pf_session');
  const session = await verifySession(token, process.env.SESSION_SECRET, process.env);
  if (session) return undefined;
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
