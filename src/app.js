import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { ZodError } from 'zod';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRepo } from './repo.js';
import { requireAdmin } from './auth.js';
import { contentRoutes } from './routes/content.js';
import { adminRoutes } from './routes/admin.js';
import { checkoutRoutes } from './routes/checkout.js';

const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');

export function createApp({ db, config }) {
  const repo = createRepo(db);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        'script-src': ["'self'", 'https://www.paypal.com', 'https://*.paypal.com'],
        'frame-src': ["'self'", 'https://*.paypal.com', 'https://checkout.stripe.com'],
        'connect-src': ["'self'", 'https://*.paypal.com'],
        'img-src': ["'self'", 'data:', 'https:'],
        'style-src': ["'self'", "'unsafe-inline'"],
      },
    },
  }));

  const api = express.Router();
  // Checkout first: its webhook route needs the raw body, before express.json() runs
  api.use(checkoutRoutes(repo, config));
  api.use(express.json({ limit: '1mb' }));
  api.use(rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false }));
  api.use(contentRoutes(repo));
  api.use('/admin', rateLimit({ windowMs: 15 * 60_000, limit: 50, skipSuccessfulRequests: true, standardHeaders: 'draft-8', legacyHeaders: false }));
  api.use('/admin', requireAdmin(config.adminToken), adminRoutes(repo));
  api.use((_req, res) => res.status(404).json({ error: 'Not found' }));
  app.use('/api', api);

  app.use(express.static(publicDir, { extensions: ['html'] }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof ZodError) {
      return res.status(400).json({ error: 'Validation failed', issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
    }
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 && !err.expose && !err.status ? 'Something went wrong' : err.message });
  });

  return { app, repo };
}
