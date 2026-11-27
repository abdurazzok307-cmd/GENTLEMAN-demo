const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const { ApiError } = require('../utils/helpers');

const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

const storage = multer.diskStorage({
  destination(req, file, cb) {
    const dir = path.join(env.uploadsDir, 'images');
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename(req, file, cb) {
    // Never trust the client file name — generate our own.
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ALLOWED[file.mimetype]}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
  fileFilter(req, file, cb) {
    if (!ALLOWED[file.mimetype]) return cb(new ApiError(400, 'Only JPG, PNG and WEBP images are allowed'));
    return cb(null, true);
  },
});

module.exports = upload;
