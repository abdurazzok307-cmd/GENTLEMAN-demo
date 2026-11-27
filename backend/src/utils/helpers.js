const mongoose = require('mongoose');

class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// Wraps async route handlers so rejected promises reach the error middleware.
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/['’ʻ‘`]/g, '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

async function uniqueSlug(Model, base, excludeId) {
  const root = slugify(base) || 'item';
  let slug = root;
  let n = 2;
  // eslint-disable-next-line no-await-in-loop
  while (await Model.exists({ slug, ...(excludeId ? { _id: { $ne: excludeId } } : {}) })) {
    slug = `${root}-${n}`;
    n += 1;
  }
  return slug;
}

const isObjectId = (value) => typeof value === 'string' && /^[0-9a-fA-F]{24}$/.test(value) && mongoose.isValidObjectId(value);

const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const toInt = (value, fallback, min, max) => {
  const n = parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max ?? n, Math.max(min ?? n, n));
};

const normalizePhone = (phone) => String(phone || '').replace(/[^\d+]/g, '');
const isValidPhone = (phone) => /^\+?\d{9,15}$/.test(normalizePhone(phone));

// Only plain strings are accepted from request bodies (blocks NoSQL operator injection).
const str = (value, max = 500) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/** Returns { lat, lng } for a valid point, null for "no point", throws on garbage. */
function parseLocation(value) {
  if (value === undefined || value === null || value === '') return null;
  const lat = Number(value.lat);
  const lng = Number(value.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw new ApiError(400, 'Invalid map location');
  }
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}

/**
 * True only for requests made on this computer directly (not through a tunnel or proxy).
 * Tunnels such as cloudflared/ngrok add forwarding headers and use a public Host name.
 */
function isLocalRequest(req) {
  const host = String(req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
  const forwarded = req.headers['x-forwarded-for'] || req.headers['x-forwarded-host'] || req.headers['cf-connecting-ip'] || req.headers.forwarded;
  const remote = String(req.socket?.remoteAddress || '');
  const loopback = remote === '::1' || remote.startsWith('127.') || remote === '::ffff:127.0.0.1';
  return !forwarded && loopback && ['localhost', '127.0.0.1', '[::1]'].includes(host);
}

module.exports = {
  parseLocation,
  isLocalRequest,
  ApiError,
  asyncHandler,
  slugify,
  uniqueSlug,
  isObjectId,
  escapeRegex,
  toInt,
  normalizePhone,
  isValidPhone,
  str,
};
