import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { getCart } from '../services/cart.js';
import { usableDeal } from '../services/offers.js';
import { badRequest, notFound, forbidden } from '../utils/index.js';

const r = Router();
r.use(requireAuth);

r.get('/', (req, res) => res.json(getCart(req.user.id)));

const addSchema = z.object({ productId: z.coerce.number().int().positive(), quantity: z.coerce.number().int().min(1).max(99).default(1) });

r.post('/items', validate(addSchema), (req, res) => {
  const { productId, quantity } = req.valid.body;
  const p = db.prepare('SELECT * FROM products WHERE id = ? AND is_active = 1').get(productId);
  if (!p) throw notFound('Product');
  if (p.seller_id === req.user.id) throw forbidden('You cannot buy your own product.');
  const existing = db.prepare('SELECT * FROM cart_items WHERE user_id = ? AND product_id = ?').get(req.user.id, productId);
  if (existing?.offer_id && usableDeal(existing.offer_id, req.user.id, productId)) {
    throw badRequest('This item is in your cart at a Dor-Dam price, so its quantity is fixed.');
  }
  const newQty = (existing?.quantity || 0) + quantity;
  if (newQty > p.stock) throw badRequest(p.stock ? `Only ${p.stock} in stock.` : 'This item is out of stock.');
  db.prepare(`INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)
              ON CONFLICT(user_id, product_id) DO UPDATE SET quantity = excluded.quantity`).run(req.user.id, productId, newQty);
  res.status(201).json(getCart(req.user.id));
});

const qtySchema = z.object({ quantity: z.coerce.number().int().min(1).max(99) });

r.patch('/items/:id', validate(qtySchema), (req, res) => {
  const item = db.prepare(`SELECT c.*, p.stock FROM cart_items c JOIN products p ON p.id = c.product_id
                           WHERE c.id = ? AND c.user_id = ?`).get(Number(req.params.id), req.user.id);
  if (!item) throw notFound('Cart item');
  if (item.offer_id && usableDeal(item.offer_id, req.user.id, item.product_id)) {
    throw badRequest('Dor-Dam deal quantities are fixed. Remove the item to buy at the regular price.');
  }
  const { quantity } = req.valid.body;
  if (quantity > item.stock) throw badRequest(`Only ${item.stock} in stock.`);
  db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(quantity, item.id);
  res.json(getCart(req.user.id));
});

r.delete('/items/:id', (req, res) => {
  db.prepare('DELETE FROM cart_items WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
  res.json(getCart(req.user.id));
});

/** Put an accepted Dor-Dam deal in the cart at the locked price. */
r.post('/deals/:offerId', (req, res) => {
  const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(Number(req.params.offerId));
  if (!offer || offer.buyer_id !== req.user.id) throw notFound('Deal');
  const deal = usableDeal(offer.id, req.user.id, offer.product_id);
  if (!deal) throw badRequest('This deal is no longer active.');
  const p = db.prepare('SELECT stock FROM products WHERE id = ?').get(offer.product_id);
  if (p.stock < offer.quantity) throw badRequest(`Only ${p.stock} in stock.`);
  db.prepare(`INSERT INTO cart_items (user_id, product_id, quantity, offer_id) VALUES (?, ?, ?, ?)
              ON CONFLICT(user_id, product_id) DO UPDATE SET quantity = excluded.quantity, offer_id = excluded.offer_id`)
    .run(req.user.id, offer.product_id, offer.quantity, offer.id);
  res.status(201).json(getCart(req.user.id));
});

r.delete('/', (req, res) => {
  db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.user.id);
  res.json(getCart(req.user.id));
});

export default r;
