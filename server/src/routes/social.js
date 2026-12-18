// Social + personal features: wishlist, following shops, feed, notification centre.
import { Router } from 'express';
import { db } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { notify } from '../services/notifications.js';
import { publicProduct, notFound, badRequest } from '../utils/index.js';

const r = Router();
r.use(requireAuth);

const PRODUCT_SELECT = `SELECT p.*, c.name AS category_name, c.slug AS category_slug, u.shop_name, u.name AS seller_name
                        FROM products p JOIN categories c ON c.id = p.category_id JOIN users u ON u.id = p.seller_id`;

// ── Wishlist ─────────────────────────────────────────────────────────
r.get('/wishlist', (req, res) => {
  const items = db.prepare(`${PRODUCT_SELECT} JOIN wishlists w ON w.product_id = p.id
                            WHERE w.user_id = ? AND p.is_active = 1 ORDER BY w.created_at DESC`).all(req.user.id);
  res.json({ items: items.map((p) => publicProduct(p, req.user)) });
});

r.get('/wishlist/ids', (req, res) => {
  res.json({ ids: db.prepare('SELECT product_id FROM wishlists WHERE user_id = ?').all(req.user.id).map((w) => w.product_id) });
});

/** Toggle: saves the item if it isn't saved, removes it if it is. */
r.post('/wishlist/:productId', (req, res) => {
  const productId = Number(req.params.productId);
  if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(productId)) throw notFound('Product');
  const removed = db.prepare('DELETE FROM wishlists WHERE user_id = ? AND product_id = ?').run(req.user.id, productId).changes;
  if (!removed) db.prepare('INSERT INTO wishlists (user_id, product_id) VALUES (?, ?)').run(req.user.id, productId);
  res.json({ wished: !removed });
});

// ── Following shops ──────────────────────────────────────────────────
r.post('/shops/:id/follow', (req, res) => {
  const sellerId = Number(req.params.id);
  const shop = db.prepare("SELECT id, shop_name, name FROM users WHERE id = ? AND role IN ('seller','admin')").get(sellerId);
  if (!shop) throw notFound('Shop');
  if (sellerId === req.user.id) throw badRequest('You cannot follow your own shop.');
  const removed = db.prepare('DELETE FROM follows WHERE user_id = ? AND seller_id = ?').run(req.user.id, sellerId).changes;
  if (!removed) {
    db.prepare('INSERT INTO follows (user_id, seller_id) VALUES (?, ?)').run(req.user.id, sellerId);
    notify(sellerId, { kind: 'follow', title: `${req.user.name} followed your shop`, link: `/shops/${sellerId}` });
  }
  const followers = db.prepare('SELECT COUNT(*) n FROM follows WHERE seller_id = ?').get(sellerId).n;
  res.json({ following: !removed, followers });
});

r.get('/following', (req, res) => {
  const shops = db.prepare(`SELECT u.id, u.shop_name, u.name, u.city, u.shop_bio,
                              (SELECT COUNT(*) FROM products WHERE seller_id = u.id AND is_active = 1) AS products,
                              (SELECT COUNT(*) FROM follows WHERE seller_id = u.id) AS followers
                            FROM follows f JOIN users u ON u.id = f.seller_id WHERE f.user_id = ? ORDER BY f.created_at DESC`).all(req.user.id);
  res.json({ shops });
});

/** Newest products from shops the user follows. */
r.get('/feed', (req, res) => {
  const items = db.prepare(`${PRODUCT_SELECT} JOIN follows f ON f.seller_id = p.seller_id
                            WHERE f.user_id = ? AND p.is_active = 1 ORDER BY p.created_at DESC, p.id DESC LIMIT 24`).all(req.user.id);
  res.json({ items: items.map((p) => publicProduct(p, req.user)) });
});

// ── Notification centre ──────────────────────────────────────────────
r.get('/notifications', (req, res) => {
  const items = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 30').all(req.user.id);
  const unread = db.prepare('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read_at IS NULL').get(req.user.id).n;
  res.json({ items, unread });
});

r.post('/notifications/read-all', (req, res) => {
  db.prepare("UPDATE notifications SET read_at = datetime('now') WHERE user_id = ? AND read_at IS NULL").run(req.user.id);
  res.json({ ok: true });
});

r.post('/notifications/:id/read', (req, res) => {
  db.prepare("UPDATE notifications SET read_at = datetime('now') WHERE id = ? AND user_id = ?").run(Number(req.params.id), req.user.id);
  res.json({ ok: true });
});

export default r;
