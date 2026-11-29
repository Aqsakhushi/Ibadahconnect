const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const { JWT_SECRET } = require('../config/env');

async function requireUser(req, res, next) {
  const authorization = req.headers.authorization || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return res.status(401).json({ message: 'Authentication required.' });

  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Invalid or expired session.' });
  }

  const userId = decoded.id || decoded._id || decoded.userId;
  if (!mongoose.isValidObjectId(userId)) {
    return res.status(401).json({ message: 'Invalid or expired session.' });
  }

  try {
    const user = await User.findById(userId).select('_id role isActive isVerified cnicStatus performerStatus');
    if (!user || user.isActive === false) {
      return res.status(401).json({ message: 'Active account required.' });
    }
    req.user = user;
    return next();
  } catch (error) {
    console.error('[AUTHORIZATION ERROR]', error.message);
    return res.status(500).json({ message: 'Could not verify account access.' });
  }
}

module.exports = requireUser;
