# Ask a Kenyan: the bookshop

Online shop for the **Ask a Kenyan** series by Paul Omollo and Christopher Omondi: five practical guides to safari, the Maasai Mara, road trips, the coast and golf in Kenya. It sells to customers in **Australia, the United States, Canada, the UK and Europe**, in their own currency.

The look (Anton titles, Archivo text, Fraunces italics, Ankara bands, the Kenyan flag stripe) and the book covers come from the *Ask a Kenyan Cover Concepts* board. Covers are the "A · Sun" designs with Ankara bands, exported to `public/covers/`.

> ⚠️ Before going live, check in `data/seed.json` or the admin dashboard: **prices are placeholders**, ISBNs and publication years are blank, and the 5 blog posts are drafts written for launch. Book titles, subtitles, back-cover copy and author bios come from the cover concepts.

## Features

- Catalog with Safari / Golf filters, search and a detail view for each book
- **Look inside**: back cover, "Inside" contents and an optional sample excerpt for each book
- **Blog** with article cards on the home page and a reader for each post (links like `/#post-<slug>`)
- **Admin dashboard** at `/admin` to create, edit, publish/unpublish and delete books and posts
- REST API backed by SQLite, with validation, auth, rate limiting and tests
- Generated SVG covers, or set a cover image URL per book
- Cart saved in the browser, quantities, free-shipping threshold
- Prices in **USD, CAD, AUD, EUR and GBP**, auto-picked from the shopper's locale
- Prices are always recalculated on the server, so the browser can't change them
- Shipping only to AU, US, CA, UK, EU, CH, NO and IS

## Payment gateways

| Gateway | What shoppers get | Regions |
|---|---|---|
| **Stripe Checkout** | Visa, Mastercard, Amex, Apple Pay, Google Pay, Link, Klarna, Afterpay/Clearpay, Cash App Pay, iDEAL, Bancontact, SEPA Direct Debit, EPS, Przelewy24 | AU, US, CA, UK, EU |
| **PayPal** | PayPal wallet, Pay Later (Pay in 4 / Pay in 3), Venmo (US), guest card checkout | AU, US, CA, UK, EU |

Stripe uses *dynamic payment methods*: it shows each shopper the methods that suit their country and currency. Switch individual methods on or off in **Stripe Dashboard → Settings → Payment methods**. Apple Pay on the web also needs your domain registered under **Payment method domains**.

## Run it locally

Requires Node.js 20+.

```bash
npm install
cp .env.example .env     # then add your test keys
npm start                # http://localhost:3000
```

With no keys set, the site runs in **preview mode** and checkout is simulated.

### Admin dashboard

Set `ADMIN_TOKEN` in `.env` to a long random value (`openssl rand -hex 32`), restart, then open http://localhost:3000/admin and sign in with that token.

On first start the database (`data/bookshop.db`) is created and filled with the 5 books and the launch blog posts. If you ran an earlier version, reload the content with `npm run seed -- --reset` (this deletes all books and posts first).

To add a book with its own cover, put the images in `public/covers/` and enter `/covers/your-file.webp` in the admin form, or use any https:// image URL.

### Keys

- **Stripe**: test secret key from https://dashboard.stripe.com/test/apikeys → `STRIPE_SECRET_KEY`
- **PayPal**: sandbox app from https://developer.paypal.com/dashboard/applications/sandbox → `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` (set `PAYPAL_ENV=live` in production)

Test card for Stripe: `4242 4242 4242 4242`, any future date, any CVC.

### Stripe webhook (order confirmation)

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Put the printed `whsec_…` in `STRIPE_WEBHOOK_SECRET`. Paid orders are logged in `server.js`; add your own order storage and emails at the `TODO` markers.

## API

Public (published items only):

| Method | Path | Notes |
|---|---|---|
| GET | `/api/books` | `?q=&theme=safari\|travel\|golf&featured=true&sort=series\|newest\|oldest\|title\|year&page=1&limit=20` |
| GET | `/api/books/:slug` | includes `preview` |
| GET | `/api/posts` | `?q=&tag=&sort=&page=&limit=` |
| GET | `/api/posts/:slug` | |
| GET | `/api/config` | enabled payment methods, shipping rates |

Admin (header `Authorization: Bearer <ADMIN_TOKEN>`, includes drafts):

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/books`, `/api/admin/posts` | same filters as above |
| GET | `/api/admin/books/:id` | id or slug |
| POST | `/api/admin/books` | create; `slug` is generated from the title if omitted |
| PUT | `/api/admin/books/:id` | full replace |
| PATCH | `/api/admin/books/:id` | partial update, e.g. `{"published": false}` |
| DELETE | `/api/admin/books/:id` | 204 |
| … | `/api/admin/posts…` | same as books |
| GET | `/api/admin/stats` | counts |

Errors are JSON: `400` with `issues` for validation, `401` bad token, `404`, `409` duplicate slug. Example:

```bash
curl -X POST localhost:3000/api/admin/books \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"title":"Lake Nakuru Mornings","author":"A. Writer","theme":"safari",
       "prices":{"USD":20,"CAD":27,"AUD":31,"EUR":19,"GBP":16}}'
```

Run the tests with `npm test`.

## Before going live

1. Set real prices, ISBNs and years, and review the blog posts (admin dashboard).
2. Switch to live Stripe and PayPal keys and set `SITE_URL` to your domain.
3. Turn on Stripe Tax (or set tax rates) for US sales tax, AU/CA GST and EU/UK VAT. See `automatic_tax` in `server.js`.
4. Store orders (a database such as Postgres or Supabase) and send confirmation emails.
5. Add terms, privacy and returns pages required in the EU, UK and Australia.

## Project layout

```
server.js              Starts the app, seeds an empty database
src/app.js             Express app: security headers, rate limits, routes, error handling
src/db.js              SQLite connection and migrations
src/repo.js            Data access for books and posts
src/schemas.js         Validation (zod)
src/auth.js            Admin bearer-token check
src/routes/            content (public), admin (CRUD), checkout (Stripe, PayPal)
data/seed.json         Sample books and blog posts
scripts/seed.js        npm run seed [-- --reset]
public/                Storefront (index.html, app.js) and admin (admin.html, admin.js)
public/covers/         Front and back covers and Ankara bands for the 5 books
public/fonts/          Anton, Archivo and Fraunces (SIL Open Font License)
test/api.test.js       API tests
```

## Deploy

Any Node host with a persistent disk works (Render, Railway, Fly.io, a VPS). Point `DATABASE_FILE` at the persistent volume so books and posts survive redeploys, and set the other variables from `.env.example`.
