const requireUser = require('./requireUser');

function requireSponsor(req, res, next) {
  return requireUser(req, res, () => {
    if (String(req.user.role || '').trim().toLowerCase() !== 'sponsor') {
      return res.status(403).json({ message: 'Sponsor access required.' });
    }
    return next();
  });
}

module.exports = requireSponsor;
