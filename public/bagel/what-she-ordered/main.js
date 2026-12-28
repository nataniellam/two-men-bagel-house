import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { onion, seeded } from './parts.js';
import { food, anchor, tint } from './food.js';

const rnd = seeded(7);

const $ = s => document.querySelector(s), canvas = $('#scene'), D = Math.PI / 180;
// Framed by the website: the sheet around it already shows the name.
const framed = self !== top; if (framed) document.body.classList.add('framed');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = t => t * t * (3 - 2 * t);

// Listed from the top of the stack down. `side` is where the label sits.
const INGREDIENTS = [
  { key: 'lid', name: 'Bagel top', side: 1, pieces: ['lid'], text: 'Shiny golden crust outside, a hole through the middle, toasted on the cut side until the edges char.' },
  { key: 'cheddar', name: 'Cheddar', side: -1, pieces: ['cheddar'], text: 'One thick slice, melted onto the toasted side of the bagel top.' },
  { key: 'caper', name: 'Fried caper', side: 1, pieces: ['caper'], text: 'Fried until the buds open up. Salty and crisp, scattered over the sauce.' },
  { key: 'tartar', name: 'Tartar sauce', side: -1, pieces: ['tartar'], text: 'A thick, cool spoonful flecked with herbs, right on top of the fish.' },
  { key: 'fish', name: 'Battered fish', side: 1, pieces: ['fishA', 'fishB'], text: 'Two pieces in smooth golden batter, stacked and longer than the bagel.' },
  { key: 'onion', name: 'Red onion', side: -1, pieces: ['onion'], text: 'Raw slices tucked under the fish.' },
  { key: 'sambal', name: 'Sambal ijo', side: 1, pieces: ['sambal'], text: 'Chopped green chilli sambal, spread on the base and running over the edge.' },
  { key: 'base', name: 'Bagel base', side: -1, pieces: ['base'], text: 'The bottom half, soft and pale at the sides with a toasted top.' },
];

// Where each piece sits in the whole bagel (home: position, quaternion) and in the breakdown (apart: position, degrees).
// Home comes from src/v7/place.py, which measures it off the nine-view guide.
const POSE = {
  base:    { home: [[0.0, 0.0, 0.0], [0.0, 0.0, 0.0, 1.0]], apart: [[0, 0, 0], [0, 0, 0]] },
  sambal:  { home: [[0.0, 0.42, 0.0], [0.0, 0.0, 0.0, 1.0]], apart: [[0, 1.05, 0], [0, 0, 0]] },
  onion:   { home: [[0, 0.42, 0], [0, 0, 0, 1]], apart: [[0, 1.62, 0], [0, 0, 0]] },
  fishB:   { home: [[-0.1566, 0.4192, 0.14], [0.0, 0.0, 0.0, 1.0]], apart: [[0, 1.95, 0], [0, 0, 0]] },
  fishA:   { home: [[-0.227, 0.8621, 0.2226], [0.0, 0.0, 0.0, 1.0]], apart: [[0, 2.95, 0], [0, 0, 0]] },
  tartar:  { home: [[-0.1086, 1.1708, 0.0799], [0.0, 0.0, 0.0, 1.0]], apart: [[0, 3.95, 0], [0, 0, 0]] },
  caper:   { home: [[0, 0, 0], [0, 0, 0, 1]], apart: [[0, 4.86, 0], [0, 0, 0]] },
  cheddar: { home: [[0.391, 1.0249, -0.4269], [-0.4033, 0.0, -0.28629, 0.86913]], apart: [[0, 5.3, 0], [14, 0, 0]] },
  lid:     { home: [[0.4418, 1.0931, -0.4814], [-0.4033, 0.0, -0.28629, 0.86913]], apart: [[0, 6.0, 0], [30, 0, 0]] },
};
// Each caper: x, y, z of its middle, then its size.
const CAPERS = [[-0.693, 1.498, -0.071, 0.139], [-0.534, 1.772, -0.163, 0.154], [-0.449, 1.701, -0.312, 0.125], [-0.446, 1.811, 0.064, 0.132], [-0.271, 1.793, -0.108, 0.132], [-0.188, 1.729, 0.324, 0.125], [-0.337, 1.751, 0.306, 0.139], [-0.094, 1.77, -0.222, 0.147], [0.056, 1.759, 0.071, 0.183], [-0.147, 1.82, 0.133, 0.213], [-0.182, 1.609, 0.493, 0.169], [0.074, 1.778, 0.304, 0.161], [0.328, 1.254, -0.182, 0.125], [0.259, 1.703, 0.363, 0.161], [0.343, 1.32, 0.836, 0.169], [0.21, 1.432, 0.659, 0.176], [0.623, 1.362, -0.026, 0.161]];
const CAPER_KIND = [0, 1, 1, 0, 1, 2, 0, 0, 1, 1, 0, 1, 1, 2, 1, 1, 0];
const PHOTO = { target: [.04, 1.0, 0], dist: 7.8, el: 6, fov: 24, size: 864 };

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setClearColor(getComputedStyle(document.documentElement).getPropertyValue('--paper').trim() || '#fff', 1); /* solid, so the clear juice has something to stain */
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = .94;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(PHOTO.fov, 1, .1, 100);
// A photo studio: one big soft light up left, a weaker one right, a low glow in front, and a bright table.
function studio() {
  const st = new THREE.Scene(), panel = (w, h, p, i, c = '#ffffff') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); st.add(m); };
  st.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(.46, .44, .415), side: THREE.BackSide })));
  panel(9, 7, [-7, 8, 5], 7, '#fff4e6'); panel(4, 8, [10, 4, 1], 2.4, '#fbf7f0'); panel(10, 3, [0, 9, -7], 3); panel(8, 3, [1, 1, 12], .9);
  const table = new THREE.Mesh(new THREE.CircleGeometry(18, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(.72, .68, .62) })); table.rotation.x = -Math.PI / 2; table.position.y = -3; st.add(table);
  return new THREE.PMREMGenerator(renderer).fromScene(st, .02).texture;
}
scene.environment = studio(); scene.environmentIntensity = .95;
const sun = new THREE.DirectionalLight('#fff4e6', 1.6); sun.position.set(-4.5, 7.5, 5); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0006; sun.shadow.normalBias = .025;
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 5, bottom: -5, near: 1, far: 18 });
sun.target.position.set(0, 1.5, 0); scene.add(sun, sun.target);
// Soft contact shadow under the base.
const FLOOR = .03, floor = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 40, 128, 128, 126);
  g.addColorStop(0, 'rgba(38,24,12,.62)'); g.addColorStop(.42, 'rgba(38,24,12,.5)'); g.addColorStop(.6, 'rgba(38,24,12,.2)'); g.addColorStop(.8, 'rgba(38,24,12,.045)'); g.addColorStop(1, 'rgba(38,24,12,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256); const m = new THREE.Mesh(new THREE.PlaneGeometry(2.95, 2.95), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false }));
  m.material.map.colorSpace = THREE.SRGBColorSpace; m.rotation.x = -Math.PI / 2; m.position.set(.05, FLOOR, 0); return m;
})(); scene.add(floor);

// ---------- pieces
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Centre a model, stand it on y=0 and scale it to `width`. `turn` fixes which way it faces.
async function loadModel(f, kind, width, turn = [0, 0, 0], squash = [1, 1, 1]) {
  const s = (await gltf.loadAsync(`assets/${f}`)).scene, inner = new THREE.Group(), g = new THREE.Group();
  s.traverse(m => { if (m.isMesh) { const o = m.material; for (const t of [o.map, o.normalMap]) if (t) t.anisotropy = 8; m.material = food(kind, o); m.material.normalScale.setScalar(1.4); } });
  inner.rotation.set(...turn.map(a => a * D)); inner.add(s); inner.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(inner, true), k = width / (b.max.x - b.min.x), c = b.getCenter(new THREE.Vector3());
  inner.position.set(-c.x * k, -b.min.y * k, -c.z * k); inner.scale.setScalar(k);
  g.add(inner); g.scale.set(...squash); const w = new THREE.Group(); w.add(g); return w;
}
const piece = {}, euler = r => new THREE.Quaternion().setFromEuler(new THREE.Euler(...r.map(a => a * D)));
const v3 = (...a) => new THREE.Vector3(...a);

const BUD = [.105, .145, .095], FRONT = [0, -90, 0]; // Tripo models face +x

// The website copy carries a packed shade.bin (src/v7/shrink.mjs), four bytes per point with the last two empty.
async function unpackShade(b, n) {
  await MeshoptDecoder.ready; const u = new Uint8Array(n * 4), o = new Uint8Array(n * 2);
  try { MeshoptDecoder.decodeVertexBuffer(u, n, 4, b); } catch { return null; }
  for (let i = 0; i < n; i++) { o[i * 2] = u[i * 4]; o[i * 2 + 1] = u[i * 4 + 1]; } return o;
}
async function build() {
  const paint = async (f, kind, extra) => { // already sized and placed by src/surface; only needs its food material
    const s = (await gltf.loadAsync(`assets/${f}.glb`)).scene, g = new THREE.Group(); g.add(s);
    s.traverse(m => { if (m.isMesh) { m.material.map.anisotropy = m.material.roughnessMap.anisotropy = 8; m.material = food(kind, m.material, extra); } }); return g;
  };
  const layers = async f => { // each mesh is named after its own material; colours are stored in the shape
    const g = new THREE.Group(); g.add((await gltf.loadAsync(`assets/${f}.glb`)).scene); g.traverse(m => { if (m.isMesh) { const kind = m.material.name; m.name = kind; m.material = food(kind, { vertexColors: true }, kind === 'bits' ? { clearcoat: .8, clearcoatRoughness: .1 } : {}); if (kind === 'gel') m.renderOrder = 2; } }); return g;
  };
  const [base, fishA, fishB, tartar, lid, sambal, cheddar, ...buds] = await Promise.all([
    paint('base', 'bread'), paint('fishA', 'batter', { clearcoat: .35, clearcoatRoughness: .3 }), paint('fishB', 'batter', { clearcoat: .35, clearcoatRoughness: .3 }), paint('tartar', 'sauce', { clearcoat: .35, clearcoatRoughness: .25 }), paint('lid', 'crust', { clearcoat: .4, clearcoatRoughness: .3 }), layers('sambal'), paint('cheddar', 'cheese', { clearcoat: .3, clearcoatRoughness: .3 }),
    loadModel('caper-a.glb', 'caper', BUD[0], FRONT), loadModel('caper-b.glb', 'caper', BUD[1], FRONT), loadModel('caper-c.glb', 'caper', BUD[2], FRONT),
  ]);
  // Let the onion settle on the sambal: read the sambal's height from above.
  const grid = 72, tops = new Float32Array(grid * grid); sambal.updateMatrixWorld(true);
  { let pm; sambal.traverse(o => { if (o.name === 'core') pm = o; }); const a = pm.geometry.attributes.position, w = v3(); tops.fill(-9); for (let i = 0; i < a.count; i++) { w.fromBufferAttribute(a, i).applyMatrix4(pm.matrixWorld); const gx = Math.round((w.x + 1.1) / 2.2 * (grid - 1)), gz = Math.round((w.z + 1.1) / 2.2 * (grid - 1)); if (gx >= 0 && gz >= 0 && gx < grid && gz < grid) tops[gz * grid + gx] = Math.max(tops[gz * grid + gx], w.y + .035); } }
  const ground = (x, z) => { const h = Math.hypot(x, z); if (h > .93) { x *= .93 / h; z *= .93 / h; } const gx = Math.round((x + 1.1) / 2.2 * (grid - 1)), gz = Math.round((z + 1.1) / 2.2 * (grid - 1)); let m = -9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) m = Math.max(m, tops[(gz + i) * grid + gx + j] ?? -9); return m < -.05 ? .06 : m; };
  Object.assign(piece, { base, fishA, fishB, tartar, lid, sambal, cheddar, onion: onion(ground), caper: new THREE.Group() });
  for (const k in POSE) {
    const o = piece[k]; o.userData.key = k;
    o.userData.home = { p: v3(...POSE[k].home[0]), q: new THREE.Quaternion(...POSE[k].home[1]) };
    o.userData.apart = { p: v3(...POSE[k].apart[0]), q: euler(POSE[k].apart[1]) };
    scene.add(o);
  }
  pose(0); scene.updateMatrixWorld(true);

  const spots = CAPERS.map(c => v3(...c)), centre = spots.reduce((s, p) => s.add(p), v3()).divideScalar(spots.length); piece.caper.userData.home.p.copy(centre);
  spots.forEach((s, i) => { // mostly closed buds, some split open, one or two on a stalk
    const kind = CAPER_KIND[i], c = buds[kind].clone(), tip = kind === 2 ? .5 : .9, z = CAPERS[i][3] / BUD[kind] * .92; c.position.copy(s).sub(centre); c.position.y -= CAPERS[i][3] * .5;
    c.rotation.set((rnd() - .5) * tip, rnd() * 6.3, (rnd() - .5) * tip); c.scale.set(z * (.92 + rnd() * .16), z * (.9 + rnd() * .16), z * (.92 + rnd() * .16)); // dried unevenly
    piece.caper.add(c);
  });
  // In the breakdown the capers spread into a flat scatter.
  piece.caper.children.forEach((c, i) => { const a = i * 2.4, r = .16 + .62 * Math.sqrt(i / spots.length); c.userData = { q: c.quaternion.clone(), h: c.position.clone(), a: v3(Math.cos(a) * r, 0, Math.sin(a) * r) }; });

  const meshes = [];
  for (const k in piece) {
    const seen = new Map(); piece[k].userData.mats = []; anchor(piece[k]);
    piece[k].traverse(m => { if (!m.isMesh) return; m.castShadow = !m.material.userData.clear; m.receiveShadow = true; meshes.push(m); if (!seen.has(m.material)) { seen.set(m.material, 1); piece[k].userData.mats.push(m.material); } });
    piece[k].userData.alpha = 1;
  }
  // Baked shade: two bytes per vertex, whole bagel then piece on its own. Copies need their own geometry to carry it.
  const count = {}; for (const m of meshes) { if (count[m.geometry.uuid]) m.geometry = m.geometry.clone(); count[m.geometry.uuid] = 1; }
  const total = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0); let bytes = null, o = 0;
  if (location.search !== '?bake') { const res = await fetch('assets/shade.bin'); bytes = res.ok ? new Uint8Array(await res.arrayBuffer()) : null; if (bytes && bytes.length < total * 2) bytes = await unpackShade(bytes, total); if (bytes?.length !== total * 2) { console.warn('shade.bin does not match the pieces; open /?bake'); bytes = null; } }
  if (bytes) { /* light also reaches the base through the wet sambal on it */
    let i = 0; for (const m of meshes) { const c = m.geometry.attributes.position.count; let q = m; while (q && q !== piece.base) q = q.parent; if (q) for (let j = i; j < i + c * 2; j += 2) bytes[j] = Math.min(255, 80 + bytes[j] * .686); i += c * 2; } }
  for (const m of meshes) { const c = m.geometry.attributes.position.count; m.geometry.setAttribute('shade', new THREE.BufferAttribute(bytes ? bytes.slice(o, o + c * 2) : new Uint8Array(c * 2).fill(255), 2, true)); o += c * 2; }
  sambal.traverse(m => { if (m.name !== 'gel') return; const t = new THREE.Mesh(m.geometry, tint()); t.renderOrder = 1; sambal.userData.tint = [t, m]; sambal.userData.mats.push(t.material); });
  { const [t, m] = sambal.userData.tint; m.add(t); anchor(sambal); }
  if (location.search === '?bake') document.title = JSON.stringify(await (await import('./src/bake.js')).bake({ THREE, scene, piece, pose, meshes, floorY: FLOOR }));
}

// ---------- state
const S = { k: 0, kTo: 0, focus: null, az: 0, azTo: 0, el: PHOTO.el, elTo: PHOTO.el, zoom: 1, zoomTo: 1, dist: PHOTO.dist, at: v3(...PHOTO.target), ox: 0, oy: 0 };
let W = 1, H = 1, still = 0, T = 0, calmFor = 0, sway = 0;
const order = Object.keys(POSE);
const part = (k, i) => smooth(clamp(k * 1.35 - .35 * (1 - i / (order.length - 1)))); // the top layers leave first
function pose(k) {
  order.forEach((key, i) => {
    const o = piece[key], { home, apart } = o.userData, t = part(k, i);
    o.position.lerpVectors(home.p, apart.p, t); o.quaternion.slerpQuaternions(home.q, apart.q, t);
    if (key === 'lid' || key === 'cheddar') o.position.z -= Math.sin(t * Math.PI) * .3; // swing clear of the fish on the way up
    for (const m of o.userData.mats || []) m.userData.u.uApart.value = t;
    if (key === 'caper') o.children.forEach(c => c.userData.h && c.position.lerpVectors(c.userData.h, c.userData.a, t));
  });
}
function place(c, az, el, d, at) {
  c.position.set(at.x + d * Math.sin(az * D) * Math.cos(el * D), at.y + d * Math.sin(el * D), at.z + d * Math.cos(az * D) * Math.cos(el * D)); c.lookAt(at);
}
const phone = () => W <= 760;
function frame() { // where the camera wants to be
  const tan = Math.tan(PHOTO.fov * D / 2), fit = (w, h, freeW, freeH) => Math.max(h / (freeH / H) / 2 / tan, w / (freeW / W) / 2 / tan / (W / H));
  if (S.focus) {
    const b = new THREE.Box3(); S.focus.pieces.forEach(p => b.expandByObject(piece[p])); const c = b.getCenter(v3());
    const ph = phone(), h = S.focus.pieces.length > 1 ? 2.3 : 1.7;
    return { at: c, d: fit(2.5, h, ph ? W : W * .6, ph ? H * .5 : H * .8), ox: ph ? 0 : .13, oy: ph ? .1 : 0 };
  }
  const t = smooth(clamp(S.k)), ph = phone();
  const a = fit(2.95, 2.45, ph ? W * .96 : W * .55, ph ? H * .6 : H * .72), b = fit(ph ? 4 : 5.6, 7.3, W, ph ? H * .7 : H * .8);
  return { at: v3(lerp(PHOTO.target[0], 0, t), lerp(PHOTO.target[1], 3.08, t), 0), d: lerp(a, b, t), ox: 0, oy: lerp(.01, ph ? -.005 : .035, t) };
}
function resize() { W = innerWidth; H = $('#stage').clientHeight; renderer.setSize(W, H, false); cam.aspect = W / H; still = 0; }

// ---------- labels
const lines = $('#lines'), labels = INGREDIENTS.map(g => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = g.name; b.onclick = () => focus(g); $('#labels').append(b);
  const ln = g.pieces.map(() => { const l = document.createElementNS(lines.namespaceURI, 'line'), c = document.createElementNS(lines.namespaceURI, 'circle'); c.setAttribute('r', 2.5); lines.append(l, c); return [l, c]; });
  return { g, b, ln };
});
const HALF = { lid: .95, cheddar: .72, caper: .7, tartar: .5, fishA: .85, fishB: .92, onion: .84, sambal: .95, base: .98 }, MID = { lid: .25, tartar: .15, fishA: .2, fishB: .2, base: .24, sambal: .03, onion: .03, cheddar: 0, caper: 0 };
function drawLabels() {
  const show = S.focus ? 0 : clamp((S.k - .82) / .16), on = show > .02;
  $('#labels').style.display = lines.style.display = on ? '' : 'none'; if (!on) return;
  $('#labels').style.opacity = lines.style.opacity = show;
  const right = v3(1, 0, 0).applyQuaternion(cam.quaternion), p = v3(), unit = H / (2 * Math.tan(PHOTO.fov * D / 2) * S.dist * S.zoom), gap = phone() ? 14 : 70;
  const cx = W * (.5 - S.ox), col = unit * 1.08 + gap;
  for (const { g, b, ln } of labels) {
    const pts = g.pieces.map(k => { p.copy(piece[k].position); p.y += MID[k]; p.addScaledVector(right, g.side * HALF[k] * .92); p.project(cam); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H]; });
    const y = pts.reduce((s, q) => s + q[1], 0) / pts.length, bw = b.offsetWidth, x = g.side > 0 ? Math.min(cx + col, W - bw - 4) : Math.max(cx - col - bw, 4);
    b.style.transform = `translate(${x}px,${y - b.offsetHeight / 2}px)`;
    ln.forEach(([l, c], i) => { const [px, py] = pts[i]; l.setAttribute('x1', px); l.setAttribute('y1', py); l.setAttribute('x2', g.side > 0 ? x + 3 : x + bw - 3); l.setAttribute('y2', y); c.setAttribute('cx', px); c.setAttribute('cy', py); });
  }
}

// ---------- actions
const scrub = $('#scrub');
function ui() {
  const open = S.kTo > .5; $('#whole').setAttribute('aria-pressed', !open); $('#broken').setAttribute('aria-pressed', open); document.body.classList.toggle('open', S.kTo > .02);
  $('#info').hidden = !S.focus; $('header').style.visibility = S.focus && phone() ? 'hidden' : '';
  if (S.focus) { $('#info h2').textContent = S.focus.name; $('#info p').textContent = S.focus.text; }
  still = 0;
}
function level(el) { S.azTo = Math.round(S.azTo / 360) * 360; S.elTo = el; S.zoomTo = 1; }
function open(k) { S.focus = null; S.kTo = k; level(k ? 13 : PHOTO.el); ui(); }
let from = null;
function focus(g) { from = labels.find(l => l.g === g).b; S.focus = g; S.kTo = 1; S.zoomTo = 1; S.elTo = g.key === 'lid' ? 24 : 26; ui(); $('#back').focus({ preventScroll: true }); }
function back() { S.focus = null; level(13); ui(); requestAnimationFrame(() => { drawLabels(); from?.focus({ preventScroll: true }); }); }
$('#whole').onclick = () => open(0); $('#broken').onclick = () => open(1); $('#back').onclick = back;
scrub.oninput = () => { S.focus = null; S.kTo = S.k = scrub.value / 1000; S.zoomTo = 1; if (!calm) S.elTo = lerp(PHOTO.el, 13, S.k); ui(); };
addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (S.focus) back(); else if (framed) parent.postMessage('bagel:close', location.origin); });

const pts = new Map(); let moved = 0, pinch = 0;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) moved = 0; pinch = 0; });
canvas.addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') { const g = pick(e); canvas.classList.toggle('hot', !!g); } return; }
  const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
  if (pts.size === 1) { S.azTo -= dx * .4; S.elTo = clamp(S.elTo + dy * .3, S.kTo > .3 ? -55 : 2, 85); }
  else { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) S.zoomTo = clamp(S.zoomTo * pinch / d, .35, 1.6); pinch = d; moved = 99; }
  still = 0;
});
const up = e => { const had = pts.delete(e.pointerId); pinch = 0; if (e.type === 'pointerup' && had && !pts.size && moved < 6) { const g = pick(e); if (S.kTo < .5) g && open(1); else if (g && !S.focus) focus(g); } };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', e => { e.preventDefault(); S.zoomTo = clamp(S.zoomTo * Math.exp(e.deltaY * .0012), .35, 1.6); still = 0; }, { passive: false });
const ray = new THREE.Raycaster();
function pick(e) {
  ray.setFromCamera(new THREE.Vector2(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2), cam);
  const h = ray.intersectObjects(Object.values(piece).filter(o => o.visible), true)[0]; if (!h) return null;
  let o = h.object; while (o && !o.userData.key) o = o.parent; return INGREDIENTS.find(g => g.pieces.includes(o?.userData.key));
}

// ---------- loop
// Keep turning smooth on slower devices: draw fewer pixels while moving, full detail once it rests.
const FULL = Math.min(devicePixelRatio, 2); let prev = performance.now(), scale = FULL, now_ = FULL, slow = 0, n = 0;
function detail(r) { if (r === now_) return; now_ = r; renderer.setPixelRatio(r); renderer.setSize(W, H, false); }
function tick(now) {
  requestAnimationFrame(tick); const gap = now - prev, dt = Math.min(.2, gap / 1000); if (still > 90 && lively() && gap < 15) return; prev = now; if (still > 90 && !lively()) return; still++; busy = still < 30 || pts.size > 0;
  if (still < 60 && gap < 400) { slow += gap; if (++n === 12) { if (slow / n > 30 && scale > .8) scale = Math.max(.8, scale * .8); slow = n = 0; } detail(scale); } else if (still > 88) detail(FULL);
  step(dt);
}
const lively = () => !calm && scale === FULL; // slow devices rest when nothing is happening
let busy = false;
function step(dt) {
  const e = calm ? 1 : 1 - Math.exp(-dt * 6), e2 = calm ? 1 : 1 - Math.exp(-dt * 12);
  const dk = S.kTo - S.k; if (Math.abs(dk) > .0005) { S.k += calm ? dk : clamp(dk * e * .9, -dt * 1.1, dt * 1.1); still = 0; } else S.k = S.kTo;
  if (document.activeElement !== scrub || S.k !== S.kTo) scrub.value = S.k * 1000;
  const f = frame(); S.az += (S.azTo - S.az) * e2; S.el += (S.elTo - S.el) * e2; S.zoom += (S.zoomTo - S.zoom) * e2;
  S.dist += (f.d - S.dist) * e; S.at.lerp(f.at, e); S.ox += (f.ox - S.ox) * e; S.oy += (f.oy - S.oy) * e;
  for (const k in piece) {
    const u = piece[k].userData, to = !S.focus || S.focus.pieces.includes(k) ? 1 : 0; u.alpha = Math.abs(to - u.alpha) < .01 ? to : lerp(u.alpha, to, calm ? 1 : 1 - Math.exp(-dt * 10));
    piece[k].visible = u.alpha > .01; for (const m of u.mats) { const t = u.alpha < 1 || !!m.userData.clear; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } m.opacity = u.alpha; }
  }
  floor.visible = !S.focus && S.el > 0; floor.material.opacity = lerp(.7, .55, S.k);
  // Left alone, the camera drifts slowly from side to side. The layers themselves hold still.
  T += dt; calmFor = busy ? 0 : calmFor + dt; const idle = lively(); sway += ((idle && calmFor > 1.6 ? 1 : 0) - sway) * (1 - Math.exp(-dt * (calmFor ? .7 : 5)));
  const az = S.az + sway * (S.focus ? 16 : 8) * Math.sin(T * .42);
  pose(S.k);
  place(cam, az, S.el, S.dist * S.zoom, S.at); cam.setViewOffset(W, H, S.ox * W, S.oy * H, W, H); cam.updateMatrixWorld();
  renderer.render(scene, cam); drawLabels();
}

addEventListener('resize', resize); resize();
try {
  await build(); if (!calm) S.k = .22; // arrives slightly apart, then settles
  const f = frame(); S.dist = f.d; S.at.copy(f.at); S.ox = f.ox; S.oy = f.oy;
  if (/[?&]angles/.test(location.search)) (await import('./src/angles.js')).angles({ renderer, scene, cam, place, pose, piece, v3, floor });
  else { step(0); document.body.classList.add('ready'); requestAnimationFrame(tick); }
} catch (err) {
  console.error(err); $('#load').classList.add('fail'); $('#load').textContent = 'The bagel did not load. Refresh the page to try again.';
}
