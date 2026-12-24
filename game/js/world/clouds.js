// Volumetric cumulus, marched at reduced resolution and composited behind anything nearer.
import * as THREE from '../../lib/three.module.js';
import { U, fsMat, pass, rt } from './common.js';

function noise3D(n = 48) { // R: billowy base, G: erosion detail (both tile)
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

export class Clouds {
  constructor(q) {
    U.uCloudMap.value = coverMap(); this.q = q;
    this.m = fsMat(`uniform sampler3D n3;uniform sampler2D uDepth;uniform mat4 uInv;uniform vec2 uPz;uniform vec2 uPx;
float dens(vec3 p,float lod){float h=(p.y-uCloud.y)/uCloud.z;if(h<=0.||h>=1.)return 0.;float c=cloudCover(p.xz)-(1.-uCloud.x);if(c<=0.)return 0.;c=min(1.,c*2.6);
 float top=smoothstep(1.,.35+.3*(1.-c),h/(.35+.65*c)); float shape=smoothstep(0.,.09,h)*top; vec3 q=vec3(p.xz+uCloudOff,p.y*1.3).xzy; float b=texture(n3,q/3100.).r; float d=sat((b*1.25+c*.62-.72)*shape*1.9-(1.-shape)*.25);
 if(d>0.&&lod<.5){float e=texture(n3,q/640.+vec3(0.,uTime*.0004,0.)).g;d=sat(d-(1.-d)*e*.55);} return d*d*.055+d*.012;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){ o_=vec4(0.,0.,0.,1.); if(uCloud.x<.01)return; vec4 f=uInv*vec4(vUv*2.-1.,uRev>.5?1e-4:.99,1.); vec3 v=normalize(f.xyz/f.w);
 float z=1e9; for(int i=0;i<4;i++){float dp=textureLod(uDepth,vUv+(vec2(float(i&1),float(i>>1))-.5)*uPx,0.).r; float nd=uRev>.5?dp:dp*2.-1.; float zz=-uPz.y/(nd+uPz.x); if((uRev>.5&&dp<=0.)||(uRev<.5&&dp>=1.))zz=1e9; zz=abs(zz); if(zz>400.)z=min(z,zz); }
 float vz=dot(v,normalize((uInv*vec4(0.,0.,uRev>.5?1e-4:.99,1.)).xyz)); float mx=z/max(vz,.05);
 float y0=uCam.y,b0=uCloud.y,b1=uCloud.y+uCloud.z; float dy=v.y; float bend2=1./14650000.;
 // follow the curved layer approximately
 float t0,t1; if(abs(dy)<1e-4)dy=1e-4; float ta=(b0-y0)/dy,tb=(b1-y0)/dy; t0=min(ta,tb);t1=max(ta,tb); if(y0>b0&&y0<b1){t0=0.;t1=max(ta,tb);} if(t1<0.)return; t0=max(t0,0.); t1=min(min(t1,mx),t0+16000.); if(t0>60000.||t1<=t0)return;
 int N=${q.cloudSteps}; float L=t1-t0, st=max(L/float(N),55.); float t=t0+st*ign(gl_FragCoord.xy); vec3 S=vec3(0.); float T=1.,wd=0.,wt=0.; float mu=dot(v,uSun);
 float ph=mix((1.-.36)/pow(1.36-1.2*mu,1.5),(1.-.0625)/pow(1.0625+.5*mu,1.5),.45)*.8/(4.*PI)*4.6;
 for(int i=0;i<N;i++){ if(t>t1||T<.02)break; vec3 p=uCam+v*t; p.y+=dot(v.xz,v.xz)*t*t*bend2; float d=dens(p,smoothstep(6000.,20000.,t));
  if(d>.0004){ float o=0.,s=45.; for(int k=0;k<4;k++){o+=dens(p+uSun*s,1.)*s*1.1;s*=1.9;} float h=sat((p.y-uCloud.y)/uCloud.z);
   float li=exp(-o*.6)+.42*exp(-o*.12); float pw=1.-exp(-d*220.); vec3 lit=uSunCol*(li*ph*mix(.65,1.,pw)*3.1+.10*li)+uSkyUp*(.62+.5*h)+uSkyDn*(1.-h)*1.2;
   float a=1.-exp(-d*st*.85); S+=T*a*lit; wd+=T*a*t; wt+=T*a; T*=1.-a; }
  t+=st*(1.+t*.00002); }
 if(wt>0.){float d=wd/wt; vec3 c=S/max(1.-T,1e-3); c=aerial(c,v*d); S=c*(1.-T); float fd=smoothstep(60000.,30000.,d); S*=fd; T=mix(1.,T,fd);} o_=vec4(S,T); }`,
      { n3: { value: noise3D() }, uDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uPz: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() } });
    this.bl = fsMat('uniform sampler2D t;uniform vec2 px;void main(){vec4 s=vec4(0.);float w=0.;for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){float k=exp(-float(i*i+j*j)*.5);s+=textureLod(t,vUv+vec2(i,j)*px,0.)*k;w+=k;}o_=s/w;}', { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.t = rt(4, 4); this.t2 = rt(4, 4);
  }
  render(r, w, h, depth, cam) {
    const s = this.q.cloudScale, W = Math.max(4, w * s | 0), H = Math.max(4, h * s | 0); if (this.t.width !== W || this.t.height !== H) { this.t.setSize(W, H); this.t2.setSize(W, H); } const u = this.m.uniforms, e = cam.projectionMatrix.elements;
    u.uDepth.value = depth; u.uInv.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); u.uPz.value.set(e[10], e[14]); u.uPx.value.set(1 / W, 1 / H); pass(r, this.m, this.t); this.bl.uniforms.t.value = this.t.texture; this.bl.uniforms.px.value.set(1 / W, 1 / H); pass(r, this.bl, this.t2); return this.t2.texture;
  }
}
