import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (s) => createHash('sha256').update(String(s)).digest();

/** Protects admin routes with a bearer token set in ADMIN_TOKEN. */
export function requireAdmin(adminToken) {
  const expected = adminToken ? digest(adminToken) : null;
  return (req, res, next) => {
    if (!expected) return res.status(503).json({ error: 'Admin API is disabled. Set ADMIN_TOKEN to enable it.' });
    const header = req.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token || !timingSafeEqual(digest(token), expected)) {
      res.set('WWW-Authenticate', 'Bearer');
      return res.status(401).json({ error: 'Invalid or missing admin token' });
    }
    next();
  };
}
