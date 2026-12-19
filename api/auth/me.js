import { sessionFromRequest } from '../../lib/auth-http.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });
  const session = await sessionFromRequest(req);
  if (!session) return res.status(401).json({ error: 'signed out' });
  return res.status(200).json({ user: { email: session.email, name: session.name, role: session.role } });
}
