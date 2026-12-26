// One can on a see-through background, for the product page. Drag to turn it.
import { Group, NoToneMapping, PerspectiveCamera, RepeatWrapping, Scene, SRGBColorSpace, Texture, WebGLRenderer } from './three.min.js';
import { makeCan, studio } from './can.js';

const FRONT = -Math.PI * 2 * 0.045;   // turns the wordmark to face the camera

export async function viewCan(canvas, flavour) {
  const size = innerWidth < 760 ? '-sm' : '';
  const res = await fetch(new URL(`label-${flavour}${size}.webp`, import.meta.url));
  if (!res.ok) throw new Error(`label ${flavour}: ${res.status}`);
  const art = await createImageBitmap(await res.blob(), { imageOrientation: 'flipY' });

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = NoToneMapping;
  const label = new Texture(art);
  label.flipY = false;
  label.colorSpace = SRGBColorSpace;
  label.wrapS = RepeatWrapping;
  label.anisotropy = renderer.capabilities.getMaxAnisotropy();
  label.needsUpdate = true;

  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, 0.1, 30), can = makeCan(label, studio(renderer));
  const tilt = new Group();
  tilt.add(can);
  tilt.rotation.z = -0.1;
  scene.add(tilt);
  camera.position.z = 7.1;
  can.userData.light(1);

  let turn = 0, speed = 0, from = null, queued = 0, last = 0;
  const draw = (t) => {
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    last = t;
    queued = 0;
    if (from === null) { turn += speed * dt; speed *= Math.exp(-3 * dt); }
    can.rotation.y = FRONT + turn;
    renderer.render(scene, camera);
    if (from === null && Math.abs(speed) > 0.02) ask();
  };
  const ask = () => { queued ||= requestAnimationFrame(draw); };   // draws only when something moved
  new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(3, Math.max(2, devicePixelRatio)));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    ask();
  }).observe(canvas);

  canvas.addEventListener('pointerdown', (e) => { from = { x: e.clientX, t: e.timeStamp }; speed = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!from) return;
    const d = (e.clientX - from.x) / canvas.clientHeight * 4.2;
    turn += d;
    speed = d / Math.max(0.008, (e.timeStamp - from.t) / 1000);
    from = { x: e.clientX, t: e.timeStamp };
    ask();
  });
  const drop = () => { from = null; speed = Math.max(-9, Math.min(9, speed)); ask(); };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);
}
