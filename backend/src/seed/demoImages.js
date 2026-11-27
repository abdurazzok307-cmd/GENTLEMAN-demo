const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const { renderProductSvg } = require('./svgArt');
const { COLORS, CATEGORIES, PRODUCTS, BANNERS } = require('./seedData');
const { slugify } = require('../utils/helpers');

const productImageUrl = (product, colorKey) => `/uploads/demo/${slugify(product.name)}-${colorKey}.svg`;
const categoryImageUrl = (category) => `/uploads/demo/cat-${category.slug}.svg`;
const bannerImageUrl = (index) => `/uploads/demo/banner-${index + 1}.svg`;

/**
 * Writes the demo artwork to backend/uploads/demo. The output is deterministic,
 * so it is safe to call on every start (only missing files are written unless force=true).
 */
function ensureDemoImages(force = false) {
  const dir = path.join(env.uploadsDir, 'demo');
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(path.join(env.uploadsDir, 'images'), { recursive: true });
  let written = 0;
  const write = (url, svg) => {
    const file = path.join(dir, path.basename(url));
    if (!force && fs.existsSync(file)) return;
    fs.writeFileSync(file, svg);
    written += 1;
  };

  PRODUCTS.forEach((product) =>
    product.colors.forEach((key) => write(productImageUrl(product, key), renderProductSvg(product.art, COLORS[key].hex)))
  );
  CATEGORIES.forEach((category) => write(categoryImageUrl(category), renderProductSvg(category.art, '#2B2B2B', { background: null })));
  BANNERS.forEach((banner, i) => write(bannerImageUrl(i), renderProductSvg(banner.art, COLORS[banner.color].hex, { background: null })));
  return written;
}

module.exports = { ensureDemoImages, productImageUrl, categoryImageUrl, bannerImageUrl };
