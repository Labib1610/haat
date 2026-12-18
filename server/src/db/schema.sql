-- Haat database schema (SQLite). Money is stored as whole taka (INTEGER).
-- Applied automatically on server start (idempotent: CREATE ... IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT    NOT NULL,
  role          TEXT    NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','seller','admin')),
  shop_name     TEXT,
  shop_bio      TEXT,
  phone         TEXT,
  address       TEXT,
  city          TEXT,
  postal_code   TEXT,
  avatar_url    TEXT,
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  name   TEXT NOT NULL UNIQUE,
  slug   TEXT NOT NULL UNIQUE,
  blurb  TEXT,
  color  TEXT NOT NULL DEFAULT '#1C2340'
);

CREATE TABLE IF NOT EXISTS products (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  seller_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id       INTEGER NOT NULL REFERENCES categories(id),
  title             TEXT    NOT NULL,
  slug              TEXT    NOT NULL UNIQUE,
  description       TEXT    NOT NULL DEFAULT '',
  price             INTEGER NOT NULL CHECK (price > 0),
  stock             INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  image_url         TEXT,
  origin            TEXT,                 -- district / village the item comes from
  is_active         INTEGER NOT NULL DEFAULT 1,
  is_featured       INTEGER NOT NULL DEFAULT 0,
  rating_avg        REAL    NOT NULL DEFAULT 0,
  rating_count      INTEGER NOT NULL DEFAULT 0,
  sold_count        INTEGER NOT NULL DEFAULT 0,
  -- Dor-Dam settings (floor + auto-accept are private to the seller)
  dordam_enabled    INTEGER NOT NULL DEFAULT 0,
  floor_price       INTEGER,              -- offers below this are auto-countered
  auto_accept_price INTEGER,              -- offers at/above this are auto-accepted
  dordam_mode       TEXT    NOT NULL DEFAULT 'auto' CHECK (dordam_mode IN ('auto','manual')), -- manual = seller answers every offer
  group_enabled     INTEGER NOT NULL DEFAULT 0,  -- Haat Together
  group_size        INTEGER,
  group_price       INTEGER,
  image_credit      TEXT,                 -- attribution for photos (e.g. Wikimedia Commons)
  created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_seller   ON products(seller_id);
CREATE INDEX IF NOT EXISTS idx_products_price    ON products(price);
CREATE INDEX IF NOT EXISTS idx_products_rating   ON products(rating_avg);

CREATE TABLE IF NOT EXISTS reviews (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (product_id, user_id)
);

CREATE TABLE IF NOT EXISTS conversations (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  buyer_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seller_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, -- seller or admin (support)
  kind            TEXT    NOT NULL DEFAULT 'seller' CHECK (kind IN ('seller','support')),
  last_message_at TEXT    NOT NULL DEFAULT (datetime('now')),
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (buyer_id, seller_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       INTEGER REFERENCES users(id) ON DELETE SET NULL, -- NULL = system / Dor-Dam bot
  type            TEXT    NOT NULL DEFAULT 'text' CHECK (type IN ('text','offer','system')),
  body            TEXT    NOT NULL,
  product_id      INTEGER REFERENCES products(id) ON DELETE SET NULL,
  offer_id        INTEGER REFERENCES offers(id) ON DELETE SET NULL,
  attachment_url  TEXT,                 -- photo or voice message (/uploads/media/...)
  attachment_type TEXT,                 -- 'image' | 'audio'
  read_at         TEXT,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, id);

-- Dor-Dam offers: one negotiation thread per buyer+product (rounds tracked in messages)
CREATE TABLE IF NOT EXISTS offers (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id      INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  buyer_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seller_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  quantity        INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  list_price      INTEGER NOT NULL,
  amount          INTEGER NOT NULL,          -- current proposal on the table (per unit)
  proposed_by     TEXT    NOT NULL CHECK (proposed_by IN ('buyer','seller')),
  status          TEXT    NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','countered','accepted','rejected','expired','used','cancelled')),
  rounds          INTEGER NOT NULL DEFAULT 1, -- buyer proposals so far
  decided_by      TEXT,                       -- 'seller' | 'buyer' | 'auto' | 'group'
  expires_at      TEXT,                       -- set when accepted: deal hold window
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_offers_buyer  ON offers(buyer_id, status);
CREATE INDEX IF NOT EXISTS idx_offers_seller ON offers(seller_id, status);

CREATE TABLE IF NOT EXISTS cart_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity    INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  offer_id    INTEGER REFERENCES offers(id) ON DELETE SET NULL, -- Dor-Dam locked price
  added_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, product_id)
);

-- One checkout = one payment, may create several orders (one per seller)
CREATE TABLE IF NOT EXISTS checkouts (
  id                TEXT    PRIMARY KEY,     -- uuid
  buyer_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  total             INTEGER NOT NULL,
  method            TEXT    NOT NULL CHECK (method IN ('demo','stripe')),
  status            TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','cancelled')),
  stripe_session_id TEXT,
  stripe_payment_intent TEXT,
  created_at        TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  code            TEXT    NOT NULL UNIQUE,   -- human friendly, e.g. HT-7Q2KX9
  checkout_id     TEXT    NOT NULL REFERENCES checkouts(id),
  buyer_id        INTEGER NOT NULL REFERENCES users(id),
  seller_id       INTEGER NOT NULL REFERENCES users(id),
  status          TEXT    NOT NULL DEFAULT 'pending_payment'
                  CHECK (status IN ('pending_payment','paid','processing','shipped','out_for_delivery','delivered','cancelled')),
  payment_status  TEXT    NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','paid','refunded')),
  subtotal        INTEGER NOT NULL,
  savings         INTEGER NOT NULL DEFAULT 0, -- Dor-Dam discount vs list price
  shipping_fee    INTEGER NOT NULL DEFAULT 0,
  total           INTEGER NOT NULL,
  ship_name       TEXT    NOT NULL,
  ship_phone      TEXT    NOT NULL,
  ship_address    TEXT    NOT NULL,
  ship_city       TEXT    NOT NULL,
  ship_postal     TEXT,
  note            TEXT,
  tracking_number TEXT,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_orders_buyer  ON orders(buyer_id);
CREATE INDEX IF NOT EXISTS idx_orders_seller ON orders(seller_id);

CREATE TABLE IF NOT EXISTS order_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id    INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id  INTEGER REFERENCES products(id) ON DELETE SET NULL,
  title       TEXT    NOT NULL,
  image_url   TEXT,
  list_price  INTEGER NOT NULL,
  unit_price  INTEGER NOT NULL,
  quantity    INTEGER NOT NULL,
  offer_id    INTEGER REFERENCES offers(id) ON DELETE SET NULL
);

-- Timeline for order tracking
CREATE TABLE IF NOT EXISTS order_events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id    INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status      TEXT    NOT NULL,
  note        TEXT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_order_events ON order_events(order_id, id);

-- ── v1.1 additions ──────────────────────────────────────────────────
-- Wishlist (saved items)
CREATE TABLE IF NOT EXISTS wishlists (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, product_id)
);

-- Buyers following shops
CREATE TABLE IF NOT EXISTS follows (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seller_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, seller_id)
);
CREATE INDEX IF NOT EXISTS idx_follows_seller ON follows(seller_id);

-- Notification centre (bell icon)
CREATE TABLE IF NOT EXISTS notifications (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT    NOT NULL,          -- offer | order | group | follow | price | system
  title      TEXT    NOT NULL,
  body       TEXT,
  link       TEXT,
  read_at    TEXT,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, id);

-- Haat Together: group buying (a group price unlocks when enough people join)
CREATE TABLE IF NOT EXISTS group_buys (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  seller_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creator_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_size INTEGER NOT NULL,
  group_price INTEGER NOT NULL,
  status      TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open','complete','expired','cancelled')),
  expires_at  TEXT    NOT NULL,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_group_buys_product ON group_buys(product_id, status);

CREATE TABLE IF NOT EXISTS group_members (
  group_id   INTEGER NOT NULL REFERENCES group_buys(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  offer_id   INTEGER REFERENCES offers(id) ON DELETE SET NULL,  -- the deal created on completion
  joined_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (group_id, user_id)
);

-- ── v1.2: photos and voice notes on reviews ─────────────────────────
CREATE TABLE IF NOT EXISTS review_media (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  review_id  INTEGER NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  url        TEXT    NOT NULL,
  kind       TEXT    NOT NULL CHECK (kind IN ('image','audio')),
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_review_media ON review_media(review_id);
