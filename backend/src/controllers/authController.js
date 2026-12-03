const crypto = require('crypto');
const env = require('../config/env');
const User = require('../models/User');
const { signToken } = require('../middleware/auth');
const { ROLES, ACTIONS } = require('../utils/constants');
const { ApiError, asyncHandler, str, isValidPhone, normalizePhone, parseLocation, isLocalRequest } = require('../utils/helpers');
const { logActivity } = require('../services/activityService');
const { validateInitData, parseUnverifiedInitData } = require('../services/telegramService');

const LOGIN_RE = /^[a-z0-9._-]{3,40}$/;
const isStrongPassword = (p) => typeof p === 'string' && p.length >= 8 && p.length <= 72 && /[A-Za-z]/.test(p) && /\d/.test(p);
const PASSWORD_RULE = 'Password must be 8–72 characters and contain at least one letter and one digit';

const authResponse = (user, extra = {}) => ({
  token: signToken(user),
  user: { ...user.toSafeJSON(), favorites: user.favorites || [] },
  ...extra,
});

/** Public sign-up. ALWAYS creates a CUSTOMER — any "role" sent by the client is ignored. */
const register = asyncHandler(async (req, res) => {
  const fullName = str(req.body.fullName, 80);
  const login = str(req.body.login, 40).toLowerCase();
  const { password } = req.body;
  const phone = str(req.body.phone, 20);

  if (fullName.length < 2) throw new ApiError(400, 'Please enter your full name');
  if (!LOGIN_RE.test(login)) throw new ApiError(400, 'Login must be 3–40 characters: latin letters, digits, dot, dash or underscore');
  if (!isStrongPassword(password)) throw new ApiError(400, PASSWORD_RULE);
  if (phone && !isValidPhone(phone)) throw new ApiError(400, 'Phone number is not valid');
  if (await User.exists({ login })) throw new ApiError(409, 'This login is already taken');

  const user = new User({ fullName, login, phone: phone ? normalizePhone(phone) : undefined, role: ROLES.CUSTOMER });
  await user.setPassword(password);
  user.lastLoginAt = new Date();
  await user.save();
  res.status(201).json(authResponse(user));
});

/** Login + password sign-in for every role. */
const login = asyncHandler(async (req, res) => {
  const loginValue = str(req.body.login, 40).toLowerCase();
  const { password } = req.body;
  if (!loginValue || typeof password !== 'string' || !password) throw new ApiError(400, 'Login and password are required');

  const user = await User.findOne({ login: loginValue }).select('+passwordHash');
  // Same message for "no such user" and "wrong password" — no account enumeration.
  if (!user || !(await user.comparePassword(password))) throw new ApiError(401, 'Invalid login or password');
  if (!user.isActive) throw new ApiError(403, 'This account is disabled. Please contact the Super Admin.');

  user.lastLoginAt = new Date();
  await user.save();
  if (user.role !== ROLES.CUSTOMER) {
    await logActivity(user, ACTIONS.LOGIN, `${user.fullName} signed in`, { type: 'USER', id: user._id, label: user.login });
  }
  res.json(authResponse(user));
});

/**
 * DEVELOPMENT / DEMO ONLY — one-click sign-in as the seeded demo customer.
 * Disabled unless DEMO_AUTH_ENABLED=true. Can never return a staff account.
 */
/**
 * DEVELOPMENT / DEMO ONLY — one-click sign-in as the SEEDED Admin or Super Admin.
 * Works only when DEMO_AUTH_ENABLED=true and NODE_ENV is not production, and only for the
 * accounts named in SEED_ADMIN1_LOGIN / SEED_SUPERADMIN_LOGIN. It can never pick another
 * account, never create one, and refuses disabled accounts.
 */
const demoStaff = asyncHandler(async (req, res) => {
  if (!env.demoAuthEnabled || env.isProduction) throw new ApiError(403, 'Demo authentication is disabled');
  // Password-less STAFF sign-in: from this computer, or from anywhere when DEMO_STAFF_LOGIN=true (public demo).
  if (!env.demoStaffLogin && !isLocalRequest(req)) throw new ApiError(403, 'Demo staff sign-in is available on localhost only');
  const role = req.body.role === ROLES.SUPER_ADMIN ? ROLES.SUPER_ADMIN : req.body.role === ROLES.ADMIN ? ROLES.ADMIN : null;
  if (!role) throw new ApiError(400, 'role must be ADMIN or SUPER_ADMIN');

  const loginValue = (role === ROLES.SUPER_ADMIN ? env.seed.superLogin : env.seed.admin1Login).toLowerCase();
  const user = await User.findOne({ login: loginValue, role });
  if (!user) throw new ApiError(404, 'Demo account not found. Run "npm run seed:reset" in the backend folder.');
  if (!user.isActive) throw new ApiError(403, 'This demo account is disabled');

  user.lastLoginAt = new Date();
  await user.save();
  await logActivity(user, ACTIONS.LOGIN, `${user.fullName} signed in (demo button)`, { type: 'USER', id: user._id, label: user.login });
  res.json(authResponse(user, { demo: true }));
});

/**
 * STAFF: starts linking this account to a Telegram account.
 * Returns a one-time deep link (valid 10 minutes); opening it in Telegram and pressing Start
 * lets the bot attach the sender's Telegram ID to this staff profile.
 */
const startTelegramLink = asyncHandler(async (req, res) => {
  const { getBotUsername } = require('../bot/bot');
  const botUsername = getBotUsername();
  if (!botUsername) throw new ApiError(503, 'Telegram bot is not running');
  const code = crypto.randomBytes(12).toString('hex');
  await User.updateOne({ _id: req.user._id }, { $set: { telegramLinkCode: code, telegramLinkExpires: new Date(Date.now() + 10 * 60 * 1000) } });
  res.json({ link: `https://t.me/${botUsername}?start=link_${code}`, expiresInMinutes: 10 });
});

const unlinkTelegram = asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $unset: { staffTelegramId: 1, staffTelegramUsername: 1, telegramLinkCode: 1, telegramLinkExpires: 1 } });
  const user = await User.findById(req.user._id);
  res.json({ user: { ...user.toSafeJSON(), favorites: [] } });
});

/**
 * STAFF sign-in inside the Telegram Mini App. Requires BOT_TOKEN: the initData signature is
 * always verified here — there is no unverified demo fallback for staff.
 */
const telegramStaff = asyncHandler(async (req, res) => {
  if (!env.botToken) throw new ApiError(503, 'Telegram sign-in is not configured');
  const result = validateInitData(typeof req.body.initData === 'string' ? req.body.initData : '', env.botToken);
  if (!result.ok) throw new ApiError(401, `Telegram data validation failed (${result.reason})`);
  const user = await User.findOne({ staffTelegramId: result.user.id, role: { $in: [ROLES.ADMIN, ROLES.SUPER_ADMIN] } });
  if (!user) throw new ApiError(404, 'This Telegram account is not linked to a staff account');
  if (!user.isActive) throw new ApiError(403, 'This account is disabled. Please contact the Super Admin.');
  user.lastLoginAt = new Date();
  await user.save();
  await logActivity(user, ACTIONS.LOGIN, `${user.fullName} signed in (Telegram)`, { type: 'USER', id: user._id, label: user.login });
  res.json(authResponse(user));
});

const demoCustomer = asyncHandler(async (req, res) => {
  if (!env.demoAuthEnabled) throw new ApiError(403, 'Demo authentication is disabled');

  let user = await User.findOne({ login: 'demo', role: ROLES.CUSTOMER });
  if (!user) {
    if (await User.exists({ login: 'demo' })) throw new ApiError(409, 'Demo customer account is unavailable');
    user = new User({
      fullName: 'Demo Mijoz',
      login: 'demo',
      phone: '+998901234567',
      address: "Toshkent sh., Amir Temur shoh ko'chasi, 15-uy",
      role: ROLES.CUSTOMER,
      isDemo: true,
    });
    await user.setPassword(env.seed.customerPassword);
  }
  if (!user.isActive) throw new ApiError(403, 'Demo customer account is disabled');
  user.lastLoginAt = new Date();
  await user.save();
  res.json(authResponse(user, { demo: true }));
});

/**
 * Telegram Mini App sign-in.
 *  - BOT_TOKEN configured: initData signature is validated (HMAC-SHA256) -> verified identity.
 *  - BOT_TOKEN missing + DEMO_AUTH_ENABLED: the user is read from initData WITHOUT validation
 *    and flagged telegramVerified=false. This is a demo convenience and must not ship to production.
 */
const telegram = asyncHandler(async (req, res) => {
  const initData = typeof req.body.initData === 'string' ? req.body.initData : '';
  let tgUser = null;
  let verified = false;

  if (env.botToken) {
    const result = validateInitData(initData, env.botToken);
    if (!result.ok) throw new ApiError(401, `Telegram data validation failed (${result.reason})`);
    tgUser = result.user;
    verified = true;
  } else if (env.demoAuthEnabled) {
    tgUser = parseUnverifiedInitData(initData);
    if (!tgUser) throw new ApiError(400, 'Telegram user data is missing');
  } else {
    throw new ApiError(503, 'Telegram authentication is not configured');
  }

  let user = await User.findOne({ telegramId: tgUser.id });
  if (user && user.role !== ROLES.CUSTOMER) throw new ApiError(403, 'Telegram sign-in is available for customers only');
  if (user && !user.isActive) throw new ApiError(403, 'This account is disabled');

  const fullName = `${tgUser.firstName} ${tgUser.lastName}`.trim().slice(0, 80) || `Telegram ${tgUser.id}`;
  if (!user) {
    user = new User({ fullName, role: ROLES.CUSTOMER, telegramId: tgUser.id });
  }
  user.telegramUsername = tgUser.username || undefined;
  user.telegramVerified = verified;
  user.lastLoginAt = new Date();
  await user.save();

  res.json(
    authResponse(user, {
      telegramVerified: verified,
      ...(verified ? {} : { warning: 'Telegram identity was NOT verified (demo mode, BOT_TOKEN is not configured).' }),
    })
  );
});

const me = asyncHandler(async (req, res) => {
  res.json({ user: { ...req.user.toSafeJSON(), favorites: req.user.favorites || [] } });
});

/** Own profile only. Role, login, status etc. are NOT editable here (whitelist). */
const updateProfile = asyncHandler(async (req, res) => {
  const { user } = req;
  if (req.body.fullName !== undefined) {
    const fullName = str(req.body.fullName, 80);
    if (fullName.length < 2) throw new ApiError(400, 'Please enter your full name');
    user.fullName = fullName;
  }
  if (req.body.phone !== undefined) {
    const phone = str(req.body.phone, 20);
    if (phone && !isValidPhone(phone)) throw new ApiError(400, 'Phone number is not valid');
    user.phone = phone ? normalizePhone(phone) : undefined;
  }
  if (req.body.address !== undefined) user.address = str(req.body.address, 300) || undefined;
  if (req.body.location !== undefined) {
    const point = parseLocation(req.body.location);
    user.location = point || undefined;
  }
  if (req.body.lang !== undefined) {
    const allowed = user.role === ROLES.CUSTOMER ? ['uz', 'ru', 'en'] : ['uz', 'ru'];
    if (!allowed.includes(req.body.lang)) throw new ApiError(400, 'Unsupported language');
    user.lang = req.body.lang;
  }
  if (req.body.theme !== undefined) {
    if (!['light', 'dark', 'system'].includes(req.body.theme)) throw new ApiError(400, 'Unsupported theme');
    user.theme = req.body.theme;
  }
  await user.save();
  res.json({ user: { ...user.toSafeJSON(), favorites: user.favorites || [] } });
});

/** Own avatar. The file is validated and renamed by the upload middleware. */
const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, 'No image was uploaded');
  req.user.avatar = `/uploads/images/${req.file.filename}`;
  await req.user.save();
  res.json({ user: { ...req.user.toSafeJSON(), favorites: req.user.favorites || [] } });
});

const removeAvatar = asyncHandler(async (req, res) => {
  req.user.avatar = '';
  await req.user.save();
  res.json({ user: { ...req.user.toSafeJSON(), favorites: req.user.favorites || [] } });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!user.passwordHash) throw new ApiError(400, 'This account signs in with Telegram and has no password');
  if (typeof currentPassword !== 'string' || !(await user.comparePassword(currentPassword))) {
    throw new ApiError(400, 'Current password is incorrect');
  }
  if (!isStrongPassword(newPassword)) throw new ApiError(400, PASSWORD_RULE);
  if (newPassword === currentPassword) throw new ApiError(400, 'New password must be different from the current one');

  await user.setPassword(newPassword);
  user.mustChangePassword = false;
  user.tokenVersion = (user.tokenVersion || 0) + 1; // signs out every other session
  await user.save();
  if (user.role !== ROLES.CUSTOMER) {
    await logActivity(user, ACTIONS.PASSWORD_CHANGED, `${user.fullName} changed their password`, {
      type: 'USER',
      id: user._id,
      label: user.login,
    });
  }
  res.json(authResponse(user));
});

module.exports = { register, login, demoCustomer, demoStaff, startTelegramLink, unlinkTelegram, telegramStaff, telegram, me, updateProfile, uploadAvatar, removeAvatar, changePassword, isStrongPassword, PASSWORD_RULE, LOGIN_RE };
