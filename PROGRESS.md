# GENTLEMAN demo — progress

Last updated: 2026-11-15

## Redesign round (2026-11-16)

Requested by the store owner after the first demo. All items below are done and were checked in the browser.

- [x] New visual identity: warm paper background, deep navy actions, brass-gold accents, serif headings (Playfair Display) with Manrope text
- [x] One animation system everywhere: page transitions, scroll reveal for cards and sections, hover lift, button press, animated windows, sheets, toasts and counters; disabled automatically for "reduce motion"
- [x] Home page: whole catalog grouped by category, 4 per row on laptops, 2 on phones, no horizontal scrolling rows
- [x] Header: language switch removed, search is a magnifier icon that opens a panel with live results on every keystroke
- [x] Product card: photo, name, one star with rating and review count, price; no favorite button on the card
- [x] Ratings and reviews: Review model, seeded reviews, rating and review count on every product
- [x] Product opens in a window over the current page: swipeable gallery, thumbnails, full-screen viewer, highlighted price block, reviews, related products
- [x] Dashboards in Uzbek or Russian only (no English), including order statuses and activity log texts
- [x] Settings page for Admin and Super Admin: language, password, avatar upload, name, theme (light / dark / system)
- [x] Dark mode for both dashboards
- [x] API test re-run after the changes: 90 passed, 0 failed

Known gaps from this round: some server error messages shown in the dashboards are still English; avatar upload was implemented but not clicked through in the automated browser check; `design-preview/` now holds real screenshots.

## Completed

**Backend**
- [x] Express app with Helmet, CORS allow-list, rate limiting, central error handling
- [x] MongoDB connection with a built-in development database when `MONGODB_URI` is empty
- [x] Models: User, Product, Category, Order, AdminActivity, StoreSettings (validation, indexes, timestamps)
- [x] JWT authentication, bcrypt password hashing, session invalidation on password change/reset
- [x] Role middleware: `authenticateToken`, `requireRole`, `requireCustomer`, `requireAdmin`, `requireSuperAdmin`, `requireStaff`
- [x] Products: public catalog (search, filters, sorting, pagination), admin create/edit/delete, image upload, per-variant stock
- [x] Categories: create/edit/delete/reorder
- [x] Orders: checkout, order numbers, product snapshots, atomic stock reservation, status workflow, cancel with single stock restoration
- [x] Customers list and detail, favorites, inventory, store settings
- [x] Super Admin: analytics for any date range, admin management, activity logs, system overview
- [x] Deterministic seed: 3 staff accounts, 48 customers, 9 categories, 36 products, ~330 orders, activity logs
- [x] Generated product artwork (garments only, no people)

**Frontend**
- [x] Storefront: home, catalog, product, cart, checkout, order success, account, order history, favorites, login
- [x] Admin dashboard: dashboard, products, product form, categories, orders, order detail, customers, inventory, settings
- [x] Super Admin dashboard: overview, analytics, sales reports (CSV), read-only products/orders/customers, admin management, activity logs, system overview
- [x] Separate protected routes per role; separate customer and staff sessions
- [x] Responsive layout: mobile bottom navigation, bottom-sheet filters, collapsible dashboard sidebar
- [x] Uzbek / English storefront texts, DEMO indicators

**Telegram**
- [x] Telegraf bot: `/start`, `/store`, `/help`, `/id`, `/orders`, Open Store Web App button, menu button
- [x] Optional order notifications to an admin chat
- [x] Mini App SDK: auto sign-in, theme detection, Back button, Main button, viewport expansion, safe areas, close
- [x] Backend `initData` signature validation (used whenever `BOT_TOKEN` is set)
- [x] Browser development fallback

**Documentation**
- [x] `README.md`, `PROGRESS.md`, `backend/.env.example`, `frontend/.env.example`

## Testing results

### Automated API test — `npm run test:api` → **90 passed, 0 failed**

| Area | Result |
|---|---|
| Backend startup, database connection, seed script, seed reset | Pass |
| Customer, Admin and Super Admin login; wrong password → 401 | Pass |
| Public registration cannot create ADMIN / SUPER_ADMIN | Pass |
| Customer cannot access any admin or super admin endpoint (403) | Pass |
| Admin cannot access analytics, admin management, logs, system (403) | Pass |
| Product creation, editing and deletion by Admin | Pass |
| Super Admin cannot create, edit, delete products or change stock (403) | Pass |
| Super Admin cannot create categories or change order status (403) | Pass |
| Category create / edit / delete; category with products cannot be deleted | Pass |
| Checkout, order number, server-side prices, form validation | Pass |
| Ordering more than the stock is rejected (409) | Pass |
| Stock decreases on order and is restored on cancel | Pass |
| 3 simultaneous cancel requests restore stock exactly once | Pass |
| Order status workflow, no backward moves, completed order cannot be cancelled | Pass |
| A customer cannot read another customer's order | Pass |
| Analytics: revenue = sum of days = sum of categories = sum of products | Pass |
| Super Admin creates an Admin; the Admin signs in with those credentials | Pass |
| Disable admin (session stops immediately), re-activate, reset password | Pass |
| Super Admin account cannot be changed through Admin Management | Pass |
| No password or password hash in responses or activity logs | Pass |

### Browser checks (headless Chrome, mobile 390×844 and desktop 1440×900)

| Check | Result |
|---|---|
| Frontend production build | Pass |
| Vite dev server starts; `/api` and `/uploads` proxy work | Pass |
| Home, catalog, product pages render with no console errors or failed requests | Pass |
| Cart → checkout → order success → order history (order `GM-100334` created) | Pass |
| Guest opening `/checkout` is sent to `/login` | Pass |
| Customer opening `/admin` is sent to `/staff/login` | Pass |
| Admin opening `/super/admins` is sent to `/admin` | Pass |
| Super Admin opening `/admin/products/new` is sent to `/super` | Pass |
| All Admin pages and all Super Admin pages render | Pass |
| Dark theme preview (`?theme=dark`) | Pass |
| Telegram browser fallback (no Telegram session) | Pass |

### Other checks
- Telegram `initData` validation with a synthetic token: a valid signature is accepted; a wrong bot token and tampered user data are rejected.
- Without `BOT_TOKEN` the server starts normally and `npm run bot` exits with a clear message.

### Bugs found during testing and fixed
- After a successful order the page returned to the empty cart instead of the success page.
- Favorites were synced with the staff session while a dashboard was open (403 in the console).
- Product rows on the mobile home page started at the screen edge; price filter placeholders were cut off.

## Not tested

- **Inside a real Telegram client.** No bot token was available, so `/start`, the Open Store button, the native Back/Main buttons, safe areas and order notifications were not exercised against Telegram itself. The code paths are implemented, and signature validation was tested separately.
- Image upload through the browser form (the upload endpoint's permission check is covered; an actual file upload was not automated).
- Real phones and browsers other than Chrome.
- There are no automated frontend unit tests.

## Pending / ideas

- Replace the placeholder logo with the original file (see README → Brand logo).
- Replace illustrations with real product photos.
- Russian language for the storefront.
- Customer-side order cancellation, promo codes, delivery pricing.
- Banner editing screen in the Admin settings (the API already accepts banners).

## Known limitations

- Demo only: no payment processing, no real orders.
- Development database (`mongodb-memory-server`) is for local use; set `MONGODB_URI` for anything else.
- Uploaded images are stored on local disk.
- JWTs are stored in `localStorage`.
- Order creation does not use a MongoDB transaction (a standalone server does not support them); stock is protected by atomic updates with rollback instead.
- Saving the full product form overwrites variant stock; a customer order placed at that exact moment could be overwritten. The Inventory page uses atomic updates and does not have this problem.
- Dashboards and server error messages are in English only.
- `npm run test:api` leaves test records behind; run `npm run seed:reset` to clean up.
