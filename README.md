# Savanna Pages (ask-a-kenyan)

An online bookshop dedicated to books by **Kenyan authors** about **safari journeys across the savanna** and **golf on Africa's savanna**. It sells to customers in **Australia, the United States, Canada, the UK and Europe**, in their own currency.

> ⚠️ The catalog in `data/books.json` is **sample data** (placeholder titles and authors). Replace it with the real books you stock before going live.

## Features

- Catalog with Safari / Golf filters, search and a detail view for each book
- Generated SVG covers (swap for real cover images any time)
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

### Keys

- **Stripe**: test secret key from https://dashboard.stripe.com/test/apikeys → `STRIPE_SECRET_KEY`
- **PayPal**: sandbox app from https://developer.paypal.com/dashboard/applications/sandbox → `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` (set `PAYPAL_ENV=live` in production)

Test card for Stripe: `4242 4242 4242 4242`, any future date, any CVC.

### Stripe webhook (order confirmation)

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Put the printed `whsec_…` in `STRIPE_WEBHOOK_SECRET`. Paid orders are logged in `server.js`; add your own order storage and emails at the `TODO` markers.

## Before going live

1. Replace the sample catalog with real titles, authors, prices and cover images.
2. Switch to live Stripe and PayPal keys and set `SITE_URL` to your domain.
3. Turn on Stripe Tax (or set tax rates) for US sales tax, AU/CA GST and EU/UK VAT. See `automatic_tax` in `server.js`.
4. Store orders (a database such as Postgres or Supabase) and send confirmation emails.
5. Add terms, privacy and returns pages required in the EU, UK and Australia.

## Project layout

```
server.js          Express server: catalog API, Stripe Checkout, PayPal Orders v2, webhook
data/books.json    Catalog (sample) with per-currency prices
public/            Storefront: index.html, styles.css, app.js, success.html
```

## Deploy

Any Node host works (Render, Railway, Fly.io, Heroku, a VPS). Set the same environment variables as in `.env.example`.
