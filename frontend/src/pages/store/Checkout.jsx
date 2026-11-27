import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Info } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import { useUi } from '../../context/UiContext';
import { ErrorBox, Field, PageLoader, StatusBadge } from '../../components/ui';
import { MapPicker } from '../../components/MapPicker';
import { OrderSummary } from './Cart';
import { formatDateTime, formatPrice, imageUrl } from '../../utils/format';
import { useTelegramMainButton } from '../../telegram/hooks';
import { getTelegramUser, haptic, mainButton } from '../../telegram/telegram';

export default function Checkout() {
  const { t } = useUi();
  const navigate = useNavigate();
  const { customer, loading } = useAuth();
  const { cart, totals, clearCart } = useShop();
  const tgUser = getTelegramUser();

  const [form, setForm] = useState({ name: '', phone: '+998', address: '', notes: '', location: null });
  const { lang } = useUi();
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!customer) return;
    setForm((f) => ({
      ...f,
      name: f.name || customer.fullName || [tgUser?.first_name, tgUser?.last_name].filter(Boolean).join(' '),
      phone: f.phone !== '+998' ? f.phone : customer.phone || '+998',
      address: f.address || customer.address || '',
      location: f.location || customer.location || null,
    }));
  }, [customer]); // eslint-disable-line react-hooks/exhaustive-deps

  const validate = () => {
    const next = {};
    if (form.name.trim().length < 2) next.name = t('checkout.errName');
    if (!/^\+?\d{9,15}$/.test(form.phone.replace(/[^\d+]/g, ''))) next.phone = t('checkout.errPhone');
    if (form.address.trim().length < 5) next.address = t('checkout.errAddress');
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async (e) => {
    e?.preventDefault();
    if (submitting) return;
    setError('');
    if (!validate()) {
      haptic.error();
      return;
    }
    setSubmitting(true);
    try {
      const { data } = await api.post('/orders', {
        customer: form,
        items: cart.map((i) => ({ productId: i.productId, size: i.size, color: i.color, quantity: i.quantity })),
      });
      haptic.success();
      clearCart();
      navigate(`/order-success/${data.order._id}`, { replace: true });
    } catch (err) {
      haptic.error();
      if (err.response?.status === 400 && err.response.data?.details) setErrors(err.response.data.details);
      setError(errorMessage(err, t('common.loadError')));
      setSubmitting(false);
    }
  };

  useTelegramMainButton({ text: `${t('checkout.submit')} · ${formatPrice(totals.total)}`, onClick: submit, visible: Boolean(customer) && cart.length > 0, loading: submitting, disabled: submitting });

  if (loading) return <PageLoader />;
  if (!customer) return <Navigate to="/login?next=/checkout" replace />;
  // While an order is being submitted the cart is cleared on purpose — do not bounce back to /cart.
  if (cart.length === 0 && !submitting) return <Navigate to="/cart" replace />;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="container-page pt-4">
      <h1 className="mb-4 text-xl font-bold sm:text-2xl">{t('checkout.title')}</h1>
      <form onSubmit={submit} noValidate className="lg:grid lg:grid-cols-[1fr_360px] lg:items-start lg:gap-8">
        <div className="space-y-4">
          <div className="flex gap-2.5 rounded-xl border border-gold/40 bg-gold-soft px-3.5 py-3 text-[13px] text-gold-dark">
            <Info size={17} className="mt-0.5 shrink-0" />
            <span>{t('checkout.demoNote')}</span>
          </div>
          {error && <ErrorBox message={error} />}
          <div className="card space-y-4 p-4 sm:p-5">
            <Field label={t('checkout.name')} error={errors.name}>
              <input className="input" value={form.name} onChange={set('name')} autoComplete="name" maxLength={80} />
            </Field>
            <Field label={t('checkout.phone')} error={errors.phone}>
              <input className="input" value={form.phone} onChange={set('phone')} type="tel" inputMode="tel" autoComplete="tel" placeholder="+998 90 123 45 67" maxLength={20} />
            </Field>
            <Field label={t('checkout.address')} error={errors.address}>
              <textarea className="input min-h-[84px] resize-y" value={form.address} onChange={set('address')} autoComplete="street-address" maxLength={300} placeholder={t('checkout.addressHint')} />
            </Field>
            <div>
              <span className="label">{t('map.title')}</span>
              <MapPicker value={form.location} onChange={(location) => setForm((f) => ({ ...f, location }))} onAddress={(address) => setForm((f) => ({ ...f, address }))} t={t} lang={lang} />
            </div>
            <Field label={t('checkout.notes')}>
              <textarea className="input min-h-[64px] resize-y" value={form.notes} onChange={set('notes')} maxLength={500} />
            </Field>
          </div>

          <div className="card p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-semibold">{t('checkout.yourOrder')}</h2>
            <ul className="space-y-3">
              {cart.map((i) => (
                <li key={`${i.productId}${i.size}${i.color}`} className="flex items-center gap-3 text-sm">
                  <img src={imageUrl(i.image)} alt="" className="h-14 w-11 rounded-lg bg-photo object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{i.name}</div>
                    <div className="text-xs text-sub">
                      {i.size} · {i.color} · {i.quantity} {t('common.pcs')}
                    </div>
                  </div>
                  <span className="shrink-0 font-semibold">{formatPrice(i.price * i.quantity)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-4 lg:sticky lg:top-40 lg:mt-0">
          <OrderSummary totals={totals} t={t}>
            <p className="mt-3 text-xs text-sub">{t('checkout.payment')}</p>
            {!mainButton.available && (
              <button type="submit" className="btn-gold mt-4 w-full" disabled={submitting}>
                {submitting ? t('common.sending') : t('checkout.submit')}
              </button>
            )}
          </OrderSummary>
        </div>
      </form>
    </div>
  );
}

export function OrderItems({ order, t }) {
  return (
    <ul className="divide-y divide-line">
      {order.items.map((i) => (
        <li key={`${i.product}${i.size}${i.color}`} className="flex items-center gap-3 py-3 text-sm">
          <img src={imageUrl(i.image)} alt="" className="h-16 w-12 rounded-lg bg-photo object-cover" />
          <div className="min-w-0 flex-1">
            <div className="line-clamp-2">{i.name}</div>
            <div className="mt-0.5 text-xs text-sub">
              {i.size} · {i.color} · {i.quantity} × {formatPrice(i.price)}
            </div>
          </div>
          <span className="shrink-0 font-semibold">{formatPrice(i.lineTotal)}</span>
        </li>
      ))}
      <li className="space-y-1 pt-3 text-sm">
        {order.discount > 0 && (
          <div className="flex justify-between text-sub">
            <span>{t('cart.discount')}</span>
            <span>−{formatPrice(order.discount)}</span>
          </div>
        )}
        <div className="flex justify-between text-base font-bold">
          <span>{t('cart.total')}</span>
          <span>{formatPrice(order.total)}</span>
        </div>
      </li>
    </ul>
  );
}

export function OrderSuccess() {
  const { id } = useParams();
  const { t } = useUi();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/orders/my/${id}`)
      .then(({ data }) => setOrder(data.order))
      .catch((e) => setError(errorMessage(e, t('common.loadError'))));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <div className="container-page pt-6"><ErrorBox message={error} /></div>;
  if (!order) return <PageLoader />;

  return (
    <div className="container-page max-w-2xl pt-6">
      <div className="text-center">
        <CheckCircle2 size={56} strokeWidth={1.5} className="mx-auto text-ok" />
        <h1 className="mt-3 text-2xl font-bold">{t('success.title')}</h1>
        <p className="mt-1.5 text-sm text-sub">{t('success.text')}</p>
        <div className="mt-4 inline-flex items-center gap-3 rounded-xl bg-muted px-5 py-3">
          <span className="text-sm text-sub">{t('order.number')}</span>
          <span className="text-lg font-bold tracking-wide">{order.orderNumber}</span>
        </div>
      </div>

      <div className="card mt-6 p-4 sm:p-5">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[13px] text-sub">{formatDateTime(order.createdAt)}</span>
          <StatusBadge status={order.status} label={t(`status.${order.status}`)} />
        </div>
        <OrderItems order={order} t={t} />
      </div>
      <div className="card mt-3 space-y-1.5 p-4 text-sm sm:p-5">
        <div><span className="text-sub">{t('checkout.name')}: </span>{order.customerInfo.name}</div>
        <div><span className="text-sub">{t('checkout.phone')}: </span>{order.customerInfo.phone}</div>
        <div><span className="text-sub">{t('checkout.address')}: </span>{order.customerInfo.address}</div>
        {order.customerInfo.notes && <div><span className="text-sub">{t('checkout.notes')}: </span>{order.customerInfo.notes}</div>}
      </div>
      <p className="mt-3 text-center text-xs text-sub">{t('success.demo')}</p>

      <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
        <Link to="/account/orders" className="btn-outline">{t('success.myOrders')}</Link>
        <Link to="/catalog" className="btn-primary">{t('success.continue')}</Link>
      </div>
    </div>
  );
}
