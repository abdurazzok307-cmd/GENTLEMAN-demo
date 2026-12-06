import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Heart, Maximize2, PackageX, RefreshCw, ShieldCheck, ShoppingBag, Star, Truck, Wand2, X } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import { useShop } from '../../context/ShopContext';
import { useUi } from '../../context/UiContext';
import { ProductCard } from '../../components/ProductCard';
import { EmptyState, QuantityStepper, Rating, Skeleton, useOverlay } from '../../components/ui';
import { cx, formatDate, formatPrice, imageUrl } from '../../utils/format';
import { backButton, haptic } from '../../telegram/telegram';

// ───────────────────────────── Gallery ─────────────────────────────

/** Tracks which slide of a horizontal scroll-snap strip is in view and lets code scroll to one. */
function useSnapStrip(count) {
  const ref = useRef(null);
  const [index, setIndex] = useState(0);
  const onScroll = useCallback(() => {
    const el = ref.current;
    if (el && el.clientWidth) setIndex(Math.max(0, Math.min(count - 1, Math.round(el.scrollLeft / el.clientWidth))));
  }, [count]);
  const goTo = useCallback((i, smooth = true) => {
    const el = ref.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
  }, []);
  return { ref, index, onScroll, goTo };
}

const arrow = 'absolute top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-surface/95 text-ink shadow-card transition duration-200 hover:scale-110 active:scale-95 disabled:opacity-0 md:grid';

/** Full-screen viewer: swipe (or use the arrows / keyboard) to move between photos. */
function Lightbox({ images, start, alt, onClose }) {
  const { ref, index, onScroll, goTo } = useSnapStrip(images.length);
  useOverlay(true, onClose);
  useEffect(() => goTo(start, false), [start, goTo]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') goTo(Math.min(images.length - 1, index + 1));
      if (e.key === 'ArrowLeft') goTo(Math.max(0, index - 1));
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [index, images.length, goTo]);

  return (
    <div data-lightbox className="fixed inset-0 z-[110] animate-fade-in bg-[#0B0C0F]/95" role="dialog" aria-modal="true">
      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 py-3 text-white pt-safe">
        <span className="text-sm font-semibold tabular-nums">
          {index + 1} / {images.length}
        </span>
        <button type="button" onClick={onClose} aria-label="Yopish" className="grid h-11 w-11 place-items-center rounded-full bg-white/10 transition hover:bg-white/20 active:scale-90">
          <X size={22} />
        </button>
      </div>
      <div ref={ref} onScroll={onScroll} className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto overscroll-contain">
        {images.map((img) => (
          <div key={img} className="grid h-full w-full shrink-0 snap-center place-items-center p-3 sm:p-10" onClick={(e) => e.target === e.currentTarget && onClose()}>
            <img src={imageUrl(img)} alt={alt} className="max-h-full max-w-full animate-pop-in rounded-lg object-contain" />
          </div>
        ))}
      </div>
      {images.length > 1 && (
        <>
          <button type="button" aria-label="←" disabled={index === 0} onClick={() => goTo(index - 1)} className={cx(arrow, 'left-5')}>
            <ChevronLeft size={20} />
          </button>
          <button type="button" aria-label="→" disabled={index === images.length - 1} onClick={() => goTo(index + 1)} className={cx(arrow, 'right-5')}>
            <ChevronRight size={20} />
          </button>
          <div className="absolute inset-x-0 bottom-5 flex justify-center gap-1.5 pb-safe">
            {images.map((img, i) => (
              <button key={img} type="button" aria-label={`${i + 1}`} onClick={() => goTo(i)} className={cx('h-1.5 rounded-full transition-all duration-300', i === index ? 'w-6 bg-[#CBA054]' : 'w-1.5 bg-white/40')} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Gallery({ images, alt, discount, target, t }) {
  const { ref, index, onScroll, goTo } = useSnapStrip(images.length);
  const [zoom, setZoom] = useState(null);
  // Choosing a colour brings its photo into view.
  useEffect(() => {
    if (target != null) goTo(target);
  }, [target, goTo]);

  return (
    <div className="md:flex md:flex-row-reverse md:gap-3">
      <div className="relative flex-1 overflow-hidden bg-photo md:rounded-xl">
        <div ref={ref} onScroll={onScroll} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto">
          {images.map((img, i) => (
            <button key={img} type="button" onClick={() => setZoom(i)} aria-label={t('product.zoom')} className="aspect-[3/4] w-full shrink-0 cursor-zoom-in snap-center md:max-h-[600px]">
              <img src={imageUrl(img)} alt={alt} className="h-full w-full object-cover" loading={i ? 'lazy' : 'eager'} />
            </button>
          ))}
        </div>
        {discount > 0 && <span className="absolute left-3 top-3 rounded bg-sale px-2 py-1 text-xs font-extrabold text-white">−{discount}%</span>}
        <span className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-[#15171C]/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
          <Maximize2 size={12} /> {index + 1} / {images.length}
        </span>
        {images.length > 1 && (
          <>
            <button type="button" aria-label="←" disabled={index === 0} onClick={() => goTo(index - 1)} className={cx(arrow, 'left-3')}>
              <ChevronLeft size={20} />
            </button>
            <button type="button" aria-label="→" disabled={index === images.length - 1} onClick={() => goTo(index + 1)} className={cx(arrow, 'right-3')}>
              <ChevronRight size={20} />
            </button>
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5 md:hidden">
              {images.map((img, i) => (
                <span key={img} className={cx('h-1.5 rounded-full transition-all duration-300', i === index ? 'w-5 bg-[#15171C]' : 'w-1.5 bg-[#15171C]/25')} />
              ))}
            </div>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className="hidden w-[72px] shrink-0 flex-col gap-2 md:flex">
          {images.map((img, i) => (
            <button key={img} type="button" onClick={() => goTo(i)} aria-label={`${i + 1}`} className={cx('overflow-hidden rounded-lg bg-photo ring-2 ring-offset-2 ring-offset-surface transition duration-200', i === index ? 'ring-gold' : 'opacity-70 ring-transparent hover:opacity-100')}>
              <img src={imageUrl(img)} alt="" className="aspect-[3/4] w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {zoom !== null && <Lightbox images={images} start={zoom} alt={alt} onClose={() => setZoom(null)} />}
    </div>
  );
}

// ───────────────────────────── Product view (shared by the window and the page) ─────────────────────────────

function ViewSkeleton() {
  return (
    <div className="grid gap-6 p-4 md:grid-cols-2 md:p-6">
      <Skeleton className="aspect-[3/4] w-full" />
      <div className="space-y-4">
        <Skeleton className="h-4 w-1/4" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-12 w-full" />
      </div>
    </div>
  );
}

function ProductView({ slug, inWindow, onNavigateAway }) {
  const navigate = useNavigate();
  const { t, tr, toast } = useUi();
  const { addToCart, isFavorite, toggleFavorite, addRecent, cart } = useShop();

  const [state, setState] = useState({ loading: true, product: null, related: [], reviews: [], error: '' });
  const [color, setColor] = useState('');
  const [size, setSize] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [sizeError, setSizeError] = useState(false);
  const [added, setAdded] = useState(false);
  const [target, setTarget] = useState(null);

  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true, error: '' }));
    api
      .get(`/products/${slug}`)
      .then(({ data }) => {
        if (!active) return;
        const { product } = data;
        setState({ loading: false, product, related: data.related, reviews: data.reviews || [], error: '' });
        // Preselect the first colour that is in stock; a single "Standart" size is selected automatically.
        const firstColor = product.colors.find((c) => product.variants.some((v) => v.color === c.name && v.stock > 0)) || product.colors[0];
        setColor(firstColor?.name || '');
        setTarget(Math.max(0, product.colors.indexOf(firstColor)));
        setSize(product.sizes.length === 1 ? product.sizes[0] : '');
        setQuantity(1);
        setSizeError(false);
        setAdded(false);
        addRecent(product._id);
      })
      .catch((e) => active && setState({ loading: false, product: null, related: [], reviews: [], error: errorMessage(e, t('common.loadError')) }));
    return () => {
      active = false;
    };
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const { product, related, reviews } = state;
  const stockOf = (s, c) => product?.variants.find((v) => v.size === s && v.color === c)?.stock ?? 0;
  const inCart = useMemo(() => (product ? cart.find((i) => i.productId === product._id && i.size === size && i.color === color)?.quantity || 0 : 0), [cart, product, size, color]);

  if (state.loading) return <ViewSkeleton />;
  if (!product) {
    return (
      <EmptyState icon={PackageX} title={t('product.notFound')} text={state.error} action={<Link to="/catalog" onClick={onNavigateAway} className="btn-primary">{t('nav.catalog')}</Link>} />
    );
  }

  const favorite = isFavorite(product._id);
  const colorStock = product.variants.filter((v) => v.color === color).reduce((s, v) => s + v.stock, 0);
  const available = size ? Math.max(0, stockOf(size, color) - inCart) : colorStock;
  const soldOut = product.totalStock <= 0;
  const multiSize = product.sizes.length > 1;
  const saving = product.oldPrice > product.price ? product.oldPrice - product.price : 0;

  const selectColor = (c, index) => {
    setColor(c.name);
    if (product.images[index]) setTarget(index);
    if (size && stockOf(size, c.name) <= 0) setSize(product.sizes.length === 1 ? product.sizes[0] : '');
    setQuantity(1);
    setAdded(false);
  };

  const add = () => {
    if (!size) {
      setSizeError(true);
      haptic.error();
      toast(t('product.chooseSize'), 'error');
      document.getElementById('size-picker')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (available <= 0) {
      toast(t('product.noMore'), 'error');
      return;
    }
    addToCart(product, { size, color, quantity: Math.min(quantity, available), maxStock: stockOf(size, color) });
    haptic.success();
    setAdded(true);
    setQuantity(1);
    toast(t('product.added'));
  };
  const goCart = () => {
    onNavigateAway?.();
    navigate('/cart');
  };

  const perks = [
    { icon: Truck, text: t('home.perk1Text') },
    { icon: ShieldCheck, text: t('home.perk2Text') },
    { icon: RefreshCw, text: t('home.perk3Text') },
  ];

  return (
    <div>
      <div className="grid md:grid-cols-2 md:gap-8 md:p-6">
        <Gallery images={product.images.length ? product.images : ['']} alt={product.name} discount={product.discountPercent} target={target} t={t} />

        <div className="px-4 pt-4 md:px-0 md:pt-0">
          <div className={cx('flex items-center justify-between gap-3', inWindow && 'md:pr-12')}>
            <span className="eyebrow">{tr(product.category.name)}</span>
            <Rating value={product.rating} count={product.reviewCount} size="lg" countLabel={t('product.reviewsCount', { n: product.reviewCount })} />
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-bold leading-tight sm:text-[30px]">{tr(product.name)}</h1>

          {/* Price — the most visible block on the page */}
          <div className="mt-4 rounded-xl border border-gold/30 bg-gold-soft px-4 py-3.5">
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-dark">{t('product.price')}</div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className={cx('text-[30px] font-extrabold leading-none tracking-tight sm:text-4xl', saving ? 'text-sale' : 'text-ink')}>{formatPrice(product.price)}</span>
              {saving > 0 && <span className="text-base text-sub line-through">{formatPrice(product.oldPrice)}</span>}
            </div>
            {saving > 0 && (
              <div className="mt-2 inline-flex items-center gap-1.5 rounded bg-sale px-2 py-0.5 text-xs font-bold text-white">
                −{product.discountPercent}% · {t('product.save', { sum: formatPrice(saving) })}
              </div>
            )}
          </div>

          {product.colors.length > 0 && (
            <div className="mt-5">
              <div className="mb-2 text-[13px] text-sub">
                {t('product.color')}: <span className="font-bold text-ink">{color}</span>
              </div>
              <div className="flex flex-wrap gap-3">
                {product.colors.map((c, i) => {
                  const empty = !product.variants.some((v) => v.color === c.name && v.stock > 0);
                  return (
                    <button key={c.name} type="button" title={c.name} aria-label={c.name} aria-pressed={color === c.name} onClick={() => selectColor(c, i)}
                      className={cx('h-10 w-10 rounded-full border border-black/15 ring-2 ring-offset-2 ring-offset-surface transition duration-200 hover:scale-110 active:scale-95', color === c.name ? 'ring-gold' : 'ring-transparent', empty && 'opacity-40')}
                      style={{ background: c.hex }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {multiSize && (
            <div className="mt-5" id="size-picker">
              <div className={cx('mb-2 text-[13px]', sizeError && !size ? 'font-bold text-danger' : 'text-sub')}>
                {sizeError && !size ? t('product.chooseSize') : `${t('product.size')}${size ? `: ` : ''}`}
                {size && <span className="font-bold text-ink">{size}</span>}
              </div>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((s) => {
                  const stock = stockOf(s, color);
                  return (
                    <button key={s} type="button" disabled={stock <= 0} aria-pressed={size === s}
                      onClick={() => {
                        setSize(s);
                        setSizeError(false);
                        setQuantity(1);
                        setAdded(false);
                        haptic.tap();
                      }}
                      className={cx(
                        'min-h-[44px] min-w-[54px] rounded-lg border px-3 text-sm font-bold transition duration-200 active:scale-95',
                        size === s ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface hover:border-ink/40',
                        stock <= 0 && 'cursor-not-allowed text-sub/50 line-through',
                        sizeError && !size && 'border-danger/50'
                      )}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-4 text-[13px] font-semibold">
            {soldOut ? (
              <span className="text-danger">● {t('product.soldOut')}</span>
            ) : size && stockOf(size, color) <= 0 ? (
              <span className="text-danger">● {t('product.variantOut')}</span>
            ) : (
              <span className="text-ok">● {t('product.inStock', { n: size ? stockOf(size, color) : colorStock })}</span>
            )}
            {inCart > 0 && <span className="ml-2 font-normal text-sub">· {t('product.inCart', { n: inCart })}</span>}
          </div>

          {/* Buy bar */}
          <div className={cx('z-30 border-line bg-surface/95 backdrop-blur-md', inWindow ? 'sticky bottom-0 -mx-4 mt-5 border-t px-4 py-3 pb-safe md:static md:mx-0 md:border-0 md:bg-transparent md:p-0' : 'fixed inset-x-0 bottom-[calc(56px+var(--safe-bottom))] border-t px-4 py-2.5 md:static md:mt-6 md:border-0 md:bg-transparent md:p-0')}>
            <div className="flex items-center gap-2.5">
              <QuantityStepper value={quantity} onChange={setQuantity} max={Math.max(1, Math.min(20, available))} />
              {added ? (
                <button type="button" className="btn-primary flex-1 animate-pop-in whitespace-nowrap !px-3" onClick={goCart}>
                  <Check size={18} /> {t('product.goToCart')}
                </button>
              ) : (
                <button type="button" className="btn-gold flex-1 whitespace-nowrap !px-3" disabled={soldOut} onClick={add}>
                  <ShoppingBag size={18} /> {soldOut ? t('product.soldOut') : t('product.addToCart')}
                </button>
              )}
              <button type="button" aria-label={t('fav.toggle')} aria-pressed={favorite}
                onClick={() => {
                  haptic.tap();
                  toggleFavorite(product._id);
                }}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-line bg-surface transition duration-200 hover:border-ink/40 active:scale-90"
              >
                <Heart key={String(favorite)} size={19} className={cx(favorite && 'animate-bump fill-sale text-sale')} />
              </button>
            </div>
          </div>

          {!soldOut && (
            <Link
              to={`/stylist?base=${product._id}${color ? `&color=${encodeURIComponent(color)}` : ''}`}
              className="mt-5 flex items-center gap-3 rounded-xl border border-gold/40 bg-gold-soft/50 p-3 transition hover:border-gold"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand text-[#CBA054]">
                <Wand2 size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-bold">{t('stylist.matchThis')}</span>
                <span className="block text-[12px] text-sub">{t('stylist.ctaText')}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-sub" />
            </Link>
          )}

          <ul className="mt-5 space-y-2 text-[13px] text-sub">
            {perks.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-2.5">
                <Icon size={16} className="shrink-0 text-gold-dark" /> {text}
              </li>
            ))}
          </ul>

          <div className="mt-6 border-t border-line pt-5">
            <h2 className="label">{t('product.description')}</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink/80">{tr(product.description)}</p>
          </div>
        </div>
      </div>

      <div className="px-4 pb-6 md:px-6">
        <section className="mt-8 border-t border-line pt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h2 className="font-display text-xl font-bold">{t('product.reviews')}</h2>
            <Rating value={product.rating} count={product.reviewCount} size="lg" countLabel={t('product.reviewsCount', { n: product.reviewCount })} />
          </div>
          {reviews.length === 0 ? (
            <p className="text-sm text-sub">{t('product.noReviews')}</p>
          ) : (
            // Horizontal, swipeable strip: equal cards, the next one peeks in to invite scrolling.
            <ul className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain scroll-px-4 px-4 pb-1 md:-mx-6 md:scroll-px-6 md:px-6">
              {reviews.map((r) => (
                <li key={r._id} className="flex w-[78%] max-w-[300px] shrink-0 snap-start flex-col rounded-xl border border-line bg-surface p-4 sm:w-[300px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-bold">{r.authorName}</span>
                    <span className="flex shrink-0 gap-0.5" aria-label={`${r.rating} / 5`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} size={13} className={n <= r.rating ? 'fill-gold text-gold' : 'text-line'} />
                      ))}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-5 flex-1 text-[13.5px] leading-relaxed text-ink/80">{tr(r.text)}</p>
                  <p className="mt-2 text-[11px] text-sub">{formatDate(r.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {related.length > 0 && (
          <section className="mt-8 border-t border-line pt-6">
            <h2 className="mb-4 font-display text-xl font-bold">{t('product.related')}</h2>
            <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">
              {related.slice(0, 4).map((p) => (
                <ProductCard key={p._id} product={p} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

// ───────────────────────────── Window (opens over the current page) ─────────────────────────────

export function ProductWindow() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useUi();
  const scroller = useRef(null);
  const background = location.state?.background;

  const close = useCallback(() => {
    // Go back to the page underneath (works for product → related product chains too).
    if (background) navigate(`${background.pathname}${background.search || ''}`, { replace: false });
    else navigate(-1);
  }, [navigate, background]);
  const closeUnlessZoomed = useCallback(() => !document.querySelector('[data-lightbox]') && close(), [close]);
  useOverlay(true, closeUnlessZoomed);
  useEffect(() => backButton.show(closeUnlessZoomed), [closeUnlessZoomed]);
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [slug]);

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center md:items-center md:p-6" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fade-in bg-black/55 backdrop-blur-[3px]" onClick={close} />
      <div className="relative flex h-[94dvh] w-full max-w-[1080px] animate-sheet-up flex-col overflow-hidden rounded-t-2xl bg-surface shadow-pop md:h-auto md:max-h-[92dvh] md:animate-pop-in md:rounded-2xl">
        <button type="button" onClick={close} aria-label={t('common.close')} className="absolute right-3 top-3 z-40 grid h-10 w-10 place-items-center rounded-full bg-surface/95 text-ink shadow-card transition duration-200 hover:rotate-90 active:scale-90">
          <X size={20} />
        </button>
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line md:hidden" />
        <div ref={scroller} className="flex-1 overflow-y-auto overscroll-contain">
          <ProductView key={slug} slug={slug} inWindow onNavigateAway={undefined} />
        </div>
      </div>
    </div>
  );
}

// ───────────────────────────── Page (direct link, e.g. shared in Telegram) ─────────────────────────────

export default function ProductPage() {
  const { slug } = useParams();
  return (
    <div className="container-page md:pt-4">
      <div className="-mx-4 overflow-hidden bg-surface md:mx-0 md:rounded-2xl md:border md:border-line">
        <ProductView key={slug} slug={slug} />
      </div>
      <div className="h-20 md:hidden" />
    </div>
  );
}
