// Small presentational building blocks used across pages.
import { Star, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import { Link } from 'react-router-dom';
import { taka, STATUS_STYLE, OFFER_STYLE } from '../lib/format';

export function Logo({ className }) {
  return (
    <Link to="/" className={clsx('flex items-center gap-2.5', className)} aria-label="Haat home">
      <svg viewBox="0 0 64 64" className="size-9 shrink-0" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="#1C2340" />
        <rect x="12" y="12" width="40" height="40" rx="9" fill="none" stroke="#E8B321" strokeWidth="3.5" strokeDasharray="6 5" strokeLinecap="round" />
        <circle cx="32" cy="32" r="7" fill="#E8B321" />
      </svg>
      <span className="font-display text-2xl font-bold leading-none" style={{ fontStretch: '118%' }}>
        Haat<span className="ml-1.5 text-base font-medium text-ink-3">হাট</span>
      </span>
    </Link>
  );
}

export function Rating({ value = 0, count, size = 14 }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm text-ink-2" aria-label={`Rated ${value} out of 5`}>
      <Star size={size} className="fill-mustard text-mustard" aria-hidden="true" />
      <span className="num font-semibold">{Number(value).toFixed(1)}</span>
      {count != null && <span className="text-ink-3">({count})</span>}
    </span>
  );
}

export function Price({ amount, list, className }) {
  const deal = list && list > amount;
  return (
    <span className={clsx('inline-flex items-baseline gap-2', className)}>
      <span className="num font-bold">{taka(amount)}</span>
      {deal && <span className="num text-sm text-ink-3 line-through">{taka(list)}</span>}
    </span>
  );
}

export function StatusChip({ status, label }) {
  return <span className={clsx('chip', STATUS_STYLE[status])}>{label || status}</span>;
}

export function OfferChip({ status }) {
  const [label, style] = OFFER_STYLE[status] || [status, 'bg-mist-2'];
  return <span className={clsx('chip', style)}>{label}</span>;
}

export function Spinner({ className, label = 'Loading' }) {
  return (
    <div className={clsx('flex items-center justify-center gap-2 py-16 text-ink-3', className)} role="status">
      <Loader2 className="animate-spin" size={20} aria-hidden="true" /> <span className="text-sm">{label}…</span>
    </div>
  );
}

export function Empty({ title, children, action }) {
  return (
    <div className="tile flex flex-col items-center gap-3 px-6 py-14 text-center">
      <div className="stitch size-14 rounded-2xl" aria-hidden="true" />
      <h3 className="text-xl font-semibold">{title}</h3>
      {children && <p className="max-w-md text-ink-2">{children}</p>}
      {action}
    </div>
  );
}

export function PageHeader({ title, children, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
        {children && <p className="mt-2 max-w-2xl text-ink-2">{children}</p>}
      </div>
      {actions}
    </div>
  );
}

export function ProductImage({ src, alt, className }) {
  return (
    <img src={src || '/favicon.svg'} alt={alt} loading="lazy" decoding="async"
      className={clsx('size-full object-cover', className)} />
  );
}

export function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null;
  return (
    <nav className="mt-8 flex items-center justify-center gap-2" aria-label="Pagination">
      <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
      <span className="num px-3 text-sm text-ink-2">Page {page} of {pages}</span>
      <button className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
    </nav>
  );
}
