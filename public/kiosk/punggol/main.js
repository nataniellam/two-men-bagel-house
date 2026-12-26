import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createMenuScreen, MENU } from './menu.js';
import { cutModel, buildInterior } from './interior.js';
import { pbrKit } from './pbr.js';

/* ------------------------------------------------------------------ *
 * PLACEMENT — measured off the generated model (footprint 4 wide,
 * base on y=0, open corner facing +x/+z). Shapes are described as
 * paths in the x/z plane; the LED screen and every poster are bent
 * along them so they hug the rounded corner.
 * ------------------------------------------------------------------ */
const P = {
  modelWidth: 4,
  // Surfaces are traced off the model with rays at load time:
  // front face (rays along -z), rounded corner (radial rays), right face (rays along -x)
  counter: { y: 1.2, front: [-1.9, 0.5], corner: { c: [0.62, 0.99], from: 85, to: 5 }, right: [0.9, -0.85] },
  posters: { y0: 0.55, y1: 1.9, out: 0.014 },
  strip: { y0: 1.9, y1: 2.065 },
  ledTrace: { y: 3.5, front: [0.55, 0.62], corner: { c: [0.55, 0.85], from: 85, to: 5 }, right: [0.8, -1.32] },
  led: { y0: 3.13, y1: 3.9, out: 0.02, ext: 0.2, pillarZ: -1.53 },
  // TMBH signboard over the left face: front face runs (x0,z0) → (x1,z1), band y0–y1
  signboard: { x0: -1.94, z0: 1.607, x1: 0.55, z1: 1.517, y0: 3.07, y1: 3.98, depth: 0.05, out: 0.045 },
  sign: { pos: [-0.72, 3.5, 1.65], size: [1.7, 0.75, 0.2] },
  graffiti: { x: -0.38, y: 1.98, w: 1.75 },  // centred on the outside back (−z) wall
  lightbox: { x: -0.38, y: 3.4, w: 1.7, h: 0.5 }, // TWO MEN BAGEL HOUSE lightbox above it
  hoop: { z: 0.05, y: 2.75 },                  // hoop + bin on the outside left (−x) wall
  till: { pos: [0.82, 2.45, -0.14], size: [0.55, 0.5, 0.55] },
};

const VIEWS = {
  home:  { pos: [12.5, 9.2, 12.5], target: [0, 2.2, 0] },
  menu:  { pos: [8.2, 4.6, 2.6],   target: [1.0, 3.5, -0.2] },
  order: { pos: [6.4, 4.4, 2.8],   target: [0.8, 2.4, -0.1] },
  about: { pos: [0.9, 4.4, 9.4],   target: [-0.6, 3.4, 1.6] },
};

/* ---------------- Renderer / scene ---------------- */
// inside the website's outlet page: no background, no own chrome, closer framing
const EMBED = window.self !== window.top || new URLSearchParams(location.search).has('embed');
if (EMBED) {
  document.body.classList.add('embed');
  VIEWS.home = { pos: [5.88, 4.82, 5.88], target: [0, 2.3, 0] }; // 30% closer than the first embed framing
}
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: EMBED });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = EMBED ? null : new THREE.Color('#efeae0');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.6;

const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.1, 200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 4;
controls.maxDistance = 26;
controls.minPolarAngle = 0.35;
controls.maxPolarAngle = 1.4;
controls.enabled = false;
if (EMBED) {
  // plain wheel scrolls the website; pinch and ctrl/⌘ + wheel zoom (the +/− buttons are hidden)
  canvas.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) e.stopImmediatePropagation(); }, { capture: true });
  const zoom = (f) => {
    const t = controls.target, d = camera.position.distanceTo(t);
    const nd = THREE.MathUtils.clamp(d * f, controls.minDistance, controls.maxDistance);
    flyTo({ pos: camera.position.clone().sub(t).setLength(nd).add(t), target: t.clone() }, 350);
  };
  document.getElementById('zoom-in').addEventListener('click', () => zoom(0.8));
  document.getElementById('zoom-out').addEventListener('click', () => zoom(1.25));
}

// narrow screens: pull the camera back so the whole kiosk fits
let kioskReady = false;   // set once the model and dressing are in the scene
const fit = () => Math.max(1, 1.25 / camera.aspect);
const V = (k) => {
  if (k === 'home' && EMBED && kioskReady) return fittedHome();
  const v = VIEWS[k], t = new THREE.Vector3(...v.target), p = new THREE.Vector3(...v.pos);
  return { pos: t.clone().add(p.sub(t).multiplyScalar(fit())), target: t };
};
// Embedded on the website the frame can be any shape, so the starting distance is solved
// for: keep the home viewing angle and back off just far enough that every point of the
// kiosk lands inside the frame with a small margin, whichever of width or height is tighter.
let fitPts = null;
function fittedHome() {
  if (!fitPts) {
    fitPts = [];
    const v = new THREE.Vector3();
    world.updateMatrixWorld(true);
    world.traverse((o) => {
      if (!o.isMesh || !o.visible || o.material?.blending === THREE.AdditiveBlending) return;
      const pos = o.geometry.attributes.position;
      if (!pos) return;
      const step = Math.max(1, Math.floor(pos.count / 1500));
      for (let i = 0; i < pos.count; i += step) fitPts.push(v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).clone());
    });
  }
  const box = new THREE.Box3().setFromPoints(fitPts), target = box.getCenter(new THREE.Vector3());
  const v = VIEWS.home, dir = new THREE.Vector3(...v.pos).sub(new THREE.Vector3(...v.target)).normalize();
  const cam = new THREE.PerspectiveCamera(camera.fov, innerWidth / innerHeight, 0.1, 200), p = new THREE.Vector3();
  const M = innerWidth / innerHeight > 1 ? 0.86 : 0.92;   // a little more air on wide frames
  const fits = (d) => {
    cam.position.copy(target).addScaledVector(dir, d); cam.lookAt(target); cam.updateMatrixWorld();
    return fitPts.every((q) => { p.copy(q).project(cam); return Math.abs(p.x) <= M && Math.abs(p.y) <= M; });
  };
  let hi = 60;
  // solve the distance, then re-centre on the kiosk's on-screen extent (the isometric angle
  // makes its 3D centre sit high in the frame) and solve again
  for (let pass = 0; pass < 3; pass++) {
    let lo = 2; hi = 60;
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
    fits(hi);
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
    for (const q of fitPts) { p.copy(q).project(cam); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const halfH = hi * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), halfW = halfH * cam.aspect;
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    target.addScaledVector(right, ((x0 + x1) / 2) * halfW).addScaledVector(up, ((y0 + y1) / 2) * halfH);
  }
  { let lo = 2; hi = 60; for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; } }
  controls.maxDistance = Math.max(controls.maxDistance, hi * 1.4);
  return { pos: target.clone().addScaledVector(dir, hi), target };
}
const home = V('home');
camera.position.copy(home.pos);
controls.target.copy(home.target);

scene.add(new THREE.HemisphereLight('#fff6e8', '#b9b2a6', 0.9));
const sun = new THREE.DirectionalLight('#fff1dc', 1.5);
sun.position.set(-6, 12, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = sun.shadow.camera.bottom = -7;
sun.shadow.camera.right = sun.shadow.camera.top = 7;
sun.shadow.bias = -0.0005;
scene.add(sun);

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(16, 64).rotateX(-Math.PI / 2),
  new THREE.ShadowMaterial({ opacity: 0.16 })
);
floor.receiveShadow = true;
scene.add(floor);

const world = new THREE.Group();
scene.add(world);
const hotspots = [];

/* ---------------- Loading ---------------- */
const manager = new THREE.LoadingManager();
const pctEl = document.getElementById('pct');
const barEl = document.getElementById('bar');
const startBtn = document.getElementById('start');
manager.onProgress = (_u, loaded, total) => {
  const p = Math.round((loaded / total) * 100);
  pctEl.textContent = p; barEl.style.width = p + '%';
};
manager.onLoad = () => {
  pctEl.textContent = 100; barEl.style.width = '100%'; startBtn.disabled = false;
  if (EMBED) setTimeout(() => startBtn.click(), 50);   // no START screen on the website
};

const texLoader = new THREE.TextureLoader(manager);
const loadTex = (url) => { const t = texLoader.load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const kit = pbrKit(THREE, texLoader);
// individual posters cut from the photo of the real wall: [file index, width, height] in source pixels
const POSTERS = [[82,132],[97,138],[104,141],[95,136],[106,139],[96,136],[89,129],[67,129],[87,143],[87,107],[94,137],[78,130],[96,130],[100,92],[88,130],null,[85,84],[94,83],[102,77],[106,77],[96,134],[90,90],[81,132],null,[84,126],[83,128],[98,136],[104,134],[92,124],[88,126],[90,135]]
  .map((wh, i) => wh && { tex: loadTex(`assets/posters/p${String(i).padStart(2, '0')}.jpg`), aspect: wh[0] / wh[1] })
  .filter(Boolean);
const graffitiTex = loadTex('assets/graffiti.png');
const stripTex = loadTex('assets/strip.jpg');
// black-on-transparent artwork → off-white canvas texture
function tinted(url, draw) {
  const tex = new THREE.CanvasTexture(document.createElement('canvas'));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  new THREE.ImageLoader(manager).load(url, (img) => {
    const cv = tex.image, g = cv.getContext('2d');
    draw(cv, g, img);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#f6f3ec';
    g.fillRect(0, 0, cv.width, cv.height);
    tex.dispose();            // the canvas changed size: drop any GPU copy made before the image arrived
    tex.needsUpdate = true;
  });
  return tex;
}
const boysTex = tinted('assets/bagel-boys.png', (cv, g, img) => { cv.width = img.width; cv.height = img.height; g.drawImage(img, 0, 0); });
const BOYS_ASPECT = 1665 / 1050;
// wordmark → white, stacked "TWO MEN / BAGEL HOUSE" on a canvas
// source is 1500×134; "TWO MEN" ends at x=591, "BAGEL HOUSE" starts at x=624
const WORD = { gap: 34, pad: 20, wA: 591, bStart: 624, aspect: (876 + 40) / (134 * 2 + 34 + 40) };
const wordTex = new THREE.CanvasTexture(document.createElement('canvas'));
wordTex.colorSpace = THREE.SRGBColorSpace;
new THREE.ImageLoader(manager).load('assets/wordmark.png', (img) => {
  const { gap, pad, wA, bStart } = WORD, H = img.height, wB = img.width - bStart;
  const cv = wordTex.image;
  cv.width = Math.max(wA, wB) + pad * 2; cv.height = H * 2 + gap + pad * 2;
  const g = cv.getContext('2d');
  g.drawImage(img, 0, 0, wA, H, pad, pad, wA, H);                 // TWO MEN
  g.drawImage(img, bStart, 0, wB, H, pad, pad + H + gap, wB, H);     // BAGEL HOUSE
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#f6f3ec';
  g.fillRect(0, 0, cv.width, cv.height);
  wordTex.dispose();
  wordTex.needsUpdate = true;
});
stripTex.wrapS = THREE.RepeatWrapping;

let model;
const gltfLoader = new GLTFLoader(manager);
gltfLoader.setMeshoptDecoder(MeshoptDecoder);
gltfLoader.load('assets/kiosk.glb', (gltf) => {
  model = gltf.scene;
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; kit.project(o.material, 'concrete', 1.6, { depth: 1, tint: 0.85 }); } });
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  model.scale.setScalar(P.modelWidth / Math.max(size.x, size.z));
  box.setFromObject(model);
  const c = box.getCenter(new THREE.Vector3());
  model.position.set(-c.x, -box.min.y, -c.z);
  world.add(model);
  buildDressing();
  kioskReady = true;
});

/* ---------------- Paths traced off the model ---------------- */
const _ray = new THREE.Raycaster();
function hitXZ(origin, dir) {
  _ray.set(origin, dir);
  const h = _ray.intersectObject(model, true)[0];
  return h ? new THREE.Vector2(h.point.x, h.point.z) : null;
}
function tracePath({ y, front, corner, right }) {
  const pts = [], step = 0.05;
  for (let x = front[0]; x <= front[1]; x += step) pts.push(hitXZ(new THREE.Vector3(x, y, 8), new THREE.Vector3(0, 0, -1)));
  const c = new THREE.Vector2(...corner.c);
  for (let a = corner.from; a >= corner.to; a -= 4) {
    const d = new THREE.Vector3(Math.cos(a * Math.PI / 180), 0, Math.sin(a * Math.PI / 180));
    pts.push(hitXZ(new THREE.Vector3(c.x, y, c.y).addScaledVector(d, 8), d.clone().negate()));
  }
  for (let z = right[0]; z >= right[1]; z -= step) pts.push(hitXZ(new THREE.Vector3(8, y, z), new THREE.Vector3(-1, 0, 0)));
  let P2 = pts.filter(Boolean);
  // drop points that double back, then smooth lightly
  P2 = P2.filter((p, i) => i === 0 || p.distanceTo(P2[i - 1]) > 0.01);
  for (let pass = 0; pass < 2; pass++)
    P2 = P2.map((p, i) => (i === 0 || i === P2.length - 1 ? p : p.clone().add(P2[i - 1]).add(P2[i + 1]).multiplyScalar(1 / 3)));
  return polyPath(P2);
}
function polyPath(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  // outward normal = tangent rotated so it points away from the kiosk (+x/+z side)
  const nrm = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const d = b.clone().sub(a).normalize();
    return new THREE.Vector2(-d.y, d.x);
  });
  const len = cum[cum.length - 1];
  return {
    len,
    at(s) {
      // beyond either end, carry on straight along the end tangent
      if (s <= 0) return { p: pts[0].clone().addScaledVector(pts[0].clone().sub(pts[1]).normalize(), -s), n: nrm[0].clone() };
      if (s >= len) { const L = pts.length - 1; return { p: pts[L].clone().addScaledVector(pts[L].clone().sub(pts[L - 1]).normalize(), s - len), n: nrm[L].clone() }; }
      let i = 1; while (cum[i] < s) i++;
      const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1]);
      return { p: pts[i - 1].clone().lerp(pts[i], t), n: nrm[i - 1].clone().lerp(nrm[i], t).normalize() };
    },
  };
}

// A plane bent along a path: spans path distance [s0,s1] and height [y0,y1].
// `tilt` rotates it in its own plane (radians) for a slightly crooked paste-up.
function bentPlane(path, s0, s1, y0, y1, out, segs = 24, tilt = 0) {
  const g = new THREE.PlaneGeometry(1, 1, segs, 1);
  const pos = g.attributes.position;
  const sm = (s0 + s1) / 2, ym = (y0 + y1) / 2, w = s1 - s0, h = y1 - y0;
  const cs = Math.cos(tilt), sn = Math.sin(tilt);
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i) * w, ly = pos.getY(i) * h;
    const s = sm + lx * cs - ly * sn, y = ym + lx * sn + ly * cs;
    const { p, n } = path.at(s);
    pos.setXYZ(i, p.x + n.x * out, y, p.y + n.y * out);
  }
  g.computeVertexNormals();
  return g;
}

/* ---------------- LED menu ---------------- */
let screen = null;
const ledMat = new THREE.ShaderMaterial({
  uniforms: { map: { value: null }, time: { value: 0 }, grid: { value: new THREE.Vector2(2400, 640) }, hover: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `
    uniform sampler2D map; uniform float time; uniform vec2 grid; uniform float hover; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(map, vUv).rgb;
      // faint sub-pixel grid + gentle refresh band, like a real panel up close
      vec2 f = abs(fract(vUv * grid * 0.5) - 0.5);
      float px = 0.9 + 0.1 * smoothstep(0.5, 0.3, max(f.x, f.y));
      float band = 0.985 + 0.015 * sin(vUv.y * 40.0 + time * 2.0);
      vec3 col = c * px * band * (1.06 + 0.12 * hover);
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
  toneMapped: false,
});

function buildDressing() {
  // LED screen + bezel
  model.updateMatrixWorld(true);
  const lp = tracePath(P.ledTrace);
  const L = { ...P.led };
  // run the screen on past the traced end until it meets the right pillar's inner face
  { let e = 0; while (e < 0.6 && lp.at(lp.len + e).p.y > P.led.pillarZ + 0.005) e += 0.005; L.ext = e; }
  const bezel = new THREE.Mesh(
    bentPlane(lp, -0.03, lp.len + L.ext + 0.005, L.y0 - 0.04, L.y1 + 0.04, L.out - 0.01, 48),
    new THREE.MeshStandardMaterial({ color: '#0c0c0c', roughness: 0.4 })
  );
  screen = createMenuScreen(THREE, (lp.len + L.ext) / (L.y1 - L.y0));
  ledMat.uniforms.map.value = screen.texture;
  ledMat.uniforms.grid.value.set(...screen.size);
  const led = new THREE.Mesh(bentPlane(lp, 0, lp.len + L.ext, L.y0, L.y1, L.out, 96), ledMat);
  led.name = 'menu';
  const glow = new THREE.PointLight('#ffeec2', 3, 3.5, 2);
  const g = lp.at(lp.len * 0.45);
  glow.position.set(g.p.x + g.n.x * 0.6, (L.y0 + L.y1) / 2 - 0.4, g.p.y + g.n.y * 0.6);
  // soft halo spilling past the screen edge
  const m = 0.22, total = lp.len + L.ext + m * 2, tall = L.y1 - L.y0 + m * 2;
  const halo = new THREE.Mesh(
    bentPlane(lp, -m, lp.len + L.ext + m, L.y0 - m, L.y1 + m, L.out + 0.004, 96),
    new THREE.ShaderMaterial({
      uniforms: { size: { value: new THREE.Vector2(total, tall) }, m: { value: m }, strength: { value: 0.55 }, color: { value: new THREE.Color('#fff1d0') } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `
        uniform vec2 size; uniform float m; uniform float strength; uniform vec3 color; varying vec2 vUv;
        void main(){
          vec2 p = vUv * size;                       // position in metres across the halo
          vec2 d = max(vec2(m) - p, p - (size - vec2(m)));
          float dist = length(max(d, 0.0));
          if (dist <= 0.0) discard;                  // the screen itself stays crisp
          float a = strength * exp(-dist * 22.0);
          gl_FragColor = vec4(color * a, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    })
  );
  halo.renderOrder = 2;
  glow.intensity = 4;
  // the right pillar's inner face still carries the old menu print: cap it in black
  const cap = new THREE.Mesh(new THREE.PlaneGeometry(0.4, L.y1 - L.y0 + 0.12), new THREE.MeshStandardMaterial({ color: '#0c0c0c', roughness: 0.5 }));
  cap.position.set(1.0, (L.y0 + L.y1) / 2, -1.578);
  world.add(bezel, led, glow, halo, cap);
  addHotspot(led, 'menu', 'G.O.A.T menu');

  // Poster wall
  const wall = buildPosterWall();
  world.add(wall);

  const board = buildSignboard();
  world.add(board);
  addHotspot(board, 'about', 'Two Men Bagel House');
  addHotspot(hitBox(P.till), 'order', 'Order here');

  // swap the model's blurry props for sharp modelled ones
  // counter-top outline: outer edge traced just under the lip, inner edge from the height map
  const outer = tracePath({ ...P.counter, y: 2.04, front: [-1.74, 0.5] });
  const pts = [];
  for (let s = 0; s <= outer.len; s += 0.03) {
    const { p, n } = outer.at(s);
    if (p.y < -0.72) break;
    pts.push([p.x - n.x * 0.004, p.y - n.y * 0.004]);
  }
  const counterOutline = [...pts, [1.0, -0.72], [0.72, -0.72], [0.72, 1.22], [-1.74, 1.22]];
  world.add(buildGraffiti(), buildLightbox(), buildHoopCorner());
  cutModel(THREE, model);
  world.add(buildInterior(THREE, { boysUrl: 'assets/bagel-boys.png', wordUrl: 'assets/wordmark.png', counterOutline, kit }));
  kit.fit(world);
}

/* ---------------- Signboard ---------------- */
function buildSignboard() {
  const S = P.signboard;
  const a = new THREE.Vector2(S.x0, S.z0), b = new THREE.Vector2(S.x1, S.z1);
  const d = b.clone().sub(a), len = d.length(); d.normalize();
  const n = new THREE.Vector2(-d.y, d.x);   // outward
  const h = S.y1 - S.y0;
  const group = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(len, h, S.depth),
    kit.pbr('powder', 3.3, { bare: true, color: '#0d0d0d', roughness: 0.65 })
  );
  box.castShadow = box.receiveShadow = true;
  group.add(box);
  // lockup: Bagel Boys + stacked wordmark, centred on the board
  const bh = h * 0.68, bw = bh * BOYS_ASPECT;
  const wh = h * 0.47, ww = wh * WORD.aspect;
  const space = h * 0.12, total = bw + space + ww;
  const left = -total / 2, z = S.depth / 2 + 0.002;
  const mat = (map) => new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false });
  const boys = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), mat(boysTex));
  boys.position.set(left + bw / 2, -h * 0.02, z);
  const word = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), mat(wordTex));
  word.position.set(left + bw + space + ww / 2, 0, z);
  group.add(boys, word);
  const mid = a.clone().add(b).multiplyScalar(0.5).addScaledVector(n, S.out - S.depth / 2);
  group.position.set(mid.x, (S.y0 + S.y1) / 2, mid.y);
  group.rotation.y = Math.atan2(n.x, n.y);  // local +z → outward normal
  return group;
}

function hitBox({ pos, size }) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ visible: false }));
  m.position.set(...pos);
  world.add(m);
  return m;
}

/* ---------------- Poster wall ---------------- */
// The photo of the real wall is cut into sheets; each sheet is pasted on
// separately: slightly crooked, overlapping, bent round the corner.
function rand(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function buildPosterWall() {
  const path = tracePath(P.counter);
  const { y0, y1, out } = P.posters;
  const group = new THREE.Group();
  group.name = 'wall';
  const r = rand(11), r2 = rand(12);
  const ROWS = 3, rowH = (y1 - y0) / ROWS;
  let layer = 0, bag = [];
  const next = () => { if (!bag.length) bag = POSTERS.slice().sort(() => r() - 0.5); return bag.pop(); };

  for (let row = 0; row < ROWS; row++) {
    let s = -0.03 + r() * 0.12;
    while (s < path.len) {
      const p = next();
      const h = rowH * (1.02 + r() * 0.1);
      const w = h * p.aspect;                     // keep each poster's real proportions
      const yc = y0 + rowH * (row + 0.5) + (r() - 0.5) * 0.04;
      const yA = Math.max(y0 - 0.01, yc - h / 2), yB = Math.min(y1, yc + h / 2);
      const tone = 0.93 + r() * 0.07;             // paper ages unevenly
      const m = new THREE.Mesh(
        bentPlane(path, s, Math.min(path.len + 0.02, s + w), yA, yB, out + (layer++ % 6) * 0.0012, 12, (r() - 0.5) * 0.045),
        new THREE.MeshStandardMaterial({ map: p.tex, color: new THREE.Color(tone, tone, tone * 0.97), ...kit.relief('paper', [w * 1.5, h * 1.5], 1, [r2(), r2()]) })
      );
      // crop the texture if the sheet was clipped by the counter edge
      const vis = (Math.min(path.len + 0.02, s + w) - s) / w;
      if (vis < 1) { m.material.map = p.tex.clone(); m.material.map.repeat.x = vis; }
      m.receiveShadow = true;
      group.add(m);
      s += w * (0.9 + r() * 0.07);                // small overlaps
    }
  }

  // LONG LIVE TMBH strip (tile = two repeats of the phrase)
  const strip = new THREE.Mesh(
    bentPlane(path, -0.02, path.len + 0.02, P.strip.y0, P.strip.y1, out + 0.01, 64),
    new THREE.MeshStandardMaterial({ map: stripTex, ...kit.relief('paper', [path.len, 0.4], 0.7), roughness: 0.8 })
  );
  stripTex.repeat.set((path.len + 0.04) / ((P.strip.y1 - P.strip.y0) * 1780 / 152), 1);
  group.add(strip);
  return group;
}

/* ---------------- Graffiti on the outside back wall ---------------- */
function buildGraffiti() {
  const G = P.graffiti;
  _ray.set(new THREE.Vector3(G.x, G.y, -8), new THREE.Vector3(0, 0, 1));
  const hit = _ray.intersectObject(model, true)[0];
  const z = hit ? hit.point.z - 0.006 : -1.83;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(G.w, G.w * 840 / 810),
    new THREE.MeshStandardMaterial({ map: graffitiTex, transparent: true, alphaTest: 0.04, ...kit.relief('concrete', [G.w / 1.6, G.w * 840 / 810 / 1.6]), polygonOffset: true, polygonOffsetFactor: -4 })
  );
  m.position.set(G.x, G.y, z);
  m.rotation.y = Math.PI;      // face -z (outward)
  m.receiveShadow = true;
  return m;
}


/* ---------------- Lightbox sign above the graffiti ---------------- */
function wallZ(x, y) {           // outside back wall depth at (x, y)
  _ray.set(new THREE.Vector3(x, y, -8), new THREE.Vector3(0, 0, 1));
  const h = _ray.intersectObject(model, true)[0];
  return h ? h.point.z : -1.8;
}
function wallX(z, y) {           // outside left wall at (z, y)
  _ray.set(new THREE.Vector3(-8, y, z), new THREE.Vector3(1, 0, 0));
  const h = _ray.intersectObject(model, true)[0];
  return h ? h.point.x : -1.94;
}
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const paint = () => { draw(c.getContext('2d'), w, h); t.needsUpdate = true; };
  paint(); document.fonts?.ready.then(paint);
  return t;
}
function buildLightbox() {
  const B = P.lightbox, d = 0.09;
  const tex = canvasTexture(1360, 400, (g, w, h) => {
    g.fillStyle = '#fbfbf7'; g.fillRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#d8262c'; g.font = '150px "Anton", Impact, sans-serif';
    g.save(); g.translate(w / 2, 170); g.scale(1, 1.08); g.fillText('TWO MEN BAGEL HOUSE', 0, 0); g.restore();
    g.fillStyle = '#151515'; g.font = '82px "Anton", Impact, sans-serif';
    g.fillText('HAND ROLLED BAGELS', w / 2, 272); g.fillText('COFFEE AND HUMANITY', w / 2, 362);
  });
  const z = wallZ(B.x, B.y);
  const g = new THREE.Group();
  const frame = kit.pbr('powder', 3.3, { bare: true, color: '#111', roughness: 0.5 });
  const face = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.3 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(B.w + 0.06, B.h + 0.06, d), frame);
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(B.w, B.h), face);
  panel.position.z = d / 2 + 0.002;
  g.add(box, panel);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.position.set(B.x, B.y, z - d / 2 - 0.005);
  g.rotation.y = Math.PI;
  return g;
}

/* ---------------- Basketball hoop over the trash bin (outside left wall) ---------------- */
function buildHoopCorner() {
  const H = P.hoop, g = new THREE.Group();
  const wx = wallX(H.z, H.y);
  // local frame: +z points away from the wall (world −x), so build facing +z and rotate
  const white = kit.pbr('powder', 3.3, { bare: true, color: '#f2f2ee', roughness: 0.6 });
  const black = kit.pbr('powder', 3.3, { bare: true, color: '#141414', roughness: 0.6 });
  const bw = 1.0, bh = 0.66;
  // clear acrylic backboard with a white frame and black corner caps
  const glass = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.015),
    new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 0.9, roughness: 0.05, thickness: 0.02, transparent: true, opacity: 0.25 }));
  glass.position.set(0, H.y, 0.09); g.add(glass);
  const bar = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03), white); m.position.set(x, y, 0.09); g.add(m); };
  bar(bw, 0.035, 0, H.y + bh / 2); bar(bw, 0.035, 0, H.y - bh / 2); bar(0.035, bh, -bw / 2, H.y); bar(0.035, bh, bw / 2, H.y);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), black); c.position.set(sx * bw / 2, H.y + sy * bh / 2, 0.09); g.add(c); }
  // mounting arms back to the wall
  for (const sx of [-0.3, 0.3]) { const a = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.09), black); a.position.set(sx, H.y + 0.1, 0.045); g.add(a); }
  // shooter's square holding the TRASH BIN HERE note
  const note = canvasTexture(256, 220, (c, w, h) => {
    c.fillStyle = '#fafaf7'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#1a1a1a'; c.textAlign = 'center'; c.font = '34px "Permanent Marker", cursive';
    c.fillText('TRASH BIN', w / 2, 70); c.fillText('HERE', w / 2, 112);
    c.strokeStyle = '#1a1a1a'; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(w / 2, 135); c.lineTo(w / 2, 195); c.moveTo(w / 2 - 18, 175); c.lineTo(w / 2, 197); c.lineTo(w / 2 + 18, 175); c.stroke();
  });
  const sq = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.27, 0.012), white); sq.position.set(0, H.y - 0.07, 0.1); g.add(sq);
  const noteM = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.2), new THREE.MeshStandardMaterial({ map: note, roughness: 0.8 }));
  noteM.position.set(0, H.y - 0.07, 0.107); g.add(noteM);
  // orange rim + bracket
  const orange = new THREE.MeshStandardMaterial({ color: '#e8611a', roughness: 0.35, metalness: 0.4 });
  const R = 0.2, rimY = H.y - bh / 2 + 0.06, rimZ = 0.1 + R + 0.04;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.011, 10, 48), orange); rim.rotation.x = Math.PI / 2; rim.position.set(0, rimY, rimZ); g.add(rim);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.012), orange); plate.position.set(0, rimY - 0.03, 0.105); g.add(plate);
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.06), orange); brace.position.set(0, rimY - 0.005, 0.13); g.add(brace);
  // net: red/white/blue cord in a diamond weave, tapering down
  const netTex = canvasTexture(512, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.lineWidth = 5;
    const cols = 12, rows = 4;
    for (let i = 0; i <= cols * 2; i++) for (let j = 0; j < rows; j++) {
      c.strokeStyle = j < 2 ? '#f4f4f0' : j === 2 ? '#d32b2b' : '#2747b5';
      const x = (i * w) / (cols * 2), y0 = (j * h) / rows, y1 = ((j + 1) * h) / rows, dx = w / (cols * 2);
      c.beginPath(); c.moveTo(x, y0); c.lineTo(x + dx, y1); c.moveTo(x + dx, y0); c.lineTo(x, y1); c.stroke();
    }
  });
  netTex.wrapS = THREE.RepeatWrapping;
  const net = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.97, R * 0.58, 0.36, 36, 1, true),
    new THREE.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9 }));
  net.position.set(0, rimY - 0.18, rimZ); g.add(net);
  // "IF YOU CAN'T SLAM…" sign under the hoop
  const slamTex = canvasTexture(1024, 300, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const rr = (x, y, ww, hh, r0) => { c.beginPath(); c.roundRect(x, y, ww, hh, r0); };
    rr(6, 30, w - 12, h - 36, 34); c.fillStyle = '#f4f1ea'; c.fill();
    rr(16, 40, w - 32, h - 56, 26); c.fillStyle = '#d8262c'; c.fill();
    // starburst + basketball in the middle
    const cx = w / 2, cy = h / 2 + 8;
    c.beginPath();
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, R = i % 2 ? 78 : 128; c.lineTo(cx + Math.cos(a) * R * 1.05, cy + Math.sin(a) * R); }
    c.closePath(); c.fillStyle = '#f7d21c'; c.fill(); c.lineWidth = 5; c.strokeStyle = '#151515'; c.stroke();
    c.beginPath(); c.arc(cx, cy - 6, 52, 0, Math.PI * 2); c.fillStyle = '#e8611a'; c.fill(); c.lineWidth = 5; c.stroke();
    c.beginPath(); c.moveTo(cx - 52, cy - 6); c.lineTo(cx + 52, cy - 6); c.moveTo(cx, cy - 58); c.lineTo(cx, cy + 46);
    c.moveTo(cx - 34, cy - 46); c.quadraticCurveTo(cx - 12, cy - 6, cx - 34, cy + 34); c.moveTo(cx + 34, cy - 46); c.quadraticCurveTo(cx + 12, cy - 6, cx + 34, cy + 34); c.stroke();
    c.fillStyle = '#fbfbf7'; c.font = 'italic 50px "Permanent Marker", cursive'; c.textAlign = 'left';
    c.fillText('"IF YOU CAN\u2019T', 44, 118); c.fillText('SLAM WITH', 44, 178); c.fillText('THE BEST,', 44, 238);
    c.textAlign = 'right';
    c.fillText('THEN JAM', w - 44, 118); c.fillText('WITH THE', w - 44, 178); c.fillText('REST."', w - 130, 238);
    c.font = '18px "Archivo Black", sans-serif'; c.fillText('CHARLES', w - 40, 222); c.fillText('BARKLEY', w - 40, 244);
  });
  const slam = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9 * 300 / 1024),
    new THREE.MeshStandardMaterial({ map: slamTex, transparent: true, alphaTest: 0.1, roughness: 0.5, side: THREE.DoubleSide }));
  slam.position.set(0, 1.78, 0.012); g.add(slam);
  // trash cabinet on the ground below: grey shell, dark counter with a chute, sign on the door
  const bin = new THREE.Group();
  const shell = kit.pbr('powder', 3.3, { bare: true, color: '#5d5e60', roughness: 0.7 });
  const top = kit.pbr('brushed', 1.3, { color: '#b8bdc2', envMapIntensity: 1.3, depth: 0.7 });
  const bwid = 0.72, bdep = 0.5, bht = 0.98;
  const body = new THREE.Mesh(new THREE.BoxGeometry(bwid, bht, bdep), shell); body.position.y = bht / 2; bin.add(body);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(bwid + 0.03, 0.03, bdep + 0.03), top); lid.position.y = bht + 0.015; bin.add(lid);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.13, 32), new THREE.MeshStandardMaterial({ color: '#050505' }));
  hole.rotation.x = -Math.PI / 2; hole.position.y = bht + 0.031; bin.add(hole);
  const signTex = canvasTexture(400, 300, (c, w, h) => {
    c.fillStyle = '#fbfbf8'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#d8262c'; c.font = '70px "Permanent Marker", cursive'; c.textAlign = 'center';
    c.save(); c.translate(w / 2, 120); c.rotate(-0.1); c.fillText('Our', 30, 0); c.fillText('Beautiful', 0, 80); c.restore();
    c.fillStyle = '#c98a45'; c.beginPath(); c.ellipse(w / 2, h + 10, 70, 40, 0, Math.PI, 0); c.fill();
  });
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.32), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 }));
  door.position.set(0, 0.3, bdep / 2 + 0.002); bin.add(door);
  // little spray bottle + soap pump on the counter
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.16, 16), new THREE.MeshStandardMaterial({ color: '#f0f0f0', roughness: 0.4 }));
  bottle.position.set(0.26, bht + 0.11, -0.12); bin.add(bottle);
  const spray = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.2, 16), new THREE.MeshStandardMaterial({ color: '#dfe7ef', roughness: 0.2, transparent: true, opacity: 0.8 }));
  spray.position.set(0.17, bht + 0.13, -0.15); bin.add(spray);
  bin.position.set(0, 0, 0.075 + bdep / 2); // backed up against the plinth
  g.add(bin);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(wx - 0.004, 0, H.z);
  g.rotation.y = -Math.PI / 2;   // local +z → world −x
  g.name = 'hoop';
  return g;
}

/* ---------------- Interaction ---------------- */
function addHotspot(obj, key, label) { obj.userData.hot = { key, label }; hotspots.push(obj); }

let tween = null;
// slide the framing so the focused object sits beside the open panel, not under it
const shift = { x: 0, y: 0, tx: 0, ty: 0 };
function panelShift(on) {
  const mobile = innerWidth <= 640;
  const pw = (current && document.getElementById('panel-' + current)?.offsetWidth) || Math.min(420, innerWidth * 0.92);
  shift.tx = on && !mobile ? pw / 2 : 0;
  shift.ty = on && mobile ? innerHeight * 0.27 : 0;
}
function flyTo(v, ms = 1400) {
  tween = { fromP: camera.position.clone(), fromT: controls.target.clone(), toP: v.pos.clone(), toT: v.target.clone(), t0: performance.now(), ms };
}
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const panels = document.querySelectorAll('.panel');
const navBtns = document.querySelectorAll('#hud nav button');
let current = null;
// embedded in the website: the menu panel shows the outlet's real menu page in a frame
if (EMBED) {
  const pm = document.getElementById('panel-menu');
  pm.classList.add('framed');
  pm.innerHTML = '<button class="close" aria-label="Back">←  Back</button><iframe title="Two Men Bagel House Punggol menu" loading="lazy"></iframe>';
}
const MENU_PAGE = EMBED ? new URL('../../outlets/punggol/menu/', location.href).href : null;
function open(key) {
  if (MENU_PAGE && key === 'menu') { const f = document.querySelector('#panel-menu iframe'); if (!f.src) f.src = MENU_PAGE; }
  current = key;
  panels.forEach((p) => p.classList.toggle('open', p.id === 'panel-' + key));
  navBtns.forEach((b) => b.classList.toggle('on', b.dataset.go === key));
  document.body.classList.add('focused');
  tip.classList.remove('on'); hovered = null;
  panelShift(true);
  flyTo(V(key));
}
function close() {
  current = null;
  panels.forEach((p) => p.classList.remove('open'));
  navBtns.forEach((b) => b.classList.remove('on'));
  document.body.classList.remove('focused');
  panelShift(false);
  flyTo(V('home'));
}
navBtns.forEach((b) => b.addEventListener('click', () => {
  if (!controls.enabled) return;
  current === b.dataset.go ? close() : open(b.dataset.go);
}));
document.querySelectorAll('.panel .close').forEach((b) => b.addEventListener('click', close));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && current) close(); });

const ray = new THREE.Raycaster();
const mouse = new THREE.Vector2();
const tip = document.getElementById('tip');
let hovered = null, downAt = null;
function pick(e) {
  mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects(hotspots, true)[0];
  if (!hit) return null;
  let o = hit.object; while (o && !o.userData.hot) o = o.parent;
  return o;
}
canvas.addEventListener('pointermove', (e) => {
  if (!controls.enabled) return;
  const h = pick(e);
  hovered = h;
  canvas.style.cursor = h ? 'pointer' : 'grab';
  tip.classList.toggle('on', !!h);
  if (h) { tip.textContent = h.userData.hot.label; tip.style.left = e.clientX + 'px'; tip.style.top = e.clientY + 'px'; }
});
canvas.addEventListener('pointerleave', () => { tip.classList.remove('on'); hovered = null; });
canvas.addEventListener('pointerdown', (e) => (downAt = [e.clientX, e.clientY]));
canvas.addEventListener('pointerup', (e) => {
  if (!controls.enabled || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
  const h = pick(e);
  if (h) open(h.userData.hot.key);
});

/* ---------------- Start ---------------- */
startBtn.addEventListener('click', () => {
  document.getElementById('loader').classList.add('gone');
  controls.enabled = true;
  const h = V('home');
  camera.position.copy(h.pos).add(new THREE.Vector3(8, 6, -10));   // intro swoop
  flyTo(h, 2200);
});

/* ---------------- Loop ---------------- */
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const t = clock.getElapsedTime();
  ledMat.uniforms.time.value = t;
  const dt = Math.min(0.1, t - (renderer._lt ?? t)); renderer._lt = t;
  screen?.tick(dt);
  ledMat.uniforms.hover.value += ((hovered && hovered.name === 'menu' ? 1 : 0) - ledMat.uniforms.hover.value) * 0.1;
  if (tween) {
    const k = Math.min(1, (performance.now() - tween.t0) / tween.ms), e = ease(k);
    camera.position.lerpVectors(tween.fromP, tween.toP, e);
    controls.target.lerpVectors(tween.fromT, tween.toT, e);
    if (k === 1) tween = null;
  }
  shift.x += (shift.tx - shift.x) * 0.08;
  shift.y += (shift.ty - shift.y) * 0.08;
  if (Math.abs(shift.x) > 0.5 || Math.abs(shift.y) > 0.5) camera.setViewOffset(innerWidth, innerHeight, shift.x, shift.y, innerWidth, innerHeight);
  else if (camera.view && camera.view.enabled) camera.clearViewOffset();
  controls.update();
  renderer.render(scene, camera);
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  panelShift(!!current);
  // embedded and still on the starting view: refit to the new frame shape
  if (EMBED && kioskReady && !current && !touched && !tween) { const h = V('home'); camera.position.copy(h.pos); controls.target.copy(h.target); }
});
let touched = false;
controls.addEventListener('start', () => { touched = true; });

// side panel: full G.O.A.T list with prices, from the same data as the screen
if (!EMBED) document.querySelector('#panel-menu .cols').innerHTML = MENU.goat
  .map((it) => `<li><span>${it.name}</span><b>${it.price}</b></li>`).join('');

window.__k = { get screen() { return screen; }, THREE, renderer, scene, camera, controls, world, P, V, flyTo, get model() { return model; } };
