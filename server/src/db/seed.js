// Resets the database and loads a realistic demo marketplace.
// Usage: npm run seed   (from the repo root or from server/)
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { db, migrate } from './index.js';
import { config, SERVER_ROOT } from '../config.js';
import { productArt } from './art.js';
import { slugify, orderCode } from '../utils/index.js';
import { makeOffer, sellerRespond } from '../services/offers.js';
import { getOrCreateConversation, postMessage } from '../services/conversations.js';

const PASSWORD = 'Password123!';

// ── 1. Wipe everything (keeps the schema) ───────────────────────────
function reset() {
  db.pragma('foreign_keys = OFF');
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
  for (const { name } of tables) db.exec(`DELETE FROM ${name}`);
  db.exec("DELETE FROM sqlite_sequence");
  db.pragma('foreign_keys = ON');
  migrate();
}

import { CATEGORIES, USERS, PRODUCTS } from './seed-data.js';

const REVIEW_LINES = [
  [5, 'Even better in person. The stitching is so even.'],
  [5, 'Arrived well packed and on time. Will buy again.'],
  [4, 'Beautiful work. Colour is a little deeper than the photo.'],
  [5, 'Got it through Dor-Dam and the seller was lovely to deal with.'],
  [4, 'Good quality for the price. Delivery took four days to Sylhet.'],
  [3, 'Nice, but smaller than I expected. Check the dimensions.'],
  [5, 'Gifted this to my mother and she loved it.'],
  [4, 'Solid craftsmanship. Smells faintly of the kiln, which I like.'],
];

function seed() {
  reset();
  const seedDir = path.join(config.uploadDir, 'seed');
  fs.rmSync(seedDir, { recursive: true, force: true });
  fs.mkdirSync(seedDir, { recursive: true });

  const hash = bcrypt.hashSync(PASSWORD, 10);
  const users = {};
  const insUser = db.prepare(`INSERT INTO users (name, email, password_hash, role, shop_name, shop_bio, phone, address, city, postal_code, created_at)
                              VALUES (@name, @email, @hash, @role, @shop_name, @shop_bio, @phone, @address, @city, @postal_code, datetime('now', @ago))`);
  USERS.forEach((u, i) => {
    const id = insUser.run({ shop_name: null, shop_bio: null, phone: null, address: null, postal_code: null, ...u, hash,
      ago: `-${400 - i * 20} days` }).lastInsertRowid;
    users[u.key] = { ...u, id, role: u.role };
  });

  const cats = {};
  const insCat = db.prepare('INSERT INTO categories (name, slug, blurb, color) VALUES (@name, @slug, @blurb, @color)');
  for (const c of CATEGORIES) cats[c.slug] = { ...c, id: insCat.run(c).lastInsertRowid };

  const insProduct = db.prepare(`INSERT INTO products (seller_id, category_id, title, slug, description, price, stock, image_url, image_credit, origin,
                                   is_featured, dordam_enabled, dordam_mode, floor_price, auto_accept_price, group_enabled, group_size, group_price,
                                   sold_count, created_at, updated_at)
                                 VALUES (@seller_id, @category_id, @title, @slug, @description, @price, @stock, @image_url, @image_credit, @origin,
                                   @is_featured, @dordam_enabled, @dordam_mode, @floor_price, @auto_accept_price, @group_enabled, @group_size, @group_price,
                                   @sold_count, datetime('now', @ago), datetime('now', @ago))`);

  // Real photos dropped in server/seed-images/<slug>.jpg|png|webp win over generated artwork.
  const photoDir = path.join(SERVER_ROOT, 'seed-images');
  const creditsFile = path.join(photoDir, 'credits.json');
  const credits = fs.existsSync(creditsFile) ? JSON.parse(fs.readFileSync(creditsFile, 'utf8')) : {};
  let photos = 0;
  function productImage(slug, motif) {
    for (const ext of ['.jpg', '.jpeg', '.png', '.webp']) {
      const src = path.join(photoDir, slug + ext);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(seedDir, slug + ext));
        photos++;
        return { image_url: `/uploads/seed/${slug}${ext}`, image_credit: credits[slug]?.credit || null };
      }
    }
    fs.writeFileSync(path.join(seedDir, `${slug}.svg`), productArt(motif, slug));
    return { image_url: `/uploads/seed/${slug}.svg`, image_credit: null };
  }

  const products = PRODUCTS.map(([seller, cat, title, price, stock, origin, featured, dordam, description, extra = {}], i) => {
    const slug = slugify(title); // deterministic: same slugs + artwork on every machine
    const row = {
      seller_id: users[seller].id, category_id: cats[cat].id, title, slug, description, price, stock,
      ...productImage(slug, cats[cat].motif), origin, is_featured: featured ? 1 : 0,
      dordam_enabled: dordam ? 1 : 0, dordam_mode: extra.mode || 'auto',
      floor_price: dordam?.[0] ?? null, auto_accept_price: dordam?.[1] ?? null,
      group_enabled: extra.group ? 1 : 0, group_size: extra.group?.[0] ?? null, group_price: extra.group?.[1] ?? null,
      sold_count: (i * 7) % 23 + 2, ago: `-${(i * 5) % 90} days`,
    };
    return { ...row, id: insProduct.run(row).lastInsertRowid };
  });

  // Reviews from the reviewer accounts
  const reviewers = ['r1', 'r2', 'r3', 'r4', 'tanvir'].map((k) => users[k].id);
  const insReview = db.prepare("INSERT INTO reviews (product_id, user_id, rating, comment, created_at) VALUES (?, ?, ?, ?, datetime('now', ?))");
  products.forEach((p, i) => {
    const n = (i % 4) + 1;
    for (let k = 0; k < n; k++) {
      const [rating, comment] = REVIEW_LINES[(i + k * 3) % REVIEW_LINES.length];
      insReview.run(p.id, reviewers[(i + k) % reviewers.length], rating, comment, `-${(i + k) % 40} days`);
    }
  });
  // One review with a photo, to show review media
  const firstReview = db.prepare('SELECT id FROM reviews WHERE product_id = ? ORDER BY id LIMIT 1').get(products[0].id);
  db.prepare("INSERT INTO review_media (review_id, url, kind) VALUES (?, ?, 'image')").run(firstReview.id, products[0].image_url);
  db.exec(`UPDATE products SET rating_avg = COALESCE((SELECT ROUND(AVG(rating),2) FROM reviews WHERE product_id = products.id),0),
           rating_count = (SELECT COUNT(*) FROM reviews WHERE product_id = products.id)`);

  // Past orders for the demo customer, in different delivery stages
  const ayesha = users.ayesha;
  const insCheckout = db.prepare("INSERT INTO checkouts (id, buyer_id, total, method, status, created_at) VALUES (?, ?, ?, 'demo', 'paid', datetime('now', ?))");
  const insOrder = db.prepare(`INSERT INTO orders (code, checkout_id, buyer_id, seller_id, status, payment_status, subtotal, savings, shipping_fee, total,
                                 ship_name, ship_phone, ship_address, ship_city, ship_postal, tracking_number, created_at, updated_at)
                               VALUES (@code, @checkout_id, @buyer_id, @seller_id, @status, 'paid', @subtotal, @savings, @shipping_fee, @total,
                                 @ship_name, @ship_phone, @ship_address, @ship_city, @ship_postal, @tracking, datetime('now', @ago), datetime('now', @ago))`);
  const insItem = db.prepare('INSERT INTO order_items (order_id, product_id, title, image_url, list_price, unit_price, quantity, offer_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  // A finished Dor-Dam negotiation (status "used") so deal stats have history
  const insUsedOffer = db.prepare(`INSERT INTO offers (product_id, buyer_id, seller_id, conversation_id, quantity, list_price, amount, proposed_by, status, rounds, decided_by, created_at, updated_at)
                                   VALUES (?, ?, ?, ?, 1, ?, ?, ?, 'used', ?, ?, datetime('now', ?), datetime('now', ?))`);
  const usedOffer = (buyer, pi, amount, daysAgo, decidedBy = 'seller') => {
    const p = products[pi];
    const conv = getOrCreateConversation(buyer.id, p.seller_id);
    const id = insUsedOffer.run(p.id, buyer.id, p.seller_id, conv.id, p.price, amount, decidedBy === 'auto' ? 'buyer' : 'seller', 2, decidedBy,
      `-${daysAgo} days`, `-${daysAgo} days`).lastInsertRowid;
    db.prepare(`INSERT INTO messages (conversation_id, type, body, product_id, offer_id, read_at, created_at)
                VALUES (?, 'offer', ?, ?, ?, datetime('now'), datetime('now', ?))`)
      .run(conv.id, `Deal at ৳${amount.toLocaleString('en-IN')} for ${p.title}.`, p.id, id, `-${daysAgo} days`);
    db.prepare('UPDATE conversations SET last_message_at = datetime(\'now\', ?) WHERE id = ?').run(`-${daysAgo} days`, conv.id);
    return id;
  };
  const insEvent = db.prepare("INSERT INTO order_events (order_id, status, note, created_at) VALUES (?, ?, ?, datetime('now', ?))");
  const FLOW = [['pending_payment', 'Order placed'], ['paid', 'Payment received (card ending 4242)'], ['processing', 'Being packed'],
    ['shipped', 'Handed to Sundarban Courier'], ['out_for_delivery', 'Out for delivery in Dhanmondi'], ['delivered', 'Delivered. Signed by Ayesha']];

  const FLOW_NOTES = { delivered: 'Delivered' };
  function seedOrder(buyer, items, daysAgo, status, idx) {
    const lines = items.map(([pi, qty, deal, offerId]) => ({ p: products[pi], qty, unit: deal ?? products[pi].price, offerId: offerId ?? null }));
    const sellerId = lines[0].p.seller_id;
    const subtotal = lines.reduce((s, l) => s + l.unit * l.qty, 0);
    const savings = lines.reduce((s, l) => s + (l.p.price - l.unit) * l.qty, 0);
    const shipping = subtotal >= config.freeShippingOver ? 0 : config.shippingFee;
    const checkoutId = `seed-checkout-${idx}`;
    insCheckout.run(checkoutId, buyer.id, subtotal + shipping, `-${daysAgo} days`);
    const orderId = insOrder.run({
      code: orderCode(), checkout_id: checkoutId, buyer_id: buyer.id, seller_id: sellerId, status,
      subtotal, savings, shipping_fee: shipping, total: subtotal + shipping, ship_name: buyer.name,
      ship_phone: buyer.phone || '01900-000000', ship_address: buyer.address || 'Road 3, Block C',
      ship_city: buyer.city, ship_postal: buyer.postal_code || null,
      tracking: ['paid', 'processing'].includes(status) ? null : `SBC${100200 + idx * 37}`, ago: `-${daysAgo} days`,
    }).lastInsertRowid;
    for (const l of lines) insItem.run(orderId, l.p.id, l.p.title, l.p.image_url, l.p.price, l.unit, l.qty, l.offerId);
    const last = FLOW.findIndex(([st]) => st === status);
    FLOW.slice(0, last + 1).forEach(([st, note], step) => {
      const hours = daysAgo * 24 - step * Math.max(2, Math.floor((daysAgo * 24) / 7));
      const n = st === 'delivered' && buyer !== ayesha ? FLOW_NOTES.delivered : note.replace('Dhanmondi', buyer.city).replace('Ayesha', buyer.name.split(' ')[0]);
      insEvent.run(orderId, st, n, `-${Math.max(0, hours)} hours`);
    });
  }

  // The demo customer's own orders, one in each delivery stage
  seedOrder(ayesha, [[0, 1, 6100, usedOffer(ayesha, 0, 6100, 22, 'auto')], [2, 1, null]], 21, 'delivered', 1); // includes a Dor-Dam deal
  seedOrder(ayesha, [[24, 1, null], [27, 2, null]], 4, 'shipped', 2);
  seedOrder(ayesha, [[32, 2, null], [33, 1, null]], 1, 'processing', 3);

  // Recent sales from other customers so every seller dashboard has a 14-day history
  const buyers = ['r1', 'r2', 'r3', 'r4'].map((k) => users[k]);
  const statusFor = (d) => (d > 6 ? 'delivered' : d > 3 ? 'shipped' : d > 1 ? 'processing' : 'paid');
  for (let i = 0; i < 24; i++) {
    const pi = (i * 7 + 3) % products.length;
    const daysAgo = 13 - (i % 14);
    const b = buyers[i % buyers.length];
    const p = products[pi];
    // Every third sale on a haggle-friendly item went through Dor-Dam
    if (p.dordam_enabled && i % 3 === 0) {
      seedOrder(b, [[pi, 1, p.auto_accept_price, usedOffer(b, pi, p.auto_accept_price, daysAgo + 1, i % 2 ? 'auto' : 'seller')]], daysAgo, statusFor(daysAgo), 10 + i);
    } else {
      seedOrder(b, [[pi, 1 + (i % 2), null]], daysAgo, statusFor(daysAgo), 10 + i);
    }
  }

  // Live Dor-Dam negotiations, created through the real engine:
  // Tanvir's offer on the Village Fair kantha waits for the seller (in the seller dashboard).
  makeOffer(users.tanvir, { productId: products[1].id, amount: 8000 });
  // Ayesha lowballed the Jamdani → the bot auto-countered.
  makeOffer(ayesha, { productId: products[6].id, amount: 13000 });
  // Ayesha asked about the brass elephant; seller countered by hand.
  const o = makeOffer(ayesha, { productId: products[26].id, amount: 4500 });
  sellerRespond(users.kansa, o.id, { action: 'counter', amount: 4800 });

  // Social: follows, wishlist, an open Haat Together group, notifications
  const follow = db.prepare('INSERT OR IGNORE INTO follows (user_id, seller_id) VALUES (?, ?)');
  for (const [b, shop] of [['ayesha', 'shuchi'], ['ayesha', 'kansa'], ['ayesha', 'rong'], ['tanvir', 'shuchi'],
    ['r1', 'shuchi'], ['r2', 'shuchi'], ['r1', 'pati'], ['r3', 'chamra'], ['r4', 'bunon'], ['r2', 'rupganj']]) follow.run(users[b].id, users[shop].id);
  const bySlug = (t) => products.find((p) => p.title === t);
  const wish = db.prepare('INSERT OR IGNORE INTO wishlists (user_id, product_id) VALUES (?, ?)');
  for (const t of ['Dhakai Jamdani, Midnight Indigo', 'Leather Messenger Bag', 'Murta Cane Shital Pati, Double Bed']) wish.run(ayesha.id, bySlug(t).id);

  const tote = bySlug('Golden Jute Tote');
  const honey = bySlug('Sundarbans Wild Khalisha Honey (500g)');
  const insGroup = db.prepare(`INSERT INTO group_buys (product_id, seller_id, creator_id, target_size, group_price, expires_at)
                               VALUES (?, ?, ?, ?, ?, datetime('now', '+40 hours'))`);
  const insMember = db.prepare('INSERT INTO group_members (group_id, user_id) VALUES (?, ?)');
  const g1 = insGroup.run(tote.id, tote.seller_id, users.tanvir.id, tote.group_size, tote.group_price).lastInsertRowid;
  insMember.run(g1, users.tanvir.id);
  const g2 = insGroup.run(honey.id, honey.seller_id, users.r1.id, honey.group_size, honey.group_price).lastInsertRowid;
  insMember.run(g2, users.r1.id); insMember.run(g2, users.r2.id);

  const insNote = db.prepare("INSERT INTO notifications (user_id, kind, title, body, link, read_at, created_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now', ?))");
  insNote.run(ayesha.id, 'follow', 'New from Rong Rickshaw Art Studio', 'Painted Kettle, Rickshaw Style', `/product/${bySlug('Painted Kettle, Rickshaw Style').slug}`, null, '-3 hours');
  insNote.run(ayesha.id, 'order', 'Order shipped', 'Your Dhamrai Kansa Shilpa order is on its way.', '/orders', null, '-2 days');
  insNote.run(ayesha.id, 'system', 'Welcome to Haat', 'Follow workshops to hear about new pieces first.', '/shop', new Date().toISOString().replace('T', ' ').slice(0, 19), '-30 days');
  insNote.run(users.shuchi.id, 'follow', 'Tanvir Hasan followed your shop', null, `/shops/${users.shuchi.id}`, null, '-1 days');

  // Chat history
  const c1 = getOrCreateConversation(ayesha.id, users.shuchi.id);
  postMessage({ conversationId: c1.id, senderId: ayesha.id, productId: products[0].id,
    body: 'Assalamu alaikum! Is the lotus kantha machine-washable?' });
  postMessage({ conversationId: c1.id, senderId: users.shuchi.id,
    body: 'Walaikum assalam. Gentle hand wash in cold water is best. Dry in shade so the indigo stays deep.' });
  postMessage({ conversationId: c1.id, senderId: users.shuchi.id, body: 'Here is a close-up of the stitching on the one you will get.',
    attachment: { url: products[0].image_url, kind: 'image' } });
  postMessage({ conversationId: c1.id, senderId: ayesha.id, body: 'Thank you, ordering now.' });

  const support = getOrCreateConversation(ayesha.id, users.admin.id, 'support');
  postMessage({ conversationId: support.id, senderId: ayesha.id,
    body: 'Hi, can I change the delivery address on my latest order?' });
  db.prepare("UPDATE messages SET read_at = datetime('now') WHERE conversation_id = ?").run(c1.id); // old chat: already read

  return { users: USERS.length, products: products.length, categories: CATEGORIES.length, photos };
}

const result = seed();
console.log(`\nSeeded ${result.categories} categories, ${result.products} products (${result.photos} with real photos), ${result.users} users.`);
console.log(`All demo accounts use the password: ${PASSWORD}`);
console.log('  customer@haat.test  (buyer)');
console.log('  seller@haat.test    (Shuchi Kantha Ghar)');
console.log('  admin@haat.test     (admin + support inbox)\n');
