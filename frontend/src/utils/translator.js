import api from '../services/api';
import { storage } from './storage';

/*
 * Machine translation of store texts (Uzbek → ru / en) through the backend,
 * which calls Google Cloud Translation and caches every result in MongoDB.
 *
 * Here texts are additionally cached in localStorage, and requests are batched:
 * every text asked for during one render is sent in a single request.
 */
const CACHE_PREFIX = 'gm_tr_';
const caches = {};
const queues = {};
const inFlight = {};
const listeners = new Set();
let timer = null;

const cacheFor = (lang) => {
  if (!caches[lang]) caches[lang] = storage.getJSON(CACHE_PREFIX + lang, {});
  return caches[lang];
};

const persist = (lang) => storage.setJSON(CACHE_PREFIX + lang, caches[lang]);

async function flush() {
  timer = null;
  for (const lang of Object.keys(queues)) {
    const texts = [...queues[lang]].slice(0, 150);
    texts.forEach((text) => queues[lang].delete(text));
    if (!queues[lang].size) delete queues[lang];
    if (!texts.length) continue;
    texts.forEach((text) => (inFlight[lang + text] = true));
    try {
      // eslint-disable-next-line no-await-in-loop
      const { data } = await api.post('/translate', { texts, target: lang });
      const cache = cacheFor(lang);
      texts.forEach((text, i) => {
        cache[text] = data.translations[i] || text;
      });
      persist(lang);
    } catch (_) {
      // Remember the failure for this session so the page does not retry endlessly.
      const cache = cacheFor(lang);
      texts.forEach((text) => {
        if (!(text in cache)) cache[text] = null;
      });
    } finally {
      texts.forEach((text) => delete inFlight[lang + text]);
    }
  }
  listeners.forEach((fn) => fn());
  if (Object.keys(queues).length && !timer) timer = setTimeout(flush, 40);
}

/** Returns the cached translation, or undefined (and queues the text) when it is not known yet. */
export function lookup(text, lang) {
  if (!text || typeof text !== 'string') return text;
  const cache = cacheFor(lang);
  if (text in cache) return cache[text] ?? undefined;
  if (!inFlight[lang + text]) {
    (queues[lang] = queues[lang] || new Set()).add(text);
    if (!timer) timer = setTimeout(flush, 40);
  }
  return undefined;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
