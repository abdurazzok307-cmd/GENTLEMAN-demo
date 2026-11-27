/**
 * Demo product artwork generator.
 *
 * Produces clean, flat-lay style SVG illustrations of the garment ONLY
 * (no people, no faces, no emoji) with one consistent 3:4 ratio.
 * These are placeholders: an Admin can replace them with real product
 * photos at any time through "Products → Edit → Images".
 */

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const rgbToHex = (rgb) => `#${rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;
const shade = (hex, amount) => rgbToHex(hexToRgb(hex).map((c) => (amount < 0 ? c * (1 + amount) : c + (255 - c) * amount)));
const luminance = (hex) => {
  const [r, g, b] = hexToRgb(hex).map((c) => c / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

function tones(hex) {
  const lum = luminance(hex);
  const dark = lum < 0.2;
  return {
    base: hex,
    line: dark ? shade(hex, 0.3) : shade(hex, -0.3), // seams and outlines
    alt: dark ? shade(hex, 0.13) : shade(hex, -0.1), // ribs, collars, trims
    deep: dark ? shade(hex, -0.5) : shade(hex, -0.4), // inside of the garment
    button: lum > 0.55 ? shade(hex, -0.4) : '#F1F1EE',
    dark,
  };
}

const P = (d, fill, stroke = 'none', sw = 2.5, extra = '') =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
const L = (d, stroke, sw = 2, extra = '') =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
// Main silhouette: flat colour + a soft diagonal light gradient for a photographed feel.
const body = (d, t) => P(d, t.base, t.line, 2.5) + `<path d="${d}" fill="url(#hl)"/>`;
// Mirrors a path around the vertical centre line (x = 300). Paths use absolute "x y" pairs.
const mx = (d) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (m, x, y) => `${600 - Number(x)} ${y}`);
const both = (fn, d) => fn(d) + fn(mx(d));
const DASH = 'stroke-dasharray="6 4"';

function ribLines(x1, x2, y1, y2, step = 12) {
  const out = [];
  for (let x = x1; x <= x2; x += step) out.push(`M${x} ${y1} L${x} ${y2}`);
  return out.join(' ');
}

// ───────────────────────────── tops ─────────────────────────────

function tshirt(t, o = {}) {
  const d =
    'M232 182 L150 214 L78 322 L146 372 L186 322 L186 636 Q300 650 414 636 L414 322 L454 372 L522 322 L450 214 L368 182 Q300 236 232 182 Z';
  const parts = [P('M232 182 Q300 200 368 182 Q300 236 232 182 Z', t.deep), body(d, t)];
  parts.push(both((x) => L(x, t.line, 2), 'M186 322 Q180 252 210 191'));
  parts.push(both((x) => L(x, t.line, 2), 'M86 311 L154 361'));
  parts.push(L('M186 622 Q300 636 414 622', t.line, 2));
  if (o.polo) {
    parts.push(P('M289 212 L311 212 L311 310 L289 310 Z', t.base, t.line, 2));
    [240, 274].forEach((y) => parts.push(`<circle cx="300" cy="${y}" r="4.2" fill="${t.button}" stroke="${t.line}" stroke-width="1"/>`));
    parts.push(both((x) => P(x, t.alt, t.line, 2.5), 'M232 182 L300 213 L266 258 L216 204 Z'));
  } else {
    parts.push(L('M232 182 Q300 236 368 182', t.alt, 11));
    parts.push(L('M226 187 Q300 247 374 187', t.line, 1.5, 'opacity=".55"'));
  }
  if (o.pocket) parts.push(L('M336 300 L384 300 L384 348 L360 360 L336 348 Z', t.line, 2));
  return parts.join('');
}

function shirt(t, o = {}) {
  const d =
    'M236 168 L164 198 L112 566 L166 578 L196 334 L196 664 L404 664 L404 334 L434 578 L488 566 L436 198 L364 168 L300 214 Z';
  const stitch = o.denim ? '#D6A64A' : t.line;
  const parts = [P('M236 168 Q300 150 364 168 L300 214 Z', t.deep, t.line, 2), body(d, t)];
  parts.push(both((x) => L(x, t.line, 2), 'M190 187 Q176 262 196 334'));
  parts.push(L('M291 226 L291 664 M309 226 L309 664', stitch, 1.5, o.denim ? DASH : 'opacity=".7"'));
  [262, 330, 398, 466, 534, 602].forEach((y) =>
    parts.push(`<circle cx="300" cy="${y}" r="4.6" fill="${o.denim ? '#E8E2D2' : t.button}" stroke="${t.line}" stroke-width="1"/>`)
  );
  if (o.denim) {
    parts.push(both((x) => L(x, stitch, 2, DASH), 'M216 292 L272 292 L272 344 L244 358 L216 344 Z'));
    parts.push(both((x) => L(x, stitch, 2, DASH), 'M214 286 L274 286'));
  } else {
    parts.push(L('M328 300 L378 300 L378 350 L353 362 L328 350 Z', t.line, 2));
  }
  parts.push(both((x) => L(x, t.line, 2), 'M117 536 L171 548'));
  parts.push(L('M196 650 L404 650', t.line, 1.5, 'opacity=".7"'));
  parts.push(both((x) => P(x, t.base, t.line, 2.5), 'M236 168 L300 214 L270 254 L224 192 Z'));
  return parts.join('');
}

function sweater(t, o = {}) {
  const d =
    'M234 176 L160 206 L104 574 L164 586 L196 344 L196 652 L404 652 L404 344 L436 586 L496 574 L440 206 L366 176 Q300 228 234 176 Z';
  const parts = [];
  if (o.hood) {
    parts.push(P('M234 176 Q216 80 300 76 Q384 80 366 176 Q300 228 234 176 Z', t.alt, t.line, 2.5));
    parts.push(P('M254 172 Q246 112 300 108 Q354 112 346 172 Q300 212 254 172 Z', t.deep));
  } else {
    parts.push(P('M234 176 Q300 196 366 176 Q300 228 234 176 Z', t.deep));
  }
  parts.push(body(d, t));
  parts.push(P('M196 622 L404 622 L404 652 L196 652 Z', t.alt, t.line, 2));
  parts.push(L(ribLines(208, 396, 626, 648), t.line, 1.5, 'opacity=".45"'));
  parts.push(both((x) => P(x, t.alt, t.line, 2), 'M104 574 L164 586 L168 556 L109 544 Z'));
  parts.push(both((x) => L(x, t.line, 2), 'M186 196 Q174 270 196 344'));
  if (o.knit) {
    parts.push(L(ribLines(214, 386, 300, 610, 43), t.line, 6, 'opacity=".16" stroke-dasharray="2 12"'));
    parts.push(L('M200 300 Q300 318 400 300 M200 326 Q300 344 400 326', t.line, 2, 'opacity=".4"'));
  }
  if (o.hood) {
    parts.push(P('M236 492 L364 492 L390 600 L210 600 Z', t.base, t.line, 2.5));
    parts.push(L('M284 216 L279 306 M316 216 L321 306', t.button, 4));
    parts.push(`<circle cx="279" cy="310" r="4" fill="${t.button}"/><circle cx="321" cy="310" r="4" fill="${t.button}"/>`);
  } else {
    parts.push(L('M234 176 Q300 228 366 176', t.alt, 12));
    parts.push(L('M227 181 Q300 240 373 181', t.line, 1.5, 'opacity=".55"'));
  }
  return parts.join('');
}

function jacket(t, o = {}) {
  const d =
    'M230 164 L154 198 L98 572 L160 586 L190 340 L190 652 L410 652 L410 340 L440 586 L502 572 L446 198 L370 164 L300 204 Z';
  const stitch = o.denim ? '#D6A64A' : t.line;
  const parts = [P('M230 164 Q300 146 370 164 L300 204 Z', t.deep, t.line, 2), body(d, t)];
  parts.push(both((x) => L(x, t.line, 2), 'M182 190 Q168 266 190 340'));
  if (o.ribbed) {
    parts.push(P('M190 624 L410 624 L410 652 L190 652 Z', t.alt, t.line, 2));
    parts.push(L(ribLines(202, 400, 628, 648), t.line, 1.5, 'opacity=".45"'));
    parts.push(both((x) => P(x, t.alt, t.line, 2), 'M98 572 L160 586 L164 556 L103 542 Z'));
  } else {
    parts.push(L('M190 630 L410 630', stitch, 2, o.denim ? DASH : ''));
    parts.push(both((x) => L(x, stitch, 2, o.denim ? DASH : ''), 'M102 546 L163 560'));
  }
  if (o.denim) {
    parts.push(L('M300 204 L300 652', t.line, 2));
    parts.push(L('M288 214 L288 652 M312 214 L312 652', stitch, 1.5, DASH));
    [250, 330, 410, 490, 570].forEach((y) => parts.push(`<circle cx="300" cy="${y}" r="6" fill="#C9A24A" stroke="${t.line}" stroke-width="1"/>`));
    parts.push(both((x) => L(x, stitch, 2, DASH), 'M214 300 L272 300 L272 352 L243 366 L214 352 Z'));
    parts.push(both((x) => L(x, stitch, 2, DASH), 'M196 282 L288 282'));
  } else {
    parts.push(L('M300 204 L300 652', '#CFD1D4', 5));
    parts.push(L('M300 204 L300 652', '#8D9095', 5, 'stroke-dasharray="2 5"'));
    parts.push('<rect x="295" y="298" width="10" height="22" rx="2" fill="#A7AAAE" stroke="#7E8186" stroke-width="1"/>');
    parts.push(both((x) => L(x, t.line, 4), 'M226 470 L250 552'));
  }
  if (o.leather) parts.push(both((x) => L(x, '#FFFFFF', 5, 'opacity=".14"'), 'M214 250 Q206 400 214 600'));
  parts.push(both((x) => P(x, o.ribbed ? t.alt : t.base, t.line, 2.5), 'M230 164 L300 204 L262 250 L212 190 Z'));
  return parts.join('');
}

// ───────────────────────────── bottoms ─────────────────────────────

function pants(t, o = {}) {
  const slim = Boolean(o.slim);
  const d = slim
    ? 'M210 128 L390 128 L412 692 L324 692 L300 318 L276 692 L188 692 Z'
    : 'M204 128 L396 128 L424 692 L322 692 L300 318 L278 692 L176 692 Z';
  const lx = slim ? 210 : 204;
  const stitch = o.denim ? o.stitch || '#D6A64A' : t.line;
  const dash = o.denim ? DASH : '';
  const parts = [body(d, t)];
  parts.push(L(`M${lx} 156 L${600 - lx} 156`, t.line, 2));
  [lx + 26, 600 - lx - 36].forEach((x) =>
    parts.push(`<rect x="${x}" y="123" width="10" height="38" rx="2" fill="${t.base}" stroke="${t.line}" stroke-width="1.5"/>`)
  );
  parts.push(L('M300 156 L300 318', t.line, 2));
  parts.push(L('M319 156 L319 236 Q319 268 300 276', stitch, 2, dash));
  parts.push(`<circle cx="309" cy="142" r="6" fill="${o.denim ? '#C9A24A' : t.button}" stroke="${t.line}" stroke-width="1"/>`);
  if (o.denim) {
    parts.push(both((x) => L(x, stitch, 2, dash), `M${lx + 46} 157 Q${lx + 40} 212 ${lx - 3} 226`));
    parts.push(both((x) => L(x, stitch, 2, dash), `M${lx + 9} 240 L${slim ? 198 : 187} 672`));
    parts.push(both((x) => L(x, stitch, 2, dash), slim ? 'M191 674 L277 674' : 'M179 674 L279 674'));
  } else {
    parts.push(both((x) => L(x, t.line, 2), `M${lx + 34} 157 L${lx - 2} 234`));
    parts.push(both((x) => L(x, t.line, 1.5, 'opacity=".5"'), slim ? 'M250 190 L233 688' : 'M246 190 L228 688'));
  }
  if (o.cargo) {
    parts.push(both((x) => P(x, t.base, t.line, 2), 'M190 384 L250 388 L246 474 L186 470 Z'));
    parts.push(both((x) => L(x, t.line, 2), 'M189 408 L249 412'));
  }
  return parts.join('');
}

// ───────────────────────────── footwear ─────────────────────────────

function sneaker(t, o = {}) {
  const sole = o.darkSole ? '#2B2B2B' : '#F8F8F6';
  const laces = t.dark || luminance(t.base) < 0.55 ? '#F4F4F2' : shade(t.base, -0.45);
  return [
    P('M206 338 Q216 314 242 320 Q256 350 288 396 Q250 386 206 338 Z', t.alt, t.line, 2),
    body('M96 488 Q88 400 124 338 Q150 322 214 336 Q246 398 322 418 Q420 440 490 456 Q520 468 514 488 Z', t),
    P('M92 486 L512 486 Q528 500 518 516 Q512 526 498 526 L106 526 Q84 526 84 506 Q84 494 92 486 Z', sole, o.darkSole ? '#111111' : '#CFCFCB', 2.5),
    L('M88 507 L521 507', o.darkSole ? '#4A4A4A' : '#DCDCD8', 2),
    L('M124 338 Q168 318 214 336', t.alt, 8),
    L('M104 420 Q146 424 150 486', t.line, 2),
    L('M168 486 Q210 432 300 432', t.line, 2),
    L('M430 442 Q412 462 424 486', t.line, 2),
    L('M236 360 L223 381 M256 378 L243 399 M278 393 L265 414 M302 405 L289 426', laces, 5.5),
  ].join('');
}

function shoe(t, o = {}) {
  const sole = shade(t.base, -0.55);
  const parts = [];
  if (o.boot) {
    parts.push(body('M100 498 Q94 380 112 258 L208 258 Q210 356 252 402 Q330 440 430 458 Q504 468 516 498 Z', t));
    parts.push(P('M150 262 L190 262 L198 352 L150 352 Z', t.deep, t.line, 2));
    parts.push(L(ribLines(158, 190, 268, 346, 8), t.line, 1.5, 'opacity=".5"'));
    parts.push(L('M112 258 L208 258', t.alt, 7));
    parts.push(P('M196 236 L206 236 L208 262 L194 262 Z', t.alt, t.line, 1.5));
  } else {
    parts.push(body('M98 498 Q90 410 126 350 Q150 336 208 348 Q244 404 318 428 Q430 452 498 470 Q522 480 516 498 Z', t));
    parts.push(L('M126 350 Q168 330 208 348', t.alt, 7));
    parts.push(L('M208 348 Q228 430 182 498', t.line, 2));
    parts.push(L('M240 374 L228 393 M262 392 L250 411 M286 406 L274 425', shade(t.base, -0.5), 4.5));
  }
  parts.push(L('M436 456 Q420 476 430 498', t.line, 2));
  parts.push(L('M440 464 Q470 468 494 480', '#FFFFFF', 5, 'opacity=".22"'));
  parts.push(P('M96 498 L508 498 Q524 500 522 512 L520 520 L152 520 L152 532 L100 532 Q90 532 90 520 Z', sole, shade(sole, -0.3), 2));
  return parts.join('');
}

// ───────────────────────────── accessories ─────────────────────────────

function belt(t, o = {}) {
  const metal = o.silver ? '#BFC3C7' : '#C9A24A';
  return [
    body('M72 372 L500 372 L536 400 L500 428 L72 428 Q64 428 64 420 L64 380 Q64 372 72 372 Z', t),
    L('M160 382 L500 382 M160 418 L500 418', t.line, 1.5, 'stroke-dasharray="5 5" opacity=".7"'),
    [432, 458, 484].map((x) => `<circle cx="${x}" cy="400" r="4" fill="${t.deep}"/>`).join(''),
    `<rect x="178" y="364" width="18" height="72" rx="4" fill="${t.alt}" stroke="${t.line}" stroke-width="2"/>`,
    `<rect x="80" y="354" width="78" height="92" rx="10" fill="none" stroke="${metal}" stroke-width="10"/>`,
    L('M118 400 L160 400', metal, 7),
  ].join('');
}

function cap(t) {
  return [
    P('M150 470 Q300 438 450 470 Q474 548 300 566 Q126 548 150 470 Z', t.alt, t.line, 2.5),
    L('M172 496 Q300 470 428 496 M190 522 Q300 502 410 522', t.line, 1.5, 'opacity=".5"'),
    body('M150 470 Q146 248 300 244 Q454 248 450 470 Q300 438 150 470 Z', t),
    L('M300 244 L300 446', t.line, 2),
    both((x) => L(x, t.line, 2), 'M300 244 Q216 300 206 458'),
    `<circle cx="252" cy="318" r="4" fill="${t.deep}"/><circle cx="348" cy="318" r="4" fill="${t.deep}"/>`,
    `<circle cx="300" cy="244" r="10" fill="${t.alt}" stroke="${t.line}" stroke-width="2"/>`,
  ].join('');
}

function wallet(t) {
  return [
    `<rect x="150" y="296" width="320" height="236" rx="20" fill="${t.deep}"/>`,
    body('M160 280 L440 280 Q460 280 460 300 L460 500 Q460 520 440 520 L160 520 Q140 520 140 500 L140 300 Q140 280 160 280 Z', t),
    L('M166 294 L434 294 Q446 294 446 306 L446 494 Q446 506 434 506 L166 506 Q154 506 154 494 L154 306 Q154 294 166 294 Z', t.line, 1.5, 'stroke-dasharray="5 5" opacity=".75"'),
    L('M178 282 L178 518', t.line, 2, 'opacity=".5"'),
    '<circle cx="416" cy="476" r="11" fill="#C9A24A" stroke="#A9792D" stroke-width="2"/>',
  ].join('');
}

function tie(t) {
  const blade = 'M276 204 L324 204 L372 600 L300 668 L228 600 Z';
  const stripes = [];
  for (let y = 180; y < 720; y += 52) stripes.push(`M200 ${y} L400 ${y + 110}`);
  return [
    both((x) => P(x, t.base, t.line, 2), 'M264 150 L188 118 L182 138 L266 174 Z'),
    body(blade, t),
    `<clipPath id="tb"><path d="${blade}"/></clipPath>`,
    `<g clip-path="url(#tb)">${L(stripes.join(' '), '#D6A64A', 9, 'opacity=".55"')}</g>`,
    L(blade, t.line, 2.5),
    P('M262 150 L338 150 L324 204 L276 204 Z', t.alt, t.line, 2.5),
  ].join('');
}

const RENDERERS = {
  tshirt: (t) => tshirt(t),
  polo: (t) => tshirt(t, { polo: true }),
  'tshirt-pocket': (t) => tshirt(t, { pocket: true }),
  shirt: (t) => shirt(t),
  'shirt-denim': (t) => shirt(t, { denim: true }),
  sweater: (t) => sweater(t),
  'sweater-knit': (t) => sweater(t, { knit: true }),
  hoodie: (t) => sweater(t, { hood: true }),
  bomber: (t) => jacket(t, { ribbed: true }),
  jacket: (t) => jacket(t),
  'jacket-denim': (t) => jacket(t, { denim: true }),
  'jacket-leather': (t) => jacket(t, { leather: true }),
  jeans: (t) => pants(t, { denim: true }),
  trousers: (t) => pants(t, { slim: true }),
  cargo: (t) => pants(t, { cargo: true }),
  sneaker: (t) => sneaker(t),
  'sneaker-dark': (t) => sneaker(t, { darkSole: true }),
  shoe: (t) => shoe(t),
  boot: (t) => shoe(t, { boot: true }),
  belt: (t) => belt(t),
  cap: (t) => cap(t),
  wallet: (t) => wallet(t),
  tie: (t) => tie(t),
};

// Per-type placement so every product sits nicely centred in the 3:4 frame.
const LAYOUT = {
  jeans: { scale: 1.14 },
  trousers: { scale: 1.14 },
  cargo: { scale: 1.14 },
  sneaker: { scale: 1.12, dy: -25 },
  'sneaker-dark': { scale: 1.12, dy: -25 },
  shoe: { scale: 1.12, dy: -30 },
  boot: { scale: 1.12, dy: 5 },
  belt: { scale: 1.05, rotate: -16 },
  wallet: { scale: 1.15, rotate: -7 },
  cap: { scale: 1.15, dy: -8 },
  tie: { scale: 1.05, dy: -8 },
};

/**
 * @param {string} type   one of Object.keys(RENDERERS)
 * @param {string} hex    garment colour, e.g. "#1F2A44"
 * @param {object} [opts] { background: '#ECE8E1' | null (transparent) }
 */
function renderProductSvg(type, hex, opts = {}) {
  const render = RENDERERS[type] || RENDERERS.tshirt;
  const { scale = 1.1, rotate = 0, dy = 0 } = LAYOUT[type] || {};
  const background = opts.background === undefined ? '#ECE8E1' : opts.background;
  const transform = `translate(300 ${400 + dy}) rotate(${rotate}) scale(${scale}) translate(-300 -400)`;
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="600" height="800">' +
    '<defs>' +
    '<filter id="ds" x="-25%" y="-25%" width="150%" height="150%"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#000000" flood-opacity=".17"/></filter>' +
    '<linearGradient id="hl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".17"/><stop offset=".55" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity=".12"/></linearGradient>' +
    '</defs>' +
    (background ? `<rect width="600" height="800" fill="${background}"/>` : '') +
    `<g filter="url(#ds)" transform="${transform}">${render(tones(hex))}</g>` +
    '</svg>'
  );
}

module.exports = { renderProductSvg, ART_TYPES: Object.keys(RENDERERS) };
