import crypto from 'node:crypto';

/** Throw this from any route; the error middleware turns it into JSON. */
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
export const badRequest = (msg, details) => new HttpError(400, msg, details);
export const unauthorized = (msg = 'Log in to continue.') => new HttpError(401, msg);
export const forbidden = (msg = 'You do not have access to this.') => new HttpError(403, msg);
export const notFound = (what = 'Resource') => new HttpError(404, `${what} not found.`);
export const conflict = (msg) => new HttpError(409, msg);

export function slugify(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .slice(0, 60);
}

export function uniqueSlug(text) {
  return `${slugify(text)}-${crypto.randomBytes(3).toString('hex')}`;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function orderCode() {
  const bytes = crypto.randomBytes(6);
  let s = '';
  for (const b of bytes) s += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return `HT-${s}`;
}

/** Remove secrets before sending a user to the client. */
export function publicUser(u) {
  if (!u) return null;
  const { password_hash, ...rest } = u;
  return { ...rest, is_active: !!rest.is_active };
}

/** Hide private Dor-Dam thresholds unless the viewer owns the product (or is admin). */
export function publicProduct(p, viewer) {
  if (!p) return null;
  const owner = viewer && (viewer.role === 'admin' || viewer.id === p.seller_id);
  const out = {
    ...p,
    is_active: !!p.is_active,
    is_featured: !!p.is_featured,
    dordam_enabled: !!p.dordam_enabled,
    group_enabled: !!p.group_enabled,
  };
  if (!owner) {
    delete out.floor_price;
    delete out.auto_accept_price;
  }
  return out;
}

export const nowSql = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
export const addHoursSql = (h) =>
  new Date(Date.now() + h * 3600_000).toISOString().replace('T', ' ').slice(0, 19);
