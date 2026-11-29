const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const User = require('../models/User');
const requireAdmin = require('../middleware/requireAdmin');
const requireUser = require('../middleware/requireUser');
const { JWT_SECRET } = require('../config/env');

/* ══════════════════════════════════════════════════════════════
   LOG THROTTLE (same pattern as orders.js)
   Repeat notices print once per 10 min instead of on every hit.
   ══════════════════════════════════════════════════════════════ */
const _logOnce = new Map();
function logOnce(key, msg, ttlMs = 10 * 60 * 1000) {
  const now = Date.now();
  const last = _logOnce.get(key) || 0;
  if (now - last < ttlMs) return;
  _logOnce.set(key, now);
  console.log(msg);
}

/* ══════════════════════════════════════════════════════════════
   CNIC IMAGE UPLOAD (multer disk storage)
   Saved to backend/uploads/cnic — served by server.js static
   middleware at /uploads/cnic/<filename>
   ══════════════════════════════════════════════════════════════ */
const CNIC_DIR = path.join(__dirname, '..', 'uploads', 'cnic');
if (!fs.existsSync(CNIC_DIR)) fs.mkdirSync(CNIC_DIR, { recursive: true });
const CNIC_IMAGE_EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const cnicStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, CNIC_DIR),
  filename: (req, file, cb) => {
    const ext = CNIC_IMAGE_EXTENSIONS[file.mimetype];
    cb(null, `cnic-${Date.now()}-${Math.round(Math.random() * 1000000)}${ext}`);
  },
});

const cnicUpload = multer({
  storage: cnicStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    if (/\/(jpe?g|png|webp)$/i.test(file.mimetype)) return cb(null, true);
    cb(new Error('Only JPG, PNG or WEBP images are allowed.'));
  },
});

/* JSON-error wrapper around multer (avoids HTML error pages) */
const cnicUploadMiddleware = (req, res, next) => {
  cnicUpload.any()(req, res, (err) => {
    if (err) return res.status(400).json({ message: err.message || 'File upload failed.' });
    res.on('finish', () => {
      if (res.statusCode >= 400) removeUploadedFiles(req.files || []);
    });
    next();
  });
};

const cnicSubmissionMiddleware = (req, res, next) => {
  cnicUpload.fields([
    { name: 'cnicFront', maxCount: 1 },
    { name: 'cnicBack', maxCount: 1 },
  ])(req, res, (err) => {
    if (err) return res.status(400).json({ message: err.message || 'File upload failed.' });
    next();
  });
};

/* Pick the first uploaded file (any field name works) */
const pickCnicFile = (req) =>
  req.files && req.files.length
    ? req.files.find((f) => /cnic/i.test(f.fieldname)) || req.files[0]
    : null;

const removeUploadedFiles = (files = []) => {
  files.forEach((file) => fs.unlink(file.path, (error) => {
    if (error && error.code !== 'ENOENT') console.error('[CNIC FILE CLEANUP ERROR]', error.message);
  }));
};

/* Consistent public user shape for the frontend */
const publicUser = (u) => ({
  id: u._id,
  name: `${u.firstName || ''} ${u.lastName || ''}`.trim(),
  firstName: u.firstName || '',
  lastName: u.lastName || '',
  email: u.email,
  phone: u.phone || '',
  country: u.country || '',
  role: u.role || 'Sponsor',
  isActive: u.isActive !== false,
  isEmailVerified: !!u.isEmailVerified,
  isVerified: !!u.isVerified,
  ...(u.role === 'Performer' ? {
    cnicStatus: u.cnicStatus || 'Unverified',
    cnicNumber: u.cnicNumber || '',
  } : {}),
});

/* Single place that signs login tokens (register + login use it) */
const signToken = (user) => jwt.sign({ id: user._id }, JWT_SECRET, { expiresIn: '7d' });

/* ══════════════════════════════════════════════════════════════
   ROUTE 1 — REGISTER
   Accepts: firstName, lastName, email, phone, country,
            cnicNumber (optional), cnic image (optional multipart),
            role (Sponsor | Performer), password
   ══════════════════════════════════════════════════════════════ */
router.post('/register', cnicUploadMiddleware, async (req, res) => {
  try {
    const body = req.body || {};

    // Support both new (firstName/lastName) and legacy (name) clients
    let firstName = String(body.firstName || '').trim();
    let lastName = String(body.lastName || '').trim();
    if (!firstName && body.name) {
      const parts = String(body.name).trim().split(/\s+/);
      firstName = parts.shift() || '';
      lastName = lastName || parts.join(' ');
    }

    const email = String(body.email || '').toLowerCase().trim();
    const password = String(body.password || '');
    const phone = String(body.phone || '').trim();
    const country = String(body.country || '').trim();
    const requestedRole = String(body.role || 'Sponsor').trim().toLowerCase();
    const role = requestedRole === 'performer' ? 'Performer' : 'Sponsor';
    const cnicNumber = role === 'Performer' ? String(body.cnicNumber || '').trim() : '';
    const idNumber = role === 'Performer' ? String(body.idNumber || cnicNumber).trim() : '';
    const city = String(body.city || '').trim();
    const bio = String(body.bio || '').trim();
    const languages = String(body.languages || '').trim();
    const experience = String(body.experience || '').trim();
    const referralCode = String(body.referralCode || '').trim();
    const performerType = String(body.performerType || 'Ibadah Team').trim().replace(/\s*\/\s*/g, '/');
    const uploadedCnicFile = pickCnicFile(req);
    const cnicFile = role === 'Performer' ? uploadedCnicFile : null;
    if (role !== 'Performer' && uploadedCnicFile) removeUploadedFiles(req.files || []);

    if (!firstName || !lastName || !email || !password || !phone || !country) {
      return res.status(400).json({ message: 'First name, last name, email, password, phone and country are required.' });
    }
    if (firstName.length < 2 || firstName.length > 40 || lastName.length < 2 || lastName.length > 40) {
      return res.status(400).json({ message: 'First and last names must each be between 2 and 40 characters.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return res.status(400).json({ message: 'Please enter a valid email address.' });
    }
    if (password.length < 8 || password.length > 128 || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
      return res.status(400).json({ message: 'Password must be 8–128 characters and include an uppercase letter, a number, and a symbol.' });
    }
    const phoneDigits = phone.replace(/\D/g, '');
    if (!/^[+()\d\s.-]+$/.test(phone) || phoneDigits.length < 10 || phoneDigits.length > 15) {
      return res.status(400).json({ message: 'Please enter a valid phone number with 10–15 digits.' });
    }
    if (country.length > 100) {
      return res.status(400).json({ message: 'Country must be 100 characters or fewer.' });
    }
    if (!['sponsor', 'performer'].includes(requestedRole)) {
      return res.status(400).json({ message: 'Account role must be Sponsor or Performer.' });
    }
    if (cnicNumber && !/^\d{5}-\d{7}-\d$/.test(cnicNumber)) {
      return res.status(400).json({ message: 'CNIC format must be 12345-1234567-1.' });
    }
    if (role === 'Performer' && (!/^\d{5}-\d{7}-\d$/.test(cnicNumber) || !cnicFile)) {
      return res.status(400).json({ message: 'Performer registration requires a valid CNIC number and CNIC image.' });
    }
    if (idNumber.length > 40 || city.length > 100 || bio.length > 1000 || languages.length > 150 || experience.length > 100 || referralCode.length > 50) {
      return res.status(400).json({ message: 'Performer details exceed the allowed length.' });
    }
    if (role === 'Performer' && !['Ibadah Team', 'Self/Family'].includes(performerType)) {
      return res.status(400).json({ message: 'Select a valid performer type.' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(400).json({ message: 'This email is already registered. Please log in.' });
    }

    // Optional CNIC picture uploaded together with the form
    const cnicImageUrl = cnicFile ? `/uploads/cnic/${cnicFile.filename}` : '';

    const hasCnic = Boolean(cnicNumber || cnicImageUrl);

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = new User({
      firstName,
      lastName,
      email,
      password: hashedPassword,
      phone,
      country,
      cnicNumber: role === 'Performer' ? cnicNumber : '',
      idNumber: role === 'Performer' ? idNumber : '',
      city,
      bio,
      languages,
      experience,
      referralCode,
      performerType: role === 'Performer' ? performerType : undefined,
      hasIdDoc: role === 'Performer' && Boolean(cnicFile),
      cnicImage: cnicImageUrl,
      role,
      isEmailVerified: false,
      // Performers go through CNIC verification before auto-assignment
      cnicStatus: role === 'Performer' ? (hasCnic ? 'Pending' : 'Unverified') : undefined,
      isVerified: role === 'Performer' ? false : undefined,
    });

    await user.save();

    // FIX (token=undefined): register now ALSO returns a token, same
    // shape as login. Previously only { message, user } came back, so
    // any frontend code reading res.data.token after signup stored
    // the string "undefined" and every later API call failed with 401.
    const token = signToken(user);

    console.log(`[REGISTER] New ${role}: ${firstName} ${lastName} <${email}>`);

    res.status(201).json({
      message: 'Account created successfully. You can now log in.',
      token,
      user: publicUser(user),
    });
  } catch (err) {
    // Two saves racing on the same email end here (duplicate key)
    if (err && err.code === 11000) {
      return res.status(400).json({ message: 'This email is already registered. Please log in.' });
    }
    console.error('[REGISTER ERROR]', err.message);
    res.status(500).json({ message: 'Server error. Please try again.' });
  }
});

/* ══════════════════════════════════════════════════════════════
   ROUTE 2 — VERIFY CNIC (OCR)
   Upload a CNIC picture -> image saved + digits extracted (if
   tesseract.js is installed) -> CNIC field auto-fills on the
   register page. Without tesseract.js the image still uploads
   and the number can be typed manually (field is optional).
   Install OCR support:  npm install tesseract.js
   ══════════════════════════════════════════════════════════════ */
router.post('/verify-cnic', cnicUploadMiddleware, async (req, res) => {
  try {
    const file = pickCnicFile(req);
    if (!file) return res.status(400).json({ message: 'CNIC image is required.' });

    const imageUrl = `/uploads/cnic/${file.filename}`;
    let cnicNumber = '';

    try {
      const Tesseract = require('tesseract.js'); // optional dependency
      const result = await Tesseract.recognize(file.path, 'eng');
      const ocrText = (result && result.data && result.data.text) || '';
      const cleaned = ocrText.replace(/[^0-9-]/g, '');
      const match = cleaned.match(/\d{5}-\d{7}-\d/) || cleaned.match(/\d{13}/);
      if (match) {
        const digits = match[0].replace(/[^0-9]/g, '');
        if (digits.length === 13) {
          cnicNumber = `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
        }
      }
    } catch (e) {
      logOnce('cnic-ocr-missing', '[CNIC OCR] tesseract.js not installed — image saved, number must be typed manually.');
    }

    res.json({
      message: cnicNumber
        ? 'CNIC number extracted successfully.'
        : 'Image uploaded, but OCR could not read the number — please type it manually.',
      cnicNumber,
      imageUrl,
    });
  } catch (err) {
    console.error('[VERIFY-CNIC ERROR]', err.message);
    res.status(500).json({ message: 'CNIC verification failed. Please try again.' });
  }
});

/* ══════════════════════════════════════════════════════════════
   ROUTE 3 — LOGIN (simple, no email-verification blocker)
   ══════════════════════════════════════════════════════════════ */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const normalizedEmail = String(email || '').toLowerCase().trim();
    if (!normalizedEmail) return res.status(400).json({ message: 'Email is required.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Please enter a valid email address.' });
    }
    if (!password) return res.status(400).json({ message: 'Password is required.' });

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(String(password || ''), user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }
    if (user.isActive === false) {
      return res.status(403).json({ message: 'This account has been deactivated. Contact support for assistance.' });
    }

    const token = signToken(user);

    console.log(`[LOGIN] ${user.email} (${user.role || 'Sponsor'})`);

    res.json({ token, user: publicUser(user) });
  } catch (err) {
    console.error('[LOGIN ERROR]', err.message);
    res.status(500).json({ message: 'Server error. Please try again.' });
  }
});

/* ══════════════════════════════════════════════════════════════
   ROUTE 4 — GET CURRENT LOGGED-IN USER (by token)
   ══════════════════════════════════════════════════════════════ */
router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    let token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    // Old sessions may have stored the literal strings "undefined"/"null"
    if (token === 'undefined' || token === 'null') token = '';

    if (!token) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ user: publicUser(user) });
  } catch (err) {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
});

router.get('/cnic/status', requireUser, async (req, res) => {
  if (req.user.role !== 'Performer') {
    return res.status(403).json({ message: 'CNIC verification is available to performers only.' });
  }
  try {
    const user = await User.findById(req.user._id)
      .select('role cnicNumber cnicStatus cnicRejectionReason')
      .lean();
    if (!user) return res.status(404).json({ message: 'Account not found.' });
    return res.json({
      role: user.role,
      cnicNumber: user.cnicNumber || '',
      cnicStatus: user.cnicStatus || 'Unverified',
      cnicRejectionReason: user.cnicRejectionReason || '',
    });
  } catch (error) {
    console.error('[CNIC STATUS ERROR]', error.message);
    return res.status(500).json({ message: 'Could not load CNIC verification status.' });
  }
});

router.post('/cnic/upload', requireUser, (req, res, next) => {
  if (req.user.role !== 'Performer') {
    return res.status(403).json({ message: 'Only performer accounts can submit CNIC verification.' });
  }
  const cnicNumber = String(req.body?.cnicNumber || '').trim();
  if (!/^\d{5}-\d{7}-\d$/.test(cnicNumber)) {
    return res.status(400).json({ message: 'CNIC format must be 12345-1234567-1.' });
  }
  return next();
}, cnicSubmissionMiddleware, async (req, res) => {
  const files = Object.values(req.files || {}).flat();
  const front = req.files?.cnicFront?.[0];
  const back = req.files?.cnicBack?.[0];
  if (!front || !back) {
    removeUploadedFiles(files);
    return res.status(400).json({ message: 'Please upload both CNIC front and back images.' });
  }

  try {
    const user = await User.findOne({ _id: req.user._id, role: 'Performer' });
    if (!user) {
      removeUploadedFiles(files);
      return res.status(404).json({ message: 'Performer account not found.' });
    }
    if (['Pending', 'Verified'].includes(user.cnicStatus)) {
      removeUploadedFiles(files);
      return res.status(409).json({ message: 'Your CNIC submission is already under review or verified.' });
    }

    const previousFiles = [user.cnicFrontImage, user.cnicBackImage]
      .map((value) => path.basename(String(value || '')))
      .filter((name) => name && name !== front.filename && name !== back.filename);
    user.cnicNumber = String(req.body.cnicNumber).trim();
    user.cnicFrontImage = front.filename;
    user.cnicBackImage = back.filename;
    user.cnicStatus = 'Pending';
    user.cnicRejectionReason = '';
    await user.save();

    previousFiles.forEach((name) => {
      if (!/^cnic-[\w-]+\.(jpe?g|png|webp)$/i.test(name)) return;
      fs.unlink(path.join(CNIC_DIR, name), (error) => {
        if (error && error.code !== 'ENOENT') console.error('[CNIC FILE CLEANUP ERROR]', error.message);
      });
    });
    return res.status(201).json({ message: 'CNIC submitted successfully for review.', cnicStatus: user.cnicStatus });
  } catch (error) {
    removeUploadedFiles(files);
    console.error('[CNIC UPLOAD ERROR]', error.message);
    return res.status(500).json({ message: 'Could not save your CNIC submission.' });
  }
});

router.get('/cnic/image/:filename', requireAdmin, (req, res) => {
  const filename = path.basename(req.params.filename);
  if (filename !== req.params.filename || !/^cnic-[\w-]+\.(jpe?g|png|webp)$/i.test(filename)) {
    return res.status(404).json({ message: 'CNIC image not found.' });
  }
  res.set('Cache-Control', 'private, no-store');
  return res.sendFile(path.join(CNIC_DIR, filename), (error) => {
    if (error && !res.headersSent) res.status(error.statusCode === 404 ? 404 : 500).json({ message: 'CNIC image not found.' });
  });
});

router.get('/cnic/admin/all', requireAdmin, async (req, res) => {
  try {
    const submissions = await User.find({ role: 'Performer', cnicStatus: { $in: ['Pending', 'Verified', 'Rejected'] } })
      .select('_id firstName lastName email city performerType cnicNumber idNumber cnicImage cnicFrontImage cnicBackImage cnicStatus cnicRejectionReason updatedAt')
      .sort({ updatedAt: -1 })
      .lean();
    return res.json(submissions.map((submission) => ({
      ...submission,
      cnicNumber: submission.cnicNumber || submission.idNumber || '',
      cnicFrontImage: path.basename(submission.cnicFrontImage || submission.cnicImage || ''),
      cnicBackImage: path.basename(submission.cnicBackImage || ''),
    })));
  } catch (error) {
    console.error('[ADMIN CNIC LIST ERROR]', error.message);
    return res.status(500).json({ message: 'Could not load CNIC submissions.' });
  }
});

router.put('/cnic/admin/verify/:id', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Submission not found.' });
  try {
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'Performer', cnicStatus: 'Pending' },
      { $set: { cnicStatus: 'Verified', cnicRejectionReason: '' } },
      { new: true, runValidators: true }
    ).select('_id cnicStatus');
    if (!user) return res.status(404).json({ message: 'Pending CNIC submission not found.' });
    return res.json({ message: 'CNIC verified.', cnicStatus: user.cnicStatus });
  } catch (error) {
    console.error('[ADMIN CNIC VERIFY ERROR]', error.message);
    return res.status(500).json({ message: 'Could not verify CNIC submission.' });
  }
});

router.put('/cnic/admin/reject/:id', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Submission not found.' });
  const reason = String(req.body?.reason || '').trim();
  if (!reason) return res.status(400).json({ message: 'A rejection reason is required.' });
  if (reason.length > 500) return res.status(400).json({ message: 'Rejection reason must be 500 characters or fewer.' });
  try {
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'Performer', cnicStatus: 'Pending' },
      { $set: { cnicStatus: 'Rejected', cnicRejectionReason: reason } },
      { new: true, runValidators: true }
    ).select('_id cnicStatus');
    if (!user) return res.status(404).json({ message: 'Pending CNIC submission not found.' });
    return res.json({ message: 'CNIC submission rejected.', cnicStatus: user.cnicStatus });
  } catch (error) {
    console.error('[ADMIN CNIC REJECT ERROR]', error.message);
    return res.status(500).json({ message: 'Could not reject CNIC submission.' });
  }
});

router.get('/user/:id', requireUser, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: 'Account not found.' });
  }
  if (String(req.user._id) !== req.params.id) {
    return res.status(403).json({ message: 'You can only view your own profile.' });
  }
  try {
    const user = await User.findById(req.user._id)
      .select('_id firstName lastName email phone country city role isActive isVerified profilePic performerType agencyConnect agencyName agencyWebsite experience umrahProof languages bio availability cnicNumber cnicStatus')
      .lean();
    if (!user) return res.status(404).json({ message: 'Account not found.' });
    if (user.role !== 'Performer') {
      delete user.cnicNumber;
      delete user.cnicStatus;
    }
    return res.json({ user });
  } catch (error) {
    console.error('[PROFILE LOAD ERROR]', error.message);
    return res.status(500).json({ message: 'Could not load profile.' });
  }
});

router.put('/user/:id', requireUser, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: 'Account not found.' });
  }
  if (String(req.user._id) !== req.params.id) {
    return res.status(403).json({ message: 'You can only update your own profile.' });
  }
  const body = req.body || {};
  const fields = Object.keys(body);
  if (!fields.length) return res.status(400).json({ message: 'Provide at least one profile field to update.' });

  if (fields.includes('currentPassword') || fields.includes('newPassword')) {
    if (fields.length !== 2 || !body.currentPassword || !body.newPassword) {
      return res.status(400).json({ message: 'Provide the current and new password together.' });
    }
    const newPassword = String(body.newPassword);
    if (newPassword.length < 8 || newPassword.length > 128 ||
        !/[A-Z]/.test(newPassword) || !/\d/.test(newPassword) || !/[^A-Za-z0-9]/.test(newPassword)) {
      return res.status(400).json({ message: 'New password must be 8–128 characters and include an uppercase letter, a number, and a symbol.' });
    }
    try {
      const user = await User.findById(req.user._id);
      if (!user) return res.status(404).json({ message: 'Account not found.' });
      if (!(await bcrypt.compare(String(body.currentPassword), user.password))) {
        return res.status(400).json({ message: 'Current password is incorrect.' });
      }
      user.password = await bcrypt.hash(newPassword, 10);
      await user.save();
      return res.json({ message: 'Password changed successfully.' });
    } catch (error) {
      console.error('[PASSWORD UPDATE ERROR]', error.message);
      return res.status(500).json({ message: 'Could not update password.' });
    }
  }

  const sponsorFields = ['firstName', 'lastName', 'phone', 'country', 'city', 'profilePic'];
  const performerFields = [...sponsorFields, 'umrahProof', 'experience', 'performerType', 'bio', 'languages', 'availability'];
  const allowedFields = req.user.role === 'Performer' ? performerFields : sponsorFields;
  const unsupportedFields = fields.filter((field) => !allowedFields.includes(field));
  if (unsupportedFields.length) {
    return res.status(400).json({
      message: req.user.role === 'Performer'
        ? 'This profile field cannot be changed here. CNIC details are managed in CNIC Verification.'
        : 'Sponsors can update contact and profile fields only; CNIC is not part of sponsor profiles.',
    });
  }

  const update = {};
  for (const field of ['firstName', 'lastName', 'country', 'city', 'experience', 'bio', 'languages']) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
    if (typeof body[field] !== 'string') return res.status(400).json({ message: `${field} must be text.` });
    update[field] = body[field].trim();
  }
  if (Object.prototype.hasOwnProperty.call(update, 'firstName') &&
      (update.firstName.length < 2 || update.firstName.length > 40)) {
    return res.status(400).json({ message: 'First name must be between 2 and 40 characters.' });
  }
  if (Object.prototype.hasOwnProperty.call(update, 'lastName') &&
      (update.lastName.length < 2 || update.lastName.length > 40)) {
    return res.status(400).json({ message: 'Last name must be between 2 and 40 characters.' });
  }
  if (Object.prototype.hasOwnProperty.call(body, 'phone')) {
    const phone = String(body.phone || '').trim();
    const digits = phone.replace(/\D/g, '');
    if (!/^[+()\d\s.-]+$/.test(phone) || digits.length < 10 || digits.length > 15) {
      return res.status(400).json({ message: 'Phone number must contain 10–15 digits.' });
    }
    update.phone = phone;
  }
  for (const [field, max] of [['country', 100], ['city', 100], ['experience', 100], ['bio', 1000], ['languages', 150]]) {
    if (Object.prototype.hasOwnProperty.call(update, field) && update[field].length > max) {
      return res.status(400).json({ message: `${field} must be ${max} characters or fewer.` });
    }
  }
  if (Object.prototype.hasOwnProperty.call(body, 'performerType')) {
    if (!['Ibadah Team', 'Self/Family'].includes(body.performerType)) {
      return res.status(400).json({ message: 'Select a valid performer type.' });
    }
    update.performerType = body.performerType;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'availability')) {
    if (typeof body.availability !== 'boolean') return res.status(400).json({ message: 'Availability must be true or false.' });
    update.availability = body.availability;
  }
  for (const field of ['profilePic', 'umrahProof']) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
    if (typeof body[field] !== 'string' || !/^\/uploads\/[a-zA-Z0-9_-]+\.(jpe?g|png|webp)$/i.test(body[field])) {
      return res.status(400).json({ message: `${field === 'profilePic' ? 'Profile photo' : 'Umrah proof'} must be an uploaded image.` });
    }
    update[field] = body[field];
  }

  try {
    const projection = req.user.role === 'Performer'
      ? '_id firstName lastName email phone country city role profilePic umrahProof experience performerType bio languages availability cnicNumber cnicStatus isVerified'
      : '_id firstName lastName email phone country city role profilePic';
    const user = await User.findOneAndUpdate(
      { _id: req.user._id, role: req.user.role },
      { $set: update },
      { new: true, runValidators: true }
    ).select(projection);
    if (!user) return res.status(404).json({ message: 'Account not found.' });
    return res.json({ user, message: 'Profile updated.' });
  } catch (error) {
    console.error('[PERFORMER PROFILE UPDATE ERROR]', error.message);
    return res.status(500).json({ message: 'Could not update performer profile.' });
  }
});

router.get('/performers', requireAdmin, async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const query = { role: 'Performer' };
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(escaped, 'i');
      query.$or = [
        { firstName: pattern },
        { lastName: pattern },
        { email: pattern },
        { phone: pattern },
        { country: pattern },
        { city: pattern },
      ];
    }

    const users = await User.find(query)
      .select('_id firstName lastName email phone country city role isActive isVerified performerStatus performerRejectionReason cnicStatus cnicRejectionReason cnicFrontImage cnicBackImage profilePic performerType agencyConnect agencyName agencyWebsite experience umrahProof languages bio hasIdDoc hasProfilePhoto createdAt updatedAt')
      .sort({ createdAt: -1 })
      .lean();
    const performers = users.map((user) => ({
      ...user,
      isActive: user.isActive !== false,
      performerStatus: user.performerStatus || (user.isVerified ? 'Approved' : 'Pending'),
    }));
    const status = String(req.query.status || '').trim().toLowerCase();
    return res.json(status
      ? performers.filter((performer) => performer.performerStatus.toLowerCase() === status)
      : performers);
  } catch (error) {
    console.error('[ADMIN PERFORMERS ERROR]', error.message);
    return res.status(500).json({ message: 'Could not load performers.' });
  }
});

router.put('/verify-performer/:id', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: 'Performer not found.' });
  }
  if (typeof req.body?.isVerified !== 'boolean') {
    return res.status(400).json({ message: 'isVerified must be a boolean.' });
  }
  try {
    const isVerified = req.body.isVerified;
    const filter = { _id: req.params.id, role: 'Performer' };
    if (isVerified) filter.cnicStatus = 'Verified';
    const performer = await User.findOneAndUpdate(
      filter,
      {
        $set: {
          isVerified,
          performerStatus: isVerified ? 'Approved' : 'Pending',
          performerRejectionReason: '',
        },
      },
      { new: true, runValidators: true }
    ).select('_id firstName lastName email isActive isVerified performerStatus performerRejectionReason');
    if (!performer) {
      const performerExists = await User.exists({ _id: req.params.id, role: 'Performer' });
      return res.status(performerExists && isVerified ? 409 : 404).json({
        message: performerExists && isVerified
          ? 'CNIC verification must be completed before approving this performer.'
          : 'Performer not found.',
      });
    }
    return res.json({ performer, message: isVerified ? 'Performer approved.' : 'Performer returned to pending review.' });
  } catch (error) {
    console.error('[ADMIN PERFORMER APPROVAL ERROR]', error.message);
    return res.status(500).json({ message: 'Could not update performer approval.' });
  }
});

router.put('/performer-status/:id', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: 'Performer not found.' });
  }
  const status = String(req.body?.status || '').trim();
  const validStatuses = ['Pending', 'Approved', 'Rejected', 'Suspended'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ message: 'Status must be Pending, Approved, Rejected, or Suspended.' });
  }
  const reason = String(req.body?.reason || '').trim().slice(0, 500);
  if (status === 'Rejected' && !reason) {
    return res.status(400).json({ message: 'A rejection reason is required.' });
  }
  try {
    const filter = { _id: req.params.id, role: 'Performer' };
    if (status === 'Approved') filter.cnicStatus = 'Verified';
    const performer = await User.findOneAndUpdate(
      filter,
      {
        $set: {
          performerStatus: status,
          isVerified: status === 'Approved',
          performerRejectionReason: status === 'Rejected' ? reason : '',
        },
      },
      { new: true, runValidators: true }
    ).select('_id firstName lastName email isActive isVerified performerStatus performerRejectionReason');
    if (!performer) {
      const performerExists = await User.exists({ _id: req.params.id, role: 'Performer' });
      return res.status(performerExists && status === 'Approved' ? 409 : 404).json({
        message: performerExists && status === 'Approved'
          ? 'CNIC verification must be completed before approving this performer.'
          : 'Performer not found.',
      });
    }
    return res.json({ performer, message: `Performer status updated to ${status}.` });
  } catch (error) {
    console.error('[ADMIN PERFORMER STATUS ERROR]', error.message);
    return res.status(500).json({ message: 'Could not update performer status.' });
  }
});

router.put('/agency-connect/:id', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: 'Performer not found.' });
  }
  const action = String(req.body?.action || '');
  if (!['connect', 'reject'].includes(action)) {
    return res.status(400).json({ message: 'Action must be connect or reject.' });
  }
  try {
    let update = action === 'reject'
      ? { agencyConnect: 'None', agencyName: '', agencyWebsite: '' }
      : null;
    if (action === 'connect') {
      const agencyName = String(req.body?.agencyName || '').trim().slice(0, 120);
      const rawWebsite = String(req.body?.agencyWebsite || '').trim();
      if (!agencyName) return res.status(400).json({ message: 'Agency name is required.' });
      let agencyWebsite = '';
      if (rawWebsite) {
        const candidate = /^https?:\/\//i.test(rawWebsite) ? rawWebsite : `https://${rawWebsite}`;
        let parsed;
        try { parsed = new URL(candidate); } catch { return res.status(400).json({ message: 'Enter a valid agency website.' }); }
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          return res.status(400).json({ message: 'Agency website must use HTTP or HTTPS.' });
        }
        agencyWebsite = parsed.toString();
      }
      update = { agencyConnect: 'Connected', agencyName, agencyWebsite };
    }
    const performer = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'Performer' },
      { $set: update },
      { new: true, runValidators: true }
    ).select('_id agencyConnect agencyName agencyWebsite');
    if (!performer) return res.status(404).json({ message: 'Performer not found.' });
    return res.json({
      performer,
      agencyWebsite: performer.agencyWebsite,
      message: action === 'connect' ? 'Agency connected.' : 'Agency request rejected.',
    });
  } catch (error) {
    console.error('[ADMIN AGENCY CONNECT ERROR]', error.message);
    return res.status(500).json({ message: 'Could not update agency connection.' });
  }
});

module.exports = router;