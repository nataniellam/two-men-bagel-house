// The red onion, sliced in code. Units: the bagel is 2 wide, y is up. Every other ingredient is a model painted from photos (src/surface).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { food } from './food.js';

export const seeded = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const C = c => new THREE.Color(c);

// One raw slice: a thin curved band, purple outside and pale inside, tapering to its cut ends. It lies on whatever `ground` says is below.
function slice({ x, z, turn, rx, rz, from, to, tall, thick, lean, lift, seed }, ground) {
  const N = 160, M = 24, p = [], c = [], ln = [], ix = [], k = C('#000'), prof = Array.from({ length: M }, (_, j) => { const b = j / M * Math.PI * 2, f = v => Math.sign(v) * Math.abs(v) ** .42; return [f(Math.cos(b)), f(Math.sin(b))]; });
  const skin = C('#7c3d88'), rose = C('#ad78b8'), lilac = C('#e6d8ea'), white = C('#f1ebe6'), ct = Math.cos(turn), sn = Math.sin(turn);
  const at = t => { const a = from + (to - from) * t, w = 1 + .035 * Math.sin(a * 3.1 + seed) + .014 * Math.sin(a * 8 + seed * 2), u = rx * w * Math.cos(a), v = rz * w * Math.sin(a); return [x + u * ct - v * sn, z + u * sn + v * ct]; };
  const path = Array.from({ length: N + 1 }, (_, i) => at(i / N)), low = path.map(([a, b]) => ground(a, b)); // sag between the lumps, but never through them
  const rest = low.map((_, i) => { let s = 0, w = 0, m = -9; for (let d = -16; d <= 16; d++) { const v = low[Math.min(N, Math.max(0, i + d))]; s += v; w++; m = Math.max(m, v - Math.abs(d) * .004); } return s / w * .7 + m * .3; });
  for (let i = 0; i <= N; i++) {
    const t = i / N, [a, b] = path[i], [a0, b0] = path[Math.max(0, i - 1)], [a1, b1] = path[Math.min(N, i + 1)], l = Math.hypot(a1 - a0, b1 - b0), ox = (b1 - b0) / l, oz = -(a1 - a0) / l; // outward
    const end = Math.min(1, Math.min(t, 1 - t) * 7), h = tall * (.35 + .65 * Math.sqrt(end)) * (1 + .1 * Math.sin(t * 11 + seed)), th = thick * (.4 + .6 * end) * (1 + .18 * Math.sin(t * 17 + seed * 3)), tilt = lean + .3 * Math.sin(t * 5 + seed), cs = Math.cos(tilt), sl = Math.sin(tilt), y0 = rest[i] + lift + h * cs * .92;
    prof.forEach(([o, y], j) => {
      const u = o * th * (1 - .35 * Math.max(0, y)), v = y * h, r = u * cs + v * sl; p.push(a + ox * r, y0 + v * cs - u * sl, b + oz * r);
      const up = (y + 1) / 2, bleed = .5 + .5 * Math.sin(t * 7 + seed * 2);
      if (o > .35) k.copy(skin).lerp(rose, .2 + .7 * up * bleed).lerp(lilac, Math.min(1, 1.1 * Math.max(0, up - .72) * 3)); else if (y > .7) k.copy(white).lerp(lilac, .12 + .25 * bleed + .5 * Math.max(0, o)); else k.copy(white).lerp(lilac, .15 + .45 * bleed * (1 - up));
      c.push(k.r, k.g, k.b); ln.push(o * .5 + y * .5, t * 6 + seed);
      if (i < N) { const q = i * M + j, s = i * M + (j + 1) % M; ix.push(q, s, q + M, s, s + M, q + M); }
    });
  }
  for (const row of [0, N]) { const s = p.length / 3; let q = [0, 0, 0]; for (let j = 0; j < M; j++) for (let e = 0; e < 3; e++) q[e] += p[(row * M + j) * 3 + e] / M; p.push(...q); c.push(white.r, white.g, white.b); ln.push(0, 0); for (let j = 0; j < M; j++) { const a = row * M + j, b = row * M + (j + 1) % M; row ? ix.push(a, b, s) : ix.push(a, s, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('line', new THREE.Float32BufferAttribute(ln, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export function onion(ground) {
  const R = seeded(11), list = [ // the ones seen from the front, then a loose scatter the rest of the way round
    { x: -.03, z: .1, turn: 0, rx: .95, rz: .92, from: .85, to: 2.45, tall: .044, lean: .5 }, { x: -.03, z: .1, turn: 0, rx: .88, rz: .85, from: .95, to: 2.75, tall: .038, lean: .42 },
    { x: .06, z: .04, turn: .05, rx: .93, rz: .92, from: -.6, to: .72, tall: .048, lean: .75 }, { x: .08, z: .04, turn: .05, rx: .82, rz: .78, from: -.75, to: .5, tall: .04, lean: .6 }, { x: -.1, z: .03, turn: 0, rx: .9, rz: .9, from: 2.6, to: 3.9, tall: .044, lean: .7 },
    { x: 0, z: -.02, turn: 0, rx: .93, rz: .92, from: 4.1, to: 5.6, tall: .044, lean: .6 },
  ]; for (let i = 0; i < 12; i++) { const a = 3.3 + i * .53, r = .12 + .3 * R(), s = .34 + .34 * R(); list.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, turn: a + (R() - .5), rx: s, rz: s * (.8 + .2 * R()), from: -.5 - .5 * R(), to: .4 + .6 * R(), tall: .026 + .014 * R(), lean: .5 + .6 * R() }); }
  const gs = list.map((s, i) => slice({ thick: .012 + .004 * R(), lift: .004 + (i % 3) * .006, seed: i * 1.7, ...s }, ground));
  return new THREE.Mesh(mergeGeometries(gs), food('onion', { vertexColors: true, side: THREE.DoubleSide }, { clearcoat: .6, clearcoatRoughness: .18 }));
}
