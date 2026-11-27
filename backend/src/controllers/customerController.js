const mongoose = require('mongoose');
const User = require('../models/User');
const Order = require('../models/Order');
const Product = require('../models/Product');
const { ROLES, ORDER_STATUS } = require('../utils/constants');
const { ApiError, asyncHandler, isObjectId, escapeRegex, toInt } = require('../utils/helpers');

async function orderStats(customerIds) {
  const rows = await Order.aggregate([
    { $match: { customer: { $in: customerIds } } },
    {
      $group: {
        _id: '$customer',
        ordersCount: { $sum: 1 },
        cancelledCount: { $sum: { $cond: [{ $eq: ['$status', ORDER_STATUS.CANCELLED] }, 1, 0] } },
        totalSpent: { $sum: { $cond: [{ $ne: ['$status', ORDER_STATUS.CANCELLED] }, '$total', 0] } },
        lastOrderAt: { $max: '$createdAt' },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
}

const emptyStats = { ordersCount: 0, cancelledCount: 0, totalSpent: 0, lastOrderAt: null };

/** Staff: customers with order statistics. */
const list = asyncHandler(async (req, res) => {
  const filter = { role: ROLES.CUSTOMER };
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(String(req.query.q).trim().slice(0, 60)), 'i');
    filter.$or = [{ fullName: rx }, { phone: rx }, { login: rx }, { telegramUsername: rx }];
  }
  const page = toInt(req.query.page, 1, 1, 10000);
  const limit = toInt(req.query.limit, 20, 1, 100);

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('fullName login phone address telegramUsername telegramId isActive createdAt lastLoginAt')
      .lean(),
    User.countDocuments(filter),
  ]);
  const stats = await orderStats(users.map((u) => u._id));
  res.json({
    items: users.map((u) => ({ ...u, ...(stats.get(String(u._id)) || emptyStats), _id: u._id })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
});

/** Staff: one customer with full order history. */
const getOne = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw new ApiError(404, 'Customer not found');
  const customer = await User.findOne({ _id: req.params.id, role: ROLES.CUSTOMER })
    .select('fullName login phone address telegramUsername telegramId telegramVerified isActive createdAt lastLoginAt')
    .lean();
  if (!customer) throw new ApiError(404, 'Customer not found');

  const [orders, stats] = await Promise.all([
    Order.find({ customer: customer._id })
      .sort({ createdAt: -1 })
      .select('orderNumber total status createdAt items.name items.quantity')
      .lean(),
    orderStats([new mongoose.Types.ObjectId(String(customer._id))]),
  ]);
  res.json({ customer, orders, stats: stats.get(String(customer._id)) || emptyStats });
});

/** CUSTOMER: favorites stored on the account. */
const favorites = asyncHandler(async (req, res) => {
  const products = await Product.find({ _id: { $in: req.user.favorites || [] }, isActive: true })
    .select('name slug images price oldPrice discountPercent sizes colors totalStock soldCount isFeatured category')
    .populate('category', 'name slug')
    .lean();
  res.json({ ids: (req.user.favorites || []).map(String), products });
});

const toggleFavorite = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  if (!isObjectId(productId) || !(await Product.exists({ _id: productId }))) throw new ApiError(404, 'Product not found');
  const has = (req.user.favorites || []).some((id) => String(id) === productId);
  const updated = await User.findByIdAndUpdate(
    req.user._id,
    has ? { $pull: { favorites: productId } } : { $addToSet: { favorites: productId } },
    { new: true }
  ).select('favorites');
  res.json({ ids: updated.favorites.map(String), added: !has });
});

/** Merges favorites collected while browsing as a guest into the account. */
const syncFavorites = asyncHandler(async (req, res) => {
  const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).filter(isObjectId).slice(0, 200);
  const existing = await Product.find({ _id: { $in: ids } }).distinct('_id');
  const updated = await User.findByIdAndUpdate(req.user._id, { $addToSet: { favorites: { $each: existing } } }, { new: true }).select(
    'favorites'
  );
  res.json({ ids: updated.favorites.map(String) });
});

module.exports = { list, getOne, favorites, toggleFavorite, syncFavorites };
