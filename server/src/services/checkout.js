// Checkout + payments.
//  • demo   : built-in simulated card gateway (no keys needed, works offline)
//  • stripe : real Stripe Checkout in test mode when STRIPE_SECRET_KEY is set
// One checkout = one payment; it creates one order per seller (marketplace split).
import crypto from 'node:crypto';
import Stripe from 'stripe';
import { db, tx } from '../db/index.js';
import { config } from '../config.js';
import { getCart } from './cart.js';
import { addEvent, orderDetail } from './orders.js';
import { emitToUser } from './realtime.js';
import { notify } from './notifications.js';
import { HttpError, badRequest, forbidden, notFound, conflict, orderCode } from '../utils/index.js';

export const stripe = config.stripeSecretKey ? new Stripe(config.stripeSecretKey) : null;
export const paymentMethods = () => ['demo', ...(stripe ? ['stripe'] : [])];

const q = {
  insertCheckout: db.prepare('INSERT INTO checkouts (id, buyer_id, total, method) VALUES (?, ?, ?, ?)'),
  checkout: db.prepare('SELECT * FROM checkouts WHERE id = ?'),
  setCheckout: db.prepare('UPDATE checkouts SET status = ? WHERE id = ?'),
  setSession: db.prepare('UPDATE checkouts SET stripe_session_id = ? WHERE id = ?'),
  insertOrder: db.prepare(`INSERT INTO orders (code, checkout_id, buyer_id, seller_id, subtotal, savings, shipping_fee, total,
                            ship_name, ship_phone, ship_address, ship_city, ship_postal, note)
                           VALUES (@code, @checkout_id, @buyer_id, @seller_id, @subtotal, @savings, @shipping_fee, @total,
                            @ship_name, @ship_phone, @ship_address, @ship_city, @ship_postal, @note)`),
  insertItem: db.prepare(`INSERT INTO order_items (order_id, product_id, title, image_url, list_price, unit_price, quantity, offer_id)
                          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`),
  reserve: db.prepare('UPDATE products SET stock = stock - ?, sold_count = sold_count + ? WHERE id = ? AND stock >= ?'),
  restock: db.prepare('UPDATE products SET stock = stock + ?, sold_count = MAX(0, sold_count - ?) WHERE id = ?'),
  useOffer: db.prepare("UPDATE offers SET status = 'used', updated_at = datetime('now') WHERE id = ?"),
  reviveOffer: db.prepare("UPDATE offers SET status = 'accepted', updated_at = datetime('now') WHERE id = ? AND status = 'used'"),
  clearCart: db.prepare('DELETE FROM cart_items WHERE user_id = ?'),
  restoreCart: db.prepare(`INSERT INTO cart_items (user_id, product_id, quantity, offer_id) VALUES (?, ?, ?, ?)
                           ON CONFLICT(user_id, product_id) DO UPDATE SET quantity = excluded.quantity, offer_id = excluded.offer_id`),
  ordersOf: db.prepare('SELECT * FROM orders WHERE checkout_id = ?'),
  itemsOf: db.prepare('SELECT * FROM order_items WHERE order_id = ?'),
  payOrders: db.prepare(`UPDATE orders SET status = 'paid', payment_status = 'paid', updated_at = datetime('now')
                         WHERE checkout_id = ? AND status = 'pending_payment'`),
  cancelOrders: db.prepare(`UPDATE orders SET status = 'cancelled', updated_at = datetime('now')
                            WHERE checkout_id = ? AND status = 'pending_payment'`),
  staleCheckouts: db.prepare(`SELECT id FROM checkouts WHERE status = 'pending'
                              AND created_at < datetime('now', '-60 minutes')`),
};

/** Step 1: turn the cart into orders (stock reserved) and start a payment. */
export async function createCheckout(user, input) {
  const cart = getCart(user.id);
  if (!cart.items.length) throw badRequest('Your cart is empty.');
  if (!cart.can_checkout) throw conflict('Some cart items need attention before checkout.');
  if (!paymentMethods().includes(input.method)) throw badRequest('That payment method is not available.');

  const checkoutId = crypto.randomUUID();
  tx(() => {
    q.insertCheckout.run(checkoutId, user.id, cart.total, input.method);
    for (const g of cart.sellers) {
      const orderId = q.insertOrder.run({
        code: orderCode(), checkout_id: checkoutId, buyer_id: user.id, seller_id: g.seller_id,
        subtotal: g.subtotal, savings: g.savings, shipping_fee: g.shipping, total: g.subtotal + g.shipping,
        ship_name: input.name, ship_phone: input.phone, ship_address: input.address,
        ship_city: input.city, ship_postal: input.postal_code || null, note: input.note || null,
      }).lastInsertRowid;
      for (const it of g.items) {
        const ok = q.reserve.run(it.quantity, it.quantity, it.product_id, it.quantity).changes;
        if (!ok) throw conflict(`"${it.title}" just sold out. Update your cart and try again.`);
        q.insertItem.run(orderId, it.product_id, it.title, it.image_url, it.list_price, it.unit_price, it.quantity, it.deal?.id ?? null);
        if (it.deal) q.useOffer.run(it.deal.id);
      }
      addEvent(orderId, 'pending_payment', 'Order placed');
    }
    q.clearCart.run(user.id);
  });

  if (input.method === 'stripe') {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: user.email,
      line_items: [
        ...cart.items.map((it) => ({
          quantity: it.quantity,
          price_data: {
            currency: config.stripeCurrency,
            unit_amount: it.unit_price * 100,
            product_data: { name: it.title + (it.deal ? ' (Dor-Dam deal)' : '') },
          },
        })),
        ...(cart.shipping > 0 ? [{
          quantity: 1,
          price_data: { currency: config.stripeCurrency, unit_amount: cart.shipping * 100, product_data: { name: 'Shipping' } },
        }] : []),
      ],
      metadata: { checkoutId },
      success_url: `${config.clientUrl}/checkout/success?checkout=${checkoutId}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${config.clientUrl}/checkout/cancelled?checkout=${checkoutId}`,
    });
    q.setSession.run(session.id, checkoutId);
    return { checkoutId, method: 'stripe', redirectUrl: session.url, total: cart.total };
  }
  return { checkoutId, method: 'demo', total: cart.total };
}

function ownedPending(user, checkoutId) {
  const c = q.checkout.get(checkoutId);
  if (!c) throw notFound('Checkout');
  if (c.buyer_id !== user.id) throw forbidden();
  return c;
}

/** Mark a checkout paid → its orders become "paid" and sellers are notified live. */
export function markPaid(checkoutId, via) {
  const c = q.checkout.get(checkoutId);
  if (!c || c.status === 'paid') return;
  tx(() => {
    q.setCheckout.run('paid', checkoutId);
    q.payOrders.run(checkoutId);
    for (const o of q.ordersOf.all(checkoutId)) addEvent(o.id, 'paid', `Payment received (${via})`);
  });
  for (const o of q.ordersOf.all(checkoutId)) {
    const detail = orderDetail(o.id);
    emitToUser(o.buyer_id, 'order:update', { order: detail });
    emitToUser(o.seller_id, 'order:update', { order: detail });
    notify(o.seller_id, { kind: 'order', title: `New order ${o.code} for ৳${o.total.toLocaleString('en-IN')}`, body: 'Paid and ready to pack.', link: '/seller/orders' });
  }
}

const luhn = (num) => {
  let sum = 0;
  let dbl = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = Number(num[i]);
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d; dbl = !dbl;
  }
  return sum % 10 === 0;
};

/** Demo gateway. Test cards: 4242 4242 4242 4242 succeeds, 4000 0000 0000 0002 is declined. */
export function payDemo(user, checkoutId, { card_number, expiry, cvc }) {
  const c = ownedPending(user, checkoutId);
  if (c.status === 'paid') return { status: 'paid' };
  if (c.status !== 'pending') throw conflict(`This checkout is ${c.status}.`);
  const num = card_number.replace(/\s+/g, '');
  if (!/^\d{13,19}$/.test(num) || !luhn(num)) throw badRequest('Card number is not valid.');
  const [mm, yy] = expiry.split('/').map((s) => Number(s));
  const exp = new Date(2000 + yy, mm); // first day of the month after expiry
  if (!mm || mm > 12 || exp <= new Date()) throw badRequest('Card has expired.');
  if (!/^\d{3,4}$/.test(cvc)) throw badRequest('CVC must be 3 or 4 digits.');
  if (num === '4000000000000002') throw new HttpError(402, 'Card declined by the bank. Try another card.');
  markPaid(checkoutId, `card ending ${num.slice(-4)}`);
  return { status: 'paid' };
}

/** Called by the success page after Stripe redirects back. */
export async function confirmStripe(user, checkoutId, sessionId) {
  const c = ownedPending(user, checkoutId);
  if (c.status === 'paid') return { status: 'paid' };
  if (!stripe) throw badRequest('Stripe is not configured.');
  if (c.stripe_session_id !== sessionId) throw badRequest('Payment session does not match this checkout.');
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status === 'paid') {
    db.prepare('UPDATE checkouts SET stripe_payment_intent = ? WHERE id = ?').run(session.payment_intent, checkoutId); // for refunds
    markPaid(checkoutId, 'Stripe');
    return { status: 'paid' };
  }
  return { status: c.status };
}

/** Cancel an unpaid checkout: release stock and put items back in the cart. */
export function cancelCheckout(checkoutId, user = null) {
  const c = user ? ownedPending(user, checkoutId) : q.checkout.get(checkoutId);
  if (!c || c.status !== 'pending') return { status: c?.status };
  tx(() => {
    for (const o of q.ordersOf.all(checkoutId)) {
      for (const it of q.itemsOf.all(o.id)) {
        if (!it.product_id) continue;
        q.restock.run(it.quantity, it.quantity, it.product_id);
        if (it.offer_id) q.reviveOffer.run(it.offer_id);
        q.restoreCart.run(c.buyer_id, it.product_id, it.quantity, it.offer_id);
      }
      addEvent(o.id, 'cancelled', 'Payment not completed');
    }
    q.cancelOrders.run(checkoutId);
    q.setCheckout.run('cancelled', checkoutId);
  });
  return { status: 'cancelled' };
}

export function checkoutSummary(user, checkoutId) {
  const c = ownedPending(user, checkoutId);
  return { ...c, orders: q.ordersOf.all(checkoutId).map((o) => orderDetail(o.id)) };
}

/** Housekeeping: abandoned payments older than an hour are cancelled. */
export function sweepAbandonedCheckouts() {
  for (const { id } of q.staleCheckouts.all()) cancelCheckout(id);
}
