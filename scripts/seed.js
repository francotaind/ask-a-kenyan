// Usage: npm run seed            (only fills an empty database)
//        npm run seed -- --reset (deletes all books and posts, then reseeds)
import { config } from '../src/config.js';
import { openDb, loadSeed } from '../src/db.js';
import { createRepo } from '../src/repo.js';

const reset = process.argv.includes('--reset');
const db = openDb(config.databaseFile);
const repo = createRepo(db);
if (!reset && (repo.books.count() || repo.posts.count())) {
  console.log('Database already has content. Use --reset to wipe and reseed.');
} else {
  repo.seed(loadSeed(), { reset });
  console.log(`Seeded ${repo.books.count()} books and ${repo.posts.count()} posts into ${config.databaseFile}`);
}
db.close();
