// Frame pipeline: water simulation, mirrored scene, main HDR pass, clouds, bloom, tone mapping.
import * as THREE from '../lib/three.module.js';
import { U, fsMat, pass, rt } from './world/common.js';
import { CATMULL } from './world/clouds.js';

export class Pipeline {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, reversedDepthBuffer: true, powerPreference: 'high-performance', stencil: false }); const r = this.r;
    this.rev = !!r.capabilities.reversedDepthBuffer; U.uRev.value = this.rev ? 1 : 0; r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.setPixelRatio(1);
    this.camera = new THREE.PerspectiveCamera(60, 1, .12, 220000); this.scale = 1; this.exposure = 1;
    this.down = fsMat('uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=vec3(0.);for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){float w=(i==0?2.:1.)*(j==0?2.:1.);vec3 s=min(textureLod(t,vUv+vec2(i,j)*px,0.).rgb,vec3(60.));if(any(isnan(s)))s=vec3(0.);s=max(s,0.);if(th>0.)s*=smoothstep(th,th*3.,max(s.r,max(s.g,s.b)));c+=s*w;}o_=vec4(c/16.,1.);}', { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.upm = fsMat('uniform sampler2D t,t2;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<8;i++){float a=float(i)*.785;c+=textureLod(t,vUv+vec2(cos(a),sin(a))*px*1.4,0.).rgb;}o_=vec4(c/8.+textureLod(t2,vUv,0.).rgb,1.);}', { t: { value: null }, t2: { value: null }, px: { value: new THREE.Vector2() } });
    this.comp = fsMat(`uniform sampler2D t,cl,cd,bl,uDepth;uniform vec2 uPz,uPx;uniform float ex,cloudOn,drops;${CATMULL}
vec3 agx(vec3 c){const mat3 a=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
 const mat3 b=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
 c=a*max(c,vec3(1e-7));c=clamp((log2(c)+12.47393)/16.5,0.,1.);vec3 x2=c*c,x4=x2*x2;c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
 float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(1.16))*1.04;c=l+(c-l)*1.22;return b*c;}
void main(){vec3 c=textureLod(t,vUv,0.).rgb; if(cloudOn>.5){float dp=textureLod(uDepth,vUv,0.).r;float nd=uRev>.5?dp:dp*2.-1.;float z=abs(-uPz.y/(nd+uPz.x)); bool open=uRev>.5?dp<=0.:dp>=1.; if(z>400.||open){vec4 k=crisp(cl,vUv,uPx); if(!open){float far=0.;for(int i=0;i<4;i++)far=max(far,textureLod(cd,vUv+(vec2(float(i&1),float(i>>1))-.5)*uPx*3.,0.).r);k=mix(vec4(0.,0.,0.,1.),k,smoothstep(.8,1.,z/(far*1000.)));} /* no cloud from behind a ridge */  c=c*min(k.a,1.)+k.rgb;}}
 c=mix(c,textureLod(bl,vUv,0.).rgb,.045); vec2 q=vUv-.5; c*=1.-dot(q,q)*.42; c=agx(c*ex); c=clamp(c,0.,1.); c+=(hash(gl_FragCoord.xy+fract(uTime))-.5)/255.; o_=vec4(c,1.);}`,
      { t: { value: null }, cl: { value: null }, cd: { value: null }, bl: { value: null }, uDepth: { value: null }, uPz: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() }, ex: { value: 1 }, cloudOn: { value: 1 }, drops: { value: 0 } });
    this.fxaa = fsMat(`uniform sampler2D t;uniform vec2 px;float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){vec3 m=textureLod(t,vUv,0.).rgb;float a=L(textureLod(t,vUv+vec2(-1.,-1.)*px,0.).rgb),b=L(textureLod(t,vUv+vec2(1.,-1.)*px,0.).rgb),c=L(textureLod(t,vUv+vec2(-1.,1.)*px,0.).rgb),d=L(textureLod(t,vUv+vec2(1.,1.)*px,0.).rgb),e=L(m);
 float lo=min(e,min(min(a,b),min(c,d))),hi=max(e,max(max(a,b),max(c,d)));vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float r=max((a+b+c+d)*.03125,.0078);float k=1./(min(abs(g.x),abs(g.y))+r);g=clamp(g*k,-8.,8.)*px;
 vec3 A=.5*(textureLod(t,vUv+g*(1./3.-.5),0.).rgb+textureLod(t,vUv+g*(2./3.-.5),0.).rgb);vec3 B=A*.5+.25*(textureLod(t,vUv-g*.5,0.).rgb+textureLod(t,vUv+g*.5,0.).rgb);float l=L(B);vec3 o=(l<lo||l>hi)?A:B;
 vec3 bl=.25*(textureLod(t,vUv+vec2(px.x,0.),0.).rgb+textureLod(t,vUv-vec2(px.x,0.),0.).rgb+textureLod(t,vUv+vec2(0.,px.y),0.).rgb+textureLod(t,vUv-vec2(0.,px.y),0.).rgb); o+=(m-bl)*.18*step(hi-lo,.35); o_=vec4(clamp(o,0.,1.),1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.vcam = new THREE.PerspectiveCamera(); this.tmp = new THREE.Vector3(); this.up = new THREE.Vector3(); this.fwd = new THREE.Vector3();
  }
  quality(q) { this.q = q; this.w = 0; }
  size() {
    const c = this.r.domElement, dpr = Math.min(window.devicePixelRatio || 1, this.q.dpr), W = Math.max(2, Math.round(c.clientWidth * dpr)), H = Math.max(2, Math.round(c.clientHeight * dpr)), w = Math.round(W * this.scale), h = Math.round(H * this.scale); if (w === this.w && h === this.h && W === this.W) return;
    this.w = w; this.h = h; this.W = W; this.H = H; this.r.setSize(W, H, false); for (const k of ['main', 'ldr', 'refl', ...'0123'].values()) this['t_' + k]?.dispose(); this.b?.forEach(t => t.dispose());
    const dt = new THREE.DepthTexture(w, h, this.rev ? THREE.FloatType : THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.t_main = rt(w, h, { depthBuffer: true, depthTexture: dt, samples: this.q.msaa }); this.t_ldr = rt(w, h, { type: THREE.UnsignedByteType });
    const s = this.q.refl; this.t_refl = s ? rt(Math.max(4, w * s | 0), Math.max(4, h * s | 0), { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) : null; this.b = [2, 4, 8, 16, 32].map(k => rt(Math.max(2, w / k | 0), Math.max(2, h / k | 0))); this.b2 = [2, 4, 8, 16].map(k => rt(Math.max(2, w / k | 0), Math.max(2, h / k | 0)));
    this.camera.aspect = W / H; this.camera.updateProjectionMatrix();
  }
  clear(r, t) { r.setRenderTarget(t); r.setClearColor(0, 1); r.clear(true, true, false); }
  // g: { scene, water, terrain, forest, city, clouds, atmo, reflLevel, hideInRefl[] , camPos }
  frame(g) {
    const r = this.r, cam = this.camera; r.info.reset(); this.size(); cam.position.set(0, 0, 0); cam.updateMatrixWorld(); if (this.rev && !cam.reversedDepth) { cam._reversedDepth = true; cam.updateProjectionMatrix(); }
    const cp = U.uCam.value.copy(g.camPos), wu = g.water.u, L = g.reflLevel, above = cp.y - L; g.water.group.visible = false; wu.uReflOn.value = 0; const du = g.atmo.dome.material.uniforms, dome = du.uInv.value; du.uVeilPx.value.set(-1, 0); // no sun disc in the mirrored view: the water shader draws its own glitter
    if (this.t_refl && above > .1 && above < 2600) { // mirrored view of the world above the water plane
      const v = this.vcam; v.copy(cam, false); v._reversedDepth = cam.reversedDepth; this.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion); this.up.set(0, 1, 0).applyQuaternion(cam.quaternion); this.fwd.y *= -1; this.up.y *= -1; v.up.copy(this.up); v.position.set(0, 0, 0); v.lookAt(this.fwd); v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix); v.projectionMatrix.elements[0] /= 1.3; v.projectionMatrix.elements[5] /= 1.3; v.projectionMatrixInverse.copy(v.projectionMatrix).invert(); /* wider than the view, so ripples near the edge still find a reflection */
      const y = cp.y; g.shift(0, 2 * above, 0); cp.y = 2 * L - y; U.uClipY.value = L - .4; const ly = U.uLodY.value; U.uLodY.value = Math.max(0, y - 500); g.terrain.update(v, cp, 0, true); g.forest.group.visible = false; g.city.group.visible = this.q.reflCity; if (this.q.reflCity) g.city.update(v, cp, true); dome.copy(v.matrixWorld).multiply(v.projectionMatrixInverse);
      const sm = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; this.clear(r, this.t_refl); r.render(g.scene, v); r.shadowMap.autoUpdate = sm; g.shift(0, -2 * above, 0); cp.y = y; U.uClipY.value = -1e6; U.uLodY.value = ly;
      wu.uReflM.value.multiplyMatrices(v.projectionMatrix, v.matrixWorldInverse); wu.uRefl.value = this.t_refl.texture; wu.uReflOn.value = 1; wu.uReflY.value = L;
    }
    g.terrain.update(cam, cp); g.forest.group.visible = g.city.group.visible = true; g.forest.update(cam, cp, g.loc); g.city.update(cam, cp); g.water.group.visible = true; dome.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse);
    const veil = U.uCloud.value.x > .01 && g.clouds.last; du.uVeilPx.value.set(0, 0); if (veil) { du.uVeil.value = veil.textures[0]; du.uVeilPx.value.set(1 / this.w, 1 / this.h); } // last frame's clouds hide the sun, glow included
    this.clear(r, this.t_main); r.render(g.scene, cam);
    const D = this.t_main.depthTexture, e = cam.projectionMatrix.elements, con = U.uCloud.value.x > .01 && this.q.cloudSteps > 0; let ct = null; if (con) ct = g.clouds.render(r, this.w, this.h, D, cam);
    // bloom chain
    let src = this.t_main; const d = this.down.uniforms; this.b.forEach((t, i) => { d.t.value = src.texture; d.px.value.set(1 / src.width, 1 / src.height); pass(r, this.down, t); src = t; }); const u = this.upm.uniforms; for (let i = 3; i >= 0; i--) { u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.t2.value = this.b[i].texture; pass(r, this.upm, this.b2[i]); src = this.b2[i]; }
    const c = this.comp.uniforms; c.t.value = this.t_main.texture; c.bl.value = src.texture; c.cl.value = ct?.textures[0]; c.cd.value = ct?.textures[1]; c.cloudOn.value = con ? 1 : 0; c.uDepth.value = D; c.uPz.value.set(e[10], e[14]); if (con) c.uPx.value.set(1 / ct.width, 1 / ct.height); c.ex.value = this.exposure; pass(r, this.comp, this.t_ldr);
    const f = this.fxaa.uniforms; f.t.value = this.t_ldr.texture; f.px.value.set(1 / this.w, 1 / this.h); pass(r, this.fxaa, null);
  }
}
