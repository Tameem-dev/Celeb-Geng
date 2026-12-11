# Celeb Geng — e-commerce store

Streetwear store for the Celeb Geng brand: a React storefront and admin dashboard (the **frontend**) and a Node.js API with a SQLite database (the **backend**).

```
celeb-geng/
├── package.json            Shortcut scripts to run both halves from the top folder
├── README.md
│
├── frontend/               WHAT CUSTOMERS AND THE OWNER SEE (React + Vite)
│   ├── index.html
│   ├── package.json        Frontend dependencies (React, Vite, framer-motion, GSAP…)
│   ├── vite.config.js      Dev server on :5173, forwards /api and /uploads to the backend
│   ├── public/             Static files (logo)
│   └── src/
│       ├── main.jsx, App.jsx   App entry + all page routes
│       ├── index.css           Global styles, colours, buttons, tables
│       ├── pages/              Storefront pages: Home, Shop, Collections, ProductDetails,
│       │                       Cart, Checkout, Account, Order, Auth (login/register/forgot/reset),
│       │                       About, Contact, NotFound
│       ├── admin/              Admin dashboard: Dashboard, Orders, Products, ProductForm,
│       │                       Collections, People (customers, reviews, messages), Settings
│       ├── components/         Shared pieces: Navbar, Footer, CartDrawer, ProductCard,
│       │                       OrderTimeline, ContactForm, Loader, etc.
│       ├── context/            App-wide state: Auth, Cart, Settings, UI (toasts)
│       ├── layouts/            Page shell (navbar + footer)
│       ├── lib/                API client, price formatting, delivery-fee logic
│       └── animations/         Motion presets
│
└── backend/                THE SERVER, DATABASE AND BUSINESS RULES (Node.js, no npm packages)
    ├── package.json        npm start / npm run dev / npm test
    ├── .env.example        Settings template → copy to .env
    ├── src/
    │   ├── server.js       Entry point: HTTP server, serves the API + built frontend
    │   ├── config/env.js   Loads backend/.env
    │   ├── database/       db.js (tables, settings, local-file or Turso mode), turso.js (Turso connection),
    │   │                   seed.js (admin + demo products)
    │   ├── routes/         public.js (products, collections, reviews, contact)
    │   │                   auth.js (signup, login, forgot/reset password, profile)
    │   │                   orders.js (checkout, order history/tracking, payment confirmation)
    │   │                   admin.js (everything in the admin dashboard)
    │   ├── services/       catalog.js (product data), orders.js (status, payment, stock),
    │   │                   opay.js (OPay online payment), gateways.js (list of online providers)
    │   └── utils/helpers.js  Passwords, login tokens, rate limits, email, request helpers
    ├── tests/smoke-test.mjs     End-to-end API test incl. receipts (61 checks)
    ├── tests/payments-test.mjs  OPay payment test with a fake OPay (20 checks)
    ├── tests/fake-turso.mjs     Stand-in Turso server so the Turso mode can be tested without an account
    ├── seed-assets/        Demo product images used on first start
    ├── data/               Local mode only: the database file (incl. photos and private receipts)
    │                       (BACK THIS UP). Not used when TURSO_DATABASE_URL is set.
    └── uploads/            Only used by older versions (photos are now stored in the database)
```

## 1. What to install first

| Install | Version | Why | Where |
|---|---|---|---|
| **Node.js** | **22.5 or newer** (use the current **LTS**, 22.x or 24.x) | Runs the backend and builds the frontend. The backend uses Node's built-in SQLite, which older versions don't have. npm comes with it. | https://nodejs.org → download "LTS" |
| A code editor (optional) | any | Editing files | e.g. VS Code: https://code.visualstudio.com |
| Git (optional) | any | Version control and deploying | https://git-scm.com |

Check it worked — open a terminal (Windows: PowerShell or Command Prompt) and run:

```bash
node -v     # must print v22.5.0 or higher
npm -v
```

Nothing else is needed: **no database server to install** (SQLite is a file inside `backend/data`), and **the backend has no npm packages**. Only the frontend needs `npm install`.

## 2. First-time setup

From the `celeb-geng` folder:

```bash
# 1. Install the frontend packages (React, Vite, etc.) — takes a minute
cd frontend
npm install
cd ..

# 2. Create the backend settings file
#    macOS / Linux / Git Bash:
cp backend/.env.example backend/.env
#    Windows PowerShell:
#    Copy-Item backend\.env.example backend\.env
```

Open `backend/.env` and at least set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (the owner's login). Everything else can stay as is for local testing. If you skip the `.env` file, the admin login is `admin@celebgeng.com` / `ChangeMe123!`.

## 3. Run it on your computer

Use **two terminals**, both opened in the `celeb-geng` folder:

```bash
# Terminal 1 — backend (API) on http://localhost:4000
npm run dev:backend

# Terminal 2 — frontend on http://localhost:5173
npm run dev:frontend
```

Open **http://localhost:5173** in your browser. The admin dashboard is at **http://localhost:5173/admin** (log in with the admin email/password).

On the first start the backend creates the database, the admin account and a few demo products. Password-reset emails are printed in Terminal 1 during development (and the reset link is shown on the page).

Optional check that the backend works (with Terminal 1 running): `npm test` → should end with `61 passed, 0 failed`. It creates test customers and orders, so run it on a fresh database (delete `backend/data/celebgeng.db*` afterwards to start clean) — never on your live store.

## 4. Go live

The backend also serves the built frontend, so one Node web service is all you need.

```bash
npm run build     # builds frontend/dist
npm start         # starts the backend, which serves the API + website
```

**Where the data lives**

| Mode | When | Data |
|---|---|---|
| Local file | `TURSO_DATABASE_URL` empty (your computer, or a host with a disk) | `backend/data/celebgeng.db`, including photos and receipts. Back this folder up. |
| Turso | `TURSO_DATABASE_URL` set (free hosting) | A free hosted database at turso.tech. Nothing is stored on the server, so restarts and redeploys lose nothing. |

### Free hosting: Render (free plan) + Turso (free plan)

1. **Turso** (https://turso.tech): sign up (no card), create a database (pick a **Europe** location, close to Render's Frankfurt region), then on the database's page copy its **URL** (`libsql://…turso.io`) and **create a token** (read & write, no expiry).
2. **Render**: New → Web Service from your GitHub repo. Build `npm run build`, Start `npm start`, plan **Free**, region **Frankfurt**. Environment variables:
   `NODE_VERSION=22`, `NODE_ENV=production`, `APP_URL=https://<your-service>.onrender.com`, `TRUST_PROXY=1`,
   `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, the `OPAY_*` keys, and `SEED_DEMO=true` (demo products on first start).
   Don't set `DATA_DIR`, `UPLOAD_DIR` or `PORT`.
3. Free Render services sleep after ~15 minutes without visitors; the first visit after that takes about a minute to wake up. Nothing is lost. Upgrading Render later needs no code change.

Turso keeps 1 day of point-in-time restore on the free plan. For your own copy, use the Turso dashboard/CLI to export the database now and then.

## Optional services (add the keys to `backend/.env`)

| Service | Setting | What it does | Without it |
|---|---|---|---|
| **OPay** — merchant account at https://business.opayweb.com | `OPAY_MERCHANT_ID`, `OPAY_PUBLIC_KEY`, `OPAY_SECRET_KEY`, `OPAY_MODE` | "Pay with OPay": customer goes to OPay's page and pays with the OPay app, card, transfer or USSD. Order is marked paid automatically. Callback URL: `https://YOUR-DOMAIN/api/payments/opay/callback` | OPay option is hidden |
| **Resend** — https://resend.com | `RESEND_API_KEY`, `MAIL_FROM` | Sends password-reset and order-confirmation emails | Emails are only printed in the backend terminal |

## What's included

| Area | Features |
|---|---|
| Homepage | Brand hero, collections, featured products, about, customer reviews, contact form, social links |
| Customers | Sign up, log in, log out, forgot/reset password, profile, change password |
| Shopping | Browse + search + filter by collection, product page (colour/size/stock), cart, checkout |
| Account | Order history, order detail with tracking timeline, courier + tracking number, retry OPay payment, upload transfer receipt |
| Admin (`/admin`) | Dashboard (revenue, orders, low stock, top sellers) · Products (images, price, compare-at, sizes × colours × stock) · Collections · Orders (status, courier/tracking, mark paid, cancel + restock) · Customers · Reviews (approve/hide/delete) · Messages · Payment methods · Delivery zones & fees · Store info · Social links |
| Responsive | Desktop and mobile, including the admin (tables turn into cards on phones) |

## How payments work

Set up in **Admin → Payment & delivery**. A box at the top says which options customers can use right now.

**1. Pay with OPay — confirmed automatically**
- The customer is taken to OPay's payment page, pays with the OPay app, card, bank transfer or USSD, and comes back to your site.
- To switch it on: open an **OPay Business** merchant account, put the keys in `backend/.env`, restart, then paste the callback URL shown in the admin into your OPay dashboard. Start with `OPAY_MODE=sandbox` (test keys, no real money), then switch to `live`.
- Every payment is double-checked with OPay directly, for the exact amount, before an order is marked paid. A fake "payment successful" message can't mark an order paid. If a notification is ever missed, open the order and press **Check payment with OPay**.
- Until the keys are added, OPay is simply hidden at checkout.

**2. Bank transfer + receipt — you confirm by hand**
- Already set up with the Moniepoint account **8038046528 · Awad Ayomide** (change it any time in the admin).
- After placing the order, the customer sees the account number (with a copy button), transfers from any bank app, then taps **Upload payment receipt** on their order page. A screenshot or PDF is fine.
- You see it under **Dashboard → Receipts to check** (and **Orders → Receipts to check**). If `RESEND_API_KEY` and the store email are set, you also get an email. Open the order, tap the receipt to view it, **confirm the money is actually in your account**, then press **Mark as paid**. The customer's tracking page updates to *Confirmed*.
- Receipts are private: only that customer and the admin can see them. They're stored in the database (never at a public address).

**3. Pay on delivery** (optional, off by default): marked paid automatically when you set the order to *Delivered*.

Test the OPay code any time, without an account: `npm run test:payments` (starts its own fake OPay).

## Delivery

Delivery fees are set per zone (matched by the customer's state), with an optional free-delivery threshold. Prices and totals are always recalculated on the server, so the browser can't change them.

## Notes

- Customers must log in to check out, so every order is linked to an account and can be tracked.
- Reviews wait for admin approval; buyers are labelled "Verified buyer".
- A product that already appears in an order is hidden instead of deleted, so order history stays intact.
- Stock goes down when an order is placed and back up if it's cancelled.
- Demo images are the brand mockups; replace them with real photos in **Admin → Products**.

## Troubleshooting

| Problem | Fix |
|---|---|
| `node:sqlite` / `No such built-in module` error | Your Node.js is too old. Install 22.5+ from nodejs.org and reopen the terminal. |
| `vite` not found / frontend won't start | Run `npm install` inside `frontend/` first. |
| Render log: `Could not start: … TURSO_AUTH_TOKEN is wrong or expired` | Create a new token on the database's page at turso.tech and paste it into Render's `TURSO_AUTH_TOKEN`. |
| Render log: `EACCES: permission denied, mkdir '/var/data…'` | You're on a plan without a disk but `DATA_DIR`/`UPLOAD_DIR` point at one. Delete those two variables and set the `TURSO_*` ones. |
| Site loads but shows no products / "Failed to fetch" | The backend isn't running. Start it in Terminal 1 (`npm run dev:backend`). |
| `EADDRINUSE: :4000` | Something else uses port 4000. Close it, or set `PORT=4001` in `backend/.env` and change `4000` to `4001` in `frontend/vite.config.js`. |
| Forgot the admin password | Use **Forgot password** on the login page. Locally, the reset link prints in the backend terminal. (`ADMIN_PASSWORD` in `.env` is only used the very first time the admin account is created.) |
