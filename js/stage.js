import {
  AdditiveBlending, Color, DirectionalLight, DoubleSide, Euler, Group, LinearSRGBColorSpace, Mesh,
  MeshBasicMaterial, NoToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion,
  RepeatWrapping, Scene, ShaderMaterial, SpotLight, SRGBColorSpace, Texture, Vector2, Vector3, WebGLRenderer,
} from '../vendor/three.min.js';
import { labelY, makeCan } from './can.js';

const TURN = Math.PI * 2;
const FRONT = -TURN * 0.045;          // turns the wordmark to face the camera
const N = 3;

// Scroll, in screens: the flip, then one stop per highlight.
const FLIP = 1.1, STOP = 0.9, FLOOD = 0.9;
// Where each highlight is printed. u runs round the can, v down it; w and h size the pool of light.
// The first four read left to right on the label, so the can turns one way; the table is the finale.
const STOPS = [
  { u: 0.125, v: 0.14, w: 0.036, h: 0.1, zoom: 2.05, table: 0, x: 0.34 },    // "Zero sugar"
  { u: 0.463, v: 0.158, w: 0.042, h: 0.062, zoom: 2.7, table: 0, x: 0.34 },  // No caffeine badge
  { u: 0.564, v: 0.158, w: 0.042, h: 0.062, zoom: 2.7, table: 0, x: 0.34 },  // Gut friendly badge
  { u: 0.663, v: 0.158, w: 0.042, h: 0.062, zoom: 2.7, table: 0, x: 0.34 },  // Low calories badge
  { u: 0.524, v: 0.497, w: 0.118, h: 0.19, zoom: 4.3, table: 1, x: 0.44 },  // Nutrition table
];
const REST = FLIP + STOPS.length * STOP + FLOOD + 0.5;   // screens scrolled when the stage starts to leave
const wrap = (d) => d - N * Math.round(d / N);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const outExpo = (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));

// Damped spring. zeta < 1 overshoots, which is what makes the lamp feel hung.
class Spring {
  constructor(k, zeta) { this.k = k; this.c = 2 * Math.sqrt(k) * zeta; this.x = 0; this.v = 0; }
  step(target, dt) {
    this.v += (this.k * (target - this.x) - this.c * this.v) * dt;
    this.x += this.v * dt;
  }
}

function studio(renderer) {
  // Softboxes the cans reflect. Tall strips give the crisp vertical highlights of real aluminium.
  const room = new Scene();
  const box = (w, h, x, y, z, power) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(1, 1, 1).multiplyScalar(power), side: DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  box(1.3, 9, -5, 0.5, 3.0, 8);
  box(0.6, 9, 5.4, 0.5, 1.9, 11);
  box(9, 5, 0, 8, 5.5, 3.6);          // front fill sits high, so it lights the paint without mirroring into the camera
  box(4, 3, 0, 7, -1, 5);
  box(9, 4, 0, -6, 4, 2);
  const pmrem = new PMREMGenerator(renderer);
  const map = pmrem.fromScene(room, 0.015).texture;
  pmrem.dispose();
  return map;
}

function backdrop() {
  return new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { uRes: { value: new Vector2(1, 1) }, uLamp: { value: 0 }, uX: { value: 0 }, uGlow: { value: new Color() }, uPour: { value: new Color() }, uLevel: { value: 0 }, uDrain: { value: 0 }, uTime: { value: 0 } },
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: `
      uniform vec2 uRes; uniform float uLamp, uX, uLevel, uDrain, uTime; uniform vec3 uGlow, uPour;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      // soda bubbles: one per cell, each column rising at its own pace
      float bubbles(vec2 q, float size){
        q *= size;
        float col = floor(q.x);
        q.y -= uTime * (.35 + .5 * hash(vec2(col, 3.)));
        vec2 cell = vec2(col, floor(q.y)), f = fract(q) - .5;
        float r = .04 + .11 * hash(cell + 7.);
        f -= (vec2(hash(cell), hash(cell + 2.)) - .5) * .6;
        float d = length(f), edge = 1.5 * size / uRes.y;
        return step(.62, hash(cell + 11.)) * (smoothstep(r + edge, r, d) * .35 + smoothstep(.022 + edge, .0, abs(d - r)) * .65);
      }
      void main(){
        vec2 uv = gl_FragCoord.xy / uRes, p = vec2((uv.x - .5) * uRes.x / uRes.y, uv.y);
        vec3 ink = vec3(.004,.043,.122), night = vec3(.008,.141,.318), blue = vec3(.035,.376,.678);
        float room = exp(-dot((p - vec2(uX * .5, .62)) * vec2(1., 1.25), (p - vec2(uX * .5, .62)) * vec2(1., 1.25)) * 3.2);
        vec3 c = mix(ink, night, room * uLamp);
        c += blue * .26 * uLamp * exp(-length((p - vec2(uX * .7, .8)) * vec2(1., 1.1)) * 4.2);
        vec2 f = (p - vec2(uX, -.06)) * vec2(1.15, 3.6);
        c += uGlow * uLamp * (.62 * exp(-dot(f, f) * 2.4) + .3 * exp(-dot(f, f) * 9.));
        if (uLevel > 0.) {
          // the flavour rises like soda being poured, calmest when full
          float slosh = sin(uLevel * 3.1416);
          float top = uLevel * 1.16 - .08 + slosh * (.030 * sin(p.x * 4.5 + uTime * 2.1) + .014 * sin(p.x * 11. - uTime * 3.3));
          float depth = top - uv.y, px = 1.5 / uRes.y;
          vec3 soda = uPour * (1.06 - .2 * dot(p - vec2(0., .55), p - vec2(0., .55)));
          soda += bubbles(p, 9.) * .13 + bubbles(p + 3.7, 17.) * .1;
          soda = mix(soda, vec3(1.), smoothstep(.022, .0, depth) * .6 * slosh);
          c = mix(c, soda, smoothstep(-px, px, depth));
          // leaving: the soda's lower edge lifts in a wave, showing the page colour (--ink) below
          float low = uDrain * (.05 + .03 * sin(p.x * 4. + uTime * 1.6) + .012 * sin(p.x * 10. - uTime * 2.4)) - px;
          c = mix(vec3(1., 11., 31.) / 255., c, smoothstep(-px, px, uv.y - low));
        }
        gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - .5) / 128., 1.);
      }`,
  }));
}

function texture(img, renderer) {
  const t = new Texture(img);
  t.flipY = false;                    // already flipped while decoding
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.needsUpdate = true;
  return t;
}

// The Relow logo is the lamp, one unit wide. Its letters stay pure white; the halo and the
// shafts of light come from the same artwork, so the gaps between letters show in the beam.
function makeLamp(art, renderer) {
  const lamp = new Group();
  const layer = (geometry, map, vertex, fragment, extra) => {
    const m = new Mesh(geometry, new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide,
      uniforms: { uMap: { value: texture(map, renderer) }, uOn: { value: 0 }, uTint: { value: new Color() } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec3 q = position; ${vertex} gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uOn; uniform vec3 uTint; varying vec2 vUv; void main(){ ${fragment} }`,
      ...extra,
    }));
    lamp.add(m);
    return m;
  };
  const glow = layer(new PlaneGeometry(2, 1), art.glow, '',
    'gl_FragColor = vec4(.36, .64, 1., texture2D(uMap, vUv).r * .8 * uOn);', { blending: AdditiveBlending });
  glow.position.z = -0.02;
  const logo = layer(new PlaneGeometry(1, 448 / 2000), art.logo, '',
    'gl_FragColor = vec4(1., 1., 1., texture2D(uMap, vUv).a);');
  logo.renderOrder = 3;
  // Hangs behind the cans, so it lights the air around them without hazing the label.
  const beam = layer(new PlaneGeometry(1.28, 2.7, 24, 24).translate(0, -1.35, 0), art.beam, 'q.x *= mix(1.75, 1., uv.y);', `
      float t = 1. - vUv.y;
      float a = texture2D(uMap, vUv).r * pow(1. - t, 1.6) * smoothstep(0., .03, t);
      gl_FragColor = vec4(mix(vec3(.55, .76, 1.), uTint, t * .55), a * .5 * uOn);`, { blending: AdditiveBlending });
  beam.position.z = -0.32;
  const spot = new SpotLight(0xf4f8ff, 0, 0, 0.5, 0.8, 1.2);
  spot.position.z = 0.4;
  spot.target.position.set(0, -1.6, 0);
  lamp.add(spot, spot.target);
  lamp.userData = { spot, lights: [glow, logo, beam].map((m) => m.material.uniforms) };
  return lamp;
}

// A flavour name as a texture, so the can can stand in front of it.
function makeWord(name, renderer) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const font = () => { g.font = '800 560px "Inter Tight", system-ui, sans-serif'; if ('letterSpacing' in g) g.letterSpacing = '-26px'; };
  font();
  c.width = Math.ceil(g.measureText(name).width) + 40; c.height = 760;
  font();
  g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
  g.fillText(name, 20, 580);
  const map = texture(c, renderer);
  map.flipY = true;
  const m = new Mesh(new PlaneGeometry(1, c.height / c.width), new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uMap: { value: map }, uShow: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D uMap; uniform float uShow; varying vec2 vUv; void main(){ gl_FragColor = vec4(1., 1., 1., texture2D(uMap, vUv).a * uShow); }',
  }));
  m.renderOrder = 1;
  m.visible = false;
  return m;
}

export function createStage(canvas, { images, art, still, names, pours, glows, onFocus, onUse, onStep }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = NoToneMapping;   // keeps label colours true; Neutral crushed white lettering in the shadow
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 60);
  const env = studio(renderer);

  const bg = backdrop();
  bg.frustumCulled = false;
  bg.renderOrder = -1;
  const lamp = makeLamp(art, renderer);
  // Always-on edge light from behind: all you see of a can in the shadow.
  const rimL = new DirectionalLight(0xbfd6ff), rimR = new DirectionalLight(0xbfd6ff);
  rimL.position.set(-5, 1, -6.5);
  rimR.position.set(5, 1.4, -6);
  scene.add(bg, lamp, rimL, rimR);

  const cans = images.map((img) => {
    const t = texture(img, renderer);
    t.colorSpace = SRGBColorSpace;
    t.wrapS = RepeatWrapping;
    renderer.initTexture(t);
    const can = makeCan(t, env);
    scene.add(can);
    return can;
  });
  const glow = glows.map((g) => new Color().setStyle(g, LinearSRGBColorSpace));
  const glowNow = glow[0].clone();
  const pour = pours.map((g) => new Color().setStyle(g, LinearSRGBColorSpace)), pourNow = pour[0].clone();
  const words = names.map((n) => makeWord(n, renderer));
  scene.add(...words);

  // ---- layout
  const view = { side: 2.1, top: 2, halfW: 3, halfH: 2.6, arm: 8 };
  let detail = 1;                     // lowered if the device can't keep up
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight, aspect = w / h;
    // At least 2x even on ordinary monitors, so edges stay clean; capped by total pixels.
    renderer.setPixelRatio(Math.min(clamp(devicePixelRatio, 2, 3), Math.sqrt(7e6 / (w * h))) * detail);
    renderer.setSize(w, h, false);
    camera.aspect = aspect;
    camera.position.set(0, -0.3, aspect < 0.8 ? 11.6 : 9.9);
    camera.updateProjectionMatrix();
    const narrow = aspect < 0.8;
    const halfH = view.halfH = camera.position.z * Math.tan(Math.PI / 12);
    view.halfW = halfH * aspect;
    view.side = clamp(view.halfW * 0.56, 1.12, 2.35);
    // Narrow screens hang the logo below the header, on a shorter arm so it stays in view when it swings.
    view.top = camera.position.y + halfH * (narrow ? 0.67 : 0.83);
    view.arm = narrow ? 4 : 11;
    view.narrow = narrow;
    view.logo = narrow ? Math.min(1.9, view.halfW * 1.12) : 2.1;
    renderer.getDrawingBufferSize(bg.material.uniforms.uRes.value);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // Where a can hangs, d steps round the ring from centre (d = 1 is right, -1 is left, 1.5 is behind).
  function hang(d, out) {
    const a = d * TURN / N;
    return out.set(Math.sin(a) / Math.sin(TURN / N) * view.side, Math.sin(a) * 0.2, (Math.cos(a) - 1) * 0.85);
  }

  // ---- state
  let focus = 0;                      // can the light is on
  let slot = 0, glideAt = Infinity;   // can heading for centre, and when it leaves
  let goal = 0, carry = false;        // ring position to settle at; carry: moved by a swipe, so the light stays put
  let drag = null, lean = 0, now = 0, start = Infinity;
  let events = [];
  const pos = new Spring(26, 0.95), aim = new Spring(46, 0.52);

  // in the hand
  let scroll = 0, step = -1;
  let spin = 0, spinV = 0;            // how far you have turned the can yourself
  const inHand = () => scroll > FLIP * 0.8;
  const flooded = () => step === STOPS.length;   // last scene: the cans can be swiped again

  function focusOn(i) {
    if (i === focus) return;
    focus = i;
    onFocus(i);
  }
  function pick(i, beat = flooded() ? 0 : 0.42) {
    focusOn(i);
    slot = i;
    carry = false;
    glideAt = still ? 0 : now + beat;
    onUse();
  }
  // Swipe: the cans slide along under the light. n is how many to move by.
  function swipe(from, n) {
    goal = from + n;
    slot = ((goal % N) + N) % N;
    carry = true;
    glideAt = Infinity;
    focusOn(slot);
    onUse();
  }
  // You move what you touch: the logo swings the light, anywhere else slides the cans.
  function onLight(e) {
    const r = canvas.getBoundingClientRect(), l = lampRect();
    return Math.abs(e.clientX - r.left - r.width / 2 - l.x) < l.w * 0.62 && e.clientY - r.top - r.height / 2 - l.y < l.w * 0.2;
  }
  const indexAt = (d) => ((Math.round(pos.x + d) % N) + N) % N;
  const reach = (e) => {
    const r = canvas.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width * 2 - 1) * view.halfW / view.side;
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || start === Infinity) return;
    if (scroll > 0.12 && !inHand()) return;
    drag = { x: e.clientX, moved: false, d: reach(e), hand: inHand() && !flooded(), light: !flooded() && onLight(e), from: Math.round(goal), at: pos.x, v: 0, t: e.timeStamp };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') lean = clamp(reach(e), -1, 1) * 0.05;
    if (!drag) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x) > 6) { drag.moved = true; canvas.classList.add('is-dragging'); }
    if (!drag.moved) return;
    if (drag.hand) {
      const turn = (e.clientX - drag.x) / canvas.clientHeight * 4.2;
      spin += turn; spinV = turn * 60;
      drag.x = e.clientX;
      return;
    }
    if (!drag.light) {
      const d = reach(e);
      drag.v = mix(drag.v, (drag.d - d) / Math.max(1, e.timeStamp - drag.t) * 1000, 0.6);
      drag.t = e.timeStamp;
      goal = clamp(goal + drag.d - d, drag.from - 1.2, drag.from + 1.2);
      drag.d = d;
      carry = true;
      glideAt = Infinity;
      focusOn(((Math.round(goal) % N) + N) % N);
      return;
    }
    drag.d = clamp(reach(e), -1.05, 1.05);
    glideAt = Infinity;
    focusOn(indexAt(drag.d));
  });
  function release(e) {
    if (!drag) return;
    const { moved, d, hand, light, from, v, t } = drag;
    drag = null;
    canvas.classList.remove('is-dragging');
    if (hand) return;
    if (moved && !light) {
      // a flick or a decent push goes to the next can, anything less settles back
      const speed = e.timeStamp - t < 80 ? v : 0, far = goal - from;
      return swipe(from, Math.abs(speed) > 0.9 ? Math.sign(speed) : Math.abs(far) > 0.3 ? Math.sign(far) : 0);
    }
    if (moved) pick(focus, 0.2);
    else if (e.type === 'pointerup' && Math.abs(d) > 0.45 && Math.abs(d) < 1.6 && !flooded()) pick(indexAt(Math.sign(d)));
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  // Two-finger sideways swipe on a trackpad. One can per swipe: momentum is ignored until it goes quiet.
  let pushed = 0, quietAt = 0, spent = false;
  canvas.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || start === Infinity || (scroll > 0.12 && !flooded())) return;
    e.preventDefault();
    if (e.timeStamp > quietAt) { pushed = 0; spent = false; }
    quietAt = e.timeStamp + 160;
    pushed += e.deltaX;
    if (!spent && Math.abs(pushed) > 40) { spent = true; swipe(Math.round(goal), Math.sign(pushed)); }
  }, { passive: false });
  canvas.addEventListener('pointerleave', () => { lean = 0; });

  // ---- frame
  const target = new Vector3(), pivot = new Vector3(), dir = new Vector3(), down = new Vector3(0, -1, 0), p = new Vector3(), q = new Vector3();
  const euler = new Euler(), held = new Quaternion(), tumble = new Quaternion(), X = new Vector3(1, 0, 0);

  // Moves the picked can from where it hangs into your hand, then turns it to each highlight.
  // Where a can stands in the flood: upright in the middle, neighbours waiting off screen.
  function stand(d, out) {
    const dist = view.narrow ? (canvas.clientHeight < 720 ? 14 : 12) : 7.3, tall = dist * Math.tan(Math.PI / 12);
    return out.set(d * (tall * camera.aspect + 1.2), camera.position.y + tall * (view.narrow ? (canvas.clientHeight < 720 ? 0.28 : 0.2) : -0.05) + (still ? 0 : Math.sin(now * 0.9) * 0.025), camera.position.z - dist);
  }
  const standTurn = (d) => d * TURN + (still ? 0 : Math.sin(now * 0.6) * 0.16);

  function hold(can, flip, k, dt, flood, d) {
    const i = Math.min(STOPS.length - 1, Math.floor(k)), a = STOPS[i], b = STOPS[Math.min(STOPS.length - 1, i + 1)];
    const t = still ? 0 : smooth(0.6, 1, k - i);
    const at = (key) => mix(a[key], b[key], t);
    const zoom = Math.min(at('zoom'), view.halfW * (view.narrow ? 1.5 : 0.64) * mix(1, view.narrow ? 1.2 : 1.6, at('table')));
    const dist = camera.position.z / zoom, tall = dist * Math.tan(Math.PI / 12);

    // Scrolling on puts the can back to the highlight; until then it stays how you left it.
    if (!drag?.hand) { spin += spinV * dt; spinV *= Math.exp(-dt * 2.6); }
    if (settle) { spin -= TURN * Math.round(spin / TURN); spin *= Math.exp(-dt * 7); spinV = 0; }

    const sway = still ? 0 : flip;
    const tiltZ = 0.1 + Math.sin(now * 0.7) * 0.012 * sway;
    euler.set(0.1 + Math.sin(now * 0.9) * 0.015 * sway, -TURN * mix(at('u'), 1.045, flood) + spin * (1 - flood) + standTurn(d) * flood + lean * 2.4 * sway, tiltZ, 'XZY');
    held.setFromEuler(euler);
    // the highlight, not the can's middle, is what sits at the reading point
    const y = labelY(at('v')) * can.scale.y;
    p.set((view.narrow ? 0 : at('x')) * tall * camera.aspect + Math.sin(tiltZ) * y, camera.position.y + tall * (view.narrow ? mix(0.3, 0.5, at('table')) : 0.26) - y, camera.position.z - dist - 0.5);
    if (flood) p.lerp(stand(d, q), flood);
    can.position.lerp(p, flip);
    if (!still) can.position.y -= Math.sin(flip * Math.PI) * 0.35;
    can.quaternion.slerp(held, flip);
    if (!still) can.quaternion.premultiply(tumble.setFromAxisAngle(X, flip * TURN));

    const { uAt, uSize, uFocus } = can.userData.spot;
    uAt.value.set(at('u'), at('v'));
    uSize.value.set(at('w'), at('h'));
    uFocus.value = smooth(0.96, 1, flip) * (1 - Math.sin(t * Math.PI) * 0.8) * (1 - Math.min(1, Math.abs(spin) * 1.6)) * (1 - flood);
  }
  let settle = false;
  function frame(dt) {
    const t = still ? 99 : now - start;
    const on = smooth(0, 1.1, t), tilt = smooth(0.7, 1.9, t), shelf = outExpo(clamp(t / 1.6, 0, 1));
    while (events.length && t >= events[0][0]) events.shift()[1]();

    const to = window.scrollY / canvas.clientHeight, before = scroll;
    scroll = still ? to : mix(scroll, to, 1 - Math.exp(-dt * 9));
    settle = !drag?.hand && (settle ? Math.abs(spin) > 0.002 : Math.abs(scroll - before) > 0.002);
    const flip = still ? Number(scroll > FLIP / 2) : smooth(0.04, FLIP, scroll);
    const k = clamp((scroll - FLIP) / STOP, 0, STOPS.length - 0.001);
    const pouring = (scroll - FLIP - STOPS.length * STOP) / FLOOD;
    const flood = still ? Number(pouring > 0.4) : smooth(0, 1, pouring);
    const nowStep = flip < 0.3 ? -1 : flip < 0.93 ? -0.5 : flood > 0.85 ? STOPS.length : flood > 0.06 ? STOPS.length - 0.5 : Math.min(STOPS.length - 1, Math.floor(k + 0.2));
    if (nowStep !== step) { step = nowStep; onStep(step); }

    const sliding = drag?.moved && !drag.hand && !drag.light;
    if (now >= glideAt) { goal = pos.x + wrap(slot - pos.x); glideAt = Infinity; }
    const aiming = drag?.moved && drag.light && !drag.hand;
    const want = aiming ? drag.d : (carry ? 0 : wrap(focus - pos.x)) + lean * tilt * (1 - flip);
    if (still) { pos.x = goal; aim.x = aiming ? drag.d : 0; }
    else for (let i = 0; i < 4; i++) { if (sliding) { pos.v = (goal - pos.x) * 22; pos.x += pos.v * dt / 4; } else pos.step(goal, dt / 4); aim.step(want, dt / 4); }

    // lamp hangs on the line from a fixed pivot to whatever it is aimed at
    hang(clamp(aim.x, -1.25, 1.25) * (1 - flood), target);
    // once the can is in your hand the logo shrinks up out of the way, still lit
    const top = mix(view.top, camera.position.y + view.halfH * (view.narrow ? 0.76 : 0.88), flip);
    lamp.scale.setScalar(view.logo * mix(1, view.narrow ? 0.5 : 0.42, flip));
    pivot.set(0, top + view.arm, -1.1);
    dir.copy(target).sub(pivot).normalize();
    lamp.position.copy(pivot).addScaledVector(dir, view.arm);
    // for the nutrition table the can fills the right side, so the light slides over to the words
    if (!view.narrow) lamp.position.x -= view.halfW * 0.47 * (1 - flood) * (still ? Number(step === STOPS.length - 1) : smooth(STOPS.length - 1.4, STOPS.length - 1, k));
    lamp.quaternion.setFromUnitVectors(down, dir);
    const L = lamp.userData;
    L.spot.intensity = 9 * on;
    rimL.intensity = 3 * on;
    rimR.intensity = 4.2 * on;
    glowNow.lerp(glow[focus], still ? 1 : 1 - Math.exp(-dt * 5));
    pourNow.lerp(pour[focus], still ? 1 : 1 - Math.exp(-dt * 6));
    for (const u of L.lights) { u.uOn.value = on * (1 - flood); u.uTint.value.copy(glowNow); }

    cans.forEach((can, i) => {
      const d = wrap(i - pos.x), side = Math.sin(d * TURN / N);
      hang(d, p);
      p.x *= 1 + (1 - shelf) * 0.3 * Math.min(1, Math.abs(d));
      if (!still) p.y += Math.sin(now * 0.9 + i * 2.1) * 0.03 * tilt;
      can.position.copy(p);
      const lit = smooth(0.75, 0.1, Math.abs(wrap(d - aim.x))) * smooth(1.3, 1.05, Math.abs(d)) * on;
      // the lid would mirror the softbox straight at you mid-flip, so the metal is toned down there
      can.userData.light(0.02 * on + mix(lit * mix(0.84, 1, flip), 1.05, flood), 1 - 0.5 * Math.sin(flip * Math.PI));
      // one slot of travel is one full turn, so every pick shows the whole label
      can.rotation.set(0.1 * tilt - 0.14 * Math.abs(side), FRONT - side * 0.5 - 0.12 * tilt - pos.x * TURN, (0.13 - side * 0.3 * Math.abs(side)) * tilt, 'XYZ');
      can.visible = i === slot || (shelf > 0 && flip < 0.95) || flood > 0.6;
      can.userData.spot.uFocus.value = 0;
      if (i === slot) hold(can, flip, k, dt, flood, d);
      else if (flood > 0.6) {
        can.position.copy(stand(d, q));
        can.rotation.set(0.1, -TURN * 1.045 + standTurn(d), 0.1, 'XZY');
      } else can.position.x *= 1 + flip * 1.8;

      // the name moves with its can, a little slower, so it reads as further away
      const word = words[i];
      word.visible = flood > 0.3 && Math.abs(d) < 1;
      if (word.visible) {
        stand(d, word.position);
        const back = 1.5, wide = (camera.position.z - word.position.z + back) * Math.tan(Math.PI / 12) * camera.aspect * 2;
        word.scale.setScalar(Math.min(wide * 0.92, 5.4 * names[i].length / 5 * 1.25));
        word.position.x *= 0.8;
        word.position.y += (view.narrow ? 0 : 0.85) - (1 - flood) * 1.6;
        word.position.z -= back;
        word.material.uniforms.uShow.value = smooth(0.45, 0.95, flood) * (1 - smooth(0.12, 0.5, Math.abs(d)));
      }
    });

    bg.material.uniforms.uLevel.value = flood;
    bg.material.uniforms.uDrain.value = smooth(REST, REST + 0.5, scroll) * (view.narrow ? 0.6 : 1);
    bg.material.uniforms.uTime.value = still ? 0 : now;
    bg.material.uniforms.uPour.value.copy(pourNow);
    bg.material.uniforms.uLamp.value = on;
    bg.material.uniforms.uX.value = target.x / view.halfW * camera.aspect / 2;
    bg.material.uniforms.uGlow.value.copy(glowNow);
    renderer.render(scene, camera);
  }

  let last = performance.now(), slow = 0, frames = 0;
  renderer.setAnimationLoop((ms) => {
    const dt = Math.min(0.05, (ms - last) / 1000);
    // Too slow for a steady second? Trade a little resolution for smooth motion.
    if (ms - last < 100) { slow += ms - last; if (++frames === 60) { if (slow > 1500 && detail > 0.5) { detail *= 0.8; resize(); } slow = frames = 0; } }
    last = ms; now += dt;
    if (canvas.getBoundingClientRect().bottom > 0) frame(dt);   // nothing to draw once it has scrolled away
  });

  // Where the logo sits on screen, from the middle of the canvas.
  function lampRect() {
    const c = lamp.position.clone().project(camera), k = canvas.clientHeight / 2;
    const depth = camera.position.z - lamp.position.z;
    return { x: c.x * canvas.clientWidth / 2, y: -c.y * k, w: lamp.scale.x / (depth * Math.tan(Math.PI / 12)) * k };
  }

  // Draw everything once, unseen, behind the loader. Otherwise each label reaches the graphics card
  // the first time its can appears, and the page stutters right then.
  frame(0);
  const hidden = [];
  scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  renderer.render(scene, camera);
  for (const o of hidden) o.visible = false;

  return {
    pick,
    lampRect() { frame(0); return lampRect(); },   // the loading logo travels here
    enter({ named, ready }) { start = now; events = [[0.5, named], [1.6, ready]]; },
  };
}
