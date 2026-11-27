const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const env = require('../config/env');
const User = require('../models/User');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Order = require('../models/Order');
const AdminActivity = require('../models/AdminActivity');
const StoreSettings = require('../models/StoreSettings');
const Review = require('../models/Review');
const { ROLES, ACTIONS } = require('../utils/constants');
const { slugify } = require('../utils/helpers');
const data = require('./seedData');
const { ensureDemoImages, productImageUrl, categoryImageUrl, bannerImageUrl } = require('./demoImages');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const TZ = 5 * HOUR; // Asia/Tashkent
const HISTORY_DAYS = 90;

// Deterministic PRNG: the same seed always produces the same demo data set.
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function runSeed({ reset = false, log = console.log } = {}) {
  const rnd = mulberry32(20240915);
  const int = (min, max) => Math.floor(rnd() * (max - min + 1)) + min;
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const weighted = (list, weightOf) => {
    const total = list.reduce((s, x) => s + weightOf(x), 0);
    let r = rnd() * total;
    for (const x of list) {
      r -= weightOf(x);
      if (r <= 0) return x;
    }
    return list[list.length - 1];
  };

  if (reset) {
    await Promise.all([User, Product, Category, Order, AdminActivity, StoreSettings, Review].map((m) => m.deleteMany({})));
    log('Existing data removed');
  } else if ((await User.estimatedDocumentCount()) > 0) {
    log('Database already contains data — nothing to do. Use "npm run seed:reset" to wipe and re-create the demo data.');
    return { skipped: true };
  }
  await Promise.all([User, Product, Category, Order, AdminActivity, StoreSettings, Review].map((m) => m.init()));

  const now = new Date();
  const todayStart = new Date(Math.floor((now.getTime() + TZ) / DAY) * DAY - TZ);
  ensureDemoImages(true);

  // ── Staff
  const hash = (plain) => bcrypt.hash(plain, 10);
  const superAdmin = await User.create({
    fullName: 'Store Owner',
    username: 'owner',
    login: env.seed.superLogin.toLowerCase(),
    passwordHash: await hash(env.seed.superPassword),
    role: ROLES.SUPER_ADMIN,
    phone: '+998901000001',
    createdAt: new Date(now - 160 * DAY),
    isDemo: true,
  });
  const admins = await User.create([
    {
      fullName: 'Aziz Karimov',
      username: 'aziz.manager',
      login: env.seed.admin1Login.toLowerCase(),
      passwordHash: await hash(env.seed.admin1Password),
      role: ROLES.ADMIN,
      phone: '+998901000002',
      createdBy: superAdmin._id,
      createdAt: new Date(now - 155 * DAY),
      isDemo: true,
    },
    {
      fullName: 'Dilnoza Rahimova',
      username: 'dilnoza.sales',
      login: env.seed.admin2Login.toLowerCase(),
      passwordHash: await hash(env.seed.admin2Password),
      role: ROLES.ADMIN,
      phone: '+998901000003',
      createdBy: superAdmin._id,
      createdAt: new Date(now - 120 * DAY),
      isDemo: true,
    },
  ]);
  const activities = admins.map((a) => ({
    admin: superAdmin._id,
    actionType: ACTIONS.ADMIN_CREATED,
    description: `Created admin account "${a.fullName}" (login: ${a.login})`,
    entityType: 'USER',
    entityId: a._id,
    entityLabel: a.login,
    createdAt: a.createdAt,
  }));

  // ── Categories
  const categories = await Category.create(
    data.CATEGORIES.map((c, i) => ({ name: c.name, slug: c.slug, image: categoryImageUrl(c), order: i, createdAt: new Date(now - 158 * DAY) }))
  );
  const catBySlug = new Map(categories.map((c) => [c.slug, c]));

  // ── Products (stock and soldCount are filled in after the orders are generated)
  const products = data.PRODUCTS.map((p) => {
    const colors = p.colors.map((key) => data.COLORS[key]);
    return {
      _id: new mongoose.Types.ObjectId(),
      seed: p,
      name: p.name,
      slug: slugify(p.name),
      description: p.description,
      category: catBySlug.get(p.cat)._id,
      categoryName: catBySlug.get(p.cat).name,
      images: p.colors.map((key) => productImageUrl(p, key)),
      price: p.price,
      oldPrice: p.oldPrice,
      sizes: p.sizes,
      colors,
      isFeatured: p.featured,
      isActive: true,
      createdAt: new Date(now - p.age * DAY - int(0, 20) * HOUR),
      sold: 0,
    };
  });
  products.forEach((p) =>
    activities.push({
      admin: pick(admins)._id,
      actionType: ACTIONS.PRODUCT_CREATED,
      description: `Created product "${p.name}"`,
      entityType: 'PRODUCT',
      entityId: p._id,
      entityLabel: p.name,
      createdAt: p.createdAt,
    })
  );

  // ── Customers
  const customerHash = await hash(env.seed.customerPassword);
  const customers = [];
  const usedNames = new Set();
  for (let i = 0; i < 48; i += 1) {
    let fullName;
    do fullName = `${pick(data.FIRST_NAMES)} ${pick(data.LAST_NAMES)}`;
    while (usedNames.has(fullName));
    usedNames.add(fullName);
    customers.push({
      _id: new mongoose.Types.ObjectId(),
      fullName: i === 0 ? 'Demo Mijoz' : fullName,
      login: i === 0 ? 'demo' : `customer${String(i).padStart(2, '0')}`,
      passwordHash: customerHash,
      role: ROLES.CUSTOMER,
      phone: i === 0 ? '+998901234567' : `+9989${pick(['0', '1', '3', '4', '7', '9'])}${String(int(1000000, 9999999))}`,
      address: i === 0 ? "Toshkent sh., Amir Temur shoh ko'chasi, 15-uy" : pick(data.ADDRESSES),
      joined: i === 0 ? now.getTime() - 88 * DAY : now.getTime() - int(2, 100) * DAY,
      loyalty: i === 0 ? 4 : pick([1, 1, 1, 2, 2, 3, 5]),
      isDemo: true,
    });
  }

  // ── Orders: ~3–4 per day with a gentle upward trend and busier weekends
  const orders = [];
  for (let d = HISTORY_DAYS - 1; d >= 0; d -= 1) {
    const dayStart = todayStart.getTime() - d * DAY;
    const weekday = new Date(dayStart + TZ).getUTCDay();
    const trend = 2.2 + 2.2 * ((HISTORY_DAYS - 1 - d) / (HISTORY_DAYS - 1));
    const count = Math.round(trend * (weekday === 0 || weekday === 6 ? 1.35 : 1) * (0.6 + rnd() * 0.8));
    const from = dayStart + 9 * HOUR;
    const to = Math.min(dayStart + 23 * HOUR, now.getTime() - 5 * 60 * 1000);
    for (let n = 0; n < count && to > from; n += 1) {
      const createdAt = from + Math.floor(rnd() * (to - from));
      const available = products.filter((p) => p.createdAt.getTime() < createdAt);
      const eligible = customers.filter((c) => c.joined <= createdAt);
      const customer = weighted(eligible.length ? eligible : customers, (c) => c.loyalty);
      customer.joined = Math.min(customer.joined, createdAt - int(1, 48) * HOUR);

      const lineCount = weighted([1, 2, 3], (x) => ({ 1: 55, 2: 32, 3: 13 }[x]));
      const items = [];
      for (let k = 0; k < lineCount; k += 1) {
        const product = weighted(available, (p) => p.seed.pop);
        if (items.some((i) => String(i.product) === String(product._id))) continue;
        const colorIndex = int(0, product.colors.length - 1);
        const quantity = weighted([1, 2, 3], (x) => ({ 1: 80, 2: 16, 3: 4 }[x]));
        items.push({
          product: product._id,
          ref: product,
          category: product.category,
          categoryName: product.categoryName,
          name: product.name,
          image: product.images[colorIndex],
          price: product.price,
          oldPrice: product.oldPrice,
          size: product.sizes[Math.min(product.sizes.length - 1, Math.floor(rnd() * rnd() * product.sizes.length * 1.6))],
          color: product.colors[colorIndex].name,
          quantity,
          lineTotal: product.price * quantity,
        });
      }
      orders.push({ createdAt, customer, items });
    }
  }
  orders.sort((a, b) => a.createdAt - b.createdAt);

  const orderDocs = orders.map((o, index) => {
    const ageDays = (now.getTime() - o.createdAt) / DAY;
    const roll = rnd();
    let status;
    if (ageDays > 7) status = roll < 0.9 ? 'COMPLETED' : 'CANCELLED';
    else if (ageDays > 3) status = roll < 0.55 ? 'COMPLETED' : roll < 0.8 ? 'SHIPPED' : roll < 0.88 ? 'PROCESSING' : 'CANCELLED';
    else if (ageDays > 1) status = roll < 0.25 ? 'SHIPPED' : roll < 0.6 ? 'PROCESSING' : roll < 0.85 ? 'CONFIRMED' : roll < 0.9 ? 'NEW' : 'CANCELLED';
    else status = roll < 0.6 ? 'NEW' : roll < 0.9 ? 'CONFIRMED' : roll < 0.95 ? 'PROCESSING' : 'CANCELLED';

    const orderNumber = `GM-${100001 + index}`;
    const _id = new mongoose.Types.ObjectId();
    const admin = pick(admins);
    const flow = ['NEW', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'COMPLETED'];
    const reached = status === 'CANCELLED' ? flow.slice(0, int(1, 2)) : flow.slice(0, flow.indexOf(status) + 1);
    const steps = status === 'CANCELLED' ? [...reached, 'CANCELLED'] : reached;
    const gaps = { CONFIRMED: [1, 5], PROCESSING: [4, 20], SHIPPED: [12, 30], COMPLETED: [24, 72], CANCELLED: [2, 20] };
    const cancelReason = status === 'CANCELLED' ? pick(data.CANCEL_REASONS) : undefined;

    let cursor = o.createdAt;
    const span = now.getTime() - o.createdAt;
    const statusHistory = steps.map((step, i) => {
      if (i === 0) return { status: 'NEW', at: new Date(o.createdAt), note: 'Order placed by customer' };
      cursor += int(gaps[step][0], gaps[step][1]) * HOUR;
      if (cursor > now.getTime() - 60000) cursor = o.createdAt + Math.floor((span * i) / (steps.length + 1));
      activities.push({
        admin: admin._id,
        actionType: step === 'CANCELLED' ? ACTIONS.ORDER_CANCELLED : ACTIONS.ORDER_STATUS_CHANGED,
        description: step === 'CANCELLED' ? `Cancelled order ${orderNumber}: ${cancelReason}` : `Order ${orderNumber}: ${steps[i - 1]} → ${step}`,
        entityType: 'ORDER',
        entityId: _id,
        entityLabel: orderNumber,
        createdAt: new Date(cursor),
      });
      return { status: step, at: new Date(cursor), by: admin._id, ...(step === 'CANCELLED' ? { note: cancelReason } : {}) };
    });

    if (status !== 'CANCELLED') o.items.forEach((i) => (i.ref.sold += i.quantity));
    const subtotal = o.items.reduce((s, i) => s + Math.max(i.price, i.oldPrice) * i.quantity, 0);
    const total = o.items.reduce((s, i) => s + i.lineTotal, 0);
    return {
      _id,
      orderNumber,
      customer: o.customer._id,
      customerInfo: { name: o.customer.fullName, phone: o.customer.phone, address: o.customer.address, notes: pick(data.NOTES) },
      items: o.items.map(({ ref, ...item }) => item),
      subtotal,
      discount: subtotal - total,
      total,
      status,
      statusHistory,
      cancelReason,
      stockRestored: status === 'CANCELLED',
      isDemo: true,
      createdAt: new Date(o.createdAt),
      updatedAt: statusHistory[statusHistory.length - 1].at,
    };
  });

  const reviews = [];
  // ── Remaining stock per size/colour
  const perVariant = { high: [5, 12], normal: [2, 7], low: [0, 1], out: [0, 0] };
  const productDocs = products.map((p) => {
    const [min, max] = perVariant[p.seed.stock];
    const variantCount = p.sizes.length * p.colors.length;
    const boost = variantCount <= 3 ? 6 : 1; // single-size accessories keep more units per variant
    const variants = [];
    p.sizes.forEach((size) => p.colors.forEach((c) => variants.push({ size, color: c.name, stock: int(min, max) * (p.seed.stock === 'low' ? 1 : boost) })));
    if (p.seed.stock === 'low' && variants.every((v) => v.stock === 0)) variants[0].stock = 2;
    const { seed, sold, categoryName, ...doc } = p;
    // Reviews: roughly every third buyer leaves one; ratings lean towards 4–5.
    const reviewTotal = sold === 0 ? 0 : Math.max(1, Math.round(sold * (0.25 + rnd() * 0.25)));
    let ratingSum = 0;
    for (let i = 0; i < reviewTotal; i += 1) {
      const stars = weighted([5, 4, 3, 2], (x) => ({ 5: 58, 4: 30, 3: 9, 2: 3 }[x]));
      const author = pick(customers);
      ratingSum += stars;
      reviews.push({
        product: p._id,
        customer: author._id,
        authorName: author.fullName,
        rating: stars,
        text: pick(data.REVIEWS[stars]),
        isDemo: true,
        createdAt: new Date(Math.min(now.getTime() - HOUR, p.createdAt.getTime() + int(3, Math.max(4, p.seed.age - 1)) * DAY)),
      });
    }
    const rating = reviewTotal ? Math.round((ratingSum / reviewTotal) * 10) / 10 : 0;
    return { ...doc, variants, soldCount: sold, rating, reviewCount: reviewTotal, updatedAt: p.createdAt };
  });

  // A few realistic maintenance actions in the last month
  productDocs.slice(0, 14).forEach((p, i) => {
    const at = new Date(Math.max(p.createdAt.getTime() + HOUR, now.getTime() - int(1, 28) * DAY - int(0, 10) * HOUR));
    activities.push({
      admin: admins[i % 2]._id,
      actionType: i % 3 === 0 ? ACTIONS.PRODUCT_UPDATED : ACTIONS.STOCK_UPDATED,
      description: i % 3 === 0 ? `Updated product "${p.name}"` : `Updated stock of "${p.name}"`,
      entityType: 'PRODUCT',
      entityId: p._id,
      entityLabel: p.name,
      createdAt: at,
    });
  });
  for (let d = 0; d < 30; d += 1) {
    admins.forEach((a, i) => {
      if (rnd() < 0.75) {
        activities.push({
          admin: a._id,
          actionType: ACTIONS.LOGIN,
          description: `${a.fullName} signed in`,
          entityType: 'USER',
          entityId: a._id,
          entityLabel: a.login,
          createdAt: new Date(Math.min(now.getTime() - 60000, todayStart.getTime() - d * DAY + (9 + i) * HOUR + int(0, 50) * 60000)),
        });
      }
    });
  }

  for (const doc of productDocs) await Product.create(doc); // eslint-disable-line no-await-in-loop
  await User.insertMany(customers.map(({ joined, loyalty, ...c }) => ({ ...c, createdAt: new Date(joined), updatedAt: new Date(joined) })));
  await Order.insertMany(orderDocs);
  await Review.insertMany(reviews.map((x) => ({ ...x, updatedAt: x.createdAt })));
  await AdminActivity.insertMany(activities);
  await StoreSettings.create({
    key: 'main',
    ...data.STORE,
    banners: data.BANNERS.map((b, i) => ({ title: b.title, subtitle: b.subtitle, cta: b.cta, link: b.link, theme: b.theme, image: bannerImageUrl(i) })),
    orderSeq: orderDocs.length,
    seededAt: now,
  });

  const revenue = orderDocs.filter((o) => o.status !== 'CANCELLED').reduce((s, o) => s + o.total, 0);
  log(`Created: 1 super admin, ${admins.length} admins, ${customers.length} customers, ${categories.length} categories, ${productDocs.length} products`);
  log(`Created: ${orderDocs.length} orders over ${HISTORY_DAYS} days (revenue ${revenue.toLocaleString('en-US')} UZS), ${activities.length} activity log entries`);
  return { skipped: false, orders: orderDocs.length, products: productDocs.length, customers: customers.length, revenue };
}

module.exports = { runSeed };
