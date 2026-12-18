// Public catalog: categories, product search/filter, product detail, reviews, shops.
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { publicProduct, notFound, forbidden, badRequest } from '../utils/index.js';
import { publicOffer, expireStaleOffers } from '../services/offers.js';
import { groupsForProduct } from '../services/groups.js';
import { checkAttachment } from '../services/conversations.js';

const r = Router();

r.get('/categories', (_req, res) => {
  const rows = db.prepare(`SELECT c.*, COUNT(p.id) AS product_count
                           FROM categories c LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
                           GROUP BY c.id ORDER BY c.name`).all();
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ categories: rows });
});

const listSchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().trim().max(60).optional(),        // slug
  seller: z.coerce.number().int().positive().optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  dordam: z.enum(['1', 'true']).optional(),
  inStock: z.enum(['1', 'true']).optional(),
  featured: z.enum(['1', 'true']).optional(),
  together: z.enum(['1', 'true']).optional(),
  ids: z.string().regex(/^\d+(,\d+)*$/).optional(),   // e.g. recently viewed: ids=4,9,12
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'rating', 'popular']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
});

const SORTS = {
  newest: 'p.created_at DESC, p.id DESC',
  price_asc: 'p.price ASC',
  price_desc: 'p.price DESC',
  rating: 'p.rating_avg DESC, p.rating_count DESC',
  popular: 'p.sold_count DESC, p.rating_count DESC',
};

const BASE_SELECT = `SELECT p.*, c.name AS category_name, c.slug AS category_slug, c.color AS category_color,
                            u.shop_name, u.name AS seller_name, u.city AS seller_city
                     FROM products p
                     JOIN categories c ON c.id = p.category_id
                     JOIN users u ON u.id = p.seller_id`;

r.get('/products', validate(listSchema, 'query'), (req, res) => {
  const f = req.valid.query;
  const where = ['p.is_active = 1', 'u.is_active = 1'];
  const params = {};
  if (f.q) {
    where.push('(p.title LIKE @q OR p.description LIKE @q OR p.origin LIKE @q OR u.shop_name LIKE @q)');
    params.q = `%${f.q}%`;
  }
  if (f.category) { where.push('c.slug = @category'); params.category = f.category; }
  if (f.seller) { where.push('p.seller_id = @seller'); params.seller = f.seller; }
  if (f.minPrice != null) { where.push('p.price >= @minPrice'); params.minPrice = f.minPrice; }
  if (f.maxPrice != null) { where.push('p.price <= @maxPrice'); params.maxPrice = f.maxPrice; }
  if (f.minRating != null) { where.push('p.rating_avg >= @minRating'); params.minRating = f.minRating; }
  if (f.dordam) where.push('p.dordam_enabled = 1');
  if (f.inStock) where.push('p.stock > 0');
  if (f.featured) where.push('p.is_featured = 1');
  if (f.together) where.push('p.group_enabled = 1');
  if (f.ids) where.push(`p.id IN (${f.ids.split(',').slice(0, 48).map(Number).join(',')})`);

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const total = db.prepare(`SELECT COUNT(*) AS n FROM products p JOIN categories c ON c.id = p.category_id
                            JOIN users u ON u.id = p.seller_id ${whereSql}`).get(params).n;
  const offset = (f.page - 1) * f.limit;
  const items = db.prepare(`${BASE_SELECT} ${whereSql} ORDER BY ${SORTS[f.sort]} LIMIT @limit OFFSET @offset`)
    .all({ ...params, limit: f.limit, offset })
    .map((p) => publicProduct(p, req.user));
  const range = db.prepare('SELECT MIN(price) AS min, MAX(price) AS max FROM products WHERE is_active = 1').get();
  res.json({ items, total, page: f.page, pages: Math.max(1, Math.ceil(total / f.limit)), limit: f.limit, priceRange: range });
});

r.get('/products/:key', (req, res) => {
  const key = req.params.key;
  const p = db.prepare(`${BASE_SELECT} WHERE ${/^\d+$/.test(key) ? 'p.id = ?' : 'p.slug = ?'}`).get(key);
  const viewer = req.user;
  if (!p || (!p.is_active && !(viewer && (viewer.role === 'admin' || viewer.id === p.seller_id)))) throw notFound('Product');

  const mediaQ = db.prepare('SELECT url, kind FROM review_media WHERE review_id = ? ORDER BY id');
  const reviews = db.prepare(`SELECT r.*, u.name AS user_name FROM reviews r JOIN users u ON u.id = r.user_id
                              WHERE r.product_id = ? ORDER BY r.created_at DESC LIMIT 30`).all(p.id)
    .map((rv) => ({ ...rv, media: mediaQ.all(rv.id) }));
  const related = db.prepare(`${BASE_SELECT} WHERE p.category_id = ? AND p.id != ? AND p.is_active = 1
                              ORDER BY p.rating_avg DESC LIMIT 4`).all(p.category_id, p.id).map((x) => publicProduct(x, viewer));
  const seller = db.prepare(`SELECT id, name, shop_name, shop_bio, city, created_at,
                              (SELECT COUNT(*) FROM follows WHERE seller_id = users.id) AS followers,
                              (SELECT COUNT(*) FROM products WHERE seller_id = users.id AND is_active = 1) AS product_count
                             FROM users WHERE id = ?`).get(p.seller_id);

  let myOffer = null;
  let canReview = false;
  if (viewer) {
    expireStaleOffers();
    myOffer = publicOffer(db.prepare(`SELECT * FROM offers WHERE buyer_id = ? AND product_id = ?
                                      AND status IN ('pending','countered','accepted') ORDER BY id DESC LIMIT 1`).get(viewer.id, p.id));
    canReview = !!db.prepare(`SELECT 1 FROM order_items oi JOIN orders o ON o.id = oi.order_id
                              WHERE o.buyer_id = ? AND oi.product_id = ? AND o.payment_status = 'paid' LIMIT 1`).get(viewer.id, p.id)
      && !db.prepare('SELECT 1 FROM reviews WHERE user_id = ? AND product_id = ?').get(viewer.id, p.id);
  }
  const groups = p.group_enabled ? groupsForProduct(p.id, viewer) : [];
  const wished = !!(viewer && db.prepare('SELECT 1 FROM wishlists WHERE user_id = ? AND product_id = ?').get(viewer.id, p.id));
  const following = !!(viewer && db.prepare('SELECT 1 FROM follows WHERE user_id = ? AND seller_id = ?').get(viewer.id, p.seller_id));
  res.json({ product: publicProduct(p, viewer), reviews, related, seller, myOffer, canReview, groups, wished, following });
});

const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
  // up to 3 photos and 1 voice note, uploaded first through /api/uploads/media
  media: z.array(z.object({ url: z.string().max(200), kind: z.enum(['image', 'audio']) })).max(4).default([]),
});

r.post('/products/:id/reviews', requireAuth, validate(reviewSchema), (req, res) => {
  const productId = Number(req.params.id);
  const bought = db.prepare(`SELECT 1 FROM order_items oi JOIN orders o ON o.id = oi.order_id
                             WHERE o.buyer_id = ? AND oi.product_id = ? AND o.payment_status = 'paid' LIMIT 1`).get(req.user.id, productId);
  if (!bought) throw forbidden('Only buyers who purchased this item can review it.');
  const { rating, comment, media } = req.valid.body;
  const files = media.map(checkAttachment);
  if (files.filter((m) => m.kind === 'image').length > 3) throw badRequest('Add up to 3 photos.');
  if (files.filter((m) => m.kind === 'audio').length > 1) throw badRequest('Add one voice note at most.');
  db.transaction(() => {
    const reviewId = db.prepare('INSERT INTO reviews (product_id, user_id, rating, comment) VALUES (?, ?, ?, ?)')
      .run(productId, req.user.id, rating, comment || null).lastInsertRowid;
    const addMedia = db.prepare('INSERT INTO review_media (review_id, url, kind) VALUES (?, ?, ?)');
    for (const f of files) addMedia.run(reviewId, f.url, f.kind);
    db.prepare(`UPDATE products SET rating_avg = (SELECT ROUND(AVG(rating), 2) FROM reviews WHERE product_id = @id),
                rating_count = (SELECT COUNT(*) FROM reviews WHERE product_id = @id) WHERE id = @id`).run({ id: productId });
  })();
  res.status(201).json({ ok: true });
});

r.get('/shops/:id', (req, res) => {
  const shop = db.prepare(`SELECT id, name, shop_name, shop_bio, city, created_at FROM users
                           WHERE id = ? AND role IN ('seller','admin') AND is_active = 1`).get(Number(req.params.id));
  if (!shop) throw notFound('Shop');
  const stats = db.prepare(`SELECT COUNT(*) AS products, COALESCE(SUM(sold_count),0) AS sold,
                            ROUND(AVG(NULLIF(rating_avg,0)),2) AS rating FROM products WHERE seller_id = ? AND is_active = 1`).get(shop.id);
  const followers = db.prepare('SELECT COUNT(*) n FROM follows WHERE seller_id = ?').get(shop.id).n;
  const following = !!(req.user && db.prepare('SELECT 1 FROM follows WHERE user_id = ? AND seller_id = ?').get(req.user.id, shop.id));
  res.json({ shop: { ...shop, ...stats, followers, following } });
});

export default r;
