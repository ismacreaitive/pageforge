import { isAllowedEmail, roleForEmail, allowHash, signSession, sessionTtlSeconds, verifySession, getCookie } from './session.js';

export const SESSION_COOKIE = 'pf_session';
export function parseBody(req) {
  const b = req.body;
  if (b && typeof b === 'object') return b;
  if (typeof b === 'string' && b.trim()) { try { return JSON.parse(b); } catch { return {}; } }
  return {};
}
export function secureCookie(req) {
  const proto = req.headers['x-forwarded-proto'] || '';
  return process.env.VERCEL_ENV === 'production' || proto === 'https' || /(^|\.)vercel\.app$/.test(req.headers.host || '') ? '; Secure' : '';
}
export function sessionCookieHeader(value, maxAge, req) {
  const base = SESSION_COOKIE + '=' + encodeURIComponent(value) + '; HttpOnly; Path=/; SameSite=Lax; Max-Age=' + maxAge + secureCookie(req);
  return value ? base : SESSION_COOKIE + '=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0' + secureCookie(req);
}
export async function supabaseUser(accessToken) {
  const base = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || '';
  if (!base || !key || !accessToken) return null;
  try {
    const r = await fetch(base + '/auth/v1/user', { headers: { apikey: key, Authorization: 'Bearer ' + accessToken } });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}
export async function issueSession(res, req, user) {
  const email = String(user.email || '').trim().toLowerCase();
  if (!isAllowedEmail(email)) return { ok: false, status: 403, error: 'This account is not on the access list.' };
  const secret = process.env.SESSION_SECRET;
  if (!secret) return { ok: false, status: 500, error: 'SESSION_SECRET is not configured on Vercel.' };
  const ttl = sessionTtlSeconds();
  const payload = {
    sub: user.id || '', email, name: user.user_metadata && user.user_metadata.full_name || user.user_metadata && user.user_metadata.name || email.split('@')[0],
    role: roleForEmail(email), allow: await allowHash(), iat: Date.now(), exp: Date.now() + ttl * 1000
  };
  const token = await signSession(payload, secret);
  res.setHeader('Set-Cookie', sessionCookieHeader(token, ttl, req));
  return { ok: true, user: { email: payload.email, name: payload.name, role: payload.role } };
}
export async function sessionFromRequest(req) {
  const token = getCookie(req.headers.cookie || '', SESSION_COOKIE);
  return verifySession(token, process.env.SESSION_SECRET);
}
export function clearSession(res, req) {
  res.setHeader('Set-Cookie', sessionCookieHeader('', 0, req));
}
