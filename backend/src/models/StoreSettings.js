const mongoose = require('mongoose');

const bannerSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 80 },
    subtitle: { type: String, trim: true, maxlength: 160, default: '' },
    cta: { type: String, trim: true, maxlength: 40, default: '' },
    link: { type: String, trim: true, default: '/catalog' },
    image: { type: String, default: '' },
    theme: { type: String, enum: ['dark', 'gold', 'light'], default: 'dark' },
  },
  { _id: false }
);

// Singleton document (key: "main").
const storeSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'main', unique: true },
    storeName: { type: String, default: 'GENTLEMAN', trim: true, maxlength: 60 },
    tagline: { type: String, default: '', trim: true, maxlength: 160 },
    phone: { type: String, default: '', trim: true, maxlength: 30 },
    address: { type: String, default: '', trim: true, maxlength: 200 },
    workingHours: { type: String, default: '', trim: true, maxlength: 80 },
    deliveryInfo: { type: String, default: '', trim: true, maxlength: 300 },
    socials: {
      telegram: { type: String, default: '', trim: true },
      instagram: { type: String, default: '', trim: true },
      facebook: { type: String, default: '', trim: true },
    },
    banners: { type: [bannerSchema], default: [] },
    lowStockThreshold: { type: Number, default: 15, min: 0 },
    // Admins get a Telegram alert when one size/colour of a product drops to this many units (0 = only when sold out).
    stockAlertThreshold: { type: Number, default: 2, min: 0 },
    currency: { type: String, default: 'UZS' },
    orderSeq: { type: Number, default: 0 },
    // Day keys (YYYY-MM-DD, Tashkent) of the last Telegram reports sent to Super Admins —
    // guarantees each report goes out once even after restarts.
    reportDailyKey: { type: String, default: '' },
    reportWeeklyKey: { type: String, default: '' },
    seededAt: { type: Date },
  },
  { timestamps: true }
);

storeSettingsSchema.statics.getMain = async function getMain() {
  let doc = await this.findOne({ key: 'main' });
  if (!doc) doc = await this.create({ key: 'main' });
  return doc;
};

module.exports = mongoose.model('StoreSettings', storeSettingsSchema);
