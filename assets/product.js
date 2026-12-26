// Product page: the can you can turn, and the case that shows the flavour you picked.
const canvas = document.querySelector('[data-can]'), crate = document.querySelector('[data-crate]');

if (canvas) {
  // The picture is already there; 3D takes over once it has loaded, or never does if the phone cannot.
  import('./viewer.js').then(({ viewCan }) => viewCan(canvas, canvas.dataset.can)).then(() => {
    canvas.parentElement.classList.add('is-3d');
    canvas.parentElement.querySelector('.buyer__hint').hidden = false;
  }).catch(() => canvas.remove());
}
if (crate) {
  document.querySelector('.buyer__form').addEventListener('change', (e) => { if (e.target.dataset.title) crate.dataset.crate = e.target.dataset.title; });
}
