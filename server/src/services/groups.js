// ─────────────────────────────────────────────────────────────────────────────
// Haat Together (দল বেঁধে কেনা): group buying.
//
// A seller enables it on a product with a group size (e.g. 3) and a group price.
// Any buyer can start a group and share its link. When enough people join before
// the timer runs out, every member gets the group price as an accepted Dor-Dam
// deal, held in their cart for DEAL_HOLD_HOURS. If the group doesn't fill, it expires.
// Reusing offers means cart, checkout and "savings" all work unchanged.
// ─────────────────────────────────────────────────────────────────────────────
import { db, tx } from '../db/index.js';
import { config } from '../config.js';
import { emitToUser } from './realtime.js';
import { notify, notifyMany } from './notifications.js';
import { getOrCreateConversation, postMessage } from './conversations.js';
import { badRequest, conflict, forbidden, notFound, addHoursSql } from '../utils/index.js';

export const GROUP_HOURS = 48;
const money = (n) => `৳${Number(n).toLocaleString('en-IN')}`;

const q = {
  product: db.prepare('SELECT * FROM products WHERE id = ?'),
  group: db.prepare('SELECT * FROM group_buys WHERE id = ?'),
  members: db.prepare(`SELECT gm.user_id, gm.joined_at, gm.offer_id, u.name FROM group_members gm
                       JOIN users u ON u.id = gm.user_id WHERE gm.group_id = ? ORDER BY gm.joined_at`),
  count: db.prepare('SELECT COUNT(*) n FROM group_members WHERE group_id = ?'),
  isMember: db.prepare('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?'),
  openForUser: db.prepare(`SELECT g.* FROM group_buys g JOIN group_members m ON m.group_id = g.id
                           WHERE g.product_id = ? AND m.user_id = ? AND g.status = 'open' LIMIT 1`),
  insertGroup: db.prepare(`INSERT INTO group_buys (product_id, seller_id, creator_id, target_size, group_price, expires_at)
                           VALUES (?, ?, ?, ?, ?, ?)`),
  insertMember: db.prepare('INSERT INTO group_members (group_id, user_id) VALUES (?, ?)'),
  removeMember: db.prepare('DELETE FROM group_members WHERE group_id = ? AND user_id = ?'),
  setStatus: db.prepare('UPDATE group_buys SET status = ?, completed_at = CASE WHEN ? = \'complete\' THEN datetime(\'now\') ELSE completed_at END WHERE id = ?'),
  setMemberOffer: db.prepare('UPDATE group_members SET offer_id = ? WHERE group_id = ? AND user_id = ?'),
  closeOpenOffers: db.prepare(`UPDATE offers SET status = 'cancelled', updated_at = datetime('now')
                               WHERE buyer_id = ? AND product_id = ? AND status IN ('pending','countered')`),
  acceptedOffer: db.prepare("SELECT * FROM offers WHERE buyer_id = ? AND product_id = ? AND status = 'accepted' LIMIT 1"),
  insertOffer: db.prepare(`INSERT INTO offers (product_id, buyer_id, seller_id, conversation_id, quantity, list_price, amount,
                             proposed_by, status, rounds, decided_by, expires_at)
                           VALUES (?, ?, ?, ?, 1, ?, ?, 'seller', 'accepted', 0, 'group', ?)`),
  stale: db.prepare("SELECT id FROM group_buys WHERE status = 'open' AND expires_at < datetime('now')"),
};

/** Public view of a group: member first names only, never emails. */
export function groupDetail(id, viewer = null) {
  const g = q.group.get(id);
  if (!g) return null;
  const p = q.product.get(g.product_id);
  const members = q.members.all(id);
  const shop = db.prepare('SELECT shop_name, name FROM users WHERE id = ?').get(g.seller_id);
  return {
    id: g.id, status: g.status, target_size: g.target_size, group_price: g.group_price, expires_at: g.expires_at,
    created_at: g.created_at, completed_at: g.completed_at, creator_id: g.creator_id,
    joined: members.length, spots_left: Math.max(0, g.target_size - members.length),
    members: members.map((m) => ({ id: m.user_id, name: m.name.split(' ')[0] + (m.name.split(' ')[1] ? ` ${m.name.split(' ')[1][0]}.` : '') })),
    is_member: !!(viewer && members.some((m) => m.user_id === viewer.id)),
    my_offer_id: viewer ? members.find((m) => m.user_id === viewer.id)?.offer_id ?? null : null,
    product: { id: p.id, title: p.title, slug: p.slug, image_url: p.image_url, price: p.price, stock: p.stock,
      shop_name: shop.shop_name || shop.name, seller_id: p.seller_id },
  };
}

function broadcast(groupId) {
  const detail = groupDetail(groupId);
  for (const m of detail.members) emitToUser(m.id, 'group:update', { group: groupDetail(groupId, { id: m.id }) });
  emitToUser(detail.product.seller_id, 'group:update', { group: detail });
}

function assertBuyable(user, product) {
  if (!product || !product.is_active) throw notFound('Product');
  if (!product.group_enabled || !product.group_size || !product.group_price) throw badRequest('This item is not open to group buying.');
  if (product.seller_id === user.id) throw forbidden('You cannot join a group for your own product.');
}

export function startGroup(user, productId) {
  expireGroups();
  const product = q.product.get(productId);
  assertBuyable(user, product);
  const already = q.openForUser.get(productId, user.id);
  if (already) return groupDetail(already.id, user);
  if (product.stock < product.group_size) throw badRequest(`Only ${product.stock} left, not enough for a group of ${product.group_size}.`);
  const id = tx(() => {
    const gid = q.insertGroup.run(product.id, product.seller_id, user.id, product.group_size, product.group_price,
      addHoursSql(GROUP_HOURS)).lastInsertRowid;
    q.insertMember.run(gid, user.id);
    return gid;
  });
  notify(product.seller_id, { kind: 'group', title: `${user.name} started a Haat Together group`,
    body: `${product.title}: ${product.group_size} buyers at ${money(product.group_price)} each.`, link: `/together/${id}` });
  broadcast(id);
  return groupDetail(id, user);
}

export function joinGroup(user, groupId) {
  expireGroups();
  const g = q.group.get(groupId);
  if (!g) throw notFound('Group');
  const product = q.product.get(g.product_id);
  assertBuyable(user, product);
  if (q.isMember.get(groupId, user.id)) return groupDetail(groupId, user); // already in: just show it
  if (g.status !== 'open') throw conflict(`This group is ${g.status === 'complete' ? 'already full' : g.status}.`);
  const other = q.openForUser.get(g.product_id, user.id);
  if (other) throw conflict('You are already in another group for this item.');

  let completed = false;
  tx(() => {
    q.insertMember.run(groupId, user.id);
    if (q.count.get(groupId).n >= g.target_size) { completeGroup(g, product); completed = true; }
  });
  if (!completed) {
    const n = q.count.get(groupId).n;
    notifyMany(q.members.all(groupId).map((m) => m.user_id).filter((id) => id !== user.id), {
      kind: 'group', title: `${user.name.split(' ')[0]} joined your group (${n}/${g.target_size})`,
      body: `${g.target_size - n} more and everyone pays ${money(g.group_price)} for ${product.title}.`, link: `/together/${groupId}`,
    });
  }
  broadcast(groupId);
  return groupDetail(groupId, user);
}

/** Runs inside the caller's transaction when the last spot is filled. */
function completeGroup(g, product) {
  q.setStatus.run('complete', 'complete', g.id);
  const expires = addHoursSql(config.dealHoldHours);
  for (const m of q.members.all(g.id)) {
    q.closeOpenOffers.run(m.user_id, product.id);
    const accepted = q.acceptedOffer.get(m.user_id, product.id);
    let offerId;
    if (accepted && accepted.amount <= g.group_price) {
      offerId = accepted.id; // they already negotiated an even better price
    } else {
      if (accepted) db.prepare("UPDATE offers SET status = 'cancelled' WHERE id = ?").run(accepted.id);
      const conv = getOrCreateConversation(m.user_id, product.seller_id);
      offerId = q.insertOffer.run(product.id, m.user_id, product.seller_id, conv.id, product.price, g.group_price, expires).lastInsertRowid;
      postMessage({ conversationId: conv.id, type: 'offer', productId: product.id, offerId,
        body: `Your Haat Together group for ${product.title} is full. Group price ${money(g.group_price)} is held in your cart for ${config.dealHoldHours} hours.` });
    }
    q.setMemberOffer.run(offerId, g.id, m.user_id);
    notify(m.user_id, { kind: 'group', title: `Group complete: ${money(g.group_price)} unlocked`, body: product.title, link: `/together/${g.id}` });
    emitToUser(m.user_id, 'offer:update', { offer: db.prepare('SELECT * FROM offers WHERE id = ?').get(offerId) });
  }
  notify(product.seller_id, { kind: 'group', title: `A group of ${g.target_size} filled for ${product.title}`,
    body: `Expect ${g.target_size} orders at ${money(g.group_price)}.`, link: `/together/${g.id}` });
}

export function leaveGroup(user, groupId) {
  const g = q.group.get(groupId);
  if (!g) throw notFound('Group');
  if (g.status !== 'open') throw conflict('Only open groups can be left.');
  if (!q.isMember.get(groupId, user.id)) throw badRequest('You are not in this group.');
  tx(() => {
    q.removeMember.run(groupId, user.id);
    if (q.count.get(groupId).n === 0) q.setStatus.run('cancelled', 'cancelled', groupId);
  });
  broadcast(groupId);
  return groupDetail(groupId, user);
}

export function groupsForProduct(productId, viewer) {
  expireGroups();
  return db.prepare("SELECT id FROM group_buys WHERE product_id = ? AND status = 'open' ORDER BY created_at")
    .all(productId).map((g) => groupDetail(g.id, viewer));
}

export function myGroups(user) {
  expireGroups();
  return db.prepare(`SELECT g.id FROM group_buys g JOIN group_members m ON m.group_id = g.id
                     WHERE m.user_id = ? ORDER BY g.created_at DESC LIMIT 50`).all(user.id).map((g) => groupDetail(g.id, user));
}

/** Housekeeping: groups that didn't fill in time. */
export function expireGroups() {
  for (const { id } of q.stale.all()) {
    q.setStatus.run('expired', 'expired', id);
    const d = groupDetail(id);
    notifyMany(d.members.map((m) => m.id), { kind: 'group', title: 'Your group did not fill in time',
      body: `${d.product.title}. Start a new one or share the link earlier next time.`, link: `/product/${d.product.slug}` });
  }
}
