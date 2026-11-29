const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const requireUser = require('../middleware/requireUser');

// ============================================================
// FILE UPLOAD SYSTEM (Profile Pic + Proof Photos)
// Files backend/uploads/ folder mein save hoti hain aur
// /uploads/<filename> URL se serve hoti hain (static).
// ============================================================

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const ALLOWED_IMAGE_TYPES = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

// ---- Multer config (disk storage, unique filename, image-only) ----
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const safeExt = ALLOWED_IMAGE_TYPES[file.mimetype];
    if (!safeExt) return cb(new Error('Upload a JPG, PNG, or WebP image.'));
    cb(null, `${file.fieldname}-${req.user.id}-${Date.now()}${safeExt}`);
  }
});

const uploader = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 }, // 8MB cap
  fileFilter: (req, file, cb) => {
    if (ALLOWED_IMAGE_TYPES[file.mimetype]) cb(null, true);
    else cb(new Error('Upload a JPG, PNG, or WebP image.'));
  }
});

// ---- POST /api/upload/profile-pic (profile photo, max 8MB) ----
router.post('/profile-pic', requireUser, uploader.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'File nahi mili — dobara try karein.' });
  res.json({
    success: true,
    url: `/uploads/${req.file.filename}`,
    message: 'Profile picture upload ho gayi!'
  });
});

// ---- POST /api/upload/proof (milestone proof photo, max 8MB) ----
router.post('/proof', requireUser, uploader.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'File nahi mili — dobara try karein.' });
  res.json({
    success: true,
    url: `/uploads/${req.file.filename}`,
    message: 'Proof photo upload ho gayi! Ab AI check chal raha hai...'
  });
});

// ---- Multer/upload errors ko friendly message mein badlo ----
router.use((err, req, res, next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'File bohot bari hai — max 8MB.' });
  }
  return res.status(400).json({ message: (err && err.message) || 'Upload fail hua.' });
});

module.exports = router;