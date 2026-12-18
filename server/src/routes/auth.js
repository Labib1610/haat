import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { db } from '../db/index.js';
import { config } from '../config.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, signToken, setAuthCookie, clearAuthCookie } from '../middleware/auth.js';
import { publicUser, badRequest, unauthorized, conflict } from '../utils/index.js';

const r = Router();

// Brute-force protection on login/register
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.isTest ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Wait a few minutes and try again.' },
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'at least 2 characters').max(60),
  email: z.email('enter a valid email').transform((s) => s.toLowerCase()),
  password: z.string().min(8, 'at least 8 characters').max(100),
  role: z.enum(['customer', 'seller']).default('customer'),
  shop_name: z.string().trim().max(60).optional(),
});

r.post('/register', authLimiter, validate(registerSchema), (req, res) => {
  const { name, email, password, role, shop_name } = req.valid.body;
  if (role === 'seller' && !shop_name) throw badRequest('shop_name: sellers need a shop name');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw conflict('An account with this email already exists.');
  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare('INSERT INTO users (name, email, password_hash, role, shop_name) VALUES (?, ?, ?, ?, ?)')
    .run(name, email, hash, role, role === 'seller' ? shop_name : null);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  setAuthCookie(res, signToken(user));
  res.status(201).json({ user: publicUser(user) });
});

const loginSchema = z.object({ email: z.email(), password: z.string().min(1) });

r.post('/login', authLimiter, validate(loginSchema), (req, res) => {
  const { email, password } = req.valid.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) throw unauthorized('Email or password is incorrect.');
  if (!user.is_active) throw unauthorized('This account has been suspended. Contact support.');
  setAuthCookie(res, signToken(user));
  res.json({ user: publicUser(user) });
});

r.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

r.get('/me', (req, res) => {
  res.json({ user: publicUser(req.user) });
});

const profileSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  phone: z.string().trim().max(20).optional().nullable(),
  address: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().max(60).optional().nullable(),
  postal_code: z.string().trim().max(12).optional().nullable(),
  shop_name: z.string().trim().max(60).optional().nullable(),
  shop_bio: z.string().trim().max(400).optional().nullable(),
  avatar_url: z.string().trim().max(300).optional().nullable(),
});

r.patch('/me', requireAuth, validate(profileSchema), (req, res) => {
  const fields = Object.entries(req.valid.body).filter(([, v]) => v !== undefined);
  if (fields.length) {
    const sets = fields.map(([k]) => `${k} = @${k}`).join(', ');
    db.prepare(`UPDATE users SET ${sets} WHERE id = @id`).run({ ...Object.fromEntries(fields), id: req.user.id });
  }
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)) });
});

const passwordSchema = z.object({ current_password: z.string().min(1), new_password: z.string().min(8).max(100) });

r.patch('/me/password', requireAuth, validate(passwordSchema), (req, res) => {
  const { current_password, new_password } = req.valid.body;
  if (!bcrypt.compareSync(current_password, req.user.password_hash)) throw badRequest('Current password is incorrect.');
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(new_password, 10), req.user.id);
  res.json({ ok: true });
});

export default r;
