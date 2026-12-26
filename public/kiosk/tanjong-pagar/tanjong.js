import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MENU } from './menu.js';
import { canvasTex, rng } from './interior.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RING } from './tanjong-bagels.js';
import { BOARD, drawBoard } from './tanjong-menu.js';
import { ARROW, GRAIL, LETTERS, PICKUP } from './tanjong-data.js';

/* ------------------------------------------------------------------ *
 * TMBH Tanjong Pagar, the concrete corner bagelry. Modelled in code on
 * the Punggol kiosk's measurements (walls, plinth, bench, counter
 * height, roof, lettering span) with its rounded front-right corner.
 * Front (BAGELRY) is +z, the menu and pick-up side is +x.
 * ------------------------------------------------------------------ */
const D = {
  x0: -1.94, x1: 1.19, z0: -1.80, z1: 1.60,            // walls
  plinth: { x0: -2, x1: 1.49, z0: -1.86, z1: 1.80, h: 0.53 },
  bench: { x0: 1.49, x1: 2.0, z0: -0.62, z1: 0.65, h: 0.58 },
  counter: 2.10, beam: 3.42, slab: 3.98, roof: 4.25,
  c: { x: 0.65, z: 1.04 },                               // centre of the rounded corner; everything there is concentric
  letters: { x: 1.02, z0: 1.25, w: 3.0, depth: 0.05 },
};
const VIEWS = {
  home:  { pos: [12.5, 9.2, 12.5], target: [0, 2.2, 0] },
  menu:  { pos: [6.0, 3.6, 2.9],   target: [1.0, 3.4, 0.42] },
  order: { pos: [2.4, 3.35, 6.2],  target: [-0.25, 2.4, 1.1] },
  about: { pos: [0.1, 3.0, 7.6],   target: [-0.45, 2.75, 1.2] },
};

/* ---------------- Renderer / scene ---------------- */
const LITE = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;   // phones and tablets: fewer leaf segments and loose seeds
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
const A = 'assets/tanjong/';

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
// PBR sets made by tanjong-pbr.py: colour, normal, and one packed map (R occlusion, G roughness, B metalness).
// Copies of a texture share one image; phones get the normal and packed maps at half size.
const sheets = new Map();
const sheet = (url, srgb = false) => {
  let e = sheets.get(url);
  if (!e) { e = { ready: false, copies: [] }; sheets.set(url, e); e.tex = texLoader.load(url, (t) => {
    if (LITE && !srgb) { const i = t.image, c = document.createElement('canvas'); c.width = i.width >> 1; c.height = i.height >> 1; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); t.source.data = c; }
    e.ready = true; t.needsUpdate = true; for (const k of e.copies) k.needsUpdate = true; }); }
  const t = e.tex.clone(); if (!e.ready) t.version = 0; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; e.copies.push(t); if (e.ready) t.needsUpdate = true; return t;
};
// the shared part of a set: normal + packed maps. rpt = repeats per UV unit (a metre on most parts), off = UV offset
const relief = (name, rpt = [1, 1], depth = 1, off = [0, 0]) => {
  const at = (t) => { t.repeat.set(...rpt); t.offset.set(...off); return t; }, orm = at(sheet(A + 'pbr/' + name + '-orm.webp'));
  return { normalMap: at(sheet(A + 'pbr/' + name + '-n.webp')), normalScale: new THREE.Vector2(depth, depth), aoMap: orm, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1 };
};
const pbr = (name, k, { depth = 1, bare = false, ...o } = {}) => { const rpt = Array.isArray(k) ? k : [k, k], m = relief(name, rpt, depth); if (!bare) { m.map = sheet(A + 'pbr/' + name + '.webp', true); m.map.repeat.set(...rpt); } return std({ ...m, ...o }); };
const M = {
  concrete: pbr('concrete', 1 / 1.6, { color: '#f3efe9' }),
  plaster: pbr('plaster', 1 / 1.8),
  inner: pbr('plaster', 1 / 1.6, { color: '#8d8780' }),
  wood: pbr('wood', 1 / 1.25, { color: '#e2d2ba' }),
  slat: pbr('wood', 1 / 1.25, { color: '#8f6442' }),
  gravel: pbr('gravel', 1 / 0.65, { color: '#a8a29a' }),
  door: pbr('door', 1 / 0.9),
  gas: pbr('gas', [3, 1]),
  meter: pbr('door', 2.2, { color: '#e4e8ec' }),
  black: pbr('powder', 3.3, { bare: true, color: '#141414', roughness: 0.6 }),
  matte: pbr('powder', 3.3, { bare: true, color: '#121111', roughness: 0.95 }),
  floor: pbr('concrete', 1 / 1.6, { color: '#66625e', roughness: 0.55 }),
  steel: pbr('brushed', 1.7, { color: '#e6e8ea', roughness: 0.8, envMapIntensity: 1.3 }),
  brushed: pbr('brushed', 1.3, { color: '#bfc5c9', roughness: 1.0, envMapIntensity: 1.35 }),
  worn: pbr('worn', 2.4, { color: '#b9b6af', envMapIntensity: 1.3, side: THREE.DoubleSide }),
  chrome: std({ color: '#cdd1d4', metalness: 1, roughness: 0.24, envMapIntensity: 1.3 }),
  rubber: std({ color: '#1b1b1b', roughness: 0.9 }),
  brass: pbr('brushed', [2, 1], { color: '#d9a552', roughness: 0.9, envMapIntensity: 1.3, depth: 0.4 }),
  white: pbr('kraft', 1, { bare: true, color: '#f4f1ea', roughness: 0.75, depth: 0.5 }),
  kraft: pbr('kraft', 2.5),
  bark: pbr('coir', 2, { color: '#6a5648' }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#dcebea', roughness: 0.03, transparent: true, opacity: 0.07, envMapIntensity: 1.6, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
};
const glow = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
const fonts = Promise.all(['Archivo Black', 'Permanent Marker', 'Anton', 'Rye'].map((f) => document.fonts.load(`40px "${f}"`)).concat(document.fonts.load('700 40px "Space Mono"'), document.fonts.load('500 40px "Montserrat"')));
// canvas sign that repaints when its fonts (and optional picture) are ready
function board(w, h, draw, url) {
  let img = null; const t = canvasTex(THREE, w, h, (g) => draw(g, w, h, null)), again = () => { draw(t.image.getContext('2d'), w, h, img); t.needsUpdate = true; };
  fonts.then(again); if (url) new THREE.ImageLoader(manager).load(url, (i) => { img = i; again(); });
  return t;
}
/* ---------------- Rounded-corner helpers ---------------- */
// polyline running along the front, round the corner at radius r, then back along the right side
function bend(r, xStart, zEnd, n = 28) {
  const { x, z } = D.c, p = [];
  if (xStart < x) p.push([xStart, z + r, 0, 1]);
  for (let i = 0; i <= n; i++) { const a = Math.PI / 2 * (1 - i / n); p.push([x + Math.cos(a) * r, z + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); }
  p.push([x + r, zEnd, 1, 0]); return p;
}
const along = (p) => { const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return s; };
function at(p, s, d) { let i = 1; while (i < p.length - 1 && s[i] < d) i++; const k = (d - s[i - 1]) / (s[i] - s[i - 1]); return p[i].map((v, j) => p[i - 1][j] + (v - p[i - 1][j]) * k); }
function strip(quad, p, mat) {     // ribbon: quad(point) gives its two edges
  const s = along(p), pos = [], uv = [], idx = [];
  p.forEach((q, i) => { const [a, b] = quad(q); pos.push(...a, ...b); uv.push(s[i], 0, s[i], 1); if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; world.add(m); return m;
}
// plan outline ([x, z] points) raised from y0 to y1
function raise(outline, y0, y1, mat) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2);
  return put(new THREE.Mesh(g, mat), 0, y0, 0);
}
function plan(x0, x1, z0, z1, R) {  // rectangle with the front-right corner rounded
  const p = [[x0, z0], [x0, z1]]; for (let i = 0; i <= 32; i++) { const a = Math.PI / 2 * (1 - i / 32); p.push([x1 - R + Math.cos(a) * R, z1 - R + Math.sin(a) * R]); } p.push([x1, z0]); return p;
}
const bar = (a, b, r, mat, parent = world) => { const A3 = new THREE.Vector3(...a), B3 = new THREE.Vector3(...b), m = cyl(r, r, A3.distanceTo(B3), mat, 10); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B3.clone().sub(A3).normalize()); const c = A3.add(B3).multiplyScalar(0.5); return put(m, c.x, c.y, c.z, parent); };

// a sheet lying on that bent path, from distance s0 to s1 along it, picture running left to right
function wrap(r, xStart, zEnd, s0, s1, y0, y1, mat) {
  const p = bend(r, xStart, zEnd), s = along(p), n = 48, q = Array.from({ length: n + 1 }, (_, i) => at(p, s, s0 + (s1 - s0) * i / n));
  const m = strip(([x, z]) => [[x, y0, z], [x, y1, z]], q, mat), uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / (s1 - s0)); return m;
}
const ring = (r0, r1, xs, ze, y0, y1, mat) => raise([...bend(r1, xs, ze).map(([x, z]) => [x, z]), ...bend(r0, xs, ze).map(([x, z]) => [x, z]).reverse()], y0, y1, mat);

// box with softened edges, so metal catches a highlight along them. UVs in metres, like slab()
function rbox(x0, x1, y0, y1, z0, z1, rad, mat, parent = world) {
  const g = new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 3, rad), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); if (ax >= ay && ax >= az) uv.setXY(i, p.getZ(i) + cz, p.getY(i) + cy); else if (ay >= az) uv.setXY(i, p.getX(i) + cx, p.getZ(i) + cz); else uv.setXY(i, p.getX(i) + cx, p.getY(i) + cy); }
  return put(new THREE.Mesh(g, mat), cx, cy, cz, parent);
}
/* ---------------- Structure ---------------- */
const XL = D.x0 + 0.12, ZP = 0.3, XP = -0.3;      // inside faces: left wall, the wall behind the till, the wall behind the ovens
function buildShell() {
  const { x0, x1, z0, z1, plinth: p, bench: b } = D, base = p.h, t = 0.12, top = D.slab;
  raise(plan(p.x0, p.x1, p.z0, p.z1, 0.8), 0, base, M.concrete);
  slab(b.x0, b.x1, 0, b.h, b.z0, b.z1, M.concrete);
  raise(plan(x0 - 0.02, 1.25, z0 - 0.02, 1.64, 0.6), top, D.roof, M.concrete);
  // gravel bed inside a low kerb
  raise(plan(x0, p.x1 - 0.06, z0, p.z1 - 0.06, 0.74), base, base + 0.006, M.gravel);
  { const o = plan(p.x0, p.x1, p.z0, p.z1, 0.8), i = plan(p.x0 + 0.05, p.x1 - 0.06, p.z0 + 0.05, p.z1 - 0.06, 0.74), s = new THREE.Shape(o.map(([x, z]) => new THREE.Vector2(x, -z))); s.holes.push(new THREE.Path(i.map(([x, z]) => new THREE.Vector2(x, -z)))); put(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }).rotateX(-Math.PI / 2), M.concrete), 0, base, 0); }
  const r = rng(17), n = 2400, peb = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), pbr('concrete', 0.35, { bare: true, flatShading: true, roughness: 0.95 }), n), o = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < n;) {
    const x = x0 + r() * (p.x1 - 0.08 - x0), z = z0 + r() * (p.z1 - 0.08 - z0), out = x > D.c.x && z > D.c.z ? Math.hypot(x - D.c.x, z - D.c.z) : Math.max(x - D.c.x, z - D.c.z);
    if (out < 0.44 || out > 0.68 + (x > D.c.x && z > D.c.z ? 0.02 : 0) || (z < -0.98 && x < 1.2)) continue;
    const s = 0.008 + r() * 0.013; o.position.set(x, base + 0.006 + s * 0.4, z); o.rotation.set(r() * 6, r() * 6, r() * 6); o.scale.set(s * 1.3, s * 0.8, s); o.updateMatrix(); peb.setMatrixAt(i, o.matrix); peb.setColorAt(i, c.setHSL(0.08, 0.05 + r() * 0.07, 0.16 + r() * 0.34, THREE.SRGBColorSpace)); i++;
  }
  peb.castShadow = peb.receiveShadow = true; peb.frustumCulled = false; world.add(peb);
  // walls: block outside, scuffed plaster inside
  slab(x0, x0 + t, base, top, z0, z1 - 0.01, M.plaster); slab(x0, x1, base, top, z0, z0 + t, M.plaster); slab(1.0, x1, base, top, z0, -1.64, M.plaster);
  const h = top - base, y = base + h / 2;
  decal(loadTex(A + 'wall-left.jpg'), z1 - z0 - 0.01, h, x0 - 0.002, y, (z0 + z1 - 0.01) / 2, -Math.PI / 2, { ...relief('wall-left', [1, 1], 1.3), side: THREE.FrontSide });
  decal(loadTex(A + 'wall-back.jpg'), x1 - x0, h, (x0 + x1) / 2, y, z0 - 0.002, Math.PI, { ...relief('wall-back', [1, 1], 1.3), side: THREE.FrontSide });
  // the brick patches carry on round the two corners
  const turn = (n, w, W, u, ...at2) => { const m = loadTex(A + n + '.jpg'); m.wrapS = THREE.RepeatWrapping; m.repeat.x = -w / W; m.offset.x = u; decal(m, w, h, ...at2, { ...relief(n, [-w / W, 1], 1.3, [u, 0]), side: THREE.FrontSide }); };
  turn('wall-left', t, z1 - z0 - 0.01, 1, x0 + t / 2, y, z1 - 0.008, 0); turn('wall-back', 0.16, x1 - x0, 0.16 / (x1 - x0), x1 + 0.002, y, -1.72, Math.PI / 2);
  // floor, timber lattice under the ceiling
  slab(XL, 1.0, base, base + 0.02, z0 + t, 1.3, M.floor); slab(XL, 0.62, 3.5, 3.52, z0 + t, 1.45, M.matte);
  for (let i = 0; i < 17; i++) slab(XL, 1.0, 3.40, 3.44, -0.95 + i * 0.145, -0.95 + i * 0.145 + 0.035, M.slat);
  for (let i = 0; i < 19; i++) slab(XL + 0.04 + i * 0.145, XL + 0.075 + i * 0.145, 3.44, 3.48, -1.0, 1.44, M.slat);
  // inner walls
  slab(XL, XP, base, 3.5, ZP - 0.06, ZP, M.inner); slab(XP - 0.06, XP, base, 3.5, z0 + t, ZP, M.inner); slab(XP, 1.0, base, 3.5, -1.06, -1.0, M.inner);
}

/* ---------------- Hand-painted sign on the left wall, under its lamp ---------------- */
function buildWallSign() {
  const x = D.x0, zc = -0.55, w = 2.02, h = w * 873 / 2463, y = 2.3, WL = D.z1 - D.z0 - 0.01, HL = D.slab - D.plinth.h, tex = loadTex(A + 'wallsign.png'); tex.anisotropy = 16;
  const m = decal(tex, w, h, x - 0.0045, y, zc, -Math.PI / 2, { ...relief('wall-left', [w / WL, h / HL], 1.3, [(zc - w / 2 - D.z0) / WL, (y - h / 2 - D.plinth.h) / HL]), roughness: 0.8, transparent: true, side: THREE.FrontSide, depthWrite: false }); addHotspot(m, 'about', 'Bagels, coffee, humanity');
  const wash = canvasTex(THREE, 512, 512, (g, W, H) => { const q = g.createRadialGradient(W / 2, H * 0.4, 20, W / 2, H * 0.5, W * 0.5); q.addColorStop(0, 'rgba(255,240,208,.42)'); q.addColorStop(0.62, 'rgba(255,232,190,.24)'); q.addColorStop(0.8, 'rgba(255,230,185,.07)'); q.addColorStop(1, 'rgba(255,230,185,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H); });
  const lit = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.75), new THREE.MeshBasicMaterial({ map: wash, transparent: true, depthWrite: false })); lit.rotation.y = -Math.PI / 2; lit.position.set(x - 0.0035, y - 0.05, zc); world.add(lit);
  // wall plate, bent arm and a ribbed shade tipped back at the wall
  const ly = 3.06, plate = cyl(0.062, 0.062, 0.024, M.black, 36); plate.rotation.z = Math.PI / 2; put(plate, x - 0.012, ly, zc + 0.16);
  world.add(tube([[x - 0.02, ly, zc + 0.16], [x - 0.09, ly + 0.03, zc + 0.15], [x - 0.2, ly + 0.07, zc + 0.08], [x - 0.27, ly + 0.05, zc + 0.02], [x - 0.28, ly - 0.03, zc]], 0.0095, M.black));
  const g = new THREE.Group(), sh = new THREE.Mesh(new THREE.LatheGeometry([[0.02, 0.1], [0.026, 0.075], [0.034, 0.062], [0.044, 0.03], [0.062, 0], [0.066, -0.004], [0.058, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 40), std({ color: '#161616', roughness: 0.45, metalness: 0.4, side: THREE.DoubleSide })); sh.castShadow = true; g.add(sh);
  for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, f = new THREE.Mesh(new THREE.BoxGeometry(0.0025, 0.036, 0.007), M.black); f.position.set(Math.cos(a) * 0.041, 0.047, Math.sin(a) * 0.041); f.rotation.y = -a; g.add(f); }
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.056, 32).rotateX(Math.PI / 2), glow('#fff3d6')); lens.position.y = 0.002; g.add(lens); g.position.set(x - 0.28, ly - 0.13, zc); g.rotation.z = 0.34; world.add(g);
  const s = new THREE.SpotLight('#ffe9c4', 5, 3.2, 0.95, 0.6, 1.4); s.position.set(x - 0.42, ly - 0.12, zc); s.target.position.set(x, y - 0.15, zc); world.add(s, s.target);
}

/* ---------------- Lit "BAGELRY" lightbox, sticking out from the left wall at the front corner ---------------- */
function buildBagelrySign() {
  const W = 0.74, H = 0.25, T = 0.1, y = 2.98, z = 1.54, G = new THREE.Group(), xc = D.x0 - 0.13 - W / 2; G.position.set(xc, y, z); world.add(G);
  const B = (...q) => rbox(...q, G), w2 = W / 2, h2 = H / 2, t2 = T / 2, f = 0.017;
  B(-w2, w2, h2 - f, h2, -t2, t2, 0.004, M.matte); B(-w2, w2, -h2, -h2 + f, -t2, t2, 0.004, M.matte); B(-w2, -w2 + f, -h2, h2, -t2, t2, 0.004, M.matte); B(w2 - f, w2, -h2, h2, -t2, t2, 0.004, M.matte);
  // milky panel: brighter along the tube, falling off to the corners
  const face = board(1536, 470, (g, w, h) => {
    g.fillStyle = '#eef0dc'; g.fillRect(0, 0, w, h); const q = g.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.58); q.addColorStop(0, 'rgba(255,255,246,1)'); q.addColorStop(0.55, 'rgba(252,253,236,.8)'); q.addColorStop(1, 'rgba(206,212,184,.55)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.fillStyle = '#191a18'; g.font = '500 232px "Montserrat", sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; const s = 'BAGELRY', gap = 13, tw = [...s].reduce((a, c) => a + g.measureText(c).width + gap, -gap); let x = (w - tw) / 2; for (const c of s) { g.fillText(c, x, h / 2 + 82); x += g.measureText(c).width + gap; }
  }); face.anisotropy = 16;
  for (const sd of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(W - f * 2, H - f * 2), new THREE.MeshBasicMaterial({ map: face, toneMapped: false })); m.position.z = sd * (t2 - 0.008); if (sd < 0) m.rotation.y = Math.PI; G.add(m); addHotspot(m, 'about', 'Bagelry'); }
  // wall plate with bolts, two square arms, and the power cable
  const px = D.x0 - xc; B(px - 0.012, px, -0.15, 0.15, -0.045, 0.045, 0.003, M.matte); for (const dy of [-0.07, 0.07]) B(w2 - 0.004, px - 0.006, dy - 0.012, dy + 0.012, -0.012, 0.012, 0.002, M.matte);
  for (const dy of [-0.128, 0.128]) for (const dz of [-0.028, 0.028]) { const b = cyl(0.0065, 0.0065, 0.006, M.steel, 6); b.rotation.z = Math.PI / 2; b.position.set(px - 0.014, dy, dz); G.add(b); }
  G.add(tube([[w2 - 0.05, h2 - 0.004, -0.02], [w2 - 0.03, h2 + 0.05, -0.022], [px - 0.03, h2 + 0.09, -0.024], [px - 0.007, h2 + 0.2, -0.024], [px - 0.007, D.slab - y - 0.02, -0.024]], 0.0045, M.rubber));
  // soft light spilling onto the brick beside it
  const wash = canvasTex(THREE, 256, 256, (g, w, h) => { const q = g.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2); q.addColorStop(0, 'rgba(250,250,220,.5)'); q.addColorStop(0.45, 'rgba(248,248,215,.18)'); q.addColorStop(1, 'rgba(248,248,215,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.9), new THREE.MeshBasicMaterial({ map: wash, transparent: true, depthWrite: false })); spill.rotation.y = -Math.PI / 2; spill.position.set(D.x0 - 0.004, y, z); world.add(spill);
}

/* ---------------- Back door and gas pipe ---------------- */
function buildBack() {
  const z = D.z0, base = D.plinth.h, a = 0.02, b = 0.8, h = 2.72;
  slab(a, b, base, h, z - 0.012, z + 0.02, M.door); for (const x of [a - 0.035, b]) slab(x, x + 0.035, base, h + 0.035, z - 0.035, z + 0.01, M.meter); slab(a, b, h, h + 0.035, z - 0.035, z + 0.01, M.meter);
  slab(b - 0.105, b - 0.055, 1.5, 1.74, z - 0.022, z - 0.01, M.steel); slab(b - 0.2, b - 0.07, 1.645, 1.665, z - 0.062, z - 0.046, M.steel); slab(b - 0.09, b - 0.07, 1.645, 1.665, z - 0.06, z - 0.02, M.steel); { const k = cyl(0.014, 0.014, 0.012, M.brass, 16); k.rotation.x = Math.PI / 2; put(k, b - 0.08, 1.545, z - 0.026); }
  for (const y of [0.8, 1.62, 2.45]) put(cyl(0.012, 0.012, 0.11, M.steel, 12), a - 0.004, y, z - 0.03);
  const Z = z - 0.075, pipe = (pts) => { world.add(tube(pts.map(([x, y, q = Z]) => [x, y, q]), 0.022, M.gas, { sharp: true })); };
  pipe([[-0.24, 1.78, z], [-0.24, 1.78], [-1.24, 1.78], [-1.24, 1.93], [-1.36, 1.93], [-1.36, 1.6]]); pipe([[-1.52, 1.6], [-1.52, 1.86], [-1.66, 1.86], [-1.66, 2.86], [-1.66, 2.86, z]]);
  for (const [x, y, v] of [[-0.62, 1.78, 0], [-1.02, 1.78, 0], [-1.36, 1.74, 1], [-1.52, 1.72, 1], [-1.66, 2.1, 1], [-1.66, 2.6, 1]]) { const k = cyl(0.032, 0.032, 0.03, M.gas, 20); if (!v) k.rotation.z = Math.PI / 2; put(k, x, y, Z); }
  for (const x of [-0.45, -0.85]) { slab(x - 0.012, x + 0.012, 1.745, 1.815, Z - 0.004, z, M.meter); }
  slab(-1.61, -1.27, 1.33, 1.6, z - 0.16, z - 0.01, M.meter); slab(-1.62, -1.26, 1.6, 1.612, z - 0.17, z - 0.01, M.brushed);
  decal(board(256, 160, (g, w, H) => { g.fillStyle = '#e9e7e0'; g.fillRect(0, 0, w, H); g.fillStyle = '#151515'; g.fillRect(22, 26, 212, 58); g.fillStyle = '#f4f1ea'; g.font = '700 46px "Space Mono", monospace'; g.textAlign = 'center'; g.fillText('016079', w / 2, 71); g.fillStyle = '#333'; g.font = '700 26px "Space Mono", monospace'; g.fillText('GAS  m³', w / 2, 128); }), 0.18, 0.11, -1.44, 1.48, z - 0.162, Math.PI);
  slab(-1.27, -1.2, 1.915, 1.945, Z - 0.05, Z - 0.03, std({ color: '#b3201c', roughness: 0.45 }));
}

/* ---------------- Counter ---------------- */
function buildCounter() {
  const base = D.plinth.h, top = D.counter, xs = XL, ze = -0.98;
  const path = (r) => bend(r, xs, ze).map(([a, b]) => [a, b]);
  raise([...path(0.44), [0.62, ze], [0.62, 1.0], [xs, 1.0]], base, top - 0.055, M.plaster);
  raise([...path(0.56), [0.56, ze], [0.56, 0.96], [xs, 0.96]], top - 0.055, top, M.wood);
  const paper = (u, v) => ({ ...relief('paper', [0.7, 1], 1, [u, v]), side: THREE.FrontSide }), z = D.c.z + 0.4425, post = (n, x, y) => decal(loadTex(A + n + '.jpg'), 0.45, 0.638, x, y, z, 0, paper(x * 3.7, y * 2.3));
  post('p02', -0.31, 1.655); post('p12', -0.31, 1.005); post('p00', 0.165, 1.655); post('p15', 0.165, 1.005);
  { const s = D.c.x - xs; wrap(0.4425, xs, ze, s - 0.225, s + 0.575, 0.72, 0.72 + 0.8 * 1700 / 1100, std({ map: loadTex(A + 'aujus.jpg'), roughness: 0.6 })); }
  // St. Ali coffee list, marker on pegboard
  const peg = board(820, 1330, (g, w, h) => {
    g.fillStyle = '#c79d68'; g.fillRect(0, 0, w, h); const r = rng(8); for (let i = 0; i < 1500; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,230,180,.10)' : 'rgba(90,55,20,.09)'; g.fillRect(r() * w, r() * h, 3 + r() * 18, 1.5); }
    g.fillStyle = 'rgba(80,48,18,.42)'; for (let y = 14; y < h; y += 20) for (let x = 14; x < w; x += 20) { g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); }
    const f = (s) => (g.font = `${s}px "Permanent Marker", cursive`); g.fillStyle = '#191510'; g.textAlign = 'center'; f(62); g.fillText('ST. ALI COFFEE', w / 2, 92); f(46); g.textAlign = 'right'; g.fillText('HOT', 610, 162); g.fillText('ICED', 768, 162);
    const rows = [['BLACK', '5.5', '6.5'], ['WHITE', '6.5', '7.5'], ['MOCHA', '7.0', '8.0'], ['PICCOLO'], ['CHAI', '7.0', '8.0'], ['DIRTY CHAI', '8.0', '9.0'], ['DOUBLE ESPRESSO', '4.5'], ['CHOCOLATE', '7.0', '8.0'], ['BLACK TEA', '3.0', '4.0'], null, ['ICED TEA', '', '4.5'], ['HOUSE LEMONADE', '', '6.5'], ['AVO SMOOTHIE'], ['FRESH OJ', '', '6.6']];
    rows.forEach((q, i) => { const y = 236 + i * 76; f(48); if (!q) { g.textAlign = 'center'; g.fillText('DRINKS', w / 2, y); return; } g.textAlign = 'left'; g.fillText(q[0], 48, y, 440); g.textAlign = 'right'; if (q[1]) g.fillText(q[1], 610, y); if (q[2]) g.fillText(q[2], 760, y); });
  });
  slab(-1.4, -0.6, 0.67, 1.97, z - 0.004, z + 0.012, M.kraft); const pb = decal(peg, 0.8, 1.3, -1.0, 1.32, z + 0.0135, 0, { roughness: 0.85, side: THREE.FrontSide }); { const q = relief('kraft', [2, 3.2]); Object.assign(pb.material, q, { needsUpdate: true }); } addHotspot(pb, 'menu', 'Coffee by St. Ali');
  // steel stools
  for (const [x, zz, a] of [[1.29, 0.42, 0.06], [1.29, -0.08, -0.05], [1.29, -0.58, 0.04]]) {
    const g = new THREE.Group(), sh = new THREE.Shape(), w = 0.135, q = 0.045; sh.moveTo(-w + q, -w); sh.lineTo(w - q, -w); sh.quadraticCurveTo(w, -w, w, -w + q); sh.lineTo(w, w - q); sh.quadraticCurveTo(w, w, w - q, w); sh.lineTo(-w + q, w); sh.quadraticCurveTo(-w, w, -w, w - q); sh.lineTo(-w, -w + q); sh.quadraticCurveTo(-w, -w, -w + q, -w);
    const hole = new THREE.Path(); hole.absarc(0, 0, 0.02, 0, 6.283); sh.holes.push(hole); const H = 0.98, seat = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3 }).rotateX(-Math.PI / 2), M.worn); seat.position.y = H; g.add(seat);
    const dish = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.0035, 8, 48).rotateX(Math.PI / 2), M.worn); dish.position.y = H + 0.03; g.add(dish); const lip = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.004, 8, 24).rotateX(Math.PI / 2), M.worn); lip.position.y = H + 0.03; g.add(lip);
    const ap = new THREE.Mesh(new THREE.CylinderGeometry(0.182, 0.196, 0.075, 4, 1, true).rotateY(Math.PI / 4), M.worn); ap.position.y = H - 0.035; g.add(ap);
    const P = (sx, sz, y) => { const k = 0.112 + (H - y) * 0.052; return [sx * k, y, sz * k]; };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const A3 = new THREE.Vector3(...P(sx, sz, 0)), B3 = new THREE.Vector3(...P(sx, sz, H)), m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.014, A3.distanceTo(B3), 4), M.worn); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B3.clone().sub(A3).normalize()); m.position.copy(A3).add(B3).multiplyScalar(0.5); g.add(m); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.03, 12), M.rubber); f.position.set(...P(sx, sz, 0.012)); g.add(f); for (const [ox, oz] of [[0.012, 0], [0, 0.012]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 10, 8), M.steel); const q = P(sx, sz, H - 0.045); b.position.set(q[0] + sx * (ox + 0.012), q[1], q[2] + sz * (oz + 0.012)); g.add(b); } }
    for (const [y, e] of [[0.3, 1], [0.56, 0]]) { const s = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; if (e) s.forEach((u, i) => bar(P(...u, y), P(...s[(i + 1) % 4], y), 0.008, M.worn, g)); else { bar(P(-1, -1, y), P(1, 1, y), 0.007, M.worn, g); bar(P(-1, 1, y), P(1, -1, y), 0.007, M.worn, g); } }
    g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); g.position.set(x, base + 0.012, zz); g.rotation.y = a; world.add(g);
  }
}

/* ---------------- Fascia: BAGELRY and the wrap-around menu ---------------- */
function buildFascia() {
  const y0 = 3.33, y1 = D.slab, xs = XL, ze = -0.96, m0 = 3.05, mh = y1 - 0.02 - m0;
  ring(0.42, 0.54, xs, ze, y0, y1, M.matte);
  const W = 0.6 - xs, face = decal(board(1900, Math.round(1900 * (y1 - y0) / W), (g, w, h) => {
    g.fillStyle = '#121111'; g.fillRect(0, 0, w, h); g.fillStyle = '#f6f3ec'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = '340px "Anton", sans-serif'; g.fillText('BAGELRY', 110, h * 0.79, 850);
    g.font = '64px "Archivo Black", sans-serif'; ['KEEPS US WIDE AWAKE', 'AND MAKES TWO MEN', 'FEEL GOOD – ALL DAY', '& ALL NIGHT'].forEach((s, i) => g.fillText(s, 1050, h * 0.27 + i * 88, 790));
  }), W, y1 - y0, (xs + 0.6) / 2, (y0 + y1) / 2, D.c.z + 0.5425, 0, { roughness: 0.6, side: THREE.FrontSide }); addHotspot(face, 'about', 'Two Men Bagel House');
  // printed menu on its own curved black tray, lit from the front
  const r = 0.575, x = 0.56, len = mh * BOARD.W / BOARD.H, zEnd = D.c.z - (len - (D.c.x - x) - r * Math.PI / 2);
  ring(0.5, r - 0.004, x - 0.012, zEnd - 0.012, m0 - 0.016, y1, M.black);
  const tex = board(BOARD.W, BOARD.H, (g) => drawBoard(g)); tex.anisotropy = 16;
  const m = wrap(r, x, zEnd, 0, len, m0, m0 + mh, new THREE.MeshBasicMaterial({ map: tex, color: '#efece6', toneMapped: false, side: THREE.DoubleSide })); m.name = 'menu'; addHotspot(m, 'menu', 'G.O.A.T menu');
}

/* ---------------- Neon ---------------- */
// strokes are in units of the sign's width; the halo is painted on the wall behind
function neon(strokes, w, r, { sharp = false } = {}) {
  const g = new THREE.Group(), red = glow('#ff4326'), core = glow('#fff1e6'), all = strokes.flat(), ax = all.map((p) => p[0]), ay = all.map((p) => p[1]), pad = 0.16;
  const X0 = Math.min(...ax) - pad, X1 = Math.max(...ax) + pad, Y0 = Math.min(...ay) - pad, Y1 = Math.max(...ay) + pad, K = 520;
  const halo = canvasTex(THREE, Math.round((X1 - X0) * K), Math.round((Y1 - Y0) * K), (c) => { c.lineCap = c.lineJoin = 'round'; for (const [b, l, a] of [[34, 70, 0.55], [12, 30, 0.75]]) { c.filter = `blur(${b}px)`; c.strokeStyle = `rgba(255,52,22,${a})`; c.lineWidth = l; for (const s of strokes) { c.beginPath(); s.forEach(([x, y]) => c.lineTo((x - X0) * K, (Y1 - y) * K)); c.stroke(); } } c.filter = 'none'; });
  const h = new THREE.Mesh(new THREE.PlaneGeometry((X1 - X0) * w, (Y1 - Y0) * w), new THREE.MeshBasicMaterial({ map: halo, transparent: true, depthWrite: false, toneMapped: false })); h.position.set((X0 + X1) / 2 * w, (Y0 + Y1) / 2 * w, 0.004); g.add(h);
  for (const s of strokes) { const f = (z) => s.map(([x, y]) => [x * w, y * w, z]); g.add(tube(f(0.026), r, red, { sharp: sharp || s === ARROW })); g.add(tube(f(0.026 + r * 0.6), r * 0.62, core, { sharp: sharp || s === ARROW })); }
  return g;
}
function buildPillar() {
  const px = 1.1, z0 = -1.64, z1 = -0.98, zc = (z0 + z1) / 2, w = 0.42; slab(0.98, px, D.plinth.h, D.slab, z0, z1, M.plaster);
  const g = neon([...PICKUP, ARROW], w, 0.0068), fill = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(ARROW.map(([x, y]) => new THREE.Vector2(x * w, y * w)))), glow('#e0200f')); fill.position.z = 0.009; g.add(fill);
  g.rotation.y = Math.PI / 2; g.position.set(px, 3.56, zc); world.add(g);
  const hit = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.2), new THREE.MeshBasicMaterial({ visible: false })); hit.rotation.y = Math.PI / 2; hit.position.set(px + 0.05, 3.25, zc); world.add(hit); addHotspot(hit, 'order', 'Pick up here');
  slab(px, px + 0.008, 1.62, 2.5, zc - 0.285, zc + 0.285, M.matte); decal(loadTex(A + 'aujus.jpg'), 0.57, 0.88, px + 0.0095, 2.06, zc, Math.PI / 2, { roughness: 0.6, side: THREE.FrontSide });
  const l = new THREE.PointLight('#ff3a20', 1.5, 1.7, 2); l.position.set(px + 0.35, 3.2, zc); world.add(l);
}

/* ---------------- Rooftop letters ---------------- */
function buildLetters() {
  const L = D.letters, mat = pbr('powder', 3.3, { bare: true, color: '#161616', roughness: 0.72 }), g = new THREE.Group();
  for (const s of LETTERS) {
    const path = (pts) => pts.map(([x, y]) => new THREE.Vector2(x * L.w, y * L.w)), shape = new THREE.Shape(path(s.o)); s.h.forEach((h) => shape.holes.push(new THREE.Path(path(h))));
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: L.depth, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.008, bevelSegments: 2 }), mat); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  g.rotation.y = Math.PI / 2; g.position.set(L.x - L.depth / 2, D.roof + 0.03, L.z0); world.add(g);
  slab(L.x - 0.02, L.x + 0.02, D.roof, D.roof + 0.05, L.z0 - L.w + 0.05, L.z0 - 0.05, M.black);
}

/* ---------------- Ferns and trailing plants ---------------- */
function buildPlants() {
  const r = rng(61), lots = { fern: [], ivy: [] }, stems = [], T = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), U = new THREE.Vector3(), V3 = new THREE.Vector3(), W3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  // a frond leaves p heading along angle a, arches over and falls; leaflets sit in pairs down its spine
  const frond = (p, a, len, { lift = 0.7, fall = -1.5, arch = 0.45, leaf = 0.05, gap = 0.0125, kind = 'fern' } = {}) => {
    const n = Math.floor(len / gap), pos = new THREE.Vector3(...p), hx = Math.cos(a), hz = Math.sin(a), tw = (r() - 0.5) * 0.5, tone = r(); let prev = pos.clone();
    for (let i = 0; i <= n; i++) {
      const t = i / n, th = lift + (fall - lift) * Math.min(1, Math.pow(t / arch, 0.8)) + Math.sin(t * 9 + tone * 6) * 0.05; T.set(hx * Math.cos(th), Math.sin(th), hz * Math.cos(th)); pos.addScaledVector(T, gap);
      if (i % 3 === 0) { stems.push([prev.clone(), pos.clone(), 0.0022 * (1 - t * 0.7)]); prev = pos.clone(); }
      S.set(-hz, 0, hx).applyAxisAngle(T, tw * t); N.crossVectors(S, T).normalize();
      if (r() < 0.025) continue; const l = leaf * Math.min(1, 0.4 + t * 5) * Math.pow(1 - t, 0.5) * (0.8 + r() * 0.36) + 0.005;
      for (const s of kind === 'fern' ? [-1, 1] : [i % 2 ? 1 : -1]) {
        U.copy(S).multiplyScalar(s).addScaledVector(T, 0.3 + r() * 0.24 + t * 0.35).addScaledVector(N, -0.1 + (r() - 0.5) * 0.5).normalize(); V3.crossVectors(U, N).normalize(); W3.crossVectors(V3, U);
        lots[kind].push([new THREE.Matrix4().makeBasis(V3.clone().multiplyScalar(l), U.clone().multiplyScalar(l), W3.clone().multiplyScalar(l)).setPosition(pos), t, tone]);
      }
    }
  };
  // greenery along the top of the left wall, kept short over the painted sign
  for (let k = 0; k < 10; k++) { const z = -1.56 + k * 0.33, big = 0.5 + 0.5 * Math.abs(Math.sin(k * 1.9 + 0.6)), long = z > 1 ? 0.42 : z > 0.62 ? 0.95 : 0.62; for (let i = 0; i < 18; i++) frond([D.x0 - 0.005, D.slab - 0.05 - r() * 0.05, z + (r() - 0.5) * 0.24], Math.PI + (r() - 0.5) * 2.1, (0.3 + r() * 0.62) * (0.7 + big * 0.6) * long, { arch: 0.24 + r() * 0.16, leaf: 0.05 + r() * 0.016 }); }
  // the garland hanging down the counter by the coffee list
  for (let i = 0; i < 46; i++) { const lvl = i < 24 ? 0 : (i - 24) * 0.042; frond([-1.68 + (r() - 0.5) * 0.17, 2.13 - lvl, 1.5], Math.PI / 2 + 0.15 + (r() - 0.5) * 1.8, Math.min(0.42 + r() * 0.75, 1.42 - lvl), { lift: 0.9 - lvl * 0.6, arch: 0.18 + r() * 0.16, leaf: 0.05 + r() * 0.014 }); }
  // ferns in baskets over the till, with silver trailing ivy between
  const coir = pbr('coir', [2, 1], { depth: 1.2 });
  const pot = (x, y, z) => { put(new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 12, 0, 6.283, Math.PI / 2, Math.PI / 2), coir), x, y, z); put(new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.004, 8, 36).rotateX(Math.PI / 2), M.black), x, y, z); put(cyl(0.082, 0.082, 0.008, M.bark, 24), x, y - 0.004, z); for (let i = 0; i < 3; i++) { const a = i * 2.1; bar([x + Math.cos(a) * 0.083, y, z + Math.sin(a) * 0.083], [x, 3.4, z], 0.0018, M.black); } };
  for (const [x, z] of [[-1.55, 0.52], [-0.52, 0.55], [0.32, -0.72]]) { const y = 3.12; pot(x, y, z); for (let i = 0; i < 26; i++) frond([x, y + 0.01, z], i / 26 * 6.283 + r() * 0.3, 0.24 + r() * 0.26, { lift: 1.0 - r() * 0.7, fall: -1.25, arch: 0.8, leaf: 0.042 }); }
  for (const [x, z] of [[-1.2, 0.45], [-0.85, 0.45]]) { const y = 3.16; pot(x, y, z); for (let i = 0; i < 9; i++) frond([x, y + 0.01, z], i / 9 * 6.283, 0.2 + r() * 0.26, { lift: 0.5, arch: 0.35, leaf: 0.05, gap: 0.017, kind: 'ivy' }); }
  // a frond leaflet: narrow, scalloped and folded along its rib, tip drooping. ivy: a cupped, pointed heart
  const leafGeo = (half, NU, NV, fold, droop) => { const p = [], u = [], ix = []; for (let b = 0; b <= NV; b++) for (let a = 0; a <= NU; a++) { const v = b / NV, x = a / NU * 2 - 1, w = half(v) ; p.push(x * w, v, Math.abs(x) * w * fold - v * v * droop); u.push(0.5 + x * 0.5, v); } for (let b = 0; b < NV; b++) for (let a = 0; a < NU; a++) { const q = b * (NU + 1) + a; ix.push(q, q + 1, q + NU + 1, q + 1, q + NU + 2, q + NU + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  const skin = (kind, bump) => { const t = canvasTex(THREE, 128, 256, (g, w, h) => {
    const q = rng(kind === 'fern' ? 7 : 8); g.fillStyle = bump ? '#808080' : '#c9cfb6'; g.fillRect(0, 0, w, h);
    if (!bump) { const e = g.createLinearGradient(0, h, 0, 0); e.addColorStop(0, '#97a37c'); e.addColorStop(0.5, '#d6dcc0'); e.addColorStop(1, '#f3f3cf'); g.fillStyle = e; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = q() > 0.5 ? 'rgba(255,255,220,.12)' : 'rgba(30,50,15,.14)'; g.beginPath(); g.ellipse(q() * w, q() * h, 1 + q() * 5, 2 + q() * 9, 0, 0, 7); g.fill(); } if (kind === 'ivy') { g.strokeStyle = 'rgba(255,255,244,.75)'; g.lineWidth = 16; g.strokeRect(0, 0, w, h); } for (const x of [0, w]) { const s2 = g.createLinearGradient(x, 0, x ? x - 22 : 22, 0); s2.addColorStop(0, 'rgba(52,66,20,.42)'); s2.addColorStop(1, 'rgba(52,66,20,0)'); if (kind === 'fern') { g.fillStyle = s2; g.fillRect(0, 0, w, h); } } }
    const n = kind === 'fern' ? 15 : 7; for (let i = 0; i < n; i++) for (const sd of [-1, 1]) { const y = h - (i + 0.4) * h / n; g.strokeStyle = bump ? '#d6d6d6' : 'rgba(58,78,28,.4)'; g.lineWidth = bump ? 4 : 2.2; g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + sd * 24, y - 5, w / 2 + sd * 62, y - (kind === 'fern' ? 18 : 40)); g.stroke(); }
    g.strokeStyle = bump ? '#ffffff' : 'rgba(246,248,208,.9)'; g.lineWidth = bump ? 9 : 5; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 6); g.stroke(); }); if (bump) t.colorSpace = THREE.NoColorSpace; return t; };
  const leafMaps = (kind) => { const src = skin(kind, true).image, w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data, at = (x, y) => d[(Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4] / 255, blur = (x, y) => (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1) + at(x, y) * 2) / 6, mk = (px) => { const t = canvasTex(THREE, w, h, (g) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) im.data.set([...px(x, y), 255], (y * w + x) * 4); g.putImageData(im, 0, 0); }); t.colorSpace = THREE.NoColorSpace; return t; };
    const normalMap = mk((x, y) => { const a = (blur(x + 1, y) - blur(x - 1, y)) * 1.5, b = (blur(x, y + 1) - blur(x, y - 1)) * 1.5, q = 1 / Math.hypot(a, b, 1); return [(-a * q * 0.5 + 0.5) * 255, (b * q * 0.5 + 0.5) * 255, (q * 0.5 + 0.5) * 255]; }), orm = mk((x, y) => { const v = blur(x, y); return [170 + v * 85, 150 - v * 62, 0]; }); return { normalMap, aoMap: orm, roughnessMap: orm, roughness: 1 }; };
  const c = new THREE.Color();
  for (const [kind, geo] of [['fern', leafGeo((v) => 0.155 * Math.pow(Math.sin(Math.min(1, 0.12 + v * 0.9) * Math.PI), 0.55) * (v === 1 ? 0.12 : 1) * (1 - v * 0.42), 2, LITE ? 3 : 4, 0.5, 0.2)], ['ivy', leafGeo((v) => v < 0.28 ? 0.46 * Math.sqrt(Math.sin(v / 0.28 * Math.PI / 2)) : 0.46 * Math.pow(Math.max(0, Math.cos((v - 0.28) / 0.72 * Math.PI / 2)), 0.85), LITE ? 2 : 4, LITE ? 4 : 7, 0.35, 0.28)]]) {
    const lot = lots[kind], im = new THREE.InstancedMesh(geo, std({ map: skin(kind), ...leafMaps(kind), side: THREE.DoubleSide, emissive: kind === 'fern' ? '#0c1a04' : '#0a100a', emissiveIntensity: 0.7 }), lot.length);
    // deep green at the crown, fresher towards the tips; now and then a frond has gone yellow or brown
    lot.forEach(([m, t, k], i) => { im.setMatrixAt(i, m); const dry = k > 0.95 ? 1 : k > 0.9 ? t : 0, j = r(); im.setColorAt(i, kind === 'fern' ? (dry * j > 0.3 ? c.setHSL(0.095 + j * 0.05, 0.45, 0.3 + j * 0.14, THREE.SRGBColorSpace) : c.setHSL(0.245 + k * 0.055 - t * 0.035, 0.42 + k * 0.16, 0.2 + t * 0.15 + k * 0.1 + j * 0.07, THREE.SRGBColorSpace)) : c.setHSL(0.33 + j * 0.06, 0.16 + k * 0.1, 0.5 + j * 0.24, THREE.SRGBColorSpace)); });
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; world.add(im);
  }
  const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5), std({ color: '#4a5226', roughness: 0.85 }), stems.length), o = new THREE.Object3D();
  stems.forEach(([a, b, q], i) => { const d = b.clone().sub(a), l = Math.max(d.length(), 1e-4); o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(up, d.divideScalar(l)); o.scale.set(q, l, q); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.frustumCulled = false; world.add(im);
}

/* ---------------- Inside ---------------- */
function buildInside() {
  const r = rng(12), G = new THREE.Group(); world.add(G);
  const on = (m, x, y, z) => put(m, x, y, z, G), S = (...a) => slab(...a, G), fl = D.plinth.h + 0.02, cy = D.counter, ry = Math.PI / 2;
  const pic = (n, w, h, x, y, z, a = 0) => decal(loadTex(A + n + '.jpg'), w, h, x, y, z, a, { color: '#c9c9c9', ...relief('paper', [w * 1.5, h * 1.5], 0.7, [x, y]), roughness: 0.75, side: THREE.FrontSide });
  const framed = (n, w, h, x, y, z) => { S(x - w / 2 - 0.022, x + w / 2 + 0.022, y - h / 2 - 0.022, y + h / 2 + 0.022, z, z + 0.022, M.black); pic(n, w, h, x, y, z + 0.0235); };

  /* left wall: the hands-and-bagel mural on black */
  S(XL, XL + 0.006, fl, 3.4, ZP, 1.46, M.matte); pic('mural', 1.14, 1.35, XL + 0.0075, 2.62, 0.885, ry);
  /* behind the till: The Holey Grail, portraits, sticker fridge */
  const gr = neon(GRAIL, 0.8, 0.006); gr.position.set(-1.385, 2.51, ZP); G.add(gr); const gl = new THREE.PointLight('#ff4a2a', 1.3, 1.5, 2); gl.position.set(-1.38, 2.5, ZP + 0.3); G.add(gl);
  const hit = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.32), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(-1.385, 2.51, ZP + 0.06); world.add(hit); addHotspot(hit, 'about', 'The Holey Grail');
  framed('afro', 0.36, 0.595, -1.5, 1.98, ZP); pic('foie', 0.27, 0.3825, -1.1, 2.09, ZP + 0.004); S(-0.963, -0.72, 1.8985, 2.2815, ZP, ZP + 0.003, std({ color: '#c7381d', roughness: 0.7 }));
  const B = (...q) => rbox(...q, G); B(-0.8, -0.32, fl, 2.3, ZP + 0.005, ZP + 0.27, 0.012, M.brushed);
  for (const [x0, x1] of [[-0.8, -0.523], [-0.517, -0.32]]) B(x0 + 0.002, x1 - 0.002, 0.72, 2.292, ZP + 0.272, ZP + 0.3, 0.006, M.brushed);
  { const fr = loadTex(A + 'fridge.jpg'); fr.anisotropy = 16; decal(fr, 0.476, 0.436, -0.56, 2.068, ZP + 0.3015, 0, { color: '#e2e2e2', ...relief('fridge'), envMapIntensity: 1.2, side: THREE.FrontSide }); }
  for (const x of [-0.55, -0.49]) { bar([x, 1.42, ZP + 0.335], [x, 1.8, ZP + 0.335], 0.008, M.steel, G); for (const y of [1.45, 1.77]) bar([x, y, ZP + 0.3], [x, y, ZP + 0.335], 0.006, M.steel, G); }
  S(-1.8, -0.82, fl, 1.42, ZP + 0.005, ZP + 0.34, M.black); S(-1.8, -0.82, 1.42, 1.45, ZP, ZP + 0.36, M.steel);
  for (let t = 0; t < 4; t++) for (let k = 0; k < 6 + (t * 3) % 5; k++) on(cyl(0.04, 0.03, 0.03, t % 2 ? M.kraft : M.white, 18), -1.7 + t * 0.1, 1.47 + k * 0.021, ZP + 0.2);

  /* kitchen on the pick-up side: stacked deck ovens under a hood */
  const oz0 = -0.9, oz1 = -0.12, ox = 0.24; B(XP, ox, 0.68, 1.62, oz0, oz1, 0.01, M.brushed); for (const z of [oz0 + 0.06, oz1 - 0.06]) on(cyl(0.02, 0.024, 0.13, M.steel, 20), ox - 0.06, fl + 0.065, z);
  const screw = (x, y, z) => { const k = cyl(0.0065, 0.0065, 0.004, M.chrome, 14); k.rotation.z = ry; on(k, x, y, z); }, fire = canvasTex(THREE, 256, 96, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#5a1d08'); q.addColorStop(0.55, '#c9611c'); q.addColorStop(1, '#ffbf66'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(40,12,4,.75)'; for (let i = 0; i < 5; i++) g.fillRect(0, 60 + i * 7, w, 1.6); });
  const dial = board(160, 384, (g, w, h) => { g.fillStyle = '#17181a'; g.fillRect(0, 0, w, h); g.fillStyle = '#2b0a06'; g.fillRect(24, 22, 112, 54); g.fillStyle = '#ff5a36'; g.textAlign = 'center'; g.font = '700 42px "Space Mono", monospace'; g.fillText('260°', w / 2 + 4, 64); g.strokeStyle = '#d8dadc'; g.lineWidth = 3; for (const y of [150, 238, 326]) for (let i = 0; i < 9; i++) { const a = -2.3 + i * 0.575; g.beginPath(); g.moveTo(w / 2 + Math.sin(a) * 42, y - Math.cos(a) * 42); g.lineTo(w / 2 + Math.sin(a) * 50, y - Math.cos(a) * 50); g.stroke(); } });
  for (const y of [1.63, 2.08]) {
    B(XP, ox, y, y + 0.43, oz0, oz1, 0.014, M.brushed); const dz0 = oz0 + 0.035, dz1 = oz1 - 0.2; B(ox - 0.004, ox + 0.022, y + 0.05, y + 0.345, dz0, dz1, 0.008, M.steel);
    S(ox + 0.021, ox + 0.0235, y + 0.085, y + 0.265, dz0 + 0.06, dz1 - 0.06, M.black); const f = new THREE.Mesh(new THREE.PlaneGeometry(dz1 - dz0 - 0.14, 0.15), glow('#ffffff')); f.material.map = fire; f.rotation.y = ry; f.position.set(ox + 0.0245, y + 0.175, (dz0 + dz1) / 2); G.add(f); S(ox + 0.026, ox + 0.0275, y + 0.09, y + 0.26, dz0 + 0.065, dz1 - 0.065, M.glass).castShadow = false;
    bar([ox + 0.058, y + 0.31, dz0 + 0.05], [ox + 0.058, y + 0.31, dz1 - 0.05], 0.0095, M.steel, G); for (const z of [dz0 + 0.075, dz1 - 0.075]) bar([ox + 0.02, y + 0.31, z], [ox + 0.058, y + 0.31, z], 0.007, M.steel, G);
    S(ox, ox + 0.004, y + 0.04, y + 0.39, oz1 - 0.172, oz1 - 0.026, M.black); decal(dial, 0.146, 0.35, ox + 0.0048, y + 0.215, oz1 - 0.099, ry, { roughness: 0.4, side: THREE.FrontSide });
    for (const v of [0.253, 0.173, 0.093]) { const k = cyl(0.019, 0.022, 0.024, M.chrome, 28); k.rotation.z = -ry; on(k, ox + 0.016, y + v, oz1 - 0.099); S(ox + 0.027, ox + 0.0295, y + v, y + v + 0.017, oz1 - 0.1005, oz1 - 0.0975, M.black); }
    for (let i = 0; i < 9; i++) S(XP + 0.08 + i * 0.045, XP + 0.105 + i * 0.045, y + 0.33, y + 0.342, oz1 - 0.001, oz1 + 0.0012, M.black);
    for (const [a2, b2] of [[y + 0.02, oz0 + 0.02], [y + 0.41, oz0 + 0.02], [y + 0.02, oz1 - 0.014], [y + 0.41, oz1 - 0.014]]) screw(ox + 0.001, a2, b2);
  }
  { const hs = new THREE.Shape([[0, 0], [0.7, 0], [0.7, 0.09], [0.28, 0.42], [0, 0.42]].map(([a, b]) => new THREE.Vector2(a, b))), m = new THREE.Mesh(new THREE.ExtrudeGeometry(hs, { depth: 0.95, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }), M.brushed); on(m, XP, 2.86, -0.98);
    bar([XP + 0.706, 2.858, -0.985], [XP + 0.706, 2.858, -0.025], 0.008, M.steel, G); for (let i = 0; i < 3; i++) { const z = -0.95 + i * 0.31; S(XP + 0.08, XP + 0.62, 2.85, 2.853, z, z + 0.27, M.steel); for (let k = 0; k < 9; k++) S(XP + 0.1 + k * 0.057, XP + 0.125 + k * 0.057, 2.848, 2.851, z + 0.02, z + 0.25, M.black); } }
  // cartons and tote beside the ovens
  const carton = board(512, 512, (g, w, h) => { g.fillStyle = '#b98c58'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(235,215,180,.4)'; g.fillRect(w * 0.42, 0, 80, h); g.fillStyle = '#a5281e'; g.textAlign = 'left'; g.font = '96px "Archivo Black", sans-serif'; g.fillText('ZAPPY', 40, 130); g.fillStyle = '#2a1d12'; g.font = '700 42px "Space Mono", monospace'; g.fillText('Cocktail Napkin', 40, 200, 420); for (let i = 0; i < 26; i++) g.fillRect(60 + i * 8, 340, 2 + (i * 7) % 5, 100); g.font = '56px "Archivo Black", sans-serif'; g.fillText('SG', 330, 415); });
  const cm = std({ map: carton, ...relief('kraft', [0.7, 0.7]) }); for (const [x, y, z, s] of [[-0.14, 1.92, 0.1, 0.27], [-0.14, 2.2, 0.1, 0.27]]) on(new THREE.Mesh(new THREE.BoxGeometry(s, s, s), cm), x, y, z); S(-0.28, 0.0, fl, 1.78, -0.04, 0.24, M.kraft);
  /* portrait next to the pick-up pillar */
  framed('woman', 0.43, 0.708, 0.68, 2.56, -1.0);

  /* wire-cage pendants */
  const cage = (x, y, z) => {
    const prof = [[0.035, 0.135], [0.1, 0.13], [0.128, 0.085], [0.13, 0], [0.128, -0.085], [0.1, -0.125]];
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, m = tube(prof.map(([q, v]) => [x + Math.cos(a) * q, y + v, z + Math.sin(a) * q]), 0.0022, M.brass); m.traverse((o) => (o.castShadow = true)); G.add(m); }
    for (const [q, v] of [[0.035, 0.135], [0.118, 0.105], [0.13, 0.05], [0.13, 0], [0.13, -0.05], [0.118, -0.105], [0.1, -0.125]]) on(new THREE.Mesh(new THREE.TorusGeometry(q, 0.0024, 6, 40).rotateX(Math.PI / 2), M.brass), x, y + v, z);
    on(cyl(0.02, 0.024, 0.06, M.black, 20), x, y + 0.115, z); bar([x, y + 0.14, z], [x, 3.42, z], 0.004, M.black, G); const b = new THREE.Mesh(new THREE.SphereGeometry(0.034, 20, 16), glow('#ffe3ae')); b.scale.y = 1.3; b.position.set(x, y + 0.045, z); G.add(b);
    const s = new THREE.Sprite(halo); s.scale.setScalar(0.42); s.position.copy(b.position); G.add(s);
  };
  const halo = new THREE.SpriteMaterial({ map: canvasTex(THREE, 128, 128, (g) => { const q = g.createRadialGradient(64, 64, 1, 64, 64, 64); q.addColorStop(0, 'rgba(255,214,130,.75)'); q.addColorStop(0.35, 'rgba(255,180,80,.25)'); q.addColorStop(1, 'rgba(255,170,70,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  cage(-1.5, 3.02, 1.25); cage(0.26, 2.8, 1.2); cage(0.78, 2.76, 0.98); cage(0.42, 2.84, 0.25);

  /* front counter: special on screen, tills, cups, bag */
  const special = loadTex(A + 'promo.jpg'); special.anisotropy = 16;
  const sg = new THREE.Group(), sb = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.474, 0.024, 3, 0.008), M.black), sf = new THREE.Mesh(new THREE.PlaneGeometry(0.336, 0.448), new THREE.MeshBasicMaterial({ map: special, toneMapped: false })); sf.position.z = 0.0125; const sh = new THREE.Group(); sh.add(sb, sf); sh.position.y = 0.275; sh.rotation.x = -0.1; const st = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.16), M.black); st.position.y = 0.01; sg.add(sh, st); sg.traverse((m) => (m.castShadow = true)); sg.position.set(-0.42, cy, 1.36); sg.rotation.y = 0.12; G.add(sg); addHotspot(sf, 'order', 'Order here');
  const ui = board(384, 288, (g, w, h) => { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#141414'; g.fillRect(0, 0, w, 48); g.fillStyle = '#f5b021'; g.textAlign = 'left'; g.font = '700 24px "Space Mono", monospace'; g.fillText('TMBH TANJONG PAGAR', 16, 33, 350); ['#d9430c', '#f5b021', '#35a03c', '#35a03c', '#d9430c', '#f5b021'].forEach((c, i) => { g.fillStyle = c; g.fillRect(16 + (i % 3) * 120, 64 + Math.floor(i / 3) * 80, 108, 68); }); g.fillStyle = '#141414'; g.fillRect(16, 232, w - 32, 42); });
  // the tills face the staff, so customers see their backs
  const till = (x, z, a) => { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.19, 0.016), M.black), f = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.17), new THREE.MeshBasicMaterial({ map: ui, toneMapped: false })); f.rotation.y = Math.PI; f.position.z = -0.0088; const hd = new THREE.Group(); hd.add(b, f); hd.position.y = 0.19; hd.rotation.x = 0.35; const ft = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.02, 0.15), M.black), nk = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.03), M.black); ft.position.y = 0.01; nk.position.set(0, 0.09, 0.02); nk.rotation.x = 0.3; g.add(hd, ft, nk); g.traverse((m) => { if (m.isMesh) m.castShadow = true; }); g.position.set(x, cy, z); g.rotation.y = a; G.add(g); };
  till(-0.98, 1.34, 0.05); till(0.0, 1.36, -0.08); till(0.86, 1.2, 0.85);
  const reader = (x, z, a) => { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.15, 0.03), M.black), s = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.075), glow('#bfe4ff')); s.position.set(0, 0.025, 0.0155); const hd = new THREE.Group(); hd.add(b, s); hd.position.y = 0.09; hd.rotation.x = -0.5; g.add(hd); g.position.set(x, cy, z); g.rotation.y = a; G.add(g); }; reader(-0.73, 1.44, 0.15); reader(0.25, 1.46, 0.1);
  const craft = board(512, 512, (g, w, h) => { g.fillStyle = '#cda877'; g.fillRect(0, 0, w, h); g.fillStyle = '#17120d'; g.textAlign = 'center'; g.font = '104px "Archivo Black", sans-serif'; ['TWO', 'MEN', 'BAGEL', 'HOUSE'].forEach((s, i) => g.fillText(s, w / 2, 140 + i * 98, w - 90)); });
  const bag = (x, z, a, s = 1, y = cy) => { const g = new THREE.Group(), w = 0.22 * s, h = 0.27 * s, d = 0.12 * s, geo = new THREE.BoxGeometry(w, h, d), p = geo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setZ(i, p.getZ(i) * 0.7); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, [M.kraft, M.kraft, M.kraft, M.kraft, std({ map: craft, ...relief('kraft', [0.6, 0.7]) }), M.kraft]); m.position.y = h / 2; m.castShadow = m.receiveShadow = true; g.add(m); g.position.set(x, y, z); g.rotation.y = a; G.add(g); };
  bag(-1.28, 1.36, 0.2, 0.85); bag(0.48, 1.36, 0.25, 0.95);
  S(0.02, 0.62, 1.58, 1.62, 0.5, 0.78, M.steel); for (let i = 0; i < 3; i++) bag(0.12 + i * 0.2, 0.64, 0.1 * i, 0.95, 1.62);
  for (let t = 0; t < 3; t++) for (let k = 0; k < 8 - t * 2; k++) on(cyl(0.038, 0.029, 0.03, M.white, 18), 0.3 + t * 0.09, cy + 0.016 + k * 0.02, 1.12);

  /* glass bagel case along the pick-up counter */
  const c0 = -0.72, c1 = 0.74, a0 = 0.66, a1 = 1.02, ch = 0.3; S(a0, a1, cy, cy + 0.025, c0, c1, M.brushed); S(a0, a1, cy + ch, cy + ch + 0.008, c0, c1, M.glass).castShadow = false;
  const KEYS = ['plain', 'sesame', 'all-sorts', 'garlic', 'jalapeno-cheddar', 'blueberry'], o3 = new THREE.Object3D(), seedC = new THREE.Color();
  KEYS.forEach((key, b) => {
    // the ring follows the real outline; the photo runs from the outer edge over the top to the hole, and again underneath
    const q = RING[key], NA = 64, NS = 20, pos = [], uv = [], idx = [], unit = 0.12, H0 = 0.049;
    for (let i = 0; i <= NA; i++) for (let j = 0; j <= NS; j++) {
      const k = i % NA, t = i / NA * 6.28319, ph = j / NS * 6.28319, ri = q.i[k], ro = q.o[k], m = (ri + ro) / 2, w = (ro - ri) / 2, top = ph <= Math.PI, f = top ? ph / Math.PI : 2 - ph / Math.PI;
      const cp = Math.cos(ph), sp = Math.sin(ph), R2 = m + w * Math.sign(cp) * Math.pow(Math.abs(cp), 0.82), U = ro - (ro - ri) * (0.035 + f * 0.93), y = top ? Math.pow(Math.max(0, sp), 0.86) : -Math.pow(Math.max(0, -sp), 0.7) * 0.5;
      pos.push((q.c[0] - 0.5 + Math.cos(t) * R2) * unit, y * H0 * 0.66, (q.c[1] - 0.5 + Math.sin(t) * R2) * unit); uv.push(q.c[0] + Math.cos(t) * U, 1 - (q.c[1] + Math.sin(t) * U));
    }
    for (let i = 0; i < NA; i++) for (let j = 0; j < NS; j++) { const p = i * (NS + 1) + j; idx.push(p, p + 1, p + NS + 1, p + 1, p + NS + 2, p + NS + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    { const nn = g.attributes.normal; for (let j = 0; j <= NS; j++) { const u = NA * (NS + 1) + j, v = new THREE.Vector3().fromBufferAttribute(nn, j).add(new THREE.Vector3().fromBufferAttribute(nn, u)).normalize(); nn.setXYZ(j, v.x, v.y, v.z); nn.setXYZ(u, v.x, v.y, v.z); } for (let i = 0; i <= NA; i++) { const u = i * (NS + 1), v = new THREE.Vector3().fromBufferAttribute(nn, u).add(new THREE.Vector3().fromBufferAttribute(nn, u + NS)).normalize(); nn.setXYZ(u, v.x, v.y, v.z); nn.setXYZ(u + NS, v.x, v.y, v.z); } }
    const skin = loadTex(A + 'bagel-' + key + '.jpg'), seeded = b === 1 || b === 2, mat = new THREE.MeshPhysicalMaterial({ map: skin, ...relief('bagel-' + key), metalness: 0, clearcoat: seeded ? 0 : 0.35, clearcoatRoughness: 0.38 });
    const im = new THREE.InstancedMesh(g, mat, 12), z = c0 + 0.125 + b * 0.242, spots = []; S(a0 + 0.02, a1 - 0.02, cy + 0.025, cy + 0.032, z - 0.112, z + 0.112, M.steel); S(a0 + 0.03, a1 - 0.03, cy + 0.032, cy + 0.034, z - 0.102, z + 0.102, M.white);
    for (let i = 0; i < 12; i++) { const y = Math.floor(i / 4), k = i % 4; o3.position.set(a0 + 0.1 + (k % 2) * 0.152 + (r() - 0.5) * 0.012, cy + 0.052 + y * 0.044, z - 0.055 + (k > 1 ? 0.11 : 0) + (r() - 0.5) * 0.008); o3.rotation.set((r() - 0.5) * (0.1 + y * 0.16), r() * 6.28, (r() - 0.5) * (0.1 + y * 0.2)); o3.scale.setScalar(0.96 + r() * 0.08); o3.updateMatrix(); im.setMatrixAt(i, o3.matrix); const l = 0.88 + r() * 0.12; im.setColorAt(i, seedC.setRGB(l, l * 0.985, l * 0.96)); spots.push(o3.matrix.clone()); }
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; G.add(im);
    if (seeded) {   // loose seeds standing proud of the crust
      const per = LITE ? 40 : 130, si = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), std({ roughness: 0.5 }), per * 12), local = new THREE.Matrix4(); let c2 = 0;
      for (const m0 of spots) for (let i = 0; i < per; i++) { const k = Math.floor(r() * NA), t = k / NA * 6.28319, ph = 0.12 + r() * 2.7, m = (q.i[k] + q.o[k]) / 2, w = (q.o[k] - q.i[k]) / 2, cp = Math.cos(ph), R2 = m + w * Math.sign(cp) * Math.pow(Math.abs(cp), 0.82); o3.position.set((q.c[0] - 0.5 + Math.cos(t) * R2) * unit, Math.pow(Math.sin(ph), 0.86) * H0 * 0.66 + 0.0004, (q.c[1] - 0.5 + Math.sin(t) * R2) * unit); o3.rotation.set(r() * 0.6, r() * 6.28, cp * -0.8); const z2 = 0.0011 + r() * 0.0005; o3.scale.set(z2 * 1.75, z2 * 0.7, z2); o3.updateMatrix(); si.setMatrixAt(c2, local.multiplyMatrices(m0, o3.matrix)); const u = r(); si.setColorAt(c2++, seedC.set(b === 1 ? (u < 0.36 ? '#1d1a18' : u < 0.7 ? '#efdcb4' : '#d9b67d') : (u < 0.3 ? '#2a201a' : u < 0.6 ? '#e3c48e' : u < 0.85 ? '#b9803f' : '#f2e6cc'))); }
      si.receiveShadow = true; si.frustumCulled = false; G.add(si);
    }
    decal(board(256, 128, (g2, w, h) => { g2.fillStyle = '#141414'; g2.fillRect(0, 0, w, h); g2.fillStyle = '#f4f1ea'; g2.textAlign = 'center'; g2.font = '50px "Permanent Marker", cursive'; g2.fillText(MENU.flavours[b].toUpperCase(), w / 2, 82, w - 24); }), 0.1, 0.05, a1 - 0.012, cy + 0.057, z, ry, { side: THREE.FrontSide });
  });
  for (const m of [S(a1 - 0.006, a1, cy + 0.025, cy + ch, c0, c1, M.glass), S(a0, a1, cy + 0.025, cy + ch, c0, c0 + 0.006, M.glass), S(a0, a1, cy + 0.025, cy + ch, c1 - 0.006, c1, M.glass)]) { m.castShadow = false; m.renderOrder = 5; }
  for (const x of [a0, a1]) for (const z of [c0, c1]) bar([x, cy + 0.02, z], [x, cy + ch + 0.006, z], 0.006, M.steel, G); for (const x of [a0, a1]) bar([x, cy + ch + 0.006, c0], [x, cy + ch + 0.006, c1], 0.006, M.steel, G); for (const z of [c0, c1]) bar([a0, cy + ch + 0.006, z], [a1, cy + ch + 0.006, z], 0.006, M.steel, G);

  for (const [x, y, z, i, c] of [[-1.42, 2.95, 1.1, 1.3, '#ffc98a'], [0.12, 2.75, 1.1, 1.5, '#ffc98a'], [0.75, 2.8, 0.3, 1.7, '#ffd09a'], [0.6, 2.95, -0.55, 1.3, '#ffd9ae'], [-1.0, 3.0, 0.8, 0.8, '#ffe0b8']]) { const l = new THREE.PointLight(c, i, 3.4, 1.8); l.position.set(x, y, z); G.add(l); }
}

/* ---------------- Assemble ---------------- */
function addHotspot(obj, key, label) { obj.userData.hot = { key, label }; hotspots.push(obj); }
buildShell(); buildWallSign(); buildBagelrySign(); buildBack(); buildCounter(); buildFascia(); buildPillar(); buildLetters(); buildPlants(); buildInside();
{ // everything static that shares a material becomes one mesh
  world.updateMatrixWorld(true); const sets = new Map();
  world.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || o.userData.hot || Array.isArray(o.material) || o.material.transparent || o.material.visible === false) return; const k = o.material.uuid + o.castShadow + o.receiveShadow; (sets.get(k) || sets.set(k, []).get(k)).push(o); });
  for (const l of sets.values()) {
    if (l.length < 2) continue;
    const m = new THREE.Mesh(mergeGeometries(l.map((o) => { const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.clearGroups(); return g; })), l[0].material);
    m.castShadow = l[0].castShadow; m.receiveShadow = l[0].receiveShadow; l.forEach((o) => o.removeFromParent()); world.add(m);
  }
}

/* ---------------- Views ---------------- */
const back = () => Math.max(1, 1.25 / camera.aspect);
let fitPts = null;
// embedded: solve for the closest distance at which the whole kiosk is in frame (see main.js)
function fittedHome() {
  if (!fitPts) {
    fitPts = []; world.updateMatrixWorld(true);
    world.traverse((o) => { const pos = o.isMesh && !o.isInstancedMesh && o.material?.visible !== false && o.geometry.attributes.position; if (!pos) return; const st = Math.max(1, Math.floor(pos.count / 4000)); for (let i = 0; i < pos.count; i += st) fitPts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)); });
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
const MENU_PAGE = EMBED ? new URL('../../outlets/tanjong-pagar/menu/', location.href).href : null;
if (EMBED) {
  const pm = document.getElementById('panel-menu'); pm.classList.add('framed');
  pm.innerHTML = '<button class="close" aria-label="Back">←  Back</button><iframe title="Two Men Bagel House Tanjong Pagar menu" loading="lazy"></iframe>';
} else {
  document.querySelector('#panel-menu .cols').innerHTML = MENU.goat.map((it) => `<li><span>${it.name}</span><b>${it.price}</b></li>`).join('');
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
  const h = pick(e); const k = h?.userData.hot.key; if (k) open(k);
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
