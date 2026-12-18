// JWT stored in an httpOnly cookie (not readable by JS => safer against XSS token theft).
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { db } from '../db/index.js';
import { unauthorized, forbidden } from '../utils/index.js';

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

export function setAuthCookie(res, token) {
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd, // HTTPS-only cookie in production
    maxAge: 7 * 24 * 3600 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(config.cookieName, { path: '/' });
}

const findUser = db.prepare('SELECT * FROM users WHERE id = ?');

/** Resolve a user from a raw JWT (also used by Socket.io). Returns null if invalid. */
export function userFromToken(token) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = findUser.get(payload.sub);
    return user && user.is_active ? user : null;
  } catch {
    return null;
  }
}

/** Attaches req.user when a valid cookie / bearer token is present. Never blocks. */
export function attachUser(req, _res, next) {
  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : null;
  req.user = userFromToken(req.cookies?.[config.cookieName] || bearer);
  next();
}

export function requireAuth(req, _res, next) {
  if (!req.user) return next(unauthorized());
  next();
}

/** requireRole('seller', 'admin') */
export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  if (!roles.includes(req.user.role)) return next(forbidden());
  next();
};
