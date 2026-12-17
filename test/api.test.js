import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { openDb, loadSeed } from '../src/db.js';
import { createApp } from '../src/app.js';

const TOKEN = 'test-admin-token-1234567890';
const auth = { Authorization: `Bearer ${TOKEN}` };
const baseConfig = { siteUrl: 'http://localhost', adminToken: TOKEN, paypalApi: 'http://invalid' };
const prices = { USD: 10, CAD: 13.5, AUD: 15, EUR: 9.5, GBP: 8 };
let app;

beforeEach(() => {
  const db = openDb(':memory:');
  ({ app } = createApp({ db, config: baseConfig }));
  createApp({ db, config: baseConfig }).repo.seed(loadSeed());
});

test('seed has 10 books and several posts', async () => {
  const books = await request(app).get('/api/books?limit=100').expect(200);
  assert.equal(books.body.total, 10);
  const posts = await request(app).get('/api/posts').expect(200);
  assert.ok(posts.body.total >= 5);
});

test('public list supports theme filter, search and paging', async () => {
  const golf = await request(app).get('/api/books?theme=golf&limit=100').expect(200);
  assert.ok(golf.body.data.every((b) => b.theme === 'golf'));
  const q = await request(app).get('/api/books?q=Kilimanjaro').expect(200);
  assert.equal(q.body.data[0].slug, 'tee-time-kilimanjaro');
  const p = await request(app).get('/api/books?limit=3&page=2&sort=title').expect(200);
  assert.equal(p.body.data.length, 3);
  assert.equal(p.body.pages, 4);
  await request(app).get('/api/books?limit=500').expect(400);
  const like = await request(app).get('/api/books?q=%25').expect(200);
  assert.equal(like.body.total, 0, 'LIKE wildcards are escaped');
});

test('book detail by slug includes the preview', async () => {
  const r = await request(app).get('/api/books/long-rains').expect(200);
  assert.match(r.body.preview, /rains were late/);
  await request(app).get('/api/books/nope').expect(404);
});

test('admin routes require the token', async () => {
  await request(app).get('/api/admin/books').expect(401);
  await request(app).get('/api/admin/books').set({ Authorization: 'Bearer wrong' }).expect(401);
  await request(app).get('/api/admin/books').set(auth).expect(200);
});

test('admin API is disabled without ADMIN_TOKEN', async () => {
  const { app: a } = createApp({ db: openDb(':memory:'), config: { ...baseConfig, adminToken: '' } });
  await request(a).get('/api/admin/books').set(auth).expect(503);
});

test('book CRUD: create, read, patch, put, delete', async () => {
  const created = await request(app).post('/api/admin/books').set(auth)
    .send({ title: 'Lake Nakuru Mornings', author: 'Test Author', theme: 'safari', prices }).expect(201);
  assert.equal(created.body.slug, 'lake-nakuru-mornings');
  assert.equal(created.body.published, true);
  const id = created.body.id;

  const patched = await request(app).patch(`/api/admin/books/${id}`).set(auth).send({ published: false, blurb: 'Flamingos.' }).expect(200);
  assert.equal(patched.body.published, false);
  assert.equal(patched.body.title, 'Lake Nakuru Mornings');
  await request(app).get('/api/books/lake-nakuru-mornings').expect(404); // drafts are hidden publicly
  await request(app).get(`/api/admin/books/${id}`).set(auth).expect(200);

  const put = await request(app).put(`/api/admin/books/${id}`).set(auth)
    .send({ title: 'Lake Nakuru Mornings', author: 'Test Author', theme: 'golf', prices: { ...prices, USD: 12.99 } }).expect(200);
  assert.equal(put.body.theme, 'golf');
  assert.equal(put.body.prices.USD, 12.99);
  assert.equal(put.body.slug, 'lake-nakuru-mornings');

  await request(app).delete(`/api/admin/books/${id}`).set(auth).expect(204);
  await request(app).get(`/api/admin/books/${id}`).set(auth).expect(404);
});

test('validation and conflicts', async () => {
  const bad = await request(app).post('/api/admin/books').set(auth).send({ title: '', theme: 'tennis' }).expect(400);
  assert.ok(bad.body.issues.length >= 3);
  await request(app).post('/api/admin/books').set(auth).send({ title: 'X', author: 'Y', theme: 'golf', prices, hacker: 1 }).expect(400);
  await request(app).post('/api/admin/books').set(auth).send({ slug: 'long-rains', title: 'X', author: 'Y', theme: 'golf', prices }).expect(409);
  const dup = await request(app).post('/api/admin/books').set(auth).send({ title: 'The Long Rains', author: 'Y', theme: 'golf', prices }).expect(201);
  assert.equal(dup.body.slug, 'the-long-rains');
  await request(app).post('/api/admin/books').set(auth).set('Content-Type', 'application/json').send('{bad').expect(400);
});

test('post CRUD and tag filter', async () => {
  const created = await request(app).post('/api/admin/posts').set(auth)
    .send({ title: 'Hello savanna', body: 'First paragraph.\n\nSecond.', tags: ['news'] }).expect(201);
  assert.ok(created.body.published_at);
  const tagged = await request(app).get('/api/posts?tag=NEWS').expect(200);
  assert.equal(tagged.body.data[0].slug, 'hello-savanna');
  const draft = await request(app).patch(`/api/admin/posts/${created.body.id}`).set(auth).send({ published: false }).expect(200);
  assert.equal(draft.body.published, false);
  await request(app).get('/api/posts/hello-savanna').expect(404);
  await request(app).delete(`/api/admin/posts/${created.body.id}`).set(auth).expect(204);
});

test('checkout rejects bad carts before contacting a payment provider', async () => {
  const { app: a } = createApp({ db: openDb(':memory:'), config: { ...baseConfig, stripeSecretKey: 'sk_test_x', paypalClientId: 'x', paypalClientSecret: 'y' } });
  await request(a).post('/api/checkout/stripe').send({ currency: 'JPY', items: [{ id: 'x', qty: 1 }] }).expect(400);
  const r = await request(a).post('/api/paypal/orders').send({ currency: 'USD', items: [{ id: 'missing', qty: 1 }] }).expect(400);
  assert.match(r.body.error, /Unknown book/);
});

test('store config is public and exposes no secrets', async () => {
  const r = await request(app).get('/api/config').expect(200);
  assert.equal(r.body.stripe, false);
  assert.ok(r.body.shipping.USD);
  assert.ok(!JSON.stringify(r.body).includes(TOKEN));
});
