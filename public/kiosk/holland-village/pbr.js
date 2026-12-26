// PBR materials shared by the Punggol, Novena and Joo Chiat models. The sets are made by kiosk-pbr.py:
// NAME.webp colour, NAME-n.webp normal, NAME-orm.webp packed (R occlusion, G roughness, B metalness).
export function pbrKit(THREE, texLoader, base = 'assets/pbr/') {
  const LITE = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;
  // copies of a texture share one image; phones get the normal and packed maps at half size
  const sheets = new Map();
  const sheet = (name, srgb = false) => {
    let e = sheets.get(name);
    if (!e) {
      e = { ready: false, copies: [] }; sheets.set(name, e);
      e.tex = texLoader.load(base + name + '.webp', (t) => {
        if (LITE && !srgb) { const i = t.image, c = document.createElement('canvas'); c.width = i.width >> 1; c.height = i.height >> 1; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); t.source.data = c; }
        e.ready = true; t.needsUpdate = true; for (const k of e.copies) k.needsUpdate = true;
      });
    }
    const t = e.tex.clone(); if (!e.ready) t.version = 0; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    e.copies.push(t); if (e.ready) t.needsUpdate = true; return t;
  };
  // normal + packed maps. rpt = repeats per UV unit (a metre on most parts), off = UV offset
  const relief = (name, rpt = [1, 1], depth = 1, off = [0, 0]) => {
    const at = (t) => { t.repeat.set(...rpt); t.offset.set(...off); return t; }, orm = at(sheet(name + '-orm'));
    return { normalMap: at(sheet(name + '-n')), normalScale: new THREE.Vector2(depth, depth), aoMap: orm, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1 };
  };
  // whole material. bare = no colour map, just the tint
  const pbr = (name, k = 1, { depth = 1, bare = false, ...o } = {}) => {
    const rpt = Array.isArray(k) ? k : [k, k], p = relief(name, rpt, depth);
    if (!bare) { p.map = sheet(name, true); p.map.repeat.set(...rpt); }
    const m = new THREE.MeshStandardMaterial({ ...p, ...o }); m.userData.metric = true; return m;
  };
  // give plain boxes, cylinders and rings that use these materials UVs in metres, so texture scale is the same everywhere
  const seen = new WeakSet();
  const fit = (root) => root.traverse((o) => {
    const g = o.geometry; if (!o.isMesh || !g || seen.has(g) || g.userData.metric || !(Array.isArray(o.material) ? o.material.every((m) => m.userData.metric) : o.material.userData.metric)) return;
    seen.add(g); const q = g.parameters, uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal; if (!q || !uv) return;
    if (g.type === 'BoxGeometry') for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)); if (x >= y && x >= z) uv.setXY(i, p.getZ(i), p.getY(i)); else if (y >= z) uv.setXY(i, p.getX(i), p.getZ(i)); else uv.setXY(i, p.getX(i), p.getY(i)); }
    else if (g.type === 'CylinderGeometry') { const c = Math.PI * (q.radiusTop + q.radiusBottom); for (let i = 0; i < p.count; i++) { if (Math.abs(n.getY(i)) > 0.95) uv.setXY(i, p.getX(i), p.getZ(i)); else uv.setXY(i, uv.getX(i) * c, uv.getY(i) * q.height); } }
    else if (g.type === 'TorusGeometry') for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i) * q.radius * q.arc, uv.getY(i) * q.tube * 6.283);
    else if (g.type === 'PlaneGeometry') for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i) * q.width, uv.getY(i) * q.height);
    uv.needsUpdate = true;
  });
  // grey height canvas -> normal and packed maps (leaf veins)
  const fromHeight = (src, k = 1.5, rough = [150, 62]) => {
    const w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data;
    const at = (x, y) => d[(Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4] / 255, blur = (x, y) => (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1) + at(x, y) * 2) / 6;
    const mk = (px) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) im.data.set([...px(x, y), 255], (y * w + x) * 4); g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; };
    const normalMap = mk((x, y) => { const a = (blur(x + 1, y) - blur(x - 1, y)) * k, b = (blur(x, y + 1) - blur(x, y - 1)) * k, q = 1 / Math.hypot(a, b, 1); return [(-a * q * 0.5 + 0.5) * 255, (b * q * 0.5 + 0.5) * 255, (q * 0.5 + 0.5) * 255]; });
    const orm = mk((x, y) => { const v = blur(x, y); return [170 + v * 85, rough[0] - v * rough[1], 0]; });
    return { normalMap, aoMap: orm, roughnessMap: orm, roughness: 1 };
  };
  // project a set onto a mesh from three sides in world space, for scanned models whose own UVs are a patchwork
  const project = (mat, name, tile, { depth = 1, tint = 1 } = {}) => {
    const U = { tC: { value: sheet(name, true) }, tN: { value: sheet(name + '-n') }, tO: { value: sheet(name + '-orm') } };
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTP; varying vec3 vTN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTP = (modelMatrix * vec4(position, 1.0)).xyz; vTN = mat3(modelMatrix) * objectNormal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vTP; varying vec3 vTN; uniform sampler2D tC, tN, tO;
        vec3 tW; vec2 tX, tY, tZ; float tK;
        vec3 tri(sampler2D t) { return texture2D(t, tX).rgb * tW.x + texture2D(t, tY).rgb * tW.y + texture2D(t, tZ).rgb * tW.z; }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        tW = pow(abs(normalize(vTN)), vec3(8.0)); tW /= tW.x + tW.y + tW.z;
        tX = vTP.zy / ${tile.toFixed(3)}; tY = vTP.xz / ${tile.toFixed(3)}; tZ = vTP.xy / ${tile.toFixed(3)};
        tK = smoothstep(0.02, 0.10, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)));   // dark parts are painted metal: hardly any stone in them
        { float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); tK *= 1.0 - 0.85 * smoothstep(0.42, 0.62, (hi - lo) / max(hi, 0.001)); }   // nor in the oak edge
        vec3 tO3 = tri(tO), tC3 = tri(tC) / 0.27;
        diffuseColor.rgb *= mix(vec3(1.0), tC3 * mix(0.75, 1.0, tO3.r), tK * ${tint.toFixed(2)});`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.55, tO3.g, tK);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 w = normalize(vTN) * faceDirection; float k = ${depth.toFixed(2)} * mix(0.2, 1.0, tK);
          vec3 a = texture2D(tN, tX).xyz * 2.0 - 1.0, b = texture2D(tN, tY).xyz * 2.0 - 1.0, c = texture2D(tN, tZ).xyz * 2.0 - 1.0;
          normal = normalize((viewMatrix * vec4(w + (vec3(0.0, a.y, a.x) * tW.x + vec3(b.x, 0.0, b.y) * tW.y + vec3(c.xy, 0.0) * tW.z) * k, 0.0)).xyz); }`);
    };
    mat.needsUpdate = true;
  };
  return { sheet, relief, pbr, fit, fromHeight, project, LITE };
}
