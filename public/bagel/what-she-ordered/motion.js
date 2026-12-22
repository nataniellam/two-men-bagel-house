// Soft movement. Every layer hangs on its own spring: it lags, overshoots, squashes on landing and flops while it flies.
import * as THREE from 'three';
const D = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0), clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// w: spring speed, z: how fast it calms down, flop: how much the ends droop, jelly: surface wobble, twist: how far it trails a turn when stacked
const BODY = {
  base:    { w: 15, z: .62, flop: .10, jelly: 0,   twist: 0 },
  sambal:  { w: 13, z: .58, flop: .45, jelly: .5,  twist: .04 },
  onion:   { w: 9,  z: .42, flop: 1.0, jelly: .5,  twist: .12 },
  fishB:   { w: 11, z: .50, flop: .75, jelly: 0,   twist: .3 },
  fishA:   { w: 11, z: .46, flop: .85, jelly: 0,   twist: .55 },
  tartar:  { w: 10, z: .40, flop: .35, jelly: 1,   twist: .6 },
  caper:   { w: 10, z: .40, flop: 0,   jelly: 0,   twist: .6 },
  cheddar: { w: 9,  z: .44, flop: .9,  jelly: .15, twist: .4 },
  lid:     { w: 12, z: .55, flop: .12, jelly: 0,   twist: .4 },
};
const spring = (s, to, w, z, dt) => { s.v += ((to - s.x) * w * w - 2 * z * w * s.v) * dt; s.x += s.v * dt; };
const S = () => ({ x: 0, v: 0 });

export function motion(piece, order, hinge) {
  const st = {}, g = { lx: S(), lz: S(), yaw: S(), hinge: S(), jelly: S() }, q = new THREE.Quaternion(), qi = new THREE.Quaternion(), v = new THREE.Vector3(), e = new THREE.Euler();
  order.forEach((k, i) => { st[k] = { i, t: S(), yaw: S(), lx: S(), lz: S(), flop: S(), jelly: S() }; });
  let T = 0, alive = 0;

  // Soft shapes need matching shadows.
  for (const k in piece) piece[k].traverse(m => { if (m.isMesh && m.material.userData.soft) m.customDepthMaterial = m.material.userData.soft; });

  function kick(k, f = 1) { // a poke
    const s = st[k]; if (!s) return;
    if (s.t.x > .5) { s.t.v += .22 * f; s.flop.v += 1.1 * f; s.jelly.v += 1.1 * f; s.yaw.v += (s.i % 2 ? 1 : -1) * 50 * f; }
    else { g.jelly.v += 1.3 * f; g.lx.v += (Math.random() - .5) * .35 * f; g.lz.v -= .16 * f; g.hinge.v += 26 * f; for (const n of ['fishA', 'fishB', 'onion']) st[n].flop.v += .3 * f; }
  }
  // target(i): where layer i should be, 0 stacked, 1 apart. turn: degrees the camera moved. right: camera's right. idle: 0..1
  function step(dt, target, turn, right, idle) {
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; T += dt; alive = 0; turn = clamp(turn, -12, 12);
    g.lx.v += right.x * turn * .02; g.lz.v += right.z * turn * .02; g.yaw.v += turn * 4; g.hinge.v += Math.abs(turn) * .9; g.jelly.v += Math.abs(turn) * .02;
    for (let a = 0; a < n; a++) { spring(g.lx, 0, 11, .22, h); spring(g.lz, 0, 11, .22, h); spring(g.yaw, 0, 9, .3, h); spring(g.hinge, 0, 8, .22, h); spring(g.jelly, 0, 13, .13, h); }
    for (const k of order) {
      const s = st[k], b = BODY[k], to = target(s.i), v0 = s.t.v, far = 1 - s.i * .04;
      s.yaw.v += turn * (4 + s.i * 1.1); s.lx.v += right.x * turn * .02; s.lz.v += right.z * turn * .02;
      for (let a = 0; a < n; a++) { spring(s.t, to, b.w, b.z, h); spring(s.yaw, 0, 7.5 * far, .26, h); spring(s.lx, 0, 9 * far, .24, h); spring(s.lz, 0, 9 * far, .24, h); spring(s.flop, 0, 12, .16, h); spring(s.jelly, 0, 15, .12, h); }
      const acc = s.t.v - v0; s.flop.v += acc * .55; s.jelly.v += Math.abs(acc) * .55;
      if (s.t.x < 0 && to === 0) { g.jelly.v += -s.t.x * dt * 10; g.hinge.v += -s.t.x * dt * 120; }
      alive = Math.max(alive, Math.abs(s.t.x - to) * 20, Math.abs(s.t.v) * 5, Math.abs(s.yaw.x) * .5, Math.abs(s.flop.x) * 30, Math.abs(s.jelly.x) * 20, Math.abs(g.lx.x) * 100, Math.abs(g.lz.x) * 100, Math.abs(g.hinge.x));
      apply(k, idle);
    }
    return alive > .12;
  }
  function apply(k, idle) {
    const s = st[k], b = BODY[k], o = piece[k], { home, apart } = o.userData, t = Math.max(0, s.t.x), m = clamp(t, 0, 1), i = s.i, mid = Math.sin(m * Math.PI);
    o.position.lerpVectors(home.p, apart.p, t); o.quaternion.slerpQuaternions(home.q, apart.q, m);
    if (k === 'lid' || k === 'cheddar') { // the lid opens on a hinge and swings clear of the fish
      q.setFromAxisAngle(hinge.axis, clamp(g.hinge.x + idle * 1.1 * Math.sin(T * .9), -5, 5) * D * (1 - m)); o.position.sub(hinge.at).applyQuaternion(q).add(hinge.at); o.quaternion.premultiply(q); o.position.z -= mid * .3;
    }
    // stacked: the whole bagel sways as one soft body
    const lx = clamp(g.lx.x + idle * .012 * Math.sin(T * .8), -.12, .12) * (1 - m) + clamp(s.lx.x, -.16, .16) * m, lz = clamp(g.lz.x + idle * .008 * Math.sin(T * .63 + 1), -.12, .12) * (1 - m) + clamp(s.lz.x, -.16, .16) * m;
    o.position.x += lx * home.p.y * (1 - m); o.position.z += lz * home.p.y * (1 - m);
    // apart: a slow wave runs up through the floating layers
    const yaw = clamp(g.yaw.x, -9, 9) * b.twist * (1 - m) + (clamp(s.yaw.x, -26, 26) + idle * 2.6 * Math.sin(T * .55 + i * .8)) * m;
    q.setFromAxisAngle(UP, yaw * D); o.position.applyQuaternion(q); o.quaternion.premultiply(q);
    e.set((idle * 1.7 * Math.sin(T * .95 - i * .62) + s.lz.x * 40) * m * D, 0, (idle * 1.5 * Math.cos(T * .8 - i * .62) - s.lx.x * 40 + mid * (i % 2 ? 5 : -5)) * m * D); o.quaternion.premultiply(q.setFromEuler(e));
    o.userData.restY = o.position.y; if (i) o.position.y += idle * .03 * Math.sin(T * 1.15 - i * .62) * m;
    const sq = clamp(s.t.x < 0 ? s.t.x * .9 : s.t.v * .035, -.09, .09), fl = clamp(s.flop.x, -.16, .16) * b.flop + idle * m * b.flop * .022 * Math.sin(T * 1.15 - i * .62 - 1.1), je = (clamp(s.jelly.x, -.12, .12) * m + clamp(g.jelly.x, -.1, .1) * (1 - m)) * b.jelly;
    qi.copy(o.quaternion).invert();
    for (const mat of o.userData.mats) { const u = mat.userData.u; u.uApart.value = m; u.uT.value = T; u.uUp.value.copy(UP).applyQuaternion(qi); u.uLean.value.copy(v.set(lx, 0, lz)).applyQuaternion(qi); u.uSoft.value.set(sq, fl, je, idle); }
    if (k === 'caper') o.children.forEach((c, j) => { const d = c.userData; if (!d.h) return; const r = Math.sin(j * 2.1), tt = clamp(t + mid * r * .22, 0, 1.2);
      c.position.lerpVectors(d.h, d.a, tt); c.position.y += mid * (.12 + .22 * Math.abs(r)) + m * idle * .022 * Math.sin(T * 1.5 + j * 1.9) + Math.abs(g.jelly.x) * .12 * (1 - m) * Math.abs(r);
      e.set(mid * 3 * r + m * idle * .16 * Math.sin(T * .9 + j), m * idle * .3 * Math.sin(T * .5 + j * 2.3), mid * 2 * Math.cos(j)); c.quaternion.copy(d.q).premultiply(q.setFromEuler(e)); });
  }
  const set = x => order.forEach(k => { st[k].t.x = x; st[k].t.v = 0; });
  return { step, kick, set };
}
