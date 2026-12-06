const Order = require('../models/Order');
const Product = require('../models/Product');
const StoreSettings = require('../models/StoreSettings');
const { ORDER_STATUS, PENDING_STATUSES } = require('../utils/constants');
const { ApiError, asyncHandler, isObjectId, escapeRegex, toInt, str, isValidPhone, normalizePhone, parseLocation } = require('../utils/helpers');
const { createOrder, changeOrderStatus } = require('../services/orderService');
const { notifyNewOrder, notifyStockAlerts } = require('../services/telegramService');
const { startOfDay } = require('../services/analyticsService');

/** CUSTOMER: demo checkout. No payment is processed. */
const create = asyncHandler(async (req, res) => {
  const info = req.body.customer || {};
  const customerInfo = {
    name: str(info.name, 80),
    phone: normalizePhone(str(info.phone, 25)),
    address: str(info.address, 300),
    notes: str(info.notes, 500),
  };
  const location = parseLocation(info.location);
  if (location) customerInfo.location = location;
  const errors = {};
  if (customerInfo.name.length < 2) errors.name = 'Please enter your name';
  if (!isValidPhone(customerInfo.phone)) errors.phone = 'Please enter a valid phone number';
  if (customerInfo.address.length < 5) errors.address = 'Please enter the delivery address';
  if (Object.keys(errors).length) throw new ApiError(400, 'Please check the checkout form', errors);

  const order = await createOrder({ customer: req.user, rawItems: req.body.items, customerInfo });

  // Remember contact details for the next checkout (only fills empty profile fields).
  let touched = false;
  if (!req.user.phone) {
    req.user.phone = customerInfo.phone;
    touched = true;
  }
  if (!req.user.address) {
    req.user.address = customerInfo.address;
    touched = true;
  }
  if (location && !(req.user.location && req.user.location.lat != null)) {
    req.user.location = location;
    touched = true;
  }
  if (touched) await req.user.save().catch(() => {});

  // Fire-and-forget: Telegram never blocks or fails the order. The stock alert goes after the order message.
  notifyNewOrder(order).then(() => notifyStockAlerts(order.$locals.stockAlerts));
  res.status(201).json({ order });
});

const myOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({ customer: req.user._id }).sort({ createdAt: -1 }).limit(100).lean();
  res.json({ orders });
});

const myOrder = asyncHandler(async (req, res) => {
  const key = String(req.params.id);
  const order = await Order.findOne({
    customer: req.user._id, // a customer can only ever read their own orders
    ...(isObjectId(key) ? { _id: key } : { orderNumber: key.toUpperCase() }),
  }).lean();
  if (!order) throw new ApiError(404, 'Order not found');
  res.json({ order });
});

/** Staff: order list with search, status and date filters. */
const adminList = asyncHandler(async (req, res) => {
  const filter = {};
  const dateFilter = {};
  if (req.query.from && !Number.isNaN(Date.parse(req.query.from))) dateFilter.$gte = new Date(req.query.from);
  if (req.query.to && !Number.isNaN(Date.parse(req.query.to))) dateFilter.$lte = new Date(req.query.to);
  if (Object.keys(dateFilter).length) filter.createdAt = dateFilter;
  if (isObjectId(String(req.query.customer || ''))) filter.customer = req.query.customer;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(String(req.query.q).trim().slice(0, 60)), 'i');
    filter.$or = [{ orderNumber: rx }, { 'customerInfo.name': rx }, { 'customerInfo.phone': rx }];
  }

  // Tab counters respect search/date filters but not the status filter itself.
  const countRows = await Order.aggregate([{ $match: filter }, { $group: { _id: '$status', count: { $sum: 1 } } }]);
  const statusCounts = Object.fromEntries(Object.values(ORDER_STATUS).map((s) => [s, 0]));
  countRows.forEach((r) => {
    statusCounts[r._id] = r.count;
  });
  statusCounts.ALL = countRows.reduce((sum, r) => sum + r.count, 0);

  if (Object.values(ORDER_STATUS).includes(req.query.status)) filter.status = req.query.status;

  const page = toInt(req.query.page, 1, 1, 10000);
  const limit = toInt(req.query.limit, 20, 1, 100);
  const [items, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('orderNumber customer customerInfo total status createdAt items.quantity items.name')
      .lean(),
    Order.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)), statusCounts });
});

const adminGet = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw new ApiError(404, 'Order not found');
  const order = await Order.findById(req.params.id)
    .populate('customer', 'fullName login phone telegramUsername createdAt')
    .populate('statusHistory.by', 'fullName username role')
    .lean();
  if (!order) throw new ApiError(404, 'Order not found');
  res.json({ order });
});

/** ADMIN only: confirm / process / ship / complete / cancel (with reason). */
const changeStatus = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw new ApiError(404, 'Order not found');
  await changeOrderStatus({
    orderId: req.params.id,
    nextStatus: str(req.body.status, 20).toUpperCase(),
    reason: req.body.reason,
    actor: req.user,
  });
  const order = await Order.findById(req.params.id)
    .populate('customer', 'fullName login phone telegramUsername createdAt')
    .populate('statusHistory.by', 'fullName username role')
    .lean();
  res.json({ order });
});

/** Staff: operational summary for the Admin dashboard (today's workload, not business analytics). */
const dashboard = asyncHandler(async (req, res) => {
  const settings = await StoreSettings.getMain();
  const today = startOfDay(new Date());
  const [statusRows, todayRows, totalProducts, activeProducts, lowStock, outOfStock, recentOrders, lowStockProducts] = await Promise.all([
    Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Order.aggregate([
      { $match: { createdAt: { $gte: today } } },
      {
        $group: {
          _id: null,
          orders: { $sum: 1 },
          revenue: { $sum: { $cond: [{ $ne: ['$status', ORDER_STATUS.CANCELLED] }, '$total', 0] } },
        },
      },
    ]),
    Product.countDocuments(),
    Product.countDocuments({ isActive: true }),
    Product.countDocuments({ totalStock: { $gt: 0, $lte: settings.lowStockThreshold } }),
    Product.countDocuments({ totalStock: 0 }),
    Order.find().sort({ createdAt: -1 }).limit(8).select('orderNumber customerInfo.name total status createdAt').lean(),
    Product.find({ totalStock: { $lte: settings.lowStockThreshold } })
      .sort({ totalStock: 1 })
      .limit(6)
      .select('name images totalStock isActive')
      .lean(),
  ]);

  const statusCounts = Object.fromEntries(Object.values(ORDER_STATUS).map((s) => [s, 0]));
  statusRows.forEach((r) => {
    statusCounts[r._id] = r.count;
  });
  res.json({
    statusCounts,
    newOrders: statusCounts.NEW,
    inProgressOrders: PENDING_STATUSES.reduce((sum, s) => sum + statusCounts[s], 0),
    todayOrders: todayRows[0]?.orders || 0,
    todayRevenue: todayRows[0]?.revenue || 0,
    totalProducts,
    activeProducts,
    lowStock,
    outOfStock,
    lowStockThreshold: settings.lowStockThreshold,
    recentOrders,
    lowStockProducts,
  });
});

module.exports = { create, myOrders, myOrder, adminList, adminGet, changeStatus, dashboard };
