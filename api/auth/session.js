import { parseBody, supabaseUser, issueSession } from '../../lib/auth-http.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const body = parseBody(req);
  const accessToken = String(body.access_token || '');
  if (!accessToken) return res.status(400).json({ error: 'Missing Supabase access token.' });
  const user = await supabaseUser(accessToken);
  if (!user) return res.status(401).json({ error: 'Supabase session is invalid or expired.' });
  const out = await issueSession(res, req, user);
  if (!out.ok) return res.status(out.status || 500).json({ error: out.error });
  return res.status(200).json({ user: out.user });
}
