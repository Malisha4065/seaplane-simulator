// Uniforms and GLSL shared by every world shader.
// Rendering is camera-relative: the camera sits at the origin and uCam holds its
// world position, so nothing jitters 90 km from the centre of the map.
import * as THREE from '../../lib/three.module.js';

export const INNER = 65536, OUTER = 196608, HN = 4096, FN = 1024;
export const U = {
  uCam: { value: new THREE.Vector3() }, uTime: { value: 0 },
  uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uSkyUp: { value: new THREE.Color(.3, .4, .6) }, uSkyDn: { value: new THREE.Color(.1, .1, .1) },
  uSky: { value: null }, uHaze: { value: 1 }, uNight: { value: 0 },
  uH: { value: null }, uHF: { value: null }, uN: { value: null }, uNF: { value: null }, uShadow: { value: null },
  uColor: { value: null }, uColorF: { value: null }, uCover: { value: null }, uNoise: { value: null }, uSt0: { value: null }, uSt1: { value: null }, uStC: { value: new THREE.Vector4() },
  uCloud: { value: new THREE.Vector4(0.35, 1300, 900, 0) }, uCloudOff: { value: new THREE.Vector2() }, uCloudMap: { value: null },
  uClipY: { value: -1e6 }, uLodY: { value: 0 }, uLodS: { value: 1 }, uTreeR: { value: new THREE.Vector2(1100, 4000) }, uRev: { value: 0 },
  uPlaneSh: { value: null }, uPlaneMat: { value: new THREE.Matrix4() },
};

export const GLSL = /* glsl */`
precision highp float; precision highp sampler3D;
uniform vec3 uCam, uSun, uSunCol, uSkyUp, uSkyDn; uniform float uTime, uHaze, uNight, uClipY, uLodY, uLodS, uRev;
uniform sampler2D uSky, uH, uHF, uN, uNF, uShadow, uColor, uColorF, uCover, uNoise, uCloudMap, uPlaneSh, uSt0, uSt1;
uniform vec4 uCloud, uStC; uniform vec2 uCloudOff, uTreeR; uniform mat4 uPlaneMat;
#define PI 3.14159265
const float INNER=${INNER}., OUTER=${OUTER}.;
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
// earth curvature with standard refraction
vec3 bend(vec3 r){r.y-=dot(r.xz,r.xz)/14650000.;return r;}
float bil(sampler2D t,vec2 p,int n){p=clamp(p-.5,vec2(0.),vec2(float(n)-1.001));ivec2 i=ivec2(p);vec2 f=p-vec2(i);
 return mix(mix(texelFetch(t,i,0).r,texelFetch(t,i+ivec2(1,0),0).r,f.x),mix(texelFetch(t,i+ivec2(0,1),0).r,texelFetch(t,i+ivec2(1,1),0).r,f.x),f.y);}
float innerW(vec2 w){vec2 a=abs(w);return 1.-smoothstep(INNER*.5-1800.,INNER*.5-200.,max(a.x,a.y));}
float heightAt(vec2 w){float k=innerW(w);float h=0.;
 if(k>0.)h+=k*bil(uH,(w/INNER+.5)*${HN}.,${HN}); if(k<1.)h+=(1.-k)*bil(uHF,(w/OUTER+.5)*${FN}.,${FN}); return h;}
vec2 skyUV(vec3 d){float e=asin(clamp(d.y,-1.,1.))/(PI*.5);return vec2(atan(d.z,d.x)/(2.*PI)+.5,.5+.5*sign(e)*sqrt(abs(e)));}
vec3 sky(vec3 d){return textureLod(uSky,skyUV(d),0.).rgb;}
// aerial perspective: exponential Rayleigh and haze layers, in-scatter taken from the sky near the horizon
vec3 aerial(vec3 c,vec3 r){
 float d=length(r); vec3 v=r/max(d,1e-3); float y0=max(uCam.y,0.), dy=v.y*d;
 float a=dy/8000., b=dy/1500.;
 float oR=d*exp(-y0/8000.)*(abs(a)<1e-3?1.:(1.-exp(-a))/a), oM=d*exp(-y0/1500.)*(abs(b)<1e-3?1.:(1.-exp(-b))/b);
 vec3 t=exp(-(vec3(5.8e-6,13.5e-6,33.1e-6)*oR+vec3(9.0e-6)*uHaze*oM));
 vec3 h=sky(normalize(vec3(v.x,max(v.y,.012),v.z)));
 return c*t+h*(1.-t);}
float cloudCover(vec2 w){return textureLod(uCloudMap,(w+uCloudOff)/42000.,0.).r;}
float cloudShadow(vec3 w){ if(uCloud.x<.01||w.y>uCloud.y)return 1.; vec2 p=w.xz+uSun.xz/max(uSun.y,.12)*(uCloud.y+200.-w.y);
 return 1.-.78*smoothstep(0.,.34,cloudCover(p)-(1.-uCloud.x)); }
float planeShadow(vec3 r){vec4 p=uPlaneMat*vec4(r,1.);vec2 q=p.xy;if(max(abs(q.x),abs(q.y))>.98||p.z<0.)return 1.;
 float bl=clamp(p.z*2.2,0.,5.);return 1.-textureLod(uPlaneSh,q*.5+.5,bl).r*exp(-p.z*.9)*.9;}
vec3 light(vec3 n,float vis,float ao){return uSunCol*max(dot(n,uSun),0.)*vis+mix(uSkyDn,uSkyUp,n.y*.5+.5)*ao;}
`;
export const mat = (o) => { const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...o, uniforms: { ...U, ...(o.uniforms || {}) }, vertexShader: GLSL + o.vertexShader, fragmentShader: GLSL + 'layout(location=0) out vec4 o_;\n' + o.fragmentShader }); return m; };

// full-screen pass helper
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); tri.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scn = new THREE.Scene(), msh = new THREE.Mesh(tri); msh.frustumCulled = false; scn.add(msh);
export const FSV = 'out vec2 vUv; void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,.5,1.);}';
export function pass(r, m, target) { msh.material = m; r.setRenderTarget(target); r.render(scn, cam); }
export const fsMat = (frag, uniforms = {}, o = {}) => mat({ depthTest: false, depthWrite: false, uniforms, vertexShader: FSV, fragmentShader: 'in vec2 vUv;\n' + frag, ...o });
export const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });

// tileable value/gradient noise: R fbm, G finer fbm, B ridged, A cellular-ish speckle
export function noiseTexture(n = 512) {
  const lay = (f, seed) => { const g = new Float32Array(f * f); let s = seed; for (let i = 0; i < g.length; i++) { s = (s * 16807) % 2147483647; g[i] = s / 2147483647; } return (x, y) => { const X = x * f, Y = y * f, i = X | 0, j = Y | 0; let a = X - i, b = Y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const i1 = (i + 1) % f, j1 = (j + 1) % f; return (g[j * f + i] * (1 - a) + g[j * f + i1] * a) * (1 - b) + (g[j1 * f + i] * (1 - a) + g[j1 * f + i1] * a) * b; }; };
  const A = [4, 8, 16, 32, 64, 128].map((f, i) => lay(f, 91 + i * 77)), B = [16, 32, 64, 128, 256].map((f, i) => lay(f, 991 + i * 57)), C = [6, 12, 24, 48, 96].map((f, i) => lay(f, 5551 + i * 31)), D = lay(256, 777), d = new Uint8ClampedArray(n * n * 4); // clamped: a plain byte array wraps past 255 and leaves pale discs
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n, y = j / n; let a = 0, b = 0, c = 0, w = .5; for (let k = 0; k < 5; k++) { a += A[k](x, y) * w; b += B[k](x, y) * w; c += (1 - Math.abs(C[k](x, y) * 2 - 1)) * w; w *= .5; } const o = (j * n + i) * 4; d[o] = (a - .15) * 340; d[o + 1] = (b - .15) * 340; d[o + 2] = c * 255; d[o + 3] = D(x, y) * 255; }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
