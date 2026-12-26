// Make your own pack: cans drop into the box in the order you pick them.
const form = document.getElementById('builder'), go = document.getElementById('builder-go');
const carton = document.querySelector('.carton'), slots = [...carton.querySelectorAll('i')];
const picks = [];
const size = () => Number(form.querySelector('[name=id]:checked').dataset.cans);
const art = (f) => new URL(`can-${f.toLowerCase()}.webp`, import.meta.url).href;

function show() {
  const n = size(), left = n - picks.length;
  carton.dataset.size = n;
  slots.forEach((slot, i) => {
    const f = picks[i] || '';
    if (slot.dataset.flavour === f) return;
    slot.dataset.flavour = f;
    slot.style.backgroundImage = f && `url("${art(f)}")`;
  });
  for (const input of form.querySelectorAll('[name^=properties]')) {
    const f = input.name.slice(11, -1);
    input.value = picks.filter((p) => p === f).length;
    form.querySelector(`[data-take="${f}"]`).disabled = input.value === '0';
    form.querySelector(`[data-put="${f}"]`).disabled = !left;
  }
  go.disabled = left > 0;
  go.textContent = left ? `Add ${left} ${picks.length ? 'more ' : ''}can${left > 1 ? 's' : ''} to fill the box` : 'Add to cart';
  document.getElementById('builder-status').textContent = left ? `${picks.length} of ${n} cans` : 'The box is full';
}

form.addEventListener('click', (e) => {
  const put = e.target.closest('[data-put]'), take = e.target.closest('[data-take]');
  if (put && picks.length < size()) picks.push(put.dataset.put);
  else if (take) picks.splice(picks.lastIndexOf(take.dataset.take), 1);
  else return;
  show();
});
form.addEventListener('change', () => { picks.length = Math.min(picks.length, size()); show(); });
show();
