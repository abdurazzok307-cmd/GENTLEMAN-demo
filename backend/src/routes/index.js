const express = require('express');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const env = require('../config/env');
const upload = require('../middleware/upload');
const { authenticateToken, requireCustomer, requireAdmin, requireSuperAdmin, requireStaff } = require('../middleware/auth');

const auth = require('../controllers/authController');
const categories = require('../controllers/categoryController');
const products = require('../controllers/productController');
const orders = require('../controllers/orderController');
const customers = require('../controllers/customerController');
const admins = require('../controllers/adminsController');
const settings = require('../controllers/settingsController');
const translate = require('../services/translateService');
const stylist = require('../services/stylistService');
const { asyncHandler } = require('../utils/helpers');

const router = express.Router();

// Brute-force protection: only FAILED attempts are counted.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_RATE_LIMIT) || 30,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many failed attempts. Please try again in a few minutes.' },
});

/*
 * PERMISSION MATRIX (enforced here, on the server — the frontend only hides buttons)
 * ───────────────────────────────────────────────────────────────────────────────────
 *  requireCustomer    CUSTOMER only          checkout, own orders, favorites
 *  requireAdmin       ADMIN only             every WRITE on products / categories / stock /
 *                                            order status / store settings / uploads
 *  requireStaff       ADMIN + SUPER_ADMIN    READ access to products, orders, customers, inventory
 *  requireSuperAdmin  SUPER_ADMIN only       analytics, admin management, activity logs, system
 *
 *  => SUPER_ADMIN can never create/edit/delete products (403), ADMIN can never reach
 *     /admins, /analytics or /system (403), CUSTOMER can never reach /admin/* (403).
 */

// ───────────── Public ─────────────
router.get('/health', (req, res) => {
  res.json({ status: 'ok', demoMode: env.demoMode, db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected', time: new Date() });
});
router.get('/settings', settings.getPublic);
router.get('/categories', categories.list);
router.get('/products', products.list);
router.get('/products/home', products.home);
router.get('/products/facets', products.facets);
router.get('/products/sections', products.sections);
router.get('/products/:idOrSlug', products.getOne);

// Personal stylist: outfits built from the products in stock (rule-based, no paid API).
const stylistLimiter = rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false, message: { message: 'Too many requests, please wait a minute' } });
router.post(
  '/stylist',
  stylistLimiter,
  asyncHandler(async (req, res) => {
    res.json(await stylist.suggestOutfits(req.body || {}));
  })
);

// Machine translation (Uzbek → ru/en). Cached in MongoDB; limited per IP because the API is paid.
const translateLimiter = rateLimit({ windowMs: 60 * 1000, limit: 40, standardHeaders: 'draft-7', legacyHeaders: false, message: { message: 'Too many translation requests' } });
router.post(
  '/translate',
  translateLimiter,
  asyncHandler(async (req, res) => {
    res.json({ translations: await translate.translateTexts(req.body.texts, req.body.target) });
  })
);

// ───────────── Authentication ─────────────
router.post('/auth/register', authLimiter, auth.register);
router.post('/auth/login', authLimiter, auth.login);
router.post('/auth/demo-customer', authLimiter, auth.demoCustomer);
router.post('/auth/demo-staff', authLimiter, auth.demoStaff);
router.post('/auth/telegram-staff', authLimiter, auth.telegramStaff);
router.post('/auth/telegram-link', authenticateToken, requireStaff, auth.startTelegramLink);
router.delete('/auth/telegram-link', authenticateToken, requireStaff, auth.unlinkTelegram);
router.post('/auth/telegram', authLimiter, auth.telegram);
router.get('/auth/me', authenticateToken, auth.me);
router.put('/auth/profile', authenticateToken, auth.updateProfile);
router.post('/auth/avatar', authenticateToken, upload.single('avatar'), auth.uploadAvatar);
router.delete('/auth/avatar', authenticateToken, auth.removeAvatar);
router.put('/auth/password', authenticateToken, authLimiter, auth.changePassword);

// ───────────── Customer ─────────────
router.post('/orders', authenticateToken, requireCustomer, orders.create);
router.get('/orders/my', authenticateToken, requireCustomer, orders.myOrders);
router.get('/orders/my/:id', authenticateToken, requireCustomer, orders.myOrder);
router.get('/favorites', authenticateToken, requireCustomer, customers.favorites);
router.put('/favorites/sync', authenticateToken, requireCustomer, customers.syncFavorites);
router.post('/favorites/:productId/toggle', authenticateToken, requireCustomer, customers.toggleFavorite);

// ───────────── Product & category management — ADMIN only ─────────────
router.post('/products', authenticateToken, requireAdmin, products.create);
router.put('/products/:id', authenticateToken, requireAdmin, products.update);
router.delete('/products/:id', authenticateToken, requireAdmin, products.remove);
router.patch('/products/:id/stock', authenticateToken, requireAdmin, products.updateStock);
router.post('/uploads', authenticateToken, requireAdmin, upload.array('images', 8), products.uploadImages);

router.post('/categories', authenticateToken, requireAdmin, categories.create);
router.put('/categories/reorder', authenticateToken, requireAdmin, categories.reorder);
router.put('/categories/:id', authenticateToken, requireAdmin, categories.update);
router.delete('/categories/:id', authenticateToken, requireAdmin, categories.remove);

router.put('/admin/settings', authenticateToken, requireAdmin, settings.update);
router.patch('/admin/orders/:id/status', authenticateToken, requireAdmin, orders.changeStatus);

// ───────────── Staff READ access — ADMIN + SUPER_ADMIN ─────────────
router.get('/admin/dashboard', authenticateToken, requireStaff, orders.dashboard);
router.get('/admin/products', authenticateToken, requireStaff, products.adminList);
router.get('/admin/products/:id', authenticateToken, requireStaff, products.adminGet);
router.get('/admin/categories', authenticateToken, requireStaff, categories.adminList);
router.get('/admin/inventory', authenticateToken, requireStaff, products.inventory);
router.get('/admin/orders', authenticateToken, requireStaff, orders.adminList);
router.get('/admin/orders/:id', authenticateToken, requireStaff, orders.adminGet);
router.get('/admin/customers', authenticateToken, requireStaff, customers.list);
router.get('/admin/customers/:id', authenticateToken, requireStaff, customers.getOne);

// ───────────── SUPER_ADMIN only ─────────────
router.get('/analytics', authenticateToken, requireSuperAdmin, settings.analytics);
router.get('/system', authenticateToken, requireSuperAdmin, settings.system);
router.get('/admins', authenticateToken, requireSuperAdmin, admins.list);
router.post('/admins', authenticateToken, requireSuperAdmin, admins.create);
router.get('/admins/activity', authenticateToken, requireSuperAdmin, admins.activity);
router.get('/admins/:id', authenticateToken, requireSuperAdmin, admins.getOne);
router.put('/admins/:id', authenticateToken, requireSuperAdmin, admins.update);
router.patch('/admins/:id/status', authenticateToken, requireSuperAdmin, admins.setStatus);
router.post('/admins/:id/reset-password', authenticateToken, requireSuperAdmin, admins.resetPassword);

module.exports = router;
