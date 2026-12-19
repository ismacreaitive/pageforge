import { clearSession } from '../../lib/auth-http.js';

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  clearSession(res, req);
  return res.status(200).json({ ok: true });
}
