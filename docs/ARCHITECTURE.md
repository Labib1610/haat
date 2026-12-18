# Architecture

This document explains how Haat is put together: the moving parts, the data model, the Dor-Dam negotiation engine, and how each non-functional requirement is met.

## 1. System overview

```mermaid
flowchart LR
  subgraph Browser
    UI["React 19 SPA<br/>(Vite + Tailwind, Bento UI)"]
    SIO_C["socket.io-client"]
  end

  subgraph Server["Node.js server (one process)"]
    API["Express 5 REST API<br/>/api/*"]
    WS["Socket.io<br/>chat · offers · orders"]
    SVC["Services<br/>offers · cart · checkout · orders · conversations"]
    DB[("SQLite<br/>better-sqlite3, WAL")]
    FILES["/uploads<br/>product images"]
  end

  STRIPE["Stripe Checkout<br/>(optional, test mode)"]

  UI -- "fetch + httpOnly JWT cookie" --> API
  SIO_C <-- "websocket, same cookie" --> WS
  API --> SVC
  WS --> SVC
  SVC --> DB
  API --> FILES
  SVC -- "create / verify session" --> STRIPE
  SVC -- "emitToUser(room user:id)" --> WS
```

**Why this shape?** One Node process serves the API, the websockets and (in production) the built React app. That keeps setup to `npm run setup && npm run dev` with no database server, no Redis and no Docker, while still being layered cleanly enough to grow:

| Layer | Folder | Responsibility |
|---|---|---|
| Routes | `server/src/routes/` | HTTP shape: parse + validate input (zod), call a service, return JSON |
| Services | `server/src/services/` | Business rules (pricing, Dor-Dam, order lifecycle, payments). No `req`/`res` here |
| Data | `server/src/db/` | Schema, connection, seed data |
| Realtime | `server/src/socket/` + `services/realtime.js` | Authenticated sockets; services push events through `emitToUser()` |
| Client state | `client/src/context/` | Auth, cart and one shared socket connection |
| Pages | `client/src/pages/` | One file per screen, lazy-loaded |

## 2. Data model

```mermaid
erDiagram
  users ||--o{ products : sells
  users ||--o{ cart_items : has
  users ||--o{ orders : "places (buyer)"
  users ||--o{ orders : "fulfils (seller)"
  categories ||--o{ products : groups
  products ||--o{ reviews : receives
  products ||--o{ offers : "negotiated in"
  users ||--o{ offers : "makes (buyer)"
  users ||--o{ follows : follows
  users ||--o{ wishlists : saves
  users ||--o{ notifications : receives
  products ||--o{ group_buys : "grouped in"
  group_buys ||--|{ group_members : has
  group_members |o--o| offers : "unlocks"
  conversations ||--o{ messages : contains
  conversations ||--o{ offers : "hosts"
  offers ||--o{ messages : "appears as"
  offers |o--o{ cart_items : "locks price of"
  checkouts ||--|{ orders : "pays for"
  orders ||--|{ order_items : contains
  orders ||--|{ order_events : "timeline"

  users { int id PK; text email UK; text password_hash; text role "customer|seller|admin"; text shop_name }
  products { int id PK; int seller_id FK; int category_id FK; int price; int stock; bool dordam_enabled; int floor_price "private"; int auto_accept_price "private" }
  offers { int id PK; int product_id FK; int buyer_id FK; int amount; text proposed_by; text status; int rounds; text expires_at }
  orders { int id PK; text code UK; text checkout_id FK; int buyer_id FK; int seller_id FK; text status; int total; int savings }
  checkouts { text id PK "uuid"; int total; text method "demo|stripe"; text status }
```

Key decisions:

- **Money is stored as whole taka integers.** No floating-point rounding bugs.
- **One checkout, many orders.** A cart with items from three workshops creates one payment and three orders, because each workshop ships separately and tracks its own parcel. This is how real marketplaces (Daraz, Etsy) work.
- **`order_events` is the tracking timeline.** Every status change appends a row, so the buyer sees exactly when each step happened.
- **Order items snapshot title, image and price.** Receipts stay correct even if the seller later edits or removes the product.
- **Products with order history are archived, not deleted**, for the same reason.

## 3. Headline feature: the Dor-Dam engine

`server/src/services/offers.js`

```mermaid
stateDiagram-v2
  [*] --> evaluate: buyer sends offer (round n)
  evaluate --> accepted: amount ≥ auto_accept_price<br/>(instant, by assistant)
  evaluate --> countered: amount < floor_price<br/>(instant auto-counter)
  evaluate --> pending: between floor and auto-accept

  pending --> accepted: seller accepts
  pending --> countered: seller counters
  pending --> rejected: seller declines
  pending --> cancelled: buyer withdraws

  countered --> accepted: buyer accepts counter
  countered --> rejected: buyer declines
  countered --> evaluate: buyer makes a new offer<br/>(if rounds < MAX_OFFER_ROUNDS)

  accepted --> used: buyer checks out at locked price
  accepted --> expired: DEAL_HOLD_HOURS pass
  used --> accepted: payment cancelled (deal restored)
```

**The auto-counter formula** makes the assistant "give a little" each round, like a real haat seller:

```
target  = auto_accept_price ?? floor_price ?? price
share   = (MAX_ROUNDS - round) / MAX_ROUNDS        # 2/3, 1/3, 0 for 3 rounds
counter = round_to_10( target + (price - target) * share )
```

So with list ৳1,000 and auto-accept ৳850, a low first offer is countered at ৳950, a low second offer at ৳900, and a low third offer at ৳850.

**Privacy:** `floor_price` and `auto_accept_price` are stripped from every API response unless the viewer owns the product (`publicProduct()` in `utils/index.js`). Buyers never learn the seller's limits.

**Integration with the rest of the system:**

1. Every proposal and decision is posted into the buyer↔seller conversation as an `offer` message, so the negotiation reads like a chat.
2. Both parties receive `offer:update` and `message:new` over Socket.io instantly.
3. An accepted offer can be added to the cart (`POST /api/cart/deals/:offerId`). `services/cart.js` prices that line at the deal amount, and the quantity is locked.
4. At checkout the offer becomes `used`; the order stores `savings` (list − deal) for reporting.
5. Expiry is enforced lazily on every read and by a one-minute housekeeping timer.

### Manual mode and seller-initiated offers

- `dordam_mode = 'manual'` makes `decide()` return `pending` for every offer, so the seller answers each one personally (accept, counter, decline).
- `sellerPropose()` lets a seller open a negotiation from a chat: it creates (or updates) a `countered` offer with `proposed_by = 'seller'` and `rounds = 0`, so the buyer keeps all their own rounds.

## 4. Haat Together (group buying)

`server/src/services/groups.js`

```mermaid
stateDiagram-v2
  [*] --> open: buyer starts a group (creator joins)
  open --> open: friend joins via shared link
  open --> complete: members = group_size
  open --> expired: 48 hours pass
  open --> cancelled: last member leaves
  complete --> [*]: each member gets an accepted offer at group_price
```

- A seller enables it per product with `group_size` and `group_price`.
- On completion, every member receives an **accepted offer** (`decided_by = 'group'`) held for `DEAL_HOLD_HOURS`. Group deals reuse the Dor-Dam deal path, so cart pricing, checkout, savings and expiry need no extra code. A member who had already negotiated a better price keeps it.
- Group pages are public (first names only) so a WhatsApp invite link works before the friend signs in.

## 5. Social layer

| Piece | Tables | Behaviour |
|---|---|---|
| Follow shops | `follows` | A new active product notifies followers; `/feed` lists followed shops' newest items |
| Saved items | `wishlists` | Lowering a product's price notifies everyone who saved it |
| Notification centre | `notifications` | `notify(userId, {kind, title, body, link})` stores a row and emits `notification:new`; the bell shows unread counts |
| Sharing | none | Native share sheet, or WhatsApp / Facebook / copy link |

## 6. Real-time messaging

- The client opens **one** socket per logged-in user (`RealtimeContext.jsx`). The server authenticates it with the same JWT cookie as the REST API, then joins it to the room `user:<id>`.
- Services never talk to sockets directly; they call `emitToUser(userId, event, payload)`.
- Events: `message:new`, `conversation:typing`, `conversation:read`, `presence`, `offer:update`, `order:update`, `group:update`, `notification:new`.
- Messages are persisted first, then broadcast, so a user who was offline sees everything on their next visit (with unread counts).
- **Photos and voice notes**: the client uploads the file to `POST /api/uploads/media` (type and size checked, stored under `uploads/media/`), then sends the message with `attachment: { url, kind }`. The server only accepts attachment URLs under its own `/uploads/` folders, so links to outside files can't be injected. Voice notes are recorded in the browser with the MediaRecorder API (WebM on Chrome/Firefox, MP4 on Safari).
- **Support chat**: a conversation of kind `support` between a user and the first admin account. Every admin can see and answer support threads.

## 7. Payments

| Mode | When | Flow |
|---|---|---|
| Demo gateway | Always available, no keys | `POST /checkout` reserves stock and creates orders → `POST /checkout/:id/pay-demo` validates the card (Luhn, expiry, CVC). `4242…` succeeds, `4000 0000 0000 0002` is declined |
| Stripe Checkout | `STRIPE_SECRET_KEY` set | `POST /checkout` returns a Stripe-hosted URL → Stripe redirects back to `/checkout/success?session_id=…` → `POST /checkout/:id/confirm` retrieves the session server-side and marks orders paid only if Stripe says `paid` |

Card numbers never reach the database. Unpaid checkouts older than 60 minutes are cancelled automatically: stock is released and items (with any Dor-Dam prices) return to the cart.

## 8. How the non-functional requirements are met

| Requirement | Implementation | Evidence |
|---|---|---|
| **Performance** (< 2 s) | SQLite in WAL mode with indexes on every filter column; synchronous prepared statements; gzip compression; paginated queries; route-level code splitting (`React.lazy`); lazy-loaded images; immutable caching of built assets | `npm run loadtest`: p99 under 100 ms at 50 concurrent users on a 2-core machine |
| **Security** | bcrypt password hashing; JWT in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production); helmet security headers and CSP; rate-limited login/register; zod validation on every input; parameterised SQL only; role checks on every protected route; upload type/size limits; private Dor-Dam thresholds; `FORCE_HTTPS` redirect + `TRUST_PROXY` for deployment behind TLS | `tests/api.test.js` covers role and ownership checks |
| **Usability** | Mobile-first responsive Bento layout; visible keyboard focus; skip link; ARIA labels; `prefers-reduced-motion` respected; plain-language errors | Screenshots at 390 px and 1440 px |
| **Reliability** | Automatic, non-destructive schema upgrades (`addColumn` in `db/index.js`) so existing databases keep their data; central error handler (no stack traces leak in production); transactions around every multi-row write; graceful shutdown; `/api/health`; online backups with rotation (`npm run backup`, or automatic via `BACKUP_INTERVAL_HOURS`); housekeeping for expired deals and abandoned payments | `npm test` (11 end-to-end API tests) |
| **Scalability** | Layered architecture (routes → services → data); stateless JWT auth; every list endpoint paginated; marketplace split into per-seller orders. To scale out: move SQLite to PostgreSQL (the SQL is standard), add the Socket.io Redis adapter, and put images on object storage | See "Scaling further" in the README |
