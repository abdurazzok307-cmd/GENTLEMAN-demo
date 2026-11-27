const Order = require('../models/Order');
const Product = require('../models/Product');
const Category = require('../models/Category');
const User = require('../models/User');
const AdminActivity = require('../models/AdminActivity');
const StoreSettings = require('../models/StoreSettings');
const env = require('../config/env');
const { ApiError } = require('../utils/helpers');
const { ROLES, ORDER_STATUS, PENDING_STATUSES } = require('../utils/constants');

// Asia/Tashkent is UTC+5 all year (no DST), so a fixed offset is exact.
const TZ_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (date) => {
  const shifted = new Date(date.getTime() + TZ_OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - TZ_OFFSET_MS);
};
const dayKey = (date) => new Date(date.getTime() + TZ_OFFSET_MS).toISOString().slice(0, 10);
const parseDay = (text) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(text))) return null;
  const d = new Date(`${text}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : new Date(d.getTime() - TZ_OFFSET_MS);
};

const RANGE_DAYS = { today: 1, '7d': 7, '30d': 30, '90d': 90 };

/** Turns ?range=7d or ?range=custom&from=YYYY-MM-DD&to=YYYY-MM-DD into concrete dates. */
function resolveRange({ range = '30d', from, to } = {}, now = new Date()) {
  let start;
  let end;
  let key = range;

  if (range === 'custom') {
    start = parseDay(from);
    const endDay = parseDay(to);
    if (!start || !endDay) throw new ApiError(400, 'Custom range needs "from" and "to" as YYYY-MM-DD');
    if (endDay < start) throw new ApiError(400, '"from" must not be after "to"');
    end = new Date(endDay.getTime() + DAY_MS - 1);
    if ((end - start) / DAY_MS > 366) throw new ApiError(400, 'Custom range cannot be longer than 366 days');
  } else {
    if (!RANGE_DAYS[range]) key = '30d';
    start = new Date(startOfDay(now).getTime() - (RANGE_DAYS[key] - 1) * DAY_MS);
    end = now;
  }

  const lengthMs = end.getTime() - start.getTime() + 1;
  return {
    key,
    start,
    end,
    prevStart: new Date(start.getTime() - lengthMs),
    prevEnd: new Date(start.getTime() - 1),
    granularity: lengthMs <= DAY_MS ? 'hour' : 'day',
  };
}

const notCancelled = { $ne: ['$status', ORDER_STATUS.CANCELLED] };

async function summarize(start, end) {
  const rows = await Order.aggregate([
    { $match: { createdAt: { $gte: start, $lte: end } } },
    { $group: { _id: '$status', count: { $sum: 1 }, total: { $sum: '$total' }, units: { $sum: { $sum: '$items.quantity' } } } },
  ]);
  const byStatus = Object.fromEntries(Object.values(ORDER_STATUS).map((s) => [s, { count: 0, total: 0 }]));
  let orders = 0;
  let revenue = 0;
  let paidOrders = 0;
  let units = 0;
  rows.forEach((r) => {
    byStatus[r._id] = { count: r.count, total: r.total };
    orders += r.count;
    if (r._id !== ORDER_STATUS.CANCELLED) {
      revenue += r.total;
      paidOrders += r.count;
      units += r.units;
    }
  });
  return {
    revenue,
    orders,
    unitsSold: units,
    avgOrderValue: paidOrders ? Math.round(revenue / paidOrders) : 0,
    avgItemsPerOrder: paidOrders ? Math.round((units / paidOrders) * 100) / 100 : 0,
    pendingOrders: PENDING_STATUSES.reduce((sum, s) => sum + byStatus[s].count, 0),
    completedOrders: byStatus.COMPLETED.count,
    cancelledOrders: byStatus.CANCELLED.count,
    cancellationRate: orders ? Math.round((byStatus.CANCELLED.count / orders) * 1000) / 10 : 0,
    completionRate: orders ? Math.round((byStatus.COMPLETED.count / orders) * 1000) / 10 : 0,
    byStatus,
  };
}

async function timeSeries({ start, end, granularity }) {
  const format = granularity === 'hour' ? '%Y-%m-%dT%H' : '%Y-%m-%d';
  const rows = await Order.aggregate([
    { $match: { createdAt: { $gte: start, $lte: end } } },
    {
      $group: {
        _id: { $dateToString: { format, date: '$createdAt', timezone: env.timezone } },
        orders: { $sum: 1 },
        cancelled: { $sum: { $cond: [notCancelled, 0, 1] } },
        revenue: { $sum: { $cond: [notCancelled, '$total', 0] } },
      },
    },
  ]);
  const map = new Map(rows.map((r) => [r._id, r]));
  const series = [];
  const step = granularity === 'hour' ? 60 * 60 * 1000 : DAY_MS;
  for (let t = start.getTime(); t <= end.getTime(); t += step) {
    const local = new Date(t + TZ_OFFSET_MS).toISOString();
    const key = granularity === 'hour' ? local.slice(0, 13) : local.slice(0, 10);
    const row = map.get(key);
    series.push({
      key,
      label: granularity === 'hour' ? `${local.slice(11, 13)}:00` : key,
      revenue: row ? row.revenue : 0,
      orders: row ? row.orders : 0,
      cancelled: row ? row.cancelled : 0,
    });
  }
  return series;
}

async function salesByCategory(start, end) {
  const rows = await Order.aggregate([
    { $match: { createdAt: { $gte: start, $lte: end }, status: { $ne: ORDER_STATUS.CANCELLED } } },
    { $unwind: '$items' },
    {
      $group: {
        _id: '$items.category',
        snapshotName: { $last: '$items.categoryName' },
        revenue: { $sum: '$items.lineTotal' },
        units: { $sum: '$items.quantity' },
      },
    },
    { $sort: { revenue: -1 } },
  ]);
  const categories = await Category.find().select('name').lean();
  const names = new Map(categories.map((c) => [String(c._id), c.name]));
  const total = rows.reduce((sum, r) => sum + r.revenue, 0);
  return rows.map((r) => ({
    categoryId: r._id,
    name: names.get(String(r._id)) || r.snapshotName || 'Deleted category',
    revenue: r.revenue,
    units: r.units,
    share: total ? Math.round((r.revenue / total) * 1000) / 10 : 0,
  }));
}

/** Every product with units sold / revenue inside the range, ranked by units sold. */
async function productPerformance(start, end) {
  const [sales, products] = await Promise.all([
    Order.aggregate([
      { $match: { createdAt: { $gte: start, $lte: end }, status: { $ne: ORDER_STATUS.CANCELLED } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.product',
          name: { $last: '$items.name' },
          image: { $last: '$items.image' },
          unitsSold: { $sum: '$items.quantity' },
          revenue: { $sum: '$items.lineTotal' },
        },
      },
    ]),
    Product.find().select('name slug images price totalStock isActive category').populate('category', 'name').lean(),
  ]);

  const salesMap = new Map(sales.map((s) => [String(s._id), s]));
  const rows = products.map((p) => {
    const s = salesMap.get(String(p._id));
    salesMap.delete(String(p._id));
    return {
      productId: p._id,
      name: p.name,
      slug: p.slug,
      image: p.images[0] || '',
      category: p.category ? p.category.name : '',
      price: p.price,
      unitsSold: s ? s.unitsSold : 0,
      revenue: s ? s.revenue : 0,
      stock: p.totalStock,
      isActive: p.isActive,
      deleted: false,
    };
  });
  // Products that were deleted after being sold still count towards revenue.
  salesMap.forEach((s) => {
    rows.push({
      productId: s._id,
      name: s.name,
      slug: null,
      image: s.image,
      category: '',
      price: 0,
      unitsSold: s.unitsSold,
      revenue: s.revenue,
      stock: null,
      isActive: false,
      deleted: true,
    });
  });

  rows.sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue || a.name.localeCompare(b.name));
  rows.forEach((r, i) => {
    r.rank = i + 1;
  });
  return rows;
}

async function customerStats(start, end) {
  const customerFilter = { role: ROLES.CUSTOMER };
  const [totalCustomers, newCustomers, inRange] = await Promise.all([
    User.countDocuments(customerFilter),
    User.countDocuments({ ...customerFilter, createdAt: { $gte: start, $lte: end } }),
    Order.aggregate([
      { $match: { createdAt: { $gte: start, $lte: end }, status: { $ne: ORDER_STATUS.CANCELLED } } },
      { $group: { _id: '$customer', orders: { $sum: 1 }, spent: { $sum: '$total' }, lastOrderAt: { $max: '$createdAt' } } },
      { $sort: { spent: -1 } },
    ]),
  ]);

  const buyerIds = inRange.map((r) => r._id);
  const earlier = await Order.distinct('customer', {
    customer: { $in: buyerIds },
    createdAt: { $lt: start },
    status: { $ne: ORDER_STATUS.CANCELLED },
  });
  const earlierSet = new Set(earlier.map(String));
  const returning = inRange.filter((r) => r.orders > 1 || earlierSet.has(String(r._id))).length;

  const top = inRange.slice(0, 10);
  const users = await User.find({ _id: { $in: top.map((t) => t._id) } }).select('fullName phone').lean();
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  return {
    totalCustomers,
    newCustomers,
    activeCustomers: inRange.length,
    returningCustomers: returning,
    firstTimeBuyers: inRange.length - returning,
    repeatRate: inRange.length ? Math.round((returning / inRange.length) * 1000) / 10 : 0,
    avgSpendPerCustomer: inRange.length ? Math.round(inRange.reduce((s, r) => s + r.spent, 0) / inRange.length) : 0,
    topCustomers: top.map((t) => ({
      customerId: t._id,
      name: userMap.get(String(t._id))?.fullName || 'Deleted customer',
      phone: userMap.get(String(t._id))?.phone || '',
      orders: t.orders,
      spent: t.spent,
      lastOrderAt: t.lastOrderAt,
    })),
  };
}

const delta = (current, previous) => {
  if (!previous) return current ? null : 0;
  return Math.round(((current - previous) / previous) * 1000) / 10;
};

/** Full Super Admin analytics payload for a date range. Read-only. */
async function getAnalytics(query) {
  const range = resolveRange(query);
  const settings = await StoreSettings.getMain();

  const [
    summary,
    previous,
    series,
    categories,
    performance,
    customers,
    totalProducts,
    activeProducts,
    activeAdmins,
    totalAdmins,
    lowStock,
    recentOrders,
    recentActivities,
  ] = await Promise.all([
    summarize(range.start, range.end),
    summarize(range.prevStart, range.prevEnd),
    timeSeries(range),
    salesByCategory(range.start, range.end),
    productPerformance(range.start, range.end),
    customerStats(range.start, range.end),
    Product.countDocuments(),
    Product.countDocuments({ isActive: true }),
    User.countDocuments({ role: ROLES.ADMIN, isActive: true }),
    User.countDocuments({ role: ROLES.ADMIN }),
    Product.find({ totalStock: { $lte: settings.lowStockThreshold } })
      .select('name slug images totalStock isActive category')
      .populate('category', 'name')
      .sort({ totalStock: 1 })
      .limit(12)
      .lean(),
    Order.find().sort({ createdAt: -1 }).limit(8).select('orderNumber customerInfo.name total status createdAt items.quantity').lean(),
    AdminActivity.find().sort({ createdAt: -1 }).limit(10).populate('admin', 'fullName username role').lean(),
  ]);

  const live = performance.filter((p) => !p.deleted);
  return {
    demo: env.demoMode,
    range: {
      key: range.key,
      from: range.start,
      to: range.end,
      fromDay: dayKey(range.start),
      toDay: dayKey(range.end),
      granularity: range.granularity,
    },
    summary: {
      ...summary,
      totalProducts,
      activeProducts,
      totalCustomers: customers.totalCustomers,
      activeAdmins,
      totalAdmins,
      revenueDelta: delta(summary.revenue, previous.revenue),
      ordersDelta: delta(summary.orders, previous.orders),
      avgOrderValueDelta: delta(summary.avgOrderValue, previous.avgOrderValue),
    },
    previous: { revenue: previous.revenue, orders: previous.orders, avgOrderValue: previous.avgOrderValue },
    series,
    statusBreakdown: Object.values(ORDER_STATUS).map((status) => ({ status, ...summary.byStatus[status] })),
    salesByCategory: categories,
    productPerformance: performance,
    bestSellers: live.filter((p) => p.unitsSold > 0).slice(0, 5),
    leastSellers: live.filter((p) => p.isActive).slice(-5).reverse(),
    lowStock: lowStock.map((p) => ({
      productId: p._id,
      name: p.name,
      image: p.images[0] || '',
      category: p.category ? p.category.name : '',
      stock: p.totalStock,
      isActive: p.isActive,
    })),
    lowStockThreshold: settings.lowStockThreshold,
    customers,
    recentOrders: recentOrders.map((o) => ({
      id: o._id,
      orderNumber: o.orderNumber,
      customerName: o.customerInfo.name,
      total: o.total,
      status: o.status,
      createdAt: o.createdAt,
      units: o.items.reduce((s, i) => s + i.quantity, 0),
    })),
    recentActivities,
  };
}

module.exports = { getAnalytics, resolveRange, startOfDay, summarize, salesByCategory, productPerformance, customerStats, dayKey, TZ_OFFSET_MS, DAY_MS };
