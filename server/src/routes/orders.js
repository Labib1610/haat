import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { orderDetail, canView, changeStatus, STATUS_LABEL } from '../services/orders.js';
import { notFound, forbidden } from '../utils/index.js';

const r = Router();
r.use(requireAuth);

/** Buyer's own order history (newest first), with a small item preview. */
r.get('/', (req, res) => {
  const orders = db.prepare(`SELECT o.*, s.shop_name, s.name AS seller_name FROM orders o JOIN users s ON s.id = o.seller_id
                             WHERE o.buyer_id = ? ORDER BY o.id DESC`).all(req.user.id);
  const items = db.prepare('SELECT title, image_url, quantity FROM order_items WHERE order_id = ? LIMIT 3');
  res.json({ orders: orders.map((o) => ({ ...o, status_label: STATUS_LABEL[o.status], preview: items.all(o.id) })) });
});

/** Look up by numeric id or order code (HT-XXXXXX). */
r.get('/:key', (req, res) => {
  const key = req.params.key;
  const row = /^\d+$/.test(key)
    ? db.prepare('SELECT id, buyer_id, seller_id FROM orders WHERE id = ?').get(Number(key))
    : db.prepare('SELECT id, buyer_id, seller_id FROM orders WHERE code = ?').get(key.toUpperCase());
  if (!row) throw notFound('Order');
  if (!canView(req.user, row)) throw forbidden();
  res.json({ order: orderDetail(row.id) });
});

const statusSchema = z.object({
  status: z.enum(['processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled']),
  note: z.string().trim().max(200).optional(),
  tracking_number: z.string().trim().max(40).optional(),
});

r.patch('/:id/status', validate(statusSchema), async (req, res) => {
  res.json({ order: await changeStatus(req.user, Number(req.params.id), req.valid.body) });
});

export default r;
