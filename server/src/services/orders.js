// Order lifecycle + tracking timeline.
import { db } from '../db/index.js';
import { emitToUser } from './realtime.js';
import { notify } from './notifications.js';
import { stripe } from './checkout.js';
import { badRequest, forbidden, notFound } from '../utils/index.js';

export const ORDER_FLOW = ['pending_payment', 'paid', 'processing', 'shipped', 'out_for_delivery', 'delivered'];
export const STATUS_LABEL = {
  pending_payment: 'Awaiting payment',
  paid: 'Payment received',
  processing: 'Being packed',
  shipped: 'Shipped',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};
const CANCELLABLE = ['pending_payment', 'paid', 'processing'];

const q = {
  order: db.prepare('SELECT * FROM orders WHERE id = ?'),
  items: db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id'),
  events: db.prepare('SELECT * FROM order_events WHERE order_id = ? ORDER BY id'),
  addEvent: db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)'),
  setStatus: db.prepare("UPDATE orders SET status = ?, tracking_number = COALESCE(?, tracking_number), updated_at = datetime('now') WHERE id = ?"),
  restock: db.prepare('UPDATE products SET stock = stock + ?, sold_count = MAX(0, sold_count - ?) WHERE id = ?'),
  party: db.prepare(`SELECT o.*, b.name AS buyer_name, b.email AS buyer_email,
                            s.name AS seller_name, s.shop_name
                     FROM orders o JOIN users b ON b.id = o.buyer_id JOIN users s ON s.id = o.seller_id
                     WHERE o.id = ?`),
};

export function addEvent(orderId, status, note = null) {
  q.addEvent.run(orderId, status, note ?? STATUS_LABEL[status] ?? status);
}

export function orderDetail(orderId) {
  const o = q.party.get(orderId);
  if (!o) return null;
  return { ...o, status_label: STATUS_LABEL[o.status], items: q.items.all(orderId), events: q.events.all(orderId) };
}

export function canView(user, order) {
  return user.role === 'admin' || order.buyer_id === user.id || order.seller_id === user.id;
}

const money = (n) => `৳${Number(n).toLocaleString('en-IN')}`;

/** Seller/admin moves an order along the flow. Buyer may only cancel (refunded if paid). */
export async function changeStatus(user, orderId, { status, note, tracking_number }) {
  const order = q.order.get(orderId);
  if (!order) throw notFound('Order');
  if (!canView(user, order)) throw forbidden();

  const isBuyer = order.buyer_id === user.id && user.role !== 'admin' && order.seller_id !== user.id;
  if (status === 'cancelled') {
    if (!CANCELLABLE.includes(order.status)) throw badRequest('This order can no longer be cancelled.');
  } else {
    if (isBuyer) throw forbidden('Only the seller can update delivery status.');
    const from = ORDER_FLOW.indexOf(order.status);
    const to = ORDER_FLOW.indexOf(status);
    if (to === -1) throw badRequest('Unknown status.');
    if (order.status === 'pending_payment') throw badRequest('This order has not been paid yet.');
    if (to <= from) throw badRequest(`Order is already "${STATUS_LABEL[order.status]}".`);
  }

  // Refund paid orders on cancellation. Stripe orders get a real (partial) refund.
  let refundNote = null;
  if (status === 'cancelled' && order.payment_status === 'paid') {
    const checkout = db.prepare('SELECT * FROM checkouts WHERE id = ?').get(order.checkout_id);
    if (checkout?.method === 'stripe' && stripe && checkout.stripe_payment_intent) {
      await stripe.refunds.create({ payment_intent: checkout.stripe_payment_intent, amount: order.total * 100 });
      refundNote = `Refunded ${money(order.total)} to your card via Stripe`;
    } else {
      refundNote = `Refunded ${money(order.total)} to the original payment method`;
    }
  }

  db.transaction(() => {
    q.setStatus.run(status, tracking_number || null, orderId);
    addEvent(orderId, status, note || null);
    if (status === 'cancelled') {
      for (const it of q.items.all(orderId)) if (it.product_id) q.restock.run(it.quantity, it.quantity, it.product_id);
      if (refundNote) {
        db.prepare("UPDATE orders SET payment_status = 'refunded' WHERE id = ?").run(orderId);
        addEvent(orderId, 'cancelled', refundNote);
      }
    }
  })();

  const detail = orderDetail(orderId);
  const actorIsBuyer = user.id === order.buyer_id;
  notify(actorIsBuyer ? order.seller_id : order.buyer_id, {
    kind: 'order',
    title: `${order.code}: ${STATUS_LABEL[status]}`,
    body: status === 'cancelled' ? (refundNote || (actorIsBuyer ? 'The buyer cancelled this order.' : 'The seller cancelled this order.'))
      : status === 'shipped' && tracking_number ? `Tracking number ${tracking_number}` : null,
    link: actorIsBuyer ? '/seller/orders' : `/orders/${order.code}`,
  });
  emitToUser(detail.buyer_id, 'order:update', { order: detail });
  emitToUser(detail.seller_id, 'order:update', { order: detail });
  return detail;
}
