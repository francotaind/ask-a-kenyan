import { config } from './src/config.js';
import { openDb, loadSeed } from './src/db.js';
import { createApp } from './src/app.js';

const db = openDb(config.databaseFile);
const { app, repo } = createApp({ db, config });

if (config.seedOnStart && repo.books.count() === 0 && repo.posts.count() === 0) {
  repo.seed(loadSeed());
  console.log('Seeded the database with sample books and blog posts');
}

const server = app.listen(config.port, () => {
  console.log(`Savanna Pages running at ${config.siteUrl}`);
  console.log(`  Stripe: ${config.stripeSecretKey ? 'on' : 'off'} · PayPal: ${config.paypalClientId ? 'on' : 'off'} · Admin: ${config.adminToken ? `${config.siteUrl}/admin` : 'off (set ADMIN_TOKEN)'}`);
});

const shutdown = () => server.close(() => { db.close(); process.exit(0); });
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
