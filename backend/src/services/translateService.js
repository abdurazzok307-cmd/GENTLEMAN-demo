const crypto = require('crypto');
const env = require('../config/env');
const Translation = require('../models/Translation');
const { ApiError } = require('../utils/helpers');

/**
 * Machine translation through the official Google Cloud Translation API (v2, REST).
 * Source language is always Uzbek (the language the store is written in).
 *
 * - Every text is translated once per language and cached in MongoDB.
 * - Placeholders such as {n} are protected from translation.
 * - Without GOOGLE_TRANSLATE_API_KEY the feature is off and the frontend keeps its
 *   built-in Uzbek/English texts.
 */
const TARGETS = ['ru', 'en'];
const ENDPOINT = 'https://translation.googleapis.com/language/translate/v2';
const MAX_TEXTS = 150;
const MAX_LENGTH = 4000;
const API_BATCH = 100; // Google accepts up to 128 segments per request

const enabled = () => Boolean(env.googleTranslateKey);
const sha1 = (text) => crypto.createHash('sha1').update(text).digest('hex');

// {n} → <span translate="no">{n}</span> so the API leaves it untouched.
const protect = (text) =>
  String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br>')
    .replace(/\{(\w+)\}/g, '<span translate="no">{$1}</span>');

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
const unprotect = (html) =>
  String(html)
    .replace(/<span translate="no">\s*(\{\w+\})\s*<\/span>/gi, '$1')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] || m)
    .replace(/&#(\d+);/g, (m, code) => String.fromCharCode(Number(code)));

/** Calls Google for texts that are not cached yet. `fetchImpl` is injectable for tests. */
async function callGoogle(texts, target, fetchImpl = fetch) {
  const out = [];
  for (let i = 0; i < texts.length; i += API_BATCH) {
    const chunk = texts.slice(i, i + API_BATCH);
    // eslint-disable-next-line no-await-in-loop
    const res = await fetchImpl(`${ENDPOINT}?key=${encodeURIComponent(env.googleTranslateKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: chunk.map(protect), source: 'uz', target, format: 'html' }),
    });
    if (!res.ok) {
      let detail = '';
      try {
        detail = (await res.json())?.error?.message || '';
      } catch (_) {
        /* no body */
      }
      throw new ApiError(502, `Translation service error (${res.status})${detail ? `: ${detail}` : ''}`);
    }
    // eslint-disable-next-line no-await-in-loop
    const data = await res.json();
    data.data.translations.forEach((t) => out.push(unprotect(t.translatedText)));
  }
  return out;
}

/** Returns translations in the same order as `texts`. */
async function translateTexts(texts, target, fetchImpl) {
  if (!enabled()) throw new ApiError(503, 'Translation is not configured');
  if (!TARGETS.includes(target)) throw new ApiError(400, 'Unsupported language');
  if (!Array.isArray(texts) || texts.length === 0) return [];
  if (texts.length > MAX_TEXTS) throw new ApiError(400, `At most ${MAX_TEXTS} texts per request`);

  const clean = texts.map((t) => (typeof t === 'string' ? t.slice(0, MAX_LENGTH) : ''));
  const unique = [...new Set(clean.filter((t) => t.trim()))];
  const hashes = new Map(unique.map((t) => [t, sha1(t)]));

  const cached = await Translation.find({ target, hash: { $in: [...hashes.values()] } }).select('hash text').lean();
  const byHash = new Map(cached.map((c) => [c.hash, c.text]));
  const missing = unique.filter((t) => !byHash.has(hashes.get(t)));

  if (missing.length) {
    const translated = await callGoogle(missing, target, fetchImpl);
    const docs = missing.map((source, i) => ({ hash: hashes.get(source), target, source, text: translated[i] || source }));
    docs.forEach((d) => byHash.set(d.hash, d.text));
    await Translation.insertMany(docs, { ordered: false }).catch(() => {}); // a parallel request may have cached some already
  }
  return clean.map((t) => (t.trim() ? byHash.get(hashes.get(t)) ?? t : t));
}

module.exports = { translateTexts, enabled, TARGETS, protect, unprotect };
