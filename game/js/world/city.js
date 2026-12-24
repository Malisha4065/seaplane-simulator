// Real building footprints and heights as instanced blocks; tall ones carry to the horizon, houses only nearby.
import * as THREE from '../../lib/three.module.js';
import { U, mat, INNER } from './common.js';
const CH = 1024, NC = INNER / CH;

export class City {
  constructor(loc, q) {
    const d = loc.bld, n = loc.def.buildings, at = new Float32Array(n * 4), sz = new Float32Array(n * 3); this.group = new THREE.Group(); this.q = q;
    const b = (i, k) => { const o = i * 12 + k, t = (o / 3 | 0) * 4 + o % 3; return d[t]; }, v = (i, k) => b(i, k * 2) * 256 + b(i, k * 2 + 1);
    const box = [], ix = []; const quad = (a, b, c, e, f) => { const k = box.length / 4; for (const p of [a, b, c, e]) box.push(...p, f); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };       // f: 0 wall, 1 roof; corners are shared, four to a face
    quad([-.5, 0, .5], [.5, 0, .5], [.5, 1, .5], [-.5, 1, .5], 0); quad([.5, 0, -.5], [-.5, 0, -.5], [-.5, 1, -.5], [.5, 1, -.5], 0); quad([.5, 0, .5], [.5, 0, -.5], [.5, 1, -.5], [.5, 1, .5], 0); quad([-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, .5], [-.5, 1, -.5], 0);
    quad([-.5, 1, .5], [.5, 1, .5], [.5, 2, 0], [-.5, 2, 0], 1); quad([.5, 1, -.5], [-.5, 1, -.5], [-.5, 2, 0], [.5, 2, 0], 1); box.push(.5, 1, .5, 0, .5, 1, -.5, 0, .5, 2, 0, 0, -.5, 1, -.5, 0, -.5, 1, .5, 0, -.5, 2, 0, 0); ix.push(24, 25, 26, 27, 28, 29);
    const pos = new THREE.InterleavedBuffer(new Float32Array(box), 4), pa = new THREE.InterleavedBufferAttribute(pos, 3, 0), fa = new THREE.InterleavedBufferAttribute(pos, 1, 3), ia = new THREE.Uint16BufferAttribute(ix, 1);
    this.material = mat({ side: THREE.DoubleSide, vertexShader: BV, fragmentShader: BF }); this.chunks = new Map(); this.at = at; this.sz = sz; let cur = -1, st = 0; const close = e => { if (cur < 0) return; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', pa); g.setIndex(ia); g.setAttribute('f', fa); g.setAttribute('a', new THREE.InstancedBufferAttribute(at.subarray(st * 4, e * 4), 4)); g.setAttribute('s', new THREE.InstancedBufferAttribute(sz.subarray(st * 3, e * 3), 3));
      const m = new THREE.Mesh(g, this.material); m.frustumCulled = false; const cx = cur % NC, cz = cur / NC | 0; let k = [0, 0, 0]; for (let i = st; i < e; i++) { const h = sz[i * 3 + 2]; if (h > 40) k[0]++; if (h > 18) k[1]++; if (h > 9.5) k[2]++; } const c = { m, g, x: (cx + .5) * CH - INNER / 2, z: (cz + .5) * CH - INNER / 2, n: e - st, st, k, y: 0, top: sz[st * 3 + 2] }; c.y = at[st * 4 + 1]; this.chunks.set(cur, c); this.group.add(m); };
    // Group by chunk, tallest first. The file is nearly in this order, but positions rounded across a chunk edge split
    // some chunks into several runs, and every chunk must be one run to be culled, thinned with distance and hit-tested.
    const key = new Uint16Array(n), order = new Uint32Array(n), start = new Uint32Array(NC * NC + 1); for (let i = 0; i < n; i++) { key[i] = Math.min(NC - 1, v(i, 1) / CH | 0) * NC + Math.min(NC - 1, v(i, 0) / CH | 0); start[key[i] + 1]++; }
    for (let k = 0; k < NC * NC; k++) start[k + 1] += start[k]; { const at = start.slice(); for (let i = 0; i < n; i++) order[at[key[i]]++] = i; } for (let k = 0; k < NC * NC; k++) if (start[k + 1] - start[k] > 1) order.subarray(start[k], start[k + 1]).sort((a, b) => v(b, 5) - v(a, 5) || a - b);
    for (let i = 0; i < n; i++) { const j = order[i]; if (key[j] !== cur) { close(i); cur = key[j]; st = i; } const X = v(j, 0) - INNER / 2, Z = v(j, 1) - INNER / 2; at[i * 4] = X; at[i * 4 + 1] = Math.max(loc.ground(X, Z), .4); at[i * 4 + 2] = Z; at[i * 4 + 3] = v(j, 4) / 65535 * Math.PI; sz[i * 3] = v(j, 2) / 10; sz[i * 3 + 1] = v(j, 3) / 10; sz[i * 3 + 2] = v(j, 5) / 10; } close(n);
    this.fr = new THREE.Frustum(); this.sp = new THREE.Sphere(new THREE.Vector3(), 800); this.m4 = new THREE.Matrix4();
  }
  update(camera, cp, mirror = false) {
    this.m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.m4, camera.coordinateSystem, camera.reversedDepth); const Q = this.q.city * (mirror ? .5 : 1); let tot = 0;
    for (const c of this.chunks.values()) { const dx = c.x - cp.x, dz = c.z - cp.z, d = Math.hypot(dx, dz, Math.max(0, cp.y - c.y)); const far = mirror ? 0 : .35, low = c.n - c.k[2]; let n = d < 3200 * Q ? c.n : d < 5500 * Q ? c.k[2] + low * (1 - (1 - far) * (d - 3200 * Q) / (2300 * Q)) | 0 : d < 14000 * Q && far ? c.k[2] + low * far * (1 - (d - 5500 * Q) / (8500 * Q)) | 0 : d < 9000 * Q ? c.k[2] : d < 16000 * Q ? c.k[1] : d < 45000 ? c.k[0] : 0; if (n) { this.sp.center.set(dx, c.y - cp.y, dz); if (!this.fr.intersectsSphere(this.sp)) n = 0; } c.m.visible = n > 0; c.g.instanceCount = n; tot += n; } this.count = tot;
  }
  hit(x, y, z) {
    const i = (x + INNER / 2) / CH | 0, j = (z + INNER / 2) / CH | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const c = this.chunks.get((j + b) * NC + i + a); if (!c || y > c.y + c.top + 120) continue; for (let k = c.st; k < c.st + c.n; k++) { const dx = x - this.at[k * 4], dz = z - this.at[k * 4 + 2], w = this.sz[k * 3], e = this.sz[k * 3 + 1]; if (Math.abs(dx) > w || Math.abs(dz) > w || y > this.at[k * 4 + 1] + this.sz[k * 3 + 2]) continue; const t = this.at[k * 4 + 3], cs = Math.cos(t), sn = Math.sin(t), u = dx * cs - dz * sn, v = dx * sn + dz * cs; if (Math.abs(u) < w / 2 && Math.abs(v) < e / 2) return 'a building'; } } return null;
  }
}
const BV = `in float f; in vec4 a; in vec3 s; out vec3 vR; out vec3 vL; flat out vec3 vN; flat out vec4 vI; flat out vec3 vC; flat out vec2 vS;
void main(){ float house=step(s.z,11.)*step(s.y,20.); vec3 p=position; float rise=house*s.y*.26; float wall=max(2.2,s.z-rise); vec3 q=vec3(p.x*s.x,0.,p.z*s.y); q.y=p.y<.5?-6.:p.y<1.5?wall:wall+rise+.001; if(f>.5&&house>.5){q.x*=1.06;if(p.y<1.5){q.z*=1.1;q.y-=rise*.1;}}
 vec3 n; int fi=gl_VertexID/4; if(fi==0)n=vec3(0.,0.,1.); else if(fi==1)n=vec3(0.,0.,-1.); else if(fi==2)n=vec3(1.,0.,0.); else if(fi==3)n=vec3(-1.,0.,0.); else if(fi==4)n=house>.5?normalize(vec3(0.,s.y*.5,rise)):vec3(0.,1.,0.); else if(fi==5)n=house>.5?normalize(vec3(0.,s.y*.5,-rise)):vec3(0.,1.,0.); else n=vec3(gl_VertexID<27?1.:-1.,0.,0.);
 float c=cos(a.w),d=sin(a.w); vec3 r=vec3(q.x*c+q.z*d,q.y,-q.x*d+q.z*c); vN=vec3(n.x*c+n.z*d,n.y,-n.x*d+n.z*c);
 vL=vec3(abs(n.x)>.5?q.z+s.y*.5:q.x+s.x*.5,q.y,f); vS=vec2(abs(n.x)>.5?s.y:s.x,wall); float h=hash(a.xz); vI=vec4(h,hash(a.zx+7.),s.z,house); vC=textureLod(uColor,a.xz/INNER+.5,0.).rgb/2.2;
 vR=bend(a.xyz-uCam+r); gl_Position=projectionMatrix*viewMatrix*vec4(vR,1.); }`;
const BF = `in vec3 vR; in vec3 vL; flat in vec3 vN; flat in vec4 vI; flat in vec3 vC; flat in vec2 vS;
void main(){ if(uCam.y+vR.y<uClipY)discard; float D=length(vR); vec3 V=-vR/D, N=vN; float h=vI.x, H=vI.z; vec3 al; float gl=0., lit=0.;
 if(vL.z>.5){ al=mix(vC*1.25,mix(vec3(.10,.095,.09),vec3(.22,.12,.09),step(.8,h)),vI.w*.65); al*=.85+.3*hash(floor(vL.xy*.8)); }
 else { float tower=smoothstep(22.,45.,H); vec3 w1=mix(vec3(.46,.46,.45),vec3(.30,.33,.35),h); w1=mix(w1,vec3(.36,.24,.19),step(.86,vI.y)*.6); w1=mix(w1,vec3(.55,.56,.55),step(vI.y,.2)); vec3 glass=mix(vec3(.05,.085,.09),vec3(.07,.10,.12),h);
  float fh=vI.w>.5?2.8:3.3, bw=vI.w>.5?3.2:mix(3.6,1.6,tower); vec2 g=vec2(vL.x/bw,vL.y/fh), q=fract(g); vec2 px=fwidth(g); float far=smoothstep(.25,.8,max(px.x,px.y));
  vec2 m=vI.w>.5?vec2(.30,.33):mix(vec2(.22,.26),vec2(.06,.13),tower*step(.2,h)); vec2 e=smoothstep(m-px*.7,m+px*.7,q)*smoothstep(m-px*.7,m+px*.7,1.-q); float win=e.x*e.y*step(.0,vL.y); float avg=(1.-2.*m.x)*(1.-2.*m.y); win=mix(win,avg,far); 
  vec2 G=vec2(vL.x/(bw*3.),vL.y/(fh*4.)); vec2 gp=fwidth(G); float pier=smoothstep(.16,.10,abs(fract(G.x+.5)-.5)*step(max(gp.x,gp.y),.5)+step(.5,max(gp.x,gp.y))); float slab=.82+.18*step(.12,fract(G.y)); float mott=hash(floor(G)+h*31.);
  win*=mix(1.,1.-pier*.85,tower)*mix(1.,.75+.35*mott,far); al=mix(w1*.62*slab,glass*(.7+.6*mott),win); gl=win*mix(.5,1.,tower); float r=hash(floor(g)+h*91.); lit=win*mix(step(.7,r),step(.45,mott)*.45,far)*(.5+h); al*=mix(.6,1.,smoothstep(0.,6.,vL.y)); }
 vec2 w=uCam.xz+vR.xz; float vis=cloudShadow(vec3(w.x,uCam.y+vR.y,w.y))*texture(uShadow,w/INNER+.5).r; vec3 c=al*light(N,vis,mix(.6,1.,smoothstep(0.,14.,vL.y)));
 if(gl>0.){vec3 R=reflect(-V,N);float F=.04+.96*pow(1.-max(dot(N,V),0.),5.);vec3 e=R.y>0.?sky(R):mix(sky(vec3(R.x,.02,R.z)),uSkyDn,.7);c+=gl*F*1.6*e;float s=pow(max(dot(R,uSun),0.),900.);c+=gl*uSunCol*vis*s*14.*F*4.;}
 c+=mix(vec3(1.,.58,.26),vec3(1.,.8,.55),h)*lit*uNight*.05; o_=vec4(aerial(c,vR),1.); }`;
