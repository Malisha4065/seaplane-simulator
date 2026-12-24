// Millions of implied trees: instance grids that follow the camera, each tree placed by hash,
// kept or dropped by the land-cover map, and drawn as an impostor baked at eight view angles.
// Trees always stand at full height. At the edge of the whole range they fade in, blended over the finished ground.
import * as THREE from '../../lib/three.module.js';
import { U, mat, rt } from './common.js';

function rnd(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function conifer(R, pos, col, ox, oz, sc) {
  const quad = (a, b, c, d, s0, s1) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); col.push(s0, s0, s1, s0, s1, s1); }, H = sc;
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, b = (i + 1) / 6 * 6.283, r = .012 * H; quad([ox + Math.cos(a) * r, 0, oz + Math.sin(a) * r], [ox + Math.cos(b) * r, 0, oz + Math.sin(b) * r], [ox, H * .97, oz], [ox, H * .97, oz], .16, .2); }
  const tiers = 34; for (let t = 0; t < tiers; t++) { const u = t / tiers, y = H * (.10 + .89 * u), L = H * .185 * Math.pow(1 - u, .8) * (.75 + R() * .5) + .008 * H, n = 5 + (1 - u) * 6 | 0; for (let i = 0; i < n; i++) { const a = (i + R()) / n * 6.283 + t, c = Math.cos(a), s = Math.sin(a), w = L * .34, dr = L * (.25 + .35 * (1 - u)), l = L * (.7 + R() * .5), sh = .45 + .55 * u; const m = [ox + c * l * .55, y - dr * .3, oz + s * l * .55], e = [ox + c * l, y - dr, oz + s * l], b = [ox, y, oz]; quad([m[0] - s * w, m[1] - w * .35, m[2] + c * w], b, m, e, .32 * sh, .9 * sh + .12); quad(b, [m[0] + s * w, m[1] - w * .35, m[2] - c * w], e, m, .3 * sh, .85 * sh + .12); } }
}
function bake(r) {
  const A = 256, V = 8, target = rt(A * V, A * 3, { depthBuffer: true, type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 2 });
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'attribute float c;varying float s;varying vec3 p;void main(){s=c;p=(modelViewMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*vec4(p,1.);}', fragmentShader: 'varying float s;varying vec3 p;void main(){vec3 n=normalize(cross(dFdx(p),dFdy(p)));if(n.z<0.)n=-n;vec3 q=normalize(n+vec3(p.x*3.5,.35,.3));gl_FragColor=vec4(s,q.xy*.5+.5,1.);}' });
  const cam = new THREE.OrthographicCamera(-.52, .52, .52, -.52, .1, 10), cc = new THREE.Color(), ca = r.getClearAlpha(); r.getClearColor(cc); r.setClearColor(0x268080, 0); r.setRenderTarget(target); target.scissorTest = false; r.clear(); const auto = r.autoClear; r.autoClear = false;
  for (let v = 0; v < 3; v++) { const R = rnd(77 + v * 991), pos = [], col = []; if (v < 2) conifer(R, pos, col, 0, 0, .98); else for (let i = 0; i < 9; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * .34; conifer(R, pos, col, Math.cos(a) * d, Math.sin(a) * d, .5 + R() * .4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('c', new THREE.Float32BufferAttribute(col, 1)); const o = new THREE.Mesh(g, m), s = new THREE.Scene(); s.add(o);
    for (let k = 0; k < V; k++) { const e = k / (V - 1) * Math.PI / 2; cam.position.set(0, .5 + Math.sin(e) * 3, Math.cos(e) * 3); cam.up.set(0, Math.cos(e), -Math.sin(e)); cam.lookAt(0, .5, 0); cam.updateMatrixWorld(); target.viewport.set(k * A, v * A, A, A); r.setRenderTarget(target); r.render(s, cam); } g.dispose(); }
  r.autoClear = auto; r.setClearColor(cc, ca); r.setRenderTarget(null); return target.texture;
}
const VERT = `in vec2 blk; uniform vec4 uG; uniform sampler2D uAt; out vec2 vT; out vec3 vR; flat out vec4 vI; flat out vec3 vC; flat out vec4 vB; flat out vec3 vBx,vBy,vBz; flat out float vA;
// uG: spacing, inner fade radius, outer radius, clump width (0 for single trees)
void main(){
 int id=gl_InstanceID; vec2 g=vec2(float(id%BLK),float(id/BLK)); vec2 cell=blk+g; vec2 h=hash2(cell+uG.w*517.); vec2 w=(cell+.12+h*.76)*uG.x; vec2 rl=w-uCam.xz;
 float d=length(vec3(rl,uLodY)); gl_Position=vec4(2.,2.,2.,1.); vT=vec2(0.);vR=vec3(0.);vI=vec4(0.);vC=vec3(0.);vB=vec4(0.);vBx=vBy=vBz=vec3(0.);
 float edge=uG.z*(.9+.1*hash(cell+71.3)); float outer=smoothstep(edge,edge*.93,d); vA=uG.w>.5?smoothstep(uG.y*.67,uG.y*.77,d):1.; // clumps stay until the nearer trees in front of them are complete
#if defined(FADE)
 if(outer<=.01||outer>=.995)return; vA=outer;
#elif defined(LAST)
 if(outer<.995||vA<.01)return;
#else
 vA*=outer; if(vA<.01)return;
#endif
 if(max(abs(w.x),abs(w.y))>INNER*.5-10.)return;
 float cv=textureLod(uCover,w/INNER+.5,0.).r, bu=textureLod(uCover,w/INNER+.5,0.).g; float h3=hash(cell*1.7+3.1); if(cv<.32+h3*.42)return;
 vec3 n=textureLod(uN,w/INNER+.5,0.).xyz; vec2 nx=n.xy*2.-1.; if(dot(nx,nx)>.62)return;
 float y=heightAt(w); if(y<1.6)return;
 float alt=sat((y-900.)/800.); float H=mix(mix(20.,38.,h3),mix(7.,14.,h3),alt)*mix(1.,.55,sat(bu*2.)); float W=1.; float row=step(.5,h.x);
 if(uG.w>.5){ // a clump stands for a patch 21 m wide, so keep it off roads and clearings, which show as pale or brown ground
  vec3 q=textureLod(uColor,w/INNER+.5,0.).rgb; if(max(q.r,q.b)>q.g*1.03&&q.g>.10||q.g>.2)return; H=mix(24.,40.,h3)*mix(1.,.5,alt)*mix(1.,.55,sat(bu*2.));row=2.;W=uG.w;}
 vec3 c=vec3(rl.x,y-uCam.y-H*.04,rl.y); vec3 p=bend(c); vec3 tv=normalize(-(p+vec3(0.,H*.5,0.)));
 float el=asin(clamp(tv.y,0.,1.))/(PI*.5)*7.; vec3 rt=normalize(vec3(tv.z,0.,-tv.x)); if(abs(tv.y)>.999)rt=vec3(1.,0.,0.); vec3 up=normalize(cross(tv,rt));
 float fl=h.y>.5?1.:-1.; vec2 q=position.xy; vR=p+vec3(0.,H*.5,0.)+(rt*q.x*W+up*q.y)*H*1.04; vT=vec2(q.x*fl+.5,q.y+.5); vB=vec4(floor(el),min(floor(el)+1.,7.),fract(el),row);
 vC=textureLod(uColor,w/INNER+.5,1.5).rgb/2.2; vI=vec4(fl,h3,n.z,mix(1.,textureLod(uShadow,w/INNER+.5,0.).r,1.)*cloudShadow(vec3(w.x,y,w.y))); vBx=rt;vBy=up;vBz=tv;
 gl_Position=projectionMatrix*viewMatrix*vec4(vR,1.); }`;
const FRAG = `in vec2 vT; in vec3 vR; flat in vec4 vI; flat in vec3 vC; flat in vec4 vB; flat in vec3 vBx,vBy,vBz; flat in float vA; uniform sampler2D uAt; uniform vec4 uG;
vec4 at(float k){float x=uG.w>1.5?1.-abs(2.*vT.x-1.):vT.x; /* the widest clumps are a mirrored pair */ vec2 u=vec2((k+clamp(x,.01,.99))/8.,(vB.w+clamp(vT.y,.005,.995))/3.);return texture(uAt,u);}
void main(){
#ifdef FADE
#define FADED vA
#else
#define FADED 1.
 if(vA<.995&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>vA)discard; // between two sets a fine screen pattern is enough: the other set stands behind it
#endif
 vec4 a=mix(at(vB.x),at(vB.y),vB.z); if(a.a<.42)discard; if(uCam.y+vR.y<uClipY)discard; a/=a.a;
 vec2 n=a.gb*2.-1.; n.x*=vI.x; vec3 N=normalize(vBx*n.x+vBy*n.y+vBz*sqrt(max(.05,1.-dot(n,n)))); N=normalize(N+vec3(0.,.25,0.));
 vec3 al=max(vC,vec3(.012,.02,.012)); al*=min(1.,.045/dot(al,vec3(.3,.6,.1))); al=mix(al,vec3(dot(al,vec3(.33)))*vec3(.75,1.1,.6),.25)*(.65+vI.y*.7)*(.35+a.r*1.75);
 float tr=pow(sat(dot(-vBz,uSun)),4.)*.6; vec3 c=al*(uSunCol*vI.w*(max(dot(N,uSun),0.)*1.05+.12+tr)*(.35+a.r*.75)+mix(uSkyDn,uSkyUp,N.y*.5+.5)*(.35+a.r*.75)*vI.z);
 o_=vec4(aerial(c,vR),FADED); }`;

const MID = 2600;
export class Forest {
  constructor(r, q) {
    this.group = new THREE.Group(); const at = { value: bake(r) };
    this.sets = [[8.5, 16, q.tree1, 0], [21, 32, MID, 1.25], [34, 32, q.tree2[2], 2.1]].map(([s, K, max, clump], k) => {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = K * K;
      const last = k === 2, G = new THREE.Vector4(s, 0, max, clump), make = fade => mat({ uniforms: { uG: { value: G }, uAt: at, blkU: { value: new THREE.Vector2() } }, defines: { BLK: K, ...(last && { LAST: 1 }), ...(fade && { FADE: 1 }) }, transparent: fade, depthWrite: !fade, vertexShader: VERT.replace('in vec2 blk;', 'uniform vec2 blkU;').replace('blk+g', 'blkU+g'), fragmentShader: FRAG });
      const solid = make(false), fade = last && make(true), n = Math.ceil(max / (s * K)) + 1, list = [];
      const add = (m, u, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.onBeforeRender = () => { m.uniforms.blkU.value.set(u.bx, u.bz); m.uniformsNeedUpdate = true; }; this.group.add(o); return o; };
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { if (Math.hypot(i, j) > n + .8) continue; const u = { i, j, bx: 0, bz: 0 }; u.solid = add(solid, u, 10); if (last) u.fade = add(fade, u, 101); /* after the water, so a half-faded tree never hides it */ list.push(u); }
      return { K, B: s * K, G, list, last };
    });
    this.fr = new THREE.Frustum(); this.sp = new THREE.Sphere(new THREE.Vector3(), 1); this.m4 = new THREE.Matrix4(); this.range(q.tree1, q.tree2[1]);
  }
  // single trees out to near, then clumps, then sparser and wider clumps from MID out to far
  range(near, far) { U.uTreeR.value.set(near, far); const [a, b, c] = this.sets, mid = Math.min(MID, far * .6); a.G.z = b.G.y = near; b.G.z = c.G.y = mid; c.G.z = far; }
  update(camera, cp, loc) {
    this.m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.m4, camera.coordinateSystem, camera.reversedDepth); let n = 0; const ly = U.uLodY.value;
    for (const { K, B, G, list, last } of this.sets) {
      const X = Math.floor(cp.x / B), Z = Math.floor(cp.z / B), a = G.y, b = G.z;
      for (const u of list) {
        u.bx = (X + u.i) * K; u.bz = (Z + u.j) * K; const x = (X + u.i + .5) * B, z = (Z + u.j + .5) * B, dx = x - cp.x, dz = z - cp.z, d = Math.hypot(dx, dz), lo = Math.hypot(Math.max(0, d - B * .75), ly), hi = Math.hypot(d + B * .75, ly); let v = lo < b && hi > a * .67;
        if (v) { const h = loc.ground(x, z); if (h < (K > 16 ? -90 : -25)) v = false; else { this.sp.center.set(dx, h - cp.y + 15, dz); this.sp.radius = B * 1.05 + 25; v = this.fr.intersectsSphere(this.sp); } }
        u.solid.renderOrder = 10 + d / 5000; /* nearest first, so hidden trees cost little */ u.solid.visible = v && lo < (last ? b * .93 : b); if (last) u.fade.visible = v && hi > b * .83; if (v) n++;
      }
    }
    this.count = n;
  }
}
