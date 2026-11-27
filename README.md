# GENTLEMAN — Telegram Mini App e-commerce demo

A complete, working **demo** online store for a men's clothing shop called **GENTLEMAN**.
Customers open a Telegram bot, press **Open Store**, and shop inside Telegram. The same app also runs in a normal browser for development and demonstrations.

> **This is a DEMO.** No real payments, no real customers, no real orders. All statistics come from seeded demo data and are labelled as such in the interface.

---

## Contents

1. [Features](#features)
2. [Technology stack](#technology-stack)
3. [Folder structure](#folder-structure)
4. [Quick start](#quick-start)
5. [Environment variables](#environment-variables)
6. [MongoDB setup](#mongodb-setup)
7. [Seeding and resetting demo data](#seeding-and-resetting-demo-data)
8. [Demo credentials](#demo-credentials)
9. [Roles and permissions](#roles-and-permissions)
10. [How to test each role](#how-to-test-each-role)
11. [Telegram bot and Mini App](#telegram-bot-and-mini-app)
12. [Brand logo and product images](#brand-logo-and-product-images)
13. [API overview](#api-overview)
14. [Tests](#tests)
15. [Demo limitations](#demo-limitations)
16. [Before going to production](#before-going-to-production)

---

## Features

**Storefront (customer)**
- Home page: promo carousel, category navigation, new arrivals, recommended, popular, discounted and recently viewed products, footer with store info and social links.
- Catalog: search, category / price / size / color / discount / in-stock filters, sorting (newest, popular, price, discount), "load more".
- Product page: image gallery, price / old price / discount, sizes and colors with per-variant stock, required size selection, quantity, favorites, related products.
- Cart (saved in `localStorage`): change quantity, size and color, live price and stock refresh, subtotal / discount / total.
- Demo checkout with validation → order number → success page → order history in the account.
- Account: profile, order history, order details with status timeline, favorites, logout.
- Home page shows the whole catalog by category, 4 products per row on laptops and 2 on phones.
- Search opens from the magnifier icon and shows matching products while typing.
- Product cards show photo, name, rating with review count and price; a product opens in a window over the page with a swipeable gallery, full-screen photo viewer and reviews.
- Uzbek interface by default (English switch in the footer); prices in so'm (UZS).

**Admin dashboard** (`/admin`) — daily store management
- Products: create, edit, delete, multiple image upload, prices and discounts, sizes, colors, stock per size/color, activate/deactivate, featured.
- Categories: create, edit, delete, image, display order.
- Orders: list with status tabs and search, details, confirm → processing → shipped → completed, cancel with a reason.
- Customers with order history, inventory with low-stock monitoring, store information.
- Personal settings (also for the Super Admin): language (Uzbek / Russian), theme (light / dark / system), avatar, name, password.

**Super Admin dashboard** (`/super`) — read-only business view + admin management
- Overview with revenue, orders, average order value, pending / completed / cancelled orders, products, customers, active admins.
- Revenue and orders charts, sales by category, best / least selling products, low stock, recent orders, recent admin activity.
- Date filters: today, 7 / 30 / 90 days, custom range.
- Product performance (units sold, revenue, remaining stock, rank), order analytics, customer statistics, sales reports with CSV export.
- Admin Management: create admin accounts, show credentials once, edit, disable / activate, reset password, activity history.
- Admin activity logs and a system overview.

**Telegram**
- Telegraf bot with `/start`, `/store`, `/help`, `/id`, `/orders` and an **Open GENTLEMAN Store** Web App button.
- Mini App SDK integration: automatic sign-in, theme detection (light/dark), native Back and Main buttons, viewport expansion, safe areas, closing the app.
- Optional new-order notifications to an admin chat.

---

## Technology stack

| Part | Technologies |
|---|---|
| Frontend | React 18, Vite 5, JavaScript (JSX only), Tailwind CSS 3, React Router DOM 6, Axios, Lucide React, Context API, bundled Manrope and Playfair Display fonts |
| Backend | Node.js, Express 4, MongoDB, Mongoose 8, JWT, bcryptjs, Telegraf 4, dotenv, CORS, Helmet, express-rate-limit, multer (image upload) |
| Dev database | `mongodb-memory-server` (a real `mongod` binary managed automatically; used only when `MONGODB_URI` is empty) |

No TypeScript anywhere. Charts are small hand-written SVG components, so there is no chart library.

---

## Folder structure

```
gentleman-demo/
├── package.json              root helper scripts (dev, build, seed, test)
├── scripts/dev.js            starts backend + frontend together
├── design-preview/           static design mockups (PNG) made before the build
├── backend/
│   ├── .env.example
│   ├── tests/api.test.js     end-to-end API checks (90 assertions)
│   ├── uploads/              demo artwork (generated) and uploaded images
│   └── src/
│       ├── app.js            Express app: security headers, CORS, static files, routes
│       ├── server.js         startup: database, auto-seed, HTTP server, bot
│       ├── config/           env.js (all settings), db.js (MongoDB connection)
│       ├── models/           User, Product, Category, Order, AdminActivity, StoreSettings
│       ├── middleware/       auth.js (JWT + roles), error.js, upload.js
│       ├── controllers/      auth, product, category, order, customer, admins, settings
│       ├── services/         orderService (stock + workflow), analyticsService, telegramService, activityService
│       ├── routes/index.js   every endpoint with its permission guard
│       ├── bot/              Telegraf bot (embedded or standalone)
│       ├── seed/             seed data, deterministic generator, product artwork
│       └── utils/            constants, helpers
└── frontend/
    ├── .env.example
    ├── index.html            loads the Telegram Web App SDK
    └── src/
        ├── App.jsx           all routes (store, /admin, /super)
        ├── main.jsx
        ├── assets/logo.svg   brand mark (placeholder — see "Brand logo")
        ├── components/       ui.jsx, ProductCard.jsx, Charts.jsx
        ├── layouts/          StoreLayout.jsx, DashboardLayout.jsx (+ role guard)
        ├── pages/store/      Home, Catalog, ProductDetails, Cart, Checkout, Account
        ├── pages/admin/      Admin.jsx (admin-only pages), Shared.jsx (pages used by both dashboards)
        ├── pages/super/      Super.jsx (analytics, reports, admin management, logs, system)
        ├── context/          AuthContext, ShopContext (cart, favorites), UiContext (language, toasts)
        ├── hooks/            useFetch
        ├── services/api.js   Axios instance and session handling
        ├── telegram/         telegram.js (SDK wrapper), hooks.js (Back / Main button)
        ├── utils/            format.js, storage.js, translations.js
        └── styles/index.css  Tailwind layers and colour tokens
```

---

## Quick start

Requirements: **Node.js 18 or newer** (developed on Node 22). MongoDB is optional — see [MongoDB setup](#mongodb-setup).

```bash
# 1. Install dependencies (from the project root)
npm run install:all

# 2. Create the environment files (the defaults work as they are)
copy backend\.env.example backend\.env        # Windows
copy frontend\.env.example frontend\.env
#   cp backend/.env.example backend/.env      # macOS / Linux
#   cp frontend/.env.example frontend/.env

# 3. Start backend + frontend
npm run dev
```

- Store: <http://localhost:5173>
- Staff sign-in: <http://localhost:5173/staff/login>
- API: <http://localhost:5000/api/health>

On the first start the backend downloads a MongoDB binary (one time, a few hundred MB), then creates the demo data automatically.

**Starting the parts separately**

```bash
npm run dev --prefix backend     # API on http://localhost:5000  (node --watch)
npm run dev --prefix frontend    # Vite on http://localhost:5173 (proxies /api and /uploads to the backend)
```

**Single-port mode** (handy for a tunnel or a simple deployment): build the frontend and let the backend serve it.

```bash
npm run start                    # = build frontend, then start backend
# everything is now on http://localhost:5000
```

---

## Environment variables

### `backend/.env`

| Variable | Default | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | `production` disables the dev database, auto-seed and seed script |
| `PORT` | `5000` | API port |
| `MONGODB_URI` | *(empty)* | MongoDB connection string. Empty = built-in development database |
| `JWT_SECRET` | dev value | Secret for signing tokens. **Must** be changed for production |
| `JWT_EXPIRES_IN` | `7d` | Session lifetime |
| `CLIENT_URL` | `http://localhost:5173` | Allowed frontend origins (comma separated) for CORS |
| `DEMO_MODE` | `true` | Shows the DEMO labels |
| `GOOGLE_TRANSLATE_API_KEY` | *(empty)* | Google Cloud Translation API key. Enables Russian and machine-translated English in the store; results are cached in MongoDB |
| `DEMO_AUTH_ENABLED` | `true` | Enables "Continue as demo customer" and unverified Telegram users when no bot token is set |
| `AUTO_SEED` | `true` | Seed an empty database on start |
| `SEED_*` | see file | Logins and passwords created by the seed script |
| `BOT_TOKEN` | *(empty)* | Telegram bot token from @BotFather |
| `WEB_APP_URL` | *(empty)* | Public **https** URL of the Mini App |
| `ADMIN_CHAT_ID` | *(empty)* | Chat that receives new-order notifications |
| `TELEGRAM_CHANNEL_ID` | *(empty)* | Channel for new-product posts, e.g. `@gentleman_shop` (the bot must be a channel admin) |
| `RUN_BOT_IN_SERVER` | `true` | `true` = bot runs inside the API process; `false` = run `npm run bot` separately |

### `frontend/.env`

| Variable | Default | Purpose |
|---|---|---|
| `VITE_PROXY_TARGET` | `http://localhost:5000` | Backend address for the Vite dev proxy |
| `VITE_API_URL` | *(empty)* | Set only when the API lives on another domain |

Never put secrets in the frontend: every `VITE_*` value is public. `BOT_TOKEN` is used only by the backend.

---

## MongoDB setup

**Option A — nothing to install (default).** Leave `MONGODB_URI` empty. The backend starts a real `mongod` through `mongodb-memory-server` on port `27018` and keeps the data in `backend/.data/db`, so the demo data survives restarts.

**Option B — your own MongoDB.** Install MongoDB Community Server or use MongoDB Atlas, then set for example:

```
MONGODB_URI=mongodb://127.0.0.1:27017/gentleman_demo
```

Use option B for anything beyond a local demo.

---

## Seeding and resetting demo data

```bash
npm run seed          # seeds an EMPTY database (does nothing if data exists)
npm run seed:reset    # wipes ALL data and re-creates the demo data set
```

Both work while the backend is running. The seed creates:

- 1 Super Admin, 2 Admins, 48 customers
- 9 categories, 36 products with stock per size/color
- about 330 orders spread over the last 90 days, with status history
- admin activity logs, store settings and banners

The generator uses a fixed random seed, so the data set is the same every time. Order dates are relative to the moment of seeding, so the "last 7 days" filter always has data. Statistics are **stored**, not re-invented on each page load: revenue, units sold, category totals and product totals are all calculated from the same orders and always add up.

---

## Demo credentials

For **local development only**. They come from the `SEED_*` variables in `backend/.env`.

| Role | Login | Password | Where |
|---|---|---|---|
| SUPER_ADMIN | `superadmin` | `Super123!` | `/staff/login` → `/super` |
| ADMIN | `admin1` | `Admin123!` | `/staff/login` → `/admin` |
| ADMIN | `admin2` | `Admin123!` | `/staff/login` → `/admin` |
| CUSTOMER | `demo` | `Customer123!` | `/login` (or the **demo customer** button) |

Other seeded customers are `customer01` … `customer47` with the same customer password. All passwords are stored as bcrypt hashes.

**Demo buttons.** On `/staff/login` opened from `localhost`, two buttons sign in as the seeded **Admin** (`admin1`) or **Super Admin** (`superadmin`) without a password (`POST /api/auth/demo-staff`). The server allows this only while `DEMO_AUTH_ENABLED=true` and `NODE_ENV` is not `production`, only for those two seeded accounts, and only for requests made directly on this computer: requests arriving through a tunnel or proxy (they carry forwarding headers or a public host name) are refused with 403. Still, set `DEMO_AUTH_ENABLED=false` for any real deployment.

---

## Roles and permissions

There are exactly three roles. **Permissions are enforced by the backend** (`backend/src/middleware/auth.js`, `backend/src/routes/index.js`). The frontend only hides what a role cannot use.

| Action | CUSTOMER | ADMIN | SUPER_ADMIN |
|---|:-:|:-:|:-:|
| Browse the store | ✅ | ✅ | ✅ |
| Place orders, own order history, favorites | ✅ | ❌ | ❌ |
| Create / edit / delete products, upload images, change stock | ❌ | ✅ | ❌ **(403)** |
| Create / edit / delete / reorder categories | ❌ | ✅ | ❌ **(403)** |
| Change order status, cancel orders | ❌ | ✅ | ❌ **(403)** |
| Edit store settings | ❌ | ✅ | ❌ |
| View products, orders, customers, inventory | ❌ | ✅ | ✅ read-only |
| Business analytics, sales reports | ❌ | ❌ **(403)** | ✅ |
| Create / edit / disable admins, reset passwords | ❌ | ❌ **(403)** | ✅ |
| Admin activity logs, system overview | ❌ | ❌ **(403)** | ✅ |

Details worth knowing:

- Public registration always creates a `CUSTOMER`; a `role` field sent by the client is ignored.
- Admin Management only ever touches accounts with the `ADMIN` role, so the Super Admin account cannot be edited, disabled or reset through it, and no endpoint can create or promote a Super Admin.
- The role and the active flag are re-read from the database on every request. Disabling an admin signs them out immediately.
- Changing or resetting a password invalidates all older sessions of that account.
- Admin credentials are returned **once** when the account is created or reset. Only the bcrypt hash is stored, and passwords never appear in activity logs.

---

## How to test each role

The store and the dashboards keep **separate sessions**, so you can have the shop open in one tab and a dashboard in another.

**Customer**
1. Open <http://localhost:5173>, browse, search and filter the catalog.
2. Open a product, choose a color and size, add it to the cart and to favorites.
3. Go to the cart → **Rasmiylashtirish**. Sign in with **Demo mijoz sifatida davom etish**.
4. Submit the form. You get an order number such as `GM-100332`.
5. Try `/admin` or `/super` — you are sent to the staff sign-in page.

**Admin** (`admin1` / `Admin123!` at `/staff/login`)
1. **Orders** → the order you just placed is at the top. Open it, confirm it, move it through the statuses, or cancel it with a reason (stock is restored).
2. **Add Product** → create a product with images, sizes, colors and stock; then edit and delete it.
3. **Categories**, **Inventory**, **Customers**, **Settings**.
4. Open `/super/admins` — you are sent back to `/admin`.

**Super Admin** (`superadmin` / `Super123!`)
1. **Overview / Analytics / Sales Reports** with the date filters.
2. **Products** is read-only: there are no create, edit or delete controls.
3. **Admin Management** → **Create admin** → copy the credentials shown once → sign out and sign in as the new admin.
4. Disable that admin and check that the account can no longer sign in.

To verify that the server (not just the interface) blocks forbidden actions, run `npm run test:api`.

---

## Telegram bot and Mini App

Everything Telegram-related is optional: without a token the store still works in the browser.

### 1. Create the bot
1. In Telegram open **@BotFather** → `/newbot` → copy the token.
2. Put it in `backend/.env`: `BOT_TOKEN=123456:ABC...`

### 2. Give the Mini App a public HTTPS address
Telegram only opens **https** URLs. For local testing use a tunnel to one port:

```bash
npm run start                              # backend serves the built frontend on port 5000
cloudflared tunnel --url http://localhost:5000
#   or: ngrok http 5000
```

Put the https address in `backend/.env`:

```
WEB_APP_URL=https://your-tunnel-address.example
```

(You can also tunnel the Vite dev server on port 5173; it already accepts tunnel hosts. Add the tunnel address to `CLIENT_URL` if the API is called from another origin.)

### 3. Start the bot
Restart the backend — with `RUN_BOT_IN_SERVER=true` the bot starts with the API. Alternatively set it to `false` and run:

```bash
npm run bot
```

Do not run both at once: two processes cannot poll the same bot.

On start the bot registers its commands and sets the chat menu button to open the store.

### 4. Try it
Send `/start` to your bot and press **Open GENTLEMAN Store**.

| Command | What it does |
|---|---|
| `/start`, `/store` | Welcome message with the Open Store button |
| `/help` | List of commands |
| `/id` | Shows the chat ID (use it for `ADMIN_CHAT_ID`) |
| `/orders` | Latest 5 orders — only in the admin chat |

### Staff in Telegram

1. Sign in to the dashboard on a computer → **Settings → Telegram → Link Telegram**. A one-time link (valid 10 minutes) opens the bot; press **Start**. The page shows the link as soon as the bot confirms.
2. From then on, in the bot: `/admin` opens the dashboard inside Telegram and signs in automatically (the Mini App's signed `initData` is verified on the server; there is no unverified fallback for staff).
3. **ADMIN only:** `/add` (or the button under `/admin`) starts a step-by-step product form in the chat: photos → name → description → price → sale price → category → sizes → colour → quantity per size → preview → **Joylash** (publish). The product appears on the website immediately (same validation as the dashboard form, logged in the activity log). The Super Admin is refused, as on the website.
4. If `TELEGRAM_CHANNEL_ID` is set (e.g. `@your_channel`; add the bot to the channel as an administrator with the right to post), the product is also posted to the channel with a **🛍 Sotib olish** button that opens it in the Mini App.
5. New-order messages go to `ADMIN_CHAT_ID` and to every linked, active staff member.

Unlinking: Settings → Telegram → Unlink. Wizard state is kept in memory, so restarting the server cancels unfinished product forms.

### 5. Order notifications (optional)
Send `/id` to the bot from the chat that should receive notifications, put the number in `ADMIN_CHAT_ID`, restart. Every new order is then posted there. If Telegram is unreachable the order is still created.

### How sign-in works inside Telegram
- The frontend sends the raw `initData` string to `POST /api/auth/telegram`.
- **With `BOT_TOKEN` set**, the backend validates the signature (HMAC-SHA256 as described in the Telegram documentation) and rejects anything invalid or older than 24 hours. Only then is the Telegram user treated as a real identity.
- **Without `BOT_TOKEN`** and with `DEMO_AUTH_ENABLED=true`, the user is read from `initData` **without validation** and flagged `telegramVerified: false`. This is a demo convenience only.

Data such as `initDataUnsafe.user` in the browser is never trusted as an identity — it is used only to greet the user and prefill forms.

### Browser fallback
In a normal browser the app detects that there is no Telegram session and uses its own header, in-page buttons instead of Telegram's Main button, and login/password or demo sign-in. Add `?theme=dark` to any store URL to preview the dark Telegram theme.

---

## Translation (Google Translate)

The store is written in Uzbek. With `GOOGLE_TRANSLATE_API_KEY` set, Russian and English are produced by the official Google Cloud Translation API through `POST /api/translate`: interface texts, product names, descriptions, categories, banners and reviews. Every text is translated once per language and stored in the `translations` collection, then reused. Without a key the store offers Uzbek and the built-in English texts; Russian is hidden.

To get a key: Google Cloud Console → enable **Cloud Translation API** → Credentials → **API key** (restrict it to that API). Billing must be enabled on the project.

## Delivery location (map)

Customers mark the delivery point on an OpenStreetMap map (Leaflet) at checkout and in **Account → Settings**. "My location" uses the device GPS. The address text is suggested by OpenStreetMap Nominatim (free, light use only — for heavy traffic use a paid geocoder). Admins see the point on the order page with links to Google Maps and Yandex Maps.

## Brand logo and product images

**Logo.** The original GENTLEMAN logo is `frontend/src/assets/logo.jpg` (also `frontend/public/logo.jpg` for the browser tab icon). To change it, replace both files.

**Product images.** Demo products use generated flat-lay illustrations of the garment only — no people, no faces, no emoji — all in a 3:4 ratio (`backend/src/seed/svgArt.js`). To use real photos, an Admin opens **Products → Edit → Images** and uploads JPG / PNG / WEBP files (up to 5 MB each, 8 per product). Keep the image order the same as the color order so that choosing a color shows the matching photo.

---

## API overview

Base URL: `/api`. Protected endpoints need `Authorization: Bearer <token>`.

| Method and path | Access |
|---|---|
| `GET /health`, `/settings`, `/categories`, `/products`, `/products/home`, `/products/facets`, `/products/:idOrSlug` | Public |
| `POST /auth/register`, `/auth/login`, `/auth/demo-customer`, `/auth/telegram` | Public (rate limited) |
| `GET /auth/me`, `PUT /auth/profile`, `PUT /auth/password` | Any signed-in user |
| `POST /orders`, `GET /orders/my`, `GET /orders/my/:id`, `/favorites…` | CUSTOMER |
| `POST /products`, `PUT /products/:id`, `DELETE /products/:id`, `PATCH /products/:id/stock`, `POST /uploads` | ADMIN |
| `POST /categories`, `PUT /categories/:id`, `PUT /categories/reorder`, `DELETE /categories/:id` | ADMIN |
| `PATCH /admin/orders/:id/status`, `PUT /admin/settings` | ADMIN |
| `GET /admin/dashboard`, `/admin/products`, `/admin/categories`, `/admin/inventory`, `/admin/orders`, `/admin/customers` (+ `/:id`) | ADMIN, SUPER_ADMIN |
| `GET /analytics`, `GET /system` | SUPER_ADMIN |
| `GET /admins`, `POST /admins`, `GET/PUT /admins/:id`, `PATCH /admins/:id/status`, `POST /admins/:id/reset-password`, `GET /admins/activity` | SUPER_ADMIN |

Errors: `401` not signed in or session expired, `403` signed in but not allowed, `404` not found, `409` conflict (for example not enough stock), `400` validation.

### Orders and stock
- Statuses: `NEW → CONFIRMED → PROCESSING → SHIPPED → COMPLETED`, and `CANCELLED` from any status that is not final.
- Prices always come from the database; prices sent by the client are ignored.
- Stock is taken with an atomic conditional update per size/color, so two customers cannot buy the same last item. If one line fails, everything already reserved is returned.
- Cancelling flips the status and a `stockRestored` flag in one atomic update, so stock is restored exactly once even with repeated or simultaneous cancel requests.
- Orders store a snapshot of each product (name, price, image, size, color), so deleting or editing a product never changes order history or analytics.

---

## Tests

```bash
npm run dev --prefix backend     # the API must be running
npm run test:api                 # 90 end-to-end checks
```

The script covers sign-in for all roles, every role restriction (including Super Admin being refused product changes and Admin being refused admin management), product and category management, checkout, stock reduction and restoration, the order workflow, analytics consistency and the admin account lifecycle.

It writes test records (an order, a customer, a disabled admin). Run `npm run seed:reset` afterwards to get a clean demo.

---

## Demo limitations

- No payment gateway. Checkout records a demo "pay on delivery" order.
- Product images are illustrations, and the logo is a placeholder.
- Uploaded images are stored on the server's local disk.
- Sessions are JWTs kept in the browser's `localStorage`.
- Without `BOT_TOKEN`, Telegram users are not verified.
- The built-in development database is for local use only.
- The storefront is in Uzbek (English can be switched on in the footer). Dashboards are in Uzbek or Russian, chosen per staff member. Some server error messages are still in English.
- Product reviews are seeded demo data; customers cannot write reviews yet.
- Product names and descriptions are stored in one language.
- No delivery pricing, promo codes, product reviews or customer-side order cancellation.
- Order notifications go to one Telegram chat; there are no email or SMS notifications.

---

## Before going to production

1. **Secrets and config:** strong `JWT_SECRET`, `NODE_ENV=production`, real `MONGODB_URI`, exact `CLIENT_URL`.
2. **Turn demo features off:** `DEMO_AUTH_ENABLED=false`, `DEMO_MODE=false`, `AUTO_SEED=false`; remove the seed credentials and create a real Super Admin with a strong password.
3. **Telegram:** set `BOT_TOKEN` so that `initData` validation is always on; consider a webhook instead of long polling.
4. **Payments:** integrate a provider (Click, Payme, Uzum Bank or Telegram Payments) with server-side confirmation and a paid/unpaid order state.
5. **Database:** a managed MongoDB replica set with backups. With a replica set, wrap order creation in a transaction.
6. **Files:** move uploads to object storage (S3-compatible) with a CDN and image resizing.
7. **Sessions:** consider httpOnly cookies with refresh tokens, and two-factor sign-in for staff.
8. **Operations:** HTTPS, structured logging, error monitoring, a shared store for rate limiting if you run more than one server.
9. **Legal and content:** real product photos, the original logo, privacy policy and public offer, real delivery rules.
10. **Testing:** add automated frontend tests and run a security review before launch.
