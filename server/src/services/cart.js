// Cart pricing. One source of truth used by the cart page AND checkout,
// so the price the buyer sees is exactly what they pay.
import { db } from '../db/index.js';
import { config } from '../config.js';
import { usableDeal, publicOffer } from './offers.js';

const itemsQ = db.prepare(`
  SELECT c.id, c.product_id, c.quantity, c.offer_id, c.added_at,
         p.title, p.slug, p.price, p.stock, p.image_url, p.is_active, p.seller_id,
         u.shop_name, u.name AS seller_name
  FROM cart_items c
  JOIN products p ON p.id = c.product_id
  JOIN users u ON u.id = p.seller_id
  WHERE c.user_id = ?
  ORDER BY c.added_at DESC`);

export function shippingFor(subtotal) {
  return subtotal >= config.freeShippingOver ? 0 : config.shippingFee;
}

export function getCart(userId) {
  const rows = itemsQ.all(userId);
  const groups = new Map(); // seller_id -> group
  const items = rows.map((r) => {
    const deal = usableDeal(r.offer_id, userId, r.product_id);
    const unit = deal ? deal.amount : r.price;
    const problems = [];
    if (!r.is_active) problems.push('No longer available');
    else if (r.stock < r.quantity) problems.push(r.stock === 0 ? 'Out of stock' : `Only ${r.stock} left`);
    const item = {
      id: r.id, product_id: r.product_id, title: r.title, slug: r.slug, image_url: r.image_url,
      seller_id: r.seller_id, shop_name: r.shop_name || r.seller_name,
      quantity: r.quantity, stock: r.stock, list_price: r.price, unit_price: unit,
      line_total: unit * r.quantity, savings: (r.price - unit) * r.quantity,
      deal: deal ? publicOffer(deal) : null, problems,
    };
    if (!groups.has(r.seller_id)) {
      groups.set(r.seller_id, { seller_id: r.seller_id, shop_name: item.shop_name, items: [], subtotal: 0, savings: 0 });
    }
    const g = groups.get(r.seller_id);
    g.items.push(item);
    g.subtotal += item.line_total;
    g.savings += item.savings;
    return item;
  });

  const sellers = [...groups.values()].map((g) => ({ ...g, shipping: shippingFor(g.subtotal) }));
  const subtotal = sellers.reduce((s, g) => s + g.subtotal, 0);
  const shipping = sellers.reduce((s, g) => s + g.shipping, 0);
  const savings = sellers.reduce((s, g) => s + g.savings, 0);
  return {
    items,
    sellers,
    count: items.reduce((s, i) => s + i.quantity, 0),
    subtotal, shipping, savings, total: subtotal + shipping,
    can_checkout: items.length > 0 && items.every((i) => i.problems.length === 0),
    free_shipping_over: config.freeShippingOver,
  };
}
