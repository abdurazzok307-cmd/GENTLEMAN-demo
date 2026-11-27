import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Minus, Plus, Star, X } from 'lucide-react';
import logoUrl from '../assets/logo.jpg';
import { STATUS_STYLES, cx, imageUrl } from '../utils/format';

/** Brand mark. To use the original logo, replace src/assets/logo.svg (see README). */
export function Logo({ size = 36, withText = true, className = '' }) {
  return (
    <span className={cx('inline-flex items-center gap-2.5', className)}>
      <span className="inline-block shrink-0 overflow-hidden rounded-[22%] bg-black" style={{ width: size, height: size }}>
        <img src={logoUrl} alt="GENTLEMAN" width={size} height={size} className="h-full w-full scale-[1.45] object-cover" />
      </span>
      {withText && <span className="font-display text-[17px] font-bold tracking-[0.14em] text-ink">GENTLEMAN</span>}
    </span>
  );
}

/**
 * Scroll reveal — the one entrance animation used across the whole app.
 * Children rise into place the first time they enter the viewport; `delay` staggers siblings.
 */
export function Reveal({ children, delay = 0, as: Tag = 'div', className = '', ...rest }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.05 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <Tag ref={ref} className={cx('reveal', visible && 'is-visible', className)} style={{ '--reveal-delay': `${delay}ms` }} {...rest}>
      {children}
    </Tag>
  );
}

export function Spinner({ size = 22, className = '' }) {
  return <Loader2 size={size} className={cx('animate-spin text-sub', className)} />;
}

export function PageLoader({ label }) {
  return (
    <div className="flex min-h-[40vh] animate-fade-in flex-col items-center justify-center gap-3 text-sub">
      <Spinner size={28} className="!text-gold" />
      {label && <span className="text-sm">{label}</span>}
    </div>
  );
}

export const Skeleton = ({ className = '' }) => <div className={cx('skeleton', className)} />;

export function ProductGridSkeleton({ count = 8 }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <Skeleton className="aspect-[3/4] w-full" />
          <Skeleton className="mt-3 h-4 w-4/5" />
          <Skeleton className="mt-2 h-4 w-2/5" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="flex animate-rise flex-col items-center justify-center px-6 py-14 text-center">
      {Icon && (
        <div className="mb-4 grid h-16 w-16 place-items-center rounded-full bg-muted text-sub">
          <Icon size={28} strokeWidth={1.6} />
        </div>
      )}
      <h3 className="text-base font-bold">{title}</h3>
      {text && <p className="mt-1.5 max-w-sm text-sm text-sub">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorBox({ message, onRetry, retryLabel = 'Qayta urinish' }) {
  return (
    <div className="animate-fade-in rounded-lg border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger">
      <span>{message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="ml-3 font-bold underline">
          {retryLabel}
        </button>
      )}
    </div>
  );
}

export function StatusBadge({ status, label }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold', STATUS_STYLES[status] || 'bg-muted text-sub')}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label || status}
    </span>
  );
}

export function Badge({ tone = 'gray', children }) {
  const tones = {
    gray: 'bg-muted text-sub',
    green: 'bg-ok-soft text-ok',
    red: 'bg-danger-soft text-danger',
    amber: 'bg-warn-soft text-warn',
    gold: 'bg-gold-soft text-gold-dark',
  };
  return <span className={cx('inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-bold', tones[tone])}>{children}</span>;
}

/** One star + numeric rating + review count, e.g. ★ 4.8 (12). */
export function Rating({ value, count, size = 'sm', countLabel }) {
  if (!count) return null;
  const big = size === 'lg';
  return (
    <span className={cx('inline-flex items-center gap-1 text-sub', big ? 'text-sm' : 'text-xs')}>
      <Star size={big ? 16 : 13} className="fill-gold text-gold" />
      <span className="font-bold text-ink">{Number(value).toFixed(1)}</span>
      <span>{countLabel || `(${count})`}</span>
    </span>
  );
}

export function Avatar({ src, name = '', size = 36, className = '' }) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
  return src ? (
    <img src={imageUrl(src)} alt={name} width={size} height={size} className={cx('shrink-0 rounded-full object-cover', className)} style={{ width: size, height: size }} />
  ) : (
    <span className={cx('grid shrink-0 place-items-center rounded-full bg-brand font-bold text-[#E2C38A]', className)} style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials || '?'}
    </span>
  );
}

export function QuantityStepper({ value, onChange, min = 1, max = 20, size = 'md' }) {
  const box = size === 'sm' ? 'h-8 w-8' : 'h-11 w-11';
  return (
    <div className="inline-flex items-center rounded-lg border border-line bg-surface">
      <button type="button" aria-label="−" disabled={value <= min} onClick={() => onChange(value - 1)} className={cx(box, 'grid place-items-center transition active:scale-90 disabled:opacity-30')}>
        <Minus size={16} />
      </button>
      <span key={value} className="min-w-[28px] animate-fade-in text-center text-sm font-bold tabular-nums">
        {value}
      </span>
      <button type="button" aria-label="+" disabled={value >= max} onClick={() => onChange(value + 1)} className={cx(box, 'grid place-items-center transition active:scale-90 disabled:opacity-30')}>
        <Plus size={16} />
      </button>
    </div>
  );
}

/** Locks page scroll while an overlay is open and closes it on Escape. */
export function useOverlay(open, onClose) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);
}

/** Centered dialog on desktop, bottom sheet on phones. */
export function Modal({ open, onClose, title, children, footer, wide = false }) {
  useOverlay(open, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fade-in bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cx('relative flex max-h-[92dvh] w-full animate-sheet-up flex-col rounded-t-2xl bg-surface shadow-pop sm:animate-pop-in sm:rounded-xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h3 className="text-base font-bold">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Yopish" className="icon-btn -mr-2">
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3.5 pb-safe">{footer}</div>}
      </div>
    </div>
  );
}

export function Pagination({ page, pages, onChange }) {
  if (!pages || pages <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 pt-4 text-sm">
      <button type="button" className="btn-outline btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="←">
        <ChevronLeft size={16} />
      </button>
      <span className="px-1 font-medium text-sub">
        {page} / {pages}
      </span>
      <button type="button" className="btn-outline btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="→">
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

export function Field({ label, error, hint, children, className = '' }) {
  return (
    <label className={cx('block', className)}>
      {label && <span className="label">{label}</span>}
      {children}
      {error ? <span className="mt-1 block text-xs font-medium text-danger">{error}</span> : hint ? <span className="mt-1 block text-xs text-sub">{hint}</span> : null}
    </label>
  );
}

export function Toggle({ checked, onChange, label, disabled }) {
  return (
    <label className={cx('inline-flex cursor-pointer items-center gap-2.5 text-sm', disabled && 'cursor-not-allowed opacity-50')}>
      <span className={cx('relative h-6 w-11 rounded-full transition-colors duration-200', checked ? 'bg-primary' : 'bg-line')}>
        <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-200 ease-soft', checked ? 'left-[22px]' : 'left-0.5')} />
      </span>
      {label}
    </label>
  );
}
