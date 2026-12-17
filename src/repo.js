/**
 * Data access for books and posts. All SQL lives here; routes only call these functions.
 * JSON columns are stored as text and parsed on the way out.
 */
import { slugify } from './schemas.js';

const TABLES = {
  books: {
    json: ['palette', 'prices', 'highlights'],
    bool: ['available', 'featured', 'published'],
    search: ['title', 'subtitle', 'author', 'blurb'],
    sort: { newest: 'created_at DESC, id DESC', oldest: 'created_at ASC, id ASC', title: 'title COLLATE NOCASE ASC', year: 'year DESC, title ASC', series: 'series_no IS NULL, series_no ASC, title ASC' },
  },
  posts: {
    json: ['palette', 'tags'],
    bool: ['published'],
    search: ['title', 'excerpt', 'body', 'author'],
    sort: { newest: 'COALESCE(published_at, created_at) DESC, id DESC', oldest: 'COALESCE(published_at, created_at) ASC, id ASC', title: 'title COLLATE NOCASE ASC', year: 'COALESCE(published_at, created_at) DESC', series: 'COALESCE(published_at, created_at) DESC' },
  },
};

export class NotFoundError extends Error { constructor(what = 'Not found') { super(what); this.status = 404; } }
export class ConflictError extends Error { constructor(msg) { super(msg); this.status = 409; } }

function fromRow(table, row) {
  if (!row) return row;
  const t = TABLES[table];
  const out = { ...row };
  for (const k of t.json) out[k] = JSON.parse(out[k]);
  for (const k of t.bool) out[k] = Boolean(out[k]);
  return out;
}

function toRow(table, data) {
  const t = TABLES[table];
  const out = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    out[k] = t.json.includes(k) ? JSON.stringify(v) : t.bool.includes(k) ? (v ? 1 : 0) : v;
  }
  return out;
}

export function createRepo(db) {
  function uniqueSlug(table, base, exceptId = null) {
    let slug = base; let n = 2;
    const stmt = db.prepare(`SELECT id FROM ${table} WHERE slug = ?`);
    for (let row = stmt.get(slug); row && row.id !== exceptId; row = stmt.get(slug)) slug = `${base}-${n++}`;
    return slug;
  }

  function list(table, { q, theme, tag, featured, sort = 'newest', page = 1, limit = 20 } = {}, { includeDrafts = false } = {}) {
    const t = TABLES[table];
    const where = []; const params = {};
    if (!includeDrafts) where.push('published = 1');
    if (q) { where.push(`(${t.search.map((c) => `${c} LIKE @q ESCAPE '\\'`).join(' OR ')})`); params.q = `%${q.replace(/[%_\\]/g, '\\$&')}%`; }
    if (theme && table === 'books') { where.push('theme = @theme'); params.theme = theme; }
    if (featured && table === 'books') { where.push('featured = @featured'); params.featured = featured === 'true' ? 1 : 0; }
    if (tag && table === 'posts') { where.push('EXISTS (SELECT 1 FROM json_each(tags) WHERE lower(value) = lower(@tag))'); params.tag = tag; }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const w = whereSql;
    const total = db.prepare(`SELECT COUNT(*) AS n FROM ${table} ${w}`).get(params).n;
    const rows = db.prepare(`SELECT * FROM ${table} ${w} ORDER BY ${t.sort[sort]} LIMIT @limit OFFSET @offset`)
      .all({ ...params, limit, offset: (page - 1) * limit });
    return { data: rows.map((r) => fromRow(table, r)), page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
  }

  function get(table, idOrSlug, { includeDrafts = false } = {}) {
    const byId = /^\d+$/.test(String(idOrSlug));
    const row = db.prepare(`SELECT * FROM ${table} WHERE ${byId ? 'id' : 'slug'} = ?${includeDrafts ? '' : ' AND published = 1'}`)
      .get(byId ? Number(idOrSlug) : String(idOrSlug));
    if (!row) throw new NotFoundError(`${table === 'books' ? 'Book' : 'Post'} not found`);
    return fromRow(table, row);
  }

  function create(table, data) {
    const slug = data.slug
      ? (db.prepare(`SELECT 1 FROM ${table} WHERE slug = ?`).get(data.slug) ? (() => { throw new ConflictError(`Slug "${data.slug}" is already used`); })() : data.slug)
      : uniqueSlug(table, slugify(data.title));
    const extra = table === 'posts' && data.published !== false && !data.published_at ? { published_at: new Date().toISOString() } : {};
    const row = toRow(table, { ...data, ...extra, slug });
    const cols = Object.keys(row);
    const info = db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((c) => `@${c}`).join(', ')})`).run(row);
    return get(table, info.lastInsertRowid, { includeDrafts: true });
  }

  function update(table, id, data, { replace = false } = {}) {
    const existing = get(table, id, { includeDrafts: true });
    if (data.slug && data.slug !== existing.slug && db.prepare(`SELECT 1 FROM ${table} WHERE slug = ?`).get(data.slug)) {
      throw new ConflictError(`Slug "${data.slug}" is already used`);
    }
    const patch = { ...data };
    if (replace && !patch.slug) patch.slug = existing.slug;
    if (table === 'posts' && patch.published === true && !existing.published_at && !patch.published_at) patch.published_at = new Date().toISOString();
    const row = toRow(table, patch);
    const cols = Object.keys(row);
    if (cols.length) {
      db.prepare(`UPDATE ${table} SET ${cols.map((c) => `${c} = @${c}`).join(', ')}, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = @__id`)
        .run({ ...row, __id: existing.id });
    }
    return get(table, existing.id, { includeDrafts: true });
  }

  function remove(table, id) {
    const existing = get(table, id, { includeDrafts: true });
    db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(existing.id);
    return existing;
  }

  function count(table) { return db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n; }

  function seed({ books = [], posts = [] }, { reset = false } = {}) {
    db.transaction(() => {
      if (reset) { db.exec('DELETE FROM books; DELETE FROM posts; DELETE FROM sqlite_sequence;'); }
      const now = Date.now();
      books.forEach((b) => create('books', b));
      // Space post dates a few days apart so "newest" ordering is meaningful
      posts.forEach((p, i) => create('posts', { ...p, published_at: p.published_at || new Date(now - (posts.length - i) * 4 * 864e5).toISOString() }));
    })();
  }

  return {
    books: {
      list: (q, o) => list('books', q, o), get: (id, o) => get('books', id, o), create: (d) => create('books', d),
      update: (id, d, o) => update('books', id, d, o), remove: (id) => remove('books', id), count: () => count('books'),
    },
    posts: {
      list: (q, o) => list('posts', q, o), get: (id, o) => get('posts', id, o), create: (d) => create('posts', d),
      update: (id, d, o) => update('posts', id, d, o), remove: (id) => remove('posts', id), count: () => count('posts'),
    },
    seed,
  };
}
