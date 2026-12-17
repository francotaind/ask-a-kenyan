import { z } from 'zod';
import { CURRENCIES } from './config.js';

const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens').max(120);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #b5462b');
const url = z.string().trim().url().max(2048).refine((u) => /^https?:\/\//.test(u), 'Must be an http(s) URL');
// An image can be an absolute http(s) URL or a path on this site, such as /covers/book-1-front.webp
const imageUrl = z.union([url, z.string().trim().regex(/^\/(?!\/)[A-Za-z0-9._~\/-]+$/, 'Use an https:// URL or a site path like /covers/x.webp')]);
const price = z.number().positive().max(10000).multipleOf(0.01);

export const bookInput = z.object({
  slug: slug.optional(),
  series_no: z.number().int().min(1).max(999).nullable().optional(),
  title: z.string().trim().min(1).max(200),
  subtitle: z.string().trim().max(200).default(''),
  author: z.string().trim().min(1).max(160),
  theme: z.enum(['safari', 'golf', 'travel']),
  format: z.string().trim().max(120).default(''),
  pages: z.number().int().min(1).max(5000).nullable().optional(),
  year: z.number().int().min(1900).max(2100).nullable().optional(),
  isbn: z.string().trim().regex(/^[0-9Xx-]{10,17}$/, 'Invalid ISBN').nullable().optional(),
  tagline: z.string().trim().max(200).default(''),
  blurb: z.string().trim().max(2000).default(''),
  highlights: z.array(z.string().trim().min(1).max(200)).max(12).default([]),
  preview: z.string().trim().max(20000).default(''),
  cover_url: imageUrl.nullable().optional(),
  back_cover_url: imageUrl.nullable().optional(),
  palette: z.tuple([color, color]).default(['#b5462b', '#e9a23b']),
  motif: z.enum(['sun', 'flag', 'elephant', 'mountain', 'acacia', 'birds']).default('sun'),
  prices: z.object(Object.fromEntries(CURRENCIES.map((c) => [c, price]))).strict(),
  available: z.boolean().default(true),
  featured: z.boolean().default(false),
  published: z.boolean().default(true),
}).strict();

export const postInput = z.object({
  slug: slug.optional(),
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().max(120).default(''),
  excerpt: z.string().trim().max(500).default(''),
  body: z.string().trim().max(100000).default(''),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  cover_url: imageUrl.nullable().optional(),
  palette: z.tuple([color, color]).default(['#2f6b3a', '#c9b458']),
  published: z.boolean().default(true),
  published_at: z.string().datetime().nullable().optional(),
}).strict();

/** PATCH bodies: every field optional and no defaults filled in. */
const partialOf = (schema) => z.object(
  Object.fromEntries(Object.entries(schema.shape).map(([k, v]) => [k, (v.removeDefault ? v.removeDefault() : v).optional()])),
).strict();
export const bookPatch = partialOf(bookInput);
export const postPatch = partialOf(postInput);

export const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  theme: z.enum(['safari', 'golf', 'travel']).optional(),
  tag: z.string().trim().max(40).optional(),
  featured: z.enum(['true', 'false']).optional(),
  sort: z.enum(['newest', 'oldest', 'title', 'year', 'series']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const cartInput = z.object({
  currency: z.enum(CURRENCIES),
  items: z.array(z.object({ id: z.string().min(1).max(120), qty: z.coerce.number().int().min(1).max(20) })).min(1).max(50),
});

export const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120) || 'item';
