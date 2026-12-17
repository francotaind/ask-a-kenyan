import { Router } from 'express';
import { bookInput, bookPatch, postInput, postPatch, listQuery } from '../schemas.js';

/** Full CRUD for books and posts. Mounted behind requireAdmin. */
export function adminRoutes(repo) {
  const r = Router();
  const resources = [
    { path: 'books', store: repo.books, create: bookInput, patch: bookPatch },
    { path: 'posts', store: repo.posts, create: postInput, patch: postPatch },
  ];
  for (const { path, store, create, patch } of resources) {
    r.get(`/${path}`, (req, res) => res.json(store.list(listQuery.parse(req.query), { includeDrafts: true })));
    r.get(`/${path}/:id`, (req, res) => res.json(store.get(req.params.id, { includeDrafts: true })));
    r.post(`/${path}`, (req, res) => res.status(201).json(store.create(create.parse(req.body))));
    r.put(`/${path}/:id`, (req, res) => res.json(store.update(req.params.id, create.parse(req.body), { replace: true })));
    r.patch(`/${path}/:id`, (req, res) => res.json(store.update(req.params.id, patch.parse(req.body))));
    r.delete(`/${path}/:id`, (req, res) => { store.remove(req.params.id); res.status(204).end(); });
  }
  r.get('/stats', (_req, res) => res.json({ books: repo.books.count(), posts: repo.posts.count() }));
  return r;
}
