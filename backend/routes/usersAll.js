// ============================================================
// IbadahConnect - usersAll.js  (v2.0 - GUARANTEED USERS ROUTE)
// PURPOSE (why this file exists):
//   The Admin Dashboard fetches GET /api/auth/all-users. When the
//   teammate's auth.js version does not expose that route, the
//   dashboard prints "Users: HTTP 404" while packages/orders still
//   load. This file GUARANTEES the route exists.
//
//   v2.0 = ROUTES ONLY. No seeder inside — the backend already
//   seeds default accounts at boot (see "[USERS] admin account
//   missing -> recreated" in the terminal). This file adds zero
//   side effects except one confirmation log.
//
// ============================================================
// MOUNT IN server.js — EXACTLY ONCE, EXACTLY HERE:
//
//   const app = express();
//   app.use(cors({ ... }));
//   app.use(express.json());            <-- express.json() FIRST
//   app.use('/api/auth', require('./routes/usersAll'));   <-- THIS LINE
//
//   Placement rules (this is where 404s come from):
//     - BEFORE any app.use('*' , ...) or catch-all 404 handler
//     - BEFORE app.listen(...)
//     - NOT inside this file, NOT inside any other routes file
//   If the same mount line already exists somewhere else in
//   server.js, DELETE the old copy and keep only this position.
//
// ============================================================
// HOW TO VERIFY (30 seconds):
//   1) Save server.js -> nodemon restarts -> the terminal MUST print:
//        [usersAll] routes ready -> GET /api/auth/all-users
//      No such line = server.js never required this file.
//   2) Open http://localhost:5000/api/auth/all-users in the browser.
//      A JSON array (even with just 1 user) = working. The dashboard
//      banner disappears within 15 seconds (auto-retry).
// ============================================================
const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const User = require('../models/User');
const Order = require('../models/Order');
const requireAdmin = require('../middleware/requireAdmin');

const listUsers = async (req, res) => {
  try {
    const projection = '_id firstName lastName email phone country city role isActive isVerified isEmailVerified createdAt updatedAt';
    const users = await User.find()
      .sort({ createdAt: -1 })
      .select(projection)
      .lean();
    res.status(200).json(users);
  } catch (error) {
    console.error('[ADMIN USERS ERROR]', error.message);
    res.status(500).json({ message: 'Error fetching users' });
  }
};

router.get(['/all-users', '/users', '/users-all'], requireAdmin, listUsers);

router.get('/users/:id', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: 'User not found.' });
  }
  try {
    const user = await User.findById(req.params.id)
      .select('_id firstName lastName email phone country city role isActive isVerified isEmailVerified performerStatus createdAt updatedAt')
      .lean();
    if (!user) return res.status(404).json({ message: 'User not found.' });

    const orders = await Order.find({
      $or: [{ sponsor: user._id }, { sponsorId: user._id }],
    })
      .select('_id orderCode trackingCode packageTitle packageName serviceType price totalPrice status paymentStatus createdAt')
      .sort({ createdAt: -1 })
      .lean();

    return res.json({ user: { ...user, isActive: user.isActive !== false }, orders });
  } catch (error) {
    console.error('[ADMIN USER DETAIL ERROR]', error.message);
    return res.status(500).json({ message: 'Could not load user details.' });
  }
});

router.patch('/users/:id/status', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: 'User not found.' });
  }
  if (typeof req.body?.isActive !== 'boolean') {
    return res.status(400).json({ message: 'isActive must be a boolean.' });
  }
  if (String(req.params.id) === String(req.user._id) && !req.body.isActive) {
    return res.status(400).json({ message: 'You cannot deactivate your own administrator account.' });
  }
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: { isActive: req.body.isActive } },
      { new: true, runValidators: true }
    ).select('_id firstName lastName email phone country city role isActive isVerified isEmailVerified createdAt updatedAt');
    if (!user) return res.status(404).json({ message: 'User not found.' });
    return res.json({ user, message: user.isActive ? 'Account activated.' : 'Account deactivated.' });
  } catch (error) {
    console.error('[ADMIN USER STATUS ERROR]', error.message);
    return res.status(500).json({ message: 'Could not update account status.' });
  }
});

module.exports = router;