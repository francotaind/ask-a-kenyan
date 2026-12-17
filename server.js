import 'dotenv/config';
import express from 'express';
import Stripe from 'stripe';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { books } = JSON.parse(readFileSync(path.join(__dirname, 'data/books.json'), 'utf8'));

const PORT = process.env.PORT || 3000;
const SITE_URL = (process.env.SITE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const CURRENCIES = ['USD', 'CAD', 'AUD', 'EUR', 'GBP'];

// Flat shipping per order, in each currency
const SHIPPING = {
  USD: { standard: 7.99, express: 19.99 },
  CAD: { standard: 10.99, express: 26.99 },
  AUD: { standard: 11.99, express: 29.99 },
  EUR: { standard: 7.49, express: 18.99 },
  GBP: { standard: 5.99, express: 15.99 },
};
const FREE_SHIPPING_OVER = { USD: 60, CAD: 80, AUD: 90, EUR: 55, GBP: 50 };

// Countries we ship to: Australia, US, Canada, UK and Europe
const SHIP_COUNTRIES = [
  'AU', 'US', 'CA', 'GB',
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT',
  'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'CH', 'NO', 'IS',
];

const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;
const paypalEnabled = Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);
const PAYPAL_API = process.env.PAYPAL_ENV === 'live'
  ? 'https://api-m.paypal.com'
  : 'https://api-m.sandbox.paypal.com';

const toCents = (n) => Math.round(n * 100);
const money = (n) => n.toFixed(2);

/** Price a cart on the server, so the browser can never set its own prices. */
function priceCart(items, currency) {
  if (!CURRENCIES.includes(currency)) throw new Error('Unsupported currency');
  if (!Array.isArray(items) || items.length === 0) throw new Error('Cart is empty');
  const lines = items.map(({ id, qty }) => {
    const book = books.find((b) => b.id === id);
    const quantity = Number.parseInt(qty, 10);
    if (!book) throw new Error(`Unknown book: ${id}`);
    if (!(quantity >= 1 && quantity <= 20)) throw new Error('Invalid quantity');
    return { book, quantity, unit: book.prices[currency] };
  });
  const subtotal = lines.reduce((s, l) => s + l.unit * l.quantity, 0);
  const shipping = subtotal >= FREE_SHIPPING_OVER[currency] ? 0 : SHIPPING[currency].standard;
  return { lines, subtotal, shipping, total: subtotal + shipping };
}

const app = express();

// Stripe webhook needs the raw body, so it is registered before express.json()
app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return res.sendStatus(400);
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return res.status(400).send(`Webhook error: ${err.message}`);
  }
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const s = event.data.object;
    // TODO: save the order and send a confirmation email / start fulfilment
    console.log(`[stripe] paid order ${s.id} ${s.amount_total / 100} ${s.currency.toUpperCase()} ${s.customer_details?.email}`);
  }
  res.json({ received: true });
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/books', (_req, res) => res.json({ books, shipping: SHIPPING, freeShippingOver: FREE_SHIPPING_OVER }));

app.get('/api/config', (_req, res) => res.json({
  currencies: CURRENCIES,
  stripe: Boolean(stripe),
  paypal: paypalEnabled ? { clientId: process.env.PAYPAL_CLIENT_ID } : null,
}));

// ---------- Stripe Checkout ----------
app.post('/api/checkout/stripe', async (req, res) => {
  if (!stripe) return res.status(503).json({ error: 'Stripe is not configured' });
  try {
    const { items, currency } = req.body;
    const cart = priceCart(items, currency);
    const cur = currency.toLowerCase();
    const freeShip = cart.shipping === 0;
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      // No payment_method_types: Stripe shows every method enabled in the Dashboard that suits
      // the shopper's country and currency (cards, Apple Pay, Google Pay, Link, Klarna,
      // Afterpay/Clearpay, iDEAL, Bancontact, SEPA Debit, EPS, Przelewy24...).
      line_items: cart.lines.map((l) => ({
        quantity: l.quantity,
        price_data: {
          currency: cur,
          unit_amount: toCents(l.unit),
          product_data: { name: l.book.title, description: `by ${l.book.author} · ${l.book.format}` },
        },
      })),
      shipping_address_collection: { allowed_countries: SHIP_COUNTRIES },
      shipping_options: [
        {
          shipping_rate_data: {
            type: 'fixed_amount',
            display_name: freeShip ? 'Free standard shipping' : 'Standard shipping',
            fixed_amount: { amount: freeShip ? 0 : toCents(SHIPPING[currency].standard), currency: cur },
            delivery_estimate: { minimum: { unit: 'business_day', value: 5 }, maximum: { unit: 'business_day', value: 12 } },
          },
        },
        {
          shipping_rate_data: {
            type: 'fixed_amount',
            display_name: 'Express shipping',
            fixed_amount: { amount: toCents(SHIPPING[currency].express), currency: cur },
            delivery_estimate: { minimum: { unit: 'business_day', value: 2 }, maximum: { unit: 'business_day', value: 5 } },
          },
        },
      ],
      automatic_tax: { enabled: false }, // turn on once Stripe Tax is set up for GST/VAT/sales tax
      success_url: `${SITE_URL}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${SITE_URL}/?checkout=cancelled`,
    });
    res.json({ url: session.url });
  } catch (err) {
    console.error('[stripe]', err.message);
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/checkout/stripe/session/:id', async (req, res) => {
  if (!stripe) return res.status(503).json({ error: 'Stripe is not configured' });
  try {
    const s = await stripe.checkout.sessions.retrieve(req.params.id);
    res.json({ status: s.payment_status, email: s.customer_details?.email, total: s.amount_total / 100, currency: s.currency.toUpperCase() });
  } catch (err) {
    res.status(404).json({ error: 'Order not found' });
  }
});

// ---------- PayPal Orders v2 ----------
async function paypalToken() {
  const auth = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64');
  const r = await fetch(`${PAYPAL_API}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!r.ok) throw new Error('PayPal authentication failed');
  return (await r.json()).access_token;
}

app.post('/api/paypal/orders', async (req, res) => {
  if (!paypalEnabled) return res.status(503).json({ error: 'PayPal is not configured' });
  try {
    const { items, currency } = req.body;
    const cart = priceCart(items, currency);
    const token = await paypalToken();
    const r = await fetch(`${PAYPAL_API}/v2/checkout/orders`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{
          description: 'Savanna Pages books',
          amount: {
            currency_code: currency,
            value: money(cart.total),
            breakdown: {
              item_total: { currency_code: currency, value: money(cart.subtotal) },
              shipping: { currency_code: currency, value: money(cart.shipping) },
            },
          },
          items: cart.lines.map((l) => ({
            name: l.book.title.slice(0, 127),
            quantity: String(l.quantity),
            category: 'PHYSICAL_GOODS',
            unit_amount: { currency_code: currency, value: money(l.unit) },
          })),
        }],
        payment_source: {
          paypal: {
            experience_context: {
              shipping_preference: 'GET_FROM_FILE',
              user_action: 'PAY_NOW',
              brand_name: 'Savanna Pages',
            },
          },
        },
      }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.message || 'Could not create PayPal order');
    res.json({ id: data.id });
  } catch (err) {
    console.error('[paypal]', err.message);
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/paypal/orders/:id/capture', async (req, res) => {
  if (!paypalEnabled) return res.status(503).json({ error: 'PayPal is not configured' });
  try {
    const token = await paypalToken();
    const r = await fetch(`${PAYPAL_API}/v2/checkout/orders/${encodeURIComponent(req.params.id)}/capture`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.message || 'Could not capture PayPal payment');
    // TODO: save the order and send a confirmation email / start fulfilment
    console.log(`[paypal] captured order ${data.id} status ${data.status}`);
    res.json({ id: data.id, status: data.status });
  } catch (err) {
    console.error('[paypal]', err.message);
    res.status(400).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Savanna Pages running at ${SITE_URL}`);
  console.log(`  Stripe: ${stripe ? 'on' : 'off (set STRIPE_SECRET_KEY)'} · PayPal: ${paypalEnabled ? 'on' : 'off (set PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET)'}`);
});
