const mongoose = require('mongoose');
const env = require('../config/env');
const StoreSettings = require('../models/StoreSettings');
const User = require('../models/User');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Order = require('../models/Order');
const AdminActivity = require('../models/AdminActivity');
const { ACTIONS } = require('../utils/constants');
const { ApiError, asyncHandler, str } = require('../utils/helpers');
const { logActivity } = require('../services/activityService');
const { getAnalytics } = require('../services/analyticsService');
const { isImagePath } = require('./categoryController');
const pkg = require('../../package.json');

const publicView = (s) => ({
  storeName: s.storeName,
  tagline: s.tagline,
  phone: s.phone,
  address: s.address,
  workingHours: s.workingHours,
  deliveryInfo: s.deliveryInfo,
  socials: s.socials,
  banners: s.banners,
  currency: s.currency,
  lowStockThreshold: s.lowStockThreshold,
  stockAlertThreshold: s.stockAlertThreshold ?? 2,
  demoMode: env.demoMode,
  demoAuthEnabled: env.demoAuthEnabled,
  demoStaffLogin: env.demoAuthEnabled && env.demoStaffLogin && !env.isProduction,
  translationEnabled: Boolean(env.googleTranslateKey),
});

/** Public: store information shown in the storefront. Contains no secrets. */
const getPublic = asyncHandler(async (req, res) => {
  res.json({ settings: publicView(await StoreSettings.getMain()) });
});

/** ADMIN: store contact info, banners and the low-stock threshold. System flags are env-only. */
const update = asyncHandler(async (req, res) => {
  const settings = await StoreSettings.getMain();
  const { body } = req;

  ['storeName', 'tagline', 'phone', 'address', 'workingHours', 'deliveryInfo'].forEach((key) => {
    if (body[key] !== undefined) settings[key] = str(body[key], 300);
  });
  if (body.storeName !== undefined && settings.storeName.length < 2) throw new ApiError(400, 'Store name is required');

  if (body.socials && typeof body.socials === 'object') {
    ['telegram', 'instagram', 'facebook'].forEach((key) => {
      if (body.socials[key] === undefined) return;
      const value = str(body.socials[key], 200);
      if (value && !/^https?:\/\//.test(value)) throw new ApiError(400, `${key} link must start with http:// or https://`);
      settings.socials[key] = value;
    });
  }

  if (body.lowStockThreshold !== undefined) {
    const n = Number(body.lowStockThreshold);
    if (!Number.isInteger(n) || n < 0 || n > 10000) throw new ApiError(400, 'Low-stock threshold must be a whole number ≥ 0');
    settings.lowStockThreshold = n;
  }
  if (body.stockAlertThreshold !== undefined) {
    const n = Number(body.stockAlertThreshold);
    if (!Number.isInteger(n) || n < 0 || n > 1000) throw new ApiError(400, 'Stock alert threshold must be a whole number ≥ 0');
    settings.stockAlertThreshold = n;
  }

  if (body.banners !== undefined) {
    if (!Array.isArray(body.banners) || body.banners.length > 8) throw new ApiError(400, 'Banners must be a list (max 8)');
    settings.banners = body.banners.map((b) => {
      const title = str(b && b.title, 80);
      if (!title) throw new ApiError(400, 'Every banner needs a title');
      const image = str(b.image, 300);
      if (!isImagePath(image)) throw new ApiError(400, 'Invalid banner image');
      const link = str(b.link, 200) || '/catalog';
      if (!link.startsWith('/')) throw new ApiError(400, 'Banner link must be an in-app path such as /catalog');
      return {
        title,
        subtitle: str(b.subtitle, 160),
        cta: str(b.cta, 40),
        link,
        image,
        theme: ['dark', 'gold', 'light'].includes(b.theme) ? b.theme : 'dark',
      };
    });
  }

  await settings.save();
  await logActivity(req.user, ACTIONS.SETTINGS_UPDATED, 'Updated store settings', { type: 'SETTINGS', id: settings._id });
  res.json({ settings: publicView(settings) });
});

/** SUPER_ADMIN: business analytics for a date range. */
const analytics = asyncHandler(async (req, res) => {
  res.json(await getAnalytics(req.query));
});

/** SUPER_ADMIN: read-only technical overview. Never exposes tokens or connection strings. */
const system = asyncHandler(async (req, res) => {
  const [settings, roleRows, products, activeProducts, categories, orders, activities] = await Promise.all([
    StoreSettings.getMain(),
    User.aggregate([{ $group: { _id: '$role', total: { $sum: 1 }, active: { $sum: { $cond: ['$isActive', 1, 0] } } } }]),
    Product.countDocuments(),
    Product.countDocuments({ isActive: true }),
    Category.countDocuments(),
    Order.countDocuments(),
    AdminActivity.countDocuments(),
  ]);
  const users = Object.fromEntries(roleRows.map((r) => [r._id, { total: r.total, active: r.active }]));
  res.json({
    app: { name: pkg.name, version: pkg.version, nodeVersion: process.version, environment: env.nodeEnv },
    server: { time: new Date(), uptimeSeconds: Math.round(process.uptime()), timezone: env.timezone },
    demo: { demoMode: env.demoMode, demoAuthEnabled: env.demoAuthEnabled, seededAt: settings.seededAt || null },
    database: {
      status: ['disconnected', 'connected', 'connecting', 'disconnecting'][mongoose.connection.readyState] || 'unknown',
      name: mongoose.connection.name,
      mode: env.mongoUri ? 'External MongoDB (MONGODB_URI)' : 'Local development database (mongodb-memory-server)',
    },
    telegram: {
      botConfigured: Boolean(env.botToken),
      webAppUrlConfigured: /^https:\/\//.test(env.webAppUrl),
      orderNotificationsConfigured: Boolean(env.botToken && env.adminChatId),
      channelConfigured: Boolean(env.botToken && env.channelId),
      translationEnabled: Boolean(env.googleTranslateKey),
      initDataValidation: env.botToken ? 'ENABLED (HMAC-SHA256)' : 'DISABLED — unverified demo identities',
    },
    security: {
      jwtExpiresIn: env.jwtExpiresIn,
      usingDefaultJwtSecret: env.jwtSecret.startsWith('dev-only'),
      passwordHashing: 'bcrypt (10 rounds)',
    },
    counts: { users, products, activeProducts, categories, orders, activities, lastOrderNumber: settings.orderSeq ? `GM-${100000 + settings.orderSeq}` : null },
    store: publicView(settings),
  });
});

module.exports = { getPublic, update, analytics, system };
