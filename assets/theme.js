// Cart panel and quantity buttons, on every page.
// Cart calls follow https://shopify.dev/docs/api/ajax/reference/cart
const root = window.Shopify?.routes?.root || '/';
const panel = () => document.getElementById('cart-drawer');

// Swap in the cart Shopify has just drawn for us, in the panel and on /cart.
function redraw(sections) {
  for (const [id, html] of Object.entries(sections || {})) {
    const next = html && new DOMParser().parseFromString(html, 'text/html').querySelector('.cart');
    const now = document.querySelector(id === 'cart-drawer' ? '#cart-drawer .cart' : `[data-section="${id}"] .cart`);
    if (!next || !now) continue;
    now.replaceWith(next);
    if (id === 'cart-drawer') {
      const n = new DOMParser().parseFromString(html, 'text/html').querySelector('[data-count]').dataset.count;
      for (const el of document.querySelectorAll('[data-cart-count] b')) el.textContent = n;
    }
  }
}

async function send(path, body) {
  const ids = ['cart-drawer', ...[...document.querySelectorAll('[data-section]')].map((el) => el.dataset.section)];
  body instanceof FormData ? body.append('sections', ids.join(',')) : (body = JSON.stringify({ ...body, sections: ids }));
  const res = await fetch(`${root}cart/${path}.js`, {
    method: 'POST', body,
    headers: { Accept: 'application/json', ...(typeof body === 'string' && { 'Content-Type': 'application/json' }) },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.description || data.message || 'That did not work. Try again.');
  redraw(data.sections);
}

document.addEventListener('submit', async (e) => {
  if (!e.target.matches('form[action$="/cart/add"]')) return;
  e.preventDefault();
  const form = e.target, button = e.submitter || form.querySelector('[type=submit], button:not([type])');
  const note = form.querySelector('[data-form-error]');
  button?.setAttribute('aria-busy', 'true');
  if (note) note.textContent = '';
  try {
    await send('add', new FormData(form));
    panel().showModal();
  } catch (err) {
    if (note) note.textContent = err.message;
  }
  button?.removeAttribute('aria-busy');
});

document.addEventListener('click', async (e) => {
  const line = e.target.closest('[data-line]');
  if (line) {
    e.preventDefault();
    const box = line.closest('.cart');
    box.classList.add('is-busy');
    try { await send('change', { id: line.dataset.line, quantity: Number(line.dataset.qty) }); }
    catch (err) { box.classList.remove('is-busy'); box.querySelector('[data-cart-error]').textContent = err.message; }
    return;
  }
  if (e.target.closest('[data-cart-open]') && !document.querySelector('[data-cart-page]')) { e.preventDefault(); panel().showModal(); }
  if (e.target.closest('[data-cart-close]') || e.target === panel()) panel().close();

  const step = e.target.closest('[data-step]');
  if (step) {
    const input = step.parentElement.querySelector('input');
    input.value = Math.max(1, (Number(input.value) || 1) + Number(step.dataset.step));
  }
});

// Parts that play once, when properly in view.
const seen = new IntersectionObserver((list) => {
  for (const e of list) if (e.isIntersecting) { e.target.classList.add('is-seen'); seen.unobserve(e.target); }
}, { threshold: 0.45 });
for (const el of document.querySelectorAll('[data-seen]')) seen.observe(el);

// Contents list for articles, built from their headings.
const toc = document.querySelector('.toc'), heads = toc ? [...document.querySelectorAll('[data-toc] h2')] : [];
if (heads.length > 2) {
  heads.forEach((h, i) => {
    h.id ||= `part-${i + 1}`;
    const a = Object.assign(document.createElement('a'), { href: `#${h.id}`, textContent: h.textContent });
    toc.append(a);
  });
  toc.hidden = false;
}

// The story film plays by itself, unless the visitor asked for less motion. It can always be paused.
const film = document.querySelector('[data-film]'), stopFilm = document.querySelector('[data-film-stop]');
if (film) {
  const label = () => { stopFilm.textContent = film.paused ? 'Play' : 'Pause'; };
  film.addEventListener('play', label);
  film.addEventListener('pause', label);
  stopFilm.addEventListener('click', () => (film.paused ? film.play() : film.pause()));
  stopFilm.hidden = false;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) label(); else film.play().catch(label);
}

// Spinning cans in the shop: each plays only while on screen, and one button stops them all.
const spins = document.querySelectorAll('[data-spin]'), stopSpins = document.querySelector('[data-spin-stop]');
if (spins.length) {
  let on = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const seenSpins = new Set();
  const run = () => { for (const v of spins) if (on && seenSpins.has(v)) v.play().catch(() => {}); else v.pause(); };
  const watch = new IntersectionObserver((list) => { for (const e of list) seenSpins[e.isIntersecting ? 'add' : 'delete'](e.target); run(); });
  for (const v of spins) watch.observe(v);
  if (stopSpins) {
    const label = () => { stopSpins.textContent = on ? 'Pause cans' : 'Spin cans'; };
    stopSpins.addEventListener('click', () => { on = !on; label(); run(); });
    stopSpins.hidden = false;
    label();
  }
}
document.querySelector('[data-sort]')?.addEventListener('change', (e) => e.target.form.submit());
