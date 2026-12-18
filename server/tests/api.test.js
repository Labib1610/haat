// End-to-end API tests: run with `npm test` (uses a throwaway database).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dbFile = path.join(os.tmpdir(), `haat-test-${process.pid}.db`);
process.env.DB_FILE = dbFile;
const uploadDir = path.join(os.tmpdir(), `haat-test-uploads-${process.pid}`);
process.env.UPLOAD_DIR = uploadDir; // never touch the dev images
process.env.NODE_ENV = 'test';
execFileSync(process.execPath, ['src/db/seed.js'], { cwd: root, env: process.env, stdio: 'ignore' });

const { default: request } = await import('supertest');
const { app } = await import('../src/app.js');
const { decide, autoCounterPrice } = await import('../src/services/offers.js');

const agent = () => request.agent(app);
const login = async (email) => {
  const a = agent();
  await a.post('/api/auth/login').send({ email, password: 'Password123!' }).expect(200);
  return a;
};

let buyer, seller, admin;
before(async () => {
  buyer = await login('customer@haat.test');
  seller = await login('seller@haat.test');
  admin = await login('admin@haat.test');
});
after(() => {
  for (const f of [dbFile, `${dbFile}-wal`, `${dbFile}-shm`]) fs.rmSync(f, { force: true });
  fs.rmSync(uploadDir, { recursive: true, force: true });
});

test('health + config', async () => {
  await request(app).get('/api/health').expect(200);
  const { body } = await request(app).get('/api/config').expect(200);
  assert.ok(body.paymentMethods.includes('demo'));
});

test('user accounts: register, me, profile, wrong password', async () => {
  const a = agent();
  const email = `new${Date.now()}@haat.test`;
  const reg = await a.post('/api/auth/register').send({ name: 'New Buyer', email, password: 'secret123' }).expect(201);
  assert.equal(reg.body.user.role, 'customer');
  assert.equal(reg.body.user.password_hash, undefined, 'password hash must never be returned');
  await a.patch('/api/auth/me').send({ city: 'Sylhet' }).expect(200);
  const me = await a.get('/api/auth/me').expect(200);
  assert.equal(me.body.user.city, 'Sylhet');
  await request(app).post('/api/auth/login').send({ email, password: 'nope-nope' }).expect(401);
  await request(app).post('/api/auth/register').send({ name: 'X', email: 'bad', password: '1' }).expect(400);
});

test('catalog: search, filter, sort, paginate, hide private Dor-Dam prices', async () => {
  const all = await request(app).get('/api/products?limit=48').expect(200);
  const count = await request(app).get('/api/products?limit=1').expect(200);
  assert.equal(count.body.total, 59);
  assert.equal(all.body.items[0].floor_price, undefined, 'floor price must be private');

  const kantha = await request(app).get('/api/products?category=nakshi-kantha').expect(200);
  assert.ok(kantha.body.items.every((p) => p.category_slug === 'nakshi-kantha'));

  const cheap = await request(app).get('/api/products?maxPrice=500&sort=price_asc').expect(200);
  assert.ok(cheap.body.items.every((p) => p.price <= 500));
  const prices = cheap.body.items.map((p) => p.price);
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b));

  const q = await request(app).get('/api/products?q=jamdani').expect(200);
  assert.ok(q.body.total >= 3);
  const rated = await request(app).get('/api/products?minRating=4.5').expect(200);
  assert.ok(rated.body.items.every((p) => p.rating_avg >= 4.5));

  const detail = await request(app).get(`/api/products/${all.body.items[0].slug}`).expect(200);
  assert.ok(detail.body.seller.shop_name);
});

test('Dor-Dam decision rules', () => {
  const p = { price: 1000, floor_price: 700, auto_accept_price: 850 };
  assert.equal(decide(p, 900, 1).status, 'accepted');
  assert.equal(decide(p, 800, 1).status, 'pending');
  const c = decide(p, 500, 1);
  assert.equal(c.status, 'countered');
  assert.ok(c.amount >= 850 && c.amount <= 1000);
  assert.equal(autoCounterPrice(p, 3), 850, 'final round counters at the target price');
});

let dealProduct;
test('Dor-Dam flow: offer → seller counter → buyer accepts → locked price in cart', async () => {
  const { body } = await request(app).get('/api/products?dordam=1&seller=2&limit=48');
  dealProduct = body.items.find((p) => p.title.includes('Cushion'));      // list 1450, floor 1150, auto 1300

  const first = await buyer.post('/api/offers').send({ productId: dealProduct.id, amount: 1200 }).expect(201);
  assert.equal(first.body.offer.status, 'pending');

  const sellerView = await seller.get('/api/offers?as=seller').expect(200);
  assert.ok(sellerView.body.offers.some((o) => o.id === first.body.offer.id));

  await seller.post(`/api/offers/${first.body.offer.id}/respond`).send({ action: 'counter', amount: 1250 }).expect(200);
  const acc = await buyer.post(`/api/offers/${first.body.offer.id}/reply`).send({ action: 'accept' }).expect(200);
  assert.equal(acc.body.offer.status, 'accepted');
  assert.ok(acc.body.offer.expires_at);

  const cart = await buyer.post(`/api/cart/deals/${first.body.offer.id}`).expect(201);
  const line = cart.body.items.find((i) => i.product_id === dealProduct.id);
  assert.equal(line.unit_price, 1250);
  assert.equal(line.savings, 200);
  await buyer.patch(`/api/cart/items/${line.id}`).send({ quantity: 3 }).expect(400); // deal qty is fixed

  // chat shows the negotiation
  const convs = await buyer.get('/api/conversations').expect(200);
  const conv = convs.body.conversations.find((c) => c.seller_id === dealProduct.seller_id);
  const msgs = await buyer.get(`/api/conversations/${conv.id}/messages`).expect(200);
  assert.ok(msgs.body.messages.filter((m) => m.type === 'offer').length >= 3);
});

test('auto-accept: offer at/above the auto-accept price is a deal instantly', async () => {
  const { body } = await request(app).get('/api/products?q=Table%20Runner');
  const p = body.items[0];                                                // list 1900, auto 1750
  const r = await buyer.post('/api/offers').send({ productId: p.id, amount: 1760 }).expect(201);
  assert.equal(r.body.offer.status, 'accepted');
  assert.equal(r.body.offer.decided_by, 'auto');
  await buyer.post('/api/offers').send({ productId: p.id, amount: 1500 }).expect(409); // already have a deal
});

let checkoutId;
test('cart + checkout + demo payment (declined card, then success)', async () => {
  const { body } = await request(app).get('/api/products?q=Matka');
  await buyer.post('/api/cart/items').send({ productId: body.items[0].id, quantity: 2 }).expect(201);
  const cart = await buyer.get('/api/cart').expect(200);
  assert.equal(cart.body.total, cart.body.subtotal + cart.body.shipping);
  assert.ok(cart.body.sellers.length >= 2, 'items from two sellers');

  const co = await buyer.post('/api/checkout').send({
    name: 'Ayesha Rahman', phone: '01711000000', address: 'House 12, Road 5', city: 'Dhaka', method: 'demo',
  }).expect(201);
  checkoutId = co.body.checkoutId;
  assert.equal(co.body.total, cart.body.total);

  await buyer.post(`/api/checkout/${checkoutId}/pay-demo`).send({ card_number: '4000 0000 0000 0002', expiry: '12/34', cvc: '123' }).expect(402);
  await buyer.post(`/api/checkout/${checkoutId}/pay-demo`).send({ card_number: '1234 5678 9012 3456', expiry: '12/34', cvc: '123' }).expect(400);
  const paid = await buyer.post(`/api/checkout/${checkoutId}/pay-demo`).send({ card_number: '4242 4242 4242 4242', expiry: '12/34', cvc: '123' }).expect(200);
  assert.equal(paid.body.status, 'paid');

  const summary = await buyer.get(`/api/checkout/${checkoutId}`).expect(200);
  assert.equal(summary.body.checkout.orders.length, cart.body.sellers.length, 'one order per seller');
  assert.ok(summary.body.checkout.orders.every((o) => o.status === 'paid'));
  const empty = await buyer.get('/api/cart').expect(200);
  assert.equal(empty.body.items.length, 0);
});

test('order tracking: seller advances status, buyer sees timeline, buyer cannot ship', async () => {
  const mine = await buyer.get('/api/orders').expect(200);
  const order = mine.body.orders.find((o) => o.checkout_id === checkoutId && o.seller_id === dealProduct.seller_id);
  await buyer.patch(`/api/orders/${order.id}/status`).send({ status: 'shipped' }).expect(403);
  await seller.patch(`/api/orders/${order.id}/status`).send({ status: 'processing' }).expect(200);
  await seller.patch(`/api/orders/${order.id}/status`).send({ status: 'shipped', tracking_number: 'SBC999' }).expect(200);
  await seller.patch(`/api/orders/${order.id}/status`).send({ status: 'processing' }).expect(400); // no going back
  const d = await buyer.get(`/api/orders/${order.code}`).expect(200);
  assert.deepEqual(d.body.order.events.map((e) => e.status), ['pending_payment', 'paid', 'processing', 'shipped']);
  assert.equal(d.body.order.tracking_number, 'SBC999');
});

test('product management: create, update stock, hide from others, delete', async () => {
  const created = await seller.post('/api/seller/products').send({
    title: 'Test Kantha Coaster Set', description: 'Six coasters', category_id: 1, price: 600, stock: 10,
    dordam_enabled: true, floor_price: 450, auto_accept_price: 550,
  }).expect(201);
  const id = created.body.product.id;
  assert.equal(created.body.product.floor_price, 450, 'owner sees own floor price');
  await seller.patch(`/api/seller/products/${id}/stock`).send({ stock: 3 }).expect(200);
  await seller.patch(`/api/seller/products/${id}`).send({ floor_price: 700 }).expect(400); // floor above list price
  const other = await login('matir@haat.test');
  await other.patch(`/api/seller/products/${id}`).send({ price: 1 }).expect(403);
  await buyer.post('/api/seller/products').send({ title: 'x', category_id: 1, price: 1, stock: 1 }).expect(403);
  await seller.delete(`/api/seller/products/${id}`).expect(200);
  await request(app).get(`/api/products/${id}`).expect(404);
  const stats = await seller.get('/api/seller/stats').expect(200);
  assert.ok(stats.body.revenue > 0);
});

test('messaging + support + admin', async () => {
  const start = await buyer.post('/api/conversations').send({ support: true, body: 'Need help with my order' }).expect(201);
  const adminList = await admin.get('/api/conversations').expect(200);
  assert.ok(adminList.body.conversations.some((c) => c.id === start.body.conversation.id));
  await admin.post(`/api/conversations/${start.body.conversation.id}/messages`).send({ body: 'Happy to help!' }).expect(201);
  await seller.get(`/api/conversations/${start.body.conversation.id}/messages`).expect(403);

  const stats = await admin.get('/api/admin/stats').expect(200);
  assert.ok(stats.body.orders > 0);
  await seller.get('/api/admin/stats').expect(403);
  const users = await admin.get('/api/admin/users?q=tanvir').expect(200);
  await admin.patch(`/api/admin/users/${users.body.users[0].id}`).send({ is_active: false }).expect(200);
  await request(app).post('/api/auth/login').send({ email: 'tanvir@haat.test', password: 'Password123!' }).expect(401);
});

test('reviews only from buyers who purchased', async () => {
  const { body } = await request(app).get('/api/products?q=Matka');
  await buyer.post(`/api/products/${body.items[0].id}/reviews`).send({ rating: 5, comment: 'Keeps water cold!' }).expect(201);
  await seller.post(`/api/products/${body.items[0].id}/reviews`).send({ rating: 1 }).expect(403);
});

// ── v1.1 features ───────────────────────────────────────────────────
const productByTitle = async (q) => (await request(app).get(`/api/products?q=${encodeURIComponent(q)}`)).body.items[0];

test('Dor-Dam manual mode: every offer waits for the seller, even a high one', async () => {
  const p = await productByTitle('Village Fair Story Kantha'); // manual mode in seed data
  const r = await buyer.post('/api/offers').send({ productId: p.id, amount: 9100 }).expect(201);
  assert.equal(r.body.offer.status, 'pending');
  assert.equal(r.body.offer.decided_by, null);
  const notes = await seller.get('/api/notifications').expect(200);
  assert.ok(notes.body.items.some((n) => n.kind === 'offer' && n.title.includes('Village Fair')));
});

test('seller sends a special price from the chat; buyer accepts it', async () => {
  const p = await productByTitle('Baby Kantha Swaddle');
  const convs = await seller.get('/api/conversations').expect(200);
  const conv = convs.body.conversations.find((c) => c.buyer_id !== c.seller_id && c.kind === 'seller' && c.other_name === 'Ayesha Rahman');
  await buyer.post('/api/offers/propose').send({ conversationId: conv.id, productId: p.id, amount: 1000 }).expect(403);
  const prop = await seller.post('/api/offers/propose').send({ conversationId: conv.id, productId: p.id, amount: 1100 }).expect(201);
  assert.equal(prop.body.offer.status, 'countered');
  assert.equal(prop.body.offer.proposed_by, 'seller');
  const acc = await buyer.post(`/api/offers/${prop.body.offer.id}/reply`).send({ action: 'accept' }).expect(200);
  assert.equal(acc.body.offer.status, 'accepted');
});

test('wishlist toggle + price-drop notification', async () => {
  const p = await productByTitle('Leather Key Fob');
  assert.equal((await buyer.post(`/api/wishlist/${p.id}`).expect(200)).body.wished, true);
  const ids = await buyer.get('/api/wishlist/ids').expect(200);
  assert.ok(ids.body.ids.includes(p.id));
  const chamra = await login('leather@haat.test');
  await chamra.patch(`/api/seller/products/${p.id}`).send({ price: 400 }).expect(200);
  const notes = await buyer.get('/api/notifications').expect(200);
  assert.ok(notes.body.items.some((n) => n.kind === 'price' && n.title.includes('Key Fob')));
  assert.equal((await buyer.post(`/api/wishlist/${p.id}`).expect(200)).body.wished, false);
});

test('follow a shop → its new products appear in the feed and notify followers', async () => {
  const shopId = (await productByTitle('Leather Wallet')).seller_id;
  const f = await buyer.post(`/api/shops/${shopId}/follow`).expect(200);
  assert.equal(f.body.following, true);
  const chamra = await login('leather@haat.test');
  await chamra.post('/api/seller/products').send({ title: 'Leather Card Holder', category_id: 11, price: 700, stock: 5 }).expect(201);
  const feed = await buyer.get('/api/feed').expect(200);
  assert.equal(feed.body.items[0].title, 'Leather Card Holder');
  const notes = await buyer.get('/api/notifications').expect(200);
  assert.ok(notes.body.items.some((n) => n.kind === 'follow' && n.body === 'Leather Card Holder'));
  await buyer.post('/api/notifications/read-all').expect(200);
  assert.equal((await buyer.get('/api/notifications')).body.unread, 0);
});

test('Haat Together: group fills → every member gets the group price in their cart', async () => {
  const p = await productByTitle('Painted Kettle'); // not group-enabled
  const kettleGroup = await buyer.post('/api/groups').send({ productId: p.id });
  assert.equal(kettleGroup.status, 400);

  const coasters = await productByTitle('Rickshaw Art Coaster'); // group of 4 at 450
  const g = await buyer.post('/api/groups').send({ productId: coasters.id }).expect(201);
  assert.equal(g.body.group.joined, 1);
  const friends = await Promise.all(['farhana@haat.test', 'imran@haat.test', 'nusrat@haat.test'].map(login));
  await request(app).get(`/api/groups/${g.body.group.id}`).expect(200); // public invite link
  await friends[0].post(`/api/groups/${g.body.group.id}/join`).expect(200);
  await friends[1].post(`/api/groups/${g.body.group.id}/join`).expect(200);
  const last = await friends[2].post(`/api/groups/${g.body.group.id}/join`).expect(200);
  assert.equal(last.body.group.status, 'complete');

  const mine = await buyer.get(`/api/groups/${g.body.group.id}`).expect(200);
  const cart = await buyer.post(`/api/cart/deals/${mine.body.group.my_offer_id}`).expect(201);
  const line = cart.body.items.find((i) => i.product_id === coasters.id);
  assert.equal(line.unit_price, 450);
  await friends[0].post(`/api/groups/${g.body.group.id}/join`).expect(200); // idempotent for members
  const outsider = await login('arif@haat.test');
  await outsider.post(`/api/groups/${g.body.group.id}/join`).expect(409);   // full
});

test('cancelling a paid order refunds it and restocks', async () => {
  await buyer.delete('/api/cart').expect(200);
  const p = await productByTitle('Prayer Mat');
  await buyer.post('/api/cart/items').send({ productId: p.id, quantity: 1 }).expect(201);
  const co = await buyer.post('/api/checkout').send({ name: 'Ayesha', phone: '01711000000', address: 'House 12, Road 5', city: 'Dhaka' }).expect(201);
  await buyer.post(`/api/checkout/${co.body.checkoutId}/pay-demo`).send({ card_number: '4242424242424242', expiry: '12/34', cvc: '123' }).expect(200);
  const order = (await buyer.get(`/api/checkout/${co.body.checkoutId}`)).body.checkout.orders[0];
  const stockBefore = (await productByTitle('Prayer Mat')).stock;
  const c = await buyer.patch(`/api/orders/${order.id}/status`).send({ status: 'cancelled' }).expect(200);
  assert.equal(c.body.order.payment_status, 'refunded');
  assert.ok(c.body.order.events.some((e) => e.note.startsWith('Refunded')));
  assert.equal((await productByTitle('Prayer Mat')).stock, stockBefore + 1);
});

test('seller analytics include top products and the Dor-Dam funnel', async () => {
  const s = await seller.get('/api/seller/stats').expect(200);
  assert.ok(Array.isArray(s.body.topProducts));
  assert.ok(s.body.dordam.offers > 0);
  assert.ok(s.body.followers > 0);
});

// ── v1.2: photos and voice notes ────────────────────────────────────
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc0000003010100c9fe92ef0000000049454e44ae426082', 'hex');

test('chat: send a photo and a voice note; reject bad files and outside URLs', async () => {
  const photo = await buyer.post('/api/uploads/media').attach('file', PNG, { filename: 'stitch.png', contentType: 'image/png' }).expect(201);
  assert.equal(photo.body.kind, 'image');
  assert.match(photo.body.url, /^\/uploads\/media\/.+\.png$/);
  const voice = await buyer.post('/api/uploads/media')
    .attach('file', Buffer.from('fake-opus-audio'), { filename: 'voice.webm', contentType: 'audio/webm;codecs=opus' }).expect(201);
  assert.equal(voice.body.kind, 'audio');

  await buyer.post('/api/uploads/media').attach('file', Buffer.from('<svg/>'), { filename: 'x.svg', contentType: 'image/svg+xml' }).expect(400);
  await request(app).post('/api/uploads/media').attach('file', PNG, { filename: 'a.png', contentType: 'image/png' }).expect(401);

  const convs = await buyer.get('/api/conversations').expect(200);
  const conv = convs.body.conversations.find((c) => c.other_name === 'Shuchi Kantha Ghar');
  const m1 = await buyer.post(`/api/conversations/${conv.id}/messages`).send({ attachment: { url: photo.body.url, kind: 'image' } }).expect(201);
  assert.equal(m1.body.message.attachment_type, 'image');
  await buyer.post(`/api/conversations/${conv.id}/messages`).send({ body: 'Listen to this', attachment: { url: voice.body.url, kind: 'audio' } }).expect(201);
  await buyer.post(`/api/conversations/${conv.id}/messages`).send({ attachment: { url: 'https://evil.example/x.png', kind: 'image' } }).expect(400);
  await buyer.post(`/api/conversations/${conv.id}/messages`).send({ body: '' }).expect(400);

  const file = await request(app).get(photo.body.url).expect(200);
  assert.equal(file.headers['content-type'], 'image/png');
  const list = await seller.get('/api/conversations').expect(200);
  assert.equal(list.body.conversations.find((c) => c.id === conv.id).last_body, 'Listen to this');
});

test('reviews: photos + voice note, with limits', async () => {
  const { body } = await request(app).get('/api/products?q=Matka');
  const product = body.items[0];
  // buyer already reviewed the matka earlier; use a fresh purchase of another item
  await buyer.delete('/api/cart').expect(200);
  const fan = await productByTitle('Palm-leaf Hand Fan');
  await buyer.post('/api/cart/items').send({ productId: fan.id, quantity: 1 }).expect(201);
  const co = await buyer.post('/api/checkout').send({ name: 'Ayesha', phone: '01711000000', address: 'House 12, Road 5', city: 'Dhaka' }).expect(201);
  await buyer.post(`/api/checkout/${co.body.checkoutId}/pay-demo`).send({ card_number: '4242424242424242', expiry: '12/34', cvc: '123' }).expect(200);

  const up = async () => (await buyer.post('/api/uploads/media').attach('file', PNG, { filename: 'p.png', contentType: 'image/png' })).body;
  const imgs = [await up(), await up(), await up(), await up()];
  await buyer.post(`/api/products/${fan.id}/reviews`).send({ rating: 5, media: imgs.map((i) => ({ url: i.url, kind: 'image' })) }).expect(400); // 4 photos
  const voice = (await buyer.post('/api/uploads/media').attach('file', Buffer.from('a'), { filename: 'v.m4a', contentType: 'audio/mp4' })).body;
  await buyer.post(`/api/products/${fan.id}/reviews`).send({
    rating: 5, comment: 'Lovely colours, see photos',
    media: [...imgs.slice(0, 3).map((i) => ({ url: i.url, kind: 'image' })), { url: voice.url, kind: 'audio' }],
  }).expect(201);
  const detail = await request(app).get(`/api/products/${fan.id}`).expect(200);
  const mine = detail.body.reviews.find((r) => r.comment === 'Lovely colours, see photos');
  assert.equal(mine.media.length, 4);
  assert.ok(product);
});
