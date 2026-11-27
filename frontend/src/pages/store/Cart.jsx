import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingCart, Trash2, AlertTriangle } from 'lucide-react';
import api from '../../services/api';
import { cartKey, useShop } from '../../context/ShopContext';
import { useUi } from '../../context/UiContext';
import { EmptyState, QuantityStepper } from '../../components/ui';
import { formatPrice, imageUrl } from '../../utils/format';
import { useTelegramMainButton } from '../../telegram/hooks';
import { mainButton } from '../../telegram/telegram';

export function OrderSummary({ totals, t, children }) {
  return (
    <div className="rounded-xl bg-muted p-4 text-sm sm:p-5">
      <div className="flex justify-between py-1">
        <span className="text-sub">{t('cart.items', { n: totals.count })}</span>
        <span>{formatPrice(totals.subtotal)}</span>
      </div>
      {totals.discount > 0 && (
        <div className="flex justify-between py-1">
          <span className="text-sub">{t('cart.discount')}</span>
          <span className="text-danger">−{formatPrice(totals.discount)}</span>
        </div>
      )}
      <div className="flex justify-between py-1">
        <span className="text-sub">{t('cart.delivery')}</span>
        <span>{t('cart.deliveryFree')}</span>
      </div>
      <div className="mt-2 flex items-baseline justify-between border-t border-line pt-3">
        <span className="font-semibold">{t('cart.total')}</span>
        <span className="text-xl font-bold">{formatPrice(totals.total)}</span>
      </div>
      {children}
    </div>
  );
}

export default function Cart() {
  const { t } = useUi();
  const navigate = useNavigate();
  const { cart, totals, updateCartItem, removeFromCart, replaceCart } = useShop();
  const [products, setProducts] = useState({});
  const [checked, setChecked] = useState(false);

  // Refresh prices and stock from the server so the cart never shows stale data.
  const ids = [...new Set(cart.map((i) => i.productId))].join(',');
  useEffect(() => {
    if (!ids) {
      setChecked(true);
      return;
    }
    api
      .get('/products', { params: { ids, limit: 60 } })
      .then(({ data }) => {
        const map = Object.fromEntries(data.items.map((p) => [p._id, p]));
        setProducts(map);
        replaceCart(
          cart.map((line) => {
            const p = map[line.productId];
            if (!p) return { ...line, unavailable: true, maxStock: 0 };
            const stock = p.variants.find((v) => v.size === line.size && v.color === line.color)?.stock ?? 0;
            const colorIndex = Math.max(0, p.colors.findIndex((c) => c.name === line.color));
            return {
              ...line,
              name: p.name,
              slug: p.slug,
              price: p.price,
              oldPrice: p.oldPrice || 0,
              image: p.images[colorIndex] || p.images[0] || '',
              maxStock: stock,
              unavailable: stock <= 0,
              quantity: stock > 0 ? Math.min(line.quantity, stock) : line.quantity,
            };
          })
        );
      })
      .catch(() => {})
      .finally(() => setChecked(true));
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps

  const blocked = cart.some((i) => i.unavailable);
  const canCheckout = cart.length > 0 && !blocked && checked;
  const goCheckout = () => canCheckout && navigate('/checkout');

  useTelegramMainButton({ text: `${t('cart.checkout')} · ${formatPrice(totals.total)}`, onClick: goCheckout, visible: cart.length > 0, disabled: !canCheckout });

  if (cart.length === 0) {
    return (
      <EmptyState
        icon={ShoppingCart}
        title={t('cart.empty')}
        text={t('cart.emptyText')}
        action={
          <Link to="/catalog" className="btn-primary">
            {t('cart.toCatalog')}
          </Link>
        }
      />
    );
  }

  const changeVariant = (line, patch) => {
    const p = products[line.productId];
    const next = { ...line, ...patch };
    const stock = p?.variants.find((v) => v.size === next.size && v.color === next.color)?.stock ?? 0;
    const colorIndex = p ? Math.max(0, p.colors.findIndex((c) => c.name === next.color)) : 0;
    updateCartItem(cartKey(line), { ...patch, maxStock: stock, unavailable: stock <= 0, image: p?.images[colorIndex] || line.image, quantity: Math.max(1, Math.min(line.quantity, stock || 1)) });
  };

  return (
    <div className="container-page pt-4">
      <h1 className="mb-4 text-xl font-bold sm:text-2xl">
        {t('nav.cart')} <span className="font-normal text-sub">({totals.count})</span>
      </h1>
      <div className="lg:grid lg:grid-cols-[1fr_360px] lg:items-start lg:gap-8">
        <ul className="divide-y divide-line">
          {cart.map((line) => {
            const key = cartKey(line);
            const p = products[line.productId];
            return (
              <li key={key} className="flex gap-3 py-4 first:pt-0 sm:gap-4">
                <Link to={`/product/${line.slug}`} className="w-[84px] shrink-0 sm:w-[104px]">
                  <img src={imageUrl(line.image)} alt={line.name} className="aspect-[3/4] w-full rounded-xl bg-photo object-cover" />
                </Link>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/product/${line.slug}`} className="line-clamp-2 text-sm font-medium leading-snug">
                      {line.name}
                    </Link>
                    <button type="button" onClick={() => removeFromCart(key)} aria-label={t('cart.remove')} className="-mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-sub hover:bg-muted hover:text-danger">
                      <Trash2 size={17} />
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-2">
                    {p && p.sizes.length > 1 ? (
                      <select value={line.size} onChange={(e) => changeVariant(line, { size: e.target.value })} aria-label={t('product.size')} className="rounded-lg border border-line bg-surface px-2 py-1.5 !text-[13px]">
                        {p.sizes.map((s) => (
                          <option key={s} value={s}>
                            {t('product.size')}: {s}
                          </option>
                        ))}
                      </select>
                    ) : (
                      line.size !== 'Standart' && <span className="rounded-lg bg-muted px-2 py-1.5 text-[13px]">{line.size}</span>
                    )}
                    {p && p.colors.length > 1 ? (
                      <select value={line.color} onChange={(e) => changeVariant(line, { color: e.target.value })} aria-label={t('product.color')} className="rounded-lg border border-line bg-surface px-2 py-1.5 !text-[13px]">
                        {p.colors.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="rounded-lg bg-muted px-2 py-1.5 text-[13px]">{line.color}</span>
                    )}
                  </div>

                  {line.unavailable && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-danger">
                      <AlertTriangle size={14} /> {t('cart.unavailable')}
                    </p>
                  )}

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <QuantityStepper size="sm" value={line.quantity} max={Math.max(1, Math.min(20, line.maxStock ?? 20))} onChange={(q) => updateCartItem(key, { quantity: q })} />
                    <div className="text-right">
                      <div className="text-[15px] font-bold">{formatPrice(line.price * line.quantity)}</div>
                      {line.oldPrice > line.price && <div className="text-[11px] text-sub line-through">{formatPrice(line.oldPrice * line.quantity)}</div>}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="mt-2 lg:sticky lg:top-40 lg:mt-0">
          <OrderSummary totals={totals} t={t}>
            {!mainButton.available && (
              <button type="button" className="btn-primary mt-4 w-full" disabled={!canCheckout} onClick={goCheckout}>
                {t('cart.checkout')}
              </button>
            )}
            {blocked && <p className="mt-3 text-xs text-danger">{t('cart.fixFirst')}</p>}
          </OrderSummary>
        </div>
      </div>
    </div>
  );
}
