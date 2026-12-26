import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MENU } from './menu.js';
import { canvasTex, rng } from './interior.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BOARD, drawBoard } from './holland-menu.js';
import { LETTERS } from './holland-data.js';
import { WORD, MOSS } from './holland-grass.js';
import { pbrKit } from './pbr.js';

/* ------------------------------------------------------------------ *
 * TMBH Holland Village, the white brick shop with the timber deck.
 * Modelled in code on the same measurements as the other outlets
 * (walls, plinth, bench, counter height, roof, lettering span) with a
 * rounded front-right corner. Front (TWO MEN BAGEL HOUSE) is +z, the
 * red bar and steps are +x.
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
  menu:  { pos: [4.0, 2.75, 0.55], target: [0.5, 2.72, 0.5] },
  order: { pos: [2.2, 3.2, 6.4],   target: [-0.15, 2.4, 1.1] },
  about: { pos: [0.2, 2.9, 7.4],   target: [-0.55, 2.75, 1.2] },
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
const A = 'assets/holland/';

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
  g.userData.metric = true; return put(new THREE.Mesh(g, mat), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, parent);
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
const { relief, pbr, fit: metricUVs, fromHeight, LITE } = pbrKit(THREE, texLoader);
const RED = '#c2162c', INKY = '#15120f';
const BK = 1.85;      // brick texture repeats per metre
const M = {
  concrete: pbr('concrete', 1 / 1.6, { color: '#fbfbfd' }),
  brick: pbr('brick', BK, { color: '#fffaf1' }),
  brickIn: pbr('brick', BK, { color: '#f6e8d5' }),
  deck: pbr('deck', 1 / 1.08, { color: '#fffdf8' }),
  timber: pbr('deck', [1 / 1.08, 1 / 1.08], { color: '#ffffff' }),
  finger: pbr('finger', [1 / 0.48, 1 / 0.444], { envMapIntensity: 1.2 }),
  walnut: pbr('wood', 1 / 1.25, { color: '#8a5a3c', envMapIntensity: 1.1 }),
  slat: pbr('wood', 1 / 0.9, { color: '#9c6844' }),
  oak: pbr('wood', 1 / 0.9, { color: '#d9b684' }),
  brown: pbr('wood', 1 / 1.25, { color: '#6b4630' }),
  black: pbr('powder', 3.3, { bare: true, color: '#161616', roughness: 0.6 }),
  matte: pbr('powder', 3.3, { bare: true, color: '#121111', roughness: 0.95 }),
  gun: pbr('worn', 2.4, { bare: true, color: '#5c6166', envMapIntensity: 1.2 }),
  red: pbr('powder', 3.3, { bare: true, color: '#b5121f', roughness: 0.42, envMapIntensity: 1.2 }),
  steel: pbr('brushed', 1.7, { color: '#e6e8ea', roughness: 0.8, envMapIntensity: 1.3, depth: 0.7 }),
  chrome: std({ color: '#cdd1d4', metalness: 1, roughness: 0.24, envMapIntensity: 1.3 }),
  rubber: std({ color: '#1b1b1b', roughness: 0.9 }),
  white: pbr('kraft', 1, { bare: true, color: '#f4f1ea', roughness: 0.75, depth: 0.5 }),
  wpaint: pbr('wood', 1, { bare: true, color: '#efece5', roughness: 1.0, depth: 0.6 }),
  kraft: pbr('kraft', 2.5),
  terra: pbr('terracotta', 2.2, { bare: true, color: '#b4694a', depth: 0.5 }),
  clay: pbr('plaster', 2, { bare: true, color: '#9d7f69', roughness: 1.0 }),
  dark: pbr('plaster', 2, { bare: true, color: '#3f4043', roughness: 1.0 }),
  soil: pbr('bark', 3, { bare: true, color: '#3a2a20' }),
  bark: pbr('bark', 3, { bare: true, color: '#75604c' }),
  tmold: std({ color: '#e0a21c', roughness: 0.4 }),
  frame: pbr('wood', 1 / 0.9, { color: '#4a2f22' }),
  cork: pbr('plaster', 3, { bare: true, color: '#b98a56', roughness: 1.0 }),
  mossBed: std({ color: '#16260e', roughness: 1 }),
  fleece: pbr('plaster', 6, { bare: true, color: '#f3efe6', roughness: 1.0, depth: 0.8 }),
};
const glow = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
const fonts = Promise.all(['40px "Archivo Black"', '40px "Permanent Marker"', '40px "Anton"', '40px "Caveat Brush"', '700 40px "Space Mono"', '600 40px "Archivo"'].map((f) => document.fonts.load(f)));
// canvas sign that repaints when its fonts (and optional picture) are ready
function board(w, h, draw, url) {
  let img = null; const t = canvasTex(THREE, w, h, (g) => draw(g, w, h, null)), again = () => { draw(t.image.getContext('2d'), w, h, img); t.needsUpdate = true; };
  fonts.then(again); if (url) new THREE.ImageLoader(manager).load(url, (i) => { img = i; again(); });
  t.anisotropy = 16; return t;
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
  g.userData.metric = true; return put(new THREE.Mesh(g, mat), cx, cy, cz, parent);
}
// surface swept along a path: rows are [height, distance out from the path], listed bottom to top.
// UVs in metres, or 0..1 over the whole sheet for artwork
function sweep(p, rows, mat, art = false) {
  const s = along(p), L = s[s.length - 1], y0 = rows[0][0], H = rows[rows.length - 1][0] - y0, n = rows.length, pos = [], uv = [], ix = [];
  p.forEach(([x, z, a, b], i) => rows.forEach(([y, o]) => { pos.push(x + a * o, y, z + b * o); if (art) uv.push(s[i] / L, (y - y0) / H); else uv.push(s[i], y); }));
  for (let i = 1; i < p.length; i++) for (let j = 1; j < n; j++) { const k = i * n + j; ix.push(k - n - 1, k - 1, k - n, k - n, k - 1, k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; world.add(m); return m;
}
// lettering stretched to an exact box, so it fills the board like the painted original
function lettering(g, s, x, y, w, h, font, color, skew = 0) {
  g.save(); g.font = `400px ${font}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; const m = g.measureText(s), tw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, th = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  g.translate(x, y); g.transform(1, 0, skew, 1, 0, 0); g.scale(w / tw, h / th); g.fillStyle = color; g.fillText(s, m.actualBoundingBoxLeft, -m.actualBoundingBoxDescent); g.restore();
}
/* ---------------- Structure ---------------- */
const XL = D.x0 + 0.12, ZP = 0.72, XW = 0.3, ZR = -0.86, XD = 1.09, FE = -1.22;      // inside faces: left wall, mural wall, the wall by the bar, its return; the door screen; far end of the sign
function buildShell() {
  const { x0, x1, z0, z1, plinth: p, bench: b } = D, base = p.h, t = 0.12, top = D.slab, dk = base + 0.028;
  raise(plan(p.x0, p.x1, p.z0, p.z1, 0.8), 0, base, M.concrete);
  raise(plan(x0 - 0.02, 1.25, z0 - 0.02, 1.64, 0.6), top, D.roof, M.concrete);
  // whitewashed deck: boards run along each side, meeting in line with the counter's corner
  const o = plan(x0, p.x1 - 0.03, z0, p.z1 - 0.03, 0.77), zs = 0.98;
  raise([[x0, zs], ...o.slice(1, -1).filter(([, z]) => z >= zs), [p.x1 - 0.03, zs]], base, dk, M.deck);
  { const m = raise([[XL - 0.02, z0 + 0.1], [XL - 0.02, zs], [p.x1 - 0.03, zs], [p.x1 - 0.03, z0]], base, dk, M.deck), uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i)); }
  // painted brick walls
  slab(x0, x0 + t, base, top, z0, 1.565, M.brick); slab(x0, x1, base, top, z0, z0 + t, M.brick); slab(0.98, x1, base, top, z0, -1.66, M.brick);
  // inside: mural wall, the wall by the bar and its return
  slab(XL, XW, base, top, ZP - 0.06, ZP, M.brickIn); slab(XW - 0.06, XW, base, top, ZR, ZP, M.brickIn); slab(XW, XD, base, top, ZR - 0.06, ZR, M.brickIn);
  // ceiling papered with film and comic posters, between black beams
  const col = loadTex(A + 'collage.webp'); col.wrapS = col.wrapT = THREE.RepeatWrapping; col.repeat.set(1 / 1.7, 1 / 1.7); col.anisotropy = 16;
  M.collage = std({ map: col, ...relief('paper', [1.4, 1.4], 0.8), roughness: 0.7, side: THREE.DoubleSide }); M.collage.color.set('#e2dcd2');
  slab(XL, 1.02, 3.93, 3.95, z0 + t, 1.44, M.collage); for (let i = 0; i < 6; i++) slab(XL, 1.04, 3.84, 3.93, 1.2 - i * 0.52, 1.255 - i * 0.52, M.black);
}

/* ---------------- Left wall: barn lamp ---------------- */
function buildWalls() {
  const x = D.x0, zc = -0.5, y = 3.14;
  put(cyl(0.05, 0.05, 0.022, M.black, 32), x - 0.011, y, zc).rotation.z = Math.PI / 2;
  world.add(tube([[x - 0.02, y, zc], [x - 0.09, y + 0.02, zc], [x - 0.16, y + 0.12, zc], [x - 0.25, y + 0.15, zc], [x - 0.31, y + 0.09, zc], [x - 0.32, y - 0.02, zc]], 0.0105, M.black));
  const sh = new THREE.Mesh(new THREE.LatheGeometry([[0.018, 0.12], [0.03, 0.118], [0.034, 0.08], [0.05, 0.062], [0.1, 0.03], [0.138, 0], [0.142, -0.004], [0.136, -0.004], [0.098, 0.024], [0.045, 0.056]].map(([a, b]) => new THREE.Vector2(a, b)), 48), std({ color: '#17171a', roughness: 0.42, metalness: 0.35, side: THREE.DoubleSide })); put(sh, x - 0.32, y - 0.14, zc);
  { const b = new THREE.Mesh(new THREE.SphereGeometry(0.036, 20, 16), glow('#ffe7b8')); b.position.set(x - 0.32, y - 0.125, zc); world.add(b); }
  const wash = canvasTex(THREE, 512, 512, (g, W, H) => { const q = g.createRadialGradient(W / 2, H * 0.1, 10, W / 2, H * 0.3, W * 0.62); q.addColorStop(0, 'rgba(255,214,140,.62)'); q.addColorStop(0.4, 'rgba(255,206,128,.26)'); q.addColorStop(1, 'rgba(255,200,120,0)'); g.beginPath(); g.moveTo(W * 0.34, 0); g.lineTo(W * 0.66, 0); g.lineTo(W, H); g.lineTo(0, H); g.fillStyle = q; g.filter = 'blur(26px)'; g.fill(); g.filter = 'none'; });
  const lit = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.25), new THREE.MeshBasicMaterial({ map: wash, transparent: true, depthWrite: false })); lit.rotation.y = -Math.PI / 2; lit.position.set(x - 0.004, y - 0.72, zc); world.add(lit);
  const s = new THREE.SpotLight('#ffd596', 4, 3, 0.85, 0.7, 1.5); s.position.set(x - 0.32, y - 0.12, zc); s.target.position.set(x - 0.1, y - 1.2, zc); world.add(s, s.target);
}

/* ---------------- Signs under the roof ---------------- */
function buildFascia() {
  const r = 0.54, zf = D.c.z + r, xs = D.x0, y0 = D.beam, y1 = D.slab, L = D.c.x - xs;
  const skin = { ...relief('powder', [6, 2], 0.6), metalness: 0, roughness: 0.62, side: THREE.DoubleSide };
  // front: corrugated zinc sheet, painted white with the name in red
  const ridges = 13, n = ridges * 10, rows = Array.from({ length: n + 1 }, (_, i) => [y0 + (y1 - y0) * i / n, 0.0034 * Math.cos(i / n * ridges * 6.2832)]);
  const name = board(4096, Math.round(4096 * (y1 - y0) / L), (g, w, h) => { g.fillStyle = '#f1efea'; g.fillRect(0, 0, w, h); const q = rng(3); for (let i = 0; i < 90; i++) { const x = q() * w, l = 60 + q() * 380; g.fillStyle = `rgba(120,108,92,${0.03 + q() * 0.05})`; g.fillRect(x, q() * h * 0.6, 2 + q() * 5, l); } lettering(g, 'TWO MEN BAGEL HOUSE', w * 0.052, h * 0.86, w * 0.9, h * 0.7, '"Anton", sans-serif', RED); });
  const front = sweep([[xs, zf, 0, 1], [D.c.x, zf, 0, 1]], rows, std({ map: name, ...skin }), true); addHotspot(front, 'about', 'Two Men Bagel House');
  slab(XL, D.c.x, y0, y1, zf - 0.05, zf - 0.012, M.matte); slab(xs - 0.008, xs, y0, y1, zf - 0.014, zf + 0.006, M.white); slab(xs - 0.008, D.c.x + 0.012, y0 - 0.022, y0 + 0.002, zf - 0.014, zf + 0.016, M.black); slab(D.c.x, D.c.x + 0.014, y0 - 0.022, y1, zf - 0.05, zf + 0.014, M.white);
  for (let i = 0; i < 9; i++) for (const y of [y0 + 0.043, y1 - 0.043]) { const k = cyl(0.0055, 0.0055, 0.005, M.steel, 8); k.rotation.x = Math.PI / 2; put(k, xs + 0.05 + i * (L - 0.1) / 8, y, zf + 0.006); }

  // right: painted boards that sweep round the corner, a little lower so the ceiling shows over them
  const h0 = 3.06, h1 = 3.68, N = 7, bh = (h1 - h0) / N, pr = []; for (let i = 0; i < N; i++) { const a = h0 + i * bh; pr.push([a + 0.0008, -0.006], [a + 0.005, -0.0006], [a + 0.009, 0], [a + bh - 0.009, 0], [a + bh - 0.005, -0.0006], [a + bh - 0.0008, -0.006]); }
  const p = bend(r, D.c.x, FE, 40), len = along(p).at(-1);
  const best = board(4096, Math.round(4096 * (h1 - h0) / len), (g, w, h) => {
    const m = w / len; g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, w, h); const q = rng(4); for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(110,98,80,${0.02 + q() * 0.035})`; g.fillRect(q() * w, q() * h, 80 + q() * 420, 1.5 + q() * 2); }
    lettering(g, 'HOME OF THE BEST BAGELS', 0.8 * m, h * 0.68, 2.16 * m, h * 0.55, '"Anton", sans-serif', RED); lettering(g, 'MADE THE HARD WAY', 0.16 * m, h * 0.9, 0.62 * m, h * 0.12, '"Caveat Brush", cursive', RED, -0.12); lettering(g, 'SINCE 2014', 2.4 * m, h * 0.93, 0.5 * m, h * 0.15, '"Caveat Brush", cursive', RED, -0.12);
    g.fillStyle = 'rgba(40,34,28,.5)'; for (let i = 1; i < N; i++) g.fillRect(0, h * i / N - 1.5, w, 3); });
  const side = sweep(p, pr, std({ map: best, ...relief('wood', [3, 1], 0.5), metalness: 0, roughness: 0.62, side: THREE.DoubleSide }), true); addHotspot(side, 'about', 'Home of the best bagels');
  ring(r - 0.05, r - 0.012, D.c.x, FE, h0, h1, M.matte); ring(r - 0.055, r + 0.012, D.c.x, FE - 0.004, h0 - 0.022, h0 + 0.002, M.black); ring(r - 0.055, r + 0.006, D.c.x, FE - 0.004, h1 - 0.002, h1 + 0.014, M.black); slab(D.c.x + r - 0.055, D.c.x + r + 0.012, h0 - 0.022, h1 + 0.014, FE - 0.018, FE, M.black);
  // poster-lined cove behind the gap, with its black steel
  sweep(bend(0.43, D.c.x - 0.6, FE), [[3.3, -0.02], [3.93, -0.16]], M.collage); { const q = bend(0.45, D.c.x, FE + 0.03), s = along(q), T = s.at(-1); for (let i = 0; i <= 7; i++) { const [x, z, a, b] = at(q, s, T * i / 7); bar([x - a * 0.02, 3.6, z - b * 0.02], [x - a * 0.1, D.slab, z - b * 0.1], 0.013, M.black); if (i) { const [u, v, c, d] = at(q, s, T * (i - 0.62) / 7); bar([u - c * 0.02, 3.64, v - d * 0.02], [x - a * 0.09, D.slab - 0.01, z - b * 0.09], 0.009, M.black); } } }
}

/* ---------------- Right-hand bay: plain brick outer wall with the arcade machine ---------------- */
function buildBay() {
  const base = D.plinth.h + 0.028; slab(0.82, 0.88, base, D.slab, -1.67, ZR - 0.05, M.brick); arcade(0.885, base, -1.29);
}
// upright two-player cabinet. The game, "Bagel Brawl", is made up: the shop's own bagel characters, not a real title
function arcade(px, py, pz) {
  const g = new THREE.Group(), W = 0.66, IN = W / 2 - 0.024, R = (...q) => rbox(...q, g), S = (...q) => slab(...q, g); g.rotation.y = Math.PI / 2; g.position.set(px, py, pz); world.add(g);
  const boys = A + 'boys.webp', YEL = '#f6b52a', CREAM = '#f7efdc', boy = (c, img, k, x, y, h, flip) => { if (!img) return; const [sx, sw] = k ? [963, 702] : [0, 918], w = h * sw / 1050; c.save(); c.translate(x, y); if (flip) c.scale(-1, 1); c.drawImage(img, sx, 0, sw, 1050, -w / 2, 0, w, h); c.restore(); };
  const burst = (c, w, h, cx, cy, a, b, n = 18) => { c.fillStyle = a; c.fillRect(0, 0, w, h); c.fillStyle = b; for (let i = 0; i < n; i++) { const t = i / n * 6.2832, u = t + 3.1416 / n, L = w + h; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(t) * L, cy + Math.sin(t) * L); c.lineTo(cx + Math.cos(u) * L, cy + Math.sin(u) * L); c.fill(); } };
  const title = (c, x, y, w, h, col = CREAM) => { for (const [d, k] of [[h * 0.07, INKY], [0, col]]) lettering(c, 'BAGEL BRAWL', x + d, y + d, w, h, '"Anton", sans-serif', k, -0.12); };
  // side panels cut to the cabinet's outline
  const P = [[0, 0], [0.5, 0], [0.5, 0.79], [0.585, 0.89], [0.585, 0.965], [0.385, 1.05], [0.3, 1.6], [0.42, 1.655], [0.44, 1.93], [0.4, 1.97], [0, 1.97]], SW = 0.6, SH = 2, shape = new THREE.Shape(P.map(([a, b]) => new THREE.Vector2(a, b)));
  const art = board(1200, 4000, (c, w, h, img) => { burst(c, w, h, w * 0.42, h * 0.76, '#b3141f', '#cf2a22', 20); c.fillStyle = YEL; c.beginPath(); c.arc(w * 0.42, h * 0.775, 440, 0, 7); c.fill(); boy(c, img, 0, w * 0.42, h * 0.64, 1010); c.save(); c.translate(w * 0.36, h * 0.545); c.rotate(-Math.PI / 2); title(c, 0, 0, h * 0.46, w * 0.25, CREAM); c.restore(); c.fillStyle = INKY; c.fillRect(0, h * 0.945, w, h * 0.055); c.fillStyle = YEL; c.fillRect(0, h * 0.938, w, h * 0.007); }, boys);
  const sideM = std({ map: art, ...relief('powder', [2, 6], 0.4), metalness: 0, roughness: 0.38, envMapIntensity: 1.1 });
  for (const s of [-1, 1]) {
    const e = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: false }), uv = e.attributes.uv, p = e.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, s < 0 ? p.getX(i) / SW : p.getX(i) / SW, p.getY(i) / SH);
    const m = new THREE.Mesh(e, sideM); m.rotation.y = -Math.PI / 2; put(m, s * (W / 2) + (s < 0 ? 0.022 : 0), 0, 0, g);
    g.add(tube(P.slice(1, -1).map(([a, b]) => [s * (W / 2 - 0.011), b, a]), 0.0085, M.tmold, { sharp: true }));
  }
  // carcass, kick plate and coin door
  S(-IN, IN, 0.05, 0.8, 0.02, 0.47, M.black); S(-IN, IN, 0, 0.05, 0.02, 0.43, M.rubber); S(-IN, IN, 0.8, 1.95, 0.01, 0.2, M.matte); S(-IN, IN, 1.93, 1.955, 0.02, 0.4, M.black); S(-IN, IN, 0.79, 0.9, 0.02, 0.492, M.black); S(-IN, IN, 0.88, 1.09, 0.02, 0.36, M.matte);
  R(-0.15, 0.15, 0.16, 0.62, 0.465, 0.482, 0.006, M.gun); R(-0.132, 0.132, 0.36, 0.602, 0.478, 0.49, 0.005, M.black); R(-0.132, 0.132, 0.178, 0.346, 0.478, 0.488, 0.005, M.black);
  for (const x of [-0.066, 0.066]) { R(x - 0.036, x + 0.036, 0.46, 0.575, 0.487, 0.5, 0.004, M.steel); const l = new THREE.Mesh(new THREE.PlaneGeometry(0.044, 0.05), new THREE.MeshBasicMaterial({ map: coin(), toneMapped: false })); l.position.set(x, 0.535, 0.5008); g.add(l); S(x - 0.003, x + 0.003, 0.47, 0.5, 0.4995, 0.5008, M.matte); R(x - 0.024, x + 0.024, 0.385, 0.435, 0.487, 0.495, 0.003, M.steel); S(x - 0.016, x + 0.016, 0.392, 0.426, 0.4945, 0.4956, M.matte); }
  put(cyl(0.011, 0.011, 0.008, M.chrome, 20), 0, 0.262, 0.491, g).rotation.x = Math.PI / 2; for (const x of [-0.138, 0.138]) for (const y of [0.175, 0.605]) put(cyl(0.005, 0.005, 0.004, M.chrome, 10), x, y, 0.484, g).rotation.x = Math.PI / 2;
  const kick = new THREE.Mesh(new THREE.PlaneGeometry(IN * 2, 0.13), std({ map: board(1400, 298, (c, w, h) => { burst(c, w, h, w / 2, h / 2, '#b3141f', '#cf2a22', 28); lettering(c, 'MADE THE HARD WAY', 170, h * 0.72, w - 340, h * 0.44, '"Caveat Brush", cursive', CREAM, -0.1); }), roughness: 0.45 })); kick.position.set(0, 0.725, 0.4712); g.add(kick);
  // control deck: tilted board with two sticks, six buttons a side, start buttons
  { const a = [0.585, 0.962], b = [0.385, 1.047], L = Math.hypot(a[0] - b[0], a[1] - b[1]), d = new THREE.Group(); d.position.set(0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2); d.rotation.x = Math.atan2(b[1] - a[1], a[0] - b[0]); g.add(d);
    const top = board(1800, Math.round(1800 * L / (IN * 2)), (c, w, h) => { burst(c, w, h, w / 2, h * 0.4, '#17151a', '#24202a', 30); for (const [x, k] of [[0.26, '#c2162c'], [0.76, YEL]]) { c.strokeStyle = k; c.lineWidth = 12; c.beginPath(); c.roundRect(w * x - w * 0.225, h * 0.08, w * 0.43, h * 0.74, 60); c.stroke(); } c.fillStyle = CREAM; c.font = `${h * 0.1}px "Anton", sans-serif`; c.textAlign = 'center'; c.fillText('PLAYER 1', w * 0.255, h * 0.925, 200); c.fillText('PLAYER 2', w * 0.755, h * 0.925, 200); });
    rbox(-IN, IN, -0.04, -0.001, -L / 2, L / 2, 0.004, M.black, d); const face = new THREE.Mesh(new THREE.PlaneGeometry(IN * 2, L - 0.004).rotateX(-Math.PI / 2), std({ map: top, roughness: 0.35 })); face.position.y = 0.0005; face.receiveShadow = true; d.add(face);
    const C = ['#e8e3d8', '#d3202e', YEL, '#2f7fc4', '#2f9a52', '#e8e3d8'].map((k) => bottle(k)), press = (x, z, m, r = 0.0145) => { put(cyl(r + 0.0035, r + 0.005, 0.006, m, 26), x, 0.003, z, d); put(cyl(r - 0.001, r, 0.007, m, 26), x, 0.008, z, d); };
    [[-0.262, '#d3202e', -0.18], [0.055, YEL, 0.137]].forEach(([x, k, bx]) => { put(cyl(0.024, 0.026, 0.004, M.matte, 30), x, 0.002, 0.006, d); bar([x, 0, 0.006], [x + 0.005, 0.062, 0.003], 0.0052, M.chrome, d); const ball = new THREE.Mesh(new THREE.SphereGeometry(0.0205, 26, 18), bottle(k)); put(ball, x + 0.006, 0.074, 0.002, d); for (let i = 0; i < 6; i++) press(bx + (i % 3) * 0.047, -0.022 + Math.floor(i / 3) * 0.045 - (i % 3 ? 0.008 : 0), C[i]); }); for (const x of [-0.028, 0.012]) press(x - 0.0, -0.082, C[0], 0.009); }
  // screen, set back behind a smoked bezel
  { const a = [0.375, 1.058], b = [0.293, 1.598], L = Math.hypot(a[0] - b[0], a[1] - b[1]), d = new THREE.Group(); d.position.set(0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2 - 0.012); d.rotation.x = -Math.atan2(a[0] - b[0], b[1] - a[1]); g.add(d); rbox(-IN, IN, -L / 2, L / 2, -0.05, 0, 0.003, M.matte, d);
    const sw = 0.548, sh = 0.42, scr = board(1644, 1260, (c, w, h, img) => {
      const q = c.createLinearGradient(0, 0, 0, h * 0.75); q.addColorStop(0, '#3b1d6e'); q.addColorStop(0.45, '#d5304f'); q.addColorStop(1, '#ffb347'); c.fillStyle = q; c.fillRect(0, 0, w, h); c.fillStyle = '#ffe08a'; c.beginPath(); c.arc(w / 2, h * 0.52, 210, 0, 7); c.fill(); c.fillStyle = '#d5405088'; for (let i = 0; i < 6; i++) c.fillRect(w / 2 - 230, h * 0.53 + i * 34, 460, 5 + i * 3);
      // a row of shophouses behind the fighters
      const r = rng(8); for (let i = 0; i < 9; i++) { const bw = w / 9, x = i * bw, t = h * (0.5 + r() * 0.07); c.fillStyle = ['#2f8f8b', '#e8a33a', '#b8455a', '#4b6fb0'][i % 4]; c.fillRect(x, t, bw - 6, h); c.fillStyle = '#7a2a22'; c.beginPath(); c.moveTo(x - 8, t); c.lineTo(x + bw * 0.12, t - 44); c.lineTo(x + bw * 0.86, t - 44); c.lineTo(x + bw, t); c.fill(); for (let k = 0; k < 3; k++) { c.fillStyle = '#fff1c4'; c.fillRect(x + 22 + k * 50, t + 44, 32, 78); c.fillStyle = '#241428'; c.fillRect(x + 36 + k * 50, t + 44, 4, 78); } c.fillStyle = '#241428'; c.fillRect(x + 14, t + 160, bw - 34, h); }
      c.fillStyle = '#53304a'; c.fillRect(0, h * 0.8, w, h); c.fillStyle = '#6b4059'; for (let i = -8; i < 9; i++) { c.beginPath(); c.moveTo(w / 2 + i * 90, h * 0.8); c.lineTo(w / 2 + i * 90 + 12, h * 0.8); c.lineTo(w / 2 + i * 200 + 26, h); c.lineTo(w / 2 + i * 200, h); c.fill(); } c.fillStyle = 'rgba(20,8,24,.45)'; for (const x of [0.27, 0.74]) { c.beginPath(); c.ellipse(w * x, h * 0.905, 250, 28, 0, 0, 7); c.fill(); }
      const glowBoy = (k, x) => { if (!img) return; for (const [dx, dy] of [[-7, 0], [7, 0], [0, -7], [0, 7]]) { c.filter = `invert(1) sepia(1) saturate(${k ? 9 : 0}) brightness(1.02)`; boy(c, img, k, w * x + dx, h * 0.3 + dy, h * 0.61); } c.filter = 'none'; boy(c, img, k, w * x, h * 0.3, h * 0.61); }; glowBoy(0, 0.27); glowBoy(1, 0.74);
      for (const [x, k, n] of [[60, 0.82, 'SESAME'], [w - 60 - 640, 0.58, 'EVERYTHING']]) { c.fillStyle = '#fff'; c.fillRect(x - 7, 73, 654, 64); c.fillStyle = '#5c0f16'; c.fillRect(x, 80, 640, 50); c.fillStyle = '#ffd23e'; c.fillRect(x < w / 2 ? x + 640 * (1 - k) : x, 80, 640 * k, 50); c.fillStyle = '#fff'; c.font = '62px "Anton", sans-serif'; c.textAlign = x < w / 2 ? 'left' : 'right'; c.fillText(n, x < w / 2 ? x : x + 640, 208); } c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = '104px "Anton", sans-serif'; c.fillText('99', w / 2, 145);
      lettering(c, 'FIGHT!', w / 2 - 170, h * 0.33, 340, 120, '"Anton", sans-serif', '#1a0b1e', -0.12); lettering(c, 'FIGHT!', w / 2 - 178, h * 0.322, 340, 120, '"Anton", sans-serif', '#ffe04a', -0.12); c.fillStyle = '#fff'; c.font = '700 52px "Space Mono", monospace'; c.fillText('INSERT COIN', w / 2, h * 0.975);
      const v = c.createRadialGradient(w / 2, h / 2, h * 0.4, w / 2, h / 2, w * 0.68); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.5)'); c.fillStyle = v; c.fillRect(0, 0, w, h); }, boys);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: scr, toneMapped: false })); m.position.set(0, 0.012, 0.0015); d.add(m); const t = 0.012, x = sw / 2, y0 = 0.012 - sh / 2, y1 = 0.012 + sh / 2; for (const q of [[-x - t, x + t, y1, y1 + t], [-x - t, x + t, y0 - t, y0], [-x - t, -x, y0, y1], [x, x + t, y0, y1]]) rbox(...q, 0, 0.008, 0.003, M.black, d); }
  // speaker shelf and lit marquee
  S(-IN, IN, 1.61, 1.63, 0.18, 0.4, M.black); for (const x of [-0.17, 0.17]) for (let i = 0; i < 6; i++) S(x - 0.05, x + 0.05, 1.6085, 1.6105, 0.3 + i * 0.013, 0.306 + i * 0.013, M.chrome);
  { const L = 0.262, mq = board(2000, Math.round(2000 * L / (IN * 2)), (c, w, h, img) => { burst(c, w, h, w / 2, h * 0.55, '#d3202e', '#ea4a2a', 26); const q = c.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.5); q.addColorStop(0, 'rgba(255,214,90,.75)'); q.addColorStop(1, 'rgba(255,190,60,0)'); c.fillStyle = q; c.fillRect(0, 0, w, h); boy(c, img, 0, w * 0.145, h * 0.06, h * 0.9); boy(c, img, 1, w * 0.875, h * 0.06, h * 0.9); title(c, w * 0.265, h * 0.68, w * 0.42, h * 0.45); lettering(c, 'TWO MEN BAGEL HOUSE', w * 0.33, h * 0.9, w * 0.33, h * 0.1, '"Anton", sans-serif', INKY); }, boys);
    const d = new THREE.Group(); d.position.set(0, 1.792, 0.421); d.rotation.x = -0.072; g.add(d); rbox(-IN, IN, -L / 2 - 0.004, L / 2 + 0.004, -0.1, -0.002, 0.003, M.black, d); const m = new THREE.Mesh(new THREE.PlaneGeometry(IN * 2, L), new THREE.MeshBasicMaterial({ map: mq, color: '#f4efe8', toneMapped: false })); d.add(m); for (const s of [-1, 1]) rbox(-IN, IN, s * L / 2 - 0.007, s * L / 2 + 0.007, -0.002, 0.007, 0.002, M.black, d); }
  for (const [x, y, z, c, i] of [[0, 1.32, 0.6, '#ff8a5a', 0.7], [0, 0.42, 0.62, '#ff2a1c', 0.45]]) { const l = new THREE.PointLight(c, i, 1.1, 1.8); l.position.set(x, y, z); g.add(l); }
}
let coinT; function coin() { return coinT ||= board(220, 250, (c, w, h) => { c.fillStyle = '#ff3524'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff3d6'; c.textAlign = 'center'; c.font = '78px "Anton", sans-serif'; c.fillText('INSERT', w / 2, 96, w - 30); c.fillText('COIN', w / 2, 196, w - 60); }); }
const bottles = {}; function bottle(c) { return bottles[c] ||= std({ color: c, roughness: 0.22, envMapIntensity: 1.2 }); }

/* ---------------- Steps with white posts ---------------- */
function buildSteps() {
  const b = D.bench, top = D.plinth.h + 0.028; slab(b.x0, b.x1, 0, 0.2, b.z0, b.z1, M.concrete);
  const xs = [b.x1, b.x1 - 0.17, b.x1 - 0.34, b.x0 - 0.012], ys = [0.3, 0.43, top];
  for (let i = 0; i < 3; i++) { const lo = i ? ys[i - 1] : 0.2; for (let k = 0; k < 2; k++) { const w = (xs[i] - xs[i + 1]) / 2, m = rbox(xs[i] - (k + 1) * w + 0.002, xs[i] - k * w + (k ? 0 : 0.014) - 0.002, ys[i] - 0.026, ys[i], b.z0 + 0.004, b.z1 - 0.004, 0.004, M.timber), uv = m.geometry.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setXY(q, uv.getY(q) + i * 0.37, 0.018 + ((uv.getX(q) * 1 + 10) % 0.08) + (i * 2 + k) * 0.12); }
    for (let k = 0; k < 1; k++) slab(xs[i] - 0.02, xs[i], lo, ys[i] - 0.026, b.z0 + 0.02, b.z1 - 0.02, M.wpaint); }
  // side boards follow the steps
  for (const z of [b.z0, b.z1 - 0.022]) for (let i = 0; i < 3; i++) slab(xs[i + 1], xs[i] - 0.004, 0.2, ys[i] - 0.026, z, z + 0.022, M.wpaint);
  const post = (x, y0, y1, z) => { const h = 0.034; rbox(x - h, x + h, y0, y1, z - h, z + h, 0.006, M.wpaint); const cap = new THREE.Mesh(new THREE.ConeGeometry(h * 1.36, 0.03, 4).rotateY(Math.PI / 4), M.wpaint); put(cap, x, y1 + 0.013, z); };
  for (const z of [b.z0 + 0.036, b.z1 - 0.036]) { post(b.x1 - 0.05, 0.2, 0.86, z); post(b.x0 + 0.035, 0.43, 1.14, z);
    const rail = (dy, h) => { const A0 = [b.x1 - 0.05, 0.86 - dy], B0 = [b.x0 + 0.035, 1.14 - dy], l = Math.hypot(A0[0] - B0[0], A0[1] - B0[1]), m = new THREE.Mesh(new RoundedBoxGeometry(l, h, 0.03, 2, 0.005), M.wpaint); m.rotation.z = Math.atan2(B0[1] - A0[1], B0[0] - A0[0]) + Math.PI; put(m, (A0[0] + B0[0]) / 2, (A0[1] + B0[1]) / 2, z); }; rail(0.07, 0.075); rail(0.36, 0.06); }
}

/* ---------------- Counter: walnut top, finger tiles, cashback posters ---------------- */
const CX = -1.2, CE = -0.12;      // where the counter starts on the left, and where its right arm ends
function buildCounter() {
  const base = D.plinth.h + 0.028, top = D.counter, path = (r) => bend(r, CX, CE).map(([a, b]) => [a, b]);
  raise([...path(0.43), [0.66, CE], [0.66, 1.0], [CX, 1.0]], base, top - 0.055, M.white); sweep([[CX, 1.0, -1, 0], [CX, D.c.z + 0.434, -1, 0]], [[base, 0.004], [top - 0.055, 0.004]], M.finger); sweep(bend(0.434, CX, CE), [[base, 0], [top - 0.055, 0]], M.finger); sweep([[D.c.x + 0.434, CE, 0, -1], [0.66, CE, 0, -1]], [[base, 0.004], [top - 0.055, 0.004]], M.finger); ring(0.43, 0.446, CX, CE, base, base + 0.07, M.black);
  const wt = raise([...path(0.53), [0.6, CE - 0.02], [0.6, 0.96], [CX - 0.03, 0.96], [CX - 0.03, D.c.z + 0.53]], top - 0.055, top, M.walnut); wt.name = 'top';
  const z = D.c.z + 0.4375, w = 0.45, h = w * 1060 / 800, y = top - 0.075 - h / 2 - 0.03;
  ['red', 'black', 'red', 'black'].forEach((n, i) => { const t = loadTex(A + `cash-${n}.webp`); t.anisotropy = 16; const m = decal(t, w, h, CX + 0.03 + w / 2 + i * w, y, z + 0.001, 0, { ...relief('paper', [0.7, 1], 0.7, [i * 0.3, 0]), roughness: 0.75, side: THREE.FrontSide }); if (i === 0) addHotspot(m, 'order', 'Order here'); });
}

/* ---------------- Front: planter, bench, tool chest ---------------- */
function buildFront() {
  const dk = D.plinth.h + 0.028, B = rbox;
  // planter of white boards
  const x0 = -1.8, x1 = -0.78, z0 = 1.42, z1 = 1.75, h = 0.34;
  for (const [a, b, c, d] of [[x0, x1, z1 - 0.022, z1], [x0, x1, z0, z0 + 0.022], [x0, x0 + 0.022, z0, z1], [x1 - 0.022, x1, z0, z1]]) B(a, b, dk, dk + h, c, d, 0.004, M.wpaint); slab(x0 + 0.02, x1 - 0.02, dk, dk + 0.16, z0 + 0.02, z1 - 0.02, M.soil);
  for (const [a, b, c, d] of [[x0 - 0.012, x1 + 0.012, z1 - 0.03, z1 + 0.012], [x0 - 0.012, x1 + 0.012, z0 - 0.012, z0 + 0.03], [x0 - 0.012, x0 + 0.03, z0, z1], [x1 - 0.03, x1 + 0.012, z0, z1]]) B(a, b, dk + h, dk + h + 0.02, c, d, 0.004, M.wpaint);
  const say = board(2048, 512, (g, w, H) => { g.fillStyle = '#f0ede6'; g.fillRect(0, 0, w, H); g.font = '150px "Caveat Brush", cursive'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; const parts = [['SERVING ', INKY], ['BAGELS', RED], [', ', INKY], ['COFFEE', RED], [' AND ', INKY], ['HUMANITY', RED]], tw = parts.reduce((a, [s]) => a + g.measureText(s).width, 0), k = Math.min(1, (w - 170) / tw); g.save(); g.translate((w - tw * k) / 2 + 30, H * 0.6); g.transform(k, 0, -0.14, 1.12, 0, 0); let x = 0; for (const [s, c] of parts) { g.fillStyle = c; g.fillText(s, x, 0); x += g.measureText(s).width; } g.restore(); });
  const sm = decal(say, x1 - x0 - 0.012, (x1 - x0 - 0.012) / 4, (x0 + x1) / 2, dk + h / 2 + 0.01, z1 + 0.0012, 0, { ...relief('wood', [1, 0.3], 0.5), metalness: 0, side: THREE.FrontSide }); addHotspot(sm, 'about', 'Serving bagels, coffee and humanity');
  // slatted bench on black steel
  { const a = -0.62, b = 0.24, c = 1.51, d = 1.74, y = dk + 0.4; for (let i = 0; i < 5; i++) { const w = (d - c) / 5, m = B(a, b, y - 0.026, y, c + i * w + 0.003, c + (i + 1) * w - 0.003, 0.004, M.slat); const uv = m.geometry.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setY(q, uv.getY(q) + i * 0.31); }
    const s = 0.017; for (const x of [a + 0.05, b - 0.05]) { for (const z of [c + 0.02, d - 0.02]) { slab(x - s, x + s, dk, y - 0.028, z - s, z + s, M.black); put(cyl(0.02, 0.022, 0.008, M.rubber, 12), x, dk + 0.004, z); } slab(x - s, x + s, y - 0.06, y - 0.027, c, d, M.black); slab(x - 0.011, x + 0.011, dk + 0.09, dk + 0.112, c + 0.02, d - 0.02, M.black); for (let i = 0; i < 5; i++) put(cyl(0.005, 0.005, 0.003, M.steel, 10), x, y + 0.001, c + (i + 0.5) * (d - c) / 5); } for (const z of [c + 0.02, d - 0.02]) slab(a + 0.05, b - 0.05, y - 0.056, y - 0.032, z - 0.012, z + 0.012, M.black); }
  // red tool chest on castors
  { const g = new THREE.Group(), W = 0.36, dp = 0.25, y0 = 0.085, y1 = 1.1, R = (...q) => rbox(...q, g), S = (...q) => slab(...q, g); g.position.set(1.045, dk, 1.5); g.rotation.y = 0.62; world.add(g);
    R(-W / 2, W / 2, y0, y1, -dp / 2, dp / 2, 0.012, M.red); R(-W / 2 - 0.006, W / 2 + 0.006, y1 - 0.004, y1 + 0.022, -dp / 2 - 0.006, dp / 2 + 0.01, 0.006, M.rubber);
    const ds = [0.1, 0.1, 0.12, 0.14, 0.17, 0.27]; let y = y1 - 0.024; ds.forEach((h2, i) => { const a = y - h2 + 0.007; R(-W / 2 + 0.018, W / 2 - 0.018, a, y, dp / 2 - 0.002, dp / 2 + 0.01, 0.004, M.red); const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, W - 0.044, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), M.steel); pull.position.set(0, y - 0.013, dp / 2 + 0.012); g.add(pull); S(-W / 2 + 0.022, W / 2 - 0.022, y - 0.021, y - 0.004, dp / 2 + 0.009, dp / 2 + 0.0125, M.steel); y -= h2 + 0.003; });
    const tag = board(512, 160, (c, w, H) => { c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, w, H); lettering(c, 'TWO MEN BAGEL HOUSE', 24, H * 0.72, w - 48, H * 0.44, '"Anton", sans-serif', RED); }); for (const [x, yy, w] of [[0.02, 0.962, 0.11], [0.0, 0.25, 0.09]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.31), std({ map: tag, roughness: 0.6 })); m.position.set(x, yy - 0.028, dp / 2 + 0.0112); g.add(m); }
    for (const x of [-W / 2 + 0.03, W / 2 - 0.03]) S(x - 0.004, x + 0.004, y0 + 0.02, y1 - 0.02, dp / 2 - 0.001, dp / 2 + 0.003, M.red); put(cyl(0.008, 0.008, 0.006, M.chrome, 16), W / 2 - 0.05, y1 - 0.012, dp / 2 + 0.004, g).rotation.x = Math.PI / 2;
    bar([W / 2 + 0.03, 0.95, -0.09], [W / 2 + 0.03, 0.95, 0.09], 0.008, M.chrome, g); for (const z of [-0.09, 0.09]) bar([W / 2, 0.95, z], [W / 2 + 0.03, 0.95, z], 0.007, M.chrome, g);
    for (const x of [-1, 1]) for (const z of [-1, 1]) { const cx = x * (W / 2 - 0.045), cz = z * (dp / 2 - 0.045); S(cx - 0.024, cx + 0.024, 0.074, 0.086, cz - 0.024, cz + 0.024, M.steel); const wh = cyl(0.034, 0.034, 0.022, M.rubber, 28); wh.rotation.z = Math.PI / 2; put(wh, cx, 0.034, cz + 0.012, g); const hb = cyl(0.014, 0.014, 0.026, M.steel, 16); hb.rotation.z = Math.PI / 2; put(hb, cx, 0.034, cz + 0.012, g); for (const s of [-0.017, 0.017]) S(cx + s - 0.002, cx + s + 0.002, 0.03, 0.078, cz - 0.004, cz + 0.024, M.steel); }
    // on top: sriracha, cutlery cup, card stand
    const t = y1 + 0.022, sri = cyl(0.026, 0.026, 0.12, bottle('#c3260f'), 24); put(sri, 0.07, t + 0.06, 0.02, g); put(cyl(0.008, 0.02, 0.045, bottle('#1f7a35'), 16), 0.07, t + 0.142, 0.02, g); put(cyl(0.032, 0.028, 0.09, std({ color: '#33638c', roughness: 0.35 }), 24), 0.13, t + 0.045, -0.04, g); for (let i = 0; i < 7; i++) bar([0.13 + (i % 3 - 1) * 0.01, t + 0.05, -0.04 + (i % 2) * 0.012], [0.13 + (i % 3 - 1) * 0.022, t + 0.15, -0.045 + (i % 2) * 0.026], 0.0022, M.oak, g);
    put(cyl(0.024, 0.024, 0.1, bottle('#7a3b18'), 22), 0.005, t + 0.05, -0.05, g); put(cyl(0.008, 0.02, 0.04, M.white, 14), 0.005, t + 0.12, -0.05, g);
    const card = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.17, 0.006, 2, 0.002), [M.white, M.white, M.white, M.white, std({ map: cardTex(), roughness: 0.55 }), M.white]); card.rotation.x = -0.2; card.rotation.y = 0.2; put(card, -0.09, t + 0.085, 0.03, g);
  }
}
let cardT; function cardTex() { return cardT ||= board(360, 500, (g, w, h) => { g.fillStyle = '#f6f2e8'; g.fillRect(0, 0, w, h); lettering(g, 'JOIN THE', 40, 100, w - 80, 56, '"Anton", sans-serif', INKY); lettering(g, 'BAGEL', 40, 206, w - 80, 86, '"Anton", sans-serif', RED); lettering(g, 'REVOLUTION', 40, 288, w - 80, 60, '"Anton", sans-serif', INKY); g.fillStyle = INKY; const q = rng(12); for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) if (q() > 0.48 || (x < 4 && y < 4) || (x > 8 && y < 4) || (x < 4 && y > 8)) g.fillRect(108 + x * 11, 322 + y * 11, 11.4, 11.4); for (const [x, y] of [[0, 0], [9, 0], [0, 9]]) { g.fillStyle = '#f6f2e8'; g.fillRect(108 + (x + 1) * 11 - 2, 322 + (y + 1) * 11 - 2, 26, 26); g.fillStyle = INKY; g.fillRect(108 + (x + 1) * 11 + 5, 322 + (y + 1) * 11 + 5, 12, 12); } }); }

/* ---------------- Red bar table and stools ---------------- */
function buildBar() {
  const dk = D.plinth.h + 0.028, y = 1.88, x0 = 1.12, x1 = 1.32, z0 = -0.8, z1 = 0.42;
  rbox(x0, x1, y - 0.032, y, z0, z1, 0.006, M.red); slab(x0 + 0.012, x1 - 0.012, y - 0.062, y - 0.032, z0 + 0.012, z1 - 0.012, M.black);
  for (const z of [z0 + 0.03, -0.19, z1 - 0.03]) for (const x of [x0 + 0.03, x1 - 0.03]) slab(x - 0.014, x + 0.014, dk, y - 0.06, z - 0.014, z + 0.014, M.black); for (const x of [x0 + 0.03]) slab(x - 0.01, x + 0.01, dk + 0.2, dk + 0.225, z0 + 0.03, z1 - 0.03, M.black); for (const z of [z0 + 0.03, z1 - 0.03]) slab(x0 + 0.03, x1 - 0.03, dk + 0.2, dk + 0.225, z - 0.01, z + 0.01, M.black);
  const cane = canvasTex(THREE, 512, 512, (g, w, h) => { g.fillStyle = '#c79a62'; g.fillRect(0, 0, w, h); for (let i = 0; i < 43; i++) for (let j = 0; j < 43; j++) { const v = (i + j) % 2; g.fillStyle = v ? '#dcb67e' : '#b98a52'; g.fillRect(i * 12 + 1, j * 12 + 1, 10.5, 10.5); g.fillStyle = 'rgba(70,40,14,.35)'; if (v) { g.fillRect(i * 12 + 1, j * 12 + 5, 10, 1); } else g.fillRect(i * 12 + 5, j * 12 + 1, 1, 10); } }), caneBump = canvasTex(THREE, 512, 512, (g, w, h) => { g.fillStyle = '#333'; g.fillRect(0, 0, w, h); for (let i = 0; i < 43; i++) for (let j = 0; j < 43; j++) { g.fillStyle = (i + j) % 2 ? '#e8e8e8' : '#9a9a9a'; g.fillRect(i * 12 + 1, j * 12 + 1, 10.5, 10.5); } });
  const seatM = std({ map: cane, ...fromHeight(caneBump.image, 2.4, [180, 50]), metalness: 0 }), H = 0.9;
  const round = (x, z, a, legs) => {
    const g = new THREE.Group(), P = (t, y2) => { const k = 0.082 + (H - y2) * 0.062; return [Math.cos(t) * k, y2, Math.sin(t) * k]; };
    const seat = new THREE.Mesh(new THREE.LatheGeometry([[0, 0.022], [0.09, 0.02], [0.108, 0.014], [0.112, 0.004], [0.106, -0.006], [0.09, -0.01], [0, -0.01]].map(([u, v]) => new THREE.Vector2(u, v)).reverse(), 40), M.oak); seat.position.y = H + 0.004; g.add(seat); const top = new THREE.Mesh(new THREE.CircleGeometry(0.096, 40).rotateX(-Math.PI / 2), seatM); top.position.y = H + 0.0262; g.add(top); g.add(put(new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.007, 10, 48).rotateX(Math.PI / 2), M.oak), 0, H + 0.023, 0, g));
    for (let i = 0; i < 4; i++) { const t = Math.PI / 4 + i * Math.PI / 2; const A3 = new THREE.Vector3(...P(t, 0)), B3 = new THREE.Vector3(...P(t, H)), m = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0105, A3.distanceTo(B3), 14), legs); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B3.clone().sub(A3).normalize()); m.position.copy(A3).add(B3).multiplyScalar(0.5); g.add(m); for (const y2 of [0.24 + (i % 2) * 0.04]) bar(P(t, y2), P(t + Math.PI / 2, y2), 0.007, legs, g); }
    const rr = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.006, 8, 40).rotateX(Math.PI / 2), legs); rr.position.y = H - 0.06; g.add(rr);
    g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); g.position.set(x, dk, z); g.rotation.y = a; world.add(g);
  };
  const tolix = (x, z, a) => {
    const g = new THREE.Group(), sh = new THREE.Shape(), w = 0.098, q = 0.034; sh.moveTo(-w + q, -w); sh.lineTo(w - q, -w); sh.quadraticCurveTo(w, -w, w, -w + q); sh.lineTo(w, w - q); sh.quadraticCurveTo(w, w, w - q, w); sh.lineTo(-w + q, w); sh.quadraticCurveTo(-w, w, -w, w - q); sh.lineTo(-w, -w + q); sh.quadraticCurveTo(-w, -w, -w + q, -w); const hole = new THREE.Path(); hole.absarc(0, 0, 0.015, 0, 6.283); sh.holes.push(hole);
    const seat = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.016, bevelEnabled: true, bevelSize: 0.007, bevelThickness: 0.007, bevelSegments: 3 }).rotateX(-Math.PI / 2), M.gun); seat.position.y = H; g.add(seat); const dish = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.003, 8, 40).rotateX(Math.PI / 2), M.gun); dish.position.y = H + 0.023; g.add(dish);
    const ap = new THREE.Mesh(new THREE.CylinderGeometry(0.134, 0.146, 0.06, 4, 1, true).rotateY(Math.PI / 4), M.gun); ap.position.y = H - 0.028; g.add(ap); const P = (sx, sz, y2) => { const k = 0.082 + (H - y2) * 0.05; return [sx * k, y2, sz * k]; };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const A3 = new THREE.Vector3(...P(sx, sz, 0)), B3 = new THREE.Vector3(...P(sx, sz, H)), m = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.011, A3.distanceTo(B3), 4), M.gun); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B3.clone().sub(A3).normalize()); m.position.copy(A3).add(B3).multiplyScalar(0.5); g.add(m); const f = cyl(0.013, 0.014, 0.022, M.rubber, 12); f.position.set(...P(sx, sz, 0.011)); g.add(f); }
    const s = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; s.forEach((u, i) => bar(P(...u, 0.27), P(...s[(i + 1) % 4], 0.27), 0.006, M.gun, g)); bar(P(-1, -1, 0.5), P(1, 1, 0.5), 0.005, M.gun, g); bar(P(-1, 1, 0.5), P(1, -1, 0.5), 0.005, M.gun, g);
    g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); g.position.set(x, dk, z); g.rotation.y = a; world.add(g);
  };
  round(1.345, 0.3, 0.1, M.gun); tolix(1.335, 0.05, 0.08); round(1.345, -0.2, 0.3, M.oak); tolix(1.335, -0.44, -0.06); round(1.345, -0.68, 0.2, M.oak);
}

/* ---------------- Rooftop letters ---------------- */
function buildLetters() {
  const L = D.letters, mat = pbr('powder', 3.3, { bare: true, color: '#161616', roughness: 0.72 }), g = new THREE.Group();
  for (const s of LETTERS) {
    const path = (pts) => pts.map(([x, y]) => new THREE.Vector2(x * L.w, y * L.w)), shape = new THREE.Shape(path(s.o)); s.h.forEach((h) => shape.holes.push(new THREE.Path(path(h))));
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: L.depth, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.008, bevelSegments: 2 }), mat); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  g.rotation.y = Math.PI / 2; g.position.set(L.x - L.depth / 2, D.roof + 0.05, L.z0); world.add(g);
  slab(L.x - 0.02, L.x + 0.02, D.roof, D.roof + 0.06, L.z0 - L.w + 0.05, L.z0 - 0.05, M.black);
}

/* ---------------- Plants ---------------- */
function buildPlants() {
  const r = rng(77), dk = D.plinth.h + 0.028, X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), lots = { frangi: [], small: [], blade: [], dry: [], wisp: [] }, v3 = (...a) => new THREE.Vector3(...a);
  // a leaf at p pointing along d, its face turned to the sky
  const leaf = (kind, p, d, len, t, w = 1) => { Y.copy(d).normalize(); X.crossVectors(Y, up); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize().applyAxisAngle(Y, (r() - 0.5) * 0.9); Z.crossVectors(X, Y); lots[kind].push([new THREE.Matrix4().makeBasis(X.clone().multiplyScalar(len * w), Y.clone().multiplyScalar(len), Z.clone().multiplyScalar(len)).setPosition(p), t, r()]); };
  const pot = (x, z, rad, h, mat, y = dk + 0.15) => { put(new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [rad * 0.7, 0], [rad * 0.96, h * 0.8], [rad * 0.98, h * 0.82], [rad * 1.08, h * 0.83], [rad * 1.1, h], [rad * 0.98, h], [rad * 0.94, h * 0.86], [0, h * 0.86]].map(([a, b]) => new THREE.Vector2(a, b)), 40), mat), x, y, z); put(cyl(rad * 0.94, rad * 0.94, 0.01, M.soil, 28), x, y + h * 0.88, z); return y + h * 0.88; };
  const limb = (a, b, r0, r1, mat = M.bark) => { const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, d.length(), 9), mat); m.quaternion.setFromUnitVectors(up, d.normalize()); m.castShadow = true; m.position.copy(a).add(b).multiplyScalar(0.5); world.add(m); };

  /* frangipani: bare forked stems, each ending in a rosette of long leaves */
  { const y = pot(-1.62, 1.58, 0.105, 0.2, M.clay), fork = (p, d, len, rad, n) => { const q = p.clone().addScaledVector(d, len); limb(p, q, rad, rad * 0.86); { const s = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.9, 10, 8), M.bark); s.position.copy(q); world.add(s); } if (!n) { for (let i = 0; i < 15; i++) { const a = i * 2.4, k = i / 15, dir = v3(Math.cos(a), 1.5 - k * 1.7, Math.sin(a)).normalize().lerp(d, 0.15); leaf('frangi', q.clone().addScaledVector(d, -0.03 * k), dir, 0.15 + r() * 0.05 + k * 0.05, k); } return; } const t = r() * 6.28; for (let i = 0; i < 2 + (n === 2); i++) { const a = t + i * 6.283 / (2 + (n === 2)); fork(q, d.clone().multiplyScalar(0.9).add(v3(Math.cos(a) * 0.62, 0.25, Math.sin(a) * 0.62)).normalize(), len * (0.72 + r() * 0.2), rad * 0.8, n - 1); } }; fork(v3(-1.62, y - 0.02, 1.58), v3(0.05, 1, 0.02).normalize(), 0.25, 0.021, 2); }
  /* tall feathery shrub, clipped bush, and a grassy one */
  const shrub = (x, z, y, H, R, n, stems, len) => { const tips = []; for (let i = 0; i < stems; i++) { const a = i / stems * 6.283 + r(), k = 0.25 + r() * 0.75, e = v3(x + Math.cos(a) * R * k * 0.8, y + H * (0.62 + r() * 0.36), z + Math.sin(a) * R * k * 0.8), s = v3(x + Math.cos(a) * 0.012, y - 0.01, z + Math.sin(a) * 0.012), m = s.clone().lerp(e, 0.5).add(v3(Math.cos(a) * R * 0.14, 0, Math.sin(a) * R * 0.14)); limb(s, m, 0.0055, 0.004); limb(m, e, 0.004, 0.002); tips.push([s, m, e]); }
    for (let i = 0; i < n; i++) { const [, m, e] = tips[i % stems], t = r(), p = m.clone().lerp(e, 0.1 + t * 0.95), a = r() * 6.283; p.add(v3((r() - 0.5) * R * 0.75, (r() - 0.5) * H * 0.2, (r() - 0.5) * R * 0.75)); const o = v3(p.x - x, (p.y - y - H * 0.5) * 0.6, p.z - z).normalize(); leaf('small', p, o.add(v3(Math.cos(a) * 0.7, 0.35 + r() * 0.4, Math.sin(a) * 0.7)), len * (0.7 + r() * 0.6), t); } };
  const q = LITE ? 0.45 : 1; { const y = pot(-1.37, 1.6, 0.085, 0.16, M.terra); shrub(-1.37, 1.6, y, 0.52, 0.15, 620 * q, 16, 0.052); }
  { const y = pot(-1.14, 1.58, 0.105, 0.17, M.dark), c = v3(-1.14, y + 0.2, 1.58); for (let i = 0; i < 9; i++) limb(v3(-1.14, y, 1.58), c.clone().add(v3(Math.cos(i * 0.7) * 0.1, 0.03, Math.sin(i * 0.7) * 0.1)), 0.006, 0.003); for (let i = 0; i < 1100 * q; i++) { const u = r() * 2 - 1, a = r() * 6.283, k = Math.pow(r(), 0.35), s = Math.sqrt(1 - u * u), d = v3(Math.cos(a) * s, u, Math.sin(a) * s); leaf('small', c.clone().add(v3(d.x * 0.16 * k, d.y * 0.18 * k, d.z * 0.15 * k)), d.clone().add(v3((r() - 0.5) * 1.1, 0.4, (r() - 0.5) * 1.1)), 0.036 + r() * 0.018, k); } }
  { const y = pot(-0.91, 1.6, 0.08, 0.13, M.terra); for (let i = 0; i < 120 * q; i++) { const a = r() * 6.283, l = 0.13 + r() * 0.15, e = 0.8 + r() * 0.7; leaf('blade', v3(-0.91 + Math.cos(a) * 0.02, y, 1.6 + Math.sin(a) * 0.02), v3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), l, l * 3); } }

  /* dried-flower tree at the end of the counter */
  { const x = 0.68, z = -0.6, f = dk; put(cyl(0.12, 0.095, 0.3, M.dark, 36), x, f + 0.15, z); put(cyl(0.11, 0.11, 0.01, M.soil, 28), x, f + 0.3, z);
    const twig = (p, d, len, rad, n) => { const e = p.clone().addScaledVector(d, len); limb(p, e, rad, rad * 0.72); if (n < 3) for (let i = 0; i < (LITE ? 5 : 11); i++) { const t = r(), a = r() * 6.283, o = v3(Math.cos(a), (r() - 0.3) * 1.2, Math.sin(a)); leaf('dry', p.clone().lerp(e, 0.15 + t * 0.9).addScaledVector(o, 0.01 + r() * 0.022), o.add(d), 0.022 + r() * 0.022, r()); } if (!n) return; const k = n > 3 ? 3 : 2 + (r() < 0.45); for (let i = 0; i < k; i++) { const a = r() * 6.283; twig(e, d.clone().add(v3(Math.cos(a) * 0.62, 0.12, Math.sin(a) * 0.62)).normalize(), len * (0.7 + r() * 0.2), rad * 0.68, n - 1); } };
    limb(v3(x, f + 0.28, z), v3(x + 0.015, f + 0.66, z), 0.026, 0.021); limb(v3(x + 0.015, f + 0.66, z), v3(x, f + 0.94, z + 0.01), 0.021, 0.018); for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.4; twig(v3(x, f + 0.88 + i * 0.035, z + 0.005), v3(Math.cos(a) * 0.62, 0.9, Math.sin(a) * 0.62).normalize(), 0.115, 0.009, 4); } }
  /* dried flowers tucked over the top and down the right of the moss sign */
  { const { y, z, w, h, f } = SIGN, X0 = XW + 0.03, spray = (p, d, n, len) => { for (let i = 0; i < n; i++) { const e = p.clone().addScaledVector(v3(d.x + (r() - 0.35) * 0.8, d.y + (r() - 0.5) * 1.3, d.z + (r() - 0.5) * 1.3).normalize(), len * (0.55 + r() * 0.6)); e.z = Math.max(e.z, ZR + 0.015); e.x = Math.max(e.x, XW + 0.012); limb(p, e, 0.0016, 0.0008); for (let k = 0; k < (LITE ? 7 : 16); k++) { const q = p.clone().lerp(e, 0.3 + r() * 0.75).add(v3((r() - 0.5) * 0.016, (r() - 0.5) * 0.018, (r() - 0.5) * 0.018)); if (q.z < ZR + 0.012) continue; leaf('wisp', q, v3(r() - 0.3, r() - 0.4, r() - 0.5).add(d), 0.007 + r() * 0.01, r()); } } };
    for (let i = 0; i < 26; i++) { const t = i / 25; spray(v3(X0, y + h / 2 + f * 0.7, z + w / 2 - t * w), v3(0.25, 0.8, -0.25), 5 + (t > 0.7) * 3, 0.06 + t * 0.05); } for (let i = 0; i < 20; i++) { const t = i / 19; spray(v3(X0 + 0.02, y + h / 2 - t * h, z - w / 2 - f * 0.4), v3(0.5, 0.15, (i % 3 ? 0.35 : -0.3)), 7, 0.1 - t * 0.02); } for (let i = 0; i < 12; i++) spray(v3(X0, y - h / 2 - f, z + w / 2 - i / 11 * w), v3(0.2, -0.6, -0.2), 4, 0.05); }

  /* leaf shapes and skins */
  const geo = (half, NU, NV, fold, droop) => { const p = [], u = [], ix = []; for (let b = 0; b <= NV; b++) for (let a = 0; a <= NU; a++) { const v = b / NV, x = a / NU * 2 - 1, w = half(v); p.push(x * w, v, Math.abs(x) * w * fold - v * v * droop); u.push(0.5 + x * 0.5, v); } for (let b = 0; b < NV; b++) for (let a = 0; a < NU; a++) { const k = b * (NU + 1) + a; ix.push(k, k + 1, k + NU + 1, k + 1, k + NU + 2, k + NU + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  const skin = (bump) => canvasTex(THREE, 128, 256, (g, w, h) => { const k = rng(7); g.fillStyle = bump ? '#808080' : '#ccd3b8'; g.fillRect(0, 0, w, h); if (!bump) { const e = g.createLinearGradient(0, h, 0, 0); e.addColorStop(0, '#9fab84'); e.addColorStop(1, '#eef0cc'); g.fillStyle = e; g.fillRect(0, 0, w, h); for (let i = 0; i < 240; i++) { g.fillStyle = k() > 0.5 ? 'rgba(255,255,220,.12)' : 'rgba(30,50,15,.13)'; g.beginPath(); g.ellipse(k() * w, k() * h, 1 + k() * 5, 2 + k() * 9, 0, 0, 7); g.fill(); } } for (let i = 0; i < 13; i++) for (const s of [-1, 1]) { const y = h - (i + 0.4) * h / 13; g.strokeStyle = bump ? '#d6d6d6' : 'rgba(240,246,200,.4)'; g.lineWidth = bump ? 4 : 2; g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * 26, y - 6, w / 2 + s * 62, y - 22); g.stroke(); } g.strokeStyle = bump ? '#fff' : 'rgba(246,248,208,.9)'; g.lineWidth = bump ? 9 : 5; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 4); g.stroke(); });
  const map = skin(false), veins = fromHeight(skin(true).image, 1.6), c = new THREE.Color(), H = (h, s, l) => c.setHSL(h, s, l, THREE.SRGBColorSpace);
  const kinds = {
    frangi: [geo((v) => 0.17 * Math.pow(Math.sin(Math.min(1, 0.04 + v * 0.96) * Math.PI * 0.94), 0.7), 4, 9, 0.3, 0.22), (t, k, j) => k > 0.95 ? H(0.14, 0.62, 0.5) : H(0.27 + k * 0.03, 0.46 + j * 0.12, 0.3 + (1 - t) * 0.12 + j * 0.07)],
    small: [geo((v) => 0.24 * Math.pow(Math.sin(Math.min(1, 0.03 + v * 0.97) * Math.PI), 0.7), 2, 4, 0.4, 0.18), (t, k, j) => H(0.26 + k * 0.05, 0.36 + j * 0.16, 0.2 + t * 0.14 + j * 0.1)],
    blade: [geo((v) => 0.032 * Math.pow(1 - v, 0.6) * Math.min(1, 0.5 + v * 3), 2, 8, 0.5, 0.36), (t, k, j) => H(0.24 + k * 0.05, 0.45, 0.28 + j * 0.2)],
    wisp: [geo((v) => 0.2 * Math.sin(Math.min(1, 0.05 + v * 0.95) * Math.PI), 1, 2, 0.6, 0.3), (t, k, j) => H(0.07 + k * 0.03, 0.26 + j * 0.14, 0.34 + j * 0.24)],
    dry: [geo((v) => 0.3 * Math.sin(Math.min(1, 0.05 + v * 0.95) * Math.PI), 2, 2, 0.7, 0.3), (t, k, j) => H(0.075 + k * 0.035, 0.42 + j * 0.16, 0.34 + j * 0.24)],
  };
  for (const [n, [g, col]] of Object.entries(kinds)) { const lot = lots[n], im = new THREE.InstancedMesh(g, std({ map, ...veins, side: THREE.DoubleSide }), lot.length); lot.forEach(([m, t, k], i) => { im.setMatrixAt(i, m); im.setColorAt(i, col(t, k, r())); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; world.add(im); }
}

/* ---------------- Framed moss sign: white "Tmbh" cut out of living green ---------------- */
const SIGN = { y: 2.56, z: -0.31, w: 0.94, h: 0.94 / 1.45, f: 0.03 };
function mossSign() {
  const { y, z, w, h, f } = SIGN, g = new THREE.Group(), r = rng(31), P = (q) => q.map(([a, b]) => new THREE.Vector2((a - 0.5) * w, (b - 0.5) * h)); g.rotation.y = Math.PI / 2; g.position.set(XW, y, z); world.add(g);
  const X = w / 2, Y = h / 2; for (const q of [[-X - f, X + f, Y, Y + f], [-X - f, X + f, -Y - f, -Y], [-X - f, -X, -Y, Y], [X, X + f, -Y, Y]]) rbox(...q, 0, 0.056, 0.003, M.frame, g); slab(-X, X, -Y, Y, 0, 0.012, M.cork, g);
  const solid = (list, d, z0, mat, bev) => { for (const s of list) { const sh = new THREE.Shape(P(s.o)); s.h.forEach((q) => sh.holes.push(new THREE.Path(P(q)))); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, bev ? { depth: d, bevelEnabled: true, bevelSize: 0.0016, bevelThickness: 0.003, bevelSegments: 2 } : { depth: d, bevelEnabled: false }), mat); put(m, 0, 0, z0, g); } };
  solid(MOSS.map((s) => ({ o: s.o.map(([a, b]) => [Math.min(1, Math.max(0, a)), Math.min(1, Math.max(0, b))]), h: s.h })), 0.012, 0.012, M.mossBed); solid(WORD, 0.018, 0.02, M.fleece, true);
  // sprigs of moss, packed everywhere the lettering is not
  const inside = (p, u, v) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > v) !== (p[j][1] > v) && u < (p[j][0] - p[i][0]) * (v - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }, word = (u, v) => WORD.some((s) => inside(s.o, u, v) && !s.h.some((q) => inside(q, u, v)));
  const pos = [], nor = [], t = rng(3); for (let i = 0; i < 7; i++) { const a = i * 0.9 + t(), l = 0.5 + t() * 0.6, k = 0.13, c = Math.cos(a), s = Math.sin(a); pos.push(c * 0.1 - s * k, s * 0.1 + c * k, 0, c * 0.1 + s * k, s * 0.1 - c * k, 0, c * l * 0.62, s * l * 0.62, 0.55 + t() * 0.5); for (let j = 0; j < 3; j++) nor.push(c * 0.5, s * 0.5, 0.75); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const N = LITE ? 5000 : 11000, im = new THREE.InstancedMesh(geo, std({ roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.7 }), N), o = new THREE.Object3D(), c = new THREE.Color(); let n = 0;
  for (let i = 0; i < N * 4 && n < N; i++) { const u = r(), v = r(); if (!MOSS.some((s) => inside(s.o, u, v)) || word(u, v)) continue; const near = [[0.006, 0], [-0.006, 0], [0, 0.008], [0, -0.008]].some(([a, b]) => word(u + a, v + b)), clump = Math.sin(u * 47 + Math.sin(v * 31) * 2) * Math.sin(v * 39 + Math.sin(u * 23) * 2); o.position.set((u - 0.5) * w, (v - 0.5) * h, 0.022 + clump * 0.003); o.rotation.set((r() - 0.5) * 0.7, (r() - 0.5) * 0.7, r() * 6.283); o.scale.setScalar((0.012 + r() * 0.008) * (near ? 0.6 : 1)); o.updateMatrix(); im.setMatrixAt(n, o.matrix); im.setColorAt(n++, c.setHSL(0.27 + r() * 0.05, 0.4 + r() * 0.14, 0.115 + clump * 0.025 + r() * 0.085, THREE.SRGBColorSpace)); }
  im.count = n; im.receiveShadow = true; im.frustumCulled = false; g.add(im); g.userData.sign = true;
}
// wall lantern on a steel arm, hung beside the sign as in the shop
function lantern(z, y) {
  const x = XW + 0.17; slab(XW, XW + 0.008, y + 0.18, y + 0.26, z - 0.02, z + 0.02, M.black); slab(XW, x + 0.012, y + 0.213, y + 0.231, z - 0.007, z + 0.007, M.gun); bar([x, y + 0.1, z], [x, y + 0.215, z], 0.0026, M.black); put(cyl(0.012, 0.03, 0.03, M.black, 20), x, y + 0.088, z); put(cyl(0.041, 0.041, 0.012, M.black, 26), x, y + 0.072, z); put(cyl(0.041, 0.041, 0.01, M.black, 26), x, y - 0.07, z);
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; bar([x + Math.cos(a) * 0.038, y - 0.07, z + Math.sin(a) * 0.038], [x + Math.cos(a) * 0.038, y + 0.07, z + Math.sin(a) * 0.038], 0.0016, M.black); } const b = new THREE.Mesh(new THREE.SphereGeometry(0.02, 18, 14).scale(1, 1.6, 1), glow('#ffe3ae')); b.position.set(x, y + 0.01, z); world.add(b);
  const l = new THREE.PointLight('#ffd9a4', 1.1, 1.6, 1.6); l.position.set(x + 0.12, y, z - 0.05); world.add(l);
}

/* ---------------- Inside ---------------- */
function buildInside() {
  const r = rng(21), G = new THREE.Group(); world.add(G);
  const on = (m, x, y, z) => put(m, x, y, z, G), S = (...a) => slab(...a, G), B = (...q) => rbox(...q, G), cy = D.counter, ry = Math.PI / 2, base = D.plinth.h + 0.028;

  /* mural painted straight on the brick */
  { const t = loadTex(A + 'mural.webp'); t.anisotropy = 16; const w = 1.17, h = w * 2013 / 2048, x = -1.215, y = 2.4, m = decal(t, w, h, x, y, ZP + 0.002, 0, { ...relief('brick', [w * BK, h * BK], 1, [((x - w / 2) * BK) % 1, ((y - h / 2) * BK) % 1]), roughness: 0.9, metalness: 0, transparent: true, depthWrite: false, side: THREE.FrontSide }); addHotspot(m, 'about', 'Your neighbourhood’s finest'); }

  /* T-shirt on a hanger */
  { const sh = new THREE.Shape(), P = [[-0.045, 0.2], [-0.085, 0.192], [-0.165, 0.12], [-0.13, 0.06], [-0.098, 0.088], [-0.1, -0.2], [0.1, -0.2], [0.098, 0.088], [0.13, 0.06], [0.165, 0.12], [0.085, 0.192], [0.045, 0.2]]; sh.moveTo(...P[0]); for (const p of P.slice(1)) sh.lineTo(...p); sh.quadraticCurveTo(0, 0.155, -0.045, 0.2);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 12 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, p.getZ(i) + Math.sin(x * 60) * 0.004 * Math.max(0, 0.12 - y) * 5); } g.computeVertexNormals();
    const tx = -0.43, ty = 2.56, m = on(new THREE.Mesh(g, pbr('kraft', 5, { bare: true, color: '#f3efe6', roughness: 1.1, depth: 0.7 })), tx, ty, ZP + 0.02); m.name = 'shirt';
    decal(board(512, 256, (c, w, h) => { c.clearRect(0, 0, w, h); lettering(c, 'TWO MEN', 30, 112, w - 60, 86, '"Anton", sans-serif', RED); lettering(c, 'BAGEL HOUSE', 30, 214, w - 60, 86, '"Anton", sans-serif', RED); }), 0.12, 0.06, tx, ty + 0.055, ZP + 0.0665, 0, { transparent: true, side: THREE.FrontSide, depthWrite: false });
    G.add(tube([[tx - 0.1, ty + 0.165, ZP + 0.035], [tx, ty + 0.215, ZP + 0.035], [tx + 0.1, ty + 0.165, ZP + 0.035]], 0.006, M.oak, { sharp: true })); G.add(tube([[tx, ty + 0.215, ZP + 0.035], [tx, ty + 0.25, ZP + 0.035], [tx + 0.016, ty + 0.27, ZP + 0.035], [tx, ty + 0.29, ZP + 0.035], [tx - 0.016, ty + 0.275, ZP + 0.035]], 0.0022, M.chrome)); bar([tx, ty + 0.285, ZP], [tx, ty + 0.285, ZP + 0.05], 0.004, M.black, G); }

  /* shelves of coffee and bottles */
  { const x0 = -0.24, x1 = 0.27, z0 = ZP + 0.005, z1 = ZP + 0.17; S(x0 - 0.02, x1 + 0.02, base, 3.5, ZP, ZP + 0.004, M.brown); for (const x of [x0, x1]) for (const z of [z0 + 0.01, z1]) S(x - 0.008, x + 0.008, base, 3.42, z - 0.008, z + 0.008, M.black);
    const bagM = { k: pbr('kraft', 3, { bare: true, color: '#191919', roughness: 0.8 }), w: M.white, c: M.kraft }, lab = board(256, 256, (c, w, h) => { c.fillStyle = '#f7f4ec'; c.fillRect(0, 0, w, h); lettering(c, 'ST. ALi', 30, 130, w - 60, 74, '600 1px "Archivo", sans-serif'.replace('600 1px ', ''), INKY); c.fillStyle = RED; c.fillRect(30, 160, w - 60, 10); c.fillStyle = INKY; c.font = '700 26px "Space Mono", monospace'; c.textAlign = 'center'; c.fillText('COFFEE', w / 2, 214); }), labM = std({ map: lab, roughness: 0.7 });
    [1.86, 2.16, 2.46, 2.76, 3.06].forEach((y, row) => { S(x0 - 0.008, x1 + 0.008, y - 0.02, y, z0, z1 + 0.012, M.oak); let x = x0 + 0.03; while (x < x1 - 0.05) {
      if (row % 2 === 0) { const w = 0.075, h = 0.13 + r() * 0.02, m = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.055, 3, 0.01), bagM[row === 2 ? 'k' : r() < 0.6 ? 'w' : 'c']); on(m, x + w / 2, y + h / 2, z0 + 0.1); const l = new THREE.Mesh(new THREE.PlaneGeometry(0.046, 0.046), labM); l.position.set(x + w / 2, y + h * 0.45, z0 + 0.1285); G.add(l); S(x + 0.006, x + w - 0.006, y + h - 0.006, y + h + 0.012, z0 + 0.092, z0 + 0.108, bagM[row === 2 ? 'k' : 'w']); x += w + 0.01; }
      else { const c = ['#6b2f17', '#234a30', '#d8b36a', '#efe9dc', '#a9211f'][Math.floor(r() * 5)], h = 0.11 + r() * 0.05, q = 0.02 + r() * 0.006; on(cyl(q, q, h, bottle(c), 18), x + q, y + h / 2, z0 + 0.1); on(cyl(0.008, q * 0.8, 0.03, bottle(c), 14), x + q, y + h + 0.015, z0 + 0.1); on(cyl(0.0095, 0.0095, 0.02, M.black, 12), x + q, y + h + 0.038, z0 + 0.1); on(cyl(q + 0.0006, q + 0.0006, h * 0.4, M.white, 18, true), x + q, y + h * 0.45, z0 + 0.1); x += q * 2 + 0.012; } } S(x0, x1, y - 0.024, y - 0.02, z1 - 0.02, z1 - 0.01, glow('#ffd9a0')); }); }

  /* lightbox: PROUDLY SERVING ST. ALi COFFEE */
  { const x = 0.5, y = 2.74, z = 0.98, W = 0.56, H = 0.38, T = 0.07; B(x - W / 2, x + W / 2, y - H / 2, y + H / 2, z - T / 2, z + T / 2, 0.006, M.black);
    const t = board(1120, 760, (g, w, h) => { const q = g.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, w * 0.7); q.addColorStop(0, '#ffffff'); q.addColorStop(1, '#e8edf0'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(40,50,60,.28)'; g.lineWidth = 4; for (const y2 of [h / 3, h * 2 / 3]) { g.beginPath(); g.moveTo(0, y2); g.lineTo(w, y2); g.stroke(); } const f = '"Archivo", Helvetica, sans-serif'; lettering(g, 'PROUDLY', 60, h * 0.27, w * 0.7, 134, f, '#1b1d20'); lettering(g, 'SERVING', 60, h * 0.605, w * 0.68, 134, f, '#1b1d20'); lettering(g, 'ST. ALi COFFEE', 60, h * 0.93, w - 120, 126, f, '#1b1d20'); });
    for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.036, H - 0.036), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); m.position.set(x, y, z + s * (T / 2 + 0.001)); if (s < 0) m.rotation.y = Math.PI; world.add(m); if (s > 0) addHotspot(m, 'order', 'Order here'); } for (const d of [-0.2, 0.2]) bar([x + d, y + H / 2, z], [x + d, 3.93, z], 0.005, M.black, G); }

  /* hanging menu board, facing the bar */
  { const x = 0.52, w = 0.66, h = w * BOARD.H / BOARD.W, y = 2.72, z = 0.585, t = board(BOARD.W, BOARD.H, (g) => drawBoard(g)); B(x - 0.012, x + 0.012, y - h / 2 - 0.008, y + h / 2 + 0.008, z - w / 2 - 0.008, z + w / 2 + 0.008, 0.003, M.white);
    for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: '#f0ede6', toneMapped: false })); m.rotation.y = s * ry; m.position.set(x + s * 0.0135, y, z); world.add(m); if (s > 0) { m.name = 'menu'; addHotspot(m, 'menu', 'G.O.A.T menu'); } } for (const d of [-0.28, 0.28]) bar([x, y + h / 2, z + d], [x, 3.93, z + d], 0.003, M.black, G); }

  /* the wall by the bar: moss sign and its lantern */
  mossSign(); lantern(0.235, 2.68);

  /* espresso machine, seen from the customers' side */
  { const g = new THREE.Group(); g.position.set(0.2, cy, 1.24); g.rotation.y = 0.06; G.add(g); const R = (...q) => rbox(...q, g), s = (...q) => slab(...q, g);
    for (const x of [-0.24, 0.24]) for (const z of [-0.12, 0.13]) put(cyl(0.016, 0.02, 0.05, M.chrome, 18), x, 0.025, z, g);
    R(-0.29, 0.29, 0.05, 0.13, -0.17, 0.17, 0.014, M.black); R(-0.29, 0.29, 0.13, 0.33, 0.0, 0.17, 0.02, M.black); R(-0.3, 0.3, 0.29, 0.36, -0.17, 0.175, 0.018, M.black); for (const x of [-0.296, 0.276]) R(x, x + 0.02, 0.05, 0.35, -0.165, 0.165, 0.008, M.steel);
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.06), std({ map: board(1000, 200, (c, w, h) => { c.fillStyle = '#161616'; c.fillRect(0, 0, w, h); lettering(c, 'TWO MEN BAGEL HOUSE', 30, 146, w - 60, 92, '"Anton", sans-serif', '#d8202f'); }), roughness: 0.5 })); logo.position.set(-0.08, 0.235, 0.1712); g.add(logo); s(-0.27, 0.27, 0.15, 0.156, 0.1695, 0.1725, M.steel);
    s(-0.25, 0.25, 0.128, 0.134, -0.165, -0.01, M.steel); for (const x of [-0.13, 0.13]) { put(cyl(0.036, 0.04, 0.06, M.chrome, 28), x, 0.27, -0.09, g); put(cyl(0.034, 0.034, 0.022, M.steel, 28), x, 0.23, -0.09, g); bar([x, 0.226, -0.11], [x, 0.215, -0.23], 0.0095, M.black, g); } for (const x of [-0.255, 0.255]) g.add(tube([[x, 0.3, -0.16], [x, 0.29, -0.2], [x, 0.2, -0.205], [x, 0.15, -0.19]], 0.0045, M.chrome));
    // cups stacked on the warmer, inside a low rail
    for (const z of [-0.15, 0.155]) bar([-0.28, 0.395, z], [0.28, 0.395, z], 0.004, M.chrome, g); for (const x of [-0.28, 0.28]) { bar([x, 0.395, -0.15], [x, 0.395, 0.155], 0.004, M.chrome, g); for (const z of [-0.15, 0.155]) bar([x, 0.36, z], [x, 0.395, z], 0.004, M.chrome, g); }
    const cup = new THREE.LatheGeometry([[0, 0], [0.03, 0], [0.031, 0.004], [0.038, 0.09], [0.0405, 0.092], [0.0405, 0.097], [0.036, 0.097]].map(([a, b]) => new THREE.Vector2(a, b)), 26); for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const k = 1 + ((i * 5 + j * 3) % 4); for (let q = 0; q < k; q++) { const m = new THREE.Mesh(cup, M.white); m.rotation.x = Math.PI; put(m, -0.22 + i * 0.088, 0.362 + 0.097 + q * 0.021, -0.1 + j * 0.09, g); } } }
  /* grinders with bean hoppers */
  const beans = pbr('bark', 9, { bare: true, color: '#3a2114', roughness: 0.6 }), hop = new THREE.MeshPhysicalMaterial({ color: '#cfc6b8', transparent: true, opacity: 0.2, roughness: 0.08, depthWrite: false, side: THREE.DoubleSide });
  const heap = (g) => { const n = LITE ? 160 : 420, im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), std({ roughness: 0.38 }), n), o = new THREE.Object3D(), c = new THREE.Color(); for (let i = 0; i < n; i++) { const top = i % 4 === 0, t = top ? 1 : r(), a = r() * 6.283, R2 = 0.034 + 0.033 * t, k = top ? Math.sqrt(r()) : 0.97; o.position.set(Math.cos(a) * R2 * k, 0.334 + t * 0.086 + (top ? r() * 0.006 : 0), 0.03 + Math.sin(a) * R2 * k); o.rotation.set(r() * 6, r() * 6, r() * 6); o.scale.set(0.0058, 0.0032, 0.0042); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setHSL(0.055 + r() * 0.02, 0.5, 0.12 + r() * 0.12, THREE.SRGBColorSpace)); } im.frustumCulled = false; g.add(im); };
  const grinder = (x, z, a) => { const g = new THREE.Group(); g.position.set(x, cy, z); g.rotation.y = a; G.add(g); rbox(-0.065, 0.065, 0, 0.02, -0.1, 0.09, 0.006, M.black, g); rbox(-0.056, 0.056, 0.02, 0.29, -0.02, 0.085, 0.02, M.black, g); put(cyl(0.05, 0.056, 0.05, M.black, 30), 0, 0.31, 0.03, g); put(cyl(0.022, 0.03, 0.05, M.black, 18), 0, 0.22, -0.05, g); bar([-0.02, 0.15, -0.02], [-0.02, 0.145, -0.1], 0.005, M.chrome, g); bar([0.02, 0.15, -0.02], [0.02, 0.145, -0.1], 0.005, M.chrome, g); put(cyl(0.066, 0.033, 0.086, beans, 28), 0, 0.375, 0.03, g); heap(g); const h = cyl(0.085, 0.037, 0.13, hop, 32, true); put(h, 0, 0.395, 0.03, g).castShadow = false; put(cyl(0.088, 0.088, 0.012, M.black, 32), 0, 0.466, 0.03, g); const d = new THREE.Mesh(new THREE.CircleGeometry(0.02, 24), std({ color: '#d8dcdf', roughness: 0.3, metalness: 0.8 })); d.position.set(0, 0.17, 0.0858); g.add(d); };
  grinder(-0.24, 1.2, 0.1); grinder(0.66, 1.22, 0.55);
  /* tills, backs to the customers */
  const ui = board(384, 288, (g, w, h) => { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#141414'; g.fillRect(0, 0, w, 48); g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.font = '700 24px "Space Mono", monospace'; g.fillText('TMBH HOLLAND V', 16, 33, 350); ['#c2162c', '#141414', '#d9a23a', '#d9a23a', '#c2162c', '#141414'].forEach((c, i) => { g.fillStyle = c; g.fillRect(16 + (i % 3) * 120, 64 + Math.floor(i / 3) * 80, 108, 68); }); g.fillStyle = '#141414'; g.fillRect(16, 232, w - 32, 42); });
  const till = (x, z, a) => { const g = new THREE.Group(), b = new THREE.Mesh(new RoundedBoxGeometry(0.27, 0.19, 0.016, 3, 0.006), M.black), f = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.17), new THREE.MeshBasicMaterial({ map: ui, toneMapped: false })); f.rotation.y = Math.PI; f.position.z = -0.0088; const hd = new THREE.Group(); hd.add(b, f); hd.position.y = 0.19; hd.rotation.x = 0.35; const ft = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.02, 0.15, 2, 0.006), M.black), nk = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.03), M.black); ft.position.y = 0.01; nk.position.set(0, 0.09, 0.02); nk.rotation.x = 0.3; g.add(hd, ft, nk); g.traverse((m) => { if (m.isMesh) m.castShadow = true; }); g.position.set(x, cy, z); g.rotation.y = a; G.add(g); };
  till(-0.62, 1.22, 0.08); till(0.86, 0.5, ry - 0.1); till(0.86, 0.12, ry + 0.12);
  /* small signs, jars and cups along the top */
  const card = (x, z, a, s = 1) => { const m = new THREE.Mesh(new RoundedBoxGeometry(0.1 * s, 0.14 * s, 0.005, 2, 0.002), [M.white, M.white, M.white, M.white, std({ map: cardTex(), roughness: 0.5 }), M.white]); m.rotation.set(-0.16, a, 0, 'YXZ'); on(m, x, cy + 0.071 * s, z); }; card(-1.0, 1.42, 0.12); card(-0.46, 1.44, -0.1, 0.9); card(0.96, 0.82, 1.2);
  const jar = (x, z, c) => { on(cyl(0.034, 0.034, 0.075, bottle(c), 24), x, cy + 0.0375, z); on(cyl(0.035, 0.035, 0.014, M.black, 24), x, cy + 0.082, z); on(cyl(0.0346, 0.0346, 0.035, M.white, 24, true), x, cy + 0.036, z); }; jar(-1.09, 1.36, '#b13a22'); jar(-1.02, 1.32, '#c98a3a'); jar(-0.4, 1.38, '#7a2f1a'); jar(0.99, 0.72, '#b13a22'); jar(0.93, 0.68, '#4d6a34');
  for (let t = 0; t < 3; t++) for (let k = 0; k < 7 - t * 2; k++) on(cyl(0.038, 0.029, 0.03, M.white, 18), 0.76, cy + 0.016 + k * 0.02, 0.98 - t * 0.085);

  /* pendants */
  const halo = new THREE.SpriteMaterial({ map: canvasTex(THREE, 128, 128, (g) => { const q = g.createRadialGradient(64, 64, 1, 64, 64, 64); q.addColorStop(0, 'rgba(255,220,150,.75)'); q.addColorStop(0.35, 'rgba(255,186,96,.22)'); q.addColorStop(1, 'rgba(255,170,70,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  for (const [x, y, z] of [[-1.35, 3.12, 1.0], [-0.55, 3.12, 1.0]]) { bar([x, y + 0.08, z], [x, 3.93, z], 0.0032, M.black, G); on(cyl(0.017, 0.02, 0.06, M.black, 18), x, y + 0.055, z); const b = new THREE.Mesh(new THREE.SphereGeometry(0.036, 20, 16), glow('#ffe3ae')); b.position.set(x, y, z); G.add(b); const s = new THREE.Sprite(halo); s.scale.setScalar(0.36); s.position.set(x, y, z); G.add(s); }
  for (const [x, y, z, i, c] of [[-1.2, 2.95, 1.15, 1.5, '#ffd9a8'], [-0.1, 2.95, 1.15, 1.5, '#ffd0a0'], [0.75, 2.75, -0.05, 1.5, '#ffd0a0'], [0.85, 3.3, 0.6, 1.0, '#ffe3c0'], [0.8, 3.5, -0.5, 0.8, '#ffe3c0']]) { const l = new THREE.PointLight(c, i, 3, 1.8); l.position.set(x, y, z); G.add(l); }
}

/* ---------------- Assemble ---------------- */
function addHotspot(obj, key, label) { obj.userData.hot = { key, label }; hotspots.push(obj); }
buildShell(); buildWalls(); buildFascia(); buildBay(); buildSteps(); buildCounter(); buildFront(); buildBar(); buildLetters(); buildPlants(); buildInside();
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
const MENU_PAGE = EMBED ? new URL('../../outlets/holland-village/menu/', location.href).href : null;
if (EMBED) {
  const pm = document.getElementById('panel-menu'); pm.classList.add('framed');
  pm.innerHTML = '<button class="close" aria-label="Back">←  Back</button><iframe title="Two Men Bagel House Holland Village menu" loading="lazy"></iframe>';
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
