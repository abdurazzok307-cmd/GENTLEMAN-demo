/**
 * Personal stylist: builds complete outfits from what is in stock right now.
 *
 * Rule-based (no AI, no paid API): each product gets a slot (top / bottom / outer / shoes / accessory)
 * from its category, and style + season scores from keywords in its name and description.
 * Every combination of the best candidates is scored for style, season, colour harmony and budget,
 * and the three best, clearly different outfits are returned with a short explanation.
 */
const Product = require('../models/Product');
const { ApiError, isObjectId } = require('../utils/helpers');

const OCCASIONS = ['casual', 'office', 'evening', 'sport'];
const SEASONS = ['summer', 'spring', 'winter'];
const PALETTES = ['any', 'dark', 'light'];

// Category slug -> outfit slot. Unknown categories fall back to keywords in the product name.
const SLOT_BY_CATEGORY = {
  futbolkalar: 'top',
  koylaklar: 'top',
  sviterlar: 'top',
  xudilar: 'top',
  jinsilar: 'bottom',
  shimlar: 'bottom',
  kurtkalar: 'outer',
  poyabzal: 'shoes',
  aksessuarlar: 'accessory',
};
const SLOT_KEYWORDS = [
  ['top', ['futbolka', "ko'ylak", 'koylak', 'sviter', 'svitshot', 'jemper', 'xudi', 'polo', 'shirt', 'hoodie']],
  ['bottom', ['shim', 'jinsi', 'jeans', 'chinos', 'trousers']],
  ['outer', ['kurtka', 'vetrovka', 'palto', 'bomber', 'jacket', 'coat']],
  ['shoes', ['krossovka', 'tufli', 'botinka', 'etik', 'sneaker', 'shoe', 'boot']],
  ['accessory', ['kamar', 'galstuk', 'beysbolka', 'hamyon', 'kepka', 'belt', 'tie', 'cap', 'wallet']],
];

// Keyword -> points for each occasion. Negative points push a product away from that occasion.
const STYLE_WORDS = {
  sport: { sport: 4, active: 3, training: 3, yugurish: 4, runner: 3, dry: 2, xudi: 2, krossovka: 2, beysbolka: 2, svitshot: 1, vetrovka: 2, kargo: 1, "zig'ir": -3, charm: -4, tufli: -5, derby: -5, galstuk: -6, oksford: -4, klassik: -4, office: -4, chelsi: -4, "ko'ylak": -3 },
  casual: { oversize: 3, urban: 3, street: 3, jinsi: 2, denim: 2, kargo: 2, cargo: 2, relaxed: 2, everyday: 2, bomber: 2, krossovka: 2, xudi: 1, futbolka: 1, "zig'ir": 1, beysbolka: 1, svitshot: 1, trucker: 2, galstuk: -6, tufli: -2, office: -2, business: -2, training: -1 },
  office: { oksford: 4, oxford: 3, klassik: 4, classic: 2, business: 4, office: 4, tailored: 3, chinos: 3, polo: 2, derby: 3, tufli: 3, kamar: 2, merino: 3, jemper: 2, trikotaj: 2, chelsi: 2, hamyon: 1, galstuk: 2, bomber: -1, trucker: -3, sport: -5, xudi: -5, kargo: -4, oversize: -3, beysbolka: -5, krossovka: -2, denim: -2, jinsi: -1 },
  evening: { charm: 3, derby: 4, tufli: 4, chelsi: 3, klassik: 4, galstuk: 3, ipak: 2, merino: 2, oksford: 3, tailored: 3, kamar: 2, qora: 1, "ko'ylak": 2, bomber: -2, trucker: -4, vetrovka: -3, sport: -6, xudi: -6, kargo: -5, beysbolka: -6, krossovka: -5, oversize: -3, futbolka: -2 },
};
const WARM_WORDS = ['jun', 'merino', 'fleece', 'heavyweight', 'sviter', "to'qilgan", 'nordic', 'botinka', 'chelsi', 'charm kurtka', 'bomber', 'xudi'];
const LIGHT_WORDS = ["zig'ir", 'linen', 'summer', 'breeze', 'dry', 'futbolka', 'polo'];

// Colours (Uzbek names from the catalog). Unknown names count as neutral.
const COLOR_TONE = {
  qora: 'dark', grafit: 'dark', "to'q ko'k": 'dark', indigo: 'dark', bordo: 'dark', "to'q yashil": 'dark', jigarrang: 'dark',
  oq: 'light', bej: 'light', havorang: 'light', 'qum rang': 'light', kulrang: 'mid', xaki: 'mid', "ko'k": 'mid',
};
const ACCENTS = new Set(['bordo', "to'q yashil", "ko'k"]);
const BROWNS = new Set(['jigarrang', 'bej', 'qum rang', 'xaki']);
const norm = (s) => String(s || '').toLowerCase().replace(/[ʻʼ`’‘]/g, "'").trim();
const toneOf = (color) => COLOR_TONE[norm(color)] || 'mid';

function slotOf(product) {
  const bySlug = SLOT_BY_CATEGORY[product.category?.slug];
  if (bySlug) return bySlug;
  const name = norm(product.name);
  const hit = SLOT_KEYWORDS.find(([, words]) => words.some((w) => name.includes(w)));
  return hit ? hit[0] : null;
}

function textOf(product) {
  return norm(`${product.name} ${product.category?.name || ''}`);
}

function styleScore(product, occasion) {
  const text = textOf(product);
  return Object.entries(STYLE_WORDS[occasion]).reduce((sum, [word, pts]) => (text.includes(word) ? sum + pts : sum), 0);
}

/** null = does not belong in this season at all. */
function seasonScore(product, slot, season) {
  const text = textOf(product);
  const warm = WARM_WORDS.some((w) => text.includes(w));
  const light = LIGHT_WORDS.some((w) => text.includes(w));
  if (season === 'summer') {
    if (slot === 'outer' || warm) return null;
    return light ? 3 : 0;
  }
  if (season === 'winter') {
    if (light && slot !== 'shoes') return slot === 'top' ? -4 : null; // a T-shirt under a jacket is possible, linen trousers are not
    if (slot === 'outer' && !warm) return -4; // a denim jacket or windbreaker is not a winter coat
    return warm ? 3 : 0;
  }
  return warm && slot !== 'outer' && slot !== 'top' ? -1 : 1; // spring/autumn: almost everything works
}

/** Colours that can actually be bought (at least one size in stock). */
function colorsInStock(product) {
  const ok = new Set(product.variants.filter((v) => v.stock > 0).map((v) => v.color));
  return product.colors.filter((c) => ok.has(c.name));
}

function paletteScore(color, palette) {
  if (palette === 'any') return 0;
  const tone = toneOf(color);
  if (tone === palette) return 2;
  return tone === 'mid' ? 0 : -2;
}

/** Picks a colour for every item so the outfit works together, and scores the harmony. */
function dressUp(items, palette, fixedColor) {
  const order = ['bottom', 'top', 'outer', 'shoes', 'accessory'];
  const chosen = {};
  let score = 0;
  for (const slot of order) {
    const item = items[slot];
    if (!item) continue;
    let best = null;
    for (const c of item.colors) {
      if (item.fixed && fixedColor && c.name !== fixedColor) continue;
      let s = paletteScore(c.name, palette);
      const n = norm(c.name);
      const tone = toneOf(c.name);
      const used = Object.values(chosen);
      if (used.some((u) => norm(u) === n) && slot !== 'shoes' && slot !== 'accessory') s -= 2; // no head-to-toe single colour
      if (ACCENTS.has(n) && used.some((u) => ACCENTS.has(norm(u)))) s -= 4; // one accent colour per outfit
      if (slot === 'top' && chosen.bottom) {
        const bt = toneOf(chosen.bottom);
        if (bt !== tone && bt !== 'mid' && tone !== 'mid') s += 2; // light top + dark bottom (or the reverse) — clean contrast
      }
      if (slot === 'outer' && chosen.top && toneOf(chosen.top) !== tone) s += 1;
      if (slot === 'shoes' || slot === 'accessory') {
        const brownOutfit = [chosen.bottom, chosen.top].some((u) => u && BROWNS.has(norm(u)));
        if (n === 'jigarrang') s += brownOutfit ? 2 : -1;
        if (n === 'qora') s += brownOutfit ? 0 : 2;
        if (slot === 'accessory' && chosen.shoes && n === norm(chosen.shoes)) s += 2; // belt matches the shoes
      }
      if (!best || s > best.s) best = { name: c.name, s };
    }
    if (!best) return null;
    chosen[slot] = best.name;
    score += best.s;
  }
  return { colors: chosen, score };
}

const SLOT_LABEL = { top: 'Ustki kiyim', bottom: 'Shim', outer: 'Kurtka', shoes: 'Poyabzal', accessory: 'Aksessuar' };
const OCCASION_LABEL = { casual: 'Kundalik', office: 'Ofis', evening: 'Tantana', sport: 'Sport' };
const SEASON_LABEL = { summer: 'yoz', spring: 'bahor-kuz', winter: 'qish' };

function explain(look, { occasion, season }) {
  const c = look.colors;
  const lc = (s) => String(s || '').toLowerCase();
  const parts = [];
  if (c.top && c.bottom) {
    const contrast = toneOf(c.top) !== toneOf(c.bottom) && toneOf(c.top) !== 'mid' && toneOf(c.bottom) !== 'mid';
    parts.push(
      contrast
        ? `${lc(c.top)} ustki kiyim ${lc(c.bottom)} shim bilan aniq kontrast beradi — obraz toza va ozoda ko'rinadi.`
        : `${lc(c.top)} va ${lc(c.bottom)} ranglari bir-biriga yumshoq o'tadi — sokin, uyg'un obraz.`
    );
  }
  if (c.shoes && c.accessory && norm(c.shoes) === norm(c.accessory) && look.items.accessory && /kamar|belt/.test(textOf(look.items.accessory))) {
    parts.push(`Poyabzal va kamar bir xil — ${lc(c.shoes)}: bu klassik uslubning asosiy qoidasi.`);
  } else if (c.shoes) {
    parts.push(`${lc(c.shoes)} poyabzal obrazni yakunlaydi.`);
  }
  if (season === 'winter' && look.items.outer) parts.push(`Qish uchun ${lc(c.outer)} kurtka issiq va obrazga mos.`);
  else if (season === 'summer') parts.push("Yengil matolar — issiq kunda ham qulay.");
  else if (look.items.outer) parts.push(`Salqin kunlar uchun ustidan ${lc(c.outer)} kurtka.`);
  if (occasion === 'evening' && look.items.accessory && /galstuk|tie/.test(textOf(look.items.accessory))) parts.push('Galstuk tantanali kayfiyat qo\'shadi.');
  return parts.map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');
}

function publicItem(product, slot, color) {
  const colorIndex = Math.max(0, product.colors.findIndex((c) => c.name === color));
  return {
    slot,
    slotLabel: SLOT_LABEL[slot],
    color,
    colorHex: product.colors[colorIndex]?.hex || '#999999',
    product: {
      _id: product._id,
      name: product.name,
      slug: product.slug,
      price: product.price,
      oldPrice: product.oldPrice,
      discountPercent: product.discountPercent,
      image: product.images[colorIndex] || product.images[0] || '',
      rating: product.rating,
    },
  };
}

/**
 * @param {{occasion, season, palette, budget, baseProductId, baseColor}} input
 * @returns {{looks: Array, source: 'rules'}}
 */
async function suggestOutfits(input = {}) {
  const occasion = OCCASIONS.includes(input.occasion) ? input.occasion : 'casual';
  const season = SEASONS.includes(input.season) ? input.season : 'spring';
  const palette = PALETTES.includes(input.palette) ? input.palette : 'any';
  const budget = Number(input.budget) > 0 ? Number(input.budget) : 0;
  const baseId = isObjectId(input.baseProductId) ? String(input.baseProductId) : null;
  const round = Math.min(20, Math.max(0, Math.floor(Number(input.round) || 0))); // "show other outfits" pages

  const products = await Product.find({ isActive: true, totalStock: { $gt: 0 } })
    .select('name slug images price oldPrice discountPercent colors variants rating soldCount category')
    .populate('category', 'name slug')
    .lean();

  // Candidates per slot, best first.
  const slots = { top: [], bottom: [], outer: [], shoes: [], accessory: [] };
  let base = null;
  for (const p of products) {
    const slot = slotOf(p);
    if (!slot) continue;
    const colors = colorsInStock(p);
    if (!colors.length) continue;
    const isBase = baseId && String(p._id) === baseId;
    const season_ = seasonScore(p, slot, season);
    if (season_ === null && !isBase) continue;
    const score = styleScore(p, occasion) * 2 + (season_ || 0) + Math.min(2, (p.soldCount || 0) / 40) + (p.rating || 0) / 5;
    const entry = { p, slot, colors, score, fixed: isBase };
    if (isBase) base = entry;
    else slots[slot].push(entry);
  }
  if (baseId && !base) throw new ApiError(404, 'This product is out of stock, so an outfit cannot be built around it');

  for (const slot of Object.keys(slots)) {
    slots[slot].sort((a, b) => b.score - a.score);
    // Office/evening never get clearly sporty items, and vice versa.
    slots[slot] = slots[slot].filter((e) => e.score > -6).slice(0, 6);
  }
  if (base) slots[base.slot] = [base];

  const needOuter = season === 'winter';
  const allowOuter = season !== 'summer' || base?.slot === 'outer';
  const wantAccessory = occasion !== 'sport';
  const pool = (slot, optional) => (optional ? [null, ...slots[slot]] : slots[slot]);
  if (!slots.top.length || !slots.bottom.length || !slots.shoes.length || (needOuter && !slots.outer.length)) {
    return { looks: [], source: 'rules', reason: 'not-enough-products' };
  }

  const build = (limit) => {
  const combos = [];
  for (const top of slots.top)
    for (const bottom of slots.bottom)
      for (const shoes of slots.shoes)
        for (const outer of allowOuter ? pool('outer', !needOuter && base?.slot !== 'outer') : [null])
          for (const accessory of pool('accessory', base?.slot !== 'accessory')) {
            const items = { top, bottom, shoes, outer, accessory };
            const list = Object.values(items).filter(Boolean);
            const total = list.reduce((s, e) => s + e.p.price, 0);
            if (limit && total > limit) continue;
            const dressed = dressUp(items, palette, base ? input.baseColor : null);
            if (!dressed) continue;
            let score = list.reduce((s, e) => s + e.score, 0) + dressed.score * 1.5;
            if (outer && season === 'spring') score += 1;
            if (accessory && wantAccessory) score += 1;
            if (accessory && !wantAccessory) score -= 2;
            if (limit) score += (total / limit) * 2; // use the budget well, but never exceed it
            combos.push({ items, colors: dressed.colors, total, score });
          }
  return combos.sort((a, b) => b.score - a.score);
  };

  let combos = build(budget);
  let overBudget = false;
  if (!combos.length && budget) {
    // Nothing fits: show the cheapest complete outfits instead of an empty page, and say so.
    combos = build(0).sort((a, b) => a.total - b.total).slice(0, 40).sort((a, b) => b.score - a.score);
    overBudget = combos.length > 0;
  }

  // Three outfits that differ in at least two pieces; the third one is the most affordable good option.
  // Each "show other outfits" round skips every outfit shown in the earlier rounds.
  const differs = (a, b) => ['top', 'bottom', 'shoes', 'outer'].filter((s) => a.items[s]?.p._id !== b.items[s]?.p._id).length >= 2;
  const keyOf = (c) => ['outer', 'top', 'bottom', 'shoes'].map((s) => c.items[s]?.p._id || '-').join('|');
  const goodEnough = combos.slice(0, Math.max(10, Math.ceil(combos.length * 0.3)));
  const used = new Map(); // product id -> how many times it was already shown
  const pieces = (c) => Object.values(c.items).filter(Boolean).map((e) => String(e.p._id));
  const pickRound = (seen) => {
    const fresh = (c) => !seen.has(keyOf(c));
    // Pieces already shown are pushed down, so the next round really brings new clothes.
    const ranked = used.size
      ? combos.map((c) => ({ c, s: c.score - 4 * pieces(c).reduce((n, id) => n + (used.get(id) || 0), 0) })).sort((a, b) => b.s - a.s).map((x) => x.c)
      : combos;
    const picked = [];
    for (const c of ranked) {
      if (picked.length === 2) break;
      if (fresh(c) && picked.every((x) => differs(x, c))) picked.push(c);
    }
    const cheapest = goodEnough.filter((c) => fresh(c) && picked.every((x) => differs(x, c))).sort((a, b) => a.total - b.total)[0];
    if (cheapest) picked.push({ ...cheapest, cheap: true });
    return picked;
  };
  const seen = new Set();
  let picked = [];
  let shownRound = 0;
  for (let r = 0; r <= round; r += 1) {
    const next = pickRound(seen);
    if (!next.length) break; // ran out of new outfits: keep the last full round
    picked = next;
    shownRound = r;
    next.forEach((c) => {
      seen.add(keyOf(c));
      pieces(c).forEach((id) => used.set(id, (used.get(id) || 0) + 1));
    });
  }
  const exhausted = shownRound < round;

  const titles = ['Asosiy obraz', 'Muqobil variant', 'Tejamkor variant'];
  const looks = picked.map((look, i) => {
    const order = ['outer', 'top', 'bottom', 'shoes', 'accessory'];
    return {
      title: look.cheap ? titles[2] : titles[i],
      subtitle: `${OCCASION_LABEL[occasion]} · ${SEASON_LABEL[season]}`,
      note: explain({ ...look, items: Object.fromEntries(Object.entries(look.items).map(([k, v]) => [k, v?.p])) }, { occasion, season }),
      total: look.total,
      items: order.filter((s) => look.items[s]).map((s) => publicItem(look.items[s].p, s, look.colors[s])),
    };
  });
  const minTotal = looks.length ? Math.min(...looks.map((l) => l.total)) : 0;
  return { looks, source: 'rules', overBudget, minTotal, round: shownRound, exhausted };
}

module.exports = { suggestOutfits, OCCASIONS, SEASONS, PALETTES };
