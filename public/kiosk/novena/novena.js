import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MENU } from './menu.js';
import { bagelFactory, canvasTex, rng } from './interior.js';
import { drawBoard, BOARD, NOVENA } from './novena-menu.js';
import { LETTERS, NEON, PICKUP } from './novena-data.js';

/* ------------------------------------------------------------------ *
 * TMBH Novena. Modelled in code (no GLB) on the Punggol kiosk's
 * measurements, so the two outlets sit side by side at the same scale:
 * walls, plinth, bench, counter height, roof height and lettering span
 * were all read off the Punggol model. Front is +z, glass side is +x.
 * ------------------------------------------------------------------ */
const D = {
  x0: -1.94, x1: 1.19, z0: -1.80, z1: 1.60,            // walls
  plinth: { x0: -2, x1: 1.49, z0: -1.86, z1: 1.80, h: 0.53 },
  bench: { x0: 1.49, x1: 2.0, z0: -0.62, z1: 0.65, h: 0.58 },
  counter: 2.10, fascia: 3.47, slab: 3.98, roof: 4.25,
  pillarX: -1.2,                                         // glass pillar bay: x0 → pillarX on the front
  pillarZ: 1.02,                                         // and z1 → pillarZ on the left
  brickZ: -1.36, glassZ: 0.55,                           // right side, back to front: brick, glass, open collection counter
  letters: { x: 1.02, z0: 1.25, w: 3.0, depth: 0.07 },
};
const VIEWS = {
  home:  { pos: [12.5, 9.2, 12.5], target: [0, 2.2, 0] },
  menu:  { pos: [0.6, 3.5, 7.4],   target: [0, 3.15, 1.6] },
  order: { pos: [2.6, 3.9, 6.2],   target: [0.2, 2.35, 1.1] },
  about: { pos: [-5.2, 3.6, 7.2],  target: [-1.3, 2.4, 1.2] },
};

/* ---------------- Renderer / scene ---------------- */
const EMBED = window.self !== window.top || new URLSearchParams(location.search).has('embed');
if (EMBED) document.body.classList.add('embed');
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: EMBED });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = EMBED ? null : new THREE.Color('#efeae0');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.6;
const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.1, 200);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.06, enablePan: false, minDistance: 4, maxDistance: 26, minPolarAngle: 0.35, maxPolarAngle: 1.45, enabled: false });
if (EMBED) canvas.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) e.stopImmediatePropagation(); }, { capture: true });

scene.add(new THREE.HemisphereLight('#fff6e8', '#b9b2a6', 0.9));
const sun = new THREE.DirectionalLight('#fff1dc', 1.5);
sun.position.set(-6, 12, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = sun.shadow.camera.bottom = -7;
sun.shadow.camera.right = sun.shadow.camera.top = 7;
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
scene.add(sun);
const ground = new THREE.Mesh(new THREE.CircleGeometry(16, 64).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.16 }));
ground.receiveShadow = true; scene.add(ground);
const world = new THREE.Group(); scene.add(world);
const hotspots = [];

/* ---------------- Loading ---------------- */
const manager = new THREE.LoadingManager();
const pctEl = document.getElementById('pct'), barEl = document.getElementById('bar'), startBtn = document.getElementById('start');
manager.onProgress = (_u, l, t) => { const p = Math.round((l / t) * 100); pctEl.textContent = p; barEl.style.width = p + '%'; };
manager.onLoad = () => {
  pctEl.textContent = 100; barEl.style.width = '100%'; startBtn.disabled = false;
  if (EMBED) setTimeout(() => startBtn.click(), 50);
};
const texLoader = new THREE.TextureLoader(manager);
const loadTex = (url) => { const t = texLoader.load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const A = 'assets/novena/';

/* ---------------- Helpers ---------------- */
const std = (o) => new THREE.MeshStandardMaterial(o);
const put = (m, x, y, z, parent = world) => { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
// box from its min/max corners, UVs in metres so textures keep one scale everywhere
function slab(x0, x1, y0, y1, z0, z1, mat, parent = world) {
  const w = x1 - x0, h = y1 - y0, d = z1 - z0, g = new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + (x0 + x1) / 2, y = p.getY(i) + (y0 + y1) / 2, z = p.getZ(i) + (z0 + z1) / 2;
    if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, z, y); else if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, x, z); else uv.setXY(i, x, y);
  }
  return put(new THREE.Mesh(g, mat), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, parent);
}
const cyl = (r0, r1, h, mat, seg = 28, open = false) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg, 1, open), mat);
// canvas texture that repaints once the web fonts are in
function sign(w, h, draw) {
  const t = canvasTex(THREE, w, h, draw);
  document.fonts?.ready.then(() => { draw(t.image.getContext('2d'), w, h); t.needsUpdate = true; });
  return t;
}
function decal(tex, w, h, x, y, z, ry = 0, extra = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: tex, roughness: 0.75, side: THREE.DoubleSide, ...extra }));
  m.rotation.y = ry; m.position.set(x, y, z); m.receiveShadow = true; world.add(m); return m;
}
// glass tube following a hand-drawn stroke
function tube(pts, r, mat, { closed = false, sharp = false } = {}) {
  const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2] || 0));
  let curve;
  if (sharp) { curve = new THREE.CurvePath(); for (let i = 1; i < v.length; i++) curve.add(new THREE.LineCurve3(v[i - 1], v[i])); }
  else curve = v.length === 2 ? new THREE.LineCurve3(v[0], v[1]) : new THREE.CatmullRomCurve3(v, closed, 'centripetal');
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(6, pts.length * 9), r, 10, closed), mat));
  for (const p of sharp ? v : [v[0], v[v.length - 1]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat); b.position.copy(p); g.add(b); }
  return g;
}

/* ---------------- Materials ---------------- */
const concreteTex = canvasTex(THREE, 1024, 1024, (g, w, h) => {
  const r = rng(77);
  g.fillStyle = '#8c8984'; g.fillRect(0, 0, w, h);
  const blot = (x, y, R, c) => { const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2); };
  for (let i = 0; i < 520; i++) {
    const R = 14 + r() * 80, x = r() * w, y = r() * h, c = r() > 0.5 ? `rgba(255,252,244,${0.02 + r() * 0.035})` : `rgba(60,58,54,${0.02 + r() * 0.035})`;
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) if (x + ox > -R && x + ox < w + R && y + oy > -R && y + oy < h + R) blot(x + ox, y + oy, R, c);
  }
  for (let i = 0; i < 9000; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(30,28,25,.09)'; const s = 1 + r() * 2; g.fillRect(r() * w, r() * h, s, s); }
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(45,42,38,${0.12 + r() * 0.2})`; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 2.4, 0, 7); g.fill(); }
});
concreteTex.wrapS = concreteTex.wrapT = THREE.RepeatWrapping; concreteTex.repeat.set(0.42, 0.42);
const brickTex = canvasTex(THREE, 512, 512, (g, w, h) => {
  const r = rng(9); g.fillStyle = '#8f8c86'; g.fillRect(0, 0, w, h);
  for (let row = 0; row < 8; row++) for (let c = -1; c < 4; c++) {
    const v = 186 + Math.floor(r() * 34); g.fillStyle = `rgb(${v},${v - 3},${v - 9})`;
    const x = c * 128 + (row % 2) * 64, y = row * 64; g.fillRect(x + 3, y + 3, 122, 58);
    g.fillStyle = 'rgba(0,0,0,.06)'; for (let k = 0; k < 9; k++) g.fillRect(x + 6 + r() * 104, y + 6 + r() * 46, 4 + r() * 9, 2 + r() * 2);
  }
});
brickTex.wrapS = brickTex.wrapT = THREE.RepeatWrapping; brickTex.repeat.set(1.35, 1.35);
const tileTex = canvasTex(THREE, 512, 512, (g, w, h) => {   // black subway tile in the kitchen
  const r = rng(4); g.fillStyle = '#0c0c0c'; g.fillRect(0, 0, w, h);
  for (let row = 0; row < 8; row++) for (let c = -1; c < 4; c++) { const v = 24 + r() * 9; g.fillStyle = `rgb(${v},${v - 1},${v - 2})`; g.fillRect(c * 128 + (row % 2) * 64 + 2, row * 64 + 2, 124, 60); }
});
tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping; tileTex.repeat.set(1.7, 1.7);
const M = {
  concrete: std({ map: concreteTex, roughness: 0.93 }),
  brick: std({ map: brickTex, roughness: 0.9 }),
  tile: std({ map: tileTex, roughness: 0.32 }),
  black: std({ color: '#141414', roughness: 0.5, metalness: 0.15 }),
  matte: std({ color: '#131211', roughness: 0.85 }),
  rib: std({ color: '#2c2c2c', roughness: 0.55, metalness: 0.25 }),
  steel: std({ color: '#c9ccd0', metalness: 1, roughness: 0.28 }),
  brushed: std({ color: '#b2b6ba', metalness: 0.92, roughness: 0.38 }),
  edge: std({ color: '#d9dcdc', metalness: 0.95, roughness: 0.25 }),
  white: std({ color: '#f4f1ea', roughness: 0.55 }),
  kraft: std({ color: '#b98d5c', roughness: 0.85 }),
  olive: std({ color: '#39431f', roughness: 0.6 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#cfe9e4', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.13, envMapIntensity: 2.4, clearcoat: 1, clearcoatRoughness: 0.02, side: THREE.DoubleSide, depthWrite: false }),
  glassEdge: std({ color: '#9fb5b0', metalness: 0.6, roughness: 0.2, transparent: true, opacity: 0.7 }),
  bay: new THREE.MeshPhysicalMaterial({ color: '#5f857e', roughness: 0.05, transparent: true, opacity: 0.24, envMapIntensity: 1.4, clearcoat: 1, clearcoatRoughness: 0.03, side: THREE.DoubleSide, depthWrite: false }),
  clear: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }),
};

/* ---------------- Structure ---------------- */
function buildShell() {
  const { x0, x1, z0, z1, plinth: p, bench: b } = D, t = 0.12, base = p.h;
  slab(p.x0, p.x1, 0, p.h, p.z0, p.z1, M.concrete);
  slab(b.x0, b.x1, 0, b.h, b.z0, b.z1, M.concrete);
  slab(x0, x0 + t, base, D.fascia + 0.1, z0, D.pillarZ, M.concrete);            // left wall
  // back wall: brick return, door opening, concrete
  const brickX = 0.74, doorX0 = 0.16, doorX1 = 0.70, doorH = 2.36;
  slab(x0, doorX0, base, D.fascia + 0.1, z0, z0 + t, M.concrete);
  slab(doorX0, brickX, doorH, D.fascia + 0.1, z0, z0 + t, M.concrete);
  slab(doorX1, brickX, base, doorH, z0, z0 + t, M.concrete);
  slab(brickX, x1, base, D.fascia + 0.1, z0 - 0.006, D.brickZ, M.brick);       // brick pier wraps the back-right corner
  // back door: black leaf, frame, lever handle, plate
  slab(doorX0, doorX1, base, doorH, z0 + 0.02, z0 + 0.06, M.matte);
  for (const x of [doorX0, doorX1 - 0.025]) slab(x, x + 0.025, base, doorH, z0 - 0.012, z0 + 0.03, M.black);
  slab(doorX0, doorX1, doorH - 0.025, doorH, z0 - 0.012, z0 + 0.03, M.black);
  slab(doorX1 - 0.09, doorX1 - 0.06, 1.36, 1.52, z0 + 0.006, z0 + 0.022, M.brushed);
  slab(doorX1 - 0.18, doorX1 - 0.06, 1.445, 1.462, z0 - 0.022, z0 - 0.008, M.brushed);
  slab(doorX1 - 0.084, doorX1 - 0.066, 1.445, 1.462, z0 - 0.022, z0 + 0.01, M.brushed);
  // roof slab, and the dark box the fascia hangs on
  slab(p.x0, x1 + 0.06, D.slab, D.roof, z0 - 0.06, z1 + 0.06, M.concrete);
  slab(x0, x1, D.fascia + 0.02, D.slab, z0, z1, M.matte);
  // interior: dark floor + tiled inner walls
  slab(x0 + t, x1 - 0.05, base, base + 0.02, z0 + t, z1 - 0.05, std({ color: '#3a3835', roughness: 0.8 }));
  slab(x0 + t, x0 + t + 0.01, base, D.fascia, z0 + t, D.pillarZ, M.tile);
  slab(x0 + t, D.pillarX, base, D.fascia, D.pillarZ - 0.14, D.pillarZ - 0.1, M.matte);   // closes the pillar bay off from the kitchen
  slab(x0 + t, brickX, base, D.fascia, z0 + t, z0 + t + 0.01, M.tile);
}

// ribbed black metal band: a trapezoid wave extruded upwards, on all four sides
function buildFascia() {
  const y0 = D.fascia, y1 = D.slab - 0.004, pitch = 0.062, d = 0.026;
  const run = (len) => {
    const n = Math.round(len / pitch), step = len / n, prof = [];
    for (let i = 0; i < n; i++) prof.push([i * step, 0], [(i + 0.36) * step, 0], [(i + 0.5) * step, d], [(i + 0.86) * step, d]);
    prof.push([len, 0]);
    const pos = [];
    for (let i = 1; i < prof.length; i++) { const [a, da] = prof[i - 1], [b, db] = prof[i]; pos.push(a, y0, da, b, y0, db, b, y1, db, a, y0, da, b, y1, db, a, y1, da); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    return new THREE.Mesh(g, M.rib);
  };
  const { x0, x1, z0, z1 } = D, W = x1 - x0, L = z1 - z0, o = 0.012;
  const side = (len, x, z, ry) => { const m = run(len); m.rotation.y = ry; put(m, x, 0, z); };
  side(W, x0, z1 + o, 0); side(L, x1 + o, z1, Math.PI / 2); side(W, x1, z0 - o, Math.PI); side(L, x0 - o, z0, -Math.PI / 2);
  // slim trims top and bottom
  for (const [a, b] of [[y0 - 0.012, y0 + 0.012], [y1 - 0.022, y1]]) {
    slab(x0 - 0.042, x1 + 0.042, a, b, z1, z1 + 0.042, M.black); slab(x0 - 0.042, x1 + 0.042, a, b, z0 - 0.042, z0, M.black);
    slab(x1, x1 + 0.042, a, b, z0, z1, M.black); slab(x0 - 0.042, x0, a, b, z0, z1, M.black);
  }
}

// frameless pane with steel shoes top and bottom and a green-tinted cut edge
function pane(axis, at, a, b, y0, y1, { rail = 0.07, mat = M.glass } = {}) {
  const th = 0.014, gap = 0.006; a += gap; b -= gap;
  const mk = (lo, hi, ya, yb, t, mat) => (axis === 'x' ? slab(at - t / 2, at + t / 2, ya, yb, lo, hi, mat) : slab(lo, hi, ya, yb, at - t / 2, at + t / 2, mat));
  const g = mk(a, b, y0 + rail, y1 - 0.045, th, mat); g.castShadow = false; g.receiveShadow = false; g.renderOrder = 5;
  for (const e of [a, b - 0.005]) { const m = mk(e, e + 0.005, y0 + rail, y1 - 0.045, th + 0.003, M.glassEdge); m.castShadow = false; }
  mk(a, b, y0, y0 + rail, 0.034, M.edge); mk(a, b, y1 - 0.045, y1, 0.034, M.edge);
}
function buildGlass() {
  const base = D.plinth.h, top = D.fascia - 0.012, gx = D.x1 - 0.02, gz = D.z1 - 0.02;
  // right side: three full-height panes from the brick pier up to the collection counter
  for (let i = 0; i < 3; i++) { const w = (D.glassZ - D.brickZ) / 3; pane('x', gx, D.brickZ + i * w, D.brickZ + (i + 1) * w, base, top); }
  // glazed bay round the pillar: front + left
  pane('z', gz, D.x0, D.pillarX, base, top, { rail: 0.11, mat: M.bay });
  pane('x', D.x0 + 0.02, D.pillarZ, D.z1 - 0.03, base, top, { rail: 0.11, mat: M.bay });
}

/* ---------------- Pillar + 面包店 neon ---------------- */
function buildPillar() {
  const cx = -1.545, cz = 1.2, r = 0.325, y0 = D.plinth.h, y1 = D.fascia;
  // brushed steel: bright band down the middle, falling to dark at both sides, so it reads as a drum
  const sheen = canvasTex(THREE, 512, 64, (c, w, h) => {
    const q = c.createLinearGradient(0, 0, w, 0), k = rng(3);
    [[0, '#39413f'], [0.12, '#56615e'], [0.2, '#8b9794'], [0.27, '#66716e'], [0.4, '#353d3b'], [0.7, '#434b49'], [1, '#39413f']].forEach(([a, col]) => q.addColorStop(a, col));
    c.fillStyle = q; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(${k() > 0.5 ? '255,255,255' : '0,0,0'},.05)`; c.fillRect(0, k() * h, w, 1); }
  });
  const skin = std({ map: sheen, metalness: 0.35, roughness: 0.42 });
  { const c = put(cyl(r, r, y1 - y0, skin, 72), cx, (y0 + y1) / 2, cz); c.rotation.y = -1.05; }   // bright band toward the front
  // riveted sheet seams
  for (const y of [1.15, 1.75, 2.35, 2.95]) { const m = new THREE.Mesh(new THREE.TorusGeometry(r + 0.0005, 0.0025, 6, 72), M.matte); m.rotation.x = Math.PI / 2; put(m, cx, y, cz); }
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.2; for (const y of [1.2, 1.7, 1.8, 2.3, 2.4, 2.9]) put(new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), M.steel), cx + Math.cos(a) * r, y, cz + Math.sin(a) * r); }

  // handwritten neon, tube by tube, standing just off the glass
  const neon = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const g = new THREE.Group(), S = 2.3, wob = 0.0085;
  for (const k of ['mian', 'bao', 'dian']) for (const s of NEON[k]) g.add(tube(s.map(([x, y]) => [x * S, y * S]), wob, neon));
  // pinyin as single-stroke script; coordinates in x-heights
  const arc = (cx0, cy0, rx, ry, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * (i / n)) * Math.PI / 180; return [cx0 + Math.cos(a) * rx, cy0 + Math.sin(a) * ry]; });
  const hump = (x, w) => [[x, 0], [x, 0.62], ...arc(x + w / 2, 0.62, w / 2, 0.36, 180, 0, 6), [x + w, 0]];
  const glyph = {
    m: { w: 1.15, s: [[[0, 1], [0, 0]], hump(0, 0.52), hump(0.52, 0.52)] },
    n: { w: 0.72, s: [[[0, 1], [0, 0]], hump(0, 0.58)] },
    i: { w: 0.26, s: [[[0.05, 0.95], [0.05, 0]]] },
    a: { w: 0.86, s: [arc(0.34, 0.5, 0.34, 0.48, 60, 420, 14), [[0.68, 1], [0.68, 0.1], [0.76, 0]]] },
    b: { w: 0.86, s: [[[0, 1.65], [0, 0]], arc(0.34, 0.48, 0.34, 0.48, 180, -180, 14)] },
    d: { w: 0.86, s: [[[0.68, 1.65], [0.68, 0]], arc(0.34, 0.48, 0.34, 0.48, 0, 360, 14)] },
    o: { w: 0.8, s: [arc(0.34, 0.5, 0.34, 0.5, 90, 450, 14)] },
  };
  const script = (word, tone, y) => {
    const u = 0.072, w = [...word].reduce((t, c) => t + glyph[c].w, 0) - 0.12; let x = -w / 2;
    for (const c of word) {
      const ss = [...glyph[c].s];
      if (c === 'a') ss.push(tone === 'flat' ? [[0.1, 1.38], [0.62, 1.4]] : [[0.18, 1.72], [0.52, 1.36]]);
      if (c === 'i') ss.push([[0.04, 1.3], [0.06, 1.32]]);
      for (const s of ss) g.add(tube(s.map(([px, py]) => [(x + px) * u, y + py * u]), 0.0062, neon));
      x += glyph[c].w;
    }
  };
  script('mian', 'fall', 0.565); script('bao', 'flat', -0.165); script('dian', 'fall', -1.135);
  g.position.set((D.x0 + D.pillarX) / 2, 2.09, D.z1 + 0.018);
  world.add(g);
  // stand-off studs + clear backing plates
  for (const [y, h] of [[2.71, 0.62], [2.0, 0.7], [1.17, 0.85]]) {
    const pl = put(new THREE.Mesh(new THREE.PlaneGeometry(0.6, h), M.clear), g.position.x, y, D.z1 + 0.004); pl.castShadow = false; pl.renderOrder = 6;
    for (const sx of [-0.27, 0.27]) for (const sy of [-1, 1]) { const st = cyl(0.009, 0.009, 0.03, M.black, 12); st.rotation.x = Math.PI / 2; put(st, g.position.x + sx, y + sy * (h / 2 - 0.03), D.z1 + 0.002); }
  }
  // soft bloom: the same strokes painted blurred on a card behind the tubes
  const glowTex = canvasTex(THREE, 256, 1024, (c, w, h) => {
    c.filter = 'blur(9px)'; c.strokeStyle = '#eafcff'; c.lineWidth = 11; c.lineCap = 'round';
    const px = (x) => w / 2 + x * S * (w / 0.72), py = (y) => h / 2 - y * S * (h / 2.88);
    for (let pass = 0; pass < 2; pass++) for (const k of ['mian', 'bao', 'dian']) for (const s of NEON[k]) { c.beginPath(); s.forEach(([x, y], i) => (i ? c.lineTo(px(x), py(y)) : c.moveTo(px(x), py(y)))); c.stroke(); }
  });
  const bloom = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 2.88), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  bloom.position.copy(g.position); bloom.position.z += 0.002; bloom.renderOrder = 7; world.add(bloom);
}

/* ---------------- Rooftop letters ---------------- */
function buildLetters() {
  const L = D.letters, mat = std({ color: '#151515', roughness: 0.62 });
  const g = new THREE.Group();
  for (const s of LETTERS) {
    const path = (pts) => pts.map(([x, y]) => new THREE.Vector2(x * L.w, y * L.w));
    const shape = new THREE.Shape(path(s.o)); s.h.forEach((h) => shape.holes.push(new THREE.Path(path(h))));
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: L.depth, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.008, bevelSegments: 2 }), mat);
    m.castShadow = m.receiveShadow = true; g.add(m);
  }
  g.rotation.y = Math.PI / 2;                 // reads left to right from the glass side
  g.position.set(L.x - L.depth / 2, D.roof + 0.03, L.z0);
  world.add(g);
  // little brackets under the strokes
  for (let i = 0; i < 9; i++) slab(L.x - 0.02, L.x + 0.02, D.roof, D.roof + 0.09, L.z0 - 0.1 - i * 0.33 - 0.015, L.z0 - 0.1 - i * 0.33 + 0.015, M.black);
}

/* ---------------- Front: counter, posters, menu, neon ---------------- */
function buildFront() {
  const cx0 = D.pillarX + 0.01, cx1 = D.x1 - 0.045, zF = D.z1 - 0.01, zB = 1.08, base = D.plinth.h, top = D.counter;
  slab(cx0, cx1, base, top - 0.04, zB, zF, M.matte);
  slab(cx0 - 0.005, cx1 + 0.005, top - 0.04, top, zB - 0.03, zF + 0.035, M.brushed);
  // it turns the corner into the collection counter, open to the right side
  slab(0.62, cx1, base, top - 0.04, D.glassZ + 0.01, zB, M.matte);
  slab(0.6, cx1 + 0.045, top - 0.04, top + 0.001, D.glassZ + 0.01, zF + 0.035, M.brushed);
  // two rows of posters in the order they hang in the shop
  const P = Object.fromEntries(['00', '01', '02', '03', '04', '05', '10', '12', '15'].map((k) => [k, loadTex(`${A}poster-${k}.jpg`)]));
  const rows = [['00', '01', '02', '03', '04'], ['10', '05', '12', '10', '15']];
  const y1 = top - 0.05, h = (y1 - base - 0.01) / 2, w = (cx1 - cx0) / 5;
  rows.forEach((r, j) => r.forEach((k, i) => decal(P[k], w - 0.003, h - 0.003, cx0 + w * (i + 0.5), y1 - h * (j + 0.5), zF + 0.003)));
  const sw = (zF - D.glassZ - 0.01) / 2;
  [['05', '02'], ['01', '03']].forEach((r, j) => r.forEach((k, i) => decal(P[k], sw - 0.003, h - 0.003, cx1 + 0.003, y1 - h * (j + 0.5), zF - sw * (i + 0.5), Math.PI / 2)));

  // backlit menu board hung on the fascia
  const bw = D.x1 - D.pillarX - 0.02, bh = bw * BOARD.H / BOARD.W, by = 3.31, bx = (D.pillarX + D.x1) / 2, bz = D.z1 + 0.09;
  const board = canvasTex(THREE, BOARD.W, BOARD.H, drawBoard); board.anisotropy = 16;
  Promise.all(['Archivo Black', 'Space Mono', 'Rye', 'Permanent Marker'].map((f) => document.fonts.load(`40px "${f}"`)).concat(document.fonts.load('700 40px "Space Mono"')))
    .then(() => { drawBoard(board.image.getContext('2d')); board.needsUpdate = true; });
  slab(bx - bw / 2 - 0.02, bx + bw / 2 + 0.02, by - bh / 2 - 0.02, by + bh / 2 + 0.02, D.z1 + 0.03, bz, M.black);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ map: board, toneMapped: false }));
  face.position.set(bx, by, bz + 0.002); face.name = 'menu'; world.add(face); addHotspot(face, 'menu', 'G.O.A.T menu');
  const wash = new THREE.PointLight('#fff3dc', 2.2, 3, 2); wash.position.set(bx, 2.95, D.z1 + 0.6); world.add(wash);

  // PICK UP! neon in its steel box, hung over the collection counter and facing out
  const g = new THREE.Group(), pw = 0.6, ph = 0.38, pd = 0.12;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ toneMapped: false, map: canvasTex(THREE, 256, 172, (c, W, H) => {
    c.fillStyle = '#3a0505'; c.fillRect(0, 0, W, H);
    let gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#e01c14'); gr.addColorStop(0.45, 'rgba(120,10,8,.6)'); gr.addColorStop(1, 'rgba(30,6,6,.2)'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
    gr = c.createRadialGradient(W * 0.68, H * 0.5, 4, W * 0.68, H * 0.5, 110); gr.addColorStop(0, 'rgba(255,60,40,.75)'); gr.addColorStop(1, 'rgba(255,40,30,0)'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
  }) }));
  back.position.z = -pd / 2 + 0.004; g.add(back);
  const rim = (x0, x1, y0, y1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, pd), M.brushed); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); g.add(m); };
  rim(-pw / 2 - 0.01, pw / 2 + 0.01, ph / 2, ph / 2 + 0.01); rim(-pw / 2 - 0.01, pw / 2 + 0.01, -ph / 2 - 0.01, -ph / 2); rim(-pw / 2 - 0.01, -pw / 2, -ph / 2, ph / 2); rim(pw / 2, pw / 2 + 0.01, -ph / 2, ph / 2);
  const rb = new THREE.Mesh(new THREE.PlaneGeometry(pw + 0.02, ph + 0.02), M.matte); rb.rotation.y = Math.PI; rb.position.z = -pd / 2; g.add(rb);
  const red = new THREE.MeshBasicMaterial({ color: '#ff5a36', toneMapped: false }), hot = new THREE.MeshBasicMaterial({ color: '#ffc9a8', toneMapped: false });
  const fit = (s) => s.map(([x, y]) => [x * pw * 0.94, y * ph * 0.94, 0.02]);
  for (const s of PICKUP.text) { g.add(tube(fit(s), 0.0062, red)); g.add(tube(fit(s).map(([x, y, z]) => [x, y, z + 0.0045]), 0.003, hot)); }
  g.add(tube(fit(PICKUP.arrow), 0.007, red, { sharp: true })); g.add(tube(fit(PICKUP.arrow).map(([x, y, z]) => [x, y, z + 0.005]), 0.0034, hot, { sharp: true }));
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const k = 1.3, px = D.x1 - 0.1, py = 3.02, pz = (D.glassZ + D.z1) / 2;
  g.scale.setScalar(k); g.rotation.y = Math.PI / 2; g.position.set(px, py, pz); world.add(g);
  const rodH = D.fascia + 0.03 - py - (ph * k) / 2;
  for (const sz of [-0.3, 0.3]) put(cyl(0.005, 0.005, rodH, M.black, 8), px, D.fascia + 0.03 - rodH / 2, pz + sz);
  const rl = new THREE.PointLight('#ff3a22', 1.3, 1.6, 2); rl.position.set(px + 0.3, py - 0.1, pz); world.add(rl);
}

/* ---------------- Posters on the glass side ---------------- */
function buildGlassPosters() {
  const x = D.x1 - 0.002, ry = Math.PI / 2;
  const put2 = (name, w, h, z, y) => decal(loadTex(A + name + '.jpg'), w, h, x, y, z, ry);
  put2('listen', 0.6, 0.848, 0.23, 2.42);
  put2('wanted', 0.55, 0.783, -0.405, 2.38);
  put2('member', 0.17, 0.25, -1.2, 2.66);
  put2('pbshake', 0.2, 0.33, -1.2, 2.32);
  // the dark bar front standing behind the panes
  const bx = 0.98;
  slab(0.62, bx, D.plinth.h, 1.62, D.brickZ + 0.01, D.glassZ, M.matte); slab(0.6, bx + 0.02, 1.62, 1.66, D.brickZ + 0.01, D.glassZ, M.brushed);
  decal(loadTex(A + 'drinks.jpg'), 0.5, 0.81, bx + 0.006, 1.12, 0.23, ry);
  decal(loadTex(A + 'warning.jpg'), 0.44, 0.6, bx + 0.006, 1.14, -0.405, ry);
}

/* ---------------- TMBH paint on the left wall ---------------- */
function buildGraffiti() {
  const tex = sign(1024, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.save(); g.translate(w / 2, h * 0.68); g.rotate(-0.09); g.transform(1, 0, -0.16, 1, 0, 0);
    g.font = '330px "Permanent Marker", cursive'; g.textAlign = 'center'; g.fillStyle = '#f3f1ec'; g.fillText('TMBH', 0, 0, w * 0.9); g.restore();
    // dry-brush streaks
    g.globalCompositeOperation = 'destination-out'; const r = rng(31);
    for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(0,0,0,${0.2 + r() * 0.45})`; g.fillRect(r() * w, r() * h, 10 + r() * 60, 1 + r() * 1.6); }
    g.globalCompositeOperation = 'source-over';
  });
  decal(tex, 1.8, 0.9, D.x0 - 0.004, 2.15, -0.3, -Math.PI / 2, { transparent: true, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.9 });
}

/* ---------------- Kitchen ---------------- */
function toteTexture() {
  const t = canvasTex(THREE, 512, 512, (g, w, h) => { g.fillStyle = '#121212'; g.fillRect(0, 0, w, h); });
  new THREE.ImageLoader(manager).load('assets/wordmark.png', (img) => {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d');
    x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, c.width, c.height);
    const g = t.image.getContext('2d'), s = 0.5;    // "TWO MEN" ends at 591 px, "BAGEL HOUSE" starts at 624
    g.drawImage(c, 0, 0, 591, 134, 256 - 591 * s / 2, 150, 591 * s, 134 * s); g.drawImage(c, 624, 0, 876, 134, 256 - 876 * s / 2, 232, 876 * s, 134 * s);
    g.fillStyle = '#f4f1ea'; g.textAlign = 'center'; g.font = '700 22px "Space Mono", monospace'; g.fillText('BAGELS, COFFEE, HUMANITY', 256, 340); t.needsUpdate = true;
  });
  return t;
}
function buildKitchen() {
  const r = rng(12), bagel = bagelFactory(THREE, r), G = new THREE.Group(); world.add(G);
  const on = (m, x, y, z) => put(m, x, y, z, G);
  const S = (...a) => slab(...a, G);
  const floor = D.plinth.h + 0.02, zW = D.z0 + 0.13, xL = D.x0 + 0.13;

  /* back bar + extraction hood */
  const bar = 1.72;
  S(xL, 0.56, floor, bar - 0.04, zW, -1.05, M.matte); S(xL, 0.58, bar - 0.04, bar, zW, -1.02, M.brushed);
  S(-0.55, 0.62, 2.86, 3.3, zW, -0.92, M.brushed); S(-0.53, 0.6, 2.82, 2.862, zW + 0.02, -0.94, M.black);
  for (let i = 0; i < 4; i++) { const c = cyl(0.035, 0.035, 0.11, std({ color: '#d9a521', roughness: 0.4 }), 20); on(c, -0.35 + i * 0.09, 3.355, -1.2); }
  // flat-top grill under the hood
  S(-0.4, 0.45, bar, bar + 0.2, zW, -1.08, M.steel); S(-0.38, 0.43, bar + 0.2, bar + 0.215, zW + 0.04, -1.12, M.black);
  for (let i = 0; i < 4; i++) { const k = cyl(0.018, 0.018, 0.02, M.black, 16); k.rotation.x = Math.PI / 2; on(k, -0.3 + i * 0.21, bar + 0.09, -1.07); }
  for (let i = 0; i < 4; i++) { const b = bagel(i); b.position.set(-0.25 + i * 0.17, bar + 0.215, -1.32); G.add(b); }

  /* shelves on the left: cup sleeves, boxes, speaker */
  for (const y of [2.32, 2.72]) { S(xL, xL + 0.34, y - 0.025, y, -1.5, 0.55, M.brushed); for (const z of [-1.3, 0.35]) S(xL, xL + 0.3, y - 0.1, y - 0.025, z, z + 0.02, M.black); }
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6 - row; i++) { const c = cyl(0.044, 0.044, 0.3, i % 3 ? M.white : M.matte, 20); c.rotation.z = Math.PI / 2; on(c, xL + 0.17, 2.364 + row * 0.077, -1.3 + i * 0.09 + row * 0.045); }
  for (let i = 0; i < 5; i++) S(xL + 0.04, xL + 0.3, 2.32 + i * 0.045, 2.361 + i * 0.045, -0.42, -0.1, M.kraft);
  { const sp = cyl(0.055, 0.055, 0.3, std({ color: '#c4171f', roughness: 0.6 }), 28); sp.rotation.x = Math.PI / 2; on(sp, xL + 0.2, 2.376, 0.26); }
  for (let i = 0; i < 4; i++) S(xL + 0.03, xL + 0.3, 2.72, 2.88 + (i % 2) * 0.09, -1.42 + i * 0.36, -1.12 + i * 0.36, M.kraft);

  /* left bench: black espresso machine, cup towers, grinder */
  const lb = 1.72; S(xL, -1.28, floor, lb - 0.04, -1.02, 0.6, M.matte); S(xL, -1.26, lb - 0.04, lb, -1.02, 0.62, M.brushed);
  const esp = new THREE.Group();
  const eb = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); esp.add(o); };
  eb(0.86, 0.2, 0.42, 0, 0.36, 0, M.black); eb(0.86, 0.2, 0.2, 0, 0.17, -0.11, M.black); eb(0.8, 0.035, 0.36, 0, 0.05, 0.06, M.brushed); eb(0.88, 0.012, 0.44, 0, 0.466, 0, M.steel);
  for (const gx of [-0.23, 0.23]) {
    const h = cyl(0.045, 0.05, 0.05, M.steel); h.position.set(gx, 0.24, 0.12); esp.add(h);
    const hd = cyl(0.012, 0.014, 0.14, M.black, 12); hd.rotation.x = Math.PI / 2 - 0.2; hd.position.set(gx, 0.205, 0.23); esp.add(hd);
    eb(0.1, 0.04, 0.004, gx, 0.38, 0.212, new THREE.MeshBasicMaterial({ color: '#ffd9a0' }));
  }
  for (let t = 0; t < 5; t++) for (let k = 0; k < 5 + (t % 3) * 3; k++) { const c = cyl(0.043, 0.033, 0.03, k % 2 ? M.matte : M.black, 20); c.position.set(-0.32 + t * 0.15, 0.49 + k * 0.022, -0.04 + (t % 2) * 0.07); esp.add(c); }
  esp.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  esp.position.set(xL + 0.25, lb, -0.25); esp.rotation.y = Math.PI / 2; G.add(esp);

  /* right bar behind the glass: two grinders, pastry tray, lids */
  const grinder = (x, y, z) => {
    const g = new THREE.Group(), a = (m, yy) => { m.position.y = yy; g.add(m); };
    a(new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.36, 0.2), M.black), 0.18); a(cyl(0.05, 0.06, 0.04, M.steel), 0.38);
    a(cyl(0.095, 0.05, 0.24, M.clear, 28, true), 0.52); a(cyl(0.072, 0.048, 0.12, std({ color: '#3b2314', roughness: 0.9 })), 0.465); a(cyl(0.098, 0.098, 0.016, M.black), 0.645);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); g.position.set(x, y, z); G.add(g);
  };
  grinder(0.8, 1.66, -1.02); grinder(0.8, 1.66, -0.78);
  for (let t = 0; t < 3; t++) for (let k = 0; k < 7 + t * 2; k++) on(cyl(0.05, 0.038, 0.03, M.black, 20), 0.78, 1.675 + k * 0.022, -0.02 + t * 0.12);

  /* front counter */
  const cy = D.counter, zc = 1.34, tote = toteTexture();
  const bag = (x, z, ry, s = 1) => {
    const g = new THREE.Group(), w = 0.3 * s, h = 0.32 * s, d = 0.15 * s, geo = new THREE.BoxGeometry(w, h, d), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setZ(i, p.getZ(i) * 0.7);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, [M.black, M.black, M.black, M.black, std({ map: tote, roughness: 0.7 }), M.black]); m.position.y = h / 2; g.add(m);
    for (const sz of [-1, 1]) { const st = new THREE.Mesh(new THREE.TorusGeometry(0.05 * s, 0.006, 8, 24, Math.PI), M.matte); st.position.set(0, h, sz * d * 0.3); g.add(st); }
    g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); g.position.set(x, cy, z); g.rotation.y = ry; G.add(g);
  };
  bag(0.92, 1.4, Math.PI / 2 + 0.12, 0.95); bag(0.9, 0.78, Math.PI / 2 - 0.12);   // ready for collection, facing out
  // olive caddies: lids, straws, wooden cutlery
  const caddy = (x) => { S(x, x + 0.26, cy, cy + 0.015, zc - 0.05, zc + 0.15, M.olive); for (const z of [zc - 0.05, zc + 0.14]) S(x, x + 0.26, cy, cy + 0.09, z, z + 0.01, M.olive); for (const q of [x, x + 0.25]) S(q, q + 0.01, cy, cy + 0.09, zc - 0.05, zc + 0.15, M.olive); };
  caddy(-1.12); caddy(-0.82);
  for (let t = 0; t < 2; t++) for (let k = 0; k < 6; k++) on(cyl(0.045, 0.048, 0.012, M.black, 24), -1.06 + t * 0.11, cy + 0.025 + k * 0.014, zc + 0.05);
  const pot = (x, z, mat, col, n) => { on(cyl(0.04, 0.036, 0.12, mat, 24, true), x, cy + 0.075, z); for (let i = 0; i < n; i++) { const s = cyl(0.004, 0.004, 0.2, col, 8); on(s, x + (r() - 0.5) * 0.045, cy + 0.13, z + (r() - 0.5) * 0.045); s.rotation.set((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3); } };
  pot(-0.75, zc + 0.05, M.steel, M.black, 16); pot(-0.64, zc + 0.05, M.black, std({ color: '#d8ae78', roughness: 0.8 }), 14);
  // tray of bagels on the collection counter, POS at the front
  S(0.86, 1.1, cy, cy + 0.02, 0.96, 1.23, M.steel);
  for (let i = 0; i < 6; i++) { const b = bagel(i); b.scale.setScalar(0.48); b.position.set(0.925 + Math.floor(i / 3) * 0.11, cy + 0.02, 1.008 + (i % 3) * 0.087); G.add(b); }
  const pos = new THREE.Group();
  const scr = canvasTex(THREE, 384, 288, (g, w, h) => { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#141414'; g.fillRect(0, 0, w, 48); g.fillStyle = '#f5b021'; g.font = '700 26px "Space Mono", monospace'; g.fillText('TMBH NOVENA', 16, 33); ['#f5b021', '#35a03c', '#8e2a22', '#35a03c', '#8e2a22', '#f5b021'].forEach((c, i) => { g.fillStyle = c; g.fillRect(16 + (i % 3) * 120, 64 + Math.floor(i / 3) * 80, 108, 68); }); g.fillStyle = '#141414'; g.fillRect(16, 232, w - 32, 42); });
  const tb = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.2, 0.014), M.black), ts = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.18), new THREE.MeshBasicMaterial({ map: scr, toneMapped: false }));
  ts.position.z = 0.0078; tb.add(ts); tb.position.set(0, 0.16, 0); tb.rotation.x = -0.3; pos.add(tb);
  const pb = cyl(0.06, 0.07, 0.014, M.steel); pb.position.y = 0.007; pos.add(pb); const pn = cyl(0.012, 0.012, 0.12, M.steel, 12); pn.position.y = 0.07; pos.add(pn);
  pos.traverse((o) => { if (o.isMesh) o.castShadow = true; }); pos.position.set(0.12, cy, zc + 0.04); pos.rotation.y = 0.15; G.add(pos);
  const till = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.3), new THREE.MeshBasicMaterial({ visible: false })); till.position.set(0.12, cy + 0.16, zc + 0.05); world.add(till); addHotspot(till, 'order', 'Order here');

  /* black pendants, warm bulbs */
  const bulb = new THREE.MeshBasicMaterial({ color: '#fff0cf', toneMapped: false });
  for (const [x, y, z] of [[-0.75, 2.72, 0.55], [-0.1, 2.78, 0.35], [0.45, 2.72, -0.05], [-0.7, 2.8, -0.45]]) {
    on(cyl(0.006, 0.006, D.fascia - y - 0.1, M.black, 8), x, (D.fascia + y + 0.1) / 2, z);
    const shade = new THREE.Mesh(new THREE.SphereGeometry(0.13, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: '#121212', roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide })); on(shade, x, y, z);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), bulb); b.position.set(x, y + 0.03, z); G.add(b);
  }
  for (const [x, y, z, i] of [[-0.7, 2.5, 0.3, 3.2], [0.35, 2.55, -0.1, 3], [-0.6, 2.4, -0.9, 1.8]]) { const l = new THREE.PointLight('#ffd3a0', i, 4, 1.8); l.position.set(x, y, z); G.add(l); }
}

/* ---------------- Assemble ---------------- */
function addHotspot(obj, key, label) { obj.userData.hot = { key, label }; hotspots.push(obj); }
buildShell(); buildFascia(); buildGlass(); buildPillar(); buildLetters(); buildFront(); buildGlassPosters(); buildGraffiti(); buildKitchen();
{ // the neon pillar opens the "about" panel
  const h = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 2.8), new THREE.MeshBasicMaterial({ visible: false }));
  h.position.set((D.x0 + D.pillarX) / 2, 2, D.z1 + 0.05); world.add(h); addHotspot(h, 'about', 'Two Men Bagel House');
}

/* ---------------- Views ---------------- */
const back = () => Math.max(1, 1.25 / camera.aspect);
let fitPts = null;
// embedded: solve for the closest distance at which the whole kiosk is in frame (see main.js)
function fittedHome() {
  if (!fitPts) {
    fitPts = []; world.updateMatrixWorld(true);
    world.traverse((o) => { const pos = o.isMesh && o.material?.visible !== false && o.geometry.attributes.position; if (!pos) return; const st = Math.max(1, Math.floor(pos.count / 200)); for (let i = 0; i < pos.count; i += st) fitPts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)); });
  }
  const target = new THREE.Box3().setFromPoints(fitPts).getCenter(new THREE.Vector3()), dir = new THREE.Vector3(5.88, 2.52, 5.88).normalize();
  const cam = new THREE.PerspectiveCamera(camera.fov, innerWidth / innerHeight, 0.1, 200), p = new THREE.Vector3(), lim = cam.aspect > 1 ? 0.86 : 0.92;
  const aim = (d) => { cam.position.copy(target).addScaledVector(dir, d); cam.lookAt(target); cam.updateMatrixWorld(); };
  const solve = () => { let lo = 2, hi = 60; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; aim(m); if (fitPts.every((q) => { p.copy(q).project(cam); return Math.abs(p.x) <= lim && Math.abs(p.y) <= lim; })) hi = m; else lo = m; } aim(hi); return hi; };
  let d = solve();
  for (let k = 0; k < 3; k++) {
    const b = new THREE.Box2(); for (const q of fitPts) { p.copy(q).project(cam); b.expandByPoint(new THREE.Vector2(p.x, p.y)); }
    const c = b.getCenter(new THREE.Vector2()), hh = d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    target.addScaledVector(new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), c.x * hh * cam.aspect).addScaledVector(new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1), c.y * hh); d = solve();
  }
  controls.maxDistance = Math.max(controls.maxDistance, d * 1.4);
  return { pos: target.clone().addScaledVector(dir, d), target };
}
const V = (k) => {
  if (k === 'home' && EMBED) return fittedHome();
  const v = VIEWS[k], t = new THREE.Vector3(...v.target), p = new THREE.Vector3(...v.pos);
  return { pos: t.clone().add(p.sub(t).multiplyScalar(back())), target: t };
};
{ const h = V('home'); camera.position.copy(h.pos); controls.target.copy(h.target); }

/* ---------------- Interaction (same behaviour as the Punggol kiosk) ---------------- */
let tween = null, current = null, touched = false, hovered = null, downAt = null;
const shift = { x: 0, y: 0, tx: 0, ty: 0 }, panels = document.querySelectorAll('.panel'), navBtns = document.querySelectorAll('#hud nav button'), tip = document.getElementById('tip');
const MENU_PAGE = EMBED ? new URL('../../outlets/novena/menu/', location.href).href : null;
if (EMBED) {
  const pm = document.getElementById('panel-menu'); pm.classList.add('framed');
  pm.innerHTML = '<button class="close" aria-label="Back">←  Back</button><iframe title="Two Men Bagel House Novena menu" loading="lazy"></iframe>';
} else {
  document.querySelector('#panel-menu .cols').innerHTML = [NOVENA.exclusive, NOVENA.richie, ...MENU.goat].map((it) => `<li><span>${it.name}</span><b>${it.price}</b></li>`).join('');
}
function panelShift(on) {
  const mobile = innerWidth <= 640, pw = (current && document.getElementById('panel-' + current)?.offsetWidth) || Math.min(420, innerWidth * 0.92);
  shift.tx = on && !mobile ? pw / 2 : 0; shift.ty = on && mobile ? innerHeight * 0.27 : 0;
}
function flyTo(v, ms = 1400) { tween = { fromP: camera.position.clone(), fromT: controls.target.clone(), toP: v.pos.clone(), toT: v.target.clone(), t0: performance.now(), ms }; }
function open(key) {
  if (MENU_PAGE && key === 'menu') { const f = document.querySelector('#panel-menu iframe'); if (!f.src) f.src = MENU_PAGE; }
  current = key; panels.forEach((p) => p.classList.toggle('open', p.id === 'panel-' + key)); navBtns.forEach((b) => b.classList.toggle('on', b.dataset.go === key));
  document.body.classList.add('focused'); tip.classList.remove('on'); hovered = null; panelShift(true); flyTo(V(key));
}
function close() {
  current = null; panels.forEach((p) => p.classList.remove('open')); navBtns.forEach((b) => b.classList.remove('on'));
  document.body.classList.remove('focused'); panelShift(false); flyTo(V('home'));
}
navBtns.forEach((b) => b.addEventListener('click', () => { if (controls.enabled) current === b.dataset.go ? close() : open(b.dataset.go); }));
document.querySelectorAll('.panel .close').forEach((b) => b.addEventListener('click', close));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && current) close(); });
controls.addEventListener('start', () => { touched = true; });
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
function pick(e) {
  mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(mouse, camera);
  // only count a hotspot when nothing solid stands in front of it
  const hit = ray.intersectObject(world, true).find((h) => h.object.userData.hot || (h.object.material.visible !== false && !h.object.material.transparent));
  return hit?.object.userData.hot ? hit.object : null;
}
canvas.addEventListener('pointermove', (e) => {
  if (!controls.enabled || e.buttons) return;
  hovered = pick(e); canvas.style.cursor = hovered ? 'pointer' : 'grab'; tip.classList.toggle('on', !!hovered);
  if (hovered) { tip.textContent = hovered.userData.hot.label; tip.style.left = e.clientX + 'px'; tip.style.top = e.clientY + 'px'; }
});
canvas.addEventListener('pointerleave', () => { tip.classList.remove('on'); hovered = null; });
canvas.addEventListener('pointerdown', (e) => (downAt = [e.clientX, e.clientY]));
canvas.addEventListener('pointerup', (e) => {
  if (!controls.enabled || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
  const h = pick(e); if (h) open(h.userData.hot.key);
});
startBtn.addEventListener('click', () => {
  document.getElementById('loader').classList.add('gone'); controls.enabled = true;
  const h = V('home'); camera.position.copy(h.pos).add(new THREE.Vector3(8, 6, -10)); flyTo(h, 2200);
});

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
renderer.setAnimationLoop(() => {
  if (tween) {
    const k = Math.min(1, (performance.now() - tween.t0) / tween.ms), e = ease(k);
    camera.position.lerpVectors(tween.fromP, tween.toP, e); controls.target.lerpVectors(tween.fromT, tween.toT, e); if (k === 1) tween = null;
  }
  shift.x += (shift.tx - shift.x) * 0.08; shift.y += (shift.ty - shift.y) * 0.08;
  if (Math.abs(shift.x) > 0.5 || Math.abs(shift.y) > 0.5) camera.setViewOffset(innerWidth, innerHeight, shift.x, shift.y, innerWidth, innerHeight);
  else if (camera.view?.enabled) camera.clearViewOffset();
  controls.update(); renderer.render(scene, camera);
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); panelShift(!!current);
  if (EMBED && !current && !touched && !tween) { const h = V('home'); camera.position.copy(h.pos); controls.target.copy(h.target); }
});
window.__k = { THREE, scene, camera, controls, world, D, V, flyTo, renderer };
