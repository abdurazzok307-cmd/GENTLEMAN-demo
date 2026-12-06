import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Briefcase, ChevronLeft, ChevronRight, Dumbbell, Heart, Leaf, Pencil, Shirt, Shuffle, Snowflake, Sparkles, Sun, Wallet, Wine, X } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import { useShop } from '../../context/ShopContext';
import { useUi } from '../../context/UiContext';
import { ProductLink } from '../../components/ProductCard';
import { ErrorBox } from '../../components/ui';
import { haptic } from '../../telegram/telegram';
import { cx, formatPrice, imageUrl } from '../../utils/format';

const SAVE_KEY = 'gm_stylist';

/** Winter in Dec–Feb, summer in Jun–Aug, spring/autumn otherwise. */
function currentSeason() {
  const m = new Date().getMonth() + 1;
  if (m === 12 || m <= 2) return 'winter';
  if (m >= 6 && m <= 8) return 'summer';
  return 'spring';
}

function useQuestions() {
  const { t } = useUi();
  return [
    {
      key: 'occasion',
      title: t('stylist.qOccasion'),
      options: [
        { value: 'casual', icon: Shirt, label: t('stylist.casual'), hint: t('stylist.casualHint') },
        { value: 'office', icon: Briefcase, label: t('stylist.office'), hint: t('stylist.officeHint') },
        { value: 'evening', icon: Wine, label: t('stylist.evening'), hint: t('stylist.eveningHint') },
        { value: 'sport', icon: Dumbbell, label: t('stylist.sport'), hint: t('stylist.sportHint') },
      ],
    },
    {
      key: 'season',
      title: t('stylist.qSeason'),
      options: [
        { value: 'summer', icon: Sun, label: t('stylist.summer'), hint: t('stylist.summerHint') },
        { value: 'spring', icon: Leaf, label: t('stylist.spring'), hint: t('stylist.springHint') },
        { value: 'winter', icon: Snowflake, label: t('stylist.winter'), hint: t('stylist.winterHint') },
      ],
    },
    {
      key: 'palette',
      title: t('stylist.qPalette'),
      options: [
        { value: 'any', swatches: ['#F2F2EE', '#3F628F', '#6B4A30', '#1F1F1F'], label: t('stylist.paletteAny'), hint: t('stylist.paletteAnyHint') },
        { value: 'dark', swatches: ['#1F1F1F', '#1F2A44', '#3B3E44', '#6E1F2C'], label: t('stylist.paletteDark'), hint: t('stylist.paletteDarkHint') },
        { value: 'light', swatches: ['#F2F2EE', '#D9C9A9', '#A9C4DE', '#8E9196'], label: t('stylist.paletteLight'), hint: t('stylist.paletteLightHint') },
      ],
    },
    {
      key: 'budget',
      title: t('stylist.qBudget'),
      options: [
        { value: 1500000, icon: Wallet, label: t('stylist.upTo', { n: '1,5 mln' }), hint: t('stylist.budgetHintLow') },
        { value: 2500000, icon: Wallet, label: t('stylist.upTo', { n: '2,5 mln' }), hint: t('stylist.budgetHintMid') },
        { value: 4000000, icon: Wallet, label: t('stylist.upTo', { n: '4 mln' }), hint: t('stylist.budgetHintHigh') },
        { value: 0, icon: Sparkles, label: t('stylist.budgetAny'), hint: t('stylist.budgetHintAny') },
      ],
    },
  ];
}

function loadSaved() {
  try {
    return JSON.parse(sessionStorage.getItem(SAVE_KEY)) || null;
  } catch (_) {
    return null;
  }
}

/** One question per screen; a tap answers it and moves on. */
function QuestionStep({ question, index, total, value, onPick, onBack }) {
  const { t } = useUi();
  const odd = question.options.length % 2 === 1;
  return (
    <div key={question.key} className="animate-rise">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onBack} disabled={!onBack} aria-label={t('common.back')} className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-surface transition active:scale-90', !onBack && 'invisible')}>
          <ChevronLeft size={20} />
        </button>
        <div className="flex flex-1 gap-1.5">
          {Array.from({ length: total }).map((_, i) => (
            <span key={i} className={cx('h-1.5 flex-1 rounded-full transition-colors duration-300', i <= index ? 'bg-gold' : 'bg-line')} />
          ))}
        </div>
        <span className="w-10 shrink-0 text-right text-[12px] font-semibold text-sub">{index + 1}/{total}</span>
      </div>

      <h1 className="mt-6 font-display text-[27px] font-bold leading-tight sm:text-[34px]">{question.title}</h1>

      <div className="mt-5 grid grid-cols-2 gap-3">
        {question.options.map((o, i) => {
          const Icon = o.icon;
          const active = value === o.value;
          return (
            <button
              key={String(o.value)}
              type="button"
              onClick={() => onPick(o.value)}
              aria-pressed={active}
              className={cx(
                'flex min-h-[132px] flex-col items-start rounded-2xl border bg-surface p-4 text-left transition duration-200 active:scale-[0.97]',
                active ? 'border-gold shadow-[0_0_0_2px_rgb(var(--c-gold))]' : 'border-line hover:border-ink/30',
                odd && i === question.options.length - 1 && 'col-span-2 min-h-0'
              )}
            >
              {o.swatches ? (
                <span className="flex -space-x-1.5">
                  {o.swatches.map((c) => (
                    <span key={c} className="h-7 w-7 rounded-full border-2 border-surface shadow-sm" style={{ background: c }} />
                  ))}
                </span>
              ) : (
                <span className={cx('grid h-11 w-11 place-items-center rounded-xl', active ? 'bg-gold text-[#15171C]' : 'bg-gold-soft text-gold-dark')}>
                  <Icon size={21} />
                </span>
              )}
              <span className="mt-3 block text-[15.5px] font-bold">{o.label}</span>
              <span className="mt-0.5 block text-[12px] leading-snug text-sub">{o.hint}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function LookView({ look }) {
  const { t, tr } = useUi();
  return (
    <div key={look.title + look.total} className="animate-rise">
      {/* The whole outfit at a glance */}
      <div className="grid grid-cols-3 gap-2">
        {look.items.map((item) => (
          <ProductLink key={item.product._id} product={item.product} className="group relative block aspect-[3/4] overflow-hidden rounded-xl bg-photo">
            <img src={imageUrl(item.product.image)} alt={item.product.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 ease-soft group-hover:scale-[1.05]" />
            <span className="absolute bottom-1.5 left-1.5 rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-[#15171C]">{tr(item.slotLabel)}</span>
          </ProductLink>
        ))}
      </div>

      <div className="mt-3 flex gap-2.5 rounded-xl bg-gold-soft/60 p-3.5 text-[13px] leading-relaxed text-ink/85">
        <Sparkles size={16} className="mt-0.5 shrink-0 text-gold-dark" />
        <p>{tr(look.note)}</p>
      </div>

      {/* Shopping list */}
      <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        {look.items.map((item) => (
          <li key={item.product._id}>
            <ProductLink product={item.product} className="flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-black/[0.02]">
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-sub">{tr(item.slotLabel)}</span>
                <span className="mt-0.5 block truncate text-[14px] font-semibold">{tr(item.product.name)}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-sub">
                  <span className="h-3 w-3 shrink-0 rounded-full border border-line" style={{ background: item.colorHex }} />
                  {tr(item.color)}
                </span>
              </span>
              <span className={cx('shrink-0 text-[14px] font-extrabold', item.product.discountPercent > 0 && 'text-sale')}>{formatPrice(item.product.price)}</span>
              <ChevronRight size={17} className="shrink-0 text-sub" />
            </ProductLink>
          </li>
        ))}
        <li className="flex items-center justify-between bg-gold-soft/40 px-3.5 py-3">
          <span className="text-[13px] font-bold">{t('stylist.total')}</span>
          <span className="text-[17px] font-extrabold">{formatPrice(look.total)}</span>
        </li>
      </ul>
    </div>
  );
}

export default function Stylist() {
  const { t, tr } = useUi();
  const { isFavorite, toggleFavorite } = useShop();
  const questions = useQuestions();
  const [params, setParams] = useSearchParams();
  const baseId = params.get('base') || '';
  const baseColor = params.get('color') || '';

  // Coming back from a product page keeps the outfits on screen (same base product only).
  const saved = (() => {
    const s = loadSaved();
    return s && (s.baseId || '') === baseId ? s : null;
  })();
  // Nothing is pre-selected on the first visit; unanswered questions fall back to sensible defaults.
  const [answers, setAnswers] = useState(saved?.answers || {});
  const [step, setStep] = useState(saved?.result ? 'result' : 0);
  const [editing, setEditing] = useState(false); // changing one answer from the result screen
  const [result, setResult] = useState(saved?.result || null);
  const [round, setRound] = useState(saved?.round || 0);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [base, setBase] = useState(null);

  useEffect(() => {
    if (!baseId) return setBase(null);
    api.get(`/products/${baseId}`).then(({ data }) => setBase(data.product || null)).catch(() => setBase(null));
    return undefined;
  }, [baseId]);

  useEffect(() => {
    if (result) sessionStorage.setItem(SAVE_KEY, JSON.stringify({ answers, result, round, baseId }));
  }, [answers, result, round, baseId]);

  const build = async (nextAnswers, nextRound = 0) => {
    setStep('result');
    setLoading(true);
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const { data } = await api.post('/stylist', { occasion: 'casual', season: currentSeason(), palette: 'any', budget: 0, ...nextAnswers, round: nextRound, baseProductId: baseId || undefined, baseColor: baseColor || undefined });
      setResult(data);
      setRound(data.round ?? nextRound);
      setActive(0);
      haptic.success();
    } catch (e) {
      setError(errorMessage(e, t('common.loadError')));
    } finally {
      setLoading(false);
    }
  };

  const pick = (value) => {
    haptic.tap();
    const q = questions[step];
    const next = { ...answers, [q.key]: value };
    setAnswers(next);
    // A short pause so the tap is visible before the next screen.
    setTimeout(() => {
      if (editing || step === questions.length - 1) {
        setEditing(false);
        build(next, 0);
      } else {
        setStep(step + 1);
        window.scrollTo({ top: 0 });
      }
    }, 170);
  };

  const restart = () => {
    haptic.tap();
    setEditing(false);
    setStep(0);
  };

  const clearBase = () => {
    sessionStorage.removeItem(SAVE_KEY);
    params.delete('base');
    params.delete('color');
    setParams(params, { replace: true });
    setResult(null);
    setStep(0);
  };

  const look = result?.looks?.[active];
  const allFav = look ? look.items.every((i) => isFavorite(i.product._id)) : false;
  const likeAll = () => {
    haptic.success();
    look.items.forEach((i) => {
      const fav = isFavorite(i.product._id);
      if (allFav ? fav : !fav) toggleFavorite(i.product._id);
    });
  };
  const labelOf = (key) => questions.find((q) => q.key === key).options.find((o) => o.value === answers[key])?.label;

  return (
    <div className="container-page max-w-xl pb-10 pt-4 sm:pt-8">
      {base && (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-gold/40 bg-gold-soft/50 p-2.5">
          <img src={imageUrl(base.images?.[0])} alt="" className="h-12 w-10 shrink-0 rounded-md bg-photo object-cover" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold text-gold-dark">{t('stylist.basedOn')}</p>
            <p className="truncate text-[13.5px] font-semibold">
              {tr(base.name)}
              {baseColor && <span className="font-normal text-sub"> · {tr(baseColor)}</span>}
            </p>
          </div>
          <button type="button" onClick={clearBase} aria-label={t('common.close')} className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-black/5">
            <X size={18} />
          </button>
        </div>
      )}

      {step !== 'result' ? (
        <>
          {step === 0 && !editing && (
            <div className="mb-6 flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand text-[#CBA054]">
                <Sparkles size={20} />
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gold-dark">{t('stylist.eyebrow')}</p>
                <p className="text-[13px] text-sub">{t('stylist.intro')}</p>
              </div>
            </div>
          )}
          <QuestionStep
            question={questions[step]}
            index={step}
            total={questions.length}
            value={answers[questions[step].key]}
            onPick={pick}
            onBack={editing ? () => { setEditing(false); setStep('result'); } : step > 0 ? () => setStep(step - 1) : null}
          />
        </>
      ) : (
        <div>
          {/* What was chosen — tap any chip to change just that answer */}
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-display text-[24px] font-bold leading-tight sm:text-[30px]">{t('stylist.resultTitle')}</h1>
            <button type="button" onClick={restart} className="inline-flex shrink-0 items-center gap-1 text-[13px] font-bold text-gold-dark">
              <Pencil size={14} /> {t('stylist.restart')}
            </button>
          </div>
          <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
            {questions.map((q, i) => (
              <button
                key={q.key}
                type="button"
                onClick={() => {
                  haptic.tap();
                  setEditing(true);
                  setStep(i);
                }}
                className="chip shrink-0 gap-1.5"
              >
                {labelOf(q.key)} <Pencil size={12} className="text-sub" />
              </button>
            ))}
          </div>

          {error && (
            <div className="mt-5">
              <ErrorBox message={error} onRetry={() => build(answers, round)} retryLabel={t('common.retry')} />
            </div>
          )}

          {loading && (
            <div className="mt-5 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {[0, 1, 2].map((i) => <div key={i} className="skeleton aspect-[3/4] rounded-xl" />)}
              </div>
              <div className="skeleton h-16 rounded-xl" />
              <div className="skeleton h-40 rounded-xl" />
            </div>
          )}

          {!loading && !error && result && (
            <>
              {result.overBudget && <p className="mt-4 rounded-lg bg-warn-soft px-3 py-2.5 text-[13px] font-medium text-warn">{t('stylist.overBudget', { n: formatPrice(result.minTotal) })}</p>}
              {result.exhausted && <p className="mt-4 rounded-lg bg-black/[0.04] px-3 py-2.5 text-[13px] text-sub">{t('stylist.exhausted')}</p>}

              {result.looks.length === 0 ? (
                <div className="mt-5 rounded-xl border border-dashed border-line p-8 text-center">
                  <Shirt size={30} className="mx-auto text-sub" />
                  <p className="mt-2 text-sm text-sub">{t('stylist.empty')}</p>
                </div>
              ) : (
                <>
                  {/* One outfit at a time */}
                  <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-black/[0.05] p-1">
                    {result.looks.map((l, i) => (
                      <button
                        key={l.title + i}
                        type="button"
                        onClick={() => {
                          haptic.tap();
                          setActive(i);
                        }}
                        className={cx('rounded-lg px-1 py-2 text-center transition duration-200', i === active ? 'bg-surface shadow-sm' : 'text-sub')}
                      >
                        <span className="block truncate text-[12.5px] font-bold">{tr(l.title).replace(/ (obraz|variant)$/i, '')}</span>
                        <span className="block text-[11px] font-semibold">{formatPrice(l.total)}</span>
                      </button>
                    ))}
                  </div>

                  <div className="mt-3">{look && <LookView look={look} />}</div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    <button type="button" onClick={likeAll} className="btn-outline !px-2 text-[13px]">
                      <Heart size={16} className={cx(allFav && 'fill-sale text-sale')} /> {allFav ? t('stylist.liked') : t('stylist.likeAll')}
                    </button>
                    <button type="button" onClick={() => build(answers, result.exhausted ? 0 : round + 1)} className="btn-gold !px-2 text-[13px]">
                      <Shuffle size={16} /> {t('stylist.more')}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
