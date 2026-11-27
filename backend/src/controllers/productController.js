const Product = require('../models/Product');
const Category = require('../models/Category');
const User = require('../models/User');
const Review = require('../models/Review');
const StoreSettings = require('../models/StoreSettings');
const { ACTIONS } = require('../utils/constants');
const { ApiError, asyncHandler, uniqueSlug, isObjectId, escapeRegex, toInt, str } = require('../utils/helpers');
const { logActivity } = require('../services/activityService');
const { isImagePath } = require('./categoryController');

const CARD_FIELDS = 'name slug images price oldPrice discountPercent sizes colors totalStock soldCount rating reviewCount isFeatured isActive category createdAt';

const SORTS = {
  newest: { createdAt: -1, _id: -1 },
  price_asc: { price: 1, _id: 1 },
  price_desc: { price: -1, _id: 1 },
  popular: { soldCount: -1, _id: 1 },
  discount: { discountPercent: -1, _id: 1 },
  name: { name: 1, _id: 1 },
  stock_asc: { totalStock: 1, _id: 1 },
};

const csv = (value) =>
  String(value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 30);

const activeCategoryIds = () => Category.find({ isActive: true }).distinct('_id');

/** Builds the storefront filter from query-string parameters. */
async function buildPublicFilter(query) {
  const filter = { isActive: true };
  const activeIds = await activeCategoryIds();
  filter.category = { $in: activeIds };

  if (query.category) {
    const value = String(query.category);
    const category = await Category.findOne(isObjectId(value) ? { _id: value } : { slug: value.toLowerCase() }).select('_id isActive');
    filter.category = category && category.isActive ? category._id : { $in: [] };
  }
  if (query.q) {
    const rx = new RegExp(escapeRegex(String(query.q).trim().slice(0, 60)), 'i');
    const matchingCategories = await Category.find({ name: rx, isActive: true }).distinct('_id');
    filter.$or = [{ name: rx }, { category: { $in: matchingCategories } }];
  }
  const min = Number(query.minPrice);
  const max = Number(query.maxPrice);
  if (Number.isFinite(min) && min > 0) filter.price = { ...(filter.price || {}), $gte: min };
  if (Number.isFinite(max) && max > 0) filter.price = { ...(filter.price || {}), $lte: max };

  const sizes = csv(query.sizes);
  if (sizes.length) filter.sizes = { $in: sizes };
  const colors = csv(query.colors);
  if (colors.length) filter['colors.name'] = { $in: colors };

  if (query.discount === '1' || query.discount === 'true') filter.discountPercent = { $gt: 0 };
  if (query.featured === '1' || query.featured === 'true') filter.isFeatured = true;
  if (query.inStock === '1' || query.inStock === 'true') filter.totalStock = { $gt: 0 };

  if (query.ids) {
    const ids = csv(query.ids).filter(isObjectId);
    filter._id = { $in: ids };
  }
  return filter;
}

/** Public catalog: search, filters, sorting, pagination. */
const list = asyncHandler(async (req, res) => {
  const filter = await buildPublicFilter(req.query);
  const page = toInt(req.query.page, 1, 1, 1000);
  const limit = toInt(req.query.limit, 12, 1, 60);
  const sort = SORTS[req.query.sort] || SORTS.newest;

  const [items, total] = await Promise.all([
    Product.find(filter)
      // Cart / favorites lookups (?ids=) also need per-variant stock.
      .select(req.query.ids ? `${CARD_FIELDS} variants` : CARD_FIELDS)
      .populate('category', 'name slug')
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)), hasMore: page * limit < total });
});

/** Public: available filter values (sizes, colors, price bounds), optionally for one category. */
const facets = asyncHandler(async (req, res) => {
  const filter = await buildPublicFilter({ category: req.query.category });
  const [row] = await Product.aggregate([
    { $match: filter },
    {
      $group: {
        _id: null,
        minPrice: { $min: '$price' },
        maxPrice: { $max: '$price' },
        sizes: { $push: '$sizes' },
        colors: { $push: '$colors' },
      },
    },
  ]);
  if (!row) return res.json({ sizes: [], colors: [], minPrice: 0, maxPrice: 0 });

  const sizes = [...new Set(row.sizes.flat())];
  const order = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
  sizes.sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.localeCompare(b, undefined, { numeric: true });
  });
  const colorMap = new Map();
  row.colors.flat().forEach((c) => colorMap.set(c.name, c.hex));
  return res.json({
    sizes,
    colors: [...colorMap.entries()].map(([name, hex]) => ({ name, hex })).sort((a, b) => a.name.localeCompare(b.name)),
    minPrice: row.minPrice,
    maxPrice: row.maxPrice,
  });
});

/** Public: all home-page product rails in one request. */
const home = asyncHandler(async (req, res) => {
  const filter = { isActive: true, category: { $in: await activeCategoryIds() } };
  const find = (extra, sort, limit = 10) =>
    Product.find({ ...filter, ...extra }).select(CARD_FIELDS).populate('category', 'name slug').sort(sort).limit(limit).lean();

  const [newArrivals, recommended, popular, discounted] = await Promise.all([
    find({}, SORTS.newest),
    find({ isFeatured: true }, { soldCount: -1 }),
    find({}, SORTS.popular),
    find({ discountPercent: { $gt: 0 } }, SORTS.discount),
  ]);
  res.json({ newArrivals, recommended, popular, discounted });
});

/** Public: one active product by slug or id, with related products. */
const getOne = asyncHandler(async (req, res) => {
  const key = String(req.params.idOrSlug);
  const product = await Product.findOne({ ...(isObjectId(key) ? { _id: key } : { slug: key.toLowerCase() }), isActive: true })
    .populate('category', 'name slug isActive')
    .lean();
  if (!product || !product.category || !product.category.isActive) throw new ApiError(404, 'Product not found');

  const related = await Product.find({ isActive: true, category: product.category._id, _id: { $ne: product._id } })
    .select(CARD_FIELDS)
    .populate('category', 'name slug')
    .sort({ soldCount: -1 })
    .limit(10)
    .lean();
  const reviews = await Review.find({ product: product._id }).sort({ createdAt: -1 }).limit(12).select('authorName rating text createdAt').lean();
  res.json({ product, related, reviews });
});

/** Public: the whole active catalog grouped by category (home page). */
const sections = asyncHandler(async (req, res) => {
  const categories = await Category.find({ isActive: true }).sort({ order: 1, name: 1 }).select('name slug image').lean();
  const products = await Product.find({ isActive: true, category: { $in: categories.map((c) => c._id) } })
    .select(CARD_FIELDS)
    .sort({ soldCount: -1, _id: 1 })
    .lean();
  const limit = toInt(req.query.limit, 8, 1, 40);
  res.json({
    sections: categories
      .map((category) => {
        const all = products.filter((p) => String(p.category) === String(category._id));
        return { category, total: all.length, products: all.slice(0, limit) };
      })
      .filter((s) => s.total > 0),
  });
});

/** Staff (ADMIN + SUPER_ADMIN, read-only): all products including inactive ones. */
const adminList = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.q) filter.name = new RegExp(escapeRegex(String(req.query.q).trim().slice(0, 60)), 'i');
  if (isObjectId(String(req.query.category || ''))) filter.category = req.query.category;
  if (req.query.status === 'active') filter.isActive = true;
  if (req.query.status === 'inactive') filter.isActive = false;
  if (req.query.featured === '1') filter.isFeatured = true;

  const settings = await StoreSettings.getMain();
  if (req.query.stock === 'out') filter.totalStock = 0;
  if (req.query.stock === 'low') filter.totalStock = { $gt: 0, $lte: settings.lowStockThreshold };

  const page = toInt(req.query.page, 1, 1, 1000);
  const limit = toInt(req.query.limit, 20, 1, 100);
  const sort = SORTS[req.query.sort] || SORTS.newest;

  const [items, total] = await Promise.all([
    Product.find(filter)
      .select(`${CARD_FIELDS} variants`)
      .populate('category', 'name slug')
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)), lowStockThreshold: settings.lowStockThreshold });
});

const adminGet = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw new ApiError(404, 'Product not found');
  const product = await Product.findById(req.params.id).populate('category', 'name slug').lean();
  if (!product) throw new ApiError(404, 'Product not found');
  res.json({ product });
});

/** Validates the product form. `existing` is passed on update so stock of untouched variants is kept. */
async function parseProductPayload(body, existing) {
  const out = {};
  const has = (key) => body[key] !== undefined;
  const creating = !existing;

  if (creating || has('name')) {
    out.name = str(body.name, 140);
    if (out.name.length < 2) throw new ApiError(400, 'Product name is required');
  }
  if (has('description')) out.description = str(body.description, 4000);

  if (creating || has('category')) {
    if (!isObjectId(String(body.category || ''))) throw new ApiError(400, 'Please choose a category');
    if (!(await Category.exists({ _id: body.category }))) throw new ApiError(400, 'Selected category does not exist');
    out.category = body.category;
  }

  if (creating || has('price')) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price <= 0 || price > 1e9) throw new ApiError(400, 'Price must be a positive number');
    out.price = Math.round(price);
  }
  if (has('oldPrice')) {
    const oldPrice = Number(body.oldPrice) || 0;
    const price = out.price ?? existing?.price;
    if (oldPrice < 0 || oldPrice > 1e9) throw new ApiError(400, 'Old price is not valid');
    if (oldPrice && oldPrice <= price) throw new ApiError(400, 'Old price must be greater than the current price (or empty)');
    out.oldPrice = Math.round(oldPrice);
  } else if (existing && out.price !== undefined && existing.oldPrice && existing.oldPrice <= out.price) {
    out.oldPrice = 0;
  }

  if (has('images')) {
    if (!Array.isArray(body.images) || body.images.length > 8 || !body.images.every((i) => i && isImagePath(i))) {
      throw new ApiError(400, 'Images must be a list of up to 8 uploaded image URLs');
    }
    out.images = body.images;
  }

  if (creating || has('sizes')) {
    const sizes = Array.isArray(body.sizes) ? [...new Set(body.sizes.map((s) => str(s, 30)).filter(Boolean))] : [];
    if (sizes.length > 15) throw new ApiError(400, 'Too many sizes (max 15)');
    out.sizes = sizes.length ? sizes : ['Standart'];
  }
  if (creating || has('colors')) {
    const seen = new Set();
    const colors = (Array.isArray(body.colors) ? body.colors : [])
      .map((c) => ({ name: str(c && c.name, 40), hex: str(c && c.hex, 7) }))
      .filter((c) => c.name && !seen.has(c.name) && seen.add(c.name));
    if (colors.length > 10) throw new ApiError(400, 'Too many colors (max 10)');
    if (!colors.every((c) => /^#[0-9a-fA-F]{6}$/.test(c.hex))) throw new ApiError(400, 'Each color needs a valid hex code like #1F2A44');
    out.colors = colors.length ? colors : [{ name: 'Standart', hex: '#171717' }];
  }

  // Stock per size/color: rebuilt for every combination; unknown combinations are dropped.
  if (out.sizes || out.colors || has('variants')) {
    const sizes = out.sizes || existing.sizes;
    const colors = out.colors || existing.colors;
    const supplied = new Map();
    if (Array.isArray(body.variants)) {
      body.variants.forEach((v) => {
        const stock = Number(v && v.stock);
        if (!Number.isInteger(stock) || stock < 0 || stock > 100000) throw new ApiError(400, 'Stock must be a whole number ≥ 0');
        supplied.set(`${str(v.size, 30)}|${str(v.color, 40)}`, stock);
      });
    }
    const previous = new Map((existing?.variants || []).map((v) => [`${v.size}|${v.color}`, v.stock]));
    out.variants = [];
    sizes.forEach((size) =>
      colors.forEach((color) => {
        const key = `${size}|${color.name}`;
        out.variants.push({ size, color: color.name, stock: supplied.get(key) ?? previous.get(key) ?? 0 });
      })
    );
  }

  if (has('isFeatured')) out.isFeatured = Boolean(body.isFeatured);
  if (has('isActive')) out.isActive = Boolean(body.isActive);
  return out;
}

const create = asyncHandler(async (req, res) => {
  const data = await parseProductPayload(req.body, null);
  const product = await Product.create({ ...data, slug: await uniqueSlug(Product, data.name) });
  await logActivity(req.user, ACTIONS.PRODUCT_CREATED, `Created product "${product.name}"`, {
    type: 'PRODUCT',
    id: product._id,
    label: product.name,
  });
  res.status(201).json({ product });
});

const update = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw new ApiError(404, 'Product not found');
  const product = await Product.findById(req.params.id);
  if (!product) throw new ApiError(404, 'Product not found');

  const before = { price: product.price, isActive: product.isActive, totalStock: product.totalStock };
  const data = await parseProductPayload(req.body, product);
  if (data.name && data.name !== product.name) data.slug = await uniqueSlug(Product, data.name, product._id);
  product.set(data);
  await product.save();

  const changes = [];
  if (before.price !== product.price) changes.push(`price ${before.price} → ${product.price}`);
  if (before.isActive !== product.isActive) changes.push(product.isActive ? 'activated' : 'deactivated');
  if (before.totalStock !== product.totalStock) changes.push(`stock ${before.totalStock} → ${product.totalStock}`);
  await logActivity(
    req.user,
    ACTIONS.PRODUCT_UPDATED,
    `Updated product "${product.name}"${changes.length ? ` (${changes.join(', ')})` : ''}`,
    { type: 'PRODUCT', id: product._id, label: product.name }
  );
  res.json({ product });
});

const remove = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw new ApiError(404, 'Product not found');
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) throw new ApiError(404, 'Product not found');
  // Orders keep their own snapshots, so history and analytics stay intact.
  await User.updateMany({ favorites: product._id }, { $pull: { favorites: product._id } });
  await Review.deleteMany({ product: product._id });
  await logActivity(req.user, ACTIONS.PRODUCT_DELETED, `Deleted product "${product.name}"`, {
    type: 'PRODUCT',
    id: product._id,
    label: product.name,
  });
  res.json({ message: 'Product deleted' });
});

/**
 * Inventory update. Body: { variants: [{ size, color, stock }] }.
 * Each variant is set with its own atomic update, then totalStock is recomputed
 * inside MongoDB — a concurrent customer order cannot be overwritten by stale data.
 */
const updateStock = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw new ApiError(404, 'Product not found');
  const { variants } = req.body;
  if (!Array.isArray(variants) || variants.length === 0 || variants.length > 200) throw new ApiError(400, 'variants are required');

  const product = await Product.findById(req.params.id).select('name totalStock variants');
  if (!product) throw new ApiError(404, 'Product not found');

  const updates = variants.map((v) => {
    const size = str(v && v.size, 30);
    const color = str(v && v.color, 40);
    const stock = Number(v && v.stock);
    if (!Number.isInteger(stock) || stock < 0 || stock > 100000) throw new ApiError(400, 'Stock must be a whole number ≥ 0');
    if (!product.variants.some((x) => x.size === size && x.color === color)) {
      throw new ApiError(400, `Unknown variant ${size} / ${color}`);
    }
    return { size, color, stock };
  });

  for (const u of updates) {
    // eslint-disable-next-line no-await-in-loop
    await Product.updateOne(
      { _id: product._id, variants: { $elemMatch: { size: u.size, color: u.color } } },
      { $set: { 'variants.$.stock': u.stock } }
    );
  }
  await Product.updateOne({ _id: product._id }, [{ $set: { totalStock: { $sum: '$variants.stock' } } }]);

  const fresh = await Product.findById(product._id).populate('category', 'name slug').lean();
  await logActivity(req.user, ACTIONS.STOCK_UPDATED, `Updated stock of "${fresh.name}": ${product.totalStock} → ${fresh.totalStock} pcs`, {
    type: 'PRODUCT',
    id: fresh._id,
    label: fresh.name,
  });
  res.json({ product: fresh });
});

/** Staff: inventory overview with low-stock monitoring. */
const inventory = asyncHandler(async (req, res) => {
  const settings = await StoreSettings.getMain();
  const threshold = settings.lowStockThreshold;
  const filter = {};
  if (req.query.q) filter.name = new RegExp(escapeRegex(String(req.query.q).trim().slice(0, 60)), 'i');
  if (req.query.filter === 'out') filter.totalStock = 0;
  if (req.query.filter === 'low') filter.totalStock = { $lte: threshold };

  const [items, totals] = await Promise.all([
    Product.find(filter)
      .select('name slug images sizes colors variants totalStock soldCount isActive category')
      .populate('category', 'name')
      .sort({ totalStock: 1, name: 1 })
      .lean(),
    Product.aggregate([
      {
        $group: {
          _id: null,
          products: { $sum: 1 },
          totalUnits: { $sum: '$totalStock' },
          low: { $sum: { $cond: [{ $and: [{ $gt: ['$totalStock', 0] }, { $lte: ['$totalStock', threshold] }] }, 1, 0] } },
          out: { $sum: { $cond: [{ $eq: ['$totalStock', 0] }, 1, 0] } },
        },
      },
    ]),
  ]);
  res.json({ items, threshold, summary: totals[0] || { products: 0, totalUnits: 0, low: 0, out: 0 } });
});

/** ADMIN: multipart upload (field "images"). Returns public URLs to store on a product/category. */
const uploadImages = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length === 0) throw new ApiError(400, 'No images were uploaded');
  res.status(201).json({ urls: req.files.map((f) => `/uploads/images/${f.filename}`) });
});

module.exports = { parseProductPayload, list, facets, home, sections, getOne, adminList, adminGet, create, update, remove, updateStock, inventory, uploadImages };
