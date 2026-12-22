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

// Sambal ijo: one wet, continuous spread with soft pieces of chilli and shallot moulded into it, then seeds and red flecks on top.
export function sambal() {
  // angle (0 = right, PI/2 = towards the camera), width, how far it runs down
  const drips = [[1.2, .17, .31], [.6, .22, .3], [.9, .12, .1], [2.35, .3, .07], [3.0, .2, .13], [1.75, .3, .1], [-.4, .3, .14], [4.4, .5, .08], [5.3, .2, .16]];
  const fall = a => { let f = .1 + .035 * wob(a, 5) + .012 * Math.sin(a * 13); for (const [c, w, h] of drips) { const k = Math.atan2(Math.sin(a - c), Math.cos(a - c)); f += h * Math.exp(-((k / w) ** 4) * .6); } return f; };
  const K = .74, NU = 150, NV = 440, R = seeded(23), st = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const base = (u, a) => { // the smooth spread, before the pieces push it up
    const side = Math.max(0, (u - K) / (1 - K)); let r, y;
    if (u < K) { const q = u / K; r = q * .92; y = .06 - .03 * q ** 5; }
    else { const f = fall(a); r = .92 + .09 * Math.sin(Math.min(1, side * 1.8) * Math.PI / 2) + .015 * wob(a, 2) * side - .035 * st(.3, .44, f * side) - .06 * st(.94, 1, side) + .03 * st(.2, .34, f * side) * (1 - st(.94, 1, side)); y = .03 - f * side ** 1.3; }
    const w = st(0, .45, side); return [r * Math.cos(a), y, r * Math.sin(a), w * Math.cos(a), 1 - w * .92, w * Math.sin(a)];
  };
  const TONES = ['#a08a24', '#b79c34', '#85801f', '#66651a', '#cdb65c', '#8f8f2c', '#d3bf72', '#b0852a', '#9a8a28'], chunks = [], t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < 330; i++) {
    const u = R() < .55 ? K - .05 + (.97 - K) * R() : Math.sqrt(R()) * K, b = base(u, R() * Math.PI * 2); n.set(b[3], b[4], b[5]).normalize();
    t1.set(R() - .5, R() - .5, R() - .5).cross(n).normalize(); t2.crossVectors(n, t1); const z = .7 + R() * .8;
    chunks.push({ c: b, a: t1.toArray(), b: t2.toArray(), l: .075 * z * (.8 + R() * .8), w: .045 * z, h: .014 + .026 * R(), k: C(TONES[R() * TONES.length | 0]).multiplyScalar(.85 + R() * .35), s: R() * 6 });
  }
  const juice = C('#a98a30'), col = [], tint = new THREE.Color(), at = (u, v) => {
    const a = v * Math.PI * 2, b = base(u, v === 1 ? 0 : a), [x, y, z] = b; let top = 0, m = 0; tint.copy(juice);
    for (const q of chunks) {
      const dx = x - q.c[0], dy = y - q.c[1], dz = z - q.c[2]; if (dx * dx + dy * dy + dz * dz > .04) continue;
      const p = (dx * q.a[0] + dy * q.a[1] + dz * q.a[2]) / q.l, o = (dx * q.b[0] + dy * q.b[1] + dz * q.b[2]) / q.w, d = (Math.abs(p) ** 2.6 + Math.abs(o + .25 * Math.sin(p * 2 + q.s)) ** 2.6) ** (1 / 2.6), k = 1 - st(.62, 1.12, d), h = q.h * k * (1.1 - .25 * d * d);
      if (h > top) { top = h; m = k; tint.copy(juice).lerp(q.k, k); }
    }
    const e = 1 - st(.9, 1, u), hh = (top + .006 * Math.sin(a * 19 + u * 31) * Math.sin(u * 29 + a * 7)) * (.35 + .65 * e) * Math.min(1, u * 8 + .3), l = Math.hypot(b[3], b[4], b[5]);
    col.push(tint.r, tint.g, tint.b, m); return [x + b[3] / l * hh, y + b[4] / l * hh, z + b[5] / l * hh, 0, 0];
  };
  const g0 = grid(NU, NV, at); g0.deleteAttribute('uv'); g0.setAttribute('color', new THREE.Float32BufferAttribute(col.filter((_, i) => i % 4 < 3), 3));
  const geo = facing(g0, 1), nn = geo.attributes.normal, wet = { clearcoat: 1, clearcoatRoughness: .07 };
  const g = new THREE.Group(); g.add(new THREE.Mesh(geo, food('pulp', { vertexColors: true, side: THREE.DoubleSide }, wet)));

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), nor = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), spin = new THREE.Quaternion(), sc = new THREE.Vector3(), parts = [];
  const put = (u, v, shape, size, stretch, sink, colours) => {
    const id = Math.round(Math.min(.97, Math.max(.02, u)) * NU) * (NV + 1) + Math.floor(((v % 1) + 1) % 1 * NV); pos.fromBufferAttribute(geo.attributes.position, id); nor.fromBufferAttribute(nn, id);
    q.setFromUnitVectors(up, nor).multiply(spin.setFromAxisAngle(up, R() * 6.28)); const z = size * (.6 + R() * .8); sc.set(z * (1 + stretch * R()), z, z); pos.addScaledVector(nor, z * sink);
    const one = shape.clone().applyMatrix4(m4.compose(pos, q, sc)), k = C(colours[R() * colours.length | 0]).multiplyScalar(.85 + .3 * R()), c = one.attributes.position.count, a = new Float32Array(c * 3);
    for (let j = 0; j < c; j++) k.toArray(a, j * 3); one.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(one);
  };
  const anyU = () => R() < .55 ? K - .04 + (1 - K) * R() : Math.sqrt(R()) * K, seed = pebble(1, .42, 0, .4), cream = ['#dcb95a', '#e8cd7e', '#cfa945', '#ecd898'];
  for (let i = 0; i < 44; i++) { const u = anyU(), v = R(), many = 2 + R() * 5 | 0; for (let j = 0; j < many; j++) put(u + (R() - .5) * .09, v + (R() - .5) * .035, seed, .017 + .014 * R(), .25, -.02, cream); } // seeds come in little clusters
  const skin = pebble(2, .3, 4, .7); for (let i = 0; i < 60; i++) put(anyU(), R(), skin, .021, 1.5, -.12, ['#69701c', '#7d8426', '#565c14', '#949238']);
  const fleck = pebble(1, .35, 3); for (let i = 0; i < 16; i++) put(anyU(), R(), fleck, .015, .9, .1, ['#b3240e', '#cf4a1a', '#8f1a0c']);
  g.add(new THREE.Mesh(mergeGeometries(parts), food('bits', { vertexColors: true }, wet)));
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

// Square slice, melted flat: thin, tapering to soft uneven edges that run a little. Lies flat at y=0.
export function cheese() {
  const S = .76, n = 110, g = new THREE.BoxGeometry(2, 2, 2, n, 6, n), p = g.attributes.position, T = .024;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const m = Math.max(Math.abs(x), Math.abs(z)), l = Math.hypot(x, z) || 1, corner = Math.max(0, l - 1) / .414, a = Math.atan2(z, x);
    const edge = m ** 6, lip = m > .999 ? Math.sqrt(Math.max(0, 1 - y * y)) * .012 : 0, run = .03 * wob(a, 4) + .006 * Math.sin(a * 6 + 1), rr = 1 - .13 * corner * m + lip + run * edge;
    x *= S * rr; z *= S * rr;
    const thick = T * (.42 + .58 * Math.sqrt(1 - Math.min(1, m ** 9))) * (1 + .5 * Math.exp(-(((m - .9) / .06) ** 2)) * (.6 + .4 * Math.sin(a * 5)));
    y = y * thick * (y > 0 ? 1.5 : 1) + .009 * Math.sin(x * 4 + 1) * Math.cos(z * 3.3) + .004 * Math.sin(x * 9 + z * 6) - .018 * corner ** 2 * m; p.setXYZ(i, x, y, z);
  }
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); const w = mergeVertices(g, 1e-5); w.computeVertexNormals();
  return new THREE.Mesh(w, food('cheese', {}, { clearcoat: .22, clearcoatRoughness: .25 }));
}
