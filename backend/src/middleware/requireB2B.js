// Gates routes that are only available to B2B customers.
// Relies on the `isB2B` claim embedded in the signed access token, so the
// check is O(1) and does not need an extra DB lookup. `tokenVersion` bumps on
// B2B toggle ensure stale tokens are invalidated by `requireAuth` first.
export default function requireB2B(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  if (!req.user.isB2B) return res.status(403).json({ error: 'B2B access required' });
  next();
}
