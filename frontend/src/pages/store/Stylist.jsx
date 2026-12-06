import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Heart, Shirt, Sparkles, Wand2, X } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import { useShop } from '../../context/ShopContext';
import { useUi } from '../../context/UiContext';
import { ProductLink } from '../../components/ProductCard';
import { ErrorBox, Reveal, Spinner } from '../../components/ui';
import { haptic } from '../../telegram/telegram';
import { cx, formatPrice, imageUrl } from '../../utils/format';

/** Winter in Dec–Feb, summer in Jun–Aug, spring/autumn otherwise. */
function currentSeason() {
  const m = new Date().getMonth() + 1;
  if (m === 12 || m <= 2) return 'winter';
  if (m >= 6 && m <= 8) return 'summer';
  return 'spring';
}

function ChipGroup({ label, value, options, onChange }) {
  return (
    <div>
      <p className="label">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => {
              haptic.tap();
              onChange(o.value);
            }}
            className={cx('chip', value === o.value && 'chip-active')}
          >
            {o.icon && <span aria-hidden>{o.icon}</span>} {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function LookCard({ look, index }) {
  const { t, tr } = useUi();
  const { isFavorite, toggleFavorite } = useShop();
  const allFav = look.items.every((i) => isFavorite(i.product._id));

  const likeAll = () => {
    haptic.success();
    look.items.forEach((i) => {
      const fav = isFavorite(i.product._id);
      if (allFav ? fav : !fav) toggleFavorite(i.product._id);
    });
  };

  return (
    <Reveal delay={index * 90} className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-5">
        <div className="min-w-0">
          <p className="eyebrow">{tr(look.subtitle)}</p>
          <h3 className="mt-0.5 font-display text-xl font-bold">{tr(look.title)}</h3>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] text-sub">{t('stylist.total')}</p>
          <p className="whitespace-nowrap text-[17px] font-extrabold">{formatPrice(look.total)}</p>
        </div>
      </div>

      {/* The outfit, piece by piece: swipe on phones, a row on wide screens */}
      <ul className="no-scrollbar mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:px-5">
        {look.items.map((item) => (
          <li key={item.product._id} className="w-[132px] shrink-0 snap-start sm:w-[150px]">
            <ProductLink product={item.product} className="group block">
              <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-photo">
                <img src={imageUrl(item.product.image)} alt={item.product.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 ease-soft group-hover:scale-[1.05]" />
                <span className="absolute left-1.5 top-1.5 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-[#15171C]">{tr(item.slotLabel)}</span>
              </div>
              <p className="mt-2 line-clamp-2 min-h-[2.5em] text-[12.5px] font-medium leading-snug group-hover:text-gold-dark">{tr(item.product.name)}</p>
              <p className="mt-1 flex items-center gap-1.5 text-[11.5px] text-sub">
                <span className="h-3 w-3 shrink-0 rounded-full border border-line" style={{ background: item.colorHex }} />
                <span className="truncate">{tr(item.color)}</span>
              </p>
              <p className={cx('mt-0.5 text-[13.5px] font-extrabold', item.product.discountPercent > 0 && 'text-sale')}>{formatPrice(item.product.price)}</p>
            </ProductLink>
          </li>
        ))}
      </ul>

      <div className="mx-4 mt-3 flex gap-2.5 rounded-lg bg-gold-soft/60 p-3 text-[13px] leading-relaxed text-ink/85 sm:mx-5">
        <Sparkles size={16} className="mt-0.5 shrink-0 text-gold-dark" />
        <p>{tr(look.note)}</p>
      </div>

      <div className="flex gap-2 p-4 sm:px-5">
        <button type="button" onClick={likeAll} className="btn-outline flex-1 !px-3 text-[13px]">
          <Heart size={16} className={cx(allFav && 'fill-sale text-sale')} /> {allFav ? t('stylist.liked') : t('stylist.likeAll')}
        </button>
      </div>
    </Reveal>
  );
}

export default function Stylist() {
  const { t, tr } = useUi();
  const [params, setParams] = useSearchParams();
  const baseId = params.get('base') || '';
  const baseColor = params.get('color') || '';

  const [occasion, setOccasion] = useState('casual');
  const [season, setSeason] = useState(currentSeason);
  const [palette, setPalette] = useState('any');
  const [budget, setBudget] = useState(0);
  const [base, setBase] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const resultsRef = useRef(null);

  useEffect(() => {
    if (!baseId) return setBase(null);
    api.get(`/products/${baseId}`).then(({ data }) => setBase(data.product || data)).catch(() => setBase(null));
    return undefined;
  }, [baseId]);

  const build = async () => {
    haptic.tap();
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/stylist', { occasion, season, palette, budget, baseProductId: baseId || undefined, baseColor: baseColor || undefined });
      setResult(data);
      haptic.success();
      setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    } catch (e) {
      setError(errorMessage(e, t('common.loadError')));
    } finally {
      setLoading(false);
    }
  };

  const clearBase = () => {
    params.delete('base');
    params.delete('color');
    setParams(params, { replace: true });
  };

  return (
    <div className="container-page max-w-3xl pb-10 pt-5 sm:pt-8">
      <div className="overflow-hidden rounded-2xl bg-brand p-5 text-white sm:p-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#CBA054]">{t('stylist.eyebrow')}</p>
        <h1 className="mt-1.5 font-display text-[26px] font-bold leading-tight sm:text-4xl">{t('stylist.title')}</h1>
        <p className="mt-2 max-w-md text-[13.5px] leading-relaxed text-white/75">{t('stylist.subtitle')}</p>
      </div>

      {base && (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-gold/40 bg-gold-soft/50 p-3">
          <img src={imageUrl(base.images?.[0])} alt="" className="h-14 w-11 shrink-0 rounded-md bg-photo object-cover" />
          <div className="min-w-0 flex-1">
            <p className="text-[11.5px] font-bold text-gold-dark">{t('stylist.basedOn')}</p>
            <p className="truncate text-[13.5px] font-semibold">{tr(base.name)}{baseColor && <span className="font-normal text-sub"> · {tr(baseColor)}</span>}</p>
          </div>
          <button type="button" onClick={clearBase} aria-label={t('common.close')} className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-black/5">
            <X size={18} />
          </button>
        </div>
      )}

      <div className="mt-5 space-y-5 rounded-xl border border-line bg-surface p-4 sm:p-6">
        <ChipGroup
          label={t('stylist.occasion')}
          value={occasion}
          onChange={setOccasion}
          options={[
            { value: 'casual', icon: '👕', label: t('stylist.casual') },
            { value: 'office', icon: '💼', label: t('stylist.office') },
            { value: 'evening', icon: '🎩', label: t('stylist.evening') },
            { value: 'sport', icon: '🏃', label: t('stylist.sport') },
          ]}
        />
        <ChipGroup
          label={t('stylist.season')}
          value={season}
          onChange={setSeason}
          options={[
            { value: 'summer', icon: '☀️', label: t('stylist.summer') },
            { value: 'spring', icon: '🍂', label: t('stylist.spring') },
            { value: 'winter', icon: '❄️', label: t('stylist.winter') },
          ]}
        />
        <ChipGroup
          label={t('stylist.palette')}
          value={palette}
          onChange={setPalette}
          options={[
            { value: 'any', label: t('stylist.paletteAny') },
            { value: 'dark', label: t('stylist.paletteDark') },
            { value: 'light', label: t('stylist.paletteLight') },
          ]}
        />
        <ChipGroup
          label={t('stylist.budget')}
          value={budget}
          onChange={setBudget}
          options={[
            { value: 0, label: t('stylist.budgetAny') },
            { value: 1500000, label: t('stylist.upTo', { n: '1,5 mln' }) },
            { value: 2500000, label: t('stylist.upTo', { n: '2,5 mln' }) },
            { value: 4000000, label: t('stylist.upTo', { n: '4 mln' }) },
          ]}
        />
        <button type="button" onClick={build} disabled={loading} className="btn-gold w-full">
          {loading ? <Spinner size={18} /> : <Wand2 size={18} />} {result ? t('stylist.again') : t('stylist.build')}
        </button>
      </div>

      <div ref={resultsRef} className="scroll-mt-24">
        {error && (
          <div className="mt-6">
            <ErrorBox message={error} onRetry={build} retryLabel={t('common.retry')} />
          </div>
        )}
        {result && !error && (
          <div className="mt-6 space-y-4">
            {result.overBudget && (
              <p className="rounded-lg bg-warn-soft px-3 py-2.5 text-[13px] font-medium text-warn">
                {t('stylist.overBudget', { n: formatPrice(result.minTotal) })}
              </p>
            )}
            {result.looks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line p-8 text-center">
                <Shirt size={30} className="mx-auto text-sub" />
                <p className="mt-2 text-sm text-sub">{t('stylist.empty')}</p>
              </div>
            ) : (
              result.looks.map((look, i) => <LookCard key={`${look.title}-${i}`} look={look} index={i} />)
            )}
          </div>
        )}
      </div>
    </div>
  );
}
