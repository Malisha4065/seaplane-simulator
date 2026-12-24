// Volumetric cumulus, marched at reduced resolution. Each frame samples slightly different points, and a
// second pass follows the clouds from frame to frame and builds those points into a picture twice as sharp.
import * as THREE from '../../lib/three.module.js';
import { U, fsMat, pass, rt } from './common.js';

function noise3D(n = 64) { // R: billowy base, G: erosion detail (both tile)
  let s = 4242; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const worley = f => { const p = new Float32Array(f * f * f * 3); for (let i = 0; i < p.length; i++) p[i] = R(); return (x, y, z) => { x *= f; y *= f; z *= f; const i = x | 0, j = y | 0, k = z | 0; let m = 9; for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const o = (((k + c + f) % f) * f + ((j + b + f) % f)) * f + ((i + a + f) % f), X = i + a + p[o * 3] - x, Y = j + b + p[o * 3 + 1] - y, Z = k + c + p[o * 3 + 2] - z, d = X * X + Y * Y + Z * Z; if (d < m) m = d; } return 1 - Math.min(1, Math.sqrt(m)); }; };
  const a = worley(4), b = worley(8), c = worley(13), d = worley(20), o = new Uint8Array(n * n * n * 2);
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n, y = j / n, z = k / n, q = ((k * n + j) * n + i) * 2; o[q] = 255 * (a(x, y, z) * .6 + b(x, y, z) * .28 + c(x, y, z) * .12); o[q + 1] = 255 * (b(z, x, y) * .35 + c(x, y, z) * .35 + d(x, y, z) * .3); }
  const t = new THREE.Data3DTexture(o, n, n, n); t.format = THREE.RGFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
function coverMap(n = 256) { const d = new Uint8Array(n * n * 4); let s = 90210; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, L = [3, 6, 12, 24, 48].map(f => { const g = Array.from({ length: f * f }, R); return (x, y) => { const X = x * f, Y = y * f, i = X | 0, j = Y | 0; let a = X - i, b = Y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const i1 = (i + 1) % f, j1 = (j + 1) % f; return (g[j * f + i] * (1 - a) + g[j * f + i1] * a) * (1 - b) + (g[j1 * f + i] * (1 - a) + g[j1 * f + i1] * a) * b; }; });
  const v = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) v[j * n + i] = [.22, .24, .26, .18, .1].reduce((a, w, k) => a + w * L[k](i / n, j / n), 0); const so = Float32Array.from(v).sort(); // equalise so "coverage" means coverage
  for (let i = 0; i < v.length; i++) { let lo = 0, hi = so.length; while (lo < hi) { const m = lo + hi >> 1; so[m] < v[i] ? lo = m + 1 : hi = m; } d[i * 4] = 255 * lo / so.length; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }

export const CATMULL = /* glsl */`
vec4 crisp(sampler2D t,vec2 uv,vec2 px){vec2 p=uv/px,c=floor(p-.5)+.5,f=p-c;vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2;
 vec2 a=(c-1.)*px,b=(c+w2/w)*px,d=(c+2.)*px; vec4 o=textureLod(t,vec2(b.x,a.y),0.)*w.x*w0.y+textureLod(t,vec2(a.x,b.y),0.)*w0.x*w.y+textureLod(t,b,0.)*w.x*w.y+textureLod(t,vec2(d.x,b.y),0.)*w3.x*w.y+textureLod(t,vec2(b.x,d.y),0.)*w.x*w3.y;
 float k=w.x*w0.y+w0.x*w.y+w.x*w.y+w3.x*w.y+w.x*w3.y; return max(o/k,0.);}
`;
export class Clouds {
  constructor(q) {
    U.uCloudMap.value = coverMap(); this.q = q;
    this.m = fsMat(`layout(location=1) out vec4 o1;uniform sampler3D n3;uniform sampler2D uDepth;uniform mat4 uInv;uniform vec2 uPz,uPx,uJit;uniform float uRoll;
float cov; float dens(vec3 p,float lod){cov=0.;float h=(p.y-uCloud.y)/uCloud.z;if(h<=0.||h>=1.)return 0.;float c=cloudCover(p.xz)-(1.-uCloud.x);if(c<=0.)return 0.;cov=1.;c=min(1.,c*2.6);
 float top=smoothstep(1.,.35+.3*(1.-c),h/(.35+.65*c)); float shape=smoothstep(0.,.07,h)*top; vec3 q=vec3(p.xz+uCloudOff,p.y*1.3).xzy; float b=texture(n3,q/3100.).r; float d=sat((b*1.25+c*.62-.72)*shape*1.9-(1.-shape)*.25);
 if(d>0.&&lod<1.){float e=texture(n3,q/640.+vec3(0.,uTime*.0004,0.)).g; float f=.32*smoothstep(.12,0.,lod); if(f>0.)e=mix(e,texture(n3,(q.yzx+q*.31)/223.-vec3(0.,uTime*.0009,0.)).g,f); // wisps, close by only
  d=sat((d-(1.-d)*e*.62)*1.5);} return d*d*.075+d*.012;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){ o_=vec4(0.,0.,0.,1.); o1=vec4(20.); if(uCloud.x<.01)return; vec2 uv=vUv+uJit*uPx; vec4 f=uInv*vec4(uv*2.-1.,uRev>.5?1e-4:.99,1.); vec3 v=normalize(f.xyz/f.w);
 // march to the farthest thing in the pixel; the final pass cuts clouds off cleanly at nearer ridges
 float z=0.; for(int i=0;i<4;i++){float dp=textureLod(uDepth,uv+(vec2(float(i&1),float(i>>1))-.5)*uPx,0.).r; float nd=uRev>.5?dp:dp*2.-1.; float zz=abs(-uPz.y/(nd+uPz.x)); if((uRev>.5&&dp<=0.)||(uRev<.5&&dp>=1.)||zz<400.)zz=1e9; z=max(z,zz); }
 float vz=dot(v,normalize((uInv*vec4(0.,0.,uRev>.5?1e-4:.99,1.)).xyz)); float mx=z/max(vz,.05);
 float y0=uCam.y,b0=uCloud.y,b1=uCloud.y+uCloud.z; float dy=v.y; float bend2=1./14650000.;
 // follow the curved layer approximately
 float t0,t1; if(abs(dy)<1e-4)dy=1e-4; float ta=(b0-y0)/dy,tb=(b1-y0)/dy; t0=min(ta,tb);t1=max(ta,tb); if(y0>b0&&y0<b1){t0=0.;t1=max(ta,tb);} if(t1<0.)return; t0=max(t0,0.); o1=vec4(min(t0+300.,60000.)*.001); t1=min(min(t1,mx),t0+16000.); if(t0>60000.||t1<=t0)return;
 int N=${q.cloudSteps}; float L=t1-t0, st=max(L/float(N),55.); float t=t0+min(st*.5,40.+t0*.06)*fract(ign(gl_FragCoord.xy)+uRoll); vec3 S=vec3(0.); float T=1.,wd=0.,wt=0.; float mu=dot(v,uSun);
 float ph=mix((1.-.36)/pow(1.36-1.2*mu,1.5),(1.-.0625)/pow(1.0625+.5*mu,1.5),.45)*.8/(4.*PI)*4.6;
 for(int i=0;i<N*2;i++){ if(t>t1||T<.02)break; vec3 p=uCam+v*t; p.y+=dot(v.xz,v.xz)*t*t*bend2; float lod=smoothstep(1500.,20000.,t), d=dens(p,lod), dt=cov>.5?min(st*(.5+.35*lod),40.+t*.06):min(st,90.+t*.12); // short steps close by and wherever there is cloud
  if(d>.0004){ float o=0.,s=45.; for(int k=0;k<4;k++){o+=dens(p+uSun*s,1.)*s*1.1;s*=1.9;} float h=sat((p.y-uCloud.y)/uCloud.z);
   float li=exp(-o*.6)+.42*exp(-o*.12); float pw=1.-exp(-d*220.); vec3 lit=uSunCol*(li*ph*mix(.65,1.,pw)*3.1+.10*li)+uSkyUp*(.62+.5*h)+uSkyDn*(1.-h)*1.2;
   float a=1.-exp(-d*dt*.85); S+=T*a*lit; wd+=T*a*t; wt+=T*a; T*=1.-a; }
  t+=dt; }
 T=sat((T-.02)/.98);
 if(wt>0.){float d=wd/wt; vec3 c=S/max(wt,1e-3); c=aerial(c,v*d); S=c*(1.-T); float fd=smoothstep(60000.,30000.,d); S*=fd; T=mix(1.,T,fd); o1=vec4(d*.001);} o_=vec4(S,T); }`,
      { n3: { value: noise3D() }, uDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uPz: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() }, uJit: { value: new THREE.Vector2() }, uRoll: { value: 0 } });
    // sharpen over time: find where this bit of cloud was last frame, keep it if it still fits what is seen now
    this.am = fsMat(`layout(location=1) out vec4 o1;uniform sampler2D cur,curD,his;uniform mat4 uInv,uPrev;uniform vec3 uMove;uniform vec2 uPx,uHx,uJit;uniform float uKeep;${CATMULL}
void main(){ vec2 p=vUv/uPx-uJit,i=floor(p),d=p-i-.5; vec4 a=vec4(0.),m=vec4(0.),s=vec4(0.),g=vec4(0.);float w=0.,wg=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y);vec4 c=textureLod(cur,(i+.5+o)*uPx,0.);float k=exp(-dot(o-d,o-d)*2.6);a+=c*k;w+=k;k=exp(-dot(o-d,o-d)*.7);g+=c*k;wg+=k;m+=c;s+=c*c;} a/=w;m/=9.;s=sqrt(max(s/9.-m*m,0.));
 float z=textureLod(curD,(i+.5)*uPx,0.).r,e=uRev>.5?1e-4:.99; vec4 f=uInv*vec4(vUv*2.-1.,e,1.),g0=uInv*vec4(0.,0.,e,1.); vec3 r=normalize(f.xyz/f.w); o1=vec4(z*dot(r,normalize(g0.xyz/g0.w))); vec4 q=uPrev*vec4(r*z*1000.+uMove,1.); vec2 h=q.xy/q.w*.5+.5;
 if(uKeep<.5||q.w<=0.||any(lessThan(h,vec2(0.)))||any(greaterThan(h,vec2(1.)))){o_=g/wg;return;} // just came into view: start from a smooth guess
 vec4 b=clamp(crisp(his,h,uHx),m-s*1.4,m+s*1.4); o_=mix(b,mix(a,textureLod(cur,(i+.5)*uPx,0.),.35),mix(.025,.13,exp(-dot(d,d)*9.))); }`,
      { cur: { value: null }, curD: { value: null }, his: { value: null }, uInv: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() }, uMove: { value: new THREE.Vector3() }, uPx: { value: new THREE.Vector2() }, uHx: { value: new THREE.Vector2() }, uJit: { value: new THREE.Vector2() }, uKeep: { value: 0 } });
    const near = { count: 2 }; this.t = rt(4, 4, near); this.h = [rt(4, 4, near), rt(4, 4, near)]; for (const t of [this.t, ...this.h]) t.textures[1].format = THREE.RedFormat;
    this.n = 0; this.last = null; this.vp = new THREE.Matrix4(); this.cam = new THREE.Vector3(); this.off = new THREE.Vector2();
  }
  // returns a target holding colour and transmittance [0] and depth in km [1]
  render(r, w, h, depth, cam) {
    const s = this.q.cloudScale, W = Math.max(4, w * s | 0), H = Math.max(4, h * s | 0), u = this.m.uniforms, a = this.am.uniforms, e = cam.projectionMatrix.elements, C = U.uCam.value, O = U.uCloudOff.value;
    if (this.t.width !== W || this.t.height !== H) { this.t.setSize(W, H); for (const t of this.h) t.setSize(W * 2, H * 2); this.last = null; }
    const look = U.uCloud.value.x + '/' + U.uSun.value.y; if (look !== this.look || C.distanceTo(this.cam) > 250 || O.distanceTo(this.off) > 50) { this.look = look; this.last = null; } // new weather, or the camera jumped
    const n = this.n = (this.n + 1) % 16, hal = (i, b) => { let f = 1, v = 0; for (; i; i = i / b | 0) { f /= b; v += f * (i % b); } return v; }, jit = u.uJit.value.set(hal(n + 1, 2) - .5, hal(n + 1, 3) - .5);
    u.uDepth.value = depth; u.uInv.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); u.uPz.value.set(e[10], e[14]); u.uPx.value.set(1 / W, 1 / H); u.uRoll.value = n * .618034 % 1; pass(r, this.m, this.t);
    a.cur.value = this.t.textures[0]; a.curD.value = this.t.textures[1]; a.his.value = this.h[0].textures[0]; a.uInv.value.copy(u.uInv.value); a.uPrev.value.copy(this.vp); a.uMove.value.set(C.x - this.cam.x + O.x - this.off.x, C.y - this.cam.y, C.z - this.cam.z + O.y - this.off.y); a.uPx.value.copy(u.uPx.value); a.uHx.value.set(.5 / W, .5 / H); a.uJit.value.copy(jit); a.uKeep.value = this.last ? 1 : 0;
    pass(r, this.am, this.h[1]); this.h.reverse(); this.last = this.h[0]; this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.cam.copy(C); this.off.copy(O); return this.last;
  }
}
