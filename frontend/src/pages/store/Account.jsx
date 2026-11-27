import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, NavLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Camera, Check, ChevronRight, FlaskConical, Heart, LogOut, MapPin, Monitor, Moon, Package, Phone, Settings, ShieldAlert, Sun, User } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useShop } from '../../context/ShopContext';
import { useUi } from '../../context/UiContext';
import { ProductGrid } from '../../components/ProductCard';
import { Avatar, EmptyState, ErrorBox, Field, Logo, PageLoader, StatusBadge } from '../../components/ui';
import { MapPicker } from '../../components/MapPicker';
import { OrderItems } from './Checkout';
import { cx, formatDateTime, formatPrice } from '../../utils/format';
import { closeMiniApp, isTelegram } from '../../telegram/telegram';

// ───────────────────────────── Login / register ─────────────────────────────

export function Login() {
  const { t } = useUi();
  const { customer, loading, loginCustomer, registerCustomer, demoLogin, telegramLogin } = useAuth();
  const { settings } = useShop();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = params.get('next')?.startsWith('/') ? params.get('next') : '/account';

  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ fullName: '', login: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return <PageLoader />;
  if (customer) return <Navigate to={next} replace />;

  const run = async (action) => {
    setError('');
    setBusy(true);
    try {
      await action();
      navigate(next, { replace: true });
    } catch (e) {
      setError(e.code === 'STAFF_ACCOUNT' ? t('login.staffAccount') : errorMessage(e, t('common.loadError')));
      setBusy(false);
    }
  };
  const submit = (e) => {
    e.preventDefault();
    run(() => (mode === 'login' ? loginCustomer(form.login, form.password) : registerCustomer(form)));
  };
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="container-page max-w-md pt-6">
      <div className="text-center">
        <Logo size={52} withText={false} />
        <h1 className="mt-3 text-2xl font-bold">{mode === 'login' ? t('login.title') : t('login.register')}</h1>
        <p className="mt-1 text-sm text-sub">{t('login.subtitle')}</p>
      </div>

      {/* Development / demo authentication — clearly separated from the real login form. */}
      {settings?.demoAuthEnabled && (
        <div className="mt-5 rounded-xl border border-dashed border-gold bg-gold-soft p-4">
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-gold-dark">
            <FlaskConical size={15} /> {t('login.demoBox')}
          </div>
          <p className="mb-3 text-[13px] text-gold-dark">{t('login.demoText')}</p>
          <button type="button" className="btn-gold w-full" disabled={busy} onClick={() => run(demoLogin)}>
            {t('login.demoButton')}
          </button>
          {isTelegram && (
            <button type="button" className="btn-outline mt-2 w-full" disabled={busy} onClick={() => run(telegramLogin)}>
              {t('login.telegram')}
            </button>
          )}
        </div>
      )}

      <form onSubmit={submit} className="card mt-4 space-y-4 p-4 sm:p-5">
        {error && <ErrorBox message={error} />}
        {mode === 'register' && (
          <Field label={t('checkout.name')}>
            <input className="input" value={form.fullName} onChange={set('fullName')} autoComplete="name" required minLength={2} />
          </Field>
        )}
        <Field label={t('login.login')}>
          <input className="input" value={form.login} onChange={set('login')} autoComplete="username" autoCapitalize="none" required minLength={3} />
        </Field>
        <Field label={t('login.password')} hint={mode === 'register' ? t('login.passwordHint') : ''}>
          <input className="input" type="password" value={form.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required />
        </Field>
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {mode === 'login' ? t('login.submit') : t('login.register')}
        </button>
        <button type="button" className="w-full text-center text-sm font-medium text-gold-dark" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
          {mode === 'login' ? t('login.toRegister') : t('login.toLogin')}
        </button>
      </form>
    </div>
  );
}

// ───────────────────────────── Account shell ─────────────────────────────

function AccountShell({ children }) {
  const { t } = useUi();
  const { customer, loading, logoutCustomer, telegramWarning } = useAuth();
  const navigate = useNavigate();
  if (loading) return <PageLoader />;
  if (!customer) return <Navigate to="/login" replace />;

  const tabs = [
    { to: '/account', label: t('account.profile'), icon: User, end: true },
    { to: '/account/orders', label: t('account.orders'), icon: Package },
    { to: '/favorites', label: t('nav.favorites'), icon: Heart },
    { to: '/account/settings', label: t('settings.title'), icon: Settings },
  ];
  const logout = () => {
    logoutCustomer();
    if (isTelegram) closeMiniApp();
    else navigate('/', { replace: true });
  };

  return (
    <div className="container-page pt-5">
      <div className="mb-5 flex items-center gap-3.5">
        <Avatar src={customer.avatar} name={customer.fullName} size={56} className="ring-2 ring-gold/40 ring-offset-2 ring-offset-canvas" />
        <div className="min-w-0">
          <h1 className="truncate font-display text-2xl font-bold">{customer.fullName}</h1>
          <p className="truncate text-[13px] text-sub">{customer.telegramUsername ? `@${customer.telegramUsername}` : customer.login || customer.phone}</p>
        </div>
      </div>
      {customer.telegramId && !customer.telegramVerified && (
        <div className="mb-4 flex gap-2.5 rounded-xl border border-gold/40 bg-gold-soft px-3.5 py-3 text-[13px] text-gold-dark">
          <ShieldAlert size={17} className="mt-0.5 shrink-0" />
          <span>{telegramWarning || t('account.unverified')}</span>
        </div>
      )}
      <div className="lg:grid lg:grid-cols-[230px_1fr] lg:gap-8">
        <nav className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
          {tabs.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => cx('chip lg:!min-h-[44px] lg:!justify-start lg:!rounded-lg lg:!border-0 lg:!px-3', isActive && 'chip-active')}>
              <Icon size={16} /> {label}
            </NavLink>
          ))}
          <button type="button" onClick={logout} className="chip text-danger lg:!min-h-[44px] lg:!justify-start lg:!rounded-lg lg:!border-0 lg:!px-3">
            <LogOut size={16} /> {t('account.logout')}
          </button>
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}

/** Account home: a short overview with shortcuts. Editing lives in Settings. */
export function Profile() {
  const { t } = useUi();
  const { customer } = useAuth();
  const [orders, setOrders] = useState(null);
  useEffect(() => {
    if (!customer) return;
    api
      .get('/orders/my')
      .then(({ data }) => setOrders(data.orders))
      .catch(() => setOrders([]));
  }, [customer]);

  const last = orders?.[0];
  const spent = (orders || []).filter((o) => o.status !== 'CANCELLED').reduce((s, o) => s + o.total, 0);
  const row = (icon, label, value) => (
    <div className="flex items-start gap-3 py-2.5">
      <span className="mt-0.5 text-gold-dark">{icon}</span>
      <div className="min-w-0">
        <div className="text-xs text-sub">{label}</div>
        <div className="text-sm font-semibold">{value || '—'}</div>
      </div>
    </div>
  );

  return (
    <AccountShell>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-4 sm:p-5">
          <div className="mb-1 flex items-center justify-between">
            <h2 className="text-base font-bold">{t('account.personal')}</h2>
            <Link to="/account/settings" className="text-[13px] font-bold text-gold-dark">{t('account.edit')} →</Link>
          </div>
          <div className="divide-y divide-line">
            {row(<User size={16} />, t('checkout.name'), customer?.fullName)}
            {row(<Phone size={16} />, t('checkout.phone'), customer?.phone)}
            {row(<MapPin size={16} />, t('checkout.address'), customer?.address)}
          </div>
        </section>
        <section className="card p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">{t('account.orders')}</h2>
          {!orders ? (
            <PageLoader />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-muted px-3 py-2.5">
                  <div className="text-[11.5px] text-sub">{t('account.ordersCount')}</div>
                  <div className="text-xl font-extrabold">{orders.length}</div>
                </div>
                <div className="rounded-lg bg-muted px-3 py-2.5">
                  <div className="text-[11.5px] text-sub">{t('account.spent')}</div>
                  <div className="text-base font-extrabold leading-7">{formatPrice(spent)}</div>
                </div>
              </div>
              {last ? (
                <Link to={`/account/orders/${last._id}`} className="mt-3 flex items-center gap-3 rounded-lg border border-line p-3 transition hover:border-ink/30">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-sub">{t('account.lastOrder')}</div>
                    <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
                      {last.orderNumber} <StatusBadge status={last.status} label={t(`status.${last.status}`)} />
                    </div>
                  </div>
                  <ChevronRight size={18} className="text-sub" />
                </Link>
              ) : (
                <Link to="/catalog" className="btn-primary mt-3 w-full">{t('cart.toCatalog')}</Link>
              )}
            </>
          )}
        </section>
      </div>
    </AccountShell>
  );
}

// ───────────────────────────── Settings (customer) ─────────────────────────────

export function CustomerSettings() {
  const { t, lang, setLang, storeTheme, setStoreTheme, translationEnabled, toast } = useUi();
  const { customer, applySession } = useAuth();
  const fileInput = useRef(null);
  const [form, setForm] = useState({ fullName: '', phone: '', address: '', location: null });
  const [busy, setBusy] = useState('');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwError, setPwError] = useState('');

  useEffect(() => {
    if (customer) setForm({ fullName: customer.fullName || '', phone: customer.phone || '', address: customer.address || '', location: customer.location || null });
  }, [customer?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const failed = (e) => toast(errorMessage(e, t('common.loadError')), 'error');
  const save = async (patch, key, message) => {
    setBusy(key);
    try {
      const { data } = await api.put('/auth/profile', patch);
      applySession('customer', data);
      toast(message || t('account.saved'));
    } catch (e) {
      failed(e);
    } finally {
      setBusy('');
    }
  };
  const uploadAvatar = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setBusy('avatar');
    try {
      const body = new FormData();
      body.append('avatar', file);
      const { data } = await api.post('/auth/avatar', body);
      applySession('customer', data);
      toast(t('settings.avatarSaved'));
    } catch (err) {
      failed(err);
    } finally {
      setBusy('');
    }
  };
  const removeAvatar = async () => {
    try {
      const { data } = await api.delete('/auth/avatar');
      applySession('customer', data);
    } catch (err) {
      failed(err);
    }
  };
  const changePassword = async (e) => {
    e.preventDefault();
    setPwError('');
    if (pw.newPassword !== pw.confirm) return setPwError(t('settings.pwMismatch'));
    if (pw.newPassword.length < 8 || !/[A-Za-z]/.test(pw.newPassword) || !/\d/.test(pw.newPassword)) return setPwError(t('login.passwordHint'));
    setBusy('password');
    try {
      const { data } = await api.put('/auth/password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      applySession('customer', data);
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      toast(t('settings.pwChanged'));
    } catch (err) {
      setPwError(err.response?.status === 400 ? t('settings.pwWrong') : errorMessage(err));
    } finally {
      setBusy('');
    }
    return undefined;
  };

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const option = (active) =>
    cx('flex min-h-[72px] flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border-2 px-2 py-3 text-[13px] font-bold transition duration-200 active:scale-[.97]', active ? 'border-gold bg-gold-soft text-gold-dark' : 'border-line bg-surface text-ink/75 hover:border-ink/30');
  const languages = [
    ['uz', "O'zbekcha"],
    ['ru', 'Русский'],
    ['en', 'English'],
  ];
  const themes = [
    ['light', Sun, t('settings.themeLight')],
    ['dark', Moon, t('settings.themeDark')],
    ['system', Monitor, t('settings.themeSystem')],
  ];

  return (
    <AccountShell>
      <div className="grid gap-4 xl:grid-cols-2">
        <section className="card p-4 sm:p-5">
          <h2 className="mb-4 text-base font-bold">{t('account.personal')}</h2>
          <div className="mb-5 flex items-center gap-4">
            <div className="relative">
              <Avatar src={customer?.avatar} name={customer?.fullName || ''} size={84} className="ring-2 ring-gold/40 ring-offset-2 ring-offset-surface" />
              <button type="button" onClick={() => fileInput.current.click()} disabled={busy === 'avatar'} aria-label={t('settings.avatar')} className="absolute -bottom-1 -right-1 grid h-9 w-9 place-items-center rounded-full bg-primary text-on-primary shadow-card transition hover:scale-110 active:scale-95">
                <Camera size={16} />
              </button>
              <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={uploadAvatar} />
            </div>
            <div className="text-sm">
              <div className="font-bold">{t('settings.avatar')}</div>
              <div className="mt-1 flex gap-3 text-[13px] font-bold">
                <button type="button" className="text-gold-dark" onClick={() => fileInput.current.click()}>{busy === 'avatar' ? t('settings.uploading') : t('settings.upload')}</button>
                {customer?.avatar && <button type="button" className="text-danger" onClick={removeAvatar}>{t('cart.remove')}</button>}
              </div>
              <div className="mt-1 text-[11px] text-sub">JPG, PNG, WEBP · 5 MB</div>
            </div>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); save({ fullName: form.fullName, phone: form.phone }, 'profile'); }} className="space-y-4">
            <Field label={t('checkout.name')}>
              <input className="input" value={form.fullName} onChange={set('fullName')} required minLength={2} maxLength={80} autoComplete="name" />
            </Field>
            <Field label={t('checkout.phone')}>
              <input className="input" type="tel" value={form.phone} onChange={set('phone')} placeholder="+998 90 123 45 67" maxLength={20} autoComplete="tel" />
            </Field>
            <button type="submit" className="btn-primary" disabled={busy === 'profile'}>{t('common.save')}</button>
          </form>
        </section>

        <div className="space-y-4">
          <section className="card p-4 sm:p-5">
            <h2 className="mb-3 text-base font-bold">{t('settings.language')}</h2>
            <div className="flex gap-2.5">
              {languages.map(([key, label]) => {
                const unavailable = key === 'ru' && !translationEnabled;
                return (
                  <button key={key} type="button" disabled={unavailable} className={cx(option(lang === key), unavailable && 'cursor-not-allowed opacity-45')} onClick={() => lang !== key && setLang(key)}>
                    <span className="text-[11px] uppercase tracking-widest opacity-70">{key}</span>
                    <span className="flex items-center gap-1">{label}{lang === key && <Check size={14} />}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-sub">{translationEnabled ? t('settings.langAuto') : t('settings.langNoKey')}</p>
          </section>
          <section className="card p-4 sm:p-5">
            <h2 className="mb-3 text-base font-bold">{t('settings.theme')}</h2>
            <div className="flex gap-2.5">
              {themes.map(([key, Icon, label]) => (
                <button key={key} type="button" className={option(storeTheme === key)} onClick={() => storeTheme !== key && setStoreTheme(key)}>
                  <Icon size={20} />
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-sub">{t('settings.themeHint')}</p>
          </section>
        </div>

        <section className="card p-4 sm:p-5 xl:col-span-2">
          <h2 className="mb-1 text-base font-bold">{t('settings.delivery')}</h2>
          <p className="mb-4 text-[13px] text-sub">{t('settings.deliveryHint')}</p>
          <form onSubmit={(e) => { e.preventDefault(); save({ address: form.address, location: form.location }, 'address'); }} className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <MapPicker value={form.location} onChange={(location) => setForm((f) => ({ ...f, location }))} onAddress={(address) => setForm((f) => ({ ...f, address }))} t={t} lang={lang} height={300} />
            <div className="space-y-4">
              <Field label={t('checkout.address')} hint={t('checkout.addressHint')}>
                <textarea className="input min-h-[120px]" value={form.address} onChange={set('address')} maxLength={300} />
              </Field>
              <button type="submit" className="btn-primary w-full" disabled={busy === 'address'}>{t('settings.saveAddress')}</button>
            </div>
          </form>
        </section>

        {customer?.login && (
          <section className="card p-4 sm:p-5 xl:col-span-2">
            <h2 className="mb-4 text-base font-bold">{t('settings.password')}</h2>
            <form onSubmit={changePassword} className="grid gap-4 sm:grid-cols-3">
              {pwError && <div className="sm:col-span-3"><ErrorBox message={pwError} /></div>}
              <Field label={t('settings.pwCurrent')}>
                <input className="input" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required />
              </Field>
              <Field label={t('settings.pwNew')} hint={t('login.passwordHint')}>
                <input className="input" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required />
              </Field>
              <Field label={t('settings.pwRepeat')}>
                <input className="input" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required />
              </Field>
              <div className="sm:col-span-3">
                <button type="submit" className="btn-primary" disabled={busy === 'password'}>{t('settings.password')}</button>
              </div>
            </form>
          </section>
        )}
      </div>
    </AccountShell>
  );
}

export function Orders() {
  const { t } = useUi();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api
      .get('/orders/my')
      .then(({ data }) => setOrders(data.orders))
      .catch((e) => setError(errorMessage(e, t('common.loadError'))));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AccountShell>
      {error && <ErrorBox message={error} />}
      {!orders && !error && <PageLoader />}
      {orders?.length === 0 && (
        <EmptyState icon={Package} title={t('orders.empty')} text={t('orders.emptyText')} action={<Link to="/catalog" className="btn-primary">{t('cart.toCatalog')}</Link>} />
      )}
      <ul className="space-y-3">
        {orders?.map((o) => (
          <li key={o._id}>
            <Link to={`/account/orders/${o._id}`} className="card flex items-center gap-3 p-4 transition hover:border-ink/30">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{o.orderNumber}</span>
                  <StatusBadge status={o.status} label={t(`status.${o.status}`)} />
                </div>
                <div className="mt-1 truncate text-[13px] text-sub">
                  {formatDateTime(o.createdAt)} · {o.items.reduce((s, i) => s + i.quantity, 0)} {t('common.pcs')}
                </div>
              </div>
              <span className="shrink-0 font-bold">{formatPrice(o.total)}</span>
              <ChevronRight size={18} className="shrink-0 text-sub" />
            </Link>
          </li>
        ))}
      </ul>
    </AccountShell>
  );
}

export function OrderDetails() {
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

  return (
    <AccountShell>
      <Link to="/account/orders" className="mb-3 inline-block text-[13px] font-medium text-gold-dark">← {t('account.orders')}</Link>
      {error && <ErrorBox message={error} />}
      {!order && !error && <PageLoader />}
      {order && (
        <div className="max-w-2xl space-y-3">
          <div className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">{order.orderNumber}</h2>
              <StatusBadge status={order.status} label={t(`status.${order.status}`)} />
            </div>
            <p className="mt-1 text-[13px] text-sub">{formatDateTime(order.createdAt)}</p>
            {order.status === 'CANCELLED' && order.cancelReason && (
              <p className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger">{t('order.cancelReason')}: {order.cancelReason}</p>
            )}
            <ol className="mt-4 space-y-2.5 border-l-2 border-line pl-4">
              {order.statusHistory.map((h) => (
                <li key={h.status + h.at} className="relative text-[13px]">
                  <span className="absolute -left-[22px] top-1 h-2.5 w-2.5 rounded-full bg-gold" />
                  <span className="font-medium">{t(`status.${h.status}`)}</span>
                  <span className="ml-2 text-sub">{formatDateTime(h.at)}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="card p-4 sm:p-5">
            <OrderItems order={order} t={t} />
          </div>
          <div className="card space-y-1.5 p-4 text-sm sm:p-5">
            <div><span className="text-sub">{t('checkout.name')}: </span>{order.customerInfo.name}</div>
            <div><span className="text-sub">{t('checkout.phone')}: </span>{order.customerInfo.phone}</div>
            <div><span className="text-sub">{t('checkout.address')}: </span>{order.customerInfo.address}</div>
            {order.customerInfo.notes && <div><span className="text-sub">{t('checkout.notes')}: </span>{order.customerInfo.notes}</div>}
          </div>
        </div>
      )}
    </AccountShell>
  );
}

// ───────────────────────────── Favorites (works for guests too) ─────────────────────────────

export function Favorites() {
  const { t } = useUi();
  const { favorites } = useShop();
  const [products, setProducts] = useState(null);
  const ids = favorites.join(',');

  useEffect(() => {
    if (!ids) return setProducts([]);
    api
      .get('/products', { params: { ids, limit: 60 } })
      .then(({ data }) => setProducts(data.items))
      .catch(() => setProducts([]));
    return undefined;
  }, [ids]);

  return (
    <div className="container-page pt-4">
      <h1 className="mb-4 text-xl font-bold sm:text-2xl">
        {t('nav.favorites')} {products?.length > 0 && <span className="font-normal text-sub">({products.length})</span>}
      </h1>
      {!products ? (
        <PageLoader />
      ) : products.length === 0 ? (
        <EmptyState icon={Heart} title={t('fav.empty')} text={t('fav.emptyText')} action={<Link to="/catalog" className="btn-primary">{t('cart.toCatalog')}</Link>} />
      ) : (
        <ProductGrid products={products} />
      )}
    </div>
  );
}

export function NotFound() {
  const { t } = useUi();
  return (
    <EmptyState icon={ShieldAlert} title="404" text={t('common.notFound')} action={<Link to="/" className="btn-primary">{t('nav.home')}</Link>} />
  );
}
