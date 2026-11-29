const express = require('express');
const User = require('../models/User');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

/* ------------------------------------------------------------------
   DEV SETUP ROUTE (sirf demo/testing ke liye)
   GET /api/devfix/performers

   Kya karta hai:
   - Sab Performers ko auto-assign ke liye eligible banata hai:
       isEmailVerified: true
       isVerified: true
   - CNIC sirf tab Verified karta hai jab abhi Unverified ho
   - Purane sab accounts (sponsors etc.) ka email bhi unlock karta hai

   Real flow waisa hi hai: performer signup -> email verify -> admin Verify.
   Yeh route sirf purane test accounts ko ek click mein fix karta hai.
------------------------------------------------------------------- */

router.get('/', (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Dev fix tool is running. Open /api/devfix/performers in your browser.',
  });
});

router.get('/performers', requireAdmin, async (req, res) => {
  try {
    // This helper may update legacy email flags, but never changes CNIC
    // verification or Admin approval status.
    const perf = await User.updateMany(
      { role: 'Performer' },
      { $set: { isEmailVerified: true } }
    );

    // Unlock email verification for old demo accounts.
    const mails = await User.updateMany(
      { isEmailVerified: { $ne: true } },
      { $set: { isEmailVerified: true } }
    );

    const eligible = await User.find({
      role: 'Performer',
      isEmailVerified: true,
      isVerified: true,
      cnicStatus: 'Verified',
    })
      .select('firstName lastName email city cnicStatus')
      .lean();

    return res.status(200).json({
      success: true,
      message: 'Email flags updated. Only CNIC-verified and Admin-approved performers are eligible for assignment.',
      performersUpdated: perf.modifiedCount,
      emailsUnlocked: mails.modifiedCount,
      eligiblePerformers: eligible.map((p) => ({
        name: `${p.firstName} ${p.lastName}`,
        email: p.email,
        city: p.city || '',
        cnicStatus: p.cnicStatus || 'Unverified',
      })),
    });
  } catch (err) {
    console.error('[DEVFIX] Error:', err.message);
    return res.status(500).json({ success: false, message: 'Dev fix failed: ' + err.message });
  }
});

module.exports = router;