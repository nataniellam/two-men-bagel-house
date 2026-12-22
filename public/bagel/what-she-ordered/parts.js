// Ingredients shaped in code. Units: the bagel is 2 wide, y is up.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { food } from './food.js';

export const seeded = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// Smooth, seamless wobble around a circle.
const wob = (a, seed = 0) => (Math.sin(a * 2 + seed) + .6 * Math.sin(a * 3 + seed * 2.3) + .35 * Math.sin(a * 7 + seed * 1.7)) / 1.95;
const C = c => new THREE.Color(c);

function grid(nu, nv, at) { // at(u,v) -> [x,y,z,s,t]; v wraps around the circle
  const p = [], uv = [], ix = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const q = at(i / nu, j / nv); p.push(q[0], q[1], q[2]); uv.push(q[3], q[4]);
    if (i < nu && j < nv) { const a = i * (nv + 1) + j, b = a + nv + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix); g.computeVertexNormals();
  const n = g.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3(); // weld the seam's normals
  for (let i = 0; i <= nu; i++) { const a = i * (nv + 1), b = a + nv; v.fromBufferAttribute(n, a).add(w.fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  return g;
}

// Make a surface face the way it should: dir 1 = up, -1 = down.
function facing(g, dir) {
  const n = g.attributes.normal; let s = 0; for (let i = 0; i < n.count; i++) s += n.getY(i);
  if (s * dir > 0) return g;
  const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const q = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = q; }
  for (let i = 0; i < n.array.length; i++) n.array[i] *= -1; return g;
}

// Half bagel, cut face down at y=0, crust up.
export function topBun(crust, cut) {
  const g = new THREE.Group(), c = .53, tube = .47, H = .44, R = a => 1 + .022 * wob(a, 1.2);
  const crustGeo = grid(90, 200, (u, v) => {
    const ph = u * Math.PI, a = v * Math.PI * 2, e = .84, cs = Math.cos(ph), sn = Math.max(0, Math.sin(ph));
    const r0 = c - tube * Math.sign(cs) * Math.abs(cs) ** e, r = r0 * R(a);
    const y = H * sn ** e * (1 + .06 * wob(a, 3) * sn) + .012 * sn * Math.sin(a * 5 + r0 * 9) * Math.cos(r0 * 11 + a * 2);
    const tr = (.16 + .5 * r0 + .24 * u) / 2;
    return [r * Math.cos(a), y, -r * Math.sin(a), .5 + tr * Math.cos(a), .5 + tr * Math.sin(a)];
  });
  const cutGeo = grid(60, 200, (u, v) => {
    const a = v * Math.PI * 2, r = (1 - .94 * u) * R(a), tr = (.95 - .73 * u) / 2, round = .03 * Math.max(0, 1 - u / .05) ** 2;
    return [r * Math.cos(a), round - .014 * Math.min(1, u * 12) - .008 * Math.sin(a * 3 + r * 7) * Math.min(1, u * 5), -r * Math.sin(a), .5 + tr * Math.cos(a), .5 - tr * Math.sin(a)];
  });
  g.add(new THREE.Mesh(facing(crustGeo, 1), food('crust', { map: crust, side: THREE.DoubleSide })), new THREE.Mesh(facing(cutGeo, -1), food('crumb', { map: cut, side: THREE.DoubleSide })));
  return g;
}

// A lumpy pebble used for chopped chilli and seeds.
function pebble(detail, flat, seed, rough = 1) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, detail + 1).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + rough * .3 * Math.sin(x * 2.6 + seed) * Math.cos(z * 3.1 + seed * 2) + rough * .1 * Math.sin(y * 5 + x * 4 + seed);
    p.setXYZ(i, x * k, y * k * flat, z * k);
  }
  g.computeVertexNormals(); return g;
}

// Chopped green chilli that sits on the bun and runs over the edge: wet pulp plus loose chunks, seeds and red flecks.
export function sambal(map, img) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.filter = 'blur(2px)'; cx.drawImage(img, 0, 0, 256, 256);
  const d = cx.getImageData(0, 0, 256, 256).data;
  const lum = (s, t) => { const x = Math.min(255, Math.max(0, s * 255 | 0)), y = Math.min(255, Math.max(0, (1 - t) * 255 | 0)), i = (y * 256 + x) * 4; return (d[i] * .4 + d[i + 1] * .6) / 255; };
  // angle (0 = right, PI/2 = towards the camera), width, how far it runs down
  const drips = [[1.12, .16, .27], [.86, .12, .2], [.42, .2, .3], [2.4, .22, .13], [3.0, .2, .12], [1.85, .2, .13], [-.4, .3, .12], [4.4, .5, .08], [1.5, .14, .16]];
  const fall = a => { let f = .1 + .035 * wob(a, 5) + .014 * Math.sin(a * 17) + .01 * Math.sin(a * 29 + 1); for (const [c, w, h] of drips) { const k = Math.atan2(Math.sin(a - c), Math.cos(a - c)); f += h * Math.exp(-((k / w) ** 4) * .6); } return f; };
  const K = .8, at = (u, v) => {
    const a = v * Math.PI * 2, tr = .43 * Math.min(1, u * 1.04), s = .5 + tr * Math.cos(a), t = .5 - tr * Math.sin(a), side = Math.max(0, (u - K) / (1 - K)); let r, y;
    if (u < K) { const q = u / K; r = q * .93; y = .07 - .035 * q ** 5; }
    else { r = .93 + .085 * Math.sin(Math.min(1, side * 1.7) * Math.PI / 2) + .02 * wob(a, 2) * side - .06 * Math.max(0, side - .82) * 5; y = .035 - fall(a) * side ** 1.35; }
    const b = (lum(s, t) - .42) * .1 * Math.min(1, u * 8 + .3) + .012 * Math.sin(a * 23 + u * 40) * Math.sin(u * 37 + a * 5);
    return [(r + b * side) * Math.cos(a), y + b * (1 - side), (r + b * side) * Math.sin(a), s, t];
  };
  const geo = facing(grid(120, 320, at), 1), nn = geo.attributes.normal;
  const g = new THREE.Group(); g.add(new THREE.Mesh(geo, food('pulp', { map, side: THREE.DoubleSide })));

  const R = seeded(11), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), nor = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), spin = new THREE.Quaternion(), sc = new THREE.Vector3();
  const scatter = (count, shape, size, stretch, sink, colours) => {
    const parts = [];
    for (let i = 0; i < count; i++) {
      const edge = R() < .56, u = edge ? K - .06 + (1 - K + .02) * R() : Math.sqrt(R()) * K, id = Math.round(u * 120) * 321 + Math.floor(R() * 320);
      pos.fromBufferAttribute(geo.attributes.position, id); nor.fromBufferAttribute(nn, id);
      q.setFromUnitVectors(up, nor).multiply(spin.setFromAxisAngle(up, R() * 6.28)); const z = size * (.6 + R() * .8);
      sc.set(z * (1 + stretch * R()), z * (.6 + .3 * R()), z); pos.addScaledVector(nor, z * sink);
      const one = shape.clone().applyMatrix4(m4.compose(pos, q, sc)), k = C(colours[R() * colours.length | 0]).multiplyScalar(.85 + .3 * R()), n = one.attributes.position.count, a = new Float32Array(n * 3);
      for (let j = 0; j < n; j++) k.toArray(a, j * 3); one.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(one);
    }
    g.add(new THREE.Mesh(mergeGeometries(parts), food('bits', { vertexColors: true })));
  };
  scatter(230, pebble(2, .6, 1), .034, .9, .05, ['#7d7218', '#94831f', '#5d5f12', '#a58d2a', '#4a4c0e', '#b09a3a']);
  scatter(210, pebble(2, .42, 4), .025, 1.5, .1, ['#4d5210', '#646516', '#7a7420', '#434810', '#8d7f26']);
  scatter(330, pebble(1, .62, 0, .35), .0185, .15, .35, ['#e9cf80', '#f0dc9c', '#dfbf63', '#f3e4b2']);
  scatter(18, pebble(1, .35, 3), .021, .8, .5, ['#b3240e', '#c8381a', '#8f1a0c']);
  return g;
}

// One slice of red onion: a thin upright band with a purple face and a white cut edge.
function sliver(rx, rz, a0, a1, tall, thick, lean, seed) {
  const N = 110, prof = [], p = [], c = [], ix = [], k = new THREE.Color();
  const M = 28; for (let j = 0; j < M; j++) { const b = j / M * Math.PI * 2, cs = Math.cos(b), sn = Math.sin(b); prof.push([Math.sign(cs) * Math.abs(cs) ** .45, Math.sign(sn) * Math.abs(sn) ** .45]); }
  const skin = C('#5a1450'), rose = C('#a5549c'), lilac = C('#dcc0dc'), white = C('#f4eef0');
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = a0 + (a1 - a0) * t, end = Math.min(1, Math.min(t, 1 - t) * 16 + .25), wave = .012 * Math.sin(a * 6 + seed) + .006 * Math.sin(a * 13 + seed * 3), str = .5 + .3 * Math.sin(a * 11 + seed) * Math.sin(a * 5 + seed * 2);
    for (let j = 0; j < M; j++) {
      const [out, y0] = prof[j], y = y0 * tall * (.55 + .45 * end), o = out * thick * end + lean * y0 * tall + wave;
      p.push((rx + o) * Math.cos(a), y + .014 * Math.sin(a * 3 + seed), (rz + o) * Math.sin(a));
      const h = (y0 + 1) / 2;
      if (out > .55) k.copy(rose).lerp(skin, .25 + .6 * Math.max(0, 1 - h * 1.25)).lerp(lilac, .55 * Math.max(0, h - .55) * 2 * (.6 + .4 * str) + .12 * str).lerp(white, h > .9 ? .85 : 0);
      else if (out < -.55) k.copy(white).lerp(lilac, .35 + .3 * str); else k.copy(white).lerp(lilac, .18 * str + (out > .2 ? .25 : 0));
      c.push(k.r, k.g, k.b);
      if (i < N) { const q = i * M + j, r = i * M + (j + 1) % M; ix.push(q, r, q + M, r, r + M, q + M); }
    }
  }
  for (const [row, flip] of [[0, 0], [N, 1]]) { // close the two cut ends
    const s = p.length / 3, o = row * M; let x = 0, y = 0, z = 0; for (let j = 0; j < M; j++) { x += p[(o + j) * 3]; y += p[(o + j) * 3 + 1]; z += p[(o + j) * 3 + 2]; }
    p.push(x / M, y / M, z / M); c.push(white.r, white.g, white.b);
    for (let j = 0; j < M; j++) { const q = o + j, r = o + (j + 1) % M; flip ? ix.push(q, r, s) : ix.push(r, q, s); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(ix); g.computeVertexNormals(); return g;
}
export function onion() {
  const g = new THREE.Group(), m = food('onion', { vertexColors: true, side: THREE.DoubleSide });
  [ // x, y, z, turn | radius x, z, from, to, half height, half thickness, lean
    [-.04, .03, .1, 0, .84, .81, .95, 2.5, .05, .017, .35], [-.05, .035, .1, 0, .775, .745, .8, 2.75, .042, .015, .3],
    [.1, .05, .06, .1, .87, .84, -.75, .62, .055, .017, .5], [.1, .04, .06, .1, .8, .77, -.6, .8, .045, .015, .5],
    [-.16, .015, .05, 0, .86, .78, 2.35, 3.8, .045, .017, .4], [.05, .06, -.05, .4, .6, .55, .2, 3.3, .04, .015, .5],
    [0, .04, -.1, 2.6, .72, .66, .3, 2.7, .045, .016, .4], [.1, .06, 0, 4.2, .4, .36, 0, 4.6, .038, .014, .3], [-.1, .05, -.1, 1.2, .5, .46, .4, 3.4, .038, .014, .4],
  ].forEach(([x, y, z, ry, ...s], i) => { const o = new THREE.Mesh(sliver(...s, i * 1.7), m); o.position.set(x, y, z); o.rotation.y = ry; const h = new THREE.Mesh(o.geometry.applyMatrix4(new THREE.Matrix4().compose(o.position, o.quaternion, o.scale)), m); g.add(h); });
  return g;
}

// Square slice, melted: soft rounded edge, sagging corners, a few bulges. Lies flat at y=0.
export function cheese() {
  const S = .74, n = 90, g = new THREE.BoxGeometry(2, 2, 2, n, 6, n), p = g.attributes.position, T = .03;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const m = Math.max(Math.abs(x), Math.abs(z)), l = Math.hypot(x, z) || 1, corner = Math.max(0, l - 1) / .414, a = Math.atan2(z, x);
    const edge = m ** 8, bulge = m > .999 ? Math.sqrt(Math.max(0, 1 - y * y)) * .03 : 0, rr = 1 - .1 * corner * m + bulge + (.022 * wob(a, 4) + .008 * Math.sin(a * 9 + 1)) * edge;
    x *= S * rr; z *= S * rr;
    y = y * T * (1 + .25 * edge) + .014 * Math.sin(x * 5 + 1) * Math.cos(z * 4) + .006 * Math.sin(x * 11 + z * 7) - .055 * corner ** 2 * m; p.setXYZ(i, x, y, z);
  }
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); const w = mergeVertices(g, 1e-5); w.computeVertexNormals();
  return new THREE.Mesh(w, food('cheese'));
}
