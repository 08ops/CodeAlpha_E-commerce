function requireAuth(req, res, next) {
  if (req.session && req.session.userId) return next();
  res.status(401).json({ error: 'Please log in to continue' });
}

function optionalAuth(req, res, next) {
  // Just continues — routes can check req.session.userId themselves
  next();
}

module.exports = { requireAuth, optionalAuth };
