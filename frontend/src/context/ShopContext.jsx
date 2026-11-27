import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import api, { TOKEN_KEYS, authHeader } from '../services/api';
import { storage } from '../utils/storage';
import { useAuth } from './AuthContext';

const ShopContext = createContext(null);

const CART_KEY = 'gm_cart';
const FAV_KEY = 'gm_favorites';
const RECENT_KEY = 'gm_recent';
const MAX_QTY = 20;

export const cartKey = (item) => `${item.productId}|${item.size}|${item.color}`;

/** Cart (localStorage), favorites (localStorage + account sync), recently viewed and store settings. */
export function ShopProvider({ children }) {
  const { customer } = useAuth();
  const [cart, setCart] = useState(() => storage.getJSON(CART_KEY, []));
  const [favorites, setFavorites] = useState(() => storage.getJSON(FAV_KEY, []));
  const [recent, setRecent] = useState(() => storage.getJSON(RECENT_KEY, []));
  const [settings, setSettings] = useState(null);
  const [categories, setCategories] = useState([]);

  useEffect(() => storage.setJSON(CART_KEY, cart), [cart]);
  useEffect(() => storage.setJSON(FAV_KEY, favorites), [favorites]);
  useEffect(() => storage.setJSON(RECENT_KEY, recent), [recent]);

  useEffect(() => {
    api.get('/settings').then(({ data }) => setSettings(data.settings)).catch(() => {});
    api.get('/categories').then(({ data }) => setCategories(data.categories)).catch(() => {});
  }, []);

  // When a customer signs in, guest favorites are merged into the account.
  const customerId = customer?.id;
  const favRef = useRef(favorites);
  favRef.current = favorites;
  useEffect(() => {
    if (!customerId) return;
    api
      // Always sent with the CUSTOMER session, even while a dashboard page is open.
      .put('/favorites/sync', { ids: favRef.current }, authHeader(storage.get(TOKEN_KEYS.customer)))
      .then(({ data }) => setFavorites(data.ids))
      .catch(() => {});
  }, [customerId]);

  // ── Cart
  const addToCart = useCallback((product, { size, color, quantity = 1, maxStock = MAX_QTY }) => {
    const colorIndex = Math.max(0, product.colors.findIndex((c) => c.name === color));
    const line = {
      productId: product._id,
      slug: product.slug,
      name: product.name,
      image: product.images[colorIndex] || product.images[0] || '',
      price: product.price,
      oldPrice: product.oldPrice || 0,
      size,
      color,
      quantity,
      maxStock,
    };
    setCart((items) => {
      const key = cartKey(line);
      const limit = Math.min(maxStock, MAX_QTY);
      const existing = items.find((i) => cartKey(i) === key);
      if (existing) return items.map((i) => (cartKey(i) === key ? { ...line, quantity: Math.min(limit, i.quantity + quantity) } : i));
      return [...items, { ...line, quantity: Math.min(limit, quantity) }];
    });
  }, []);

  /** Updates one line; if size/colour changes onto an existing line the two are merged. */
  const updateCartItem = useCallback((key, patch) => {
    setCart((items) => {
      const current = items.find((i) => cartKey(i) === key);
      if (!current) return items;
      const next = { ...current, ...patch };
      next.quantity = Math.max(1, Math.min(next.quantity, Math.min(next.maxStock ?? MAX_QTY, MAX_QTY)));
      const nextKey = cartKey(next);
      if (nextKey !== key && items.some((i) => cartKey(i) === nextKey)) {
        return items
          .filter((i) => cartKey(i) !== key)
          .map((i) => (cartKey(i) === nextKey ? { ...next, quantity: Math.min(i.quantity + next.quantity, Math.min(next.maxStock ?? MAX_QTY, MAX_QTY)) } : i));
      }
      return items.map((i) => (cartKey(i) === key ? next : i));
    });
  }, []);

  const removeFromCart = useCallback((key) => setCart((items) => items.filter((i) => cartKey(i) !== key)), []);
  const clearCart = useCallback(() => setCart([]), []);
  const replaceCart = useCallback((items) => setCart(items), []);

  const totals = useMemo(() => {
    const subtotal = cart.reduce((s, i) => s + Math.max(i.price, i.oldPrice || 0) * i.quantity, 0);
    const total = cart.reduce((s, i) => s + i.price * i.quantity, 0);
    return { subtotal, total, discount: subtotal - total, count: cart.reduce((s, i) => s + i.quantity, 0) };
  }, [cart]);

  // ── Favorites
  const toggleFavorite = useCallback(
    (productId) => {
      setFavorites((ids) => (ids.includes(productId) ? ids.filter((id) => id !== productId) : [...ids, productId]));
      if (customerId) api.post(`/favorites/${productId}/toggle`, null, authHeader(storage.get(TOKEN_KEYS.customer))).catch(() => {});
    },
    [customerId]
  );
  const isFavorite = useCallback((productId) => favorites.includes(productId), [favorites]);

  const addRecent = useCallback((productId) => setRecent((ids) => [productId, ...ids.filter((id) => id !== productId)].slice(0, 12)), []);

  const value = useMemo(
    () => ({ cart, totals, addToCart, updateCartItem, removeFromCart, clearCart, replaceCart, favorites, toggleFavorite, isFavorite, recent, addRecent, settings, categories }),
    [cart, totals, addToCart, updateCartItem, removeFromCart, clearCart, replaceCart, favorites, toggleFavorite, isFavorite, recent, addRecent, settings, categories]
  );
  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export const useShop = () => useContext(ShopContext);
