// Shared auth helpers for Vercel middleware and serverless functions.
// Uses Web Crypto so the same code runs in Edge middleware and Node functions.
const enc = new TextEncoder();
const dec = new TextDecoder();

function bytesToB64u(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function b64uToBytes(str) {
  let s = String(str).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function subtle() {
  const c = globalThis.crypto;
  if (!c || !c.subtle) throw new Error('Web Crypto is unavailable');
  return c.subtle;
}
async function sha256Hex(text) {
  const d = await (await subtle()).digest('SHA-256', enc.encode(text));
  return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, '0')).join('');
}
function csv(value) {
  return String(value || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
}
export function allowLists(env = process.env) {
  const allowed = new Set([...csv(env.ALLOWED_EMAILS), ...csv(env.ADMIN_EMAILS)]);
  const admins = new Set(csv(env.ADMIN_EMAILS));
  return { allowed, admins };
}
export async function allowHash(env = process.env) {
  const { allowed } = allowLists(env);
  return sha256Hex(Array.from(allowed).sort().join('\n'));
}
export function isAllowedEmail(email, env = process.env) {
  const e = String(email || '').trim().toLowerCase();
  return !!e && allowLists(env).allowed.has(e);
}
export function roleForEmail(email, env = process.env) {
  return allowLists(env).admins.has(String(email || '').trim().toLowerCase()) ? 'admin' : 'user';
}
export function sessionTtlSeconds(env = process.env) {
  const h = Math.max(1, Math.min(24 * 30, Number(env.SESSION_TTL_HOURS) || 24));
  return h * 3600;
}
export async function signSession(payload, secret) {
  const body = bytesToB64u(enc.encode(JSON.stringify(payload)));
  const key = await (await subtle()).importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await (await subtle()).sign('HMAC', key, enc.encode(body));
  return body + '.' + bytesToB64u(new Uint8Array(sig));
}
export async function verifySession(token, secret, env = process.env) {
  if (!token || !secret) return null;
  const parts = String(token).split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  try {
    const key = await (await subtle()).importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const ok = await (await subtle()).verify('HMAC', key, b64uToBytes(parts[1]), enc.encode(parts[0]));
    if (!ok) return null;
    const payload = JSON.parse(dec.decode(b64uToBytes(parts[0])));
    if (!payload || !payload.email || !payload.exp || payload.exp < Date.now()) return null;
    if (payload.allow !== await allowHash(env)) return null;
    return payload;
  } catch {
    return null;
  }
}
export function getCookie(header, name) {
  const str = String(header || '');
  const prefix = name + '=';
  for (const part of str.split(';')) {
    const p = part.trim();
    if (p.startsWith(prefix)) { try { return decodeURIComponent(p.slice(prefix.length)); } catch { return p.slice(prefix.length); } }
  }
  return '';
}
