// Real building footprints and heights as instanced blocks; tall ones carry to the horizon, houses only nearby.
// A house takes on the colour of the ground beneath it as it nears the end of its range, so none pops into view.
import * as THREE from '../../lib/three.module.js';
import { U, mat, INNER } from './common.js';
const CH = 1024, NC = INNER / CH, FAR = .35;

export class City {
  constructor(loc, q) {
    const d = loc.bld, n = loc.def.buildings, at = new Float32Array(n * 4), sz = new Float32Array(n * 3), rc = new Float32Array(n); this.group = new THREE.Group(); this.q = q;
    const b = (i, k) => { const o = i * 12 + k, t = (o / 3 | 0) * 4 + o % 3; return d[t]; }, v = (i, k) => b(i, k * 2) * 256 + b(i, k * 2 + 1);
    const box = [], ix = []; const quad = (a, b, c, e, f) => { const k = box.length / 4; for (const p of [a, b, c, e]) box.push(...p, f); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };       // f: 0 wall, 1 roof; corners are shared, four to a face
    quad([-.5, 0, .5], [.5, 0, .5], [.5, 1, .5], [-.5, 1, .5], 0); quad([.5, 0, -.5], [-.5, 0, -.5], [-.5, 1, -.5], [.5, 1, -.5], 0); quad([.5, 0, .5], [.5, 0, -.5], [.5, 1, -.5], [.5, 1, .5], 0); quad([-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, .5], [-.5, 1, -.5], 0);
    quad([-.5, 1, .5], [.5, 1, .5], [.5, 2, 0], [-.5, 2, 0], 1); quad([.5, 1, -.5], [-.5, 1, -.5], [-.5, 2, 0], [.5, 2, 0], 1); box.push(.5, 1, .5, 0, .5, 1, -.5, 0, .5, 2, 0, 0, -.5, 1, -.5, 0, -.5, 1, .5, 0, -.5, 2, 0, 0); ix.push(24, 25, 26, 27, 28, 29);
    const pos = new THREE.InterleavedBuffer(new Float32Array(box), 4), pa = new THREE.InterleavedBufferAttribute(pos, 3, 0), fa = new THREE.InterleavedBufferAttribute(pos, 1, 3), ia = new THREE.Uint16BufferAttribute(ix, 1);
    this.uQ = { value: 1 }; this.material = mat({ uniforms: { uQ: this.uQ }, side: THREE.DoubleSide, vertexShader: BV, fragmentShader: BF }); this.chunks = new Map(); this.at = at; this.sz = sz; let cur = -1, st = 0; const close = e => { if (cur < 0) return; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', pa); g.setIndex(ia); g.setAttribute('f', fa); g.setAttribute('a', new THREE.InstancedBufferAttribute(at.subarray(st * 4, e * 4), 4)); g.setAttribute('s', new THREE.InstancedBufferAttribute(sz.subarray(st * 3, e * 3), 3)); g.setAttribute('e', new THREE.InstancedBufferAttribute(rc.subarray(st, e), 1));
      const m = new THREE.Mesh(g, this.material); m.frustumCulled = false; const cx = cur % NC, cz = cur / NC | 0; let k = [0, 0, 0]; for (let i = st; i < e; i++) { const h = sz[i * 3 + 2]; if (h > 40) k[0]++; if (h > 18) k[1]++; if (h > 9.5) k[2]++; } for (let i = st, low = e - st - k[2]; i < e; i++) { const j = i - st, t = (j - k[2] + 1) / low; rc[i] = j < k[0] ? 1e6 : j < k[1] ? 16e3 : j < k[2] ? 14e3 : t > FAR ? 3200 + 2300 * (1 - t) / (1 - FAR) : 5500 + 8500 * (1 - t / FAR); } /* the inverse of the counts in update */ const c = { m, g, x: (cx + .5) * CH - INNER / 2, z: (cz + .5) * CH - INNER / 2, n: e - st, st, k, y: 0, top: sz[st * 3 + 2] }; c.y = at[st * 4 + 1]; this.chunks.set(cur, c); this.group.add(m); };
    // Group by chunk, tallest first. The file is nearly in this order, but positions rounded across a chunk edge split
    // some chunks into several runs, and every chunk must be one run to be culled, thinned with distance and hit-tested.
    const key = new Uint16Array(n), order = new Uint32Array(n), start = new Uint32Array(NC * NC + 1); for (let i = 0; i < n; i++) { key[i] = Math.min(NC - 1, v(i, 1) / CH | 0) * NC + Math.min(NC - 1, v(i, 0) / CH | 0); start[key[i] + 1]++; }
    for (let k = 0; k < NC * NC; k++) start[k + 1] += start[k]; { const at = start.slice(); for (let i = 0; i < n; i++) order[at[key[i]]++] = i; } for (let k = 0; k < NC * NC; k++) if (start[k + 1] - start[k] > 1) order.subarray(start[k], start[k + 1]).sort((a, b) => v(b, 5) - v(a, 5) || a - b);
    for (let i = 0; i < n; i++) { const j = order[i]; if (key[j] !== cur) { close(i); cur = key[j]; st = i; } const X = v(j, 0) - INNER / 2, Z = v(j, 1) - INNER / 2; at[i * 4] = X; at[i * 4 + 1] = Math.max(loc.ground(X, Z), .4); at[i * 4 + 2] = Z; at[i * 4 + 3] = v(j, 4) / 65535 * Math.PI; sz[i * 3] = v(j, 2) / 10; sz[i * 3 + 1] = v(j, 3) / 10; sz[i * 3 + 2] = v(j, 5) / 10; } close(n);
    this.fr = new THREE.Frustum(); this.sp = new THREE.Sphere(new THREE.Vector3(), 800); this.m4 = new THREE.Matrix4();
  }
  range(k) { this.k = k; }
  update(camera, cp, mirror = false) {
    this.m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.m4, camera.coordinateSystem, camera.reversedDepth); const Q = this.uQ.value = this.q.city * (this.k || 1) * (mirror ? .5 : 1); let tot = 0;
    for (const c of this.chunks.values()) { const dx = c.x - cp.x, dz = c.z - cp.z, d = Math.hypot(Math.max(0, Math.hypot(dx, dz) - CH * .6), Math.max(0, cp.y - c.y)); /* the nearest corner: each building then fades by its own distance */ const far = mirror ? 0 : FAR, low = c.n - c.k[2]; let n = d < 3200 * Q ? c.n : d < 5500 * Q ? c.k[2] + low * (1 - (1 - far) * (d - 3200 * Q) / (2300 * Q)) | 0 : d < 14000 * Q && far ? c.k[2] + low * far * (1 - (d - 5500 * Q) / (8500 * Q)) | 0 : d < 9000 * Q ? c.k[2] : d < 16000 * Q ? c.k[1] : d < 45000 ? c.k[0] : 0; if (n) { this.sp.center.set(dx, c.y - cp.y, dz); if (!this.fr.intersectsSphere(this.sp)) n = 0; } c.m.visible = n > 0; c.g.instanceCount = n; tot += n; } this.count = tot;
  }
  hit(x, y, z) {
    const i = (x + INNER / 2) / CH | 0, j = (z + INNER / 2) / CH | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const c = this.chunks.get((j + b) * NC + i + a); if (!c || y > c.y + c.top + 120) continue; for (let k = c.st; k < c.st + c.n; k++) { const dx = x - this.at[k * 4], dz = z - this.at[k * 4 + 2], w = this.sz[k * 3], e = this.sz[k * 3 + 1]; if (Math.abs(dx) > w || Math.abs(dz) > w || y > this.at[k * 4 + 1] + this.sz[k * 3 + 2]) continue; const t = this.at[k * 4 + 3], cs = Math.cos(t), sn = Math.sin(t), u = dx * cs - dz * sn, v = dx * sn + dz * cs; if (Math.abs(u) < w / 2 && Math.abs(v) < e / 2) return 'a building'; } } return null;
  }
}
const BV = `uniform float uQ; in float f,e; flat out float vF; in vec4 a; in vec3 s; out vec3 vR; out vec3 vL; flat out vec3 vN; flat out vec4 vI; flat out vec3 vC; flat out vec2 vS;
void main(){ float R=e*uQ; vF=smoothstep(R,R*.8,length(vec3(a.xz-uCam.xz,max(0.,uCam.y-a.y)))); if(vF<=0.){gl_Position=vec4(2.,2.,2.,1.);return;} float house=step(s.z,11.)*step(s.y,20.); vec3 p=position; float rise=house*s.y*.26; float wall=max(2.2,s.z-rise); vec3 q=vec3(p.x*s.x,0.,p.z*s.y); q.y=p.y<.5?-6.:p.y<1.5?wall:wall+rise+.001; if(f>.5&&house>.5){q.x*=1.06;if(p.y<1.5){q.z*=1.1;q.y-=rise*.1;}}
 vec3 n; int fi=gl_VertexID/4; if(fi==0)n=vec3(0.,0.,1.); else if(fi==1)n=vec3(0.,0.,-1.); else if(fi==2)n=vec3(1.,0.,0.); else if(fi==3)n=vec3(-1.,0.,0.); else if(fi==4)n=house>.5?normalize(vec3(0.,s.y*.5,rise)):vec3(0.,1.,0.); else if(fi==5)n=house>.5?normalize(vec3(0.,s.y*.5,-rise)):vec3(0.,1.,0.); else n=vec3(gl_VertexID<27?1.:-1.,0.,0.);
 float c=cos(a.w),d=sin(a.w); vec3 r=vec3(q.x*c+q.z*d,q.y,-q.x*d+q.z*c); vN=vec3(n.x*c+n.z*d,n.y,-n.x*d+n.z*c);
 vL=f>.5?vec3(q.xz+s.xy*.5,f):vec3(abs(n.x)>.5?q.z+s.y*.5:q.x+s.x*.5,q.y,f); vS=f>.5?s.xy:vec2(abs(n.x)>.5?s.y:s.x,wall); float h=hash(a.xz); vI=vec4(h,hash(a.zx+7.),s.z,house>.5?1.:step(s.z,16.)*step(17.,min(s.x,s.y))*2.); // kind: 0 block or tower, 1 house, 2 shed
  vC=textureLod(uColor,a.xz/INNER+.5,0.).rgb/2.2;
 vR=bend(a.xyz-uCam+r); gl_Position=projectionMatrix*viewMatrix*vec4(vR,1.); }`;
const BF = `const vec3 WALL[8]=vec3[8](vec3(.62,.61,.58),vec3(.55,.49,.38),vec3(.40,.41,.41),vec3(.22,.29,.35),vec3(.31,.33,.28),vec3(.27,.21,.165),vec3(.285,.185,.15),vec3(.13,.14,.155));
const vec3 ROOF[6]=vec3[6](vec3(.065,.065,.07),vec3(.14,.105,.085),vec3(.19,.19,.185),vec3(.10,.125,.10),vec3(.195,.125,.095),vec3(.19,.15,.115));
const vec3 FLAT[5]=vec3[5](vec3(.50,.50,.49),vec3(.31,.31,.30),vec3(.25,.23,.20),vec3(.10,.10,.105),vec3(.38,.40,.41));
const vec3 METAL[6]=vec3[6](vec3(.56,.56,.54),vec3(.38,.40,.42),vec3(.45,.41,.33),vec3(.21,.27,.35),vec3(.27,.31,.28),vec3(.32,.20,.165));
const vec3 GLASS[5]=vec3[5](vec3(.05,.10,.105),vec3(.06,.085,.12),vec3(.035,.045,.055),vec3(.10,.08,.055),vec3(.09,.125,.13));
#define PICK(T,n,h) T[int(min(h*float(n),float(n)-.01))]
in vec3 vR; in vec3 vL; flat in float vF; flat in vec3 vN; flat in vec4 vI; flat in vec3 vC; flat in vec2 vS;
void main(){ if(uCam.y+vR.y<uClipY)discard; float D=length(vR); vec3 V=-vR/D, N=vN; float h=vI.x, H=vI.z; vec3 al; float gl=0., lit=0., house=step(.5,vI.w)*step(vI.w,1.5), shed=step(1.5,vI.w), h3=fract(vI.x*17.31+vI.y*5.7);
 if(vL.z>.5){ vec2 px=fwidth(vL.xy); float fp=max(px.x,px.y), near=1.-smoothstep(.5,2.,fp);
  if(house>.5){ al=mix(PICK(ROOF,6,h3),vC,.25)*(.8+.4*vI.y); al*=mix(1.,.82+.36*hash(floor(vL.xy*vec2(.7,2.2))+h),near); }
  else { al=mix(PICK(FLAT,5,mix(h,h*h,1.-shed)),vC,.25)*(.8+.35*h3); vec2 e=min(vL.xy,vS-vL.xy); float rim=min(e.x,e.y); al*=1.-.18*texture(uNoise,(vL.xy+h*90.)/23.).r;
   vec2 c=vL.xy/9.+h*7., f=fract(c)-.5; float r=hash(floor(c)+h*53.); vec2 b=vec2(.12+.2*r,.10+.16*h3); float unit=step(r,.22)*step(4.,rim); vec2 u=smoothstep(b+px/9.,b-px/9.,abs(f)), w=smoothstep(b+px/9.,b-px/9.,abs(f+uSun.xz*.12));
   al*=1.-.55*w.x*w.y*unit*near; al=mix(al,vec3(.42,.43,.43),u.x*u.y*unit*near);                                    // plant and its shadow
   vec2 pc=abs(vL.xy-vS*.5)-vS*.19; float ph=smoothstep(fp,-fp,max(pc.x,pc.y))*step(24.,H); al=mix(al,vec3(.20,.21,.22),ph*.8); // lift housing on towers
   al=mix(al,vec3(.45,.45,.44),smoothstep(.55+fp,.55,rim)*(1.-shed*.5)*.7); } }
 else { float tower=smoothstep(22.,45.,H); vec3 w1=PICK(WALL,8,h)*(.8+.35*vI.y); w1=mix(w1,mix(vec3(.30,.32,.34),vec3(.62,.62,.60),step(.45,h3)),tower*.85); vec3 glass=mix(vec3(.05,.085,.09),PICK(GLASS,5,vI.y),tower);
  float fh=house>.5?2.8:3.3, bw=house>.5?3.2:mix(3.+1.4*h3,1.4+.8*vI.y,tower); vec2 g=vec2(vL.x/bw,vL.y/fh), q=fract(g); vec2 px=fwidth(g); float far=smoothstep(.25,.8,max(px.x,px.y));
  vec2 m=house>.5?vec2(.30,.33):mix(vec2(.22,.26),vec2(.06,.13),tower*step(.2,h)); vec2 e=smoothstep(m-px*.7,m+px*.7,q)*smoothstep(m-px*.7,m+px*.7,1.-q); if(H<20.&&vI.w<.5&&h3<.4){m.x=.07;e.x=smoothstep(m.x-px.x*.7,m.x+px.x*.7,q.x)*smoothstep(m.x-px.x*.7,m.x+px.x*.7,1.-q.x);} /* ribbon windows */ float win=e.x*e.y*step(.0,vL.y); float avg=(1.-2.*m.x)*(1.-2.*m.y); win=mix(win,avg,far); 
  vec2 G=vec2(vL.x/(bw*3.),vL.y/(fh*4.)); vec2 gp=fwidth(G); float pier=smoothstep(.16,.10,abs(fract(G.x+.5)-.5)*step(max(gp.x,gp.y),.5)+step(.5,max(gp.x,gp.y))); float slab=.82+.18*step(.12,fract(G.y)); float mott=hash(floor(G)+h*31.);
  win*=mix(1.,1.-pier*.85,tower)*mix(1.,.75+.35*mott,far); al=mix(w1*.72*slab,glass*(.7+.6*mott),win);
  if(shed>.5){ // metal or concrete-panel walls, loading doors along the foot, a strip of high windows on some
   vec2 d=vec2(vL.x/7.5,vL.y),dp=fwidth(d); float rib=1.-.12*step(.5,fract(vL.x*1.4))*(1.-smoothstep(.2,.6,fwidth(vL.x*1.4))), bay=hash(vec2(floor(d.x),h*77.)); al=PICK(METAL,6,h)*(.75+.35*vI.y)*rib;
   float door=smoothstep(.29+dp.x,.29,abs(fract(d.x)-.5))*step(vL.y,4.2)*step(bay,.42)*(1.-smoothstep(.3,.9,dp.x)); al=mix(al,mix(vec3(.10,.105,.11),vec3(.48,.48,.46),step(.5,h3)),door);
   al=mix(al,mix(PICK(METAL,6,vI.y),vec3(.1,.2,.4),.4),smoothstep(vS.y-1.6-dp.y,vS.y-1.6,vL.y)*step(.6,h3)*.8); win*=step(h3,.35)*step(vS.y-3.4,vL.y)*step(6.,vS.y); al=mix(al,glass,win); }
   gl=win*mix(.5,1.,tower); float r=hash(floor(g)+h*91.); lit=win*mix(step(.7,r),step(.45,mott)*.45,far)*(.5+h); al*=mix(.6,1.,smoothstep(0.,6.,vL.y)); }
 vec2 w=uCam.xz+vR.xz; float vis=cloudShadow(vec3(w.x,uCam.y+vR.y,w.y))*texture(uShadow,w/INNER+.5).r; vec3 c=al*light(N,vis,mix(.6,1.,smoothstep(0.,14.,vL.y)));
 if(gl>0.){vec3 R=reflect(-V,N);float F=.04+.96*pow(1.-max(dot(N,V),0.),5.);vec3 e=R.y>0.?sky(R):mix(sky(vec3(R.x,.02,R.z)),uSkyDn,.7);c+=gl*F*1.6*e;float s=pow(max(dot(R,uSun),0.),900.);c+=gl*uSunCol*vis*s*14.*F*4.;}
 c+=mix(vec3(1.,.58,.26),vec3(1.,.8,.55),h)*lit*uNight*.05; if(vF<1.)c=mix(vC*light(vec3(0.,1.,0.),vis,1.),c,vF); o_=vec4(aerial(c,vR),1.); }`;
