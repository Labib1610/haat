// Admin-only: platform stats and user management.
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { validate } from '../middleware/validate.js';
import { requireRole } from '../middleware/auth.js';
import { publicUser, notFound, badRequest } from '../utils/index.js';

const r = Router();
r.use(requireRole('admin'));

r.get('/stats', (_req, res) => {
  const one = (sql) => db.prepare(sql).get().n;
  res.json({
    users: one('SELECT COUNT(*) n FROM users'),
    customers: one("SELECT COUNT(*) n FROM users WHERE role='customer'"),
    sellers: one("SELECT COUNT(*) n FROM users WHERE role='seller'"),
    products: one('SELECT COUNT(*) n FROM products WHERE is_active = 1'),
    orders: one('SELECT COUNT(*) n FROM orders'),
    gmv: one("SELECT COALESCE(SUM(total),0) n FROM orders WHERE payment_status='paid' AND status != 'cancelled'"),
    dordamSavings: one("SELECT COALESCE(SUM(savings),0) n FROM orders WHERE payment_status='paid'"),
    offers: one('SELECT COUNT(*) n FROM offers'),
    dealRate: db.prepare(`SELECT ROUND(100.0 * SUM(status IN ('accepted','used')) / MAX(COUNT(*),1)) n FROM offers
                          WHERE status NOT IN ('pending','countered')`).get().n || 0,
    openSupport: one(`SELECT COUNT(DISTINCT c.id) n FROM conversations c JOIN messages m ON m.conversation_id = c.id
                      WHERE c.kind='support' AND m.read_at IS NULL AND m.sender_id = c.buyer_id`),
  });
});

r.get('/users', (req, res) => {
  const q = String(req.query.q || '').trim();
  const rows = db.prepare(`SELECT * FROM users ${q ? 'WHERE name LIKE @q OR email LIKE @q OR shop_name LIKE @q' : ''}
                           ORDER BY id DESC LIMIT 200`).all(q ? { q: `%${q}%` } : {});
  res.json({ users: rows.map(publicUser) });
});

const patchSchema = z.object({ role: z.enum(['customer', 'seller', 'admin']).optional(), is_active: z.boolean().optional() });

r.patch('/users/:id', validate(patchSchema), (req, res) => {
  const id = Number(req.params.id);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!u) throw notFound('User');
  if (id === req.user.id) throw badRequest('You cannot change your own role or status.');
  const { role = u.role, is_active = !!u.is_active } = req.valid.body;
  db.prepare('UPDATE users SET role = ?, is_active = ?, shop_name = COALESCE(shop_name, CASE WHEN ? = \'seller\' THEN name || \'\'\'s shop\' END) WHERE id = ?')
    .run(role, is_active ? 1 : 0, role, id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id)) });
});

export default r;
