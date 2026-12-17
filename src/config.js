import 'dotenv/config';

export const CURRENCIES = ['USD', 'CAD', 'AUD', 'EUR', 'GBP'];

// Flat shipping per order, in each currency
export const SHIPPING = {
  USD: { standard: 7.99, express: 19.99 },
  CAD: { standard: 10.99, express: 26.99 },
  AUD: { standard: 11.99, express: 29.99 },
  EUR: { standard: 7.49, express: 18.99 },
  GBP: { standard: 5.99, express: 15.99 },
};
export const FREE_SHIPPING_OVER = { USD: 60, CAD: 80, AUD: 90, EUR: 55, GBP: 50 };

// Countries we ship to: Australia, US, Canada, UK and Europe
export const SHIP_COUNTRIES = [
  'AU', 'US', 'CA', 'GB',
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT',
  'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'CH', 'NO', 'IS',
];

const port = process.env.PORT || 3000;
export const config = {
  port,
  siteUrl: (process.env.SITE_URL || `http://localhost:${port}`).replace(/\/$/, ''),
  databaseFile: process.env.DATABASE_FILE || 'data/bookshop.db',
  seedOnStart: process.env.SEED_ON_START !== 'false',
  adminToken: process.env.ADMIN_TOKEN || '',
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
  paypalClientId: process.env.PAYPAL_CLIENT_ID || '',
  paypalClientSecret: process.env.PAYPAL_CLIENT_SECRET || '',
  paypalApi: process.env.PAYPAL_ENV === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com',
};
