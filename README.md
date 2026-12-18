# Haat · হাট

[![CI](https://github.com/Labib1610/haat/actions/workflows/ci.yml/badge.svg)](https://github.com/Labib1610/haat/actions/workflows/ci.yml)

**A full-stack marketplace for handmade goods from Bangladeshi artisans, with live price negotiation.**

Haat (Bangla for *village market*) lets buyers browse kantha quilts, Jamdani sarees, terracotta, jute, brass, shital pati, rickshaw art, leather, hill-tracts weaves and pantry goods straight from the workshops that make them. Buyers can message the maker, pay online and track every parcel. Its headline feature, **Dor-Dam**, brings village-market haggling online: buyers propose a price, and the seller (or their automatic assistant) answers in real time. **Haat Together** lets friends buy as a group for a lower price, and buyers can follow workshops, save items and share them.

## 🌐 Live demo

**https://haat-jaf5.onrender.com**

| Role | Email | Password |
|---|---|---|
| Buyer | `customer@haat.test` | `Password123!` |
| Seller | `seller@haat.test` | `Password123!` |
| Admin | `admin@haat.test` | `Password123!` |

Pay with the demo card `4242 4242 4242 4242` (any future date, any CVC).

> Hosted on Render's free plan: the first visit after a quiet spell can take about a minute while the server wakes up, and the demo data resets to the original shop whenever the server restarts.

![Home page](docs/screenshots/01-home.jpg)

---

## Contents

1. [Live demo](#-live-demo)
2. [Headline feature: Dor-Dam](#headline-feature-dor-dam-দরদাম)
3. [Features](#features)
4. [Social features: connecting buyers and makers](#social-features-connecting-buyers-and-makers)
5. [Tech stack](#tech-stack)
6. [Quick start (3 commands)](#quick-start)
7. [Detailed setup guide](#detailed-setup-guide)
8. [Adding real product photos](#adding-real-product-photos)
9. [Demo accounts and test cards](#demo-accounts-and-test-cards)
10. [Project structure](#project-structure)
11. [Available scripts](#available-scripts)
12. [How it works](#how-it-works)
13. [Testing and performance](#testing-and-performance)
14. [Deployment](#deployment)
15. [Troubleshooting](#troubleshooting)
16. [Screenshots](#screenshots)

---

## Headline feature: Dor-Dam (দরদাম)

In a Bangladeshi haat, the price on the tag is the start of a conversation. Dor-Dam turns that into a feature:

1. **Each product chooses who answers offers:**
   - **Assistant helps** (default): the seller sets two private numbers, an *auto-accept price* and a *floor*. Buyers never see them.
   - **I answer all** (manual mode): every offer goes straight to the seller, who replies in person, as at a real haat.
2. **Buyers make an offer** from the product page (up to 3 rounds per item).
3. **In assistant mode, the engine answers instantly:**
   - offer ≥ auto-accept price → **deal**, accepted on the spot
   - offer < floor → **automatic counter-offer** that moves closer to the seller's target each round
   - anything in between → sent to the **seller live**, who can accept, counter or decline from the chat or their offer inbox
4. **Sellers can also start the haggle.** From any conversation, a seller can send the buyer a special price on one of their products ("I can do ৳6,120 for you"). The buyer accepts or declines with one tap.
5. **An agreed price is held in the buyer's cart for 24 hours** at the deal price, then checked out normally.
6. Every step appears as a card in the buyer↔seller chat, lands in the notification bell, and arrives over WebSockets with no page refresh.

![Dor-Dam deal accepted live](docs/screenshots/04-deal-accepted.jpg)

The engine is a small, pure decision function (`decide()` in [`server/src/services/offers.js`](server/src/services/offers.js)) with a state machine around it. The full diagram and formula are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#3-headline-feature-the-dor-dam-engine).

## Features

| Requirement | What Haat does |
|---|---|
| **User accounts** | Register, log in and edit your profile. Three roles: **Customer**, **Seller**, **Admin**. Passwords hashed with bcrypt; sessions in an httpOnly JWT cookie |
| **Product catalog** | Search; filter by craft, price range, minimum rating, "open to offers" and in-stock; sort by newest, price, rating or popularity; paginated. Product pages show reviews, the seller profile and related items |
| **Shopping cart** | Add, remove and change quantities. Items are grouped by workshop with per-shop delivery fees, free over ৳1,500. Dor-Dam deals appear at their locked price |
| **Checkout and payment** | Delivery form plus two payment options: a built-in **demo card gateway** (no setup) and real **Stripe Checkout** in test mode (paste one key). Stock is reserved during payment and released if it is abandoned |
| **Order tracking** | Order history and a step-by-step timeline (paid → packed → shipped → out for delivery → delivered) with courier tracking numbers. Updates arrive live |
| **Product management** | Sellers add, edit, archive and delete products, upload photos, edit stock inline, and set Dor-Dam rules. Admins can manage every product and feature items on the homepage |
| **Messaging** | Real-time chat (Socket.io) between buyers and sellers, plus a **Haat Support** inbox answered by admins. Send **photos** (e.g. "show me the real piece") and **voice notes** recorded in the browser or uploaded as audio files. Includes typing indicators, online presence, unread badges and read receipts |
| **Headline feature** | **Dor-Dam**, the live negotiation described above, with assistant or fully manual answering and seller-initiated special prices |
| **Group buying** | **Haat Together**: sellers set a group size and price; buyers start a group, share the link, and everyone unlocks the price when it fills |
| **Saved items** | Heart any product; get a notification when its price drops |
| **Notification centre** | Bell icon with unread count for offers, orders, groups, new pieces from followed shops and price drops, persisted and pushed live |
| **Order extras** | Printable receipts; cancelling a paid order refunds it automatically (a real partial refund on Stripe) and restocks |
| **Seller analytics** | 14-day sales chart, best sellers of the last 30 days, Dor-Dam funnel (offers, conversion, average discount, answered by assistant), follower count |
| **Reviews with proof** | Verified buyers can add up to 3 real photos and a voice note to their review |
| **Extras** | Admin dashboard (users, roles, suspension, platform stats), public shop pages, reviews limited to verified buyers, recently viewed items |

## Social features: connecting buyers and makers

| Feature | How it connects people |
|---|---|
| **Follow workshops** | Follow a shop from its page or any product. Its new pieces appear in your *Following* feed, on the home page and in your notifications. Sellers see their follower count |
| **Haat Together** | The most social feature: a buyer starts a group and sends the link on WhatsApp or Facebook. Friends open it (no account needed to look), join, and when the group fills everyone gets the group price |
| **Share anywhere** | Products, shops and group invites have a Share button: the phone's share sheet, or WhatsApp, Facebook and copy link on desktop |
| **Chat with makers** | Real-time messaging with each workshop and with Haat Support, including Dor-Dam offers and special prices right inside the conversation |

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | **React 19**, **Vite**, **React Router 7**, **Tailwind CSS 4**, lucide icons | Fast dev server, small bundles, utility CSS for the Bento design |
| Backend | **Node.js 20+**, **Express 5** | Simple, well known, async errors handled natively |
| Database | **SQLite** via **better-sqlite3** (WAL mode) | Zero setup: the database is a single file, created automatically |
| Real time | **Socket.io 4** | Chat, offers, order updates and presence |
| Validation | **zod** | Every request body and query is validated |
| Security | bcryptjs, jsonwebtoken, helmet, express-rate-limit | See [security](docs/ARCHITECTURE.md#8-how-the-non-functional-requirements-are-met) |
| Payments | Built-in demo gateway + **Stripe Checkout** (optional) | Works offline; real payments with one key |
| Tests | Node's built-in test runner + supertest, autocannon for load | No extra test framework needed |

**UI design: Bento Grids.** Modular rounded tiles in mixed sizes, one elevated tile per screen and one bold accent tile. The palette comes from the subject: Bengal indigo `#1C2340`, mustard-field yellow `#E8B321` (reserved for Dor-Dam), sindoor red, paddy green and a monsoon-mist background. Everything related to Dor-Dam carries a dashed **kantha running-stitch** border. Type is *Anek Bangla* (headings, with Bangla script support) and *Instrument Sans* (body).

---

## Quick start

You need **Node.js 20 or newer** ([download the LTS](https://nodejs.org)).

```bash
git clone https://github.com/<your-username>/haat.git
cd haat
npm run setup      # installs everything, creates server/.env, loads demo data
npm run dev        # starts the API (port 4000) and the web app (port 5173)
```

Open **http://localhost:5173** and log in with one of the [demo accounts](#demo-accounts-and-test-cards).

---

## Detailed setup guide

### 1. Install the prerequisites

| Tool | Version | Check | Get it |
|---|---|---|---|
| Node.js | 20 or newer (22 LTS recommended) | `node -v` | https://nodejs.org |
| npm | comes with Node | `npm -v` | |
| Git | any | `git --version` | https://git-scm.com |

> **Windows:** use the official Node installer. During install, `better-sqlite3` downloads a prebuilt binary for your Node version, so no compiler is needed. If you use a very new or odd Node version and see a `node-gyp` error, install Node 22 LTS.
> **macOS / Linux:** the installer or `nvm install 22` both work.

### 2. Get the code

```bash
git clone https://github.com/<your-username>/haat.git
cd haat
```

### 3. Install and configure (one command)

```bash
npm run setup
```

This script ([`scripts/setup.js`](scripts/setup.js)):

1. checks your Node version
2. runs `npm install` in the root, `server/` and `client/`
3. copies `server/.env.example` → `server/.env` and generates a random `JWT_SECRET`
4. creates the SQLite database at `server/data/haat.db` and loads the demo marketplace: 12 categories, 59 products, 17 users, orders, reviews, chats, live negotiations, open group buys, follows and notifications

<details>
<summary>Prefer to do it by hand?</summary>

```bash
npm install
npm install --prefix server
npm install --prefix client
cp server/.env.example server/.env      # Windows: copy server\.env.example server\.env
# edit server/.env and set JWT_SECRET to any long random string
npm run seed
```
</details>

### 4. Run it

```bash
npm run dev
```

| What | URL |
|---|---|
| Web app (use this) | http://localhost:5173 |
| API | http://localhost:4000/api/health |

The web app proxies `/api`, `/uploads` and websockets to port 4000, so everything behaves as one site.

### 5. (Optional) Turn on Stripe payments

The built-in demo gateway works without any setup. To also offer real Stripe Checkout in test mode:

1. Create a free account at https://dashboard.stripe.com and stay in **Test mode**.
2. Copy the **Secret key** (`sk_test_…`) from *Developers → API keys*.
3. Paste it into `server/.env`: `STRIPE_SECRET_KEY=sk_test_...`
4. Restart `npm run dev`. A "Stripe Checkout" option now appears at checkout. Pay with `4242 4242 4242 4242`, any future date and any CVC.

If Stripe rejects the currency for your account, set `STRIPE_CURRENCY=usd` (amounts are then charged as the same number in cents, which is fine for testing).

### 6. Reset the demo data at any time

```bash
npm run seed
```

---

## Adding real product photos

Out of the box every product has generated artwork, so the shop never shows a broken image. To use real photos:

**Option A: download the 24 pre-selected photos (one command).** `server/seed-images/sources.json` lists freely licensed Wikimedia Commons photos of kantha, Jamdani, pottery, jute, bell metal, bamboo, tea, pitha and rickshaw art.

```bash
npm run images     # downloads them into server/seed-images/ and records each photographer + licence
npm run seed       # loads them into the shop
```

The credit (in the form *Photo: photographer, licence, via Wikimedia Commons*) is shown on the product photo, as those licences require.

**Option B: drop in your own photos.**

1. Open [`server/seed-images/IMAGE_GUIDE.md`](server/seed-images/IMAGE_GUIDE.md). It lists every product, the exact file name to use (e.g. `leather-messenger-bag.jpg`) and search links to Pexels, Unsplash and Commons.
2. Download a photo you're allowed to use (Pexels and Unsplash photos are free, no attribution needed).
3. Rename it to that file name and put it in **`server/seed-images/`** (`.jpg`, `.png` or `.webp`).
4. Run `npm run seed`.

Commit `server/seed-images/` so everyone who clones the repo gets the same photos. Sellers can also upload photos for their own products from the product form, which stores them in `server/uploads/`. Details: [`server/seed-images/README.md`](server/seed-images/README.md).

### Configuration reference

All settings live in `server/.env` (documented in [`server/.env.example`](server/.env.example)):

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4000` | API + websocket port |
| `CLIENT_URL` | `http://localhost:5173` | Allowed origin; Stripe return URLs |
| `JWT_SECRET` | generated | Signs login tokens. **Required** in production |
| `DB_FILE` | `data/haat.db` | SQLite file location |
| `STRIPE_SECRET_KEY` | empty | Enables Stripe Checkout |
| `STRIPE_CURRENCY` | `bdt` | Currency sent to Stripe |
| `SHIPPING_FEE` / `FREE_SHIPPING_OVER` | `60` / `1500` | Delivery rules per shop (taka) |
| `DEAL_HOLD_HOURS` | `24` | How long a Dor-Dam price is held |
| `MAX_OFFER_ROUNDS` | `3` | Offers per buyer per item |
| `BACKUP_INTERVAL_HOURS` / `BACKUP_KEEP` | `0` / `7` | Automatic backups (0 = off) |
| `NODE_ENV`, `TRUST_PROXY`, `FORCE_HTTPS` | | Production behind HTTPS |

---

## Demo accounts and test cards

Every demo account uses the password **`Password123!`**. The login page also has one-click demo buttons.

| Role | Email | What to try |
|---|---|---|
| Customer | `customer@haat.test` | A pending counter-offer on the Dhakai Jamdani, a seller counter on the brass elephant, three orders at different delivery stages, a chat with a workshop |
| Seller | `seller@haat.test` (Shuchi Kantha Ghar) | An offer waiting in the Dor-Dam inbox, an order to ship, sales chart |
| Admin | `admin@haat.test` | Platform stats, user management, an unanswered support message |
| Other sellers | `rupganj@`, `matir@`, `sonali@`, `kansa@`, `pantry@`, `pati@`, `rickshaw@`, `leather@`, `weave@haat.test` | Each has its own shop |
| Other customers | `tanvir@`, `farhana@`, `imran@`, `nusrat@`, `arif@haat.test` | Handy for testing group buys with several people |

**Demo card gateway**

| Card number | Result |
|---|---|
| `4242 4242 4242 4242` | Approved |
| `4000 0000 0000 0002` | Declined |

Use any future expiry (e.g. `12/30`) and any 3-digit CVC.

**A two-minute tour of Dor-Dam:** open two browsers (or one normal and one private window). Log in as the customer in one and the seller in the other. As the customer, open *Indigo Kantha Cushion Cover* and offer ৳1,200. The seller's *Dor-Dam offers* page shows it instantly. Click **Counter** with ৳1,250, accept it as the customer, then add it to the cart at the deal price.

**Seller-started haggle:** as the seller, open *Messages*, pick the conversation with Ayesha, click **Offer this buyer a price**, choose a product and send. The customer sees the offer card and a notification immediately.

**Haat Together:** as the customer, open *Golden Jute Tote*. Tanvir has already started a group of 3 at ৳620. Click **Join**, then log in as `farhana@haat.test` in another window and join from the invite link. The group fills and both of you get ৳620 in your cart.

---

## Project structure

```
haat/
├── package.json            # root scripts: setup, dev, build, start, seed, test…
├── .github/workflows/ci.yml# GitHub Actions: tests + build on every push
├── .gitignore              # keeps secrets, node_modules, database and uploads out of Git
├── .gitattributes          # consistent line endings across Windows/macOS/Linux
├── .editorconfig           # shared editor formatting
├── .node-version           # Node 22, used by Render and GitHub Actions
├── scripts/setup.js        # one-command install + config + seed
├── docs/
│   ├── ARCHITECTURE.md     # system, data model, Dor-Dam state machine, NFRs
│   ├── API.md              # every endpoint and socket event
│   └── screenshots/
├── server/                 # Express + Socket.io + SQLite
│   ├── .env.example
│   ├── seed-images/        # real product photos (drop-in), sources.json, credits.json, IMAGE_GUIDE.md
│   ├── src/
│   │   ├── index.js        # entry: HTTP server, sockets, housekeeping, shutdown
│   │   ├── app.js          # Express app: security middleware, routes, static client
│   │   ├── config.js       # all settings from .env
│   │   ├── db/
│   │   │   ├── schema.sql  # tables + indexes (applied automatically)
│   │   │   ├── index.js    # connection (WAL, foreign keys)
│   │   │   ├── seed.js     # loads the demo marketplace
│   │   │   ├── seed-data.js# categories, shops, products (edit this to change the catalog)
│   │   │   └── art.js      # generates SVG product artwork (fallback when no photo)
│   │   ├── middleware/     # auth (JWT cookie, roles), zod validation, errors
│   │   ├── routes/         # auth, catalog, cart, checkout, orders, offers, groups,
│   │   │                   # social, conversations, seller, admin, uploads
│   │   ├── services/       # business logic
│   │   │   ├── offers.js   # ★ Dor-Dam engine
│   │   │   ├── cart.js     # pricing (single source of truth)
│   │   │   ├── checkout.js # orders per seller, demo + Stripe payments
│   │   │   ├── orders.js   # status flow + tracking timeline
│   │   │   ├── groups.js   # ★ Haat Together group buying
│   │   │   ├── notifications.js
│   │   │   ├── conversations.js
│   │   │   └── realtime.js # emitToUser() helper
│   │   ├── socket/index.js # authenticated Socket.io
│   │   └── utils/
│   ├── scripts/
│   │   ├── backup.js       # online SQLite backup with rotation
│   │   ├── loadtest.js     # performance check (autocannon)
│   │   ├── fetch-images.js # downloads photos in seed-images/sources.json
│   │   └── image-guide.js  # writes seed-images/IMAGE_GUIDE.md
│   ├── tests/api.test.js   # end-to-end API tests
│   ├── data/               # haat.db (git-ignored, created on first run)
│   └── uploads/            # product images (git-ignored, seed regenerates)
└── client/                 # React + Vite + Tailwind
    ├── index.html
    ├── vite.config.js      # dev proxy to the API
    └── src/
        ├── main.jsx, App.jsx   # providers + routes (lazy-loaded)
        ├── index.css           # design tokens + Bento utilities
        ├── lib/                # api client, formatters, socket
        ├── context/            # Auth, Cart, Wishlist, Realtime (socket + notifications)
        ├── components/         # Layout, ProductCard, DorDamPanel ★, TogetherPanel, Share, OrderTimeline…
        └── pages/
            ├── Home, Catalog, ProductDetail, Shop
            ├── Cart, Checkout, CheckoutResult, Orders, OrderDetail, Deals
            ├── Messages, Saved, Following, Together, Login, Register, Account, NotFound
            ├── seller/   Dashboard, Products, ProductForm, Orders, Offers
            └── admin/    Dashboard
```

## Available scripts

Run from the repository root:

| Command | What it does |
|---|---|
| `npm run setup` | Install all dependencies, create `server/.env`, seed demo data |
| `npm run install:all` | Install dependencies only, including build tools, even when `NODE_ENV=production` (used by hosting build steps) |
| `npm run dev` | API on :4000 and web app on :5173, both with live reload |
| `npm run seed` | Reset the database to the demo marketplace |
| `npm test` | Run the end-to-end API test suite (uses a throwaway database) |
| `npm run build` | Build the web app into `client/dist` |
| `npm start` | Production mode: one server on :4000 serving API, sockets and the built app |
| `npm run backup` | Back up the database to `server/backups/` (keeps the newest 7) |
| `npm run images` | Download the photos listed in `server/seed-images/sources.json`, with credits |
| `npm run images:guide` | Regenerate `server/seed-images/IMAGE_GUIDE.md` (which products still need a photo) |
| `npm run loadtest` | With the server running, measure latency at 50 concurrent users |

## How it works

```mermaid
flowchart LR
  B["Browser<br/>React SPA"] -- "REST + httpOnly cookie" --> A["Express API"]
  B <-- "Socket.io" --> S["Realtime"]
  A --> SV["Services<br/>offers · cart · checkout · orders · chat"]
  S --> SV
  SV --> D[("SQLite")]
  SV -. optional .-> ST["Stripe"]
```

- **Request path:** route → zod validation → service (business rules) → SQLite → JSON.
- **Realtime path:** a service saves first, then calls `emitToUser(id, event)`. Every connected tab of that user receives it.
- **Checkout:** the cart is split into one order per workshop, paid in a single payment.

Full detail, with the data model, the Dor-Dam state machine and how each non-functional requirement is met: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**. Every endpoint: **[docs/API.md](docs/API.md)**.

## Testing and performance

```bash
npm test
```

The 18 tests cover registration, login and validation; catalog search, filters, sorting and price privacy; the Dor-Dam rules and a full negotiation into the cart; auto-accept; manual mode; seller-initiated special prices; cart, checkout and both demo card outcomes; order tracking permissions and timeline; refunds on cancellation; product CRUD and ownership; messaging, support and admin; reviews limited to buyers; wishlist with price-drop alerts; following with feed and notifications; a full Haat Together group into the cart; and seller analytics.

```bash
npm run dev          # in one terminal
npm run loadtest     # in another
```

Measured on a 2-core cloud machine with 50 concurrent connections:

| Endpoint | Requests/s | p50 | p99 |
|---|---|---|---|
| Catalog (filtered + sorted) | ~1,300 | 36 ms | 62 ms |
| Search | ~1,300 | 36 ms | 74 ms |
| Product detail | ~1,500 | 32 ms | 47 ms |

That is well under the 2-second page-load requirement. In a headless Chrome test, full pages load in about 0.7–1.2 s, including fonts and images.

## Deployment

Haat runs as a **single Node service**: build the client, start the server, and it serves everything on one port.

**Render.com (free plan works for a demo):**

1. Push the repo to GitHub, then in Render click **+ New → Web Service** and connect the repo.
2. **Language:** Node · **Branch:** `main` · **Root Directory:** empty
3. **Build Command:** `npm run install:all && npm run build`
4. **Start Command:** `npm start`
5. **Instance type / Compute:** Free
6. **Environment variables:** `NODE_ENV=production`, `JWT_SECRET=<long random string>`, `CLIENT_URL=https://<your-app>.onrender.com`, `TRUST_PROXY=true`, `FORCE_HTTPS=true`, `AUTO_SEED=true`, and optionally `STRIPE_SECRET_KEY`.
7. Click **Deploy**. The `.node-version` file makes Render use Node 22.

On the free plan the service sleeps after 15 minutes without visitors and takes about a minute to wake, and its disk is temporary: the SQLite database and uploaded photos and voice notes reset on every redeploy, restart or sleep. `AUTO_SEED=true` reloads the demo shop each time, which suits a course demo. To keep real data, use a paid instance with a persistent disk and set `DB_FILE=/var/data/haat.db`.

The same steps work on Railway, Fly.io or any VPS (behind Nginx with Let's Encrypt).

**Scaling further.** The services use standard SQL, so moving to PostgreSQL means swapping the driver in `db/index.js`. Add `@socket.io/redis-adapter` to run several instances behind a load balancer, and move `uploads/` to object storage (S3 or Cloudflare R2).

## Troubleshooting

| Problem | Fix |
|---|---|
| `npm run setup` fails on `better-sqlite3` / `node-gyp` | Use Node 22 LTS (`node -v`). Delete `server/node_modules` and run `npm run setup` again |
| Port 4000 or 5173 already in use | Change `PORT` in `server/.env`. For the client, run `npm run dev --prefix client -- --port 5174` |
| Logged out right after logging in | Open the app at `http://localhost:5173` (not `127.0.0.1`) so cookies match |
| Product images missing | Run `npm run seed`: it regenerates the artwork in `server/uploads/seed/` |
| My photo isn't showing | The file name must match the product slug exactly (see `IMAGE_GUIDE.md`), sit in `server/seed-images/`, and you must run `npm run seed` afterwards |
| `npm run images` fails for a file | Your network may block Wikimedia, or the file was renamed. The product keeps its artwork; download a replacement by hand (Option B) |
| Chat does not update live | Make sure the API is running; the badge and messages update over the websocket on port 4000 |
| Stripe option not shown | `STRIPE_SECRET_KEY` is empty or the server was not restarted |
| Want a clean slate | `npm run seed` |

## Screenshots

| | |
|---|---|
| ![Catalog](docs/screenshots/02-catalog.jpg) **Catalog with filters** | ![Product](docs/screenshots/03-product-dordam.jpg) **Product page with a counter-offer** |
| ![Messages](docs/screenshots/05-messages.jpg) **Chat with offer cards** | ![Checkout](docs/screenshots/06-checkout.jpg) **Checkout** |
| ![Tracking](docs/screenshots/07-order-tracking.jpg) **Order tracking** | ![Seller](docs/screenshots/08-seller-dashboard.jpg) **Seller dashboard** |
| ![Offers](docs/screenshots/09-seller-offers.jpg) **Seller's Dor-Dam inbox** | ![Admin](docs/screenshots/10-admin.jpg) **Admin** |
| ![Haat Together](docs/screenshots/12-haat-together.jpg) **Haat Together group invite** | ![Notifications](docs/screenshots/13-special-price-notifications.jpg) **Special price + notification centre** |
| ![Seller offer](docs/screenshots/14-seller-offer-from-chat.jpg) **Seller sends a price from the chat** | ![Product form](docs/screenshots/15-product-form.jpg) **Product form: manual mode + group buying** |

<p align="center"><img src="docs/screenshots/11-mobile.jpg" alt="Mobile home page" width="300"></p>

## License

[MIT](LICENSE). Product artwork is generated by `server/src/db/art.js`; all demo people and shops are fictional.
