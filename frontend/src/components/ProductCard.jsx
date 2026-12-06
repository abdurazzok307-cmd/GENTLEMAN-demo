import { Link, useLocation } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useUi } from '../context/UiContext';
import { useShop } from '../context/ShopContext';
import { haptic } from '../telegram/telegram';
import { Rating, Reveal } from './ui';
import { formatPrice, imageUrl, cx } from '../utils/format';

/**
 * Link to a product that opens it as a window over the current page.
 * The current location is passed as `background`, so the page underneath stays in place
 * and closing the window returns exactly where the customer was.
 */
export function ProductLink({ product, className, children, ...rest }) {
  const location = useLocation();
  const background = location.state?.background || location;
  return (
    <Link to={`/product/${product.slug}`} state={{ background }} className={className} {...rest}>
      {children}
    </Link>
  );
}

/** Product card: photo, name, rating with review count, price. */
export function ProductCard({ product, className = '' }) {
  const { t, tr } = useUi();
  const { isFavorite, toggleFavorite } = useShop();
  const soldOut = product.totalStock <= 0;
  const favorite = isFavorite(product._id);

  return (
    <article className={cx('group relative', className)}>
      <ProductLink product={product} className="block">
        <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-photo transition-shadow duration-300 ease-soft group-hover:shadow-lift">
          <img
            src={imageUrl(product.images?.[0])}
            alt={product.name}
            loading="lazy"
            className={cx('h-full w-full object-cover transition-transform duration-500 ease-soft group-hover:scale-[1.05]', soldOut && 'opacity-55 grayscale')}
          />
          <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
            {product.discountPercent > 0 && <span className="rounded bg-sale px-1.5 py-0.5 text-[11px] font-extrabold text-white">−{product.discountPercent}%</span>}
            {soldOut && <span className="rounded bg-[#15171C]/85 px-1.5 py-0.5 text-[11px] font-bold text-white">{t('product.soldOut')}</span>}
          </div>
        </div>
        <h3 className="mt-2.5 line-clamp-2 min-h-[2.6em] text-[13px] font-medium leading-snug text-ink transition-colors group-hover:text-gold-dark sm:text-sm">{tr(product.name)}</h3>
        <div className="mt-1 min-h-[18px]">
          <Rating value={product.rating} count={product.reviewCount} />
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
          <span className={cx('text-[15px] font-extrabold sm:text-base', product.discountPercent > 0 && 'text-sale')}>{formatPrice(product.price)}</span>
          {product.oldPrice > product.price && <span className="whitespace-nowrap text-[11px] text-sub line-through">{formatPrice(product.oldPrice)}</span>}
        </div>
      </ProductLink>
      {/* Sits over the photo but outside the link, so a tap likes the product instead of opening it. */}
      <button
        type="button"
        aria-label={t('fav.toggle')}
        aria-pressed={favorite}
        onClick={() => {
          haptic.tap();
          toggleFavorite(product._id);
        }}
        className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full bg-white/85 text-ink shadow-sm backdrop-blur transition duration-200 hover:bg-white active:scale-90"
      >
        <Heart key={String(favorite)} size={17} className={cx(favorite && 'animate-bump fill-sale text-sale')} />
      </button>
    </article>
  );
}

/** 2 per row on phones, 3 on tablets, 4 on laptops and wider. Cards rise in one after another. */
export function ProductGrid({ products, className = '' }) {
  return (
    <div className={cx('grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4', className)}>
      {products.map((p, i) => (
        <Reveal key={p._id} delay={(i % 4) * 70}>
          <ProductCard product={p} />
        </Reveal>
      ))}
    </div>
  );
}
