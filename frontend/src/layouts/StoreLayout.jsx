import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Clock, Facebook, Heart, Home, Instagram, LayoutGrid, MapPin, Phone, Search, Send, ShieldCheck, ShoppingBag, User, X } from 'lucide-react';
import api from '../services/api';
import { Avatar, Logo, Rating, Spinner, useOverlay } from '../components/ui';
import { ProductLink } from '../components/ProductCard';
import { useShop } from '../context/ShopContext';
import { useAuth } from '../context/AuthContext';
import { useUi } from '../context/UiContext';
import { useDebounced } from '../hooks/useFetch';
import { useTelegramBackButton } from '../telegram/hooks';
import { applyTheme, isTelegram } from '../telegram/telegram';
import { cx, formatPrice, imageUrl } from '../utils/format';

function CountBadge({ count }) {
  if (!count) return null;
  return (
    <span key={count} className="absolute -right-1 -top-1 grid h-[17px] min-w-[17px] animate-bump place-items-center rounded-full bg-gold px-1 text-[10px] font-extrabold text-[#15171C]">
      {count > 99 ? '99+' : count}
    </span>
  );
}

/** Search opens from the magnifier icon and shows matching products while typing. */
function SearchOverlay({ open, onClose }) {
  const { t } = useUi();
  const { categories } = useShop();
  const navigate = useNavigate();
  const input = useRef(null);
  const [value, setValue] = useState('');
  const [state, setState] = useState({ items: [], total: 0, loading: false, query: '' });
  const query = useDebounced(value.trim(), 180);
  useOverlay(open, onClose);

  useEffect(() => {
    if (!open) return;
    setValue('');
    setState({ items: [], total: 0, loading: false, query: '' });
    setTimeout(() => input.current?.focus(), 60);
  }, [open]);

  useEffect(() => {
    if (!open || !query) {
      setState({ items: [], total: 0, loading: false, query: '' });
      return undefined;
    }
    let active = true;
    setState((s) => ({ ...s, loading: true }));
    api
      .get('/products', { params: { q: query, limit: 8, sort: 'popular' } })
      .then(({ data }) => active && setState({ items: data.items, total: data.total, loading: false, query }))
      .catch(() => active && setState({ items: [], total: 0, loading: false, query }));
    return () => {
      active = false;
    };
  }, [query, open]);

  if (!open) return null;
  const go = (to) => {
    onClose();
    navigate(to);
  };
  const submit = (e) => {
    e.preventDefault();
    if (value.trim()) go(`/catalog?q=${encodeURIComponent(value.trim())}`);
  };
  const typing = Boolean(value.trim());

  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label={t('search.placeholder')}>
      <div className="absolute inset-0 animate-fade-in bg-black/45 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative animate-drop-in bg-surface shadow-pop pt-safe">
        <div className="container-page">
          <form onSubmit={submit} role="search" className="flex items-center gap-3 border-b border-line py-3">
            <Search size={20} className="shrink-0 text-gold-dark" />
            <input
              ref={input}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={t('search.placeholder')}
              aria-label={t('search.placeholder')}
              enterKeyHint="search"
              autoComplete="off"
              className="h-12 w-full bg-transparent text-base font-medium text-ink outline-none placeholder:font-normal placeholder:text-sub"
            />
            {state.loading && <Spinner size={18} />}
            <button type="button" onClick={onClose} aria-label={t('common.close')} className="icon-btn">
              <X size={20} />
            </button>
          </form>

          <div className="max-h-[70dvh] overflow-y-auto py-3">
            {!typing && (
              <div className="animate-fade-in pb-2">
                <p className="eyebrow mb-3">{t('search.popular')}</p>
                <div className="flex flex-wrap gap-2">
                  {categories.map((c) => (
                    <button key={c._id} type="button" className="chip" onClick={() => go(`/catalog?category=${c.slug}`)}>
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {typing && state.query && state.items.length === 0 && !state.loading && <p className="animate-fade-in py-8 text-center text-sm text-sub">{t('search.noResults', { q: state.query })}</p>}

            {typing && state.items.length > 0 && (
              <ul>
                {state.items.map((p, i) => (
                  <li key={p._id} className="animate-rise" style={{ animationDelay: `${i * 35}ms` }}>
                    <ProductLink product={p} onClick={onClose} className="flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-muted">
                      <img src={imageUrl(p.images?.[0])} alt="" className="h-16 w-12 shrink-0 rounded-md bg-photo object-cover" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{p.name}</span>
                        <span className="mt-0.5 flex items-center gap-2 text-xs text-sub">
                          {p.category?.name}
                          <Rating value={p.rating} count={p.reviewCount} />
                        </span>
                      </span>
                      <span className={cx('shrink-0 text-sm font-extrabold', p.discountPercent > 0 && 'text-sale')}>{formatPrice(p.price)}</span>
                    </ProductLink>
                  </li>
                ))}
              </ul>
            )}

            {typing && state.total > state.items.length && (
              <button type="button" onClick={() => go(`/catalog?q=${encodeURIComponent(state.query)}`)} className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-muted py-3 text-sm font-bold transition hover:bg-line">
                {t('search.all', { n: state.total })} <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Header() {
  const { t } = useUi();
  const { totals, favorites, categories, settings } = useShop();
  const { customer } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => setSearchOpen(false), [location.pathname]);

  const action = 'relative grid h-10 w-10 place-items-center rounded-lg text-ink/85 transition duration-200 hover:bg-muted hover:text-ink active:scale-90';
  return (
    <>
      <header className={cx('sticky top-0 z-40 border-b bg-canvas/90 backdrop-blur-md transition-shadow duration-300 pt-safe', scrolled ? 'border-line shadow-card' : 'border-transparent')}>
        {settings?.demoMode !== false && <div className="bg-brand px-3 py-1 text-center text-[10.5px] font-semibold tracking-wide text-[#E2C38A]">{t('demo.strip')}</div>}
        <div className="container-page flex items-center gap-2 py-2.5 md:py-3">
          <Link to="/" aria-label="GENTLEMAN" className="mr-auto transition-opacity hover:opacity-80 md:mr-8">
            <Logo size={34} />
          </Link>

          <nav className="no-scrollbar mr-auto hidden min-w-0 gap-6 overflow-x-auto text-[13.5px] font-semibold md:flex" aria-label={t('nav.catalog')}>
            <NavLink to="/catalog" end className="shrink-0 text-ink/70 transition-colors hover:text-ink">
              {t('nav.catalog')}
            </NavLink>
            {categories.slice(0, 6).map((c) => (
              <Link key={c._id} to={`/catalog?category=${c.slug}`} className="shrink-0 text-ink/70 transition-colors hover:text-ink">
                {c.name}
              </Link>
            ))}
            <Link to="/catalog?discount=1" className="shrink-0 text-sale">
              {t('nav.discounts')}
            </Link>
            <NavLink to="/stylist" className="shrink-0 text-gold-dark">
              {t('stylist.eyebrow')}
            </NavLink>
          </nav>

          <button type="button" className={action} onClick={() => setSearchOpen(true)} aria-label={t('search.placeholder')}>
            <Search size={21} strokeWidth={1.8} />
          </button>
          <Link to="/favorites" className={cx(action, 'hidden md:grid')} aria-label={t('nav.favorites')}>
            <Heart size={21} strokeWidth={1.8} />
            <CountBadge count={favorites.length} />
          </Link>
          <Link to="/cart" className={action} aria-label={t('nav.cart')}>
            <ShoppingBag size={21} strokeWidth={1.8} />
            <CountBadge count={totals.count} />
          </Link>
          <Link to={customer ? '/account' : '/login'} className={cx(action, 'hidden md:grid')} aria-label={customer ? t('nav.profile') : t('nav.login')}>
            {customer ? <Avatar src={customer.avatar} name={customer.fullName} size={30} /> : <User size={21} strokeWidth={1.8} />}
          </Link>
        </div>
      </header>
      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}

function BottomNav() {
  const { t } = useUi();
  const { totals, favorites } = useShop();
  const { customer } = useAuth();
  const items = [
    { to: '/', icon: Home, label: t('nav.home'), end: true },
    { to: '/catalog', icon: LayoutGrid, label: t('nav.catalog') },
    { to: '/cart', icon: ShoppingBag, label: t('nav.cart'), count: totals.count },
    { to: '/favorites', icon: Heart, label: t('nav.favorites'), count: favorites.length },
    { to: customer ? '/account' : '/login', icon: User, label: t('nav.profile') },
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md pb-safe md:hidden" aria-label="Main">
      <div className="grid grid-cols-5">
        {items.map(({ to, icon: Icon, label, count, end }) => (
          <NavLink key={label} to={to} end={end} className={({ isActive }) => cx('relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors', isActive ? 'text-gold-dark' : 'text-sub')}>
            {({ isActive }) => (
              <>
                <span className={cx('absolute top-0 h-0.5 rounded-full bg-gold transition-all duration-300 ease-soft', isActive ? 'w-8 opacity-100' : 'w-0 opacity-0')} />
                <span className={cx('relative transition-transform duration-300 ease-soft', isActive && '-translate-y-0.5')}>
                  <Icon size={21} strokeWidth={isActive ? 2.1 : 1.8} />
                  <CountBadge count={count} />
                </span>
                {label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

function Footer() {
  const { t, tr, lang, setLang, translationEnabled } = useUi();
  const { settings, categories } = useShop();
  if (!settings) return null;
  const socials = [
    { key: 'telegram', icon: Send, label: 'Telegram' },
    { key: 'instagram', icon: Instagram, label: 'Instagram' },
    { key: 'facebook', icon: Facebook, label: 'Facebook' },
  ].filter((s) => settings.socials?.[s.key]);
  return (
    <footer className="mt-14 bg-brand text-white/75">
      <div className="container-page grid gap-9 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <span className="font-display text-xl font-bold tracking-[0.14em] text-white">GENTLEMAN</span>
          <p className="mt-2 text-sm">{settings.tagline}</p>
          {socials.length > 0 && (
            <div className="mt-4 flex gap-2">
              {socials.map(({ key, icon: Icon, label }) => (
                <a key={key} href={settings.socials[key]} target="_blank" rel="noreferrer noopener" aria-label={label} className="grid h-10 w-10 place-items-center rounded-lg border border-white/15 text-white transition duration-200 hover:-translate-y-0.5 hover:border-[#CBA054] hover:text-[#CBA054]">
                  <Icon size={18} />
                </a>
              ))}
            </div>
          )}
        </div>
        <div>
          <h4 className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-[#CBA054]">{t('footer.categories')}</h4>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {categories.map((c) => (
              <li key={c._id}>
                <Link to={`/catalog?category=${c.slug}`} className="transition-colors hover:text-white">
                  {tr(c.name)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-[#CBA054]">{t('footer.contacts')}</h4>
          <ul className="space-y-2.5 text-sm">
            {settings.phone && (
              <li className="flex gap-2">
                <Phone size={16} className="mt-0.5 shrink-0" />
                <a href={`tel:${settings.phone.replace(/\s/g, '')}`} className="hover:text-white">{settings.phone}</a>
              </li>
            )}
            {settings.address && (
              <li className="flex gap-2">
                <MapPin size={16} className="mt-0.5 shrink-0" /> {settings.address}
              </li>
            )}
            {settings.workingHours && (
              <li className="flex gap-2">
                <Clock size={16} className="mt-0.5 shrink-0" /> {settings.workingHours}
              </li>
            )}
          </ul>
        </div>
        <div>
          <h4 className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-[#CBA054]">{t('footer.delivery')}</h4>
          <p className="text-sm">{settings.deliveryInfo}</p>
        </div>
      </div>
      <div className="container-page pb-6">
        <Link to="/staff/login" className="group flex items-center gap-3 rounded-2xl border border-[#CBA054]/35 bg-white/[0.04] p-3.5 transition duration-200 hover:-translate-y-0.5 hover:border-[#CBA054] hover:bg-white/[0.07] sm:max-w-md">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#CBA054]/15 text-[#CBA054]">
            <ShieldCheck size={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-white">{t('footer.staff')}</span>
            <span className="block truncate text-xs text-white/50">{t('footer.staffHint')}</span>
          </span>
          <span className="text-lg text-white/40 transition group-hover:translate-x-0.5 group-hover:text-[#CBA054]">→</span>
        </Link>
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-wrap items-center justify-between gap-x-5 gap-y-2 py-4 text-xs text-white/55">
          <span>© {new Date().getFullYear()} GENTLEMAN. {t('footer.demoNote')}</span>
          <span className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              {[['uz', "O'zbekcha"], ['ru', 'Русский'], ['en', 'English']]
                .filter(([key]) => key !== 'ru' || translationEnabled)
                .map(([key, label]) => (
                  <button key={key} type="button" onClick={() => setLang(key)} className={cx('rounded px-1.5 py-0.5 transition', lang === key ? 'bg-white/10 font-bold text-white' : 'hover:text-white')}>
                    {label}
                  </button>
                ))}
            </span>

          </span>
        </div>
      </div>
    </footer>
  );
}

export default function StoreLayout() {
  const location = useLocation();
  useTelegramBackButton();

  const { storeTheme } = useUi();
  useEffect(() => {
    // ?theme=dark in a normal browser previews the dark palette without changing settings.
    const preview = !isTelegram && new URLSearchParams(window.location.search).get('theme');
    applyTheme(preview === 'dark' || preview === 'light' ? preview : storeTheme);
  }, [storeTheme]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <Header />
      {/* The key restarts the entrance animation on every page change. */}
      <main key={location.pathname} className="flex-1 animate-[rise_.45s_cubic-bezier(0.22,0.61,0.36,1)_backwards]">
        <Outlet />
      </main>
      <div className="pb-[calc(56px+var(--safe-bottom))] md:pb-0">
        <Footer />
      </div>
      <BottomNav />
    </div>
  );
}
