/* Interior props, modelled in code so they stay sharp up close.
 * The generated model's own (blurry) props are cut out first: see cutModel(). */

// Boxes (world space, after normalising the model) whose triangles are removed.
// Walls (x=-1.76, z=-1.57), counter tops (y=2.10), the bench (1.52) and floor (0.67) stay.
export const CUTS = [
  { min: [-1.74, 2.115, -1.55], max: [1.12, 3.05, 1.58] },   // everything standing on the counters
  { min: [-1.74, 1.53, -1.55], max: [-1.0, 2.115, 1.2] },    // left ledge + bottles on the left bench
  { min: [-1.74, 0.69, -1.55], max: [-1.0, 1.53, -0.74] },   // clutter in the back-left corner
  { min: [1.0, 3.0, -1.46], max: [1.32, 4.02, -1.28] },      // end of the old menu board, behind the LED
];

export function cutModel(THREE, model, boxes = CUTS) {
  const B = boxes.map((b) => new THREE.Box3(new THREE.Vector3(...b.min), new THREE.Vector3(...b.max)));
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], c = new THREE.Vector3();
  let removed = 0;
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry, pos = g.attributes.position;
    const idx = g.index ? g.index.array : null;
    const triCount = idx ? idx.length / 3 : pos.count / 3;
    const keep = [];
    for (let t = 0; t < triCount; t++) {
      const ids = idx ? [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2];
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, ids[k]).applyMatrix4(o.matrixWorld);
      c.copy(v[0]).add(v[1]).add(v[2]).multiplyScalar(1 / 3);
      if (B.some((b) => b.containsPoint(c))) { removed++; continue; }
      keep.push(...ids);
    }
    g.setIndex(keep);
    g.computeBoundingSphere();
  });
  return removed;
}

/* ---------------- helpers ---------------- */
const FLAVOURS = [
  { c: '#c98a45', seeds: null },        // plain
  { c: '#b9773a', seeds: '#f1e3c2' },   // sesame
  { c: '#a8692f', seeds: '#2a1d14' },   // all-sorts
  { c: '#c48a4a', seeds: '#efe0b8' },   // onion & garlic
  { c: '#c27f3a', seeds: '#e9a43a' },   // cheddar & jalapeño
  { c: '#9b5e2c', seeds: '#3a2a20' },   // blueberry
];
export function bagelFactory(THREE, r) {
  const geo = new THREE.TorusGeometry(0.058, 0.03, 20, 40);
  // puff the torus so it reads as bread, not a ring
  { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setZ(i, z * (z > 0 ? 1.15 : 0.7)); } geo.computeVertexNormals(); }
  const seedGeo = new THREE.SphereGeometry(0.004, 6, 4); seedGeo.scale(1, 0.5, 1.8);
  const crust = FLAVOURS.map((f) => new THREE.MeshStandardMaterial({ color: f.c, roughness: 0.55 }));
  const seedMat = FLAVOURS.map((f) => f.seeds && new THREE.MeshStandardMaterial({ color: f.seeds, roughness: 0.6 }));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  // returns a bagel lying flat (hole pointing up), sitting on y = 0
  return (fi) => {
    const f = FLAVOURS[fi % FLAVOURS.length];
    const inner = new THREE.Group();
    inner.add(new THREE.Mesh(geo, crust[fi % FLAVOURS.length]));
    if (f.seeds) {
      const inst = new THREE.InstancedMesh(seedGeo, seedMat[fi % FLAVOURS.length], 60);
      for (let s = 0; s < 60; s++) {
        const a = r() * Math.PI * 2, t = (r() - 0.5) * 1.6;
        const R = 0.058 + Math.cos(t) * 0.03, pz = Math.sin(t) * 0.03 * 1.15;
        e.set(0, 0, r() * Math.PI); q.setFromEuler(e);
        inst.setMatrixAt(s, m4.compose(v.set(Math.cos(a) * R, Math.sin(a) * R, Math.max(0.004, pz + 0.002)), q, one));
      }
      inner.add(inst);
    }
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.021;
    inner.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    const b = new THREE.Group(); b.add(inner);
    b.rotation.y = r() * Math.PI * 2;
    return b;
  };
}
function loadImg(url, cb) { const i = new Image(); i.onload = () => cb(i); i.src = url; }

export function canvasTex(THREE, w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
export function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export function buildInterior(THREE, { boysUrl, wordUrl, counterOutline } = {}) {
  const G = new THREE.Group();
  G.name = 'interior';
  const r = rng(5);
  const bagel = bagelFactory(THREE, r);
  const add = (m, x, y, z) => { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; G.add(m); return m; };

  /* materials */
  const M = {
    steel: new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 1, roughness: 0.28 }),
    brushed: new THREE.MeshStandardMaterial({ color: '#a9adb2', metalness: 0.9, roughness: 0.42 }),
    black: new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.45, metalness: 0.2 }),
    matte: new THREE.MeshStandardMaterial({ color: '#1d1d1d', roughness: 0.8 }),
    wood: new THREE.MeshStandardMaterial({ color: '#b98a5a', roughness: 0.62 }),
    oak: new THREE.MeshStandardMaterial({ color: '#d2ab7c', roughness: 0.55 }),
    white: new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.5 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.9 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: 0.04, transmission: 1, thickness: 0.02, ior: 1.5, transparent: true }),
    screen: (map) => new THREE.MeshBasicMaterial({ map, toneMapped: false }),
  };

  /* ---------- walls: painted brick ---------- */
  const brick = canvasTex(THREE, 1024, 1024, (g, w, h) => {
    g.fillStyle = '#b9b6b0'; g.fillRect(0, 0, w, h);                // mortar
    const bh = 32, bwid = 96, rr = rng(9);
    for (let row = 0; row * bh < h; row++) {
      for (let col = -1; col * bwid < w; col++) {
        const x = col * bwid + (row % 2) * bwid / 2, y = row * bh;
        const v = 200 + Math.floor(rr() * 26);
        g.fillStyle = `rgb(${v},${v - 3},${v - 8})`;
        g.fillRect(x + 3, y + 3, bwid - 6, bh - 6);
        g.fillStyle = 'rgba(0,0,0,0.05)';
        for (let k = 0; k < 6; k++) g.fillRect(x + 3 + rr() * (bwid - 10), y + 3 + rr() * (bh - 10), 3 + rr() * 5, 2);
      }
    }
  });
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping;
  const wallMat = (w, h) => { const t = brick.clone(); t.repeat.set(w / 1.1, h / 1.1); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 }); };
  const yb = 0.67, yt = 3.99, wh = yt - yb;   // full height, so none of the old print shows above
  const backW = 1.15 + 1.76;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(backW, wh), wallMat(backW, wh));
  add(back, (-1.76 + 1.15) / 2, (yb + yt) / 2, -1.535).receiveShadow = false;
  const leftW = 1.5 + 1.57;
  const left = new THREE.Mesh(new THREE.PlaneGeometry(leftW, wh), wallMat(leftW, wh));
  left.rotation.y = Math.PI / 2;
  add(left, -1.722, (yb + yt) / 2, (-1.57 + 1.5) / 2).receiveShadow = false;

  /* ---------- fresh oak counter top, fitted to the traced outline ---------- */
  if (counterOutline && counterOutline.length > 2) {
    const grain = canvasTex(THREE, 1024, 256, (g, w, h) => {
      const rr = rng(21);
      g.fillStyle = '#c89a68'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 140; i++) {
        const y = rr() * h, a = 0.04 + rr() * 0.08;
        g.strokeStyle = rr() > 0.5 ? `rgba(90,55,25,${a})` : `rgba(255,235,200,${a})`;
        g.lineWidth = 1 + rr() * 2.5;
        g.beginPath(); g.moveTo(0, y);
        for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.01 + i) * 3 + (rr() - 0.5) * 2);
        g.stroke();
      }
    });
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
    grain.repeat.set(0.6, 1.6);
    const shape = new THREE.Shape();
    counterOutline.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
    shape.closePath();
    const topGeo = new THREE.ShapeGeometry(shape, 24);
    topGeo.rotateX(-Math.PI / 2);
    const top = new THREE.Mesh(topGeo, new THREE.MeshStandardMaterial({ map: grain, roughness: 0.48, metalness: 0 }));
    top.position.y = 2.107;
    top.receiveShadow = true;
    G.add(top);
  }

  /* ---------- back bar along the back wall ---------- */
  const barTop = 1.86, barZ0 = -1.56, barZ1 = -0.98, barX0 = -1.74, barX1 = 0.98;
  const bw = barX1 - barX0, bd = barZ1 - barZ0;
  add(new THREE.Mesh(new THREE.BoxGeometry(bw, barTop - 0.67 - 0.04, bd - 0.04), M.matte), (barX0 + barX1) / 2, (barTop + 0.67) / 2 - 0.02, (barZ0 + barZ1) / 2 - 0.02);
  add(new THREE.Mesh(new THREE.BoxGeometry(bw + 0.02, 0.04, bd), M.steel), (barX0 + barX1) / 2, barTop - 0.02, (barZ0 + barZ1) / 2);

  // espresso machine
  const esp = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.42, 0.46), M.steel); body.position.y = 0.25; esp.add(body);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.03, 0.48), M.black); top.position.y = 0.475; esp.add(top);
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 0.01), M.black); front.position.set(0, 0.34, 0.235); esp.add(front);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.18), M.brushed); tray.position.set(0, 0.05, 0.3); esp.add(tray);
  for (const gx of [-0.22, 0.22]) {
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.05, 24), M.steel); head.position.set(gx, 0.18, 0.27); esp.add(head);
    const pf = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.03, 24), M.steel); pf.position.set(gx, 0.145, 0.28); esp.add(pf);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.13, 12), M.black); handle.rotation.x = Math.PI / 2 - 0.25; handle.position.set(gx, 0.14, 0.36); esp.add(handle);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.05, 20), M.white); cup.position.set(gx, 0.09, 0.28); esp.add(cup);
  }
  for (const sx of [-0.37, 0.37]) {
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.2, 8), M.steel); wand.position.set(sx, 0.2, 0.27); wand.rotation.z = sx > 0 ? -0.2 : 0.2; esp.add(wand);
  }
  for (let i = 0; i < 6; i++) {   // cups warming on top
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.05, 16), M.white);
    c.position.set(-0.3 + i * 0.12, 0.515, -0.05 + (i % 2) * 0.08); c.rotation.x = Math.PI; esp.add(c);
  }
  esp.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  esp.position.set(-0.55, barTop, -1.3);
  G.add(esp);

  // grinder
  const grinder = new THREE.Group();
  const gBody = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.3, 0.22), M.black); gBody.position.y = 0.15; grinder.add(gBody);
  const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.04, 0.18, 24, 1, true), M.glass); hopper.position.y = 0.39; grinder.add(hopper);
  const beans = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.1, 20), new THREE.MeshStandardMaterial({ color: '#3b2314', roughness: 0.9 })); beans.position.y = 0.35; grinder.add(beans);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.02, 24), M.black); lid.position.y = 0.49; grinder.add(lid);
  grinder.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  grinder.position.set(0.12, barTop, -1.32);
  G.add(grinder);

  // conveyor toaster
  const toaster = new THREE.Group();
  const tBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.4), M.brushed); tBody.position.y = 0.17; toaster.add(tBody);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.01), new THREE.MeshBasicMaterial({ color: '#ff7a2a' })); mouth.position.set(0, 0.12, 0.201); toaster.add(mouth);
  const chute = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.01, 0.12), M.steel); chute.position.set(0, 0.06, 0.25); chute.rotation.x = 0.35; toaster.add(chute);
  toaster.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  toaster.position.set(-1.35, barTop, -1.28);
  G.add(toaster);
  const toastGlow = new THREE.PointLight('#ff8a3a', 0.6, 0.8, 2); toastGlow.position.set(-1.35, barTop + 0.12, -1.0); G.add(toastGlow);

  // milk jugs + cup towers
  [[0.45, 0.06], [0.58, 0.0]].forEach(([x, dz]) => {
    const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.1, 20), M.steel); add(jug, x, barTop + 0.05, -1.15 + dz);
  });
  [[0.78, -1.35], [0.88, -1.22]].forEach(([x, z], i) => {
    for (let k = 0; k < 9 + i * 3; k++) add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.034, 0.03, 20), M.white), x, barTop + 0.02 + k * 0.022, z);
  });

  /* ---------- back wall shelf with coffee bags + jars ---------- */
  const shelfY = 2.66;
  add(new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.035, 0.2), M.oak), -0.55, shelfY, -1.47);
  for (const bx of [-1.5, 0.4]) add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.16), M.black), bx, shelfY - 0.07, -1.49);
  const bagColors = ['#f2a71b', '#3c9a48', '#c8312b', '#f4f1ea', '#141414'];
  const bagTex = bagColors.map((col) => canvasTex(THREE, 128, 192, (g, w, h) => {
    g.fillStyle = col; g.fillRect(0, 0, w, h);
    const ink = col === '#141414' ? '#f4f1ea' : '#141414';
    g.fillStyle = ink; g.font = '900 30px "Anton", Impact, sans-serif'; g.textAlign = 'center';
    g.fillText('TMBH', w / 2, h * 0.42);
    g.font = '700 14px "Space Mono", monospace'; g.fillText('HOUSE', w / 2, h * 0.58); g.fillText('ROAST', w / 2, h * 0.67);
    g.fillRect(w * 0.2, h * 0.76, w * 0.6, 3);
  }));
  for (let i = 0; i < 7; i++) {
    const side = new THREE.MeshStandardMaterial({ color: bagColors[i % 5], roughness: 0.7 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.19, 0.07),
      [side, side, side, side, new THREE.MeshStandardMaterial({ map: bagTex[i % 5], roughness: 0.7 }), side]);
    add(m, -1.55 + i * 0.16, shelfY + 0.113, -1.46).rotation.y = (r() - 0.5) * 0.15;
  }

  /* ---------- bagel rack on the left bench ---------- */
  // a three-tier wire rack of sheet pans, each pan one flavour
  const rack = { x0: -1.66, x1: -1.12, z0: -0.66, z1: 1.14, tiers: [1.535, 1.9, 2.27] };
  const rw = rack.x1 - rack.x0, rd = rack.z1 - rack.z0;
  for (const [px, pz] of [[rack.x0, rack.z0], [rack.x1, rack.z0], [rack.x0, rack.z1], [rack.x1, rack.z1]]) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 2.38 - 1.52, 10), M.steel), px, (2.38 + 1.52) / 2, pz);
  }
  const panZs = [rack.z0 + rd * 0.25, rack.z0 + rd * 0.75];
  let fi = 0;
  rack.tiers.forEach((ty, t) => {
    // wire shelf
    for (let k = 0; k <= 8; k++) add(new THREE.Mesh(new THREE.BoxGeometry(rw, 0.006, 0.006), M.steel), (rack.x0 + rack.x1) / 2, ty, rack.z0 + (rd * k) / 8);
    panZs.forEach((pz) => {
      const pan = new THREE.Group();
      const pw = rw - 0.06, pd = rd / 2 - 0.05;
      const floor = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.008, pd), M.brushed); floor.position.y = 0.004; pan.add(floor);
      for (const [sx, sz, w, d] of [[0, pd / 2, pw, 0.006], [0, -pd / 2, pw, 0.006], [pw / 2, 0, 0.006, pd], [-pw / 2, 0, 0.006, pd]]) {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, d), M.brushed); rim.position.set(sx, 0.0125, sz); pan.add(rim);
      }
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(pw - 0.02, pd - 0.02), new THREE.MeshStandardMaterial({ color: '#efe4cf', roughness: 0.95 }));
      paper.rotation.x = -Math.PI / 2; paper.position.y = 0.009; pan.add(paper);
      const flavour = fi++;
      for (let ix = 0; ix < 3; ix++) for (let iz = 0; iz < 5; iz++) {
        if (t === 0 && r() < 0.25) continue;   // bottom tier half sold
        const b = bagel(flavour);
        b.position.set(-pw / 2 + 0.085 + ix * 0.145 + (r() - 0.5) * 0.012, 0.009, -pd / 2 + 0.08 + iz * ((pd - 0.16) / 4) + (r() - 0.5) * 0.012);
        pan.add(b);
      }
      pan.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
      pan.position.set((rack.x0 + rack.x1) / 2, ty + 0.004, pz);
      G.add(pan);
    });
  });

  /* ---------- framed artwork on the kitchen (left) wall ---------- */
  const art = canvasTex(THREE, 720, 960, (g, w, h) => {
    g.fillStyle = '#0c0c0c'; g.fillRect(0, 0, w, h);
    // the net hanging behind the glass
    g.strokeStyle = 'rgba(230,230,225,0.16)'; g.lineWidth = 2;
    for (let k = -h; k < w + h; k += 46) {
      g.beginPath(); g.moveTo(k, 0); g.quadraticCurveTo(k + h * 0.35, h * 0.5 + Math.sin(k) * 20, k + h * 0.75, h * 0.62); g.stroke();
      g.beginPath(); g.moveTo(k + h * 0.75, 0); g.quadraticCurveTo(k + h * 0.4, h * 0.5, k, h * 0.62); g.stroke();
    }
    g.fillStyle = '#f4f1ea'; g.textAlign = 'center';
    g.save(); g.translate(w * 0.48, h * 0.17); g.rotate(0.06);
    g.font = '150px "Permanent Marker", cursive'; g.fillText('TWOMEN', 0, 0); g.restore();
    // house logo with chimney smoke
    const hx = w / 2, hy = h * 0.5, hw = 190, hh = 150;
    g.beginPath(); g.moveTo(hx - hw / 2, hy - hh * 0.25); g.lineTo(hx, hy - hh * 0.78); g.lineTo(hx + hw / 2, hy - hh * 0.25);
    g.lineTo(hx + hw / 2, hy + hh * 0.42); g.lineTo(hx - hw / 2, hy + hh * 0.42); g.closePath(); g.fill();
    g.fillRect(hx - 62, hy - hh * 0.8, 20, 42);
    [[hx - 52, hy - hh * 0.92, 13], [hx - 40, hy - hh * 1.06, 10], [hx - 52, hy - hh * 1.17, 8]].forEach(([x, y, rr]) => { g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill(); });
    g.fillStyle = '#0c0c0c';
    g.font = '900 34px "Archivo Black", Impact, sans-serif'; g.fillText('TWOMEN', hx, hy - 2);
    g.font = '900 30px "Archivo Black", Impact, sans-serif'; g.fillText('B A G E L', hx, hy + 32); g.fillText('H O U S E', hx, hy + 64);
    g.fillStyle = '#f4f1ea';
    g.font = '64px "Anton", Impact, sans-serif';
    g.fillText("TOASTIN' & BURNIN'", w / 2, h * 0.8); g.fillText('SINCE 2014', w / 2, h * 0.88);
  });
  const frame = new THREE.Group();
  const fw = 0.48, fh = 0.64;
  frame.add(new THREE.Mesh(new THREE.BoxGeometry(fw + 0.04, fh + 0.04, 0.025), M.black));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh),
    new THREE.MeshPhysicalMaterial({ map: art, roughness: 0.6, clearcoat: 1, clearcoatRoughness: 0.08 }));
  face.position.z = 0.0135; frame.add(face);
  frame.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  frame.position.set(-1.705, 2.74, 0.25); frame.rotation.y = Math.PI / 2;
  G.add(frame);

  /* ---------- front counter ---------- */
  const counterY = 2.1;

  // POS tablet on a swivel stand, angled to the customer
  const posScreen = canvasTex(THREE, 512, 360, (g, w, h) => {
    g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#141414'; g.fillRect(0, 0, w, 54);
    g.fillStyle = '#f2a71b'; g.font = '900 30px "Anton", Impact, sans-serif'; g.fillText('TMBH · PUNGGOL', 18, 38);
    const items = [['LUXE', 18], ['MOTHERCLUCKER', 18], ['MARS YARD', 19], ['2BAC', 15], ['AVO BV%', 17], ['COW KING', 18]];
    items.forEach(([nm, p], i) => {
      const x = 16 + (i % 3) * 164, y = 70 + Math.floor(i / 3) * 104;
      g.fillStyle = ['#f2a71b', '#3c9a48', '#c8312b'][i % 3]; g.fillRect(x, y, 150, 92);
      g.fillStyle = i % 3 === 0 ? '#141414' : '#f4f1ea'; g.font = '900 22px "Anton", Impact, sans-serif'; g.fillText(nm, x + 10, y + 34);
      g.font = '700 18px "Space Mono", monospace'; g.fillText('$' + p, x + 10, y + 74);
    });
    g.fillStyle = '#141414'; g.fillRect(16, 288, w - 32, 56);
    g.fillStyle = '#f4f1ea'; g.font = '900 26px "Anton", Impact, sans-serif'; g.fillText('CHARGE  $36.00', 34, 326);
  });
  const pos = new THREE.Group();
  const posBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.015, 32), M.steel); posBase.position.y = 0.008; pos.add(posBase);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.14, 16), M.steel); neck.position.y = 0.08; neck.rotation.x = -0.25; pos.add(neck);
  const tablet = new THREE.Group();
  tablet.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.016), M.black));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.315, 0.218), M.screen(posScreen)); scr.position.z = 0.0085; tablet.add(scr);
  tablet.position.set(0, 0.2, 0.03); tablet.rotation.x = -0.35;
  pos.add(tablet);
  pos.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  pos.position.set(0.9, counterY, -0.22);
  pos.rotation.y = Math.PI / 2 - 0.35;   // face +x, turned a little toward the corner
  G.add(pos);

  // card terminal
  const termScreen = canvasTex(THREE, 128, 96, (g, w, h) => {
    g.fillStyle = '#0d1a14'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4ee08a'; g.font = '700 16px "Space Mono", monospace'; g.textAlign = 'center';
    g.fillText('TAP TO PAY', w / 2, h * 0.45); g.font = '900 22px "Anton", sans-serif'; g.fillText('$36.00', w / 2, h * 0.78);
  });
  const term = new THREE.Group();
  const tb = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.17), M.black); tb.position.y = 0.015; term.add(tb);
  const ts = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.055), M.screen(termScreen)); ts.rotation.x = -Math.PI / 2; ts.rotation.z = Math.PI / 2; ts.position.set(0, 0.031, -0.03); term.add(ts);
  for (let i = 0; i < 12; i++) {
    const k = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.006, 0.012), M.rubber);
    k.position.set(-0.022 + (i % 3) * 0.022, 0.032, 0.025 + Math.floor(i / 3) * 0.017); term.add(k);
  }
  term.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  term.position.set(0.95, counterY, 0.32); term.rotation.y = 0.2;
  G.add(term);

  // black TMBH takeaway cups (white Bagel Boys + "two men BAGEL HOUSE"), as in the shop
  const cupTex = canvasTex(THREE, 512, 256, (g, w, h) => { g.fillStyle = '#161616'; g.fillRect(0, 0, w, h); });
  const drawCup = (boys) => {
    const g = cupTex.image.getContext('2d'), w = 512, h = 256;
    g.fillStyle = '#161616'; g.fillRect(0, 0, w, h);
    if (boys) {
      const c2 = document.createElement('canvas'); c2.width = boys.width; c2.height = boys.height;
      const x2 = c2.getContext('2d'); x2.drawImage(boys, 0, 0); x2.globalCompositeOperation = 'source-in'; x2.fillStyle = '#f4f1ea'; x2.fillRect(0, 0, c2.width, c2.height);
      const dw = 150, dh = dw * boys.height / boys.width; g.drawImage(c2, (w - dw) / 2, 40, dw, dh);
    }
    g.fillStyle = '#f4f1ea'; g.textAlign = 'center';
    g.font = '30px "Permanent Marker", cursive'; g.fillText('two men', w / 2, 172);
    g.font = '900 26px "Archivo Black", Impact, sans-serif'; g.fillText('BAGEL HOUSE', w / 2, 202);
    cupTex.needsUpdate = true;
  };
  drawCup(null);
  if (boysUrl) loadImg(boysUrl, drawCup);
  const makeCup = (scale = 1, full = true) => {
    const c = new THREE.Group();
    c.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.036, 0.13, 40, 1, true), new THREE.MeshStandardMaterial({ map: cupTex, roughness: 0.55, side: THREE.DoubleSide })));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.003, 8, 40), M.white); rim.rotation.x = Math.PI / 2; rim.position.y = 0.065; c.add(rim);
    const base = new THREE.Mesh(new THREE.CircleGeometry(0.036, 32), M.white); base.rotation.x = Math.PI / 2; base.position.y = -0.064; c.add(base);
    if (full) { const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.047, 32), new THREE.MeshStandardMaterial({ color: '#b07a52', roughness: 0.3 })); coffee.rotation.x = -Math.PI / 2; coffee.position.y = 0.05; c.add(coffee); }
    c.scale.setScalar(scale);
    c.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return c;
  };
  [[0.8, 0.95], [0.9, 1.06]].forEach(([x, z], i) => { const c = makeCup(); c.position.set(x, counterY + 0.065, z); c.rotation.y = 0.9 + i; G.add(c); });

  /* ---------- bagel set: tote bag + coffee ---------- */
  const toteTex = canvasTex(THREE, 768, 720, (g, w, h) => { g.fillStyle = '#121212'; g.fillRect(0, 0, w, h); });
  const drawBag = (word) => {
    const g = toteTex.image.getContext('2d'), w = 768, h = 720;
    g.fillStyle = '#121212'; g.fillRect(0, 0, w, h);
    // woven texture
    g.fillStyle = 'rgba(255,255,255,0.025)';
    for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 2);
    g.fillStyle = '#f4f1ea'; g.textAlign = 'center';
    if (word) {
      const c2 = document.createElement('canvas'); c2.width = word.width; c2.height = word.height;
      const x2 = c2.getContext('2d'); x2.drawImage(word, 0, 0); x2.globalCompositeOperation = 'source-in'; x2.fillStyle = '#f4f1ea'; x2.fillRect(0, 0, c2.width, c2.height);
      const lineH = 118, sA = lineH / word.height;
      g.drawImage(c2, 0, 0, 591, word.height, (w - 591 * sA) / 2, 170, 591 * sA, lineH);           // TWO MEN
      g.drawImage(c2, 624, 0, 876, word.height, (w - 876 * sA) / 2, 170 + lineH + 22, 876 * sA, lineH); // BAGEL HOUSE
    } else {
      g.font = '120px "Anton", Impact, sans-serif'; g.fillText('TWO MEN', w / 2, 280); g.fillText('BAGEL HOUSE', w / 2, 420);
    }
    g.font = '38px "Permanent Marker", cursive'; g.fillText('BAGELS, COFFEE, HUMANITY', w / 2, 520);
    toteTex.needsUpdate = true;
  };
  drawBag(null);
  if (wordUrl) loadImg(wordUrl, drawBag);
  const set = new THREE.Group();
  {
    const bw2 = 0.42, bh2 = 0.4, bd2 = 0.15;
    const geo = new THREE.BoxGeometry(bw2, bh2, bd2, 1, 1, 1);
    // taper the top and fold the gusset in a little, like a soft insulated tote
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setZ(i, p.getZ(i) * 0.82); p.setX(i, p.getX(i) * 0.97); }
    geo.computeVertexNormals();
    const side = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.75 });
    const front = new THREE.MeshStandardMaterial({ map: toteTex, roughness: 0.7 });
    const bag = new THREE.Mesh(geo, [side, side, side, side, front, side]);
    bag.position.y = bh2 / 2; set.add(bag);
    for (const sz of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.009, 8, 28, Math.PI), new THREE.MeshStandardMaterial({ color: '#0d0d0d', roughness: 0.8 }));
      strap.scale.set(1, 1.25, 0.6); strap.position.set(0, bh2, sz * bd2 * 0.36); set.add(strap);
    }
    // coffee in front-left of the bag
    const cup = makeCup(1.05); cup.position.set(-0.24, 0.068, 0.15); cup.rotation.y = 0.3; set.add(cup);
  }
  set.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  set.position.set(-0.78, counterY, 1.36);
  G.add(set);

  const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 28, 1, true), M.glass); add(jar, 0.66, counterY + 0.07, 1.18);
  for (let i = 0; i < 5; i++) {
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.004, 16), new THREE.MeshStandardMaterial({ color: '#caa24a', metalness: 1, roughness: 0.35 }));
    add(coin, 0.66 + (r() - 0.5) * 0.06, counterY + 0.004 + i * 0.004, 1.18 + (r() - 0.5) * 0.06).rotation.x = (r() - 0.5) * 0.4;
  }

  // countertop menu stand where the chalkboard was
  const standTex = canvasTex(THREE, 256, 384, (g, w, h) => {
    g.fillStyle = '#141414'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2a71b'; g.font = '900 54px "Anton", Impact, sans-serif'; g.textAlign = 'center';
    g.fillText('BUILD', w / 2, 92); g.fillText('YOUR OWN', w / 2, 152); g.fillText('BAGEL', w / 2, 212);
    g.fillStyle = '#f4f1ea'; g.font = '700 18px "Space Mono", monospace';
    g.fillText('ORDER AT THE', w / 2, 268); g.fillText('COUNTER →', w / 2, 294);
    g.strokeStyle = '#f4f1ea'; g.lineWidth = 3; g.strokeRect(14, 14, w - 28, h - 28);
  });
  const stand = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.008), [M.black, M.black, M.black, M.black, new THREE.MeshStandardMaterial({ map: standTex, roughness: 0.35 }), M.black]);
  panel.position.y = 0.16; panel.rotation.x = -0.12; stand.add(panel);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.09), M.black); foot.position.y = 0.006; stand.add(foot);
  stand.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  stand.position.set(-1.3, counterY, 1.42);
  G.add(stand);

  // basket of bagels on the front counter
  const basket = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.26), M.wood); base.position.y = 0.025; basket.add(base);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.28), M.wood); lip.position.y = 0.035;
  basket.add(lip); lip.scale.set(1, 1, 1);
  const inner = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.07, 0.24), new THREE.MeshStandardMaterial({ color: '#8a6038', roughness: 0.7 })); inner.position.y = 0.045; basket.add(inner);
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.24), new THREE.MeshStandardMaterial({ color: '#efe4cf', roughness: 0.9 })); paper.rotation.x = -Math.PI / 2; paper.position.y = 0.081; basket.add(paper);
  for (let i = 0; i < 6; i++) {
    const b = bagel(i);
    b.position.set(-0.15 + (i % 3) * 0.15, 0.084 + Math.floor(i / 3) * 0.02, -0.055 + Math.floor(i / 3) * 0.11);
    b.rotation.z = (r() - 0.5) * 0.3;
    basket.add(b);
  }
  basket.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  basket.position.set(0.02, counterY, 1.42);
  G.add(basket);

  // warm interior light under the canopy
  const lamp = new THREE.PointLight('#ffd9a0', 2.2, 4.5, 2);
  lamp.position.set(-0.4, 2.95, -0.2);
  G.add(lamp);

  return G;
}
