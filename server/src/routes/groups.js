// Haat Together (group buying) endpoints. The rules live in services/groups.js.
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { startGroup, joinGroup, leaveGroup, groupDetail, groupsForProduct, myGroups, expireGroups } from '../services/groups.js';
import { notFound } from '../utils/index.js';

const r = Router();

r.get('/', (req, res) => {
  const productId = Number(req.query.productId);
  res.json({ groups: productId ? groupsForProduct(productId, req.user) : [] });
});

r.get('/mine', requireAuth, (req, res) => res.json({ groups: myGroups(req.user) }));

/** Public, so a shared invite link works before the friend logs in. */
r.get('/:id', (req, res) => {
  expireGroups();
  const g = groupDetail(Number(req.params.id), req.user);
  if (!g) throw notFound('Group');
  res.json({ group: g });
});

r.post('/', requireAuth, validate(z.object({ productId: z.coerce.number().int().positive() })), (req, res) => {
  res.status(201).json({ group: startGroup(req.user, req.valid.body.productId) });
});

r.post('/:id/join', requireAuth, (req, res) => res.json({ group: joinGroup(req.user, Number(req.params.id)) }));
r.post('/:id/leave', requireAuth, (req, res) => res.json({ group: leaveGroup(req.user, Number(req.params.id)) }));

export default r;
