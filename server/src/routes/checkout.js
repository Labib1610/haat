import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { createCheckout, payDemo, confirmStripe, cancelCheckout, checkoutSummary } from '../services/checkout.js';

const r = Router();
r.use(requireAuth);

const createSchema = z.object({
  name: z.string().trim().min(2).max(60),
  phone: z.string().trim().regex(/^\+?[0-9\s-]{8,16}$/, 'enter a valid phone number'),
  address: z.string().trim().min(5).max(200),
  city: z.string().trim().min(2).max(60),
  postal_code: z.string().trim().max(12).optional(),
  note: z.string().trim().max(300).optional(),
  method: z.enum(['demo', 'stripe']).default('demo'),
});

r.post('/', validate(createSchema), async (req, res) => {
  res.status(201).json(await createCheckout(req.user, req.valid.body));
});

r.get('/:id', (req, res) => res.json({ checkout: checkoutSummary(req.user, req.params.id) }));

const cardSchema = z.object({
  card_number: z.string().trim().min(12),
  expiry: z.string().trim().regex(/^\d{2}\/\d{2}$/, 'use MM/YY'),
  cvc: z.string().trim(),
  holder: z.string().trim().min(2).optional(),
});

r.post('/:id/pay-demo', validate(cardSchema), (req, res) => res.json(payDemo(req.user, req.params.id, req.valid.body)));

r.post('/:id/confirm', validate(z.object({ session_id: z.string().min(5) })), async (req, res) => {
  res.json(await confirmStripe(req.user, req.params.id, req.valid.body.session_id));
});

r.post('/:id/cancel', (req, res) => res.json(cancelCheckout(req.params.id, req.user)));

export default r;
