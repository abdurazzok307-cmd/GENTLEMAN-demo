import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RefreshCw, ShieldCheck, Truck, Wand2 } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import { useShop } from '../../context/ShopContext';
import { useUi } from '../../context/UiContext';
import { ProductGrid } from '../../components/ProductCard';
import { ErrorBox, ProductGridSkeleton, Reveal } from '../../components/ui';
import { cx, imageUrl } from '../../utils/format';

const THEMES = {
  dark: { box: 'bg-brand text-white', sub: 'text-white/70', eyebrow: 'text-[#CBA054]', cta: 'bg-[#CBA054] text-[#15171C]' },
  gold: { box: 'bg-[#E9D3A1] text-[#15171C]', sub: 'text-[#15171C]/70', eyebrow: 'text-[#6F4E14]', cta: 'bg-[#16233B] text-white' },
  light: { box: 'bg-[#E4DED3] text-[#15171C]', sub: 'text-[#15171C]/65', eyebrow: 'text-[#8B6421]', cta: 'bg-[#16233B] text-white' },
};

function BannerCarousel({ banners }) {
  const { tr } = useUi();
  const [index, setIndex] = useState(0);
  const touch = useRef(null);
  const count = banners.length;

  useEffect(() => {
    if (count < 2) return undefined;
    const timer = setInterval(() => setIndex((i) => (i + 1) % count), 6000);
    return () => clearInterval(timer);
  }, [count, index]);

  if (!count) return <div className="skeleton h-[160px] sm:h-[260px] lg:h-[320px]" />;
  const go = (step) => setIndex((i) => (i + step + count) % count);

  return (
    <section
      className="relative overflow-hidden rounded-xl sm:rounded-2xl"
      aria-roledescription="carousel"
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - (touch.current ?? 0);
        if (Math.abs(dx) > 45) go(dx < 0 ? 1 : -1);
      }}
    >
      <div className="flex transition-transform duration-700 ease-soft" style={{ transform: `translateX(-${index * 100}%)` }}>
        {banners.map((banner, i) => {
          const theme = THEMES[banner.theme] || THEMES.dark;
          const active = i === index;
          return (
            <Link key={banner.title} to={banner.link || '/catalog'} aria-hidden={!active} tabIndex={active ? 0 : -1} className={cx('flex h-[160px] w-full shrink-0 items-center justify-between sm:h-[260px] lg:h-[320px]', theme.box)}>
              {/* Text and artwork re-enter each time the slide becomes active. */}
              <div key={active ? 'on' : 'off'} className={cx('py-4 pl-5 sm:pl-10 lg:pl-16', active && 'animate-rise')}>
                <span className={cx('text-[10px] font-bold uppercase tracking-[0.2em] sm:text-xs', theme.eyebrow)}>Gentleman</span>
                <h2 className="mt-1 font-display text-[22px] font-bold leading-tight sm:text-4xl lg:text-[52px]">{tr(banner.title)}</h2>
                <p className={cx('mt-1 max-w-[190px] text-[11.5px] leading-snug sm:mt-3 sm:max-w-md sm:text-base', theme.sub)}>{tr(banner.subtitle)}</p>
                {banner.cta && (
                  <span className={cx('mt-3 inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-bold sm:mt-6 sm:rounded-lg sm:px-6 sm:py-3 sm:text-sm', theme.cta)}>
                    {tr(banner.cta)} <ArrowRight size={14} />
                  </span>
                )}
              </div>
              {banner.image && <img src={imageUrl(banner.image)} alt="" className={cx('h-[120%] w-auto shrink-0 object-contain pr-1 transition-transform duration-1000 ease-soft sm:pr-10 lg:pr-24', active ? 'translate-x-0 scale-100' : 'translate-x-8 scale-95')} />}
            </Link>
          );
        })}
      </div>
      {count > 1 && (
        <div className="absolute bottom-2.5 left-5 flex gap-1.5 sm:bottom-5 sm:left-10 lg:left-16">
          {banners.map((b, i) => (
            <button key={b.title} type="button" aria-label={`${i + 1}`} onClick={() => setIndex(i)} className={cx('h-1 rounded-full transition-all duration-500 ease-soft', i === index ? 'w-7 bg-[#CBA054]' : 'w-3 bg-white/50')} />
          ))}
        </div>
      )}
    </section>
  );
}

export default function Home() {
  const { t, tr } = useUi();
  const { settings } = useShop();
  const [sections, setSections] = useState(null);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    api
      .get('/products/sections', { params: { limit: 8 } })
      .then(({ data }) => setSections(data.sections))
      .catch((e) => setError(errorMessage(e, t('common.loadError'))));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  // One top, one bottom and one pair of shoes for the stylist card.
  const outfitPreview = ['koylaklar', 'jinsilar', 'poyabzal']
    .map((slug) => sections?.find((s) => s.category.slug === slug)?.products?.[0])
    .filter(Boolean);

  const perks = [
    { icon: Truck, title: t('home.perk1'), text: t('home.perk1Text') },
    { icon: ShieldCheck, title: t('home.perk2'), text: t('home.perk2Text') },
    { icon: RefreshCw, title: t('home.perk3'), text: t('home.perk3Text') },
  ];

  return (
    <div className="container-page pt-3 sm:pt-5">
      <BannerCarousel banners={settings?.banners || []} />

      {/* Jump links to the category sections below */}
      {sections && (
        <nav className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" aria-label={t('nav.catalog')}>
          {sections.map(({ category }) => (
            <a key={category._id} href={`#${category.slug}`} className="chip">
              {tr(category.name)}
            </a>
          ))}
          <Link to="/catalog?discount=1" className="chip !border-sale/30 !text-sale">
            {t('nav.discounts')}
          </Link>
        </nav>
      )}

      {/* Personal stylist: three pieces from the store hint at what it does */}
      <Link to="/stylist" className="group mt-4 flex items-center gap-4 overflow-hidden rounded-2xl border border-line bg-surface p-4 transition duration-200 hover:border-gold/60 active:scale-[0.99] sm:p-5">
        <span className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.18em] text-gold-dark">
            <Wand2 size={13} /> {t('stylist.eyebrow')}
          </span>
          <span className="mt-1 block font-display text-[19px] font-bold leading-snug sm:text-[22px]">{t('stylist.homeTitle')}</span>
          <span className="mt-2 inline-flex items-center gap-1 text-[13px] font-bold text-gold-dark">
            {t('stylist.cta')} <ArrowRight size={15} className="transition-transform duration-200 group-hover:translate-x-1" />
          </span>
        </span>
        {outfitPreview.length === 3 && (
          <span className="relative h-[104px] w-[118px] shrink-0" aria-hidden>
            {outfitPreview.map((p, i) => (
              <img
                key={p._id}
                src={imageUrl(p.images?.[0])}
                alt=""
                className={cx('absolute h-[78px] w-[60px] rounded-lg border-2 border-surface bg-photo object-cover shadow-md transition-transform duration-300', ['left-0 top-3 -rotate-6 group-hover:-rotate-[9deg]', 'left-[29px] top-0 z-10', 'right-0 top-4 rotate-6 group-hover:rotate-[9deg]'][i])}
              />
            ))}
          </span>
        )}
      </Link>

      {error && (
        <div className="mt-6">
          <ErrorBox message={error} onRetry={load} retryLabel={t('common.retry')} />
        </div>
      )}
      {!sections && !error && (
        <div className="mt-10">
          <ProductGridSkeleton />
        </div>
      )}

      {/* The whole catalog, one section per category: 4 per row on laptops, 2 on phones */}
      {sections?.map(({ category, products, total }) => (
        <section key={category._id} id={category.slug} className="scroll-mt-28 pt-10 sm:pt-14">
          <Reveal className="mb-5 flex items-end justify-between gap-3 border-b border-line pb-3">
            <div>
              <p className="eyebrow">{t('catalog.count', { n: total })}</p>
              <h2 className="mt-1 font-display text-2xl font-bold sm:text-[32px]">{tr(category.name)}</h2>
            </div>
            <Link to={`/catalog?category=${category.slug}`} className="group inline-flex shrink-0 items-center gap-1 pb-1 text-[13px] font-bold text-gold-dark">
              {t('common.all')} <ArrowRight size={15} className="transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
          </Reveal>
          <ProductGrid products={products} />
        </section>
      ))}

      <section className="mt-14 grid gap-3 sm:grid-cols-3">
        {perks.map(({ icon: Icon, title, text }, i) => (
          <Reveal key={title} delay={i * 90} className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-gold-soft text-gold-dark">
              <Icon size={19} />
            </span>
            <div>
              <h3 className="text-sm font-bold">{title}</h3>
              <p className="mt-0.5 text-[13px] text-sub">{text}</p>
            </div>
          </Reveal>
        ))}
      </section>
    </div>
  );
}
