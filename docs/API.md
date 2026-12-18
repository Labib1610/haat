# API reference

Base URL: `http://localhost:4000/api`. All bodies are JSON. Authentication is an `httpOnly` cookie set by `/auth/login` or `/auth/register` (a `Authorization: Bearer <jwt>` header also works). Errors always look like `{ "error": "message", "details"?: [...] }`.

Roles: 🌐 public · 👤 any logged-in user · 🛍 seller or admin · 🛡 admin only

## Auth and profile
| Method | Path | Who | Body / query | Notes |
|---|---|---|---|---|
| POST | `/auth/register` | 🌐 | `name, email, password, role?=customer\|seller, shop_name?` | Sellers need `shop_name`. Rate-limited |
| POST | `/auth/login` | 🌐 | `email, password` | Rate-limited |
| POST | `/auth/logout` | 🌐 | | Clears the cookie |
| GET | `/auth/me` | 🌐 | | `{ user }` or `{ user: null }` |
| PATCH | `/auth/me` | 👤 | `name, phone, address, city, postal_code, shop_name, shop_bio` | Partial update |
| PATCH | `/auth/me/password` | 👤 | `current_password, new_password` | |

## Catalog
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/categories` | 🌐 | With `product_count` |
| GET | `/products` | 🌐 | Query: `q, category (slug), seller, minPrice, maxPrice, minRating, dordam=1, together=1, inStock=1, featured=1, ids=1,2,3, sort=newest\|price_asc\|price_desc\|rating\|popular, page, limit≤48` → `{ items, total, page, pages, priceRange }` |
| GET | `/products/:idOrSlug` | 🌐 | `{ product, reviews, related, seller, myOffer, canReview, groups, wished, following }` |
| POST | `/products/:id/reviews` | 👤 | `rating 1-5, comment?, media?: [{url, kind}]` (up to 3 photos + 1 voice note, uploaded first). Only buyers with a paid order for the item |
| GET | `/shops/:sellerId` | 🌐 | Public shop profile with stats |

## Cart
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/cart` | 👤 | `{ items, sellers[], count, subtotal, shipping, savings, total, can_checkout }` |
| POST | `/cart/items` | 👤 | `productId, quantity` (adds to existing) |
| PATCH | `/cart/items/:id` | 👤 | `quantity`. Rejected for Dor-Dam deal lines |
| DELETE | `/cart/items/:id` | 👤 | |
| POST | `/cart/deals/:offerId` | 👤 | Adds an accepted Dor-Dam deal at its locked price |
| DELETE | `/cart` | 👤 | Empty the cart |

## Checkout and payment
| Method | Path | Who | Notes |
|---|---|---|---|
| POST | `/checkout` | 👤 | `name, phone, address, city, postal_code?, note?, method=demo\|stripe`. Reserves stock, creates one order per seller. Returns `{ checkoutId, method, total, redirectUrl? }` |
| POST | `/checkout/:id/pay-demo` | 👤 | `card_number, expiry (MM/YY), cvc`. `402` when declined |
| POST | `/checkout/:id/confirm` | 👤 | `session_id`. Verifies a Stripe session server-side |
| POST | `/checkout/:id/cancel` | 👤 | Releases stock, restores cart |
| GET | `/checkout/:id` | 👤 | Checkout with its orders |
| GET | `/config` | 🌐 | `paymentMethods, shippingFee, freeShippingOver, dealHoldHours, maxOfferRounds` |

## Orders and tracking
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/orders` | 👤 | The buyer's orders with item previews |
| GET | `/orders/:idOrCode` | 👤 | Buyer, seller of the order, or admin. Includes `items` and `events` (timeline) |
| PATCH | `/orders/:id/status` | 👤 | `status=processing\|shipped\|out_for_delivery\|delivered\|cancelled, note?, tracking_number?`. Sellers move forward only; buyers may only cancel before shipping. Cancelling a paid order refunds it (`payment_status=refunded`) |

## Dor-Dam offers (headline feature)
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/offers?as=buyer\|seller` | 👤 | Buyer's offers, or offers received (admins see all) |
| POST | `/offers` | 👤 | `productId, amount, quantity?`. Engine answers instantly: `accepted`, `countered` or `pending` |
| POST | `/offers/:id/respond` | 🛍 | Seller: `action=accept\|counter\|reject, amount?` (for counter) |
| POST | `/offers/propose` | 🛍 | Seller sends a special price from a chat: `conversationId, productId, amount, quantity?` → a counter-offer the buyer can accept |
| POST | `/offers/:id/reply` | 👤 | Buyer: `action=accept\|decline` a counter, or `cancel` an open offer |

## Haat Together (group buying)
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/groups?productId=` | 🌐 | Open groups for a product |
| GET | `/groups/mine` | 👤 | Groups you are in |
| GET | `/groups/:id` | 🌐 | One group (public, so invite links work before login). Members show first name + initial only |
| POST | `/groups` | 👤 | `productId`. Starts a group (or returns your open one) |
| POST | `/groups/:id/join` | 👤 | Join. When the last spot fills, every member gets an accepted deal at the group price |
| POST | `/groups/:id/leave` | 👤 | Leave an open group |

## Social and personal
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/wishlist` | 👤 | Saved products |
| GET | `/wishlist/ids` | 👤 | Saved product ids (for heart buttons) |
| POST | `/wishlist/:productId` | 👤 | Toggle → `{ wished }`. Price drops notify savers |
| POST | `/shops/:id/follow` | 👤 | Toggle → `{ following, followers }` |
| GET | `/following` | 👤 | Shops you follow |
| GET | `/feed` | 👤 | Newest products from followed shops |
| GET | `/notifications` | 👤 | `{ items (30 newest), unread }` |
| POST | `/notifications/read-all` | 👤 | |
| POST | `/notifications/:id/read` | 👤 | |

## Messaging
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/conversations` | 👤 | With `other_name, online, unread, last_body` |
| POST | `/conversations` | 👤 | `sellerId?` or `productId?` or `support: true`, optional first `body` |
| GET | `/conversations/:id/messages` | 👤 | Last 60, `?before=<messageId>` for older |
| POST | `/conversations/:id/messages` | 👤 | `body?, productId?, attachment?: {url, kind: image\|audio}` (REST fallback for the socket). A message needs text or an attachment |
| POST | `/conversations/:id/read` | 👤 | Mark as read |

### Socket.io events
Connect to the same origin with credentials; the server reads the auth cookie.

| Direction | Event | Payload |
|---|---|---|
| client → server | `message:send` | `{ conversationId, body?, productId?, attachment? }`, ack `{ ok, message?, error? }` |
| client → server | `typing` | `{ conversationId, typing }` |
| server → client | `message:new` | `{ conversationId, message }` |
| server → client | `conversation:typing` | `{ conversationId, userId, typing }` |
| server → client | `conversation:read` | `{ conversationId, by }` |
| server → client | `presence` | `{ userId, online }` |
| server → client | `offer:update` | `{ offer }` |
| server → client | `order:update` | `{ order }` (with timeline) |
| server → client | `notification:new` | `{ notification }` (also saved in the notification centre) |
| server → client | `group:update` | `{ group }` |

## Seller workspace
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/seller/stats` | 🛍 | Revenue, to-ship, open offers, low stock, 14-day sales, top products (30 days), Dor-Dam funnel, followers |
| GET | `/seller/products` | 🛍 | Own products (admins: all), including private Dor-Dam settings |
| POST | `/seller/products` | 🛍 | `title, description, category_id, price, stock, image_url?, image_credit?, origin?, is_active?, dordam_enabled?, dordam_mode=auto\|manual, floor_price?, auto_accept_price?, group_enabled?, group_size?, group_price?`. Notifies followers |
| PATCH | `/seller/products/:id` | 🛍 | Any subset of the above. A lower price notifies everyone who saved the item |
| PATCH | `/seller/products/:id/stock` | 🛍 | `stock` |
| DELETE | `/seller/products/:id` | 🛍 | Deletes, or archives if it has orders |
| GET | `/seller/orders` | 🛍 | Incoming orders (admins: all) |
| POST | `/uploads` | 🛍 | `multipart/form-data` field `image` (JPG/PNG/WebP/GIF ≤ 3 MB) → `{ url }` |
| POST | `/uploads/media` | 👤 | `multipart/form-data` field `file`: a photo (JPG/PNG/WebP/GIF ≤ 5 MB) or audio (WebM/OGG/M4A/MP3/WAV ≤ 10 MB) → `{ url, kind, size }`. Rate-limited. Attach the returned `url` to a message or review |

## Admin
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/admin/stats` | 🛡 | Users, GMV, Dor-Dam deal rate and savings, support backlog |
| GET | `/admin/users?q=` | 🛡 | Search users |
| PATCH | `/admin/users/:id` | 🛡 | `role?, is_active?` (suspend / reactivate) |

## Health
`GET /health` → `{ ok, uptime, time }`
