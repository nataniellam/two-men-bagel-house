import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MENU } from './menu.js';
import { bagelFactory, canvasTex, rng } from './interior.js';
import { pbrKit } from './pbr.js';
import { LETTERS, LOGS, TMBH } from './joochiat-data.js';

/* ------------------------------------------------------------------ *
 * TMBH Joo Chiat, the wood-fired shophouse. Modelled in code on the
 * Punggol kiosk's measurements (walls, plinth, bench, counter height,
 * roof, lettering span), with Punggol's rounded front-right corner.
 * Front is +z, the open dining side is +x.
 * ------------------------------------------------------------------ */
const D = {
  x0: -1.94, x1: 1.19, z0: -1.80, z1: 1.60,            // walls
  plinth: { x0: -2, x1: 1.49, z0: -1.86, z1: 1.80, h: 0.53 },
  bench: { x0: 1.49, x1: 2.0, z0: -0.62, z1: 0.65, h: 0.58 },
  counter: 2.10, beam: 3.42, slab: 3.98, roof: 4.25,
  c: { x: 0.65, z: 1.04 },                               // centre of the rounded corner; everything there is concentric
  open: -0.45,                                           // right side: mural behind this z, counter in front of it
  letters: { x: 1.02, z0: 1.25, w: 3.0, depth: 0.07 },
};
const VIEWS = {
  home:  { pos: [12.5, 9.2, 12.5], target: [0, 2.2, 0] },
  menu:  { pos: [0.1, 2.95, 5.6],  target: [-0.32, 2.32, 1.3] },
  order: { pos: [4.6, 3.7, 5.4],   target: [0.3, 2.45, 0.9] },
  wall:  { pos: [-9.6, 2.9, 0.1], target: [-1.9, 2.3, 0] },
  about: { pos: [8.6, 2.7, 0.2],   target: [1.1, 2.15, -0.75] },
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
const A = 'assets/joochiat/';

/* ---------------- Helpers ---------------- */
const std = (o) => new THREE.MeshStandardMaterial(o);
const { relief, pbr, fit: metricUVs, fromHeight } = pbrKit(THREE, texLoader);
const put = (m, x, y, z, parent = world) => { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
// box from its min/max corners, UVs in metres so textures keep one scale everywhere
function slab(x0, x1, y0, y1, z0, z1, mat, parent = world) {
  const w = x1 - x0, h = y1 - y0, d = z1 - z0, g = new THREE.BoxGeometry(w, h, d); g.userData.metric = true;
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
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: tex, ...relief('paper', [w * 1.5, h * 1.5], 0.8, [x * 3.7 + z * 2.1, y * 2.3]), side: THREE.DoubleSide, ...extra }));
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
const rep = (t, k) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(k, k); return t; };
const M = {
  concrete: pbr('concrete', 1 / 1.6, { color: '#f9f8f6' }),
  orange: pbr('plaster', 1 / 1.4, { bare: true, color: '#e04a10', roughness: 0.75, depth: 0.7 }),
  tiles: pbr('terracotta', 0.98),
  brown: pbr('glaze', [4.2, 1.7]),
  osb: std({ map: rep(loadTex(A + 'osb.jpg'), 0.85), color: '#dccbb5', ...relief('osb', [0.85, 0.85]) }),
  epoxy: std({ map: rep(loadTex(A + 'floor.jpg'), 0.5), ...relief('floor', [0.5, 0.5]) }),
  black: pbr('powder', 3.3, { bare: true, color: '#141414', roughness: 0.6 }),
  matte: pbr('powder', 3.3, { bare: true, color: '#131211', roughness: 0.95 }),
  top: pbr('concrete', 1.2, { bare: true, color: '#17181a', roughness: 0.5, depth: 0.35 }),
  steel: pbr('brushed', 1.7, { color: '#e6e8ea', roughness: 0.8, envMapIntensity: 1.3, depth: 0.7 }),
  brushed: pbr('brushed', 1.3, { color: '#bfc5c9', envMapIntensity: 1.35, depth: 0.7 }),
  white: pbr('powder', 3.3, { bare: true, color: '#f4f1ea', roughness: 0.65 }),
  kraft: pbr('kraft', 2.5),
  seat: pbr('wood', 1.6, { color: '#d99a5c' }),
  bark: std({ color: '#2b1a10', ...relief('bark', [2, 2]) }),
  red: std({ color: '#c8201c', roughness: 0.35 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#dcebea', roughness: 0.03, transparent: true, opacity: 0.16, envMapIntensity: 2.2, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
  clear: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }),
};
const glow = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
const fonts = Promise.all(['Archivo Black', 'Permanent Marker', 'Anton'].map((f) => document.fonts.load(`40px "${f}"`)).concat(document.fonts.load('700 40px "Space Mono"')));
// canvas sign that repaints when its fonts (and optional picture) are ready
function board(w, h, draw, url) {
  let img = null; const t = canvasTex(THREE, w, h, (g) => draw(g, w, h, null)), again = () => { draw(t.image.getContext('2d'), w, h, img); t.needsUpdate = true; };
  fonts.then(again); if (url) new THREE.ImageLoader(manager).load(url, (i) => { img = i; again(); });
  return t;
}
const tint = (img, col) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); return c; };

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

/* ---------------- Structure ---------------- */
function buildShell() {
  const { x0, x1, z0, z1, plinth: p, bench: b, beam } = D, base = p.h, t = 0.12, P = 0.22;
  raise(plan(p.x0, p.x1, p.z0, p.z1, 0.8), 0, base, M.concrete);
  raise(plan(x0, p.x1 - 0.05, z0, p.z1 - 0.05, 0.75), base, base + 0.008, M.tiles);
  slab(b.x0, b.x1, 0, b.h, b.z0, b.z1, M.concrete);
  raise(plan(p.x0, 1.27, p.z0, 1.66, 0.62), D.slab, D.roof, M.concrete);
  // orange frame
  slab(x0, x0 + P, base, D.slab, z1 - P, z1, M.orange); slab(x0, x0 + P, base, D.slab, z0, z0 + P, M.orange); slab(x1 - P, x1, base, D.slab, z0, z0 + P, M.orange);
  slab(0.84, 1.02, D.counter, D.slab, 1.23, 1.41, M.orange);
  // walls: weathered orange plaster outside, OSB inside
  slab(x0 + 0.02, x0 + t, base, D.slab, z0 + 0.02, z1 - 0.03, M.osb); slab(x0 + 0.03, x1 - 0.03, base, D.slab, z0 + 0.02, z0 + t, M.osb);
  const wallTex = loadTex(A + 'plaster.jpg'), h = D.slab - base, y = base + h / 2;
  // the sticker wall covers the whole side without the door
  slab(x0 - 0.012, x0 + 0.03, base, D.slab, z0 + P, z1 - P, pbr('powder', 3.3, { bare: true, color: '#17191f', roughness: 0.75 }));
  addHotspot(decal(loadTex(A + 'stickers.jpg'), z1 - z0 - 2 * P, h, x0 - 0.0135, y, (z0 + z1) / 2, -Math.PI / 2, { ...relief('stickers'), side: THREE.FrontSide }), 'wall', 'Leave a sticker!');
  const w2 = decal(wallTex, x1 - x0 - 2 * P, h, (x0 + x1) / 2, y, z0 + 0.014, Math.PI, { ...relief('plaster-jc'), side: THREE.FrontSide }); w2.geometry.attributes.uv.array.forEach((v, i, a) => { if (i % 2 === 0) a[i] = 1 - v; });
  // back door and the 465 letterbox
  const dx0 = -0.74, dx1 = 0.02, dh = 2.98, dz = z0 + 0.03;
  slab(dx0, dx1, base, dh, dz - 0.03, dz + 0.02, M.black);
  for (const x of [dx0 - 0.03, dx1]) slab(x, x + 0.03, base, dh + 0.03, dz - 0.045, dz, M.matte); slab(dx0, dx1, dh, dh + 0.03, dz - 0.045, dz, M.matte);
  for (const [x, s] of [[dx0 + 0.08, 1]]) { slab(x - 0.018, x + 0.018, 1.62, 1.84, dz - 0.04, dz - 0.03, M.brushed); slab(Math.min(x, x + s * 0.12), Math.max(x, x + s * 0.12), 1.735, 1.755, dz - 0.07, dz - 0.055, M.brushed); slab(x - 0.01, x + 0.01, 1.735, 1.755, dz - 0.07, dz - 0.03, M.brushed); }
  slab(-1.42, -1.08, 1.82, 2.24, dz - 0.16, dz, M.black); slab(-1.44, -1.06, 2.24, 2.265, dz - 0.18, dz, M.matte); slab(-1.35, -1.15, 1.94, 1.955, dz - 0.163, dz - 0.16, M.brushed);
  decal(board(256, 128, (g, w, h2) => { g.fillStyle = '#171717'; g.fillRect(0, 0, w, h2); g.fillStyle = '#f2efe8'; g.font = '700 100px "Space Mono", monospace'; g.textAlign = 'center'; g.fillText('465', w / 2, 98); }), 0.2, 0.1, -1.25, 2.08, dz - 0.162, Math.PI);
  slab(x0 + t, x0 + P + 0.01, base, beam, z0 + t, z0 + P + 0.01, M.osb);   // boxes in the back post on the kitchen side
  // floor, ceiling and the beam the signs hang on
  slab(x0 + t, 1.0, base, base + 0.02, z0 + t, 1.3, M.epoxy);
  slab(x0 + t, 0.62, beam + 0.02, beam + 0.05, z0 + t, 1.4, pbr('wood', 1 / 1.25, { color: '#f3e6d0' }));
  slab(x0 + P, D.c.x, beam, D.slab, 1.38, 1.5, M.osb);
  slab(0.62, 1.1, beam, D.slab, z0 + P, D.c.z, M.matte);
  raise([[D.c.x, D.c.z], ...bend(0.45, D.c.x, D.c.z).map(([x, z]) => [x, z])], beam, D.slab, M.matte);
  strip(([x, z]) => [[x, beam, z], [x, D.slab, z]], bend(0.46, D.c.x, D.c.z).slice(0, 16), std({ map: rep(M.osb.map.clone(), 1), ...relief('osb'), color: '#dccbb5', side: THREE.DoubleSide }));
  // left strip with the framed prints
  slab(x0 + P, -1.42, base, beam, 1.34, 1.44, M.osb);
  [['skull', 3.1], ['warning', 2.7], ['arts', 2.3]].forEach(([k, yy]) => { slab(-1.7, -1.44, yy - 0.18, yy + 0.18, 1.44, 1.452, M.black); decal(loadTex(A + k + '.jpg'), 0.245, 0.342, -1.57, yy, 1.4535); });
}

/* ---------------- Mural, on the right side ---------------- */
function buildMural() {
  const z0 = D.z0 + 0.22, z1 = D.open, y0 = D.plinth.h, y1 = D.beam;
  slab(1.03, 1.14, y0, y1, z0, z1, pbr('powder', 3.3, { bare: true, color: '#2b2627', roughness: 0.9 }));
  const m = decal(loadTex(A + 'mural.jpg'), z1 - z0 - 0.02, 2.72, 1.1425, y0 + 1.4, (z0 + z1) / 2, Math.PI / 2, { ...relief('plaster', [1.4, 1.6], 0.5), roughness: 1 });
  addHotspot(m, 'about', 'This establishment…');
}

/* ---------------- Wood stack along the top of the open side ---------------- */
function buildLogs() {
  const p = bend(0.47, D.c.x, D.z0 + 0.22), s = along(p), s0 = 0.42, L = s[s.length - 1], r = rng(21), y0 = D.beam - 0.03, y1 = D.slab, C = [];
  for (const [R0, R1, tries] of [[0.066, 0.084, 500], [0.045, 0.06, 1600], [0.03, 0.043, 3500], [0.018, 0.028, 5000], [0.009, 0.015, 7000]])
    for (let i = 0; i < tries; i++) { const R = R0 + r() * (R1 - R0), a = s0 + R + r() * (L - s0 - 2 * R), y = y0 + R + r() * (y1 - y0 - 2 * R); if (C.every((c) => Math.hypot(c[0] - a, c[1] - y) > c[2] + R - 0.002)) C.push([a, y, R]); }
  // swell every log until it touches its neighbours, then plug what is left with sticks
  for (let k = 0; k < 3; k++) for (const c of C) { let m = c[2] * 1.3; for (const e of C) if (e !== c) m = Math.min(m, Math.hypot(c[0] - e[0], c[1] - e[1]) - e[2] + 0.004); c[2] = Math.max(c[2], Math.min(m, c[0] - s0 + 0.01, L - c[0], y1 - c[1] + 0.01)); }
  for (let i = 0; i < 9000; i++) { const a = s0 + 0.01 + r() * (L - s0 - 0.02), y = y0 + 0.01 + r() * (y1 - y0 - 0.02); let m = 0.022; for (const e of C) { m = Math.min(m, Math.hypot(a - e[0], y - e[1]) - e[2] + 0.003); if (m < 0.0055) break; } if (m >= 0.0055) C.push([a, y, m]); }
  // six different logs: a sawn end with rings and cracks, a raised lip of bark and a furrowed trunk
  const bk = rep(loadTex(A + 'bark.jpg'), 1);
  const end = std({ map: loadTex(A + 'logs.jpg'), ...relief('logs') }), side = std({ map: bk, ...relief('bark') });
  const make = (SEG) => LOGS.map((amp, k) => {
    const q = rng(60 + k), cx = k % 3, cy = Math.floor(k / 3), P = [], U = [], I = [[], []], ring = (f, z, rough) => { const s0i = P.length / 3; for (let i = 0; i <= SEG; i++) { const th = i / SEG * Math.PI * 2, e = 0.9 * (1 + amp.reduce((t, [a, n, ph]) => t + a * Math.sin(n * th + ph), 0)) * f, g = 1 + (rough ? rough * Math.sin(th * 13 + k) * Math.sin(th * 7 + k * 2) : 0), x = Math.cos(th) * e, y = Math.sin(th) * e; P.push(x * g / 0.93, y * g / 0.93, z); U.push(x, y); } return s0i; };
    const face = (x, y) => [(cx + x * 0.5 + 0.5) / 3, 1 - (cy + 0.5 - y * 0.5) / 2], join = (a, b, g) => { for (let i = 0; i < SEG; i++) I[g].push(a + i, b + i, a + i + 1, a + i + 1, b + i, b + i + 1); };
    P.push(0, 0, 0.5); U.push(0, 0); const c1 = ring(0.88, 0.5), c2 = ring(0.93, 0.525), c3 = ring(0.985, 0.5, 0.02); for (let i = 0; i < SEG; i++) I[0].push(0, c1 + i, c1 + i + 1); join(c2, c1, 0); join(c3, c2, 0);
    const uv = []; for (let i = 0; i < U.length; i += 2) uv.push(...face(U[i], U[i + 1]));
    const rows = [0.5, 0.3, 0, -0.5].map((z, n) => { const a = ring(0.985 + (n % 2) * 0.012, z, 0.02 + q() * 0.02); for (let i = 0; i <= SEG; i++) uv.push(i / SEG * 2, z * 0.6 + k * 0.17); return a; }); for (let n = 1; n < rows.length; n++) join(rows[n], rows[n - 1], 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex([...I[0], ...I[1]]); g.addGroup(0, I[0].length, 0); g.addGroup(I[0].length, I[1].length, 1); g.computeVertexNormals(); return g;
  }), geos = [...make(40), ...make(14)];   // the sticks get by with far fewer facets
  const o = new THREE.Object3D(), col = new THREE.Color(), lots = geos.map(() => []); C.forEach((c, i) => lots[i % 6 + (c[2] < 0.026 ? 6 : 0)].push(c));
  lots.forEach((lot, k) => {
    const im = new THREE.InstancedMesh(geos[k], [end, side], lot.length);
    lot.forEach(([a, y, R], i) => {
      const [x, z, nx, nz] = at(p, s, a), d = 0.1, out = 0.012 + r() * 0.05 * Math.min(1, R / 0.04); o.position.set(x + nx * (out - 0.02), y, z + nz * (out - 0.02));
      o.rotation.set((r() - 0.5) * 0.1, Math.atan2(nx, nz) + (r() - 0.5) * 0.1, r() * 6.3, 'YXZ'); o.scale.set(R, R, d); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, col.setHSL(0.07 + r() * 0.03, 0.12 + r() * 0.3, 0.72 + r() * 0.24, THREE.SRGBColorSpace));
    });
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; world.add(im);
  });
}

/* ---------------- Counter: peeling pink front, bamboo round the corner ---------------- */
function buildCounter() {
  const base = D.plinth.h, top = D.counter, h = top - 0.05 - base, xB = 0.3, { x: cx, z: cz } = D.c;
  const path = (r, x) => bend(r, x, D.open).map(([a, b]) => [a, b]);
  raise([...path(0.44, -1.42), [0.6, D.open], [0.6, 1.02], [-1.42, 1.02]], base, top - 0.05, M.matte);
  raise([...path(0.54, -1.46), [0.56, D.open], [0.56, 0.98], [-1.46, 0.98]], top - 0.05, top, M.top);
  decal(loadTex(A + 'pink.jpg'), xB + 1.42, h, (xB - 1.42) / 2, base + h / 2, cz + 0.446, 0, relief('pink'));
  // bamboo poles
  const p = bend(0.45, xB, D.open), s = along(p), L = s[s.length - 1], n = Math.floor(L / 0.05), r = rng(3), geo = new THREE.CylinderGeometry(0.0245, 0.0245, h, 12);
  const tex = canvasTex(THREE, 64, 512, (g, w, H) => { g.fillStyle = '#d9b47c'; g.fillRect(0, 0, w, H); const q = rng(2); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${q() > 0.5 ? '255,235,190' : '110,70,30'},.12)`; g.fillRect(q() * w, 0, 1 + q() * 3, H); } for (const y of [60, 215, 390]) { g.fillStyle = 'rgba(90,55,22,.75)'; g.fillRect(0, y, w, 5); g.fillStyle = 'rgba(255,240,205,.5)'; g.fillRect(0, y + 5, w, 4); } });
  tex.wrapT = THREE.RepeatWrapping;
  const im = new THREE.InstancedMesh(geo, std({ map: tex, ...relief('bamboo') }), n), o = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < n; i++) { const [x, z] = at(p, s, (i + 0.5) * L / n); o.position.set(x, base + h / 2, z); o.rotation.set(i % 2 ? Math.PI : 0, r() * 6, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setHSL(0.09 + r() * 0.02, 0.4, 0.68 + r() * 0.24)); }
  im.castShadow = im.receiveShadow = true; im.frustumCulled = false; world.add(im);
  // carved TWO MEN board
  const px = cx + 0.485, pz = 0.36, pw = 1.06, ph = 0.94; slab(px, px + 0.035, 1.02, 1.02 + ph, pz - pw / 2, pz + pw / 2, M.matte);
  decal(loadTex(A + 'plaque.jpg'), pw, ph, px + 0.037, 1.02 + ph / 2, pz, Math.PI / 2, { ...relief('plaque'), envMapIntensity: 1.5 });
  // hazard tape on the tiles
  const haz = canvasTex(THREE, 128, 32, (g, w, H) => { g.fillStyle = '#f0b90b'; g.fillRect(0, 0, w, H); g.fillStyle = '#151515'; for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + 32, 0); g.lineTo(i * 64 + 64, H); g.lineTo(i * 64 + 32, H); g.fill(); } }); haz.wrapS = THREE.RepeatWrapping; haz.repeat.set(5, 1);
  strip(([x, z, nx, nz]) => [[x, base + 0.012, z], [x + nx * 0.06, base + 0.012, z + nz * 0.06]], bend(0.53, -1.42, D.open), std({ map: haz, roughness: 0.6, side: THREE.DoubleSide }));
}

/* ---------------- Front signs + awning ---------------- */
function buildFront() {
  // TMBH neon in its red perspex box
  const w = 0.86, h = 0.5, d = 0.085, g = new THREE.Group();
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ toneMapped: false, map: canvasTex(THREE, 512, 300, (c, W, H) => {
    let q = c.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#d23a34'); q.addColorStop(0.5, '#8a1c1f'); q.addColorStop(1, '#c23430'); c.fillStyle = q; c.fillRect(0, 0, W, H);
    c.filter = 'blur(12px)'; c.strokeStyle = 'rgba(255,120,120,.95)'; c.lineWidth = 20; c.lineCap = 'round';
    for (const s of TMBH) { c.beginPath(); s.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](W / 2 + x * W * 0.96, H / 2 - y * H * 0.9 - 20)); c.stroke(); } c.filter = 'none';
  }) })); back.position.z = 0.004; g.add(back);
  const rim = (x0, x1, y0, y1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, d), M.red); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, d / 2); m.castShadow = true; g.add(m); };
  rim(-w / 2, w / 2, h / 2 - 0.012, h / 2); rim(-w / 2, w / 2, -h / 2, -h / 2 + 0.012); rim(-w / 2, -w / 2 + 0.012, -h / 2, h / 2); rim(w / 2 - 0.012, w / 2, -h / 2, h / 2);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.02), new THREE.MeshPhysicalMaterial({ color: '#ff5a50', transparent: true, opacity: 0.1, roughness: 0.05, clearcoat: 1, depthWrite: false })); pane.position.z = d - 0.004; g.add(pane);
  const pink = glow('#ff5d6c'), core = glow('#fff0ee');
  for (const s of TMBH) { const f = (z) => s.map(([x, y]) => [x * w * 0.98, y * h * 0.92 + 0.035, z]); g.add(tube(f(0.045), 0.0095, pink)); g.add(tube(f(0.0505), 0.0055, core)); }
  g.position.set(-1.27, 3.7, 1.5); world.add(g);
  const pl = new THREE.PointLight('#ff3340', 2.2, 1.9, 2); pl.position.set(-1.27, 3.62, 1.95); world.add(pl);

  // WOOD FIRED, nailed together from charred branches
  const O = [[0.12, 0], [0, 0.2], [0, 0.8], [0.12, 1], [0.45, 1], [0.57, 0.8], [0.57, 0.2], [0.45, 0], [0.12, 0]];
  const G = { W: [0.86, [[0, 1], [0.2, 0], [0.43, 0.8], [0.66, 0], [0.86, 1]]], O: [0.57, O], D: [0.56, [[0, 0], [0, 1], [0.36, 1], [0.56, 0.75], [0.56, 0.25], [0.36, 0], [0, 0]]], F: [0.46, [[0, 0], [0, 1], [0.46, 1]], [[0, 0.52], [0.38, 0.52]]], I: [0.02, [[0, 0], [0, 1]]], R: [0.54, [[0, 0], [0, 1], [0.4, 1], [0.52, 0.86], [0.52, 0.64], [0.4, 0.48], [0, 0.48]], [[0.24, 0.48], [0.54, 0]]], E: [0.46, [[0.46, 0], [0, 0], [0, 1], [0.46, 1]], [[0, 0.52], [0.38, 0.52]]], ' ': [0.16] };
  const u = 0.265, gap = 0.27, word = 'WOOD FIRED', tw = [...word].reduce((a, c) => a + G[c][0] + gap, -gap), kx = 1.34 / tw; let x = -0.75;
  const char = std({ color: '#1d130d', ...relief('bark', [2, 3], 1.3) });
  for (const c of word) { for (const s of G[c].slice(1)) { const t = tube(s.map(([a, b]) => [x + a * kx, 3.575 + b * u, 1.52]), 0.024, char, { sharp: true }); t.traverse((m) => (m.castShadow = true)); world.add(t); } x += (G[c][0] + gap) * kx; }

  // corrugated awning on a black frame
  const aw = 3.04, ax = -0.5, a = [3.47, 1.51], b = [3.24, 2.1], len = Math.hypot(a[0] - b[0], a[1] - b[1]), ag = new THREE.PlaneGeometry(aw, len, 420, 1), ap = ag.attributes.position;
  for (let i = 0; i < ap.count; i++) ap.setZ(i, Math.sin(ap.getX(i) * 2 * Math.PI / 0.076) * 0.014); ag.computeVertexNormals();
  const am = put(new THREE.Mesh(ag, std({ color: '#4a3f3a', ...relief('worn', [7, 1.5]), metalness: 0.5, roughness: 1.3, side: THREE.DoubleSide })), ax, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); am.rotation.x = -Math.PI / 2 + Math.atan2(a[0] - b[0], b[1] - a[1]);
  slab(ax - aw / 2, ax + aw / 2, b[0] - 0.045, b[0] - 0.02, b[1] - 0.05, b[1] - 0.025, M.black);
  for (const q of [-1.86, -0.93, 0, 0.93]) bar([q, a[0] - 0.035, 1.5], [q, b[0] - 0.03, b[1] - 0.03], 0.011, M.black);

  // hanging shop sign
  const W = 1.56, RH = 0.3, R = 0.42, top = 0.29, cy = RH + top - R, H = RH + top, sx = -0.02, sy = 2.78, sz = 2.13, half = Math.sqrt(R * R - (RH - cy) ** 2), a0 = Math.asin((RH - cy) / R);
  const sh = new THREE.Shape(); sh.moveTo(-W / 2, 0); sh.lineTo(W / 2, 0); sh.lineTo(W / 2, RH); sh.lineTo(half, RH); sh.absarc(0, cy, R, a0, Math.PI - a0, false); sh.lineTo(-W / 2, RH); sh.closePath();
  put(new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.045, bevelEnabled: false, curveSegments: 40 }), M.matte), sx, sy, sz);
  const K = 1300, art = board(Math.round(W * K), Math.round(H * K), (c, cw, ch, img) => {
    const X = (v) => (v + W / 2) * K, Y = (v) => ch - v * K; c.fillStyle = '#f3e3c1'; c.fillRect(0, 0, cw, ch);
    c.fillStyle = 'rgba(160,120,70,.08)'; for (let i = 0; i < cw; i += 26) c.fillRect(i, 0, 2, ch);
    const ink = '#38373b', text = (s, x, y, size, col, f = '"Archivo Black", sans-serif', max) => { c.font = `${size * K}px ${f}`; c.textAlign = 'center'; c.fillStyle = col; c.fillText(s, X(x), Y(y), max && max * K); };
    text('TWO MEN BAGEL HOUSE', -0.006, 0.142, 0.118, ink, undefined, 1.44); text('TWO MEN BAGEL HOUSE', 0.002, 0.152, 0.118, '#e2323c', undefined, 1.44);
    text('WOODFIRED EDITION', 0, 0.038, 0.082, ink, undefined, 0.9);
    const mono = '"Space Mono", monospace'; for (const [s, x, y] of [['FRESH', -0.65, 0.077], ['BREW', -0.65, 0.033], ['BEST', 0.65, 0.077], ['CREW', 0.65, 0.033]]) text(s, x, y, 0.042, ink, mono);
    text('•', -0.52, 0.045, 0.05, ink); text('•', 0.52, 0.045, 0.05, ink); text('EST.', -0.245, 0.35, 0.036, ink, mono); text('2014', 0.245, 0.35, 0.036, ink, mono);
    const s = 'HOME OF THE ORIGINAL WOODFIRED BAGELS IN SINGAPORE', r = (R - 0.062) * K, span = 2.36; c.font = `${0.0262 * K}px "Archivo Black", sans-serif`;
    const ws = [...s].map((q) => c.measureText(q).width), tot = ws.reduce((m, n) => m + n, 0); let t = 0;
    [...s].forEach((q, i) => { const ang = -span / 2 + (t + ws[i] / 2) / tot * span; t += ws[i]; c.save(); c.translate(X(0) + Math.sin(ang) * r, Y(cy) - Math.cos(ang) * r); c.rotate(ang); c.fillStyle = ink; c.fillText(q, 0, 0); c.restore(); });
    if (img) { const bw = 0.32 * K, bh = bw * img.height / img.width; c.drawImage(tint(img, ink), X(0) - bw / 2, Y(0.475) , bw, bh); }
  }, 'assets/bagel-boys.png');
  const fg = new THREE.ShapeGeometry(sh, 40), fp = fg.attributes.position, fu = fg.attributes.uv; for (let i = 0; i < fp.count; i++) fu.setXY(i, (fp.getX(i) + W / 2) / W, fp.getY(i) / H);
  const face = new THREE.Mesh(fg, std({ map: art, roughness: 0.6 })); face.position.set(sx, sy, sz + 0.047); face.receiveShadow = true; world.add(face); addHotspot(face, 'about', 'Two Men Bagel House');
  for (const q of [-0.6, 0.6]) bar([sx + q, sy + RH, sz + 0.02], [sx + q, b[0] - 0.03, b[1] - 0.03], 0.006, M.black);
}

/* ---------------- MUNCHIES PICKUP HERE neon ---------------- */
function buildMunchies() {
  const g = new THREE.Group(), green = glow('#2fe08a'), mint = glow('#d6fff0'), red = glow('#ff4a2a'), hot = glow('#ffd9b0');
  // sign outline inset by e: rounded box, short shaft, arrow head
  const outline = (e) => {
    const w = 0.5 - e, t = -e, b = -0.42 + e, r = 0.075 - e * 0.5, sh = 0.135 - e, hw = 0.235 - e * 1.7, hy = -0.56 - e * 0.6, tip = -0.92 + e * 1.5, p = [];
    const arc = (cx, cy, a0) => { for (let i = 0; i <= 5; i++) { const a = (a0 - i * 18) * Math.PI / 180; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
    arc(-w + r, t - r, 180); arc(w - r, t - r, 90); arc(w - r, b + r, 0); p.push([sh, b], [sh, hy], [hw, hy], [0, tip], [-hw, hy], [-sh, hy], [-sh, b]); arc(-w + r, b + r, 270); p.push(p[0]); return p;
  };
  const S = 0.78, sc = (p, z) => p.map(([x, y]) => [x * S, y * S, z]);
  const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(outline(-0.035).map(([x, y]) => new THREE.Vector2(x * S, y * S))), { depth: 0.016, bevelEnabled: false }), std({ color: '#33100c', roughness: 0.75, emissive: '#4a0f08', emissiveIntensity: 0.9 })); plate.castShadow = true; g.add(plate);
  const neon = (p, r, a, b) => { g.add(tube(sc(p, 0.03), r, a, { sharp: true })); g.add(tube(sc(p, 0.03 + r * 0.6), r * 0.55, b, { sharp: true })); };
  neon(outline(0), 0.0085, green, mint); neon(outline(0.045), 0.0075, red, hot);
  const F = { M: [0.75, [[0, 0], [0, 1], [0.37, 0.35], [0.75, 1], [0.75, 0]]], U: [0.6, [[0, 1], [0, 0.25], [0.12, 0.05], [0.3, 0], [0.48, 0.05], [0.6, 0.25], [0.6, 1]]], N: [0.6, [[0, 0], [0, 1], [0.6, 0], [0.6, 1]]], C: [0.6, [[0.6, 0.82], [0.45, 0.97], [0.25, 1], [0.07, 0.85], [0, 0.5], [0.07, 0.15], [0.25, 0], [0.45, 0.03], [0.6, 0.18]]], H: [0.58, [[0, 0], [0, 1]], [[0.58, 0], [0.58, 1]], [[0, 0.52], [0.58, 0.52]]], I: [0.02, [[0, 0], [0, 1]]], E: [0.5, [[0.5, 1], [0, 1], [0, 0], [0.5, 0]], [[0, 0.52], [0.42, 0.52]]], S: [0.52, [[0.5, 0.84], [0.36, 0.98], [0.16, 0.98], [0.02, 0.84], [0.04, 0.64], [0.26, 0.52], [0.48, 0.38], [0.52, 0.18], [0.38, 0.02], [0.16, 0.02], [0, 0.16]]], P: [0.52, [[0, 0], [0, 1], [0.38, 1], [0.52, 0.86], [0.52, 0.62], [0.38, 0.48], [0, 0.48]]], K: [0.55, [[0, 0], [0, 1]], [[0.52, 1], [0, 0.42]], [[0.18, 0.6], [0.55, 0]]], R: [0.54, [[0, 0], [0, 1], [0.38, 1], [0.52, 0.86], [0.52, 0.64], [0.38, 0.5], [0, 0.5]], [[0.26, 0.5], [0.54, 0]]], ' ': [0.12] };
  const line = (s, width, y, h, a, b) => { const gap = 0.26, n = [...s].reduce((m, c) => m + F[c][0] + gap, -gap), k = width / n; let x = -width / 2; for (const c of s) { for (const q of F[c].slice(1)) neon(q.map(([u, v]) => [x + u * k, y + v * h]), 0.0052, a, b); x += (F[c][0] + gap) * k; } };
  line('MUNCHIES', 0.76, -0.195, 0.115, green, mint); line('PICKUP HERE', 0.76, -0.345, 0.115, red, hot);
  g.rotation.y = Math.PI / 2; g.position.set(1.215, 3.6, 0.12); world.add(g);
  for (const q of [-0.26, 0.26]) bar([1.222, 3.58, 0.12 + q], [1.222, D.slab, 0.12 + q], 0.006, M.black);
  const hit = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.75), new THREE.MeshBasicMaterial({ visible: false })); hit.rotation.y = Math.PI / 2; hit.position.set(1.27, 3.25, 0.12); world.add(hit); addHotspot(hit, 'order', 'Pick up here');
  const l1 = new THREE.PointLight('#ff5a30', 1.3, 1.5, 2); l1.position.set(1.55, 3.05, 0.12); world.add(l1);
}

/* ---------------- Rooftop letters ---------------- */
function buildLetters() {
  const L = D.letters, mat = pbr('powder', 3.3, { bare: true, color: '#151515', roughness: 0.7 }), g = new THREE.Group();
  for (const s of LETTERS) {
    const path = (pts) => pts.map(([x, y]) => new THREE.Vector2(x * L.w, y * L.w)), shape = new THREE.Shape(path(s.o)); s.h.forEach((h) => shape.holes.push(new THREE.Path(path(h))));
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: L.depth, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.008, bevelSegments: 2 }), mat); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  g.rotation.y = Math.PI / 2; g.position.set(L.x - L.depth / 2, D.roof + 0.05, L.z0); world.add(g);
  for (const t of [0.05, 0.16, 0.29, 0.46, 0.56, 0.66, 0.78, 0.9]) { const z = L.z0 - t * L.w; slab(L.x - 0.02, L.x + 0.02, D.roof, D.roof + 0.14, z - 0.014, z + 0.014, M.black); }
}

/* ---------------- Greenery ---------------- */
function buildPlants() {
  const r = rng(44), M4 = [], stalks = [], o = new THREE.Object3D(), stems = std({ color: '#4d5a2a', roughness: 0.85 });
  // a pointed heart, cupped along the midrib, with the tip curling back and a slightly wavy rim
  const NU = 6, NV = 9, gp = [], gu = [], gi = [], half = (v) => v < 0.28 ? 0.44 * Math.sqrt(Math.sin(v / 0.28 * Math.PI / 2)) : 0.44 * Math.pow(Math.cos((v - 0.28) / 0.72 * Math.PI / 2), 0.85);
  for (let b = 0; b <= NV; b++) for (let a = 0; a <= NU; a++) { const v = b / NV, u = a / NU * 2 - 1, w = half(v), lobe = v < 0.2 ? Math.abs(u) * (0.2 - v) * 0.75 : 0; gp.push(u * w, -v + lobe, Math.abs(u) * w * 0.42 - v * v * 0.3 + Math.sin(v * 11 + u * 2) * 0.03 * Math.abs(u)); gu.push(0.5 + u * w, 1 - v + lobe); }
  for (let b = 0; b < NV; b++) for (let a = 0; a < NU; a++) { const q = b * (NU + 1) + a; gi.push(q, q + NU + 1, q + 1, q + 1, q + NU + 1, q + NU + 2); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(gu, 2)); geo.setIndex(gi); geo.computeVertexNormals();
  // leaf skin: midrib, side veins, mottling; the second one is variegated. bump = same veins as relief
  const skin = (kind) => canvasTex(THREE, 256, 256, (g, w, h) => {
    const q = rng(kind === 'cream' ? 71 : 70), bump = kind === 'bump'; g.fillStyle = bump ? '#8a8a8a' : '#c4c9b4'; g.fillRect(0, 0, w, h);
    if (!bump) { const e = g.createRadialGradient(w / 2, h * 0.42, 10, w / 2, h * 0.42, 130); e.addColorStop(0, '#e6ead2'); e.addColorStop(1, '#8f9880'); g.fillStyle = e; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) { g.fillStyle = q() > 0.5 ? 'rgba(255,255,225,.10)' : 'rgba(30,50,20,.10)'; g.beginPath(); g.arc(q() * w, q() * h, 1 + q() * 5, 0, 7); g.fill(); }
      if (kind === 'cream') for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(255,252,214,${0.35 + q() * 0.5})`; g.beginPath(); const x = w * (0.15 + q() * 0.7), y = h * q(); g.ellipse(x, y, 5 + q() * 13, 12 + q() * 32, (x < w / 2 ? 0.7 : -0.7) + q() * 0.3, 0, 7); g.fill(); } }
    const vein = (lw, col) => { g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = lw * 1.9; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h * 0.97); g.stroke(); g.lineWidth = lw; for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const y = h * (0.05 + i * 0.12); g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * 46, y + 10, w / 2 + s * 108, y + 58); g.stroke(); } };
    if (bump) vein(6, '#d8d8d8'); else { vein(6, 'rgba(50,72,30,.28)'); vein(2.6, 'rgba(247,250,214,.85)'); }
  });
  // one trailing strand; ry is the way its leaves face
  const strand = (x, y, z, len, ry, size = 0.075, spread = 0.03) => {
    const n = Math.max(3, Math.round(len / 0.034)), pts = []; let a = 0, b = 0;
    for (let i = 0; i <= n; i++) {
      a += (r() - 0.5) * 0.022; b += (r() - 0.5) * 0.012; const c = Math.cos(ry), s = Math.sin(ry), px = x + a * c + b * s, pz = z - a * s + b * c, py = y - i / n * len; if (i % 3 === 0 || i === n) pts.push([px, py, pz]);
      const side = i % 2 ? 1 : -1, off = side * spread * (0.5 + r()); o.position.set(px + off * c + 0.012 * s, py, pz - off * s + 0.012 * c); o.rotation.set((r() - 0.5) * 0.7 - 0.15, ry + (r() - 0.5) * 1.1, side * (0.25 + r() * 0.7), 'YXZ'); o.scale.setScalar(size * (0.65 + r() * 0.6) * (1 - 0.35 * i / n)); o.updateMatrix(); M4.push([o.matrix.clone(), i / n]); stalks.push([px, py + 0.012, pz, o.position.x, o.position.y, o.position.z]);
    }
    if (pts.length > 1) world.add(tube(pts, 0.0036, stems));
    // now and then a curling tendril off the end
    if (r() < 0.35) { const e = pts[pts.length - 1], c = Math.cos(ry), s = Math.sin(ry), q = r() < 0.5 ? 1 : -1; world.add(tube(Array.from({ length: 12 }, (_, i) => { const k = i / 11, t = k * 9, w = 0.016 * (1 - k * 0.6) * q; return [e[0] + (Math.sin(t) * w) * c, e[1] - k * 0.05 - (1 - Math.cos(t)) * 0.008, e[2] - (Math.sin(t) * w) * s]; }), 0.0014, stems)); }
  };
  // ivy over the back corner of the left wall
  for (let i = 0; i < 44; i++) { const k = r(), z = -1.74 + k * 0.62, len = (0.35 + r() * 1.35) * (1 - k * 0.7); strand(D.x0 - 0.016 - r() * 0.03, D.slab - 0.01 - r() * 0.05, z, len, -Math.PI / 2, 0.092, 0.05); }
  // garland under the awning, longer by the corner post
  for (let i = 0; i < 54; i++) { const x = -1.38 + r() * 2.2, k = Math.max(0, (x - 0.35) / 0.5); strand(x, 3.2 - r() * 0.06, 1.56 + r() * 0.16, 0.14 + r() * 0.3 + (r() < 0.6 ? k * 0.75 : 0), 0, 0.075, 0.04); }
  // hanging pot on three chains by the pick-up counter
  { const hx = 1.1, hz = 1.12, hy = 2.98; put(cyl(0.105, 0.075, 0.13, pbr('plaster', 2, { bare: true, color: '#b5653a', roughness: 1.05 }), 36), hx, hy, hz); put(new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.009, 10, 40).rotateX(Math.PI / 2), pbr('plaster', 2, { bare: true, color: '#c4734a', roughness: 1.05 })), hx, hy + 0.065, hz); put(cyl(0.096, 0.096, 0.01, M.bark, 28), hx, hy + 0.058, hz);
    for (let i = 0; i < 3; i++) { const t = i / 3 * Math.PI * 2 + 0.4, A0 = [hx + Math.cos(t) * 0.1, hy + 0.065, hz + Math.sin(t) * 0.1], B0 = [hx, 3.4, hz]; for (let k = 0; k < 16; k++) { const f = (k + 0.5) / 16, m = new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.0022, 6, 12), M.black); m.scale.y = 1.7; m.rotation.y = k % 2 ? 1.57 : 0; world.add(m); m.position.set(...A0.map((v, d) => v + (B0[d] - v) * f)); } }
    for (let i = 0; i < 15; i++) { const t = i / 15 * Math.PI * 2, c = Math.cos(t), z = Math.sin(t); strand(hx + c * 0.112, hy + 0.085, hz + z * 0.112, 0.16 + r() * (i % 3 ? 0.26 : 0.5), Math.atan2(c, z), 0.068, 0.034); }
    for (let i = 0; i < 26; i++) { const t = r() * 6.3, q = r() * 0.085; o.position.set(hx + Math.cos(t) * q, hy + 0.1 + r() * 0.07, hz + Math.sin(t) * q); o.rotation.set(-0.5 - r() * 0.7, Math.PI / 2 - t, (r() - 0.5) * 0.6, 'YXZ'); o.scale.setScalar(0.05 + r() * 0.03); o.updateMatrix(); M4.push([o.matrix.clone(), r() * 0.8]); stalks.push([hx + Math.cos(t) * q * 0.5, hy + 0.06, hz + Math.sin(t) * q * 0.5, o.position.x, o.position.y, o.position.z]); } }
  const veins = fromHeight(skin('bump').image, 2.2), c = new THREE.Color();
  [['green', 0.8], ['cream', 1]].forEach(([kind], k) => {
    const lot = M4.filter((_, i) => (i * 7919 % 100 < 78) === (k === 0)), im = new THREE.InstancedMesh(geo, std({ map: skin(kind), ...veins, side: THREE.DoubleSide }), lot.length);
    // older leaves near the top are dark, new growth at the tips is bright; the odd one has yellowed
    lot.forEach(([m, t], i) => { im.setMatrixAt(i, m); im.setColorAt(i, r() < 0.035 ? c.setHSL(0.15, 0.55, 0.5, THREE.SRGBColorSpace) : c.setHSL(0.285 - t * 0.055 + (r() - 0.5) * 0.03, 0.42 + t * 0.14 + r() * 0.1, 0.27 + t * 0.17 + r() * 0.12 + k * 0.05, THREE.SRGBColorSpace)); });
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; world.add(im);
  });
  { const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0013, 0.0017, 1, 5), stems, stalks.length), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); stalks.forEach((s, i) => { a.set(s[0], s[1], s[2]); b.set(s[3], s[4], s[5]); o.position.copy(a).add(b).multiplyScalar(0.5); const d = b.clone().sub(a), l = Math.max(d.length(), 0.001); o.quaternion.setFromUnitVectors(up, d.divideScalar(l)); o.scale.set(1, l, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.frustumCulled = false; world.add(im); }
  // fairy lights woven through it
  const wire = Array.from({ length: 25 }, (_, i) => [-1.4 + i * 0.092, 3.02 - Math.abs(Math.sin(i * 0.52)) * 0.24, 1.7 + Math.sin(i) * 0.03]); world.add(tube(wire, 0.003, M.matte));
  const bulb = glow('#ffdf94'), halo = new THREE.SpriteMaterial({ map: canvasTex(THREE, 64, 64, (g) => { const q = g.createRadialGradient(32, 32, 1, 32, 32, 32); q.addColorStop(0, 'rgba(255,214,130,.85)'); q.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  for (let i = 1; i < 25; i += 2) { const p = wire[i], m = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 10), bulb); m.position.set(p[0], p[1] - 0.02, p[2]); const s = new THREE.Sprite(halo); s.scale.setScalar(0.14); s.position.copy(m.position); world.add(m, s); }
  // potted plant by the left post
  const px = -1.74, pz = 1.69, y = D.plinth.h; put(cyl(0.085, 0.066, 0.17, M.white, 32), px, y + 0.093, pz); put(cyl(0.077, 0.077, 0.01, M.bark, 24), px, y + 0.175, pz);
  const bg = new THREE.ConeGeometry(0.013, 1, 5).translate(0, 0.5, 0), blades = new THREE.InstancedMesh(bg, std({ roughness: 0.6 }), 90); for (let i = 0; i < 90; i++) { o.position.set(px, y + 0.17, pz); o.rotation.set(0.08 + r() * 0.85, r() * 6.3, 0, 'YXZ'); o.scale.set(1, 0.16 + r() * 0.16, 0.5); o.updateMatrix(); blades.setMatrixAt(i, o.matrix); blades.setColorAt(i, c.setHSL(0.27 + r() * 0.05, 0.5, 0.22 + r() * 0.16, THREE.SRGBColorSpace)); } blades.castShadow = true; blades.frustumCulled = false; world.add(blades);
}

/* ---------------- A-board ---------------- */
function buildAboard() {
  const g = new THREE.Group(), w = 0.44, h = 0.8, a = 0.13, tex = board(560, 1000, (c, W, H, img) => { c.fillStyle = '#1b1a1a'; c.fillRect(0, 0, W, H); c.textAlign = 'center'; c.fillStyle = '#f4f1ea'; c.font = '104px "Permanent Marker", cursive'; ['TWO MEN', 'BAGEL', 'HOUSE'].forEach((s, i) => c.fillText(s, W / 2, 150 + i * 118, W - 70)); c.fillStyle = '#f08a3c'; c.font = '66px "Permanent Marker", cursive'; c.fillText('WOOD FIRED', W / 2, 505, W - 80); if (img) c.drawImage(tint(img, '#f4f1ea'), 45, 590, W - 90, (W - 90) * img.height / img.width); }, 'assets/bagel-boys.png');
  for (const s of [1, -1]) { const p = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.022), M.black); b.position.y = h / 2; p.add(b); const f = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.05, h - 0.09), std({ map: tex, roughness: 0.85 })); f.position.set(0, h / 2 + 0.015, 0.0125); p.add(f); p.rotation.set(-a, s > 0 ? 0 : Math.PI, 0, 'YXZ'); p.position.z = s * Math.sin(a) * h; g.add(p); }
  g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); g.position.set(-1.27, D.plinth.h + 0.01, 1.655); g.rotation.y = 0.12; world.add(g);
}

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
/* ---------------- Inside: kitchen, dining, counter-top ---------------- */
function buildInside() {
  const r = rng(12), bagel = bagelFactory(THREE, r, pbr), G = new THREE.Group(); world.add(G);
  const on = (m, x, y, z) => put(m, x, y, z, G), S = (...a) => slab(...a, G), fl = D.plinth.h + 0.02, zW = D.z0 + 0.12, xL = D.x0 + 0.12;
  const pic = (n, w, h, x, y, z, ry = 0) => decal(loadTex(A + n + '.jpg'), w, h, x, y, z, ry, { color: '#a8a8a8' });

  /* stainless kitchen in the back-left corner, under its hood */
  S(xL, -0.5, fl, 1.7, zW, -1.12, M.brushed); S(xL, -0.48, 1.7, 1.74, zW, -1.08, M.steel); S(xL, -0.5, 1.74, 2.86, zW, zW + 0.012, M.brushed);
  { const hs = new THREE.Shape([[0, 0], [0.72, 0], [0.72, 0.12], [0.3, 0.56], [0, 0.56]].map(([a, b]) => new THREE.Vector2(a, b))), m = new THREE.Mesh(new THREE.ExtrudeGeometry(hs, { depth: 1.32, bevelEnabled: false }), M.brushed); m.rotation.y = -Math.PI / 2; on(m, -0.5, 2.86, zW); }
  S(-1.5, -0.78, 1.74, 1.95, zW + 0.04, -1.16, M.steel); S(-1.48, -0.8, 1.95, 1.965, zW + 0.06, -1.18, M.black);
  for (let i = 0; i < 5; i++) { const b = bagel(i); b.position.set(-1.38 + i * 0.13, 1.965, -1.38); G.add(b); }
  for (let i = 0; i < 4; i++) { const k = cyl(0.018, 0.018, 0.02, M.black, 16); k.rotation.x = Math.PI / 2; on(k, -1.4 + i * 0.17, 1.84, -1.15); }
  // wood-fired oven mouth, glowing
  S(-0.74, -0.5, 1.74, 2.2, zW + 0.02, -1.2, M.brown);
  S(-0.48, -0.28, fl, D.beam, zW, -1.42, M.brown);
  { const z = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.4), glow('#5a78ff')); z.position.set(xL + 0.02, 2.95, -0.95); G.add(z); }

  /* dining side: painting, light strips, high table and stools */
  S(-0.22, 1.02, 1.98, 3.0, zW, zW + 0.03, M.black); pic('painting', 1.21, 0.96, 0.4, 2.49, zW + 0.032);
  const poster = (n, w, h, x, y, z, a = 0) => { const c = Math.abs(Math.cos(a)) > 0.5, e = 0.006; c ? S(x - w / 2 - e, x + w / 2 + e, y - h / 2 - e, y + h / 2 + e, z, z + 0.008, M.black) : S(x, x + 0.008, y - h / 2 - e, y + h / 2 + e, z - w / 2 - e, z + w / 2 + e, M.black); pic(n, w, h, x + (c ? 0 : 0.0095), y, z + (c ? 0.0095 : 0), a); };
  for (const x of [-0.255]) S(x - 0.012, x + 0.012, 1.7, 3.35, zW, zW + 0.03, glow('#ffd23c'));
  S(-0.2, 1.0, 1.66, 1.7, zW, zW + 0.24, M.top);
  const legs = (x, z, w, d, y) => { for (const a of [-1, 1]) for (const b of [-1, 1]) bar([x + a * w * 0.42, y, z + b * d * 0.4], [x + a * w * 0.48, fl, z + b * d * 0.5], 0.013, M.black, G); };
  S(-0.9, 0.28, 1.86, 1.9, -0.68, -0.26, M.top); legs(-0.31, -0.47, 1.1, 0.4, 1.86);
  const stool = (x, z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.03, 6), M.seat); m.rotation.y = 0.5; on(m, x, 1.5, z); legs(x, z, 0.22, 0.24, 1.49); on(new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.006, 6, 20).rotateX(Math.PI / 2), M.black), x, 0.95, z); };
  for (const x of [-0.7, -0.31, 0.08]) { stool(x, -0.06); stool(x, -0.88); }
  // long black strip lamps
  for (const [x, z, ry] of [[-0.31, -0.47, 0], [-0.55, 0.5, 0]]) { S(x - 0.5, x + 0.5, 3.16, 3.23, z - 0.05, z + 0.05, M.black); S(x - 0.48, x + 0.48, 3.152, 3.16, z - 0.04, z + 0.04, glow('#fff1d2')); for (const q of [-0.4, 0.4]) S(x + q - 0.003, x + q + 0.003, 3.23, D.beam + 0.02, z - 0.003, z + 0.003, M.black); }
  // tiled column behind the pick-up counter carries the "fire in the hole" board
  pic('fire', 0.17, 0.21, -0.38, 2.75, -1.416);

  /* left wall: posters over the espresso bar */
  const lx = xL + 0.004, ry = Math.PI / 2;
  S(xL, xL + 0.03, 2.44, 3.24, -0.9, -0.28, pbr('plaster', 1, { bare: true, color: '#d9560f', roughness: 0.85 })); pic('puffs', 0.62, 0.8, xL + 0.0315, 2.84, -0.59, ry); poster('tray', 0.2, 0.15, lx, 2.52, 0.33, ry); poster('money', 0.34, 0.472, lx, 2.86, -0.06, ry); poster('hall', 0.34, 0.1625, lx, 2.53, -0.06, ry);
  poster('warning', 0.34, 0.472, lx, 2.86, 0.33, ry); poster('arts', 0.34, 0.486, lx, 2.86, 0.72, ry); poster('skull', 0.34, 0.472, lx, 2.86, 1.1, ry); poster('craving', 0.3, 0.417, lx, 2.38, 0.72, ry); poster('forged', 0.3, 0.417, lx, 2.38, 1.1, ry);
  S(xL, -1.36, fl, 1.68, -0.98, 0.9, M.matte); S(xL, -1.34, 1.68, 1.72, -0.98, 0.92, M.top);
  const esp = new THREE.Group(), eb = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); esp.add(o); };
  eb(0.8, 0.2, 0.38, 0, 0.36, 0, M.black); eb(0.8, 0.2, 0.18, 0, 0.17, -0.1, M.black); eb(0.76, 0.035, 0.34, 0, 0.05, 0.05, M.brushed); eb(0.82, 0.012, 0.4, 0, 0.466, 0, M.steel);
  for (const gx of [-0.21, 0.21]) { const h = cyl(0.045, 0.05, 0.05, M.steel); h.position.set(gx, 0.24, 0.11); esp.add(h); const k = cyl(0.012, 0.014, 0.14, M.black, 12); k.rotation.x = Math.PI / 2 - 0.2; k.position.set(gx, 0.205, 0.22); esp.add(k); }
  for (let t = 0; t < 5; t++) for (let k = 0; k < 4 + (t % 3) * 3; k++) { const c = cyl(0.04, 0.03, 0.03, t % 2 ? M.white : M.black, 18); c.position.set(-0.3 + t * 0.15, 0.49 + k * 0.021, 0); esp.add(c); }
  esp.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); esp.position.set(xL + 0.22, 1.72, 0.05); esp.rotation.y = ry; G.add(esp);

  /* on the front counter */
  const cy = D.counter, black = toteTexture();
  const craft = board(512, 512, (g, w, h) => { g.fillStyle = '#cda877'; g.fillRect(0, 0, w, h); g.fillStyle = '#17120d'; g.textAlign = 'center'; g.font = '104px "Archivo Black", sans-serif'; ['TWO', 'MEN', 'BAGEL', 'HOUSE'].forEach((s, i) => g.fillText(s, w / 2, 140 + i * 98, w - 90)); });
  const bag = (x, z, a, map, side, s = 1) => {
    const g = new THREE.Group(), w = 0.29 * s, h = 0.33 * s, d = 0.15 * s, geo = new THREE.BoxGeometry(w, h, d), p = geo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setZ(i, p.getZ(i) * 0.7); geo.computeVertexNormals();
    const f = std({ map, roughness: 0.75 }), m = new THREE.Mesh(geo, [side, side, side, side, f, side]); m.position.y = h / 2; g.add(m);
    for (const q of [-1, 1]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.055 * s, 0.006, 8, 24, Math.PI), side); t.position.set(0, h, q * d * 0.3); t.scale.y = 1.4; g.add(t); }
    g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); g.position.set(x, cy, z); g.rotation.y = a; G.add(g);
  };
  bag(-1.22, 1.34, 0.12, craft, M.kraft); bag(0.96, 0.86, ry - 0.1, black, M.black, 0.95);
  // card terminal and till screen
  const scr = board(384, 288, (g, w, h) => { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#141414'; g.fillRect(0, 0, w, 48); g.fillStyle = '#f5b021'; g.textAlign = 'left'; g.font = '700 26px "Space Mono", monospace'; g.fillText('TMBH JOO CHIAT', 16, 33); ['#d9430c', '#f5b021', '#35a03c', '#35a03c', '#d9430c', '#f5b021'].forEach((c, i) => { g.fillStyle = c; g.fillRect(16 + (i % 3) * 120, 64 + Math.floor(i / 3) * 80, 108, 68); }); g.fillStyle = '#141414'; g.fillRect(16, 232, w - 32, 42); });
  const pos = new THREE.Group(), tb = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.215, 0.016), M.black), ts = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.195), new THREE.MeshBasicMaterial({ map: scr, toneMapped: false })); ts.position.z = 0.0088; tb.add(ts); tb.position.y = 0.17; tb.rotation.x = -0.3; pos.add(tb);
  { const a = cyl(0.065, 0.075, 0.014, M.steel); a.position.y = 0.007; const b = cyl(0.012, 0.012, 0.13, M.steel, 12); b.position.y = 0.075; pos.add(a, b); } pos.traverse((o) => { if (o.isMesh) o.castShadow = true; }); pos.position.set(-0.8, cy, 1.34); pos.rotation.y = 0.1; G.add(pos);
  const till = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.26), new THREE.MeshBasicMaterial({ visible: false })); till.position.set(-0.8, cy + 0.16, 1.36); world.add(till); addHotspot(till, 'order', 'Order here');
  // wooden menu on an easel
  const menu = board(900, 1100, (g, w, h) => {
    g.fillStyle = '#c89255'; g.fillRect(0, 0, w, h); const q = rng(5); for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(${q() > 0.5 ? '255,220,160' : '90,50,18'},.08)`; g.fillRect(0, q() * h, w, 1 + q() * 5); }
    g.fillStyle = '#1b120a'; g.textAlign = 'center'; g.font = '92px "Archivo Black", sans-serif'; g.fillText('G.O.A.T', w / 2, 108); g.font = '36px "Archivo Black", sans-serif'; g.fillText('GREATEST OF ALL TIME', w / 2, 158); g.fillRect(50, 182, w - 100, 5);
    const n = MENU.goat.length, st = (h - 235) / n; g.font = `${Math.min(46, st * 0.62)}px "Archivo Black", sans-serif`; MENU.goat.forEach((it, i) => { const y = 240 + i * st; g.textAlign = 'left'; g.fillText(it.name.toUpperCase(), 60, y, 640); g.textAlign = 'right'; g.fillText(it.price, w - 60, y); });
  });
  const mb = new THREE.Group(), wood = pbr('wood', 1.6, { color: '#d0a276' }), mp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.49, 0.018), wood), mf = new THREE.Mesh(new THREE.PlaneGeometry(0.39, 0.48), std({ map: menu, roughness: 0.65 })); mp.position.y = 0.245; mf.position.set(0, 0.245, 0.0095); mb.add(mp, mf); mb.rotation.set(-0.2, 0.08, 0, 'YXZ'); mb.position.set(-0.32, cy, 1.4); mp.castShadow = true; G.add(mb); addHotspot(mf, 'menu', 'G.O.A.T menu'); addHotspot(mp, 'menu', 'G.O.A.T menu');
  // napkins, cups, jar of cutlery
  S(0.02, 0.18, cy, cy + 0.07, 1.28, 1.42, M.white); for (let t = 0; t < 2; t++) for (let k = 0; k < 7; k++) on(cyl(0.04, 0.03, 0.03, M.kraft, 18), 0.3 + t * 0.1, cy + 0.015 + k * 0.021, 1.34);
  const pot = (x, z, m, col, n, R = 0.045) => { on(cyl(R, R * 0.92, 0.13, m, 24, true), x, cy + 0.065, z); on(cyl(R * 0.9, R * 0.9, 0.01, m, 24), x, cy + 0.006, z); for (let i = 0; i < n; i++) { const s = cyl(0.004, 0.004, 0.19, col, 8); s.rotation.set((r() - 0.5) * 0.35, 0, (r() - 0.5) * 0.35); on(s, x + (r() - 0.5) * R, cy + 0.12, z + (r() - 0.5) * R); } };

  /* on the pick-up side: bagel case, sauces, cutlery */
  const c0 = 0.24, c1 = 0.7, a0 = 0.68, a1 = 1.06, ch = 0.44; S(a0, a1, cy, cy + 0.03, c0, c1, M.steel); S(a0 + 0.03, a1, cy + ch, cy + ch + 0.012, c0, c1, M.steel);
  for (const [i, y] of [[0, 0.035], [1, 0.235]]) { if (i) { const s = S(a0, a1 - 0.02, cy + y - 0.01, cy + y - 0.004, c0 + 0.01, c1 - 0.01, M.glass); s.castShadow = false; } for (let k = 0; k < 8; k++) { const b = bagel(k + i * 2); b.position.set(a0 + 0.12 + (k % 2) * 0.16, cy + y, c0 + 0.075 + Math.floor(k / 2) * 0.105); b.scale.setScalar(0.62); G.add(b); } }
  for (const m of [S(a1 - 0.006, a1, cy + 0.03, cy + ch, c0, c1, M.glass), S(a0, a1, cy + 0.03, cy + ch, c0, c0 + 0.006, M.glass), S(a0, a1, cy + 0.03, cy + ch, c1 - 0.006, c1, M.glass)]) { m.castShadow = false; m.renderOrder = 5; }
  for (const z of [c0, c1 - 0.01]) S(a1 - 0.01, a1 + 0.002, cy + 0.03, cy + ch, z, z + 0.01, M.steel);
  const sauce = (x, z, col, cap) => { const m = std({ color: col, roughness: 0.3 }); on(cyl(0.034, 0.036, 0.15, m, 24), x, cy + 0.075, z); on(cyl(0.012, 0.033, 0.03, m, 24), x, cy + 0.165, z); on(cyl(0.005, 0.012, 0.045, std({ color: cap, roughness: 0.4 }), 16), x, cy + 0.2, z); };
  sauce(1.0, 0.12, '#d3401a', '#2f9a48'); sauce(1.02, 0.02, '#c91d1d', '#c91d1d'); sauce(0.92, 0.05, '#c91d1d', '#c91d1d');
  pot(1.0, -0.18, M.black, std({ color: '#dcb27a', roughness: 0.8 }), 18, 0.055); pot(0.86, -0.18, M.black, M.white, 12, 0.05);
  // the shout-out mic
  on(cyl(0.05, 0.055, 0.012, M.black), 0.9, cy + 0.006, -0.35); bar([0.9, cy, -0.35], [0.9, cy + 0.24, -0.35], 0.006, M.black, G); bar([0.86, cy + 0.22, -0.35], [0.98, cy + 0.27, -0.35], 0.014, M.black, G); on(new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 12), M.brushed), 0.99, cy + 0.275, -0.35);

  for (const [x, y, z, i, c] of [[0.3, 2.95, -0.65, 4.5, '#ffd09a'], [-0.8, 2.95, 0.4, 4.2, '#ffd3a0'], [-1.0, 2.6, -0.9, 1.8, '#ffe6c8'], [-0.2, 2.9, 1.75, 1.3, '#ffcf80'], [-0.2, 2.4, -1.45, 1, '#ffc02a']]) { const l = new THREE.PointLight(c, i, 4, 1.8); l.position.set(x, y, z); G.add(l); }
}

/* ---------------- Assemble ---------------- */
function addHotspot(obj, key, label) { obj.userData.hot = { key, label }; hotspots.push(obj); }
buildShell(); buildMural(); buildLogs(); buildCounter(); buildFront(); buildMunchies(); buildLetters(); buildPlants(); buildAboard(); buildInside();
metricUVs(world);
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
const MENU_PAGE = EMBED ? new URL('../../outlets/joo-chiat/menu/', location.href).href : null;
if (EMBED) {
  const pm = document.getElementById('panel-menu'); pm.classList.add('framed');
  pm.innerHTML = '<button class="close" aria-label="Back">←  Back</button><iframe title="Two Men Bagel House Joo Chiat menu" loading="lazy"></iframe>';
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
  const h = pick(e); const k = h?.userData.hot.key; if (k === 'wall') flyTo(V(k)); else if (k) open(k);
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
