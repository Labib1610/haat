// Dor-Dam REST endpoints (the engine lives in services/offers.js)
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { makeOffer, sellerRespond, buyerRespond, sellerPropose, publicOffer, expireStaleOffers } from '../services/offers.js';

const r = Router();
r.use(requireAuth);

/** ?as=buyer (default) or ?as=seller */
r.get('/', (req, res) => {
  expireStaleOffers();
  const asSeller = req.query.as === 'seller';
  const rows = db.prepare(`SELECT o.*, p.title, p.slug, p.image_url, p.price, p.stock,
                                  b.name AS buyer_name, s.shop_name, s.name AS seller_name
                           FROM offers o JOIN products p ON p.id = o.product_id
                           JOIN users b ON b.id = o.buyer_id JOIN users s ON s.id = o.seller_id
                           WHERE ${asSeller && req.user.role === 'admin' ? '1=1' : asSeller ? 'o.seller_id = ?' : 'o.buyer_id = ?'}
                           ORDER BY CASE o.status WHEN 'pending' THEN 0 WHEN 'countered' THEN 1 WHEN 'accepted' THEN 2 ELSE 3 END,
                                    o.updated_at DESC LIMIT 100`)
    .all(...(asSeller && req.user.role === 'admin' ? [] : [req.user.id]));
  res.json({
    offers: rows.map((o) => ({ ...publicOffer(o), title: o.title, slug: o.slug, image_url: o.image_url,
      price: o.price, stock: o.stock, buyer_name: o.buyer_name, shop_name: o.shop_name || o.seller_name })),
  });
});

const makeSchema = z.object({
  productId: z.coerce.number().int().positive(),
  amount: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
});

r.post('/', validate(makeSchema), (req, res) => {
  res.status(201).json({ offer: publicOffer(makeOffer(req.user, req.valid.body)) });
});

/** Seller sends a special price to a buyer from a conversation. */
const proposeSchema = z.object({
  conversationId: z.coerce.number().int().positive(),
  productId: z.coerce.number().int().positive(),
  amount: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
});
r.post('/propose', validate(proposeSchema), (req, res) => {
  res.status(201).json({ offer: publicOffer(sellerPropose(req.user, req.valid.body)) });
});

const sellerSchema = z.object({ action: z.enum(['accept', 'counter', 'reject']), amount: z.coerce.number().int().positive().optional() });
r.post('/:id/respond', validate(sellerSchema), (req, res) => {
  res.json({ offer: publicOffer(sellerRespond(req.user, Number(req.params.id), req.valid.body)) });
});

const buyerSchema = z.object({ action: z.enum(['accept', 'decline', 'cancel']) });
r.post('/:id/reply', validate(buyerSchema), (req, res) => {
  res.json({ offer: publicOffer(buyerRespond(req.user, Number(req.params.id), req.valid.body)) });
});

export default r;
