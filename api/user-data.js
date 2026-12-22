import { sessionFromRequest } from '../lib/auth-http.js';

const TOOL_RE = /^[a-zA-Z0-9_:\-]{1,80}$/;
const MAX_DATA_CHARS = 2_000_000;

function supa() {
  const base = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SECRET_KEY || '';
  if (!base || !key) return null;
  return { base: base + '/rest/v1/forge_kv', key };
}
function headers(key, extra = {}) {
  return { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', ...extra };
}
function json(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

export default async function handler(req, res) {
  const session = await sessionFromRequest(req);
  if (!session || !session.email) return json(res, 401, { error: 'Please sign in to continue.' });
  const s = supa();
  if (!s) return json(res, 500, { error: 'Cloud sync is not configured on the server.' });
  const email = session.email;
  const url = new URL(req.url, 'http://local');
  const tool = String(url.searchParams.get('tool') || '');

  try {
    if (req.method === 'GET') {
      if (tool) {
        if (!TOOL_RE.test(tool)) return json(res, 400, { error: 'Bad tool name.' });
        const r = await fetch(`${s.base}?email=eq.${encodeURIComponent(email)}&tool=eq.${encodeURIComponent(tool)}&select=data,updated_at&limit=1`, { headers: headers(s.key) });
        if (!r.ok) return json(res, 502, { error: 'Storage read failed.' });
        const rows = await r.json();
        const row = Array.isArray(rows) ? rows[0] : null;
        return json(res, 200, { tool, data: row ? row.data : null, updatedAt: row ? row.updated_at : null });
      }
      const r = await fetch(`${s.base}?email=eq.${encodeURIComponent(email)}&select=tool,data,updated_at`, { headers: headers(s.key) });
      if (!r.ok) return json(res, 502, { error: 'Storage read failed.' });
      const rows = await r.json();
      const out = {};
      for (const row of Array.isArray(rows) ? rows : []) out[row.tool] = { data: row.data, updatedAt: row.updated_at };
      return json(res, 200, { tools: out });
    }

    if (req.method === 'PUT' || req.method === 'POST') {
      let body = req.body;
      if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
      body = body || {};
      const t = String(body.tool || tool || '');
      if (!TOOL_RE.test(t)) return json(res, 400, { error: 'Bad tool name.' });
      const data = body.data;
      const payload = JSON.stringify(data);
      if (payload.length > MAX_DATA_CHARS) return json(res, 413, { error: 'Data too large to sync.' });
      const r = await fetch(s.base, {
        method: 'POST',
        headers: headers(s.key, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify({ email, tool: t, data, updated_at: new Date().toISOString() })
      });
      if (!r.ok) return json(res, 502, { error: 'Storage write failed.' });
      return json(res, 200, { ok: true, tool: t });
    }

    if (req.method === 'DELETE') {
      if (!tool || !TOOL_RE.test(tool)) return json(res, 400, { error: 'Bad tool name.' });
      const r = await fetch(`${s.base}?email=eq.${encodeURIComponent(email)}&tool=eq.${encodeURIComponent(tool)}`, { method: 'DELETE', headers: headers(s.key, { Prefer: 'return=minimal' }) });
      if (!r.ok) return json(res, 502, { error: 'Storage delete failed.' });
      return json(res, 200, { ok: true });
    }

    return json(res, 405, { error: 'GET, PUT, POST or DELETE only' });
  } catch (e) {
    return json(res, 500, { error: 'Cloud sync error.' });
  }
}
