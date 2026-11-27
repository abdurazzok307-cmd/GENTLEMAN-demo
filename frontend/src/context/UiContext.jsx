import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import api, { TOKEN_KEYS, authHeader } from '../services/api';
import { storage } from '../utils/storage';
import { translations } from '../utils/translations';
import { lookup, subscribe } from '../utils/translator';
import { getTelegramUser } from '../telegram/telegram';
import { useAuth } from './AuthContext';

const UiContext = createContext(null);
const LANG_KEY = 'gm_lang';
const THEME_KEY = 'gm_theme';
export const STORE_LANGS = ['uz', 'ru', 'en'];
export const THEME_KEYS = ['light', 'dark', 'system'];

const initialLang = () => {
  const saved = storage.get(LANG_KEY);
  if (STORE_LANGS.includes(saved)) return saved;
  const tg = getTelegramUser()?.language_code;
  return tg === 'ru' || tg === 'en' ? tg : 'uz';
};
const initialTheme = () => (THEME_KEYS.includes(storage.get(THEME_KEY)) ? storage.get(THEME_KEY) : 'system');

const STATUS_LABELS = {
  uz: { NEW: 'Yangi', CONFIRMED: 'Tasdiqlangan', PROCESSING: 'Tayyorlanmoqda', SHIPPED: "Jo'natilgan", COMPLETED: 'Yakunlangan', CANCELLED: 'Bekor qilingan' },
  ru: { NEW: 'Новый', CONFIRMED: 'Подтверждён', PROCESSING: 'В обработке', SHIPPED: 'Отправлен', COMPLETED: 'Завершён', CANCELLED: 'Отменён' },
};

const fill = (text, vars) => {
  let out = text;
  if (vars) Object.entries(vars).forEach(([k, v]) => (out = out.split(`{${k}}`).join(v)));
  return out;
};

/**
 * Languages, store theme and toasts.
 *   t(key, vars)  — storefront texts. Source language is Uzbek. Russian and English come from
 *                   Google Translate (through the backend) when GOOGLE_TRANSLATE_API_KEY is set;
 *                   without a key English uses the built-in dictionary and Russian is unavailable.
 *   tr(text)      — the same machine translation for content (product names, descriptions…)
 *   tt(uz, ru)    — dashboards: Uzbek or Russian, chosen by each staff member in Settings
 */
export function UiProvider({ children }) {
  const { staff, customer } = useAuth();
  const [lang, setLangState] = useState(initialLang);
  const [storeTheme, setThemeState] = useState(initialTheme);
  const [translationEnabled, setTranslationEnabled] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [, rerender] = useReducer((x) => x + 1, 0);
  const staffLang = staff?.lang === 'ru' ? 'ru' : 'uz';

  useEffect(() => {
    api
      .get('/settings')
      .then(({ data }) => setTranslationEnabled(Boolean(data.settings.translationEnabled)))
      .catch(() => {});
  }, []);
  useEffect(() => subscribe(rerender), []);

  // Russian needs the translation API; fall back to Uzbek when it is not configured.
  const effectiveLang = lang === 'ru' && !translationEnabled ? 'uz' : lang;
  const machine = translationEnabled && effectiveLang !== 'uz';
  useEffect(() => {
    document.documentElement.lang = effectiveLang;
  }, [effectiveLang]);

  // A signed-in customer's saved preferences win over this browser's.
  useEffect(() => {
    if (!customer) return;
    if (STORE_LANGS.includes(customer.lang) && customer.lang !== lang) {
      storage.set(LANG_KEY, customer.lang);
      setLangState(customer.lang);
    }
    if (THEME_KEYS.includes(customer.theme) && customer.theme !== storeTheme) {
      storage.set(THEME_KEY, customer.theme);
      setThemeState(customer.theme);
    }
  }, [customer?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const savePreference = useCallback((patch) => {
    const token = storage.get(TOKEN_KEYS.customer);
    if (token) api.put('/auth/profile', patch, authHeader(token)).catch(() => {});
  }, []);

  const setLang = useCallback(
    (next) => {
      if (!STORE_LANGS.includes(next)) return;
      storage.set(LANG_KEY, next);
      setLangState(next);
      savePreference({ lang: next });
    },
    [savePreference]
  );
  const setStoreTheme = useCallback(
    (next) => {
      if (!THEME_KEYS.includes(next)) return;
      storage.set(THEME_KEY, next);
      setThemeState(next);
      savePreference({ theme: next });
    },
    [savePreference]
  );

  const tr = useCallback(
    (text) => {
      if (!machine || !text) return text;
      return lookup(text, effectiveLang) ?? text;
    },
    [machine, effectiveLang]
  );

  const t = useCallback(
    (key, vars) => {
      const source = translations.uz[key] ?? key;
      if (effectiveLang === 'uz') return fill(source, vars);
      if (machine) {
        const translated = lookup(source, effectiveLang);
        if (translated) return fill(translated, vars);
      }
      // While a machine translation loads (or without the API): built-in English, else Uzbek.
      return fill((effectiveLang === 'en' && translations.en[key]) || source, vars);
    },
    [effectiveLang, machine]
  );

  const tt = useCallback((uz, ru) => (staffLang === 'ru' ? ru ?? uz : uz), [staffLang]);
  const statusLabel = useCallback((status) => STATUS_LABELS[staffLang][status] || status, [staffLang]);

  const toast = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-2), { id, message, type }]);
    setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), 3200);
  }, []);

  const value = useMemo(
    () => ({ lang: effectiveLang, setLang, storeTheme, setStoreTheme, translationEnabled, t, tr, tt, staffLang, statusLabel, toast }),
    // `rerender` bumps when new machine translations arrive, so consumers refresh.
    [effectiveLang, setLang, storeTheme, setStoreTheme, translationEnabled, t, tr, tt, staffLang, statusLabel, toast, toasts] // eslint-disable-line react-hooks/exhaustive-deps
  );
  return (
    <UiContext.Provider value={{ ...value }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[120] flex flex-col items-center gap-2 px-4 pt-safe" aria-live="polite">
        {toasts.map((item) => (
          <div key={item.id} className="pointer-events-auto flex max-w-md animate-drop-in items-center gap-2.5 rounded-lg bg-[#15171C] px-4 py-3 text-sm font-medium text-white shadow-pop">
            {item.type === 'error' ? <AlertCircle size={18} className="shrink-0 text-[#F0786C]" /> : <CheckCircle2 size={18} className="shrink-0 text-[#CBA054]" />}
            <span>{item.message}</span>
          </div>
        ))}
      </div>
    </UiContext.Provider>
  );
}

export const useUi = () => useContext(UiContext);
