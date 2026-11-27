/**
 * Thin wrapper around the Telegram Web App SDK (window.Telegram.WebApp).
 *
 * Inside Telegram  -> real SDK object, `isTelegram` is true.
 * Normal browser   -> the SDK script still loads but has no initData, so the app
 *                     runs in its browser development fallback (regular header,
 *                     in-page buttons, demo/login-password authentication).
 *
 * SECURITY: `initDataUnsafe.user` is only used for display (greeting, form prefill).
 * It is NOT an identity. The raw `initData` string is sent to the backend, which must
 * validate its HMAC signature with the bot token before trusting it.
 */
const webApp = typeof window !== 'undefined' ? window.Telegram?.WebApp : null;

export const tg = webApp || null;
export const isTelegram = Boolean(webApp && webApp.initData);

const supports = (version) => {
  try {
    return Boolean(webApp?.isVersionAtLeast?.(version));
  } catch (_) {
    return false;
  }
};

const safe = (fn) => {
  try {
    return fn();
  } catch (_) {
    return undefined;
  }
};

export const getInitData = () => (isTelegram ? webApp.initData : '');
export const getTelegramUser = () => (isTelegram ? webApp.initDataUnsafe?.user || null : null);
export const getColorScheme = () => (isTelegram ? webApp.colorScheme || 'light' : 'light');

/**
 * Applies the colour theme by toggling <html class="dark">.
 *   'telegram' — storefront: follow Telegram's colour scheme (light in a normal browser;
 *                add ?theme=dark to a store URL to preview the dark palette)
 *   'light' | 'dark' | 'system' — dashboards: the staff member's own setting
 */
export function applyTheme(mode = 'telegram') {
  document.documentElement.dataset.themeMode = mode;
  let dark;
  if (mode === 'light') dark = false;
  else if (mode === 'dark') dark = true;
  else if (mode === 'system') dark = isTelegram ? getColorScheme() === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  else dark = getColorScheme() === 'dark' || (!isTelegram && new URLSearchParams(window.location.search).get('theme') === 'dark');

  document.documentElement.classList.toggle('dark', dark);
  const color = dark ? '#0E1014' : '#F7F4EE';
  if (isTelegram) {
    if (supports('6.1')) {
      safe(() => webApp.setHeaderColor(color));
      safe(() => webApp.setBackgroundColor(color));
    }
    if (supports('7.10')) safe(() => webApp.setBottomBarColor(color));
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  return dark;
}

const reapply = () => applyTheme(document.documentElement.dataset.themeMode || 'telegram');

/** Call once on startup. */
export function initTelegram() {
  // "System" theme follows the OS setting live.
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', reapply);
  applyTheme();
  if (!isTelegram) return;
  safe(() => webApp.ready());
  safe(() => webApp.expand()); // use the full available height
  if (supports('7.7')) safe(() => webApp.disableVerticalSwipes()); // scrolling a list must not close the app
  safe(() => webApp.onEvent('themeChanged', reapply));
}

export const haptic = {
  tap: () => supports('6.1') && safe(() => webApp.HapticFeedback.impactOccurred('light')),
  success: () => supports('6.1') && safe(() => webApp.HapticFeedback.notificationOccurred('success')),
  error: () => supports('6.1') && safe(() => webApp.HapticFeedback.notificationOccurred('error')),
};

export const closeMiniApp = () => isTelegram && safe(() => webApp.close());

export const backButton = {
  show(handler) {
    if (!isTelegram || !supports('6.1')) return () => {};
    safe(() => webApp.BackButton.onClick(handler));
    safe(() => webApp.BackButton.show());
    return () => {
      safe(() => webApp.BackButton.offClick(handler));
      safe(() => webApp.BackButton.hide());
    };
  },
};

export const mainButton = {
  available: isTelegram,
  show({ text, onClick, disabled = false, loading = false }) {
    if (!isTelegram) return () => {};
    const button = webApp.MainButton;
    safe(() => button.setParams({ text, color: '#D6A64A', text_color: '#171717', is_active: !disabled, is_visible: true }));
    safe(() => (loading ? button.showProgress(false) : button.hideProgress()));
    safe(() => button.onClick(onClick));
    return () => {
      safe(() => button.offClick(onClick));
      safe(() => button.hideProgress());
      safe(() => button.hide());
    };
  },
};
