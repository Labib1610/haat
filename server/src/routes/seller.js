// Seller workspace: product management, stock, incoming orders, stats. Admins can act on everything.
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { validate } from '../middleware/validate.js';
import { requireRole } from '../middleware/auth.js';
import { STATUS_LABEL } from '../services/orders.js';
import { notifyMany } from '../services/notifications.js';
import { publicProduct, uniqueSlug, notFound, forbidden, badRequest } from '../utils/index.js';

const r = Router();
r.use(requireRole('seller', 'admin'));

const scope = (user) => (user.role === 'admin' ? { sql: '1=1', args: [] } : { sql: 'p.seller_id = ?', args: [user.id] });

r.get('/stats', (req, res) => {
  const admin = req.user.role === 'admin';
  // where('stock <= 3') -> "WHERE seller_id = @id AND stock <= 3" (admins see the whole platform)
  const where = (...conds) => {
    const all = [...(admin ? [] : ['seller_id = @id']), ...conds];
    return all.length ? `WHERE ${all.join(' AND ')}` : '';
  };
  const p = admin ? {} : { id: req.user.id };
  const n = (sql) => db.prepare(sql).get(p).n;
  res.json({
    products: n(`SELECT COUNT(*) n FROM products ${where()}`),
    lowStock: n(`SELECT COUNT(*) n FROM products ${where('stock <= 3', 'is_active = 1')}`),
    revenue: n(`SELECT COALESCE(SUM(total),0) n FROM orders ${where("payment_status = 'paid'", "status != 'cancelled'")}`),
    toShip: n(`SELECT COUNT(*) n FROM orders ${where("status IN ('paid','processing')")}`),
    openOffers: n(`SELECT COUNT(*) n FROM offers ${where("status = 'pending'")}`),
    dealsWon: n(`SELECT COUNT(*) n FROM offers ${where("status IN ('accepted','used')")}`),
    topProducts: db.prepare(`SELECT oi.title, SUM(oi.quantity) AS units, SUM(oi.unit_price * oi.quantity) AS revenue
                             FROM order_items oi JOIN orders o ON o.id = oi.order_id
                             ${where("o.payment_status = 'paid'", "o.status != 'cancelled'", "o.created_at >= date('now','-30 days')").replace('seller_id', 'o.seller_id')}
                             GROUP BY oi.title ORDER BY revenue DESC LIMIT 5`).all(p),
    dordam: db.prepare(`SELECT COUNT(*) AS offers,
                               SUM(status IN ('accepted','used')) AS deals,
                               SUM(decided_by = 'auto') AS answered_by_assistant,
                               ROUND(AVG(CASE WHEN status IN ('accepted','used') THEN 100.0 * (list_price - amount) / list_price END), 1) AS avg_discount
                        FROM offers ${where()}`).get(p),
    followers: admin ? db.prepare('SELECT COUNT(*) n FROM follows').get().n : db.prepare('SELECT COUNT(*) n FROM follows WHERE seller_id = ?').get(req.user.id).n,
    salesByDay: db.prepare(`SELECT date(created_at) AS day, SUM(total) AS total, COUNT(*) AS orders FROM orders
                            ${where("payment_status = 'paid'", "status != 'cancelled'", "created_at >= date('now','-13 days')")}
                            GROUP BY day ORDER BY day`).all(p),
  });
});

r.get('/products', (req, res) => {
  const s = scope(req.user);
  const rows = db.prepare(`SELECT p.*, c.name AS category_name, u.shop_name FROM products p
                           JOIN categories c ON c.id = p.category_id JOIN users u ON u.id = p.seller_id
                           WHERE ${s.sql} ORDER BY p.updated_at DESC`).all(...s.args);
  res.json({ products: rows.map((p) => publicProduct(p, req.user)) });
});

// Field rules shared by create (POST) and update (PATCH). No defaults here:
// zod's .partial() keeps defaults, which would silently reset fields on update.
const productFields = z.object({
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().max(3000),
  category_id: z.coerce.number().int().positive(),
  price: z.coerce.number().int().min(1).max(10_000_000),
  stock: z.coerce.number().int().min(0).max(100_000),
  image_url: z.string().trim().max(400).optional().nullable(),
  origin: z.string().trim().max(80).optional().nullable(),
  is_active: z.boolean(),
  is_featured: z.boolean(),
  dordam_enabled: z.boolean(),
  floor_price: z.coerce.number().int().min(1).optional().nullable(),
  auto_accept_price: z.coerce.number().int().min(1).optional().nullable(),
  dordam_mode: z.enum(['auto', 'manual']),
  group_enabled: z.boolean(),
  group_size: z.coerce.number().int().min(2).max(20).optional().nullable(),
  group_price: z.coerce.number().int().min(1).optional().nullable(),
  image_credit: z.string().trim().max(200).optional().nullable(),
});
const createSchema = productFields.extend({
  description: productFields.shape.description.default(''),
  is_active: z.boolean().default(true),
  is_featured: z.boolean().default(false),
  dordam_enabled: z.boolean().default(false),
  dordam_mode: z.enum(['auto', 'manual']).default('auto'),
  group_enabled: z.boolean().default(false),
});
const updateSchema = productFields.partial();

function checkDordam(d, price) {
  if (d.group_enabled) {
    if (!d.group_size || !d.group_price) throw badRequest('group_size: set a group size and group price for Haat Together');
    if (d.group_price >= price) throw badRequest('group_price: must be below the list price');
  }
  if (!d.dordam_enabled || d.dordam_mode === 'manual') return;
  const { floor_price: f, auto_accept_price: a } = d;
  if (f != null && f >= price) throw badRequest('floor_price: must be below the list price');
  if (a != null && a >= price) throw badRequest('auto_accept_price: must be below the list price');
  if (f != null && a != null && a < f) throw badRequest('auto_accept_price: must be at or above the floor price');
}

const toRow = (d) => ({
  ...d,
  is_active: d.is_active ? 1 : 0,
  is_featured: d.is_featured ? 1 : 0,
  dordam_enabled: d.dordam_enabled ? 1 : 0,
  image_url: d.image_url || null,
  origin: d.origin || null,
  dordam_mode: d.dordam_mode || 'auto',
  floor_price: d.dordam_enabled && d.dordam_mode !== 'manual' ? d.floor_price ?? null : null,
  auto_accept_price: d.dordam_enabled && d.dordam_mode !== 'manual' ? d.auto_accept_price ?? null : null,
  group_enabled: d.group_enabled ? 1 : 0,
  group_size: d.group_enabled ? d.group_size ?? null : null,
  group_price: d.group_enabled ? d.group_price ?? null : null,
  image_credit: d.image_credit || null,
});

r.post('/products', validate(createSchema), (req, res) => {
  const d = req.valid.body;
  checkDordam(d, d.price);
  if (!db.prepare('SELECT 1 FROM categories WHERE id = ?').get(d.category_id)) throw badRequest('category_id: unknown category');
  if (req.user.role !== 'admin') d.is_featured = false;
  const row = toRow(d);
  const info = db.prepare(`INSERT INTO products (seller_id, category_id, title, slug, description, price, stock, image_url, image_credit, origin,
                            is_active, is_featured, dordam_enabled, dordam_mode, floor_price, auto_accept_price, group_enabled, group_size, group_price)
                           VALUES (@seller_id, @category_id, @title, @slug, @description, @price, @stock, @image_url, @image_credit, @origin,
                            @is_active, @is_featured, @dordam_enabled, @dordam_mode, @floor_price, @auto_accept_price, @group_enabled, @group_size, @group_price)`)
    .run({ ...row, seller_id: req.user.id, slug: uniqueSlug(d.title) });
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid);
  if (product.is_active) {
    // Tell followers about the new piece
    const followers = db.prepare('SELECT user_id FROM follows WHERE seller_id = ?').all(req.user.id).map((f) => f.user_id);
    notifyMany(followers, { kind: 'follow', title: `New from ${req.user.shop_name || req.user.name}`, body: product.title, link: `/product/${product.slug}` });
  }
  res.status(201).json({ product: publicProduct(product, req.user) });
});

function ownProduct(user, id) {
  const p = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!p) throw notFound('Product');
  if (user.role !== 'admin' && p.seller_id !== user.id) throw forbidden();
  return p;
}

r.patch('/products/:id', validate(updateSchema), (req, res) => {
  const p = ownProduct(req.user, Number(req.params.id));
  const d = { ...p, dordam_enabled: !!p.dordam_enabled, is_active: !!p.is_active, is_featured: !!p.is_featured, ...req.valid.body };
  if (req.user.role !== 'admin') d.is_featured = !!p.is_featured;
  checkDordam(d, d.price);
  const row = toRow(d);
  db.prepare(`UPDATE products SET category_id=@category_id, title=@title, description=@description, price=@price, stock=@stock,
              image_url=@image_url, image_credit=@image_credit, origin=@origin, is_active=@is_active, is_featured=@is_featured,
              dordam_enabled=@dordam_enabled, dordam_mode=@dordam_mode, floor_price=@floor_price, auto_accept_price=@auto_accept_price,
              group_enabled=@group_enabled, group_size=@group_size, group_price=@group_price, updated_at=datetime('now') WHERE id=@id`).run({ ...row, id: p.id });
  if (row.price < p.price && row.is_active) {
    // Price drop → everyone who saved this item hears about it
    const savers = db.prepare('SELECT user_id FROM wishlists WHERE product_id = ?').all(p.id).map((w) => w.user_id);
    const t = (n) => `৳${n.toLocaleString('en-IN')}`;
    notifyMany(savers, { kind: 'price', title: `Price drop: ${row.title}`, body: `Now ${t(row.price)} (was ${t(p.price)}).`, link: `/product/${p.slug}` });
  }
  res.json({ product: publicProduct(db.prepare('SELECT * FROM products WHERE id = ?').get(p.id), req.user) });
});

r.patch('/products/:id/stock', validate(z.object({ stock: z.coerce.number().int().min(0).max(100_000) })), (req, res) => {
  const p = ownProduct(req.user, Number(req.params.id));
  db.prepare("UPDATE products SET stock = ?, updated_at = datetime('now') WHERE id = ?").run(req.valid.body.stock, p.id);
  res.json({ product: publicProduct(db.prepare('SELECT * FROM products WHERE id = ?').get(p.id), req.user) });
});

/** Products with order history are archived (hidden) instead of deleted, to keep receipts intact. */
r.delete('/products/:id', (req, res) => {
  const p = ownProduct(req.user, Number(req.params.id));
  const used = db.prepare('SELECT 1 FROM order_items WHERE product_id = ? LIMIT 1').get(p.id);
  if (used) {
    db.prepare("UPDATE products SET is_active = 0, updated_at = datetime('now') WHERE id = ?").run(p.id);
    return res.json({ archived: true });
  }
  db.prepare('DELETE FROM products WHERE id = ?').run(p.id);
  res.json({ deleted: true });
});

r.get('/orders', (req, res) => {
  const admin = req.user.role === 'admin';
  const rows = db.prepare(`SELECT o.*, b.name AS buyer_name, s.shop_name,
                             (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) AS item_count
                           FROM orders o JOIN users b ON b.id = o.buyer_id JOIN users s ON s.id = o.seller_id
                           WHERE ${admin ? '1=1' : 'o.seller_id = ?'} ORDER BY o.id DESC LIMIT 200`).all(...(admin ? [] : [req.user.id]));
  res.json({ orders: rows.map((o) => ({ ...o, status_label: STATUS_LABEL[o.status] })) });
});

export default r;
