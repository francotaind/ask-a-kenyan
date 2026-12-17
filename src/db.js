import Database from 'better-sqlite3';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Each entry runs once, in order. Never edit an applied migration; add a new one. */
const MIGRATIONS = [
  `CREATE TABLE books (
     id          INTEGER PRIMARY KEY AUTOINCREMENT,
     slug        TEXT    NOT NULL UNIQUE,
     title       TEXT    NOT NULL,
     author      TEXT    NOT NULL,
     theme       TEXT    NOT NULL CHECK (theme IN ('safari', 'golf')),
     format      TEXT    NOT NULL DEFAULT '',
     year        INTEGER,
     isbn        TEXT,
     blurb       TEXT    NOT NULL DEFAULT '',
     preview     TEXT    NOT NULL DEFAULT '',
     cover_url   TEXT,
     palette     TEXT    NOT NULL DEFAULT '["#b5462b","#e9a23b"]',
     motif       TEXT    NOT NULL DEFAULT 'sun',
     prices      TEXT    NOT NULL,
     available   INTEGER NOT NULL DEFAULT 1,
     featured    INTEGER NOT NULL DEFAULT 0,
     published   INTEGER NOT NULL DEFAULT 1,
     created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
     updated_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
   );
   CREATE INDEX books_theme ON books (theme);
   CREATE TABLE posts (
     id           INTEGER PRIMARY KEY AUTOINCREMENT,
     slug         TEXT    NOT NULL UNIQUE,
     title        TEXT    NOT NULL,
     author       TEXT    NOT NULL DEFAULT '',
     excerpt      TEXT    NOT NULL DEFAULT '',
     body         TEXT    NOT NULL DEFAULT '',
     tags         TEXT    NOT NULL DEFAULT '[]',
     cover_url    TEXT,
     palette      TEXT    NOT NULL DEFAULT '["#2f6b3a","#c9b458"]',
     published    INTEGER NOT NULL DEFAULT 1,
     published_at TEXT,
     created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
     updated_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
   );
   CREATE INDEX posts_published ON posts (published, published_at);`,

  // 2: series fields from the Ask a Kenyan covers, and a "travel" theme
  `CREATE TABLE books_v2 (
     id             INTEGER PRIMARY KEY AUTOINCREMENT,
     slug           TEXT    NOT NULL UNIQUE,
     series_no      INTEGER,
     title          TEXT    NOT NULL,
     subtitle       TEXT    NOT NULL DEFAULT '',
     author         TEXT    NOT NULL,
     theme          TEXT    NOT NULL CHECK (theme IN ('safari', 'golf', 'travel')),
     format         TEXT    NOT NULL DEFAULT '',
     pages          INTEGER,
     year           INTEGER,
     isbn           TEXT,
     tagline        TEXT    NOT NULL DEFAULT '',
     blurb          TEXT    NOT NULL DEFAULT '',
     highlights     TEXT    NOT NULL DEFAULT '[]',
     preview        TEXT    NOT NULL DEFAULT '',
     cover_url      TEXT,
     back_cover_url TEXT,
     palette        TEXT    NOT NULL DEFAULT '["#c94b1b","#f2b134"]',
     motif          TEXT    NOT NULL DEFAULT 'sun',
     prices         TEXT    NOT NULL,
     available      INTEGER NOT NULL DEFAULT 1,
     featured       INTEGER NOT NULL DEFAULT 0,
     published      INTEGER NOT NULL DEFAULT 1,
     created_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
     updated_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
   );
   INSERT INTO books_v2 (id, slug, title, author, theme, format, year, isbn, blurb, preview, cover_url, palette, motif, prices, available, featured, published, created_at, updated_at)
     SELECT id, slug, title, author, theme, format, year, isbn, blurb, preview, cover_url, palette, motif, prices, available, featured, published, created_at, updated_at FROM books;
   DROP TABLE books;
   ALTER TABLE books_v2 RENAME TO books;
   CREATE INDEX books_theme ON books (theme);
   CREATE INDEX books_series ON books (series_no);`,
];

export function openDb(file = ':memory:') {
  if (file !== ':memory:') mkdirSync(path.dirname(path.resolve(root, file)), { recursive: true });
  const db = new Database(file === ':memory:' ? file : path.resolve(root, file));
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate(db);
  return db;
}

function migrate(db) {
  const current = db.pragma('user_version', { simple: true });
  MIGRATIONS.slice(current).forEach((sql, i) => {
    db.transaction(() => {
      db.exec(sql);
      db.pragma(`user_version = ${current + i + 1}`);
    })();
  });
}

export function loadSeed() {
  return JSON.parse(readFileSync(path.join(root, 'data/seed.json'), 'utf8'));
}
