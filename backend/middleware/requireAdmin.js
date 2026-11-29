const requireUser = require('./requireUser');

function requireAdmin(req, res, next) {
  return requireUser(req, res, () => {
    if (String(req.user.role || '').trim().toLowerCase() !== 'admin') {
      return res.status(403).json({ message: 'Administrator access required.' });
    }
    return next();
  });
}

module.exports = requireAdmin;
