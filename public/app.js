/* Savanna Pages storefront */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
  };
  const state = {
    books: [],
    posts: [],
    showAllPosts: false,
    shipping: null,
    freeShippingOver: null,
    config: null,
    demo: false,
    filter: 'all',
    query: '',
    currency: store.get('sp_currency') || guessCurrency(),
    cart: JSON.parse(store.get('sp_cart') || '[]'),
  };

  // ---------- Currency ----------
  function guessCurrency() {
    const EU = ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','CH','NO','IS'];
    const langs = navigator.languages || [navigator.language || 'en-US'];
    for (const l of langs) {
      const region = (l.split('-')[1] || '').toUpperCase();
      if (region === 'AU' || region === 'NZ') return 'AUD';
      if (region === 'CA') return 'CAD';
      if (region === 'US') return 'USD';
      if (region === 'GB') return 'GBP';
      if (EU.includes(region)) return 'EUR';
    }
    return 'USD';
  }
  const fmt = (n, cur = state.currency) =>
    new Intl.NumberFormat(undefined, { style: 'currency', currency: cur }).format(n);

  // ---------- Covers (generated SVG, no image files needed) ----------
  const MOTIFS = {
    sun: '<circle cx="100" cy="150" r="42" fill="#fff" opacity=".85"/>',
    flag: '<rect x="98" y="95" width="4" height="90" fill="#fff"/><path d="M102 95 l40 14 -40 14z" fill="#fff"/><ellipse cx="100" cy="186" rx="34" ry="6" fill="#fff" opacity=".6"/>',
    elephant: '<g fill="#fff" opacity=".9"><ellipse cx="96" cy="150" rx="44" ry="28"/><circle cx="140" cy="136" r="18"/><path d="M152 140 q12 24 2 44 l-8 -2 q8 -18 -2 -34z"/><rect x="62" y="166" width="12" height="26"/><rect x="84" y="168" width="12" height="24"/><rect x="104" y="168" width="12" height="24"/><rect x="122" y="164" width="12" height="28"/></g>',
    mountain: '<path d="M30 190 L100 90 L170 190z" fill="#fff" opacity=".85"/><path d="M78 122 L100 90 L122 122 q-11 8 -22 0 q-11 8 -22 0z" fill="#fff"/>',
    acacia: '<g fill="#fff" opacity=".9"><rect x="96" y="130" width="8" height="62"/><path d="M100 140 l-30 -22 M100 140 l28 -24" stroke="#fff" stroke-width="5"/><ellipse cx="100" cy="112" rx="64" ry="16"/></g>',
    birds: '<g fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"><path d="M50 120 q10 -10 20 0 q10 -10 20 0"/><path d="M100 150 q10 -10 20 0 q10 -10 20 0"/><path d="M70 180 q8 -8 16 0 q8 -8 16 0"/><path d="M120 100 q7 -7 14 0 q7 -7 14 0"/></g>',
  };
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function wrap(text, max) {
    const words = text.split(' '); const lines = []; let cur = '';
    for (const w of words) { if ((cur + ' ' + w).trim().length > max) { lines.push(cur.trim()); cur = w; } else cur += ' ' + w; }
    lines.push(cur.trim()); return lines;
  }
  function cover(b) {
    if (b.cover_url) return `<img class="cover" src="${esc(b.cover_url)}" alt="Cover of ${esc(b.title)}" loading="lazy">`;
    const [a, c] = b.palette;
    const lines = wrap(b.title, 16);
    const title = lines.map((l, i) => `<text x="100" y="${232 + i * 22}" text-anchor="middle" font-family="Georgia,serif" font-size="19" font-weight="700" fill="#fff">${esc(l)}</text>`).join('');
    return `<svg class="cover" viewBox="0 0 200 300" role="img" aria-label="Cover of ${esc(b.title)}">
      <defs><linearGradient id="g-${b.slug}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs>
      <rect width="200" height="300" fill="url(#g-${b.slug})"/>
      <path d="M0 195 Q60 180 100 192 T200 188 V300 H0Z" fill="rgba(0,0,0,.25)"/>
      ${MOTIFS[b.motif] || MOTIFS.sun}
      <text x="100" y="36" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" letter-spacing="2" fill="rgba(255,255,255,.85)">${esc(b.author.toUpperCase())}</text>
      ${title}
    </svg>`;
  }

  // ---------- Catalog ----------
  function renderGrid() {
    const q = state.query.trim().toLowerCase();
    const list = state.books.filter((b) =>
      (state.filter === 'all' || b.theme === state.filter) &&
      (!q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)));
    $('#grid').innerHTML = list.length ? list.map((b) => `
      <article class="card">
        <button class="cover-btn" data-open="${b.slug}" aria-label="View ${esc(b.title)}">${cover(b)}</button>
        <span class="tag ${b.theme}">${b.theme}</span>
        <h3>${esc(b.title)}</h3>
        <p class="author">by ${esc(b.author)}</p>
        <div class="links">
          ${b.preview ? `<button class="link-btn" data-preview="${b.slug}">Read a preview</button>` : ''}
          <button class="link-btn" data-open="${b.slug}">Details</button>
        </div>
        <div class="row">
          <span class="price">${fmt(b.prices[state.currency])}</span>
          ${b.available ? `<button class="btn primary add" data-add="${b.slug}">Add to cart</button>` : '<span class="muted small">Out of stock</span>'}
        </div>
      </article>`).join('') : '<p class="empty">No books match that search.</p>';
  }

  function openBook(id) {
    const b = bySlug(id);
    if (!b) return;
    $('#bookDetail').innerHTML = `
      <div class="detail">
        ${cover(b)}
        <div>
          <span class="tag ${b.theme}">${b.theme}</span>
          <h2>${esc(b.title)}</h2>
          <p class="author"><em>by ${esc(b.author)}</em></p>
          <p class="meta">${[b.format, b.year, b.isbn && `ISBN ${b.isbn}`].filter(Boolean).map(esc).join(' · ')}</p>
          <p>${esc(b.blurb)}</p>
          <div class="actions-row">
            <span class="price">${fmt(b.prices[state.currency])}</span>
            ${b.available ? `<button class="btn primary" data-add="${b.slug}" data-close-after>Add to cart</button>` : '<span class="muted">Out of stock</span>'}
            ${b.preview ? `<button class="btn ghost" data-preview="${b.slug}">Read a preview</button>` : ''}
          </div>
        </div>
      </div>`;
    $('#bookDialog').showModal();
  }

  // ---------- Book preview reader ----------
  function openPreview(slug) {
    const b = bySlug(slug);
    if (!b || !b.preview) return;
    $('#bookDialog').open && $('#bookDialog').close();
    const [first, ...rest] = b.preview.split(/\n\s*\n/);
    // A short first block is a chapter heading
    const heading = first.length < 60 ? `<p class="chapter">${esc(first)}</p>` : '';
    const paras = (heading ? rest : [first, ...rest]).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
    $('#previewBody').innerHTML = `
      <div class="page">
        <p class="kicker">Preview</p>
        <h2>${esc(b.title)}</h2>
        <p class="by">by ${esc(b.author)}</p>
        ${heading}${paras}
      </div>
      <div class="end">
        <span>End of preview · ${fmt(b.prices[state.currency])}</span>
        ${b.available ? `<button class="btn primary" data-add="${b.slug}" data-close-after>Add to cart</button>` : ''}
      </div>`;
    $('#previewDialog').showModal();
    $('#previewDialog').scrollTop = 0;
  }

  // ---------- Blog ----------
  function band(palette) {
    const [a, c] = palette || ['#2f6b3a', '#c9b458'];
    return `<svg class="band-art" viewBox="0 0 400 110" preserveAspectRatio="none" aria-hidden="true" width="100%">
      <rect width="400" height="110" fill="${esc(c)}"/><circle cx="300" cy="60" r="34" fill="#fff" opacity=".55"/>
      <path d="M0 80 Q100 62 200 76 T400 70 V110 H0Z" fill="${esc(a)}"/></svg>`;
  }
  const postDate = (p) => p.published_at ? new Date(p.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '';
  function renderPosts() {
    const list = state.showAllPosts ? state.posts : state.posts.slice(0, 3);
    $('#posts').innerHTML = list.length ? list.map((p) => `
      <button class="post-card" data-post="${esc(p.slug)}">
        ${p.cover_url ? `<img class="band-art" src="${esc(p.cover_url)}" alt="" loading="lazy" style="object-fit:cover;width:100%">` : band(p.palette)}
        <div class="body">
          <span class="post-meta">${esc(postDate(p))}${p.author ? ` · ${esc(p.author)}` : ''}</span>
          <h3>${esc(p.title)}</h3>
          <p>${esc(p.excerpt)}</p>
          <div class="tags">${(p.tags || []).map((t) => `<span>${esc(t)}</span>`).join('')}</div>
        </div>
      </button>`).join('') : '<p class="muted">No articles yet.</p>';
    const btn = $('#allPostsBtn');
    btn.hidden = state.posts.length <= 3;
    btn.textContent = state.showAllPosts ? 'Show fewer' : `All articles (${state.posts.length})`;
  }
  /** Very small, safe formatter: blank lines split paragraphs, "## " starts a heading, *text* is italic. */
  function formatBody(text) {
    return text.split(/\n\s*\n/).map((block) => {
      const t = esc(block.trim()).replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
      return t.startsWith('## ') ? `<h3>${t.slice(3)}</h3>` : `<p>${t.replace(/\n/g, '<br>')}</p>`;
    }).join('');
  }
  function openPost(slug) {
    const p = state.posts.find((x) => x.slug === slug);
    if (!p) return;
    $('#postBody').innerHTML = `
      ${p.cover_url ? `<img class="hero-band" src="${esc(p.cover_url)}" alt="" style="object-fit:cover;width:100%">` : band(p.palette).replace('band-art', 'hero-band')}
      <div class="page">
        <p class="kicker">${esc((p.tags || [])[0] || 'Blog')}</p>
        <h2>${esc(p.title)}</h2>
        <p class="by">${esc(postDate(p))}${p.author ? ` · ${esc(p.author)}` : ''}</p>
        ${formatBody(p.body)}
      </div>`;
    $('#postDialog').showModal();
    $('#postDialog').scrollTop = 0;
    if (location.hash !== `#post-${slug}`) history.replaceState(null, '', `#post-${slug}`);
  }
  $('#postDialog').addEventListener('close', () => { if (location.hash.startsWith('#post-')) history.replaceState(null, '', location.pathname + location.search); });

  const bySlug = (slug) => state.books.find((x) => x.slug === slug);

  // ---------- Cart ----------
  const saveCart = () => { store.set('sp_cart', JSON.stringify(state.cart)); renderCart(); };
  function addToCart(id) {
    const line = state.cart.find((l) => l.id === id);
    if (line) line.qty = Math.min(20, line.qty + 1); else state.cart.push({ id, qty: 1 });
    saveCart();
    const b = bySlug(id);
    toast(`Added “${b.title}” to your cart`);
  }
  function totals() {
    const subtotal = state.cart.reduce((s, l) => {
      const b = bySlug(l.id);
      return b ? s + b.prices[state.currency] * l.qty : s;
    }, 0);
    const shipping = !state.shipping || subtotal === 0 ? 0
      : subtotal >= state.freeShippingOver[state.currency] ? 0 : state.shipping[state.currency].standard;
    return { subtotal, shipping, total: subtotal + shipping };
  }
  function renderCart() {
    state.cart = state.cart.filter((l) => bySlug(l.id));
    $('#cartCount').textContent = state.cart.reduce((n, l) => n + l.qty, 0);
    const empty = state.cart.length === 0;
    $('#cartItems').innerHTML = empty ? '<p class="muted">Your cart is empty. Find a story from the savanna.</p>'
      : state.cart.map((l) => {
        const b = bySlug(l.id);
        return `<div class="line">
          ${cover(b)}
          <div>
            <h4>${esc(b.title)}</h4>
            <div class="muted">${esc(b.author)}</div>
            <div class="qty">
              <button data-dec="${b.slug}" aria-label="One fewer">−</button><span>${l.qty}</span><button data-inc="${b.slug}" aria-label="One more">+</button>
              <button class="remove" data-remove="${b.slug}">Remove</button>
            </div>
          </div>
          <strong>${fmt(b.prices[state.currency] * l.qty)}</strong>
        </div>`;
      }).join('');
    const t = totals();
    const free = state.freeShippingOver?.[state.currency];
    $('#totals').innerHTML = `
      <div><span>Subtotal</span><span>${fmt(t.subtotal)}</span></div>
      <div><span>Standard shipping</span><span>${t.shipping === 0 && !empty ? 'Free' : fmt(t.shipping)}</span></div>
      ${!empty && t.shipping > 0 && free ? `<div class="muted small"><span>Free shipping over ${fmt(free)}</span></div>` : ''}
      <div class="grand"><span>Total</span><span>${fmt(t.total)}</span></div>`;
    $('#stripeBtn').disabled = empty;
    $('#paypalDemoBtn').disabled = empty;
    $('#paypalButtons').style.display = empty ? 'none' : '';
  }
  function openCart() { $('#cart').classList.add('open'); $('#cart').setAttribute('aria-hidden', 'false'); $('#overlay').hidden = false; }
  function closeCart() { $('#cart').classList.remove('open'); $('#cart').setAttribute('aria-hidden', 'true'); $('#overlay').hidden = true; }

  // ---------- Checkout ----------
  const payload = () => JSON.stringify({ currency: state.currency, items: state.cart.map(({ id, qty }) => ({ id, qty })) });
  function showError(msg) { const e = $('#checkoutError'); e.textContent = msg; e.hidden = !msg; }

  async function stripeCheckout() {
    showError('');
    if (state.demo || !state.config?.stripe) return demoPaid('card');
    const btn = $('#stripeBtn'); btn.disabled = true; btn.textContent = 'Redirecting to secure checkout…';
    try {
      const r = await fetch('/api/checkout/stripe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload() });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Checkout failed');
      location.href = data.url;
    } catch (err) {
      showError(err.message);
      btn.disabled = false; btn.textContent = 'Checkout';
    }
  }

  let paypalLoadedFor = null;
  function loadPayPal() {
    const pp = state.config?.paypal;
    if (state.demo || !pp) { $('#paypalDemoBtn').hidden = false; return; }
    if (paypalLoadedFor === state.currency) return;
    paypalLoadedFor = state.currency;
    document.getElementById('paypal-sdk')?.remove();
    $('#paypalButtons').innerHTML = '';
    const s = document.createElement('script');
    s.id = 'paypal-sdk';
    s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(pp.clientId)}&currency=${state.currency}&intent=capture&enable-funding=paylater,venmo`;
    s.onload = () => {
      window.paypal.Buttons({
        style: { layout: 'vertical', shape: 'pill', label: 'paypal' },
        createOrder: async () => {
          showError('');
          const r = await fetch('/api/paypal/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload() });
          const data = await r.json();
          if (!r.ok) { showError(data.error || 'PayPal is unavailable right now'); throw new Error(data.error); }
          return data.id;
        },
        onApprove: async ({ orderID }) => {
          const r = await fetch(`/api/paypal/orders/${orderID}/capture`, { method: 'POST' });
          const data = await r.json();
          if (!r.ok || data.status !== 'COMPLETED') return showError(data.error || 'Payment was not completed');
          state.cart = []; saveCart();
          location.href = `success.html?paypal=${encodeURIComponent(data.id)}`;
        },
        onError: () => showError('Something went wrong with PayPal. Please try again or pay by card.'),
      }).render('#paypalButtons');
    };
    s.onerror = () => showError('PayPal could not load. You can still pay by card.');
    document.head.appendChild(s);
  }

  function demoPaid(method) {
    state.cart = []; saveCart(); closeCart();
    toast(`Preview only: a ${method === 'card' ? 'Stripe' : 'PayPal'} order would be placed here.`, 4000);
  }

  // ---------- UI helpers ----------
  let toastTimer;
  function toast(msg, ms = 2200) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  }
  function setCurrency(cur) {
    state.currency = cur; store.set('sp_currency', cur);
    $('#currency').value = cur;
    renderGrid(); renderCart(); renderShipNote(); loadPayPal();
  }
  function renderShipNote() {
    if (!state.shipping) return;
    const s = state.shipping[state.currency];
    $('#shipNote').textContent = `Ships to Australia, the US, Canada, the UK and Europe. Free shipping over ${fmt(state.freeShippingOver[state.currency])}, otherwise from ${fmt(s.standard)}.`;
  }

  // ---------- Events ----------
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-add],[data-open],[data-preview],[data-post],[data-inc],[data-dec],[data-remove],[data-close],.chip');
    if (!t) return;
    if (t.dataset.add) { addToCart(t.dataset.add); if ('closeAfter' in t.dataset) t.closest('dialog')?.close(); }
    else if (t.dataset.open) openBook(t.dataset.open);
    else if (t.dataset.preview) openPreview(t.dataset.preview);
    else if (t.dataset.post) openPost(t.dataset.post);
    else if (t.dataset.inc || t.dataset.dec) {
      const id = t.dataset.inc || t.dataset.dec; const line = state.cart.find((l) => l.id === id);
      line.qty += t.dataset.inc ? 1 : -1; line.qty = Math.min(20, line.qty);
      if (line.qty <= 0) state.cart = state.cart.filter((l) => l.id !== id);
      saveCart();
    } else if (t.dataset.remove) { state.cart = state.cart.filter((l) => l.id !== t.dataset.remove); saveCart(); }
    else if ('close' in t.dataset) t.closest('dialog')?.close();
    else if (t.id === 'allPostsBtn') { state.showAllPosts = !state.showAllPosts; renderPosts(); }
    else if (t.classList.contains('chip')) {
      document.querySelectorAll('.filters .chip').forEach((c) => { c.classList.toggle('active', c === t); c.setAttribute('aria-selected', c === t); });
      state.filter = t.dataset.filter; renderGrid();
    }
  });
  document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
  $('#search').addEventListener('input', (e) => { state.query = e.target.value; renderGrid(); });
  $('#currency').addEventListener('change', (e) => setCurrency(e.target.value));
  $('#cartBtn').addEventListener('click', openCart);
  $('#closeCart').addEventListener('click', closeCart);
  $('#overlay').addEventListener('click', closeCart);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCart(); });
  $('#stripeBtn').addEventListener('click', stripeCheckout);
  $('#paypalDemoBtn').addEventListener('click', () => demoPaid('paypal'));
  $('#year').textContent = new Date().getFullYear();

  // ---------- Boot ----------
  async function boot() {
    try {
      const [booksRes, postsRes, cfgRes] = await Promise.all([fetch('/api/books?limit=100&sort=oldest'), fetch('/api/posts?limit=50'), fetch('/api/config')]);
      if (!booksRes.ok || !postsRes.ok || !cfgRes.ok) throw new Error('no api');
      state.books = (await booksRes.json()).data;
      state.posts = (await postsRes.json()).data;
      state.config = await cfgRes.json();
      state.shipping = state.config.shipping;
      state.freeShippingOver = state.config.freeShippingOver;
      state.demo = !state.config.stripe && !state.config.paypal;
    } catch {
      // Static preview (no server): use the embedded sample data
      const d = window.SAVANNA_DEMO_DATA;
      if (!d) { $('#grid').innerHTML = '<p class="empty">Could not load books.</p>'; return; }
      Object.assign(state, d); state.demo = true;
    }
    $('#demoBanner').hidden = !state.demo;
    if (!state.config) $('#adminLink').hidden = true; // static preview has no server
    if (new URLSearchParams(location.search).get('checkout') === 'cancelled') toast('Checkout cancelled. Your cart is saved.', 3500);
    setCurrency(state.currency);
    renderPosts();
    if (location.hash.startsWith('#post-')) openPost(location.hash.slice(6));
  }
  boot();
})();
