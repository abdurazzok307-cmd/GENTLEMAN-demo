const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { ROLES } = require('../utils/constants');

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    // Public handle shown in dashboards (staff) — optional for customers.
    username: { type: String, trim: true, lowercase: true, maxlength: 40 },
    // Credential used to sign in. Telegram-only customers have no login.
    login: { type: String, trim: true, lowercase: true, minlength: 3, maxlength: 40 },
    // Never returned by default and never logged.
    passwordHash: { type: String, select: false },
    phone: { type: String, trim: true, maxlength: 20 },
    address: { type: String, trim: true, maxlength: 300 },
    // Default delivery point chosen on the map.
    location: {
      lat: { type: Number, min: -90, max: 90 },
      lng: { type: Number, min: -180, max: 180 },
    },
    role: { type: String, enum: Object.values(ROLES), default: ROLES.CUSTOMER, index: true },
    isActive: { type: Boolean, default: true },
    mustChangePassword: { type: Boolean, default: false },
    // Incremented on password change/reset -> invalidates previously issued JWTs.
    tokenVersion: { type: Number, default: 0 },
    telegramId: { type: String },
    telegramUsername: { type: String, trim: true },
    // false when the Telegram identity was accepted WITHOUT signature validation (demo only).
    telegramVerified: { type: Boolean, default: false },
    staffTelegramId: { type: String },
    staffTelegramUsername: { type: String, trim: true },
    telegramLinkCode: { type: String, select: false },
    telegramLinkExpires: { type: Date, select: false },
    favorites: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    lastLoginAt: { type: Date },
    isDemo: { type: Boolean, default: false },
    // Personal dashboard preferences (staff settings page).
    avatar: { type: String, default: '' },
    lang: { type: String, enum: ['uz', 'ru', 'en'], default: 'uz' }, // staff: uz | ru; customers: uz | ru | en
    theme: { type: String, enum: ['light', 'dark', 'system'], default: 'system' },
  },
  { timestamps: true }
);

userSchema.index({ login: 1 }, { unique: true, partialFilterExpression: { login: { $type: 'string' } } });
userSchema.index({ username: 1 }, { unique: true, partialFilterExpression: { username: { $type: 'string' } } });
userSchema.index({ telegramId: 1 }, { unique: true, partialFilterExpression: { telegramId: { $type: 'string' } } });
userSchema.index({ role: 1, createdAt: -1 });
userSchema.index({ staffTelegramId: 1 }, { unique: true, partialFilterExpression: { staffTelegramId: { $type: 'string' } } });
userSchema.index({ telegramLinkCode: 1 }, { partialFilterExpression: { telegramLinkCode: { $type: 'string' } } });

userSchema.methods.setPassword = async function setPassword(plain) {
  this.passwordHash = await bcrypt.hash(plain, 10);
};

userSchema.methods.comparePassword = function comparePassword(plain) {
  if (!this.passwordHash) return Promise.resolve(false);
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id,
    fullName: this.fullName,
    username: this.username,
    login: this.login,
    phone: this.phone,
    address: this.address,
    location: this.location && this.location.lat != null ? { lat: this.location.lat, lng: this.location.lng } : null,
    role: this.role,
    isActive: this.isActive,
    mustChangePassword: this.mustChangePassword,
    telegramId: this.telegramId,
    telegramUsername: this.telegramUsername,
    telegramVerified: this.telegramVerified,
    avatar: this.avatar || '',
    staffTelegramLinked: Boolean(this.staffTelegramId),
    staffTelegramUsername: this.staffTelegramUsername || '',
    lang: this.lang || 'uz',
    theme: this.theme || 'system',
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
