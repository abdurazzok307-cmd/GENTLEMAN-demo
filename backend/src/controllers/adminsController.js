const crypto = require('crypto');
const User = require('../models/User');
const AdminActivity = require('../models/AdminActivity');
const { ROLES, ACTIONS } = require('../utils/constants');
const { ApiError, asyncHandler, isObjectId, toInt, str, isValidPhone, normalizePhone } = require('../utils/helpers');
const { logActivity } = require('../services/activityService');
const { isStrongPassword, PASSWORD_RULE, LOGIN_RE } = require('./authController');

/**
 * Admin Management — SUPER_ADMIN only (enforced by the router).
 * Every handler works exclusively on accounts whose role is ADMIN, so the
 * Super Admin account itself can never be edited, disabled or reset from here,
 * and no endpoint can create or promote a SUPER_ADMIN.
 */

async function findAdminOr404(id) {
  if (!isObjectId(id)) throw new ApiError(404, 'Admin not found');
  const admin = await User.findOne({ _id: id, role: ROLES.ADMIN });
  if (!admin) throw new ApiError(404, 'Admin not found');
  return admin;
}

function generateTempPassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(12);
  let out = '';
  for (let i = 0; i < 10; i += 1) out += alphabet[bytes[i] % alphabet.length];
  // Guarantees at least one letter and one digit.
  return `${out}${'ABCDEFGHJKLMNPQRSTUVWXYZ'[bytes[10] % 24]}${'23456789'[bytes[11] % 8]}`;
}

const list = asyncHandler(async (req, res) => {
  const admins = await User.find({ role: ROLES.ADMIN }).sort({ createdAt: -1 }).lean();
  const stats = await AdminActivity.aggregate([
    { $match: { admin: { $in: admins.map((a) => a._id) } } },
    { $group: { _id: '$admin', actions: { $sum: 1 }, lastActivityAt: { $max: '$createdAt' } } },
  ]);
  const map = new Map(stats.map((s) => [String(s._id), s]));
  res.json({
    admins: admins.map((a) => ({
      id: a._id,
      fullName: a.fullName,
      username: a.username,
      login: a.login,
      phone: a.phone,
      avatar: a.avatar || '',
      isActive: a.isActive,
      mustChangePassword: a.mustChangePassword,
      lastLoginAt: a.lastLoginAt,
      createdAt: a.createdAt,
      actions: map.get(String(a._id))?.actions || 0,
      lastActivityAt: map.get(String(a._id))?.lastActivityAt || null,
    })),
  });
});

const getOne = asyncHandler(async (req, res) => {
  const admin = await findAdminOr404(req.params.id);
  const activity = await AdminActivity.find({ admin: admin._id }).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ admin: admin.toSafeJSON(), activity });
});

function readProfileFields(body, { partial }) {
  const out = {};
  if (!partial || body.fullName !== undefined) {
    out.fullName = str(body.fullName, 80);
    if (out.fullName.length < 2) throw new ApiError(400, 'Full name is required');
  }
  if (!partial || body.username !== undefined) {
    out.username = str(body.username, 40).toLowerCase();
    if (!LOGIN_RE.test(out.username)) throw new ApiError(400, 'Username must be 3–40 characters: latin letters, digits, dot, dash or underscore');
  }
  if (!partial || body.login !== undefined) {
    out.login = str(body.login, 40).toLowerCase();
    if (!LOGIN_RE.test(out.login)) throw new ApiError(400, 'Login must be 3–40 characters: latin letters, digits, dot, dash or underscore');
  }
  if (body.phone !== undefined) {
    const phone = str(body.phone, 20);
    if (phone && !isValidPhone(phone)) throw new ApiError(400, 'Phone number is not valid');
    out.phone = phone ? normalizePhone(phone) : undefined;
  }
  return out;
}

async function assertUnique(fields, excludeId) {
  const not = excludeId ? { _id: { $ne: excludeId } } : {};
  if (fields.login && (await User.exists({ login: fields.login, ...not }))) throw new ApiError(409, 'This login is already in use');
  if (fields.username && (await User.exists({ username: fields.username, ...not }))) throw new ApiError(409, 'This username is already in use');
}

/** Creates an ordinary ADMIN. The password is returned ONCE in the response and only its bcrypt hash is stored. */
const create = asyncHandler(async (req, res) => {
  const fields = readProfileFields(req.body, { partial: false });
  const { password, confirmPassword } = req.body;
  if (!isStrongPassword(password)) throw new ApiError(400, PASSWORD_RULE);
  if (password !== confirmPassword) throw new ApiError(400, 'Passwords do not match');
  await assertUnique(fields);

  const admin = new User({
    ...fields,
    role: ROLES.ADMIN, // fixed — never read from the request
    isActive: req.body.isActive !== false,
    mustChangePassword: true,
    createdBy: req.user._id,
  });
  await admin.setPassword(password);
  await admin.save();

  await logActivity(req.user, ACTIONS.ADMIN_CREATED, `Created admin account "${admin.fullName}" (login: ${admin.login})`, {
    type: 'USER',
    id: admin._id,
    label: admin.login,
  });
  res.status(201).json({ admin: admin.toSafeJSON(), credentials: { login: admin.login, password } });
});

const update = asyncHandler(async (req, res) => {
  const admin = await findAdminOr404(req.params.id);
  const fields = readProfileFields(req.body, { partial: true });
  await assertUnique(fields, admin._id);
  admin.set(fields);
  await admin.save();
  await logActivity(req.user, ACTIONS.ADMIN_UPDATED, `Updated admin account "${admin.fullName}"`, {
    type: 'USER',
    id: admin._id,
    label: admin.login,
  });
  res.json({ admin: admin.toSafeJSON() });
});

const setStatus = asyncHandler(async (req, res) => {
  if (typeof req.body.isActive !== 'boolean') throw new ApiError(400, 'isActive must be true or false');
  const admin = await findAdminOr404(req.params.id);
  admin.isActive = req.body.isActive;
  await admin.save();
  await logActivity(
    req.user,
    admin.isActive ? ACTIONS.ADMIN_ACTIVATED : ACTIONS.ADMIN_DISABLED,
    `${admin.isActive ? 'Activated' : 'Disabled'} admin account "${admin.fullName}"`,
    { type: 'USER', id: admin._id, label: admin.login }
  );
  res.json({ admin: admin.toSafeJSON() });
});

/** Sets a new temporary password (supplied or generated). Existing sessions of that admin are invalidated. */
const resetPassword = asyncHandler(async (req, res) => {
  const admin = await findAdminOr404(req.params.id);
  let { password } = req.body;
  if (password !== undefined && password !== '') {
    if (!isStrongPassword(password)) throw new ApiError(400, PASSWORD_RULE);
  } else {
    password = generateTempPassword();
  }
  await admin.setPassword(password);
  admin.mustChangePassword = true;
  admin.tokenVersion = (admin.tokenVersion || 0) + 1;
  await admin.save();
  await logActivity(req.user, ACTIONS.ADMIN_PASSWORD_RESET, `Reset the password of admin "${admin.fullName}"`, {
    type: 'USER',
    id: admin._id,
    label: admin.login,
  });
  res.json({ admin: admin.toSafeJSON(), credentials: { login: admin.login, password } });
});

/** Activity log with filters: ?admin=&actionType=&from=&to=&page=&limit= */
const activity = asyncHandler(async (req, res) => {
  const filter = {};
  if (isObjectId(String(req.query.admin || ''))) filter.admin = req.query.admin;
  if (Object.values(ACTIONS).includes(req.query.actionType)) filter.actionType = req.query.actionType;
  const dates = {};
  if (req.query.from && !Number.isNaN(Date.parse(req.query.from))) dates.$gte = new Date(req.query.from);
  if (req.query.to && !Number.isNaN(Date.parse(req.query.to))) dates.$lte = new Date(req.query.to);
  if (Object.keys(dates).length) filter.createdAt = dates;

  const page = toInt(req.query.page, 1, 1, 100000);
  const limit = toInt(req.query.limit, 25, 1, 100);
  const [items, total, staff] = await Promise.all([
    AdminActivity.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('admin', 'fullName username login role')
      .lean(),
    AdminActivity.countDocuments(filter),
    User.find({ role: { $in: [ROLES.ADMIN, ROLES.SUPER_ADMIN] } }).select('fullName username role').sort({ fullName: 1 }).lean(),
  ]);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)), staff, actionTypes: Object.values(ACTIONS) });
});

module.exports = { list, getOne, create, update, setStatus, resetPassword, activity };
