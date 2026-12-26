import {
  BufferAttribute, Color, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, Path, PlaneGeometry, PMREMGenerator, Scene, Shape, Vector2,
} from './three.min.js';

// Outline measured from Relow's turntable: radius 1, height 5.23, t = 0 at the top.
export const H = 5.23;
const at = ([t, r]) => new Vector2(r, H * (0.5 - t));
const PAINT_TOP = 0.026, PAINT_END = 0.966;
// Height on the can (model units) of a point v down the label, 0 = top.
export const labelY = (v) => H * (0.5 - PAINT_TOP - v * (PAINT_END - PAINT_TOP));

const body = [
  [0.966, 0.925], [0.963, 0.942], [0.96, 0.955], [0.955, 0.975], [0.95, 0.988], [0.943, 0.996], [0.935, 1], [0.92, 1],
  [0.5, 1], [0.1, 1], [0.086, 1], [0.08, 0.997], [0.074, 0.99], [0.066, 0.975], [0.058, 0.955], [0.052, 0.94], [0.046, 0.933], [0.036, 0.932], [0.026, 0.935],
].map(at);
const base = [
  [0.945, 0], [0.947, 0.25], [0.955, 0.45], [0.97, 0.6], [0.985, 0.68], [0.996, 0.71], [1, 0.735], [0.999, 0.76], [0.992, 0.8], [0.98, 0.875], [0.972, 0.912], [0.966, 0.925],
].map(at);
const lid = [
  [0.026, 0.935], [0.022, 0.95], [0.012, 0.955], [0.004, 0.945], [0, 0.92], [0, 0.9], [0.004, 0.88], [0.02, 0.865], [0.05, 0.845], [0.058, 0.825], [0.056, 0.8], [0.04, 0.785], [0.036, 0.765], [0.036, 0.4], [0.036, 0.001],
].map(at);

function bodyGeometry() {
  const g = new LatheGeometry(body, 128);
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const t = 0.5 - p.getY(i) / H;
    uv[i * 2] = g.attributes.uv.getX(i);
    uv[i * 2 + 1] = 1 - (t - PAINT_TOP) / (PAINT_END - PAINT_TOP);
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  return g;
}

function tabGeometry() {
  const s = new Shape();
  s.absellipse(0, 0, 0.2, 0.36, 0, Math.PI * 2);
  const hole = new Path();
  hole.absellipse(0, 0.14, 0.11, 0.13, 0, Math.PI * 2);
  s.holes.push(hole);
  return new ExtrudeGeometry(s, { depth: 0.025, bevelSize: 0.02, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 24 });
}

const geo = { body: bodyGeometry(), base: new LatheGeometry(base, 96), lid: new LatheGeometry(lid, 96), tab: tabGeometry() };

export function makeCan(label, envMap) {
  const paint = new MeshPhysicalMaterial({ map: label, envMap, metalness: 0, roughness: 0.42, specularIntensity: 0.45, clearcoat: 0.42, clearcoatRoughness: 0.14 });
  // A pool of light on one part of the label: everything outside it falls into shade.
  const spot = { uAt: { value: new Vector2() }, uSize: { value: new Vector2(1, 1) }, uFocus: { value: 0 } };
  paint.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, spot);
    shader.fragmentShader = 'uniform vec2 uAt, uSize; uniform float uFocus;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec2 off = vec2(vMapUv.x, 1. - vMapUv.y) - uAt;
      off.x -= floor(off.x + .5);
      outgoingLight *= 1. - .34 * uFocus * smoothstep(.85, 1.5, length(off / uSize));
      #include <opaque_fragment>`);
  };
  const metal = new MeshStandardMaterial({ color: 0xd3d7dc, envMap, metalness: 1, roughness: 0.27 });
  const can = new Group();
  can.add(new Mesh(geo.body, paint), new Mesh(geo.base, metal), new Mesh(geo.lid, metal));
  const tab = new Mesh(geo.tab, metal);
  tab.rotation.x = -Math.PI / 2;
  tab.position.y = H * (0.5 - 0.036) + 0.03;
  can.add(tab);
  can.scale.setScalar(0.5);
  can.userData.light = (v, shine = 1) => { paint.envMapIntensity = v; metal.envMapIntensity = v * shine; };
  can.userData.spot = spot;
  return can;
}

export function studio(renderer) {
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
