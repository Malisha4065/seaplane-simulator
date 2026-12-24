// Ocean and lakes. A sum-of-waves pass fills three tiling slope textures (with second moments, so distant
// water gets the right glitter), and the surface shader adds reflections, silt colour, foam and wakes.
import * as THREE from '../../lib/three.module.js';
import { U, mat, pass, fsMat, rt, HN, INNER } from './common.js';
import { TILES, N } from '../sim/waves.js';

export class Water {
  constructor(r, loc, q) {
    this.r = r; this.loc = loc; const W = q.waveTex;
    this.tiles = TILES.map(() => rt(W, W, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4 }));
    this.wm = fsMat(`uniform vec4 a[${N}];uniform vec2 b[${N}];uniform float L;void main(){vec2 x=vUv*L;vec4 s=vec4(0.);for(int i=0;i<${N};i++){float q=dot(a[i].xy,x)-b[i].y;float c=cos(q),d=sin(q);s.w+=a[i].z*c;s.xy-=a[i].xy*a[i].z*d;}s.z=dot(s.xy,s.xy);o_=s;}`, { a: { value: [] }, b: { value: [] }, L: { value: 1 } });
    // foam and wake map: 384 m square that wraps around the aircraft
    this.F = 384; this.foam = [0, 1].map(() => rt(768, 768, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, type: THREE.HalfFloatType }));
    this.stamps = Array.from({ length: 10 }, () => new THREE.Vector4()); this.stampB = Array.from({ length: 10 }, () => new THREE.Vector4());
    this.fm = fsMat(`uniform sampler2D p;uniform vec2 c;uniform float dt;uniform vec4 s[10],e[10];const float S=${this.F}.;
void main(){vec2 o=(vUv-fract(c/S));o-=floor(o+.5);vec2 w=o*S;float t=1./768.;vec4 v=texture(p,vUv);vec4 bl=(texture(p,vUv+vec2(t,0))+texture(p,vUv-vec2(t,0))+texture(p,vUv+vec2(0,t))+texture(p,vUv-vec2(0,t)))*.25;
 v=mix(v,bl,min(1.,dt*1.6)); v.r*=exp(-dt*.16);v.g*=exp(-dt*.09);v.r=max(0.,v.r-dt*.012);
 for(int i=0;i<10;i++){vec2 a=s[i].xy,b=e[i].xy;vec2 d=b-a;float h=clamp(dot(w-a,d)/max(dot(d,d),1e-4),0.,1.);float l=length(w-a-d*h);v.r=max(v.r,s[i].z*smoothstep(s[i].w,s[i].w*.25,l));v.g=max(v.g,e[i].z*smoothstep(e[i].w*2.2,0.,l));}
 v*=smoothstep(.49,.44,max(abs(o.x),abs(o.y)));o_=v;}`, { p: { value: null }, c: { value: new THREE.Vector2() }, dt: { value: 0 }, s: { value: this.stamps }, e: { value: this.stampB } });
    this.u = { w0: { value: this.tiles[0].texture }, w1: { value: this.tiles[1].texture }, w2: { value: this.tiles[2].texture }, uFoam: { value: null }, uFoamC: { value: new THREE.Vector2() }, uWind: { value: 4 }, uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uReflY: { value: 0 }, uWT: { value: 0 } };
    // rings that grow with distance, out to the horizon
    const seg = q.waterSeg, rings = []; let R = 0.8; while (R < 170000) { rings.push(R); R = R * (1 + 2.0 * Math.PI / seg * .8) + .05; } const p = [0, 0, 0], ix = [];
    rings.forEach((R, j) => { for (let i = 0; i < seg; i++) { const a = (i + (j & 1) * .5) / seg * 2 * Math.PI; p.push(Math.cos(a) * R, 0, Math.sin(a) * R); } });
    for (let i = 0; i < seg; i++) ix.push(0, 1 + (i + 1) % seg, 1 + i);
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const a = 1 + j * seg + i, b = 1 + j * seg + (i + 1) % seg, c = a + seg, d = b + seg; if (j & 1) ix.push(a, b, d, a, d, c); else ix.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    const make = lake => mat({ uniforms: this.u, transparent: true, side: THREE.DoubleSide, defines: lake ? { LAKE: 1 } : {}, vertexShader: WV, fragmentShader: WF });
    this.sea = new THREE.Mesh(g, make(false)); this.sea.frustumCulled = false; this.sea.renderOrder = 100;
    const lp = [], li = []; for (const [a, b, j, id] of loc.lakeSpans) { const l = loc.lakes[id].level, n = lp.length / 3, x0 = a * 16 - INNER / 2, x1 = b * 16 - INNER / 2, z0 = j * 16 - INNER / 2; lp.push(x0, l, z0, x1, l, z0, x0, l, z0 + 16, x1, l, z0 + 16); li.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setIndex(li); this.lake = new THREE.Mesh(lg, make(true)); this.lake.frustumCulled = false; this.lake.renderOrder = 101;
    this.group = new THREE.Group(); this.group.add(this.sea, this.lake); this.last = [];
  }
  setWaves(field) { this.field = field; this.u.uWind.value = field.U; }
  update(dt, t, plane) {
    const r = this.r, m = this.wm.uniforms; this.u.uWT.value = t;
    for (let c = 0; c < 3; c++) { const s = this.field.sets[c]; m.a.value = s.map(v => new THREE.Vector4(v.kx, v.kz, v.a, 0)); m.b.value = s.map(v => new THREE.Vector2(0, (v.w * t - v.p) % 6.283185307)); m.L.value = TILES[c]; pass(r, this.wm, this.tiles[c]); }
    // stamp float tracks
    const f = this.fm.uniforms, S = this.F; f.c.value.set(((plane.pos[0] % S) + S) % S, ((plane.pos[2] % S) + S) % S); f.dt.value = Math.min(dt, .1); let k = 0; const Rm = plane.R, sp = Math.hypot(plane.vel[0], plane.vel[2]);
    for (const [x, z, w] of [[-1.45, -1.2, .55], [1.45, -1.2, .55], [-1.45, .6, .8], [1.45, .6, .8], [-1.45, 3.6, .7], [1.45, 3.6, .7]]) {
      let d = 0; plane.secs.forEach((s, i) => { if (Math.sign(s.x) === Math.sign(x) && Math.abs(s.z - z) < .9) d = Math.max(d, s.d); }); const X = Rm[0] * x + Rm[1] * -2.2 + Rm[2] * z, Z = Rm[6] * x + Rm[7] * -2.2 + Rm[8] * z, wx = plane.pos[0] + X, wz = plane.pos[2] + Z, L = this.last[k] || [wx, wz]; const far = Math.hypot(L[0] - wx, L[1] - wz) > 20;
      const on = d > 0 ? Math.min(1, sp / 9) * Math.min(1, .35 + d * 2) : 0; this.stamps[k].set(far ? X : L[0] - plane.pos[0], far ? Z : L[1] - plane.pos[2], on, w * (.8 + sp * .03)); this.stampB[k].set(X, Z, d > 0 ? Math.min(1, sp / 5) : 0, 1.4 + sp * .05); this.last[k] = [wx, wz]; k++;
    }
    for (; k < 10; k++) { this.stamps[k].set(0, 0, 0, 1); this.stampB[k].set(0, 0, 0, 1); }
    f.p.value = this.foam[0].texture; pass(r, this.fm, this.foam[1]); this.foam.reverse(); this.u.uFoam.value = this.foam[0].texture; this.u.uFoamC.value.copy(f.c.value).set(plane.pos[0], plane.pos[2]); r.setRenderTarget(null);
  }
}
const COMMON = `uniform sampler2D w0,w1,w2,uFoam,uRefl; uniform vec2 uFoamC; uniform float uWind,uReflOn,uReflY,uWT; uniform mat4 uReflM;
float shelter(float d){float t=clamp(d/45.,0.,1.);return .3+.7*t*t*(3.-2.*t);}
`;
const WV = COMMON + `out vec3 vR; out vec3 vW; out float vA; out float vH;
void main(){
#ifdef LAKE
 vec3 rel=position-uCam; vW=position; vA=.3; vH=0.;
#else
 vec3 rel=vec3(position.x,-uCam.y,position.z); vec2 w=uCam.xz+position.xz; float d=length(position.xz); float bed=heightAt(w); vA=shelter(-bed); vH=0.;
 float f=1.-smoothstep(500.,900.,d); if(f>0.){float l=log2(max(1.,d*.06)); vH=(textureLod(w0,w/${TILES[0]}.,l).w+textureLod(w1,w/${TILES[1]}.,l+1.).w*(1.-smoothstep(60.,160.,d)))*vA*f;} rel.y+=vH; vW=vec3(w.x,vH,w.y);
#endif
 vR=bend(rel); gl_Position=projectionMatrix*viewMatrix*vec4(vR,1.); }`;
const WF = COMMON + /* glsl */`
in vec3 vR; in vec3 vW; in float vA; in float vH;
// Mean slope and variance. k blends in a second copy, turned and stretched, so the tile stops repeating in view.
vec3 waves(sampler2D t,vec2 p,float L,float k,vec2 r){
 vec3 a=texture(t,p/L).xyz, b=texture(t,vec2(r.x*p.x-r.y*p.y,r.y*p.x+r.x*p.y)/L+.37).xyz; a.z-=dot(a.xy,a.xy); b.z-=dot(b.xy,b.xy);
 vec2 q=vec2(r.x*b.x+r.y*b.y,r.x*b.y-r.y*b.x)/length(r); q=a.xy*sqrt(1.-k)+q*sqrt(k);
 float f=1.-smoothstep(.015,.07,sqrt(length(dFdx(p))*length(dFdy(p)))/L); // a tile only a few dozen pixels wide shows as a lattice: turn it into roughness
 return vec3(q*f,max(0.,mix(a.z,b.z,k))+dot(q,q)*(1.-f*f));}
void main(){
 vec2 w=vW.xz; float D=length(vR); vec3 V=-vR/D;
 float bed=heightAt(w), depth=vW.y-bed;
#ifdef LAKE
 if(depth<-.6)discard; depth=max(depth,0.);
#endif
 // wind patches: cat's paws and slicks
 vec4 nz=texture(uNoise,w/2600.+uWT*.0006), nq=texture(uNoise,w/640.-uWT*.0012); float gust=.45+.75*smoothstep(.25,.75,nz.r*.6+nq.r*.4);
 float mx=.3+.4*smoothstep(.3,.7,texture(uNoise,w/410.).g); // the first two sets must match the floats' own waves close by
 vec3 a=waves(w0,w,${TILES[0]}.,mx*smoothstep(40.,200.,D),vec2(.79,.21)), b=waves(w1,w,${TILES[1]}.,mx*smoothstep(20.,90.,D),vec2(.85,-.27)), c=waves(w2,w,${TILES[2]},mx,vec2(.71,.33));
 float A=vA, G=mix(gust,1.,sat(uWind/11.)); vec2 s=a.xy*A+(b.xy*A+c.xy)*G;
 float var=a.z*A*A+(b.z*A*A+c.z)*G*G;
 var+=(.0006+.0011*uWind)*G*.55;                         // capillary ripples too small to draw
 vec2 fo=(w-uFoamC); vec4 wk=vec4(0.); if(max(abs(fo.x),abs(fo.y))<186.){wk=texture(uFoam,w/384.);float e=.5;vec2 gr=vec2(texture(uFoam,(w+vec2(e,0.))/384.).g-texture(uFoam,(w-vec2(e,0.))/384.).g,texture(uFoam,(w+vec2(0.,e))/384.).g-texture(uFoam,(w-vec2(0.,e))/384.).g);s-=gr*.45;}
 vec3 N=normalize(vec3(-s.x,1.,-s.y)); float nv=dot(N,V); if(nv<.02)N=normalize(N+V*(.02-nv)); nv=max(dot(N,V),.02);
 float sg=sqrt(var); float F=.02+.98*pow(sat(1.-nv),5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5));
 // reflected environment
 vec3 R=reflect(-V,N); R.y=abs(R.y); R=normalize(R+vec3(0.,sg*.45,0.)); vec3 env=sky(R);
 if(uReflOn>.5&&abs(vW.y-vH-uReflY)<.6){ vec4 p=uReflM*vec4(vec3(vR.x,uCam.y-uReflY,vR.z)+R*min(D*.35+250.,D*1.2+15.),1.); vec2 q=p.xy/p.w; vec2 fw=fwidth(q)*.5*vec2(textureSize(uRefl,0)); float e=max(abs(q.x),abs(q.y)); if(p.w>0.&&e<1.35){vec3 m=textureLod(uRefl,clamp(q,-.995,.995)*.5+.5,clamp(max(sg*26.-.6,log2(max(max(fw.x,fw.y),1e-3))+.5),0.,5.)).rgb;env=mix(m,env,smoothstep(1.,1.35,e));} }
 float vis=cloudShadow(vW)*mix(1.,texture(uShadow,w/INNER+.5).r,innerW(w)); float ps=mix(1.,planeShadow(vR),.5);
 // sun glitter
 vec3 H=normalize(uSun+V); float hz=max(dot(H,N),1e-3), t2=(1./(hz*hz)-1.), al=max(var,.00045); float DD=exp(-t2/(2.*al))/(2.*PI*al*pow(hz,4.));
 float sp=DD*(.02+.98*pow(sat(1.-dot(H,V)),5.))/(4.*max(mix(nv,1.,.15),.1)); vec3 spec=uSunCol*PI*sp*vis*ps*smoothstep(0.,.05,uSun.y);
 // water body: colour measured by satellite (silt plumes and all), plus light through thin crests
 float k=innerW(w); vec3 body=mix(textureLod(uColorF,w/OUTER+.5,1.).rgb,textureLod(uColor,w/INNER+.5,2.5).rgb,k)/2.2; body=min(body,vec3(.06,.10,.09)); body=mix(vec3(.004,.016,.018),body,.8);
 float shal=exp(-max(depth,0.)*.55); body=mix(body,vec3(.10,.115,.08),shal*.75);
 vec3 E=uSunCol*max(uSun.y,0.)*vis*ps+uSkyUp; vec3 col=body*E*(1.-F);
 col+=vec3(.012,.05,.042)*uSunCol*vis*pow(sat(dot(V,-vec3(uSun.x,0.,uSun.z))*.5+.5),3.)*sat(vH*1.3+.25)*sat(length(s)*1.8)*.5;
 col+=env*F+spec;
 // foam: wakes, whitecaps, shore wash
 vec4 f1=texture(uNoise,w/7.+N.xz*.05), f2=texture(uNoise,w/2.1-N.xz*.04); float lace=f1.b*.55+f2.b*.6;
 float foam=smoothstep(1.35-wk.r*.73,1.65-wk.r*.42,lace+wk.r*.2)*step(.01,wk.r);
 float cap=smoothstep(5.5,13.,uWind); if(cap>0.){float cr=smoothstep(.55,1.25,vH/(.012*uWind*uWind*.35+.05))+smoothstep(.13,.3,length(a.xy))*.6; float far=smoothstep(300.,900.,D); foam=max(foam,mix(cr*smoothstep(.75,1.05,lace),smoothstep(.83,1.,f1.r*.4+texture(uNoise,w/23.+uWT*.004).b*.75)*.55,far)*cap*A); }
#ifndef LAKE
 float wash=smoothstep(1.3,.1,depth+sin(uWT*.7+nq.r*30.)*.25); foam=max(foam,wash*smoothstep(.72,.98,lace)*.8*smoothstep(1500.,500.,D));
#endif
 col=mix(col,vec3(.75)*(uSunCol*max(uSun.y,.05)*vis*ps+uSkyUp),sat(foam)*.9);
 float al2=smoothstep(.0,.5,depth); o_=vec4(aerial(col,vR),max(al2,sat(foam)));
}`;
