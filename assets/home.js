import { createStage } from './stage.js';

const FLAVOURS = [
  { id: 'lemon', name: 'Lemon', note: 'Zesty, light and refreshing', glow: '#369950', kcal: '10.1', cfu: '1.2', pour: '#3faa58' },
  { id: 'orange', name: 'Orange', note: 'Tangy, light and refreshing', glow: '#e66731', kcal: '10.9', cfu: '1.1', pour: '#f38337' },
  { id: 'mango', name: 'Mango', note: 'Tropical, light and refreshing', glow: '#f19629', kcal: '8.4', cfu: '1.05', pour: '#fbb52c' },
];
// Read off each can's label. Rows that are zero on all three stay as written in the page.
const NUTRITION = {
  lemon: { 0: ['4.04', '10.10', '0.51'], 1: ['0.00', '0.00', '0.00'], 2: ['1.01', '2.53', '–'], 8: ['4.63', '11.58', '0.58'], 9: ['–', '1.20', '–'] },
  orange: { 0: ['4.36', '10.90', '0.55'], 1: ['0.00', '1.00', '0.00'], 2: ['1.09', '2.73', '–'], 8: ['9.46', '23.65', '1.18'], 9: ['–', '1.10', '–'] },
  mango: { 0: ['3.36', '8.40', '0.42'], 1: ['0.00', '0.00', '0.00'], 2: ['0.00', '0.00', '–'], 8: ['5.74', '14.35', '0.72'], 9: ['–', '1.05', '–'] },
};
const STORE = JSON.parse(document.getElementById('flavours').textContent);   // products, prices and stock from Shopify
const file = (name) => new URL(name, import.meta.url).href;   // our images sit beside this script
const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const logo = document.querySelector('.logo');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function show(i) {
  const f = FLAVOURS[i];
  $('flavour').textContent = f.name;
  $('note').textContent = `${f.note}. ${STORE[i].from}`;
  $('hero-go').textContent = `Shop ${f.name}`;
  $('hero-go').href = STORE[i].url;
  for (const [row, cells] of Object.entries(NUTRITION[f.id])) cells.forEach((v, c) => { $('nutrition').rows[row].cells[c + 1].textContent = v; });
  $('kcal').textContent = f.kcal;
  $('cfu').textContent = f.cfu;
  $('shop').textContent = `Shop ${f.name}`;
  $('shop').href = STORE[i].url;
  for (const el of document.querySelectorAll(`.picker [value=${f.id}]`)) el.checked = true;
  root.style.setProperty('--pour', f.pour);
  showPack();
  if (!$('still').hidden) $('still').src = file(`still-${f.id}.webp`);
  root.style.setProperty('--glow', f.glow);
}

// A dropped connection gets two more tries before we give up on 3D.
async function get(url, tries = 3) {
  try { return await fetch(url); } catch (err) {
    if (tries < 2) throw err;
    await wait(300);
    return get(url, tries - 1);
  }
}

// Which flavour and pack the button adds.
function showPack() {
  const i = FLAVOURS.findIndex((x) => $('buy').querySelector(`[value=${x.id}]`).checked);
  const pack = STORE[i].variants[$('buy').querySelector('[name=pack]:checked').value];
  $('buy-id').value = pack.id;
  $('buy-go').disabled = !pack.available;
  $('buy-go').textContent = pack.available ? `Add ${pack.cans} ${FLAVOURS[i].name} to cart` : `${FLAVOURS[i].name} is sold out`;
}

// Download the artwork, reporting real bytes received.
async function loadImages(names, onProgress) {
  const got = names.map(() => 0), size = names.map(() => 0);
  return Promise.all(names.map(async (name, i) => {
    const res = await get(file(`${name}.webp`));
    if (!res.ok) throw new Error(`${name}.webp: ${res.status}`);
    size[i] = Number(res.headers.get('content-length')) || 300000;
    const chunks = [], reader = res.body.getReader();
    for (let r; !(r = await reader.read()).done;) {
      chunks.push(r.value);
      got[i] += r.value.length;
      onProgress(Math.min(1, got.reduce((a, b) => a + b) / size.reduce((a, b) => a + b)));
    }
    return createImageBitmap(new Blob(chunks), { imageOrientation: 'flipY' });
  }));
}

// The counter eases towards real progress, so a cached load still reads as one sweep.
function runLoader() {
  let real = 0, shown = 0, done;
  const finished = new Promise((r) => { done = r; });
  let last = performance.now();
  const tick = () => {
    const t = performance.now();
    shown = still ? real : Math.min(real, shown + (t - last) / 700);
    last = t;
    logo.style.setProperty('--p', shown);
    $('count').textContent = `${Math.round(shown * 100)}%`;
    shown < 1 ? requestAnimationFrame(tick) : done();
  };
  tick();
  return { set: (v) => { real = v; }, finished };
}

function showStills() {
  $('stage').remove();
  $('hint').remove();
  root.classList.add('flat');
  $('still').hidden = false;
  show(FLAVOURS.findIndex((f) => $('picker').querySelector(':checked').value === f.id));
  root.classList.remove('loading');
  root.classList.add('named', 'ready');
}

// Phones skip the three middle facts. They are all in "Why Relow?" or the nutrition table.
const quick = matchMedia('(max-aspect-ratio: 4/5)').matches;
const facts = [...document.querySelectorAll('.fact')].filter((el, i) => !quick || i === 0 || i === 4);
const hints = { hero: $('hint').textContent, hand: 'Drag to turn the can' };
history.scrollRestoration = 'manual';   // the entrance always starts at the top
scrollTo(0, 0);

// Once the 3D stage has left the top of the screen, the header turns solid.
new IntersectionObserver(([e]) => root.classList.toggle('closing', !e.isIntersecting), { rootMargin: '-1px 0px -92% 0px' }).observe(document.querySelector('.reel'));

// "Which one first?" goes back up to the packs with that flavour chosen.
$('finale').addEventListener('click', (e) => {
  const id = e.target.dataset.flavour;
  if (!id) return;
  e.preventDefault();
  $('buy').querySelector(`[value=${id}]`).click();
  const reel = document.querySelector('.reel');
  const top = stage ? reel.offsetHeight - innerHeight : $('buy').offsetTop;
  scrollTo({ top, behavior: still ? 'auto' : 'smooth' });
});

const loader = runLoader();
let stage;
$('hero').addEventListener('change', (e) => {
  if (e.target.name === 'pack') return showPack();
  const i = FLAVOURS.findIndex((f) => f.id === e.target.value);
  stage ? stage.pick(i) : show(i);
});
show(0);

try {
  const size = innerWidth < 760 ? '-sm' : '';
  const files = [...FLAVOURS.map((f) => `label-${f.id}${size}`), 'logo-white', 'logo-glow', 'logo-beam'];
  const [lemon, orange, mango, logoArt, glow, beam] = await loadImages(files, loader.set);
  // the big names are drawn once, so their font has to be here first
  await Promise.race([document.fonts.load('800 100px "Inter Tight"'), wait(1500)]);
  stage = createStage($('stage'), {
    images: [lemon, orange, mango], art: { logo: logoArt, glow, beam }, still, quick,
    names: FLAVOURS.map((f) => f.name),
    pours: FLAVOURS.map((f) => f.pour),
    glows: FLAVOURS.map((f) => f.glow),
    onFocus: show,
    onUse: () => { hints.hero = 'Scroll to pick it up'; if (!root.classList.contains('in-hand')) $('hint').textContent = hints.hero; },
    onStep(step) {
      root.classList.toggle('in-hand', step > -1);
      root.classList.toggle('held', step >= 0 && step < facts.length - 0.5);
      root.classList.toggle('rising', step > facts.length - 1);
      root.classList.toggle('flooded', step === facts.length);
      root.classList.toggle('at-table', step === facts.length - 1);
      if (step === -1 || step >= 0) $('hint').textContent = step < 0 ? hints.hero : step === facts.length ? 'Swipe for another flavour' : hints.hand;
      facts.forEach((el, i) => el.classList.toggle('is-on', i === step));
    },
  });
  document.querySelector('.reel').style.height = `${stage.screens * 100}svh`;
  loader.set(1);
  await loader.finished;
  $('count').remove();
  // The loading logo flies up and becomes the lamp.
  const to = stage.lampRect();
  logo.style.transform = `translate(calc(-50% + ${to.x}px), calc(-50% + ${to.y}px)) scale(${to.w / logo.offsetWidth})`;
  await wait(still ? 0 : 950);
  root.classList.remove('loading');
  stage.enter({ named: () => root.classList.add('named'), ready: () => root.classList.add('ready') });
} catch (err) {
  console.error('3D stage unavailable, showing stills.', err);
  stage = null;
  loader.set(1);
  showStills();
}
