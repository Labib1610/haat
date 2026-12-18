// ─────────────────────────────────────────────────────────────────────────────
// Dor-Dam (দরদাম) engine: the headline feature.
//
// A buyer proposes a per-unit price. The seller configures two private numbers
// per product:
//   floor_price        offers below this get an automatic counter-offer
//   auto_accept_price  offers at/above this are accepted instantly
// Offers in between wait for the seller, who can accept, counter or reject live.
// Accepted deals lock the price in the buyer's cart for DEAL_HOLD_HOURS.
// Every step is posted into the buyer↔seller chat and pushed over Socket.io.
// ─────────────────────────────────────────────────────────────────────────────
import { db, tx } from '../db/index.js';
import { config } from '../config.js';
import { emitToUser } from './realtime.js';
import { getOrCreateConversation, postMessage } from './conversations.js';
import { notify } from './notifications.js';
import { badRequest, forbidden, notFound, conflict, addHoursSql } from '../utils/index.js';

const money = (n) => `৳${Number(n).toLocaleString('en-IN')}`;
const round10 = (n) => Math.round(n / 10) * 10;

const q = {
  product: db.prepare('SELECT * FROM products WHERE id = ?'),
  offer: db.prepare('SELECT * FROM offers WHERE id = ?'),
  open: db.prepare(`SELECT * FROM offers WHERE buyer_id = ? AND product_id = ?
                    AND status IN ('pending','countered','accepted') ORDER BY id DESC LIMIT 1`),
  insert: db.prepare(`INSERT INTO offers (product_id, buyer_id, seller_id, conversation_id, quantity, list_price, amount, proposed_by, status, decided_by, expires_at)
                      VALUES (@product_id, @buyer_id, @seller_id, @conversation_id, @quantity, @list_price, @amount, @proposed_by, @status, @decided_by, @expires_at)`),
  update: db.prepare(`UPDATE offers SET amount=@amount, quantity=@quantity, proposed_by=@proposed_by, status=@status,
                      rounds=@rounds, decided_by=@decided_by, expires_at=@expires_at, updated_at=datetime('now') WHERE id=@id`),
  expire: db.prepare(`UPDATE offers SET status='expired', updated_at=datetime('now')
                      WHERE status='accepted' AND expires_at IS NOT NULL AND expires_at < datetime('now')`),
  unlinkCart: db.prepare(`UPDATE cart_items SET offer_id = NULL
                          WHERE offer_id IN (SELECT id FROM offers WHERE status IN ('expired','rejected','cancelled'))`),
};

/** Lazily expire accepted deals whose hold window has passed. Cheap; call freely. */
export function expireStaleOffers() {
  const { changes } = q.expire.run();
  if (changes) q.unlinkCart.run();
  return changes;
}

/** The seller "gives a little" each round: from near list price down to their target. */
export function autoCounterPrice(product, round) {
  const target = product.auto_accept_price ?? product.floor_price ?? product.price;
  const remaining = Math.max(0, config.maxOfferRounds - round); // rounds left after this one
  const share = remaining / config.maxOfferRounds;               // 2/3, 1/3, 0 …
  const counter = round10(target + (product.price - target) * share);
  return Math.min(product.price, Math.max(target, counter));
}

/** Pure decision function: easy to unit-test and to explain in the report. */
export function decide(product, amount, round) {
  // Manual mode: the seller wants to answer every offer personally.
  if (product.dordam_mode === 'manual') return { status: 'pending', decided_by: null, amount };
  if (product.auto_accept_price != null && amount >= product.auto_accept_price) {
    return { status: 'accepted', decided_by: 'auto', amount };
  }
  if (product.floor_price != null && amount < product.floor_price) {
    return { status: 'countered', decided_by: 'auto', amount: autoCounterPrice(product, round), proposed_by: 'seller' };
  }
  return { status: 'pending', decided_by: null, amount };
}

function broadcast(offer) {
  const payload = { offer: publicOffer(offer) };
  emitToUser(offer.buyer_id, 'offer:update', payload);
  emitToUser(offer.seller_id, 'offer:update', payload);
}

export function publicOffer(o) {
  if (!o) return null;
  return { id: o.id, product_id: o.product_id, buyer_id: o.buyer_id, seller_id: o.seller_id,
    conversation_id: o.conversation_id, quantity: o.quantity, list_price: o.list_price,
    amount: o.amount, proposed_by: o.proposed_by, status: o.status, rounds: o.rounds,
    max_rounds: config.maxOfferRounds, decided_by: o.decided_by, expires_at: o.expires_at,
    created_at: o.created_at, updated_at: o.updated_at };
}

/** Buyer makes (or re-makes) an offer. */
export function makeOffer(buyer, { productId, amount, quantity = 1 }) {
  expireStaleOffers();
  const product = q.product.get(productId);
  if (!product || !product.is_active) throw notFound('Product');
  if (!product.dordam_enabled) throw badRequest('This seller has not opened Dor-Dam on this item.');
  if (product.seller_id === buyer.id) throw forbidden('You cannot haggle on your own product.');
  if (!Number.isInteger(amount) || amount < 1) throw badRequest('Offer must be a whole taka amount.');
  if (amount >= product.price) throw badRequest(`Offer must be below the list price of ${money(product.price)}.`);
  if (quantity > product.stock) throw badRequest(`Only ${product.stock} in stock.`);

  return tx(() => {
    const existing = q.open.get(buyer.id, productId);
    if (existing?.status === 'accepted') {
      throw conflict(`You already have a deal at ${money(existing.amount)}. Add it to your cart before it expires.`);
    }
    if (existing && existing.rounds >= config.maxOfferRounds) {
      throw conflict(`You've used all ${config.maxOfferRounds} offers on this item. Accept the last price or wait for the seller.`);
    }
    const round = existing ? existing.rounds + 1 : 1;
    const verdict = decide(product, amount, round);
    const conv = getOrCreateConversation(buyer.id, product.seller_id, 'seller');
    const row = {
      product_id: product.id, buyer_id: buyer.id, seller_id: product.seller_id,
      conversation_id: conv.id, quantity, list_price: product.price,
      amount: verdict.amount, proposed_by: verdict.proposed_by || 'buyer', status: verdict.status,
      decided_by: verdict.decided_by,
      expires_at: verdict.status === 'accepted' ? addHoursSql(config.dealHoldHours) : null,
    };

    let offerId;
    if (existing) {
      q.update.run({ ...row, id: existing.id, rounds: round });
      offerId = existing.id;
    } else {
      offerId = q.insert.run(row).lastInsertRowid;
    }

    // 1) The buyer's proposal as a chat message
    postMessage({
      conversationId: conv.id, senderId: buyer.id, type: 'offer', productId: product.id, offerId,
      body: `Offered ${money(amount)} each for ${quantity} × ${product.title} (list ${money(product.price)}). Round ${round} of ${config.maxOfferRounds}.`,
    });

    // 2) Instant reply from the Dor-Dam bot when the rules decide
    if (verdict.status === 'accepted') {
      postMessage({ conversationId: conv.id, type: 'offer', productId: product.id, offerId,
        body: `Deal at ${money(amount)}. Price is held in your cart for ${config.dealHoldHours} hours.` });
    } else if (verdict.status === 'countered') {
      postMessage({ conversationId: conv.id, type: 'offer', productId: product.id, offerId,
        body: `That's below what ${product.title} can go for. The seller's counter-offer is ${money(verdict.amount)}.` });
    } else {
      postMessage({ conversationId: conv.id, type: 'system', productId: product.id, offerId,
        body: 'Offer sent. The seller has been notified and can accept, counter or decline.' });
    }

    const offer = q.offer.get(offerId);
    broadcast(offer);
    if (verdict.status === 'pending') {
      notify(product.seller_id, { kind: 'offer', title: `New offer: ${money(amount)} for ${product.title}`, body: `From ${buyer.name}. Accept, counter or decline.`, link: '/seller/offers' });
    } else if (verdict.status === 'accepted') {
      notify(product.seller_id, { kind: 'offer', title: `Deal made automatically on ${product.title}`, body: `${buyer.name} offered ${money(amount)}, at or above your auto-accept price.`, link: '/seller/offers' });
    }
    return offer;
  });
}

/**
 * Seller sends a price to a buyer from the chat ("I can do ৳X for you").
 * Creates a counter-offer the buyer can accept or decline, like a real haat seller would.
 */
export function sellerPropose(seller, { conversationId, productId, amount, quantity = 1 }) {
  expireStaleOffers();
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(conversationId);
  if (!conv || (conv.seller_id !== seller.id && seller.role !== 'admin')) throw forbidden('Open this from a conversation with the buyer.');
  const product = q.product.get(productId);
  if (!product || !product.is_active) throw notFound('Product');
  if (product.seller_id !== seller.id && seller.role !== 'admin') throw forbidden('You can only offer prices on your own products.');
  if (!Number.isInteger(amount) || amount < 1) throw badRequest('Price must be a whole taka amount.');
  if (amount >= product.price) throw badRequest(`Your offer must be below the list price of ${money(product.price)}.`);
  if (quantity > product.stock) throw badRequest(`Only ${product.stock} in stock.`);
  const buyerId = conv.buyer_id;

  return tx(() => {
    const existing = q.open.get(buyerId, productId);
    if (existing?.status === 'accepted') throw conflict(`This buyer already has a deal at ${money(existing.amount)}.`);
    let offerId;
    const row = { amount, quantity, proposed_by: 'seller', status: 'countered', decided_by: 'seller', expires_at: null };
    if (existing) {
      q.update.run({ ...existing, ...row, id: existing.id });
      offerId = existing.id;
    } else {
      offerId = q.insert.run({ product_id: productId, buyer_id: buyerId, seller_id: product.seller_id, conversation_id: conv.id,
        list_price: product.price, ...row }).lastInsertRowid;
      db.prepare('UPDATE offers SET rounds = 0 WHERE id = ?').run(offerId); // seller-started: buyer keeps all their rounds
    }
    postMessage({ conversationId: conv.id, senderId: seller.id, type: 'offer', productId, offerId,
      body: `Special price for you: ${money(amount)} each for ${quantity} × ${product.title} (list ${money(product.price)}).` });
    const offer = q.offer.get(offerId);
    broadcast(offer);
    notify(buyerId, { kind: 'offer', title: `${seller.shop_name || seller.name} offered you ${money(amount)}`, body: product.title, link: `/product/${product.slug}` });
    return offer;
  });
}

/** Seller (or admin) answers a pending buyer offer. */
export function sellerRespond(user, offerId, { action, amount }) {
  expireStaleOffers();
  const offer = q.offer.get(offerId);
  if (!offer) throw notFound('Offer');
  if (offer.seller_id !== user.id && user.role !== 'admin') throw forbidden();
  if (offer.status !== 'pending') throw conflict(`This offer is already ${offer.status}.`);
  const product = q.product.get(offer.product_id);

  return tx(() => {
    const next = { ...offer };
    let body;
    if (action === 'accept') {
      Object.assign(next, { status: 'accepted', decided_by: 'seller', expires_at: addHoursSql(config.dealHoldHours) });
      body = `Accepted ${money(offer.amount)} each. Price is held in your cart for ${config.dealHoldHours} hours.`;
    } else if (action === 'reject') {
      Object.assign(next, { status: 'rejected', decided_by: 'seller' });
      body = `Declined the offer of ${money(offer.amount)}.`;
    } else if (action === 'counter') {
      if (!Number.isInteger(amount)) throw badRequest('Counter-offer must be a whole taka amount.');
      if (amount <= offer.amount) throw badRequest(`Counter must be above the buyer's ${money(offer.amount)}.`);
      if (amount > product.price) throw badRequest(`Counter cannot exceed the list price of ${money(product.price)}.`);
      Object.assign(next, { status: 'countered', decided_by: 'seller', amount, proposed_by: 'seller' });
      body = `Countered with ${money(amount)} each.`;
    } else {
      throw badRequest('Action must be accept, counter or reject.');
    }
    q.update.run(next);
    postMessage({ conversationId: offer.conversation_id, senderId: user.id, type: 'offer',
      productId: offer.product_id, offerId: offer.id, body });
    const updated = q.offer.get(offer.id);
    broadcast(updated);
    const titles = { accept: `Deal! ${money(offer.amount)} for ${product.title}`, reject: `Offer declined for ${product.title}`, counter: `Counter-offer: ${money(amount)} for ${product.title}` };
    notify(offer.buyer_id, { kind: 'offer', title: titles[action], body: action === 'accept' ? `Price held in your cart for ${config.dealHoldHours} hours.` : null, link: `/product/${product.slug}` });
    return updated;
  });
}

/** Buyer accepts or declines a seller/bot counter-offer. */
export function buyerRespond(user, offerId, { action }) {
  expireStaleOffers();
  const offer = q.offer.get(offerId);
  if (!offer) throw notFound('Offer');
  if (offer.buyer_id !== user.id) throw forbidden();
  if (action === 'cancel' && ['pending', 'countered'].includes(offer.status)) {
    q.update.run({ ...offer, status: 'cancelled', decided_by: 'buyer' });
    postMessage({ conversationId: offer.conversation_id, senderId: user.id, type: 'offer',
      productId: offer.product_id, offerId: offer.id, body: 'Withdrew the offer.' });
  } else {
    if (offer.status !== 'countered') throw conflict('There is no counter-offer to respond to.');
    if (action === 'accept') {
      q.update.run({ ...offer, status: 'accepted', decided_by: 'buyer', expires_at: addHoursSql(config.dealHoldHours) });
      postMessage({ conversationId: offer.conversation_id, senderId: user.id, type: 'offer',
        productId: offer.product_id, offerId: offer.id,
        body: `Accepted the counter-offer of ${money(offer.amount)} each.` });
    } else if (action === 'decline') {
      q.update.run({ ...offer, status: 'rejected', decided_by: 'buyer' });
      postMessage({ conversationId: offer.conversation_id, senderId: user.id, type: 'offer',
        productId: offer.product_id, offerId: offer.id, body: `Declined the counter-offer of ${money(offer.amount)}.` });
    } else {
      throw badRequest('Action must be accept, decline or cancel.');
    }
  }
  const updated = q.offer.get(offer.id);
  broadcast(updated);
  if (['accepted', 'rejected'].includes(updated.status)) {
    const p = q.product.get(offer.product_id);
    notify(offer.seller_id, { kind: 'offer', title: `${user.name} ${updated.status === 'accepted' ? 'accepted' : 'declined'} ${money(offer.amount)} for ${p.title}`, link: '/seller/offers' });
  }
  return updated;
}

/** Is this offer currently usable as a locked cart price for this buyer? */
export function usableDeal(offerId, buyerId, productId) {
  if (!offerId) return null;
  expireStaleOffers();
  const o = q.offer.get(offerId);
  if (!o || o.buyer_id !== buyerId || o.product_id !== productId || o.status !== 'accepted') return null;
  return o;
}
