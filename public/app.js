/* Ask a Kenyan storefront */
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
    currency: store.get('aak_currency') || guessCurrency(),
    cart: JSON.parse(store.get('aak_cart') || '[]'),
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
  /** A drawn cover in the series style, for books added without a cover image. */
  function cover(b) {
    if (b.cover_url) return `<img class="cover" src="${esc(b.cover_url)}" alt="Cover of ${esc(b.title)}" loading="lazy">`;
    const [a, c] = b.palette || ['#c94b1b', '#f2b134'];
    const lines = wrap(b.title.toUpperCase(), 12).slice(0, 4);
    const title = lines.map((l, i) => `<text x="16" y="${86 + i * 30}" font-family="Anton, Impact, sans-serif" font-size="30" fill="#FFF4E3">${esc(l)}</text>`).join('');
    return `<svg class="cover" viewBox="0 0 200 320" role="img" aria-label="Cover of ${esc(b.title)}">
      <rect width="200" height="320" fill="${esc(a)}"/>
      <rect width="200" height="18" fill="${esc(c)}"/><rect y="18" width="200" height="3" fill="#17120E"/>
      <circle cx="170" cy="120" r="70" fill="#fff" opacity=".14"/>
      <text x="16" y="44" font-family="Archivo, sans-serif" font-size="8" font-weight="700" letter-spacing="2" fill="#FFF4E3">ASK A KENYAN</text>
      ${title}
      ${MOTIFS[b.motif] ? `<g transform="translate(40 150) scale(.6)" opacity=".5">${MOTIFS[b.motif]}</g>` : ''}
      <path d="M0 262 Q60 248 110 256 T200 252 V320 H0Z" fill="#17120E"/>
      <text x="100" y="300" text-anchor="middle" font-family="Archivo, sans-serif" font-size="7" font-weight="700" letter-spacing="1.4" fill="#FFF4E3">${esc(b.author.toUpperCase())}</text>
    </svg>`;
  }

  // ---------- Catalog ----------
  const seriesLabel = (b) => (b.series_no ? `Book ${b.series_no}` : b.theme);
  function renderGrid() {
    const q = state.query.trim().toLowerCase();
    const list = state.books.filter((b) =>
      (state.filter === 'all' || b.theme === state.filter) &&
      (!q || [b.title, b.subtitle, b.author, b.blurb].join(' ').toLowerCase().includes(q)));
    $('#grid').innerHTML = list.length ? list.map((b) => `
      <article class="card">
        <button class="cover-btn" data-open="${esc(b.slug)}" aria-label="View ${esc(b.title)}">${cover(b)}</button>
        <span class="series-no">${esc(seriesLabel(b))}</span>
        <h3>${esc(b.title)}</h3>
        ${b.subtitle ? `<p class="subtitle">${esc(b.subtitle)}</p>` : ''}
        <div class="links">
          <button class="link-btn" data-preview="${esc(b.slug)}">Look inside</button>
          <button class="link-btn" data-open="${esc(b.slug)}">Details</button>
        </div>
        <div class="row">
          <span class="price">${fmt(b.prices[state.currency])}</span>
          ${b.available ? `<button class="btn primary add" data-add="${esc(b.slug)}">Add to cart</button>` : '<span class="muted small">Out of stock</span>'}
        </div>
      </article>`).join('') : '<p class="empty">No books match that search.</p>';
    animateCatalog();
  }

  function renderHeroAndFooter() {
    const withCovers = state.books.filter((b) => b.cover_url).slice(0, 5);
    const n = withCovers.length;
    $('#heroBooks').innerHTML = withCovers.map((b, i) => {
      const k = i - (n - 1) / 2;
      return `<img src="${esc(b.cover_url)}" alt="" style="--k: ${k}; --i: ${i}; z-index: ${10 - Math.abs(Math.round(k))}">`;
    }).join('');
    $('#seriesList').innerHTML = state.books.map((b) => `<li><button data-open="${esc(b.slug)}">${esc(b.title)}</button></li>`).join('');
  }

  const insideList = (b) => (b.highlights && b.highlights.length
    ? `<div class="inside"><h4>Inside</h4><ul>${b.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul></div>` : '');

  function openBook(id) {
    const b = bySlug(id);
    if (!b) return;
    $('#bookDetail').innerHTML = `
      <div class="detail">
        ${cover(b)}
        <div>
          <p class="kicker dark">Ask a Kenyan · ${esc(seriesLabel(b))}</p>
          <h2>${esc(b.title)}</h2>
          ${b.subtitle ? `<p class="subtitle">${esc(b.subtitle)}</p>` : ''}
          ${b.tagline ? `<p class="tagline">${esc(b.tagline)}</p>` : ''}
          <p>${esc(b.blurb)}</p>
          ${insideList(b)}
          <p class="meta">${[`by ${b.author}`, b.format, b.year, b.isbn && `ISBN ${b.isbn}`].filter(Boolean).map(esc).join(' · ')}</p>
          <div class="actions-row">
            <span class="price">${fmt(b.prices[state.currency])}</span>
            ${b.available ? `<button class="btn primary" data-add="${esc(b.slug)}" data-close-after>Add to cart</button>` : '<span class="muted">Out of stock</span>'}
            <button class="btn ghost" data-preview="${esc(b.slug)}">Look inside</button>
          </div>
        </div>
      </div>`;
    $('#bookDialog').showModal();
  }

  // ---------- Look inside ----------
  function openPreview(slug) {
    const b = bySlug(slug);
    if (!b) return;
    if ($('#bookDialog').open) $('#bookDialog').close();
    let excerpt = '';
    if (b.preview) {
      const [first, ...rest] = b.preview.split(/\n\s*\n/);
      const heading = first.length < 60 ? `<p class="chapter">${esc(first)}</p>` : '';
      excerpt = `<div class="excerpt">${heading}${(heading ? rest : [first, ...rest]).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')}</div>`;
    }
    $('#previewBody').innerHTML = `
      <div class="look">
        ${b.back_cover_url ? `<figure class="back"><img src="${esc(b.back_cover_url)}" alt="Back cover of ${esc(b.title)}"><figcaption>Back cover</figcaption></figure>` : `<div class="back">${cover(b)}</div>`}
        <div class="page">
          <p class="kicker">Look inside · ${esc(seriesLabel(b))}</p>
          <h2>${esc(b.title)}</h2>
          <p class="by">by ${esc(b.author)}</p>
          ${b.tagline ? `<h3>${esc(b.tagline)}</h3>` : ''}
          <p>${esc(b.blurb)}</p>
          ${insideList(b)}
          ${excerpt}
        </div>
      </div>
      <div class="end">
        <span>${esc(b.format || '')}${b.format ? ' · ' : ''}${fmt(b.prices[state.currency])}</span>
        ${b.available ? `<button class="btn primary" data-add="${esc(b.slug)}" data-close-after>Add to cart</button>` : ''}
      </div>`;
    $('#previewDialog').showModal();
    $('#previewDialog').scrollTop = 0;
  }

  // ---------- Blog ----------
  // Each post card carries one of the series' Ankara bands, picked by position
  const bandFor = (i) => `covers/band-${(i % 5) + 1}.webp`;
  const postDate = (p) => (p.published_at ? new Date(p.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
  function renderPosts() {
    const list = state.showAllPosts ? state.posts : state.posts.slice(0, 3);
    $('#posts').innerHTML = list.length ? list.map((p, i) => `
      <button class="post-card" data-post="${esc(p.slug)}">
        <img class="${p.cover_url ? 'swatch' : 'band-art'}" src="${esc(p.cover_url || bandFor(i))}" alt="" style="${p.cover_url ? 'width:100%;object-fit:cover' : ''}">
        <div class="body">
          <span class="post-meta">${esc(postDate(p))}</span>
          <h3>${esc(p.title)}</h3>
          <p>${esc(p.excerpt)}</p>
          <div class="tags">${(p.tags || []).map((t) => `<span>${esc(t)}</span>`).join('')}</div>
        </div>
      </button>`).join('') : '<p class="muted">No articles yet.</p>';
    const btn = $('#allPostsBtn');
    btn.hidden = state.posts.length <= 3;
    btn.textContent = state.showAllPosts ? 'Show fewer' : `All articles (${state.posts.length})`;
    reveal('.post-card');
  }
  /** Small, safe formatter: blank lines split paragraphs, "## " starts a heading, *text* is italic. */
  function formatBody(text) {
    return text.split(/\n\s*\n/).map((block) => {
      const t = esc(block.trim()).replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
      return t.startsWith('## ') ? `<h3>${t.slice(3)}</h3>` : `<p>${t.replace(/\n/g, '<br>')}</p>`;
    }).join('');
  }
  function openPost(slug) {
    const i = state.posts.findIndex((x) => x.slug === slug);
    const p = state.posts[i];
    if (!p) return;
    $('#postBody').innerHTML = `
      <img class="hero-band" src="${esc(p.cover_url || bandFor(i))}" alt="">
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
  const saveCart = () => { store.set('aak_cart', JSON.stringify(state.cart)); renderCart(); };
  function addToCart(id) {
    const line = state.cart.find((l) => l.id === id);
    if (line) line.qty = Math.min(20, line.qty + 1); else state.cart.push({ id, qty: 1 });
    saveCart();
    const cb = $('#cartBtn'); cb.classList.remove('bump'); void cb.offsetWidth; cb.classList.add('bump');
    const b = bySlug(id);
    toast(`Added ${b.title} to your cart`);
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
    state.currency = cur; store.set('aak_currency', cur);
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

  // ---------- Motion ----------
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  let revealer = null;
  if (!reduceMotion && 'IntersectionObserver' in window) {
    document.documentElement.classList.add('anim');
    revealer = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in'); revealer.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px', threshold: .08 });
  }
  /** Fades elements up as they scroll into view, staggered by their position in a row. */
  function reveal(selector, step = .08) {
    if (!revealer) return;
    document.querySelectorAll(selector).forEach((el, i) => {
      if (el.classList.contains('reveal')) return;
      el.classList.add('reveal');
      el.style.setProperty('--d', `${(i % 5) * step}s`);
      revealer.observe(el);
    });
  }
  function tilt(el) {
    if (!canHover || reduceMotion || el.dataset.tilt) return;
    el.dataset.tilt = '1';
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5; const y = (e.clientY - r.top) / r.height - .5;
      el.style.transform = `perspective(700px) rotateY(${x * 10}deg) rotateX(${-y * 10}deg) translateY(-6px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  }
  function animateCatalog() {
    reveal('.card');
    document.querySelectorAll('.cover-btn').forEach(tilt);
  }
  function buildTicker() {
    const set = [1, 2, 3, 4, 5, 1, 2, 3, 4, 5].map((n) => `<img src="covers/band-${n}.webp" alt="">`).join('');
    $('.ticker-track').innerHTML = set + set;
  }
  function settleHeroBooks() {
    document.querySelectorAll('#heroBooks img').forEach((img) => {
      img.addEventListener('animationend', () => img.classList.add('done'), { once: true });
      if (reduceMotion) img.classList.add('done');
    });
  }

  // ---------- Boot ----------
  async function boot() {
    try {
      const [booksRes, postsRes, cfgRes] = await Promise.all([fetch('/api/books?limit=100&sort=series'), fetch('/api/posts?limit=50'), fetch('/api/config')]);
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
    renderHeroAndFooter();
    settleHeroBooks();
    buildTicker();
    renderPosts();
    reveal('.section-head, .search-row, .authors-intro, .author-card, .trust', .12);
    if (location.hash.startsWith('#post-')) openPost(location.hash.slice(6));
  }
  boot();
})();
