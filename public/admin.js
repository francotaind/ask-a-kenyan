/* Ask a Kenyan admin: CRUD for books and blog posts */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CURRENCIES = ['USD', 'CAD', 'AUD', 'EUR', 'GBP'];
  const MOTIFS = ['sun', 'flag', 'elephant', 'mountain', 'acacia', 'birds'];
  const state = { tab: 'books', page: 1, q: '', editing: null, token: sessionStorage.getItem('aak_admin') || '' };

  // ---------- API ----------
  async function api(path, opts = {}) {
    const r = await fetch(`/api/admin${path}`, {
      ...opts,
      headers: { Authorization: `Bearer ${state.token}`, ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
    });
    if (r.status === 401) { signOut(); throw new Error('Your session expired. Sign in again.'); }
    if (r.status === 204) return null;
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error || `Request failed (${r.status})`), { issues: data.issues });
    return data;
  }

  // ---------- Auth ----------
  async function signIn(token) {
    state.token = token;
    try {
      const s = await api('/stats');
      sessionStorage.setItem('aak_admin', token);
      $('#login').hidden = true; $('#panel').hidden = false; $('#who').hidden = false;
      $('#stats').textContent = `${s.books} books · ${s.posts} posts`;
      load();
    } catch (err) {
      state.token = '';
      $('#login').hidden = false; $('#panel').hidden = true;
      if (token) { $('#loginError').textContent = err.message.includes('503') || err.message.includes('disabled') ? err.message : 'That token is not valid.'; $('#loginError').hidden = false; }
    }
  }
  function signOut() {
    sessionStorage.removeItem('aak_admin'); state.token = '';
    $('#panel').hidden = true; $('#who').hidden = true; $('#login').hidden = false;
  }

  // ---------- List ----------
  const fmtDate = (d) => d ? new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '';
  async function load() {
    const params = new URLSearchParams({ page: state.page, limit: 25, sort: state.tab === 'books' ? 'series' : 'newest', ...(state.q ? { q: state.q } : {}) });
    const res = await api(`/${state.tab}?${params}`).catch((e) => { toast(e.message); return null; });
    if (!res) return;
    const isBooks = state.tab === 'books';
    $('#table').innerHTML = `
      <thead><tr>
        <th>${isBooks ? 'Book' : 'Post'}</th>
        <th>${isBooks ? 'Theme' : 'Tags'}</th>
        ${isBooks ? '<th>Price (USD)</th>' : '<th>Published</th>'}
        <th>Status</th><th>Updated</th><th></th>
      </tr></thead>
      <tbody>${res.data.map((it) => `
        <tr>
          <td><div class="title">${isBooks && it.series_no ? `${it.series_no}. ` : ''}${esc(it.title)}</div><div class="sub">${esc(isBooks ? it.author : it.excerpt.slice(0, 80))}</div></td>
          <td>${isBooks ? esc(it.theme) : esc((it.tags || []).join(', '))}</td>
          <td>${isBooks ? `$${it.prices.USD.toFixed(2)}` : esc(fmtDate(it.published_at))}</td>
          <td><span class="pill ${it.published ? '' : 'draft'}">${it.published ? 'Published' : 'Draft'}</span>${isBooks && !it.available ? ' <span class="pill draft">Unavailable</span>' : ''}${isBooks && it.featured ? ' <span class="pill">Featured</span>' : ''}</td>
          <td class="sub">${esc(fmtDate(it.updated_at))}</td>
          <td><div class="row-actions">
            <button class="btn ghost sm" data-edit="${it.id}">Edit</button>
            <button class="btn ghost sm" data-del="${it.id}" data-title="${esc(it.title)}">Delete</button>
          </div></td>
        </tr>`).join('') || `<tr><td colspan="6" class="muted">Nothing here yet.</td></tr>`}</tbody>`;
    $('#pageInfo').textContent = `Page ${res.page} of ${res.pages} · ${res.total} total`;
    $('#prev').disabled = res.page <= 1;
    $('#next').disabled = res.page >= res.pages;
  }

  // ---------- Form ----------
  const field = (name, label, input, cls = '', hint = '') =>
    `<div class="field ${cls}" data-field="${name}"><label for="f-${name}">${label}${hint ? ` <span class="hint">${hint}</span>` : ''}</label>${input}<span class="err"></span></div>`;
  const text = (n, v, extra = '') => `<input id="f-${n}" name="${n}" value="${esc(v)}" ${extra}>`;
  const area = (n, v, rows) => `<textarea id="f-${n}" name="${n}" rows="${rows}">${esc(v)}</textarea>`;
  const check = (n, label, v) => `<label><input type="checkbox" name="${n}" ${v ? 'checked' : ''}> ${label}</label>`;
  const colors = (p) => `<div class="colors"><input type="color" name="palette0" value="${esc(p[0])}" aria-label="Dark colour"><input type="color" name="palette1" value="${esc(p[1])}" aria-label="Light colour"></div>`;

  function bookForm(b = {}) {
    const prices = b.prices || {};
    return [
      field('title', 'Title', text('title', b.title, 'required maxlength="200"'), 'half'),
      field('subtitle', 'Subtitle', text('subtitle', b.subtitle, 'maxlength="200"'), 'half'),
      field('author', 'Author(s)', text('author', b.author ?? 'Paul Omollo & Christopher Omondi', 'required maxlength="160"'), 'half'),
      field('series_no', 'Book number in series', text('series_no', b.series_no ?? '', 'type="number" min="1" max="999"'), 'third'),
      field('theme', 'Theme', `<select id="f-theme" name="theme">${['safari', 'travel', 'golf'].map((t) => `<option ${b.theme === t ? 'selected' : ''}>${t}</option>`).join('')}</select>`, 'third'),
      field('format', 'Format', text('format', b.format, 'placeholder="Paperback · 128 pages"'), 'third'),
      field('pages', 'Pages', text('pages', b.pages ?? '', 'type="number" min="1"'), 'third'),
      field('year', 'Year', text('year', b.year ?? '', 'type="number" min="1900" max="2100"'), 'third'),
      field('slug', 'URL slug', text('slug', b.slug, 'placeholder="made from the title if empty"'), 'half'),
      field('isbn', 'ISBN', text('isbn', b.isbn), 'half'),
      field('prices', 'Prices', `<div class="prices">${CURRENCIES.map((c) => `<label>${c}<input type="number" step="0.01" min="0.01" name="price_${c}" value="${prices[c] ?? ''}" required></label>`).join('')}</div>`),
      field('tagline', 'Back-cover headline', text('tagline', b.tagline, 'maxlength="200" placeholder="Before you pay a deposit, ask a Kenyan."')),
      field('blurb', 'Blurb', area('blurb', b.blurb, 4)),
      field('highlights', 'Inside this book', area('highlights', (b.highlights || []).join('\n'), 4), '', 'one point per line'),
      field('preview', 'Sample excerpt (optional)', area('preview', b.preview, 6), '', 'Shown under "Look inside". Blank line between paragraphs; a short first line becomes the chapter label.'),
      field('cover_url', 'Front cover image', text('cover_url', b.cover_url, 'placeholder="/covers/book-6-front.webp or https://…"'), 'half'),
      field('back_cover_url', 'Back cover image', text('back_cover_url', b.back_cover_url, 'placeholder="/covers/book-6-back.webp or https://…"'), 'half'),
      field('palette', 'Fallback cover colours', colors(b.palette || ['#c94b1b', '#f2b134']), 'third'),
      field('motif', 'Fallback motif', `<select id="f-motif" name="motif">${MOTIFS.map((m) => `<option ${b.motif === m ? 'selected' : ''}>${m}</option>`).join('')}</select>`, 'third'),
      field('flags', 'Options', `<div class="checks">${check('published', 'Published', b.published ?? true)}${check('available', 'In stock', b.available ?? true)}${check('featured', 'Featured', b.featured)}</div>`, 'third'),
    ].join('');
  }
  function postForm(p = {}) {
    const local = p.published_at ? new Date(new Date(p.published_at).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
    return [
      field('title', 'Title', text('title', p.title, 'required maxlength="200"')),
      field('author', 'Author', text('author', p.author), 'half'),
      field('slug', 'URL slug', text('slug', p.slug, 'placeholder="made from the title if empty"'), 'half'),
      field('excerpt', 'Excerpt', area('excerpt', p.excerpt, 2), '', 'One or two sentences for the blog card.'),
      field('body', 'Article', area('body', p.body, 14), '', 'Blank line between paragraphs. Start a line with "## " for a heading, wrap *words* for italics.'),
      field('tags', 'Tags', text('tags', (p.tags || []).join(', '), 'placeholder="safari, travel tips"'), 'half', 'comma separated'),
      field('published_at', 'Publish date', text('published_at', local, 'type="datetime-local"'), 'half'),
      field('cover_url', 'Header image', text('cover_url', p.cover_url, 'placeholder="https://… or /covers/… (optional)"')),
      field('palette', 'Header colours', colors(p.palette || ['#2f6b3a', '#c9b458']), 'third'),
      field('flags', 'Options', `<div class="checks">${check('published', 'Published', p.published ?? true)}</div>`, 'third'),
    ].join('');
  }

  function readForm() {
    const f = new FormData($('#form'));
    const get = (k) => (f.get(k) ?? '').toString().trim();
    const opt = (k) => get(k) || undefined;
    const nul = (k) => get(k) || null;
    const common = {
      title: get('title'), slug: opt('slug'), cover_url: nul('cover_url'),
      palette: [get('palette0'), get('palette1')], published: f.has('published'),
    };
    if (state.tab === 'books') {
      const num = (k) => (get(k) ? Number(get(k)) : null);
      return {
        ...common, subtitle: get('subtitle'), author: get('author'), theme: get('theme'), format: get('format'),
        series_no: num('series_no'), pages: num('pages'), year: num('year'), isbn: nul('isbn'),
        tagline: get('tagline'), blurb: get('blurb'), preview: get('preview'), motif: get('motif'),
        highlights: get('highlights').split('\n').map((h) => h.trim()).filter(Boolean),
        back_cover_url: nul('back_cover_url'),
        prices: Object.fromEntries(CURRENCIES.map((c) => [c, Number(get(`price_${c}`))])),
        available: f.has('available'), featured: f.has('featured'),
      };
    }
    return {
      ...common, author: get('author'), excerpt: get('excerpt'), body: get('body'),
      tags: get('tags').split(',').map((t) => t.trim()).filter(Boolean),
      published_at: get('published_at') ? new Date(get('published_at')).toISOString() : null,
    };
  }

  async function openEditor(id) {
    const isBooks = state.tab === 'books';
    let item = {};
    if (id) { try { item = await api(`/${state.tab}/${id}`); } catch (e) { return toast(e.message); } }
    state.editing = id || null;
    $('#formTitle').textContent = `${id ? 'Edit' : 'New'} ${isBooks ? 'book' : 'blog post'}`;
    $('#fields').innerHTML = isBooks ? bookForm(item) : postForm(item);
    $('#formError').hidden = true;
    $('#editor').showModal();
    $('#f-title').focus();
  }

  function showIssues(err) {
    document.querySelectorAll('.field').forEach((f) => { f.classList.remove('invalid'); $('.err', f).textContent = ''; });
    const unplaced = [];
    for (const i of err.issues || []) {
      const key = i.path.split('.')[0];
      const el = document.querySelector(`.field[data-field="${key}"]`);
      if (el) { el.classList.add('invalid'); $('.err', el).textContent = `${i.path.includes('.') ? i.path.split('.').slice(1).join(' ') + ': ' : ''}${i.message}`; } else unplaced.push(`${i.path}: ${i.message}`);
    }
    $('#formError').textContent = err.issues ? (unplaced.length ? unplaced.join('; ') : 'Please fix the highlighted fields.') : err.message;
    $('#formError').hidden = false;
    document.querySelector('.field.invalid')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  async function save(e) {
    e.preventDefault();
    const btn = $('#saveBtn'); btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const body = JSON.stringify(readForm());
      await api(state.editing ? `/${state.tab}/${state.editing}` : `/${state.tab}`, { method: state.editing ? 'PUT' : 'POST', body });
      $('#editor').close();
      toast(state.editing ? 'Saved' : 'Created');
      load(); refreshStats();
    } catch (err) {
      showIssues(err);
    } finally {
      btn.disabled = false; btn.textContent = 'Save';
    }
  }

  let pendingDelete = null;
  function askDelete(id, title) {
    pendingDelete = id;
    $('#confirmText').textContent = `“${title}” will be removed from the site permanently.`;
    $('#confirm').showModal();
  }
  async function doDelete() {
    $('#confirm').close();
    try { await api(`/${state.tab}/${pendingDelete}`, { method: 'DELETE' }); toast('Deleted'); load(); refreshStats(); } catch (e) { toast(e.message); }
  }
  async function refreshStats() {
    const s = await api('/stats').catch(() => null);
    if (s) $('#stats').textContent = `${s.books} books · ${s.posts} posts`;
  }

  let toastTimer;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2500); }

  // ---------- Events ----------
  $('#loginForm').addEventListener('submit', (e) => { e.preventDefault(); $('#loginError').hidden = true; signIn($('#token').value.trim()); });
  $('#logout').addEventListener('click', signOut);
  $('#form').addEventListener('submit', save);
  $('#confirmYes').addEventListener('click', doDelete);
  $('#confirmNo').addEventListener('click', () => $('#confirm').close());
  $('#newBtn').addEventListener('click', () => openEditor(null));
  $('#prev').addEventListener('click', () => { state.page--; load(); });
  $('#next').addEventListener('click', () => { state.page++; load(); });
  let qTimer;
  $('#q').addEventListener('input', (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { state.q = e.target.value.trim(); state.page = 1; load(); }, 250); });
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab],[data-edit],[data-del],[data-cancel]');
    if (!t) return;
    if (t.dataset.tab) {
      state.tab = t.dataset.tab; state.page = 1; state.q = ''; $('#q').value = '';
      document.querySelectorAll('[data-tab]').forEach((c) => c.classList.toggle('active', c === t));
      $('#newBtn').textContent = state.tab === 'books' ? 'New book' : 'New post';
      load();
    } else if (t.dataset.edit) openEditor(t.dataset.edit);
    else if (t.dataset.del) askDelete(t.dataset.del, t.dataset.title);
    else if ('cancel' in t.dataset) $('#editor').close();
  });

  signIn(state.token);
})();
