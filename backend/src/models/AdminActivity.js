const mongoose = require('mongoose');
const { ACTIONS } = require('../utils/constants');

const adminActivitySchema = new mongoose.Schema(
  {
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    actionType: { type: String, enum: Object.values(ACTIONS), required: true, index: true },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    entityType: { type: String, enum: ['PRODUCT', 'ORDER', 'CATEGORY', 'USER', 'SETTINGS', null], default: null },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    entityLabel: { type: String, trim: true }, // e.g. order number or product name
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

adminActivitySchema.index({ createdAt: -1 });

module.exports = mongoose.model('AdminActivity', adminActivitySchema);
