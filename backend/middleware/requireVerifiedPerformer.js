const requireUser = require('./requireUser');

function requireVerifiedPerformer(req, res, next) {
  return requireUser(req, res, () => {
    if (req.user.role !== 'Performer') {
      return res.status(403).json({ message: 'Performer access required.' });
    }
    if (req.user.cnicStatus !== 'Verified') {
      return res.status(403).json({ message: 'Complete CNIC verification before accepting or performing tasks.' });
    }
    if (req.user.isVerified !== true) {
      return res.status(403).json({ message: 'Your performer account must be approved before accepting or performing tasks.' });
    }
    if (['Pending', 'Rejected', 'Suspended'].includes(req.user.performerStatus)) {
      return res.status(403).json({ message: 'Your performer account is not approved for tasks.' });
    }
    return next();
  });
}

module.exports = requireVerifiedPerformer;
