import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, SearchX, SlidersHorizontal } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import { useShop } from '../../context/ShopContext';
import { useUi } from '../../context/UiContext';
import { ProductGrid } from '../../components/ProductCard';
import { EmptyState, ErrorBox, Modal, ProductGridSkeleton, Spinner } from '../../components/ui';
import { cx } from '../../utils/format';

const PAGE_SIZE = 12;
const SORTS = ['newest', 'popular', 'price_asc', 'price_desc', 'discount'];
const csv = (value) => (value ? value.split(',').filter(Boolean) : []);

function FilterPanel({ params, setParam, facets, t }) {
  const sizes = csv(params.get('sizes'));
  const colors = csv(params.get('colors'));
  const toggleIn = (key, list, value) => setParam(key, (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]).join(','));
  const [min, setMin] = useState(params.get('minPrice') || '');
  const [max, setMax] = useState(params.get('maxPrice') || '');
  useEffect(() => {
    setMin(params.get('minPrice') || '');
    setMax(params.get('maxPrice') || '');
  }, [params]);

  const applyPrice = (e) => {
    e.preventDefault();
    setParam({ minPrice: min.replace(/\D/g, ''), maxPrice: max.replace(/\D/g, '') });
  };
  const option = 'chip !min-h-[38px] !rounded-lg';

  return (
    <div className="space-y-6">
      <div>
        <h4 className="label">{t('filter.price')}</h4>
        <form onSubmit={applyPrice} className="flex items-center gap-2">
          <input className="input" inputMode="numeric" placeholder={t('filter.from')} value={min} onChange={(e) => setMin(e.target.value)} aria-label={t('filter.from')} />
          <span className="text-sub">—</span>
          <input className="input" inputMode="numeric" placeholder={t('filter.to')} value={max} onChange={(e) => setMax(e.target.value)} aria-label={t('filter.to')} />
          <button type="submit" className="btn-outline btn-sm shrink-0" aria-label={t('filter.apply')}>
            <Check size={16} />
          </button>
        </form>
      </div>

      {facets.sizes.length > 0 && (
        <div>
          <h4 className="label">{t('filter.size')}</h4>
          <div className="flex flex-wrap gap-2">
            {facets.sizes.map((s) => (
              <button key={s} type="button" onClick={() => toggleIn('sizes', sizes, s)} className={cx(option, sizes.includes(s) && 'chip-active')}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {facets.colors.length > 0 && (
        <div>
          <h4 className="label">{t('filter.color')}</h4>
          <div className="flex flex-wrap gap-2">
            {facets.colors.map((c) => (
              <button key={c.name} type="button" onClick={() => toggleIn('colors', colors, c.name)} className={cx(option, colors.includes(c.name) && 'chip-active')}>
                <span className="h-4 w-4 rounded-full border border-black/15" style={{ background: c.hex }} />
                {c.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
        <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--c-gold))]" checked={params.get('discount') === '1'} onChange={(e) => setParam('discount', e.target.checked ? '1' : '')} />
        {t('filter.discountOnly')}
      </label>
      <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
        <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--c-gold))]" checked={params.get('inStock') === '1'} onChange={(e) => setParam('inStock', e.target.checked ? '1' : '')} />
        {t('filter.inStock')}
      </label>
    </div>
  );
}

export default function Catalog() {
  const { t, tr } = useUi();
  const { categories } = useShop();
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ total: 0, hasMore: false, page: 1 });
  const [facets, setFacets] = useState({ sizes: [], colors: [], minPrice: 0, maxPrice: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState(false);

  const query = params.toString();
  const category = params.get('category') || '';
  const sort = SORTS.includes(params.get('sort')) ? params.get('sort') : 'newest';

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    const patch = typeof key === 'object' ? key : { [key]: value };
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };

  const fetchPage = (page) => api.get('/products', { params: { ...Object.fromEntries(params), sort, page, limit: PAGE_SIZE } });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchPage(1)
      .then(({ data }) => {
        if (!active) return;
        setItems(data.items);
        setMeta({ total: data.total, hasMore: data.hasMore, page: 1 });
      })
      .catch((e) => active && setError(errorMessage(e, t('common.loadError'))))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    api
      .get('/products/facets', { params: { category } })
      .then(({ data }) => setFacets(data))
      .catch(() => {});
  }, [category]);

  const loadMore = () => {
    setLoadingMore(true);
    fetchPage(meta.page + 1)
      .then(({ data }) => {
        setItems((list) => [...list, ...data.items]);
        setMeta({ total: data.total, hasMore: data.hasMore, page: data.page });
      })
      .catch((e) => setError(errorMessage(e, t('common.loadError'))))
      .finally(() => setLoadingMore(false));
  };

  const activeCategory = categories.find((c) => c.slug === category);
  const filterCount = useMemo(() => ['minPrice', 'maxPrice', 'sizes', 'colors', 'discount', 'inStock', 'featured'].filter((k) => params.get(k)).length, [params]);
  const title = params.get('q') ? `«${params.get('q')}»` : (activeCategory && tr(activeCategory.name)) || (params.get('discount') ? t('nav.discounts') : t('catalog.allProducts'));
  const clearFilters = () => setParams(category ? { category } : {}, { replace: true });

  return (
    <div className="container-page pt-5">
      <div className="mb-4 flex items-end justify-between gap-3 border-b border-line pb-3">
        <div>
          <p className="eyebrow">{t('nav.catalog')}</p>
          <h1 className="mt-1 font-display text-2xl font-bold sm:text-[32px]">{title}</h1>
        </div>
        {!loading && <span className="shrink-0 pb-1 text-[13px] font-medium text-sub">{t('catalog.count', { n: meta.total })}</span>}
      </div>

      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        <button type="button" onClick={() => setParam('category', '')} className={cx('chip', !category && 'chip-active')}>
          {t('common.allShort')}
        </button>
        {categories.map((c) => (
          <button key={c._id} type="button" onClick={() => setParam('category', c.slug)} className={cx('chip', category === c.slug && 'chip-active')}>
            {tr(c.name)}
          </button>
        ))}
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setSheet(true)} className="chip">
          <SlidersHorizontal size={15} /> {t('filter.title')}
          {filterCount > 0 && <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-gold px-1 text-[10px] font-extrabold text-[#15171C]">{filterCount}</span>}
        </button>
        <select value={sort} onChange={(e) => setParam('sort', e.target.value === 'newest' ? '' : e.target.value)} className="chip max-w-[210px] cursor-pointer outline-none" aria-label={t('sort.title')}>
          {SORTS.map((s) => (
            <option key={s} value={s}>
              {t(`sort.${s}`)}
            </option>
          ))}
        </select>
        {filterCount > 0 && (
          <button type="button" onClick={clearFilters} className="text-[13px] font-bold text-gold-dark">
            {t('filter.clear')}
          </button>
        )}
      </div>

      {error && <ErrorBox message={error} retryLabel={t('common.retry')} />}
      {loading ? (
        <ProductGridSkeleton />
      ) : items.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={t('catalog.empty')}
          text={t('catalog.emptyText')}
          action={
            <button type="button" className="btn-outline" onClick={() => setParams({}, { replace: true })}>
              {t('filter.clear')}
            </button>
          }
        />
      ) : (
        <>
          <ProductGrid products={items} />
          {meta.hasMore && (
            <div className="mt-9 flex justify-center">
              <button type="button" className="btn-outline min-w-[220px]" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? <Spinner size={18} /> : t('catalog.loadMore', { n: Math.min(PAGE_SIZE, meta.total - items.length) })}
              </button>
            </div>
          )}
        </>
      )}

      <Modal
        open={sheet}
        onClose={() => setSheet(false)}
        title={t('filter.title')}
        footer={
          <>
            <button type="button" className="btn-outline flex-1" onClick={clearFilters}>
              {t('filter.clear')}
            </button>
            <button type="button" className="btn-primary flex-1" onClick={() => setSheet(false)}>
              {t('filter.show', { n: meta.total })}
            </button>
          </>
        }
      >
        <FilterPanel params={params} setParam={setParam} facets={facets} t={t} />
      </Modal>
    </div>
  );
}
