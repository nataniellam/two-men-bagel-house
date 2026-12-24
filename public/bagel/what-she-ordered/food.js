// Food surfaces. Adds fine 3D grain, colour mottling, uneven shine and baked shade to a standard material.
import * as THREE from 'three';

const NOISE = /* glsl */`
float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+7.1; a*=.5; } return s; }
// distance to the nearest scattered point, and that point's random id
vec2 cell(vec3 p){ vec3 i=floor(p), f=fract(p); float d=9., id=0.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 g=vec3(x,y,z), o=h33(i+g); float q=length(g+o-f); if(q<d){d=q;id=h13(i+g+3.7);} } return vec2(d,id); }
`;
// Each recipe reads p (position on the piece, bagel = 2 wide), n (its normal there) and col; it sets col, hgt (relief) and rgh.
const PHOTO = `rgh = texture2D(uDetail, vMapUv).g;`; // colour, relief and shine all come from the baked photo surface
const RECIPES = {
  batter: PHOTO, bread: PHOTO, crust: PHOTO, cheese: PHOTO, sauce: PHOTO, pulp: PHOTO,
  onion: `
    float fine = fbm(p*60.), rim = 1.-abs(dot(normalize(vViewPosition), normalize(vNormal))); vec3 q = vec3(vLine.x*46., vLine.y*2.2, vLine.x*9.); float vein = fbm(q), broad = fbm(p*4.);
    col *= .9+.2*fine; col = mix(col, col*vec3(.72,.48,.70), smoothstep(.46,.72,vein)*.55); col = mix(col, vec3(.93,.86,.90), smoothstep(.42,.22,vein)*.14); col *= .86+.28*broad;
    col += col*vec3(1.,.8,.95)*rim*.18; hgt = vein*.004+fine*.0006; rgh = .22+.2*fine;`,
  caper: `
    float mid = fbm(p*26.), fine = fbm(p*110.); col = pow(col, vec3(.86))*vec3(.92,.95,.58); col *= .55+.55*mid; col = mix(col, vec3(.30,.25,.11), smoothstep(.55,.8,mid)*.35); hgt = mid*.006+fine*.0016; rgh = .34+.3*fine;`,
};
// How much light soaks through: tints the shadow edge so it glows warm instead of going grey.
const SOAK = { batter: ['#ffb250', .1], bread: ['#ffb56a', .28], crumb: ['#ffc27a', .28], crust: ['#ff8a3a', .14], cheese: ['#ffa818', .6], sauce: ['#fff0dc', .4], pulp: ['#e8c830', .6], bits: ['#f0d860', .6], onion: ['#ffd4ea', .45], caper: ['#9a8a30', .1] };

const BUMP = { batter: 2.4, bread: 2, crust: 2.6, cheese: 1, sauce: 1.2, pulp: 2.2 };
export function food(kind, src = {}, extra = {}) {
  const photo = !!src.roughnessMap;
  const m = new THREE.MeshPhysicalMaterial({ map: src.map || null, bumpMap: photo ? src.roughnessMap : null, bumpScale: BUMP[kind] || 1, normalMap: src.normalMap || null, vertexColors: !!src.vertexColors, side: src.side ?? THREE.FrontSide, roughness: 1, metalness: 0, ...extra });
  const u = { uPiece: { value: new THREE.Matrix4() }, uPieceN: { value: new THREE.Matrix3() }, uApart: { value: 0 }, uDetail: { value: src.roughnessMap || null }, uSoak: { value: new THREE.Color(SOAK[kind][0]).multiplyScalar(SOAK[kind][1]) } };
  m.userData.u = u; m.userData.kind = kind;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 shade; uniform mat4 uPiece; uniform mat3 uPieceN; uniform float uApart; ${kind === 'onion' ? 'attribute vec2 line; varying vec2 vLine;' : ''} varying vec3 vP; varying vec3 vNp; varying float vShade;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 fp = vec4(position, 1.); vec3 fn = normal;
      ${kind === 'onion' ? 'vLine = line;' : ''} vP = (uPiece * fp).xyz; vNp = uPieceN * fn; vShade = mix(shade.x, shade.y, uApart);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying vec3 vNp; varying float vShade; ${kind === 'onion' ? 'varying vec2 vLine;' : ''} uniform sampler2D uDetail; uniform vec3 uSoak; float fHgt, fRgh; ${NOISE}
      vec3 relief(vec3 pos, vec3 N, float h, float face){ vec3 sx=dFdx(pos), sy=dFdy(pos), r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1)*face;
        vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); float a=abs(det); g*=min(1., 1.1*a/max(length(g),1e-9)); return normalize(a*N-g); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 p=vP, n=normalize(vNp), col=diffuseColor.rgb; float hgt=0., rgh=.6; ${RECIPES[kind]} diffuseColor.rgb=clamp(col,0.,1.); fHgt=hgt; fRgh=clamp(rgh,.06,1.); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRgh;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      ${photo ? '' : 'normal = relief(-vViewPosition, normal, fHgt, faceDirection);'}`)
      .replace('#include <aomap_fragment>', `
      { float ao = clamp(vShade,0.,1.); vec3 c = diffuseColor.rgb;
        vec3 a=2.0404*c-.3324, b=-4.7951*c+.6417, d=2.7552*c+.6903; vec3 ma = max(vec3(ao), ((ao*a+b)*ao+d)*ao); // light bouncing between coloured surfaces
        reflectedLight.indirectDiffuse *= ma; float so = clamp(pow(dot(normal,normalize(vViewPosition))+ao, exp2(-16.*fRgh-1.))-1.+ao,0.,1.);
        reflectedLight.indirectSpecular *= so;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= so; clearcoatSpecularDirect *= smoothstep(.0,.38,ao);
        #endif
        reflectedLight.directSpecular *= smoothstep(.0,.38,ao); reflectedLight.directDiffuse *= mix(vec3(1.), ma, .35);
        #if NUM_DIR_LIGHTS > 0
          float w = dot(normal, directionalLights[0].direction); reflectedLight.directDiffuse += c * uSoak * smoothstep(-.7,.15,w) * smoothstep(.75,.0,w) * (.35+.65*ao) * directionalLights[0].color * .32;
        #endif
      }`);
  };
  m.customProgramCacheKey = () => 'food-' + kind;
  return m;
}
// Tell each material where its mesh sits inside the piece, so grain sticks to the food and matches in size everywhere.
export function anchor(piece) {
  piece.updateWorldMatrix(true, true); const inv = piece.matrixWorld.clone().invert();
  piece.traverse(m => { const u = m.isMesh && m.material.userData.u; if (!u) return; u.uPiece.value.multiplyMatrices(inv, m.matrixWorld); u.uPieceN.value.getNormalMatrix(u.uPiece.value); });
}
