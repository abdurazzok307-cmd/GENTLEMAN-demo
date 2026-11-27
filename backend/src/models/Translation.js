const mongoose = require('mongoose');

// Cache of machine translations: every source text is sent to the translation API only once per language.
const translationSchema = new mongoose.Schema(
  {
    hash: { type: String, required: true }, // sha1(source text)
    target: { type: String, required: true, enum: ['ru', 'en'] },
    source: { type: String, required: true, maxlength: 5000 },
    text: { type: String, required: true, maxlength: 10000 },
  },
  { timestamps: true }
);

translationSchema.index({ hash: 1, target: 1 }, { unique: true });

module.exports = mongoose.model('Translation', translationSchema);
