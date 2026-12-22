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
const RECIPES = {
  batter: `
    float big = fbm(p*2.6+3.), mid = fbm(p*9.), fine = fbm(p*46.);
    vec2 b = cell(p*20.), t = cell(p*52.);
    float blister = smoothstep(.34,.0,b.x)*step(.62,b.y), pin = smoothstep(.3,.05,t.x)*step(.8,t.y);
    float fry = smoothstep(.36,.68,big*.72+mid*.34);
    { float l=dot(col,vec3(.3,.6,.1)); col = mix(col, l*vec3(1.70,.86,.11), .5); }
    col *= mix(vec3(1.28,1.30,1.25), vec3(.80,.56,.32), fry);
    col *= .9 + .22*fine; col = mix(col, col*vec3(1.3,1.35,1.5)+.03, pin*.55); col *= 1. - .18*blister;
    hgt = mid*.010 + fine*.0042 + blister*.006 + pin*.0022;
    rgh = .13 + .36*fine + .16*(1.-mid) - .08*blister;`,
  bread: `
    float big = fbm(p*3.), mid = fbm(p*11.), fine = fbm(p*60.); vec2 b = cell(p*vec3(26.,34.,26.)), s = cell(p*30.+5.), t = cell(p*44.+2.);
    float top = smoothstep(.55,.85,n.y)*smoothstep(.28,.36,p.y), side = 1.-top;
    float pore = smoothstep(.42,.1,b.x)*step(.45,b.y)*top, pin = smoothstep(.26,.06,t.x)*step(.86,t.y)*side;
    vec3 skin = mix(vec3(.80,.655,.40), vec3(.90,.80,.585), smoothstep(.3,.68,big*.6+mid*.45)); // pale, floury, uneven
    skin = mix(skin, vec3(.66,.44,.19), smoothstep(.05,.0,p.y+.05*(mid-.5))*.4);
    float soak = side*smoothstep(-.10,.09,p.y-.36+.24*(fbm(p*vec3(5.,1.6,5.)+4.)-.5)); // juice running in from the sambal
    vec3 toast = col*mix(vec3(1.03,1.0,.93), vec3(.90,.80,.62), smoothstep(.42,.72,big)*.55); toast = mix(toast*(1.-.38*pore), vec3(.16,.09,.04), smoothstep(.2,.08,s.x)*step(.86,s.y)*.8);
    col = mix(toast, mix(skin, col, .1), side)*(.94+.12*fine); col *= 1.-.22*pin; col = mix(col, col*vec3(.86,.72,.30), soak*.8);
    hgt = mid*.005 + fine*.0024 - pore*.012 - pin*.004; rgh = mix(.84+.14*fine, .34+.2*fine, soak*.8);`,
  crumb: `
    float mid = fbm(p*16.), fine = fbm(p*70.); vec2 b = cell(p*24.), c = cell(p*52.), s = cell(p*26.+9.);
    float pore = max(smoothstep(.45,.12,b.x)*step(.5,b.y), .6*smoothstep(.42,.1,c.x)*step(.35,c.y));
    col *= vec3(1.08,1.02,.86)*(.92+.16*fine); col *= 1.-.3*pore; col = mix(col, vec3(.07,.05,.03), smoothstep(.17,.09,s.x)*step(.72,s.y)*.85);
    hgt = mid*.007 + fine*.005 - pore*.016; rgh = .9;`,
  crust: `
    float big = fbm(p*2.4+1.), mid = fbm(p*12.), fine = fbm(p*58.); vec2 b = cell(p*17.), t = cell(p*40.);
    float bl = smoothstep(.42,.1,b.x)*step(.45,b.y), tb = smoothstep(.4,.1,t.x)*step(.5,t.y);
    float l = dot(col, vec3(.3,.6,.1)); vec3 flat_ = mix(vec3(.40,.165,.038), vec3(.70,.40,.135), smoothstep(.3,.7,big*.7+mid*.35));
    col = mix(flat_*(.72+.9*l), col, .38); col = mix(col, vec3(.80,.60,.33), smoothstep(.13,.0,p.y)*.7);
    col *= .92+.16*fine; col = mix(col, col*1.28+.02, bl*.45+tb*.3);
    hgt = mid*.006 + fine*.0022 + bl*.008 + tb*.003; rgh = .27+.28*fine+.12*mid;`,
  cheese: `
    float big = fbm(p*2.2), mid = fbm(p*7.), fine = fbm(p*64.); vec2 b = cell(p*9.);
    float pit = smoothstep(.16,.04,b.x)*step(.8,b.y), thin = smoothstep(.62,.78,max(abs(p.x),abs(p.z)));
    col = mix(vec3(.98,.47,.008), vec3(1.,.60,.026), smoothstep(.3,.7,big*.6+mid*.4)); col = mix(col, vec3(1.,.70,.06), thin*.6); col *= .97+.05*fine; col *= 1.-.2*pit; col *= mix(vec3(1.), vec3(.93,.70,.25), vShade*vShade); // deeper where the light is strong
    hgt = big*.02 + mid*.006 + fine*.0007 - pit*.004; rgh = .34+.2*mid+.12*fine;`,
  sauce: `
    float mid = fbm(p*7.), fine = fbm(p*40.); float l = dot(col, vec3(.3,.6,.1));
    vec3 q = p + .03*(vec3(vn(p*12.), vn(p*12.+5.), vn(p*12.+9.))-.5); vec2 e1 = cell(q*vec3(13.,46.,46.)), e2 = cell(vec3(q.x+q.y, q.y-q.x, q.z)*vec3(12.,40.,40.)+4.), e3 = cell(q*vec3(44.,44.,14.)+8.); float herb = max(max(smoothstep(.34,.2,e1.x)*step(.86,e1.y), smoothstep(.34,.2,e2.x)*step(.88,e2.y)), smoothstep(.34,.2,e3.x)*step(.88,e3.y));
    col = mix(vec3(.93,.915,.86), col, smoothstep(.42,.12,l)*.8); col = mix(col, vec3(.13,.19,.07), herb*.72);
    hgt = mid*.022 + fine*.0025 + herb*.003; rgh = .20+.24*fine+.2*herb;`,
  pulp: `
    p += vec3(0.,uT*.010,0.)+.012*sin(uT*.35+p.zxy*7.); float big = fbm(p*4.), mid = fbm(p*13.), fine = fbm(p*55.), fib = fbm(p*vec3(38.,26.,30.)+mid*3.); vec2 b = cell(p*24.);
    float rim = 1.-abs(dot(normalize(vViewPosition), normalize(vNormal)));
    col *= mix(vec3(.72,.69,.55), vec3(1.3,1.24,1.1), smoothstep(.28,.72,mid*.65+fib*.4)); col *= .8+.4*big; // cloudy, see-through flesh
    col = mix(col, vec3(.62,.47,.10), smoothstep(.3,.06,b.x)*step(.72,b.y)*.5); col += col*vec3(1.,.85,.3)*rim*rim*.5; col *= mix(vec3(1.), vec3(.70,.74,.5), vShade*vShade);
    hgt = mid*.010 + fib*.0035 + fine*.0008; rgh = .16+.2*fine+.1*mid;`,
  bits: `
    float mid = fbm(p*24.), fine = fbm(p*80.); col *= .74+.5*mid; hgt = mid*.004+fine*.0008; rgh = .14+.2*fine;`,
  onion: `
    float mid = fbm(p*10.), fine = fbm(p*70.), a = atan(p.z,p.x), vein = fbm(vec3(a*34., p.y*5., length(p.xz)*9.)); col *= .93+.12*fine; col = mix(col, col*vec3(.74,.55,.74), smoothstep(.45,.75,vein)*.45); col = mix(col, vec3(.9,.83,.88), smoothstep(.42,.2,vein)*.16); hgt = mid*.003+fine*.0009; rgh = .18+.22*fine;`,
  caper: `
    float mid = fbm(p*30.), fine = fbm(p*110.); col = dot(col,vec3(.4,.5,.1))*vec3(1.26,1.08,.42)*.64+vec3(.012,.009,.003); col *= .55+.8*mid; hgt = mid*.010+fine*.0024; rgh = .5+.25*fine;`,
};
// Soft shapes, worked out in the piece's own space: lean, squash, drooping ends, jelly ripples; the sambal also creeps downhill.
const SOFT = /* glsl */`
uniform mat4 uPiece; uniform mat4 uPieceI; uniform vec3 uUp, uLean; uniform vec4 uSoft; uniform float uT;
float ripple(vec3 p){ return sin(p.x*6.+uT*2.)*cos(p.z*5.-uT*1.6) + .5*sin(p.x*11.-p.z*9.+uT*2.6); }
vec3 soften(vec3 p){
  float h = dot(p,uUp); vec3 r = p-uUp*h; float up = smoothstep(-.02,.22,h);
  vec3 o = p + uLean*h + uUp*h*uSoft.x - r*uSoft.x*.5 - uUp*uSoft.y*dot(r,r) + uUp*(uSoft.z*.35+uSoft.w*WET*.0035)*ripple(p)*mix(1.,up,.7);
  #ifdef OOZE
    float hang = smoothstep(.0,-.26,p.y), a = atan(p.z,p.x); o.y -= hang*(uSoft.w*.022*(sin(uT*.7+a*5.)+.6*sin(uT*.43+a*11.)) + uSoft.z*.5); o.xz *= 1.+hang*uSoft.z*.12;
  #endif
  return o; }
vec3 softenN(vec3 p, vec3 n){ // tilt the normal to follow the bend
  vec3 r = p-uUp*dot(p,uUp); float a = uSoft.z*.35+uSoft.w*WET*.0035, e = .02, f = ripple(p); vec3 g = vec3(ripple(p+vec3(e,0,0))-f, 0., ripple(p+vec3(0,0,e))-f)/e*a - 2.*uSoft.y*r;
  return normalize(n - uUp*dot(n,uLean) - g*dot(n,uUp)); }
`;
const WET = { sauce: 1, pulp: .8, bits: .8 };
function bend(s, kind, normals) {
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      #define WET ${(WET[kind] || 0).toFixed(1)}
      ${kind === 'pulp' || kind === 'bits' ? '#define OOZE' : ''}
      ${SOFT}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      ${kind === 'caper' ? '' : 'transformed = (uPieceI * vec4(soften((uPiece * vec4(position, 1.)).xyz), 1.)).xyz;'}`);
  if (normals && kind !== 'caper') s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      objectNormal = normalize(transpose(mat3(uPiece)) * softenN((uPiece * vec4(position, 1.)).xyz, normalize(uPieceN * objectNormal)));`);
}
// How much light soaks through: tints the shadow edge so it glows warm instead of going grey.
const SOAK = { batter: ['#ffa030', .2], bread: ['#ffb56a', .28], crumb: ['#ffc27a', .28], crust: ['#ff8a3a', .14], cheese: ['#ffa818', .6], sauce: ['#fff0dc', .4], pulp: ['#e8c830', .6], bits: ['#f0d860', .6], onion: ['#ffc4ea', .4], caper: ['#9a8a30', .1] };

export function food(kind, src = {}, extra = {}) {
  const m = new THREE.MeshPhysicalMaterial({ map: src.map || null, normalMap: src.normalMap || null, vertexColors: !!src.vertexColors, side: src.side ?? THREE.FrontSide, roughness: 1, metalness: 0, ...extra });
  const u = { uPiece: { value: new THREE.Matrix4() }, uPieceN: { value: new THREE.Matrix3() }, uPieceI: { value: new THREE.Matrix4() }, uApart: { value: 0 }, uT: { value: 0 }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uLean: { value: new THREE.Vector3() }, uSoft: { value: new THREE.Vector4() }, uSoak: { value: new THREE.Color(SOAK[kind][0]).multiplyScalar(SOAK[kind][1]) } };
  m.userData.u = u; m.userData.kind = kind;
  if (kind !== 'caper') { const d = m.userData.soft = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: m.side }); d.onBeforeCompile = s => { Object.assign(s.uniforms, u); bend(s, kind, false); }; d.customProgramCacheKey = () => 'soft-' + kind; }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 shade; uniform mat3 uPieceN; uniform float uApart; varying vec3 vP; varying vec3 vNp; varying float vShade;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 fp = vec4(position, 1.); vec3 fn = normal;
      vP = (uPiece * fp).xyz; vNp = uPieceN * fn; vShade = mix(shade.x, shade.y, uApart);`);
    bend(s, kind, true);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying vec3 vNp; varying float vShade; uniform vec3 uSoak; uniform float uT; float fHgt, fRgh; ${NOISE}
      vec3 relief(vec3 pos, vec3 N, float h, float face){ vec3 sx=dFdx(pos), sy=dFdy(pos), r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1)*face;
        vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); float a=abs(det); g*=min(1., 1.1*a/max(length(g),1e-9)); return normalize(a*N-g); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 p=vP, n=normalize(vNp), col=diffuseColor.rgb; float hgt=0., rgh=.6; ${RECIPES[kind]} diffuseColor.rgb=clamp(col,0.,1.); fHgt=hgt; fRgh=clamp(rgh,.06,1.); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRgh;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = relief(-vViewPosition, normal, fHgt, faceDirection);`)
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
  piece.traverse(m => { const u = m.isMesh && m.material.userData.u; if (!u) return; u.uPiece.value.multiplyMatrices(inv, m.matrixWorld); u.uPieceI.value.copy(u.uPiece.value).invert(); u.uPieceN.value.getNormalMatrix(u.uPiece.value); });
}
