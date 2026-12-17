import express, { Router } from 'express';
import Stripe from 'stripe';
import { SHIPPING, FREE_SHIPPING_OVER, SHIP_COUNTRIES } from '../config.js';
import { cartInput } from '../schemas.js';

const toCents = (n) => Math.round(n * 100);
const money = (n) => n.toFixed(2);

/** Prices a cart from the database, so the browser can never set its own prices. */
export function priceCart(repo, body) {
  const { items, currency } = cartInput.parse(body);
  const lines = items.map(({ id, qty }) => {
    let book;
    try { book = repo.books.get(id); } catch { throw Object.assign(new Error(`Unknown book: ${id}`), { status: 400 }); }
    if (!book.available) throw Object.assign(new Error(`"${book.title}" is currently unavailable`), { status: 400 });
    return { book, quantity: qty, unit: book.prices[currency] };
  });
  const subtotal = Math.round(lines.reduce((s, l) => s + l.unit * l.quantity, 0) * 100) / 100;
  const shipping = subtotal >= FREE_SHIPPING_OVER[currency] ? 0 : SHIPPING[currency].standard;
  return { currency, lines, subtotal, shipping, total: Math.round((subtotal + shipping) * 100) / 100 };
}

export function checkoutRoutes(repo, config) {
  const r = Router();
  const stripe = config.stripeSecretKey ? new Stripe(config.stripeSecretKey) : null;
  const paypalOn = Boolean(config.paypalClientId && config.paypalClientSecret);

  // Stripe webhook needs the raw body
  r.post('/stripe/webhook', express.raw({ type: 'application/json' }), (req, res) => {
    if (!stripe || !config.stripeWebhookSecret) return res.sendStatus(400);
    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], config.stripeWebhookSecret);
    } catch (err) {
      return res.status(400).send(`Webhook error: ${err.message}`);
    }
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const s = event.data.object;
      // TODO: save the order and send a confirmation email / start fulfilment
      console.log(`[stripe] paid order ${s.id} ${s.amount_total / 100} ${s.currency.toUpperCase()}`);
    }
    res.json({ received: true });
  });

  r.use(express.json({ limit: '100kb' }));

  r.get('/config', (_req, res) => res.json({
    stripe: Boolean(stripe),
    paypal: paypalOn ? { clientId: config.paypalClientId } : null,
    shipping: SHIPPING,
    freeShippingOver: FREE_SHIPPING_OVER,
  }));

  r.post('/checkout/stripe', async (req, res) => {
    if (!stripe) return res.status(503).json({ error: 'Card payments are not set up yet' });
    const cart = priceCart(repo, req.body);
    const cur = cart.currency.toLowerCase();
    const ship = SHIPPING[cart.currency];
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      // No payment_method_types: Stripe shows every method enabled in the Dashboard that suits
      // the shopper's country and currency (cards, Apple Pay, Google Pay, Klarna, Afterpay...).
      line_items: cart.lines.map((l) => ({
        quantity: l.quantity,
        price_data: {
          currency: cur,
          unit_amount: toCents(l.unit),
          product_data: { name: l.book.title, description: `by ${l.book.author}` },
        },
      })),
      shipping_address_collection: { allowed_countries: SHIP_COUNTRIES },
      shipping_options: [
        { shipping_rate_data: { type: 'fixed_amount', display_name: cart.shipping ? 'Standard shipping' : 'Free standard shipping', fixed_amount: { amount: toCents(cart.shipping), currency: cur }, delivery_estimate: { minimum: { unit: 'business_day', value: 5 }, maximum: { unit: 'business_day', value: 12 } } } },
        { shipping_rate_data: { type: 'fixed_amount', display_name: 'Express shipping', fixed_amount: { amount: toCents(ship.express), currency: cur }, delivery_estimate: { minimum: { unit: 'business_day', value: 2 }, maximum: { unit: 'business_day', value: 5 } } } },
      ],
      automatic_tax: { enabled: false }, // turn on once Stripe Tax is set up for GST/VAT/sales tax
      success_url: `${config.siteUrl}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${config.siteUrl}/?checkout=cancelled`,
    });
    res.json({ url: session.url });
  });

  r.get('/checkout/stripe/session/:id', async (req, res) => {
    if (!stripe) return res.status(503).json({ error: 'Card payments are not set up yet' });
    const s = await stripe.checkout.sessions.retrieve(req.params.id).catch(() => null);
    if (!s) return res.status(404).json({ error: 'Order not found' });
    res.json({ status: s.payment_status, email: s.customer_details?.email, total: s.amount_total / 100, currency: s.currency.toUpperCase() });
  });

  async function paypal(pathname, init = {}) {
    const auth = Buffer.from(`${config.paypalClientId}:${config.paypalClientSecret}`).toString('base64');
    const t = await fetch(`${config.paypalApi}/v1/oauth2/token`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    if (!t.ok) throw new Error('PayPal authentication failed');
    const { access_token: token } = await t.json();
    const r2 = await fetch(`${config.paypalApi}${pathname}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
    const data = await r2.json();
    if (!r2.ok) throw Object.assign(new Error(data.message || 'PayPal request failed'), { status: 502 });
    return data;
  }

  r.post('/paypal/orders', async (req, res) => {
    if (!paypalOn) return res.status(503).json({ error: 'PayPal is not set up yet' });
    const cart = priceCart(repo, req.body);
    const c = cart.currency;
    const data = await paypal('/v2/checkout/orders', {
      method: 'POST',
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{
          description: 'Savanna Pages books',
          amount: {
            currency_code: c, value: money(cart.total),
            breakdown: { item_total: { currency_code: c, value: money(cart.subtotal) }, shipping: { currency_code: c, value: money(cart.shipping) } },
          },
          items: cart.lines.map((l) => ({ name: l.book.title.slice(0, 127), quantity: String(l.quantity), category: 'PHYSICAL_GOODS', unit_amount: { currency_code: c, value: money(l.unit) } })),
        }],
        payment_source: { paypal: { experience_context: { shipping_preference: 'GET_FROM_FILE', user_action: 'PAY_NOW', brand_name: 'Savanna Pages' } } },
      }),
    });
    res.json({ id: data.id });
  });

  r.post('/paypal/orders/:id/capture', async (req, res) => {
    if (!paypalOn) return res.status(503).json({ error: 'PayPal is not set up yet' });
    const data = await paypal(`/v2/checkout/orders/${encodeURIComponent(req.params.id)}/capture`, { method: 'POST' });
    // TODO: save the order and send a confirmation email / start fulfilment
    console.log(`[paypal] captured order ${data.id} status ${data.status}`);
    res.json({ id: data.id, status: data.status });
  });

  return r;
}
