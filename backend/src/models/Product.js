const mongoose = require('mongoose');

const colorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    hex: { type: String, required: true, trim: true, match: /^#[0-9a-fA-F]{6}$/ },
  },
  { _id: false }
);

// Stock is tracked per size/color combination.
const variantSchema = new mongoose.Schema(
  {
    size: { type: String, required: true, trim: true },
    color: { type: String, required: true, trim: true },
    stock: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 140 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, trim: true, maxlength: 4000, default: '' },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    images: { type: [String], default: [] },
    price: { type: Number, required: true, min: 0 }, // current price, UZS
    oldPrice: { type: Number, min: 0, default: 0 }, // price before discount (0 = no discount)
    discountPercent: { type: Number, min: 0, max: 99, default: 0 },
    sizes: { type: [String], default: [] },
    colors: { type: [colorSchema], default: [] },
    variants: { type: [variantSchema], default: [] },
    totalStock: { type: Number, min: 0, default: 0 },
    soldCount: { type: Number, min: 0, default: 0 },
    rating: { type: Number, min: 0, max: 5, default: 0 }, // average of reviews, 1 decimal
    reviewCount: { type: Number, min: 0, default: 0 },
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

productSchema.index({ name: 'text', description: 'text' });
productSchema.index({ isActive: 1, createdAt: -1 });
productSchema.index({ isActive: 1, soldCount: -1 });
productSchema.index({ isActive: 1, price: 1 });

// Keeps derived fields consistent whenever a document is saved.
productSchema.pre('validate', function deriveFields(next) {
  if (this.oldPrice && this.oldPrice > this.price) {
    this.discountPercent = Math.round(((this.oldPrice - this.price) / this.oldPrice) * 100);
  } else {
    this.oldPrice = 0;
    this.discountPercent = 0;
  }
  this.totalStock = (this.variants || []).reduce((sum, v) => sum + (v.stock || 0), 0);
  next();
});

module.exports = mongoose.model('Product', productSchema);
