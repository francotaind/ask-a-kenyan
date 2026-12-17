import { Router } from 'express';
import { listQuery } from '../schemas.js';

/** Public, read-only catalog and blog endpoints. Drafts are never returned here. */
export function contentRoutes(repo) {
  const r = Router();
  r.get('/books', (req, res) => res.json(repo.books.list(listQuery.parse(req.query))));
  r.get('/books/:slug', (req, res) => res.json(repo.books.get(req.params.slug)));
  r.get('/posts', (req, res) => res.json(repo.posts.list(listQuery.parse(req.query))));
  r.get('/posts/:slug', (req, res) => res.json(repo.posts.get(req.params.slug)));
  return r;
}
