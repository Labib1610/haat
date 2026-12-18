export const taka = (n) => `৳${Number(n || 0).toLocaleString('en-IN')}`;

// SQLite stores UTC "YYYY-MM-DD HH:MM:SS"
export const toDate = (s) => (s ? new Date(s.includes('T') ? s : `${s.replace(' ', 'T')}Z`) : null);

export const shortDate = (s) => toDate(s)?.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) ?? '';
export const dateTime = (s) => toDate(s)?.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) ?? '';
export const clock = (s) => toDate(s)?.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) ?? '';

export function timeLeft(s) {
  const ms = toDate(s) - Date.now();
  if (ms <= 0) return 'expired';
  const h = Math.floor(ms / 3600_000);
  const m = Math.floor((ms % 3600_000) / 60_000);
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
}

export function relative(s) {
  const diff = (Date.now() - toDate(s)) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return shortDate(s);
}

export const ORDER_STEPS = [
  ['paid', 'Payment received'],
  ['processing', 'Being packed'],
  ['shipped', 'Shipped'],
  ['out_for_delivery', 'Out for delivery'],
  ['delivered', 'Delivered'],
];

export const STATUS_STYLE = {
  pending_payment: 'bg-mustard-soft text-ink',
  paid: 'bg-mist-2 text-ink',
  processing: 'bg-mist-2 text-ink',
  shipped: 'bg-ink text-white',
  out_for_delivery: 'bg-ink text-white',
  delivered: 'bg-paddy-soft text-paddy',
  cancelled: 'bg-sindoor-soft text-sindoor',
};

export const OFFER_STYLE = {
  pending: ['Waiting for seller', 'bg-mustard-soft text-ink'],
  countered: ['Counter-offer', 'bg-mustard text-ink'],
  accepted: ['Deal', 'bg-paddy text-white'],
  rejected: ['Declined', 'bg-sindoor-soft text-sindoor'],
  expired: ['Expired', 'bg-mist-2 text-ink-3'],
  used: ['Purchased', 'bg-paddy-soft text-paddy'],
  cancelled: ['Withdrawn', 'bg-mist-2 text-ink-3'],
};
