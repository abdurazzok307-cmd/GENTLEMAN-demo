const Order = require('../models/Order');
const Product = require('../models/Product');
const StoreSettings = require('../models/StoreSettings');
const { ApiError, isObjectId, str } = require('../utils/helpers');
const { ORDER_STATUS, STATUS_FLOW, TERMINAL_STATUSES, ACTIONS } = require('../utils/constants');
const { logActivity } = require('./activityService');

const MAX_LINES = 40;
const MAX_QTY_PER_LINE = 20;

/** Validates and merges raw cart lines coming from the client. */
function normalizeItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) throw new ApiError(400, 'Your cart is empty');
  if (rawItems.length > MAX_LINES) throw new ApiError(400, 'Too many items in one order');

  const merged = new Map();
  for (const raw of rawItems) {
    const productId = raw && raw.productId;
    const size = str(raw && raw.size, 30);
    const color = str(raw && raw.color, 40);
    const quantity = Number(raw && raw.quantity);
    if (!isObjectId(productId)) throw new ApiError(400, 'Invalid product in cart');
    if (!size || !color) throw new ApiError(400, 'Size and color must be selected for every item');
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY_PER_LINE) {
      throw new ApiError(400, `Quantity must be between 1 and ${MAX_QTY_PER_LINE}`);
    }
    const key = `${productId}|${size}|${color}`;
    const existing = merged.get(key);
    if (existing) existing.quantity += quantity;
    else merged.set(key, { productId, size, color, quantity });
  }
  return [...merged.values()];
}

/**
 * Atomically takes `quantity` units from one size/color variant.
 * Returns the units left in that variant afterwards, or null if there was not enough stock.
 */
async function reserveStock(productId, size, color, quantity) {
  const doc = await Product.findOneAndUpdate(
    { _id: productId, isActive: true, variants: { $elemMatch: { size, color, stock: { $gte: quantity } } } },
    { $inc: { 'variants.$.stock': -quantity, totalStock: -quantity, soldCount: quantity } },
    { new: true, projection: { variants: 1 } }
  ).lean();
  if (!doc) return null;
  const variant = doc.variants.find((v) => v.size === size && v.color === color);
  return variant ? variant.stock : 0;
}

/** Puts units back (order cancelled or order creation failed). */
async function releaseStock(productId, size, color, quantity) {
  const res = await Product.updateOne(
    { _id: productId, variants: { $elemMatch: { size, color } } },
    { $inc: { 'variants.$.stock': quantity, totalStock: quantity, soldCount: -quantity } }
  );
  if (res.modifiedCount !== 1) {
    // Variant no longer exists (product was edited) — the sale is still reverted in the counter.
    await Product.updateOne({ _id: productId, soldCount: { $gte: quantity } }, { $inc: { soldCount: -quantity } });
  }
}

async function nextOrderNumber() {
  const settings = await StoreSettings.findOneAndUpdate(
    { key: 'main' },
    { $inc: { orderSeq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return `GM-${100000 + settings.orderSeq}`;
}

/**
 * Creates a demo order.
 * Prices are always taken from the database — client-supplied prices are ignored.
 * Stock is reserved with atomic conditional updates, so two customers can never
 * buy the same last unit; if any line fails, everything reserved so far is rolled back.
 */
async function createOrder({ customer, rawItems, customerInfo }) {
  const lines = normalizeItems(rawItems);

  const products = await Product.find({ _id: { $in: lines.map((l) => l.productId) }, isActive: true }).populate(
    'category',
    'name'
  );
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const items = lines.map((line) => {
    const product = byId.get(String(line.productId));
    if (!product) throw new ApiError(409, 'One of the products is no longer available', { productId: line.productId });
    const variant = product.variants.find((v) => v.size === line.size && v.color === line.color);
    if (!variant) {
      throw new ApiError(409, `"${product.name}" is not available in ${line.size} / ${line.color}`, {
        productId: product._id,
      });
    }
    if (variant.stock < line.quantity) {
      throw new ApiError(409, `Only ${variant.stock} pcs of "${product.name}" (${line.size}, ${line.color}) left in stock`, {
        productId: product._id,
        size: line.size,
        color: line.color,
        available: variant.stock,
      });
    }
    const colorIndex = Math.max(0, product.colors.findIndex((c) => c.name === line.color));
    return {
      product: product._id,
      category: product.category ? product.category._id : undefined,
      categoryName: product.category ? product.category.name : '',
      name: product.name,
      image: product.images[colorIndex] || product.images[0] || '',
      price: product.price,
      oldPrice: product.oldPrice || 0,
      size: line.size,
      color: line.color,
      quantity: line.quantity,
      lineTotal: product.price * line.quantity,
    };
  });

  const reserved = [];
  const settings = await StoreSettings.getMain();
  const alertAt = settings.stockAlertThreshold ?? 2;
  const stockAlerts = [];
  const rollback = () => Promise.all(reserved.map((i) => releaseStock(i.product, i.size, i.color, i.quantity)));

  for (const item of items) {
    // eslint-disable-next-line no-await-in-loop
    const left = await reserveStock(item.product, item.size, item.color, item.quantity);
    if (left === null) {
      // eslint-disable-next-line no-await-in-loop
      await rollback();
      throw new ApiError(409, `"${item.name}" (${item.size}, ${item.color}) has just gone out of stock`, {
        productId: item.product,
        size: item.size,
        color: item.color,
      });
    }
    reserved.push(item);
    // Alert once when the threshold is crossed and once more when it sells out — not on every sale in between.
    const crossed = left <= alertAt && left + item.quantity > alertAt;
    if (crossed || left === 0) {
      stockAlerts.push({ product: item.product, name: item.name, size: item.size, color: item.color, left });
    }
  }

  try {
    const subtotal = items.reduce((sum, i) => sum + (i.oldPrice > i.price ? i.oldPrice : i.price) * i.quantity, 0);
    const total = items.reduce((sum, i) => sum + i.lineTotal, 0);
    const order = await Order.create({
      orderNumber: await nextOrderNumber(),
      customer: customer._id,
      customerInfo,
      items,
      subtotal,
      discount: subtotal - total,
      total,
      status: ORDER_STATUS.NEW,
      statusHistory: [{ status: ORDER_STATUS.NEW, at: new Date(), note: 'Order placed by customer' }],
      isDemo: true,
    });
    order.$locals.stockAlerts = stockAlerts;
    return order;
  } catch (err) {
    await rollback();
    throw err;
  }
}

/**
 * Moves an order through the workflow (ADMIN only — enforced by the route).
 * Cancelling restores stock exactly once: the status and the `stockRestored`
 * flag are flipped in a single atomic update, so repeated or concurrent
 * cancel requests cannot restore the same units twice.
 */
async function changeOrderStatus({ orderId, nextStatus, reason, actor }) {
  if (!Object.values(ORDER_STATUS).includes(nextStatus)) throw new ApiError(400, 'Unknown order status');

  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, 'Order not found');
  if (TERMINAL_STATUSES.includes(order.status)) {
    throw new ApiError(409, `Order is already ${order.status} and cannot be changed`);
  }

  if (nextStatus === ORDER_STATUS.CANCELLED) {
    const cancelReason = str(reason, 300);
    if (cancelReason.length < 3) throw new ApiError(400, 'A cancellation reason is required');

    const cancelled = await Order.findOneAndUpdate(
      { _id: order._id, status: { $nin: TERMINAL_STATUSES }, stockRestored: false },
      {
        $set: { status: ORDER_STATUS.CANCELLED, cancelReason, stockRestored: true },
        $push: { statusHistory: { status: ORDER_STATUS.CANCELLED, at: new Date(), by: actor._id, note: cancelReason } },
      },
      { new: true }
    );
    if (!cancelled) throw new ApiError(409, 'Order was already completed or cancelled');

    await Promise.all(cancelled.items.map((i) => releaseStock(i.product, i.size, i.color, i.quantity)));
    await logActivity(actor, ACTIONS.ORDER_CANCELLED, `Cancelled order ${cancelled.orderNumber}: ${cancelReason}`, {
      type: 'ORDER',
      id: cancelled._id,
      label: cancelled.orderNumber,
    });
    return cancelled;
  }

  const from = STATUS_FLOW.indexOf(order.status);
  const to = STATUS_FLOW.indexOf(nextStatus);
  if (to <= from) throw new ApiError(400, `Cannot move an order from ${order.status} back to ${nextStatus}`);

  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: order.status },
    { $set: { status: nextStatus }, $push: { statusHistory: { status: nextStatus, at: new Date(), by: actor._id } } },
    { new: true }
  );
  if (!updated) throw new ApiError(409, 'Order status was changed by someone else, please refresh');

  await logActivity(actor, ACTIONS.ORDER_STATUS_CHANGED, `Order ${updated.orderNumber}: ${order.status} → ${nextStatus}`, {
    type: 'ORDER',
    id: updated._id,
    label: updated.orderNumber,
  });
  return updated;
}

module.exports = { createOrder, changeOrderStatus };
