const Category = require('../models/Category');
const Product = require('../models/Product');
const { ACTIONS } = require('../utils/constants');
const { ApiError, asyncHandler, uniqueSlug, isObjectId, str } = require('../utils/helpers');
const { logActivity } = require('../services/activityService');

const isImagePath = (value) => typeof value === 'string' && (value === '' || value.startsWith('/uploads/') || /^https?:\/\//.test(value));

async function withCounts(categories, productFilter = {}) {
  const counts = await Product.aggregate([{ $match: productFilter }, { $group: { _id: '$category', count: { $sum: 1 } } }]);
  const map = new Map(counts.map((c) => [String(c._id), c.count]));
  return categories.map((c) => ({ ...c, productCount: map.get(String(c._id)) || 0 }));
}

/** Public: active categories in display order. */
const list = asyncHandler(async (req, res) => {
  const categories = await Category.find({ isActive: true }).sort({ order: 1, name: 1 }).lean();
  res.json({ categories: await withCounts(categories, { isActive: true }) });
});

/** Staff: every category, including inactive ones. */
const adminList = asyncHandler(async (req, res) => {
  const categories = await Category.find().sort({ order: 1, name: 1 }).lean();
  res.json({ categories: await withCounts(categories) });
});

const create = asyncHandler(async (req, res) => {
  const name = str(req.body.name, 60);
  if (name.length < 2) throw new ApiError(400, 'Category name is required');
  if (req.body.image !== undefined && !isImagePath(req.body.image)) throw new ApiError(400, 'Invalid category image');

  const last = await Category.findOne().sort({ order: -1 }).select('order').lean();
  const category = await Category.create({
    name,
    slug: await uniqueSlug(Category, name),
    image: req.body.image || '',
    isActive: req.body.isActive !== false,
    order: last ? last.order + 1 : 0,
  });
  await logActivity(req.user, ACTIONS.CATEGORY_CREATED, `Created category "${category.name}"`, {
    type: 'CATEGORY',
    id: category._id,
    label: category.name,
  });
  res.status(201).json({ category });
});

const update = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw new ApiError(404, 'Category not found');
  const category = await Category.findById(req.params.id);
  if (!category) throw new ApiError(404, 'Category not found');

  if (req.body.name !== undefined) {
    const name = str(req.body.name, 60);
    if (name.length < 2) throw new ApiError(400, 'Category name is required');
    if (name !== category.name) {
      category.name = name;
      category.slug = await uniqueSlug(Category, name, category._id);
    }
  }
  if (req.body.image !== undefined) {
    if (!isImagePath(req.body.image)) throw new ApiError(400, 'Invalid category image');
    category.image = req.body.image;
  }
  if (req.body.isActive !== undefined) category.isActive = Boolean(req.body.isActive);
  if (req.body.order !== undefined && Number.isInteger(Number(req.body.order))) category.order = Number(req.body.order);

  await category.save();
  await logActivity(req.user, ACTIONS.CATEGORY_UPDATED, `Updated category "${category.name}"`, {
    type: 'CATEGORY',
    id: category._id,
    label: category.name,
  });
  res.json({ category });
});

const remove = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) throw new ApiError(404, 'Category not found');
  const category = await Category.findById(req.params.id);
  if (!category) throw new ApiError(404, 'Category not found');

  const productCount = await Product.countDocuments({ category: category._id });
  if (productCount > 0) {
    throw new ApiError(409, `This category still has ${productCount} product(s). Move or delete them first.`);
  }
  await category.deleteOne();
  await logActivity(req.user, ACTIONS.CATEGORY_DELETED, `Deleted category "${category.name}"`, {
    type: 'CATEGORY',
    id: category._id,
    label: category.name,
  });
  res.json({ message: 'Category deleted' });
});

/** Body: { ids: [categoryId, ...] } in the desired display order. */
const reorder = asyncHandler(async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every(isObjectId)) throw new ApiError(400, 'ids must be a list of category ids');
  await Category.bulkWrite(ids.map((id, index) => ({ updateOne: { filter: { _id: id }, update: { $set: { order: index } } } })));
  await logActivity(req.user, ACTIONS.CATEGORY_REORDERED, 'Changed the category display order', { type: 'CATEGORY' });
  const categories = await Category.find().sort({ order: 1, name: 1 }).lean();
  res.json({ categories: await withCounts(categories) });
});

module.exports = { list, adminList, create, update, remove, reorder, isImagePath };
