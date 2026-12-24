// Real streets, rails, paved land and piers. The outlines are kept as lines and drawn from above into two square ground
// maps that follow the aircraft: a sharp one close by and a coarse one out to about 8 km. The terrain shader reads them.
import * as THREE from '../../lib/three.module.js';
import { U, mat, rt, INNER } from './common.js';
const CH = 1024, NC = INNER / CH, LEVELS = [{ S: 4096, step: 256, R: 16 }, { S: 16384, step: 1024, R: 24 }]; // map width, how far it moves at a time, reach of the distance field (m)

export function parseStreets(buf) {
  const d = new DataView(buf), seg = new Map(), flat = [], piers = []; let o = 0;
  while (o < buf.byteLength) { // record: see tools/streets.mjs
    const kind = d.getUint8(o), size = d.getUint8(o + 1) / 4, n = d.getUint16(o + 2, true); let x = d.getUint16(o + 4, true) - INNER / 2, z = d.getUint16(o + 6, true) - INNER / 2; const p = [[x, z]]; o += 8;
    for (let i = 1; i < n; i++, o += 2) { const a = x, b = z; x += d.getInt8(o); z += d.getInt8(o + 1); p.push([x, z]); if (kind < 10) { const k = ((b + z) / 2 + INNER / 2) / CH | 0, l = k * NC + (((a + x) / 2 + INNER / 2) / CH | 0); let s = seg.get(l); if (!s) seg.set(l, s = []); s.push(a, b, x, z, size, kind); } }
    if (kind === 12) piers.push({ p, h: size }); else if (kind >= 10) flat.push(p);
  }
  return { seg, flat, piers };
}
// Rows of moored boats were mapped as land, which left docks standing on mud. Low ground right beside a dock becomes water.
export function carveDocks(piers, H, n) {
  const s = INNER / n, reach = 14, low = k => H[k] >= -.8 && H[k] < 3.5, cut = []; for (const { p, h } of piers) if (h < 2.5) for (let i = 1; i < p.length; i++) {
    const [a, b] = p[i - 1], dx = p[i][0] - a, dz = p[i][1] - b, L = dx * dx + dz * dz || 1, cell = v => Math.min(n - 1, Math.max(0, Math.floor((v + INNER / 2) / s)));
    for (let z = cell(Math.min(b, b + dz) - reach); z <= cell(Math.max(b, b + dz) + reach); z++) for (let x = cell(Math.min(a, a + dx) - reach); x <= cell(Math.max(a, a + dx) + reach); x++) { const X = (x + .5) * s - INNER / 2 - a, Z = (z + .5) * s - INNER / 2 - b, t = Math.min(1, Math.max(0, (X * dx + Z * dz) / L)), k = z * n + x; if (low(k) && Math.hypot(X - t * dx, Z - t * dz) < reach) { H[k] = -1.8; cut.push(k); } }
  }
  // the scraps left between docks: low patches of up to 2.5 hectares with no higher ground attached
  const seen = new Set(); for (const c of cut) for (const k of [c - 1, c + 1, c - n, c + n]) { if (seen.has(k) || !(H[k] >= -.8)) continue; const patch = [k]; let small = true; seen.add(k); for (let i = 0; i < patch.length && small; i++) for (const j of [patch[i] - 1, patch[i] + 1, patch[i] - n, patch[i] + n]) { if (!(H[j] >= -.8) || seen.has(j)) continue; seen.add(j); patch.push(j); if (!low(j) || patch.length > 100) small = false; } if (small && low(k)) for (const j of patch) H[j] = -1.8; }
}

export class Streets {
  constructor(r, { seg, flat, piers }, loc, q) {
    this.r = r;
    // ground map scene: one instanced mesh of line pieces per chunk, one mesh for all paved land
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.u = { uC: { value: new THREE.Vector2() }, uS: { value: 1 }, uR: { value: 16 } };
    const max = { uniforms: this.u, depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, head = 'uniform vec2 uC; uniform float uS,uR;\n';
    const line = mat({ ...max, vertexShader: head + `in vec4 e; in vec2 k; out vec2 vP; flat out vec4 vE; flat out vec2 vK; void main(){ vec2 a=e.xy,b=e.zw,d=b-a; float l=length(d); d=l>0.?d/l:vec2(1.,0.); float g=k.x+uR; vP=mix(a,b,position.x)+d*(position.x*2.-1.)*g+vec2(-d.y,d.x)*position.y*g-a; vE=vec4(b-a,0.,0.); vK=k; gl_Position=vec4((vP+a-uC)/uS*2.,0.,1.); }`,
      fragmentShader: head + `in vec2 vP; flat in vec4 vE; flat in vec2 vK; void main(){ float d=length(vP-vE.xy*sat(dot(vP,vE.xy)/max(dot(vE.xy,vE.xy),1e-4))), c=sat(.5-(d-vK.x)/(2.*uR)); o_=vK.y>1.5?vec4(0.,0.,0.,c):vec4(c,0.,vK.y>.5?sat(1.-d/8.):0.,0.); }` });
    const quad = new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3), qi = new THREE.Uint16BufferAttribute([0, 1, 2, 0, 2, 3], 1); this.chunks = [];
    for (const [k, s] of seg) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', quad); g.setIndex(qi); const b = new THREE.InstancedInterleavedBuffer(new Float32Array(s), 6); g.setAttribute('e', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('k', new THREE.InterleavedBufferAttribute(b, 2, 4)); g.instanceCount = s.length / 6; const m = new THREE.Mesh(g, line); m.frustumCulled = false; this.scene.add(m); this.chunks.push({ m, x: (k % NC + .5) * CH - INNER / 2, z: ((k / NC | 0) + .5) * CH - INNER / 2 }); }
    { const v = [], ix = []; for (const p of flat) { const c = p.slice(0, -1).map(a => new THREE.Vector2(...a)), n = v.length / 3; for (const f of THREE.ShapeUtils.triangulateShape(c, [])) ix.push(n + f[0], n + f[1], n + f[2]); for (const a of c) v.push(a.x, 0, a.y); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, mat({ ...max, vertexShader: head + 'void main(){gl_Position=vec4((position.xz-uC)/uS*2.,0.,1.);}', fragmentShader: 'void main(){o_=vec4(0.,1.,0.,0.);}' })); m.frustumCulled = false; this.scene.add(m); }
    this.maps = LEVELS.map(l => ({ ...l, x: NaN, z: NaN, t: rt(q.streets, q.streets, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }) })); U.uSt0.value = this.maps[0].t.texture; U.uSt1.value = this.maps[1].t.texture;
    this.buildPiers(piers, loc);
  }
  buildPiers(list, loc) {
    const { starts, docks = [] } = loc.def, clear = p => p.every(([x, z]) => starts.every(s => { const dx = x - s.x, dz = z - s.z, f = dx * Math.sin(s.h) - dz * Math.cos(s.h), side = Math.abs(dx * Math.cos(s.h) + dz * Math.sin(s.h)); return Math.hypot(dx, dz) > 45 && !(f > 0 && f < 900 && side < 40); }) && docks.every(d => Math.hypot(x - d.x, z - d.z) > d.clear)); // keep starting spots, takeoff runs and the seaplane dock free
    const v = [], ix = []; this.bins = new Map(); this.piers = list.filter(p => clear(p.p)); // vertex: x y z, then what it is: 0 top, 1-4 wall normal; plus 8 for concrete
    const add = (x, y, z, f) => { v.push(x, y, z, f); return v.length / 4 - 1; };
    for (const q of this.piers) {
      const c = q.p.slice(0, -1).map(a => new THREE.Vector2(...a)), big = q.h > 2.5 ? 8 : 0, n = v.length / 4; for (const a of c) add(a.x, q.h, a.y, big); for (const f of THREE.ShapeUtils.triangulateShape(c, [])) ix.push(n + f[0], n + f[1], n + f[2]);
      const cw = Math.sign(THREE.ShapeUtils.area(c)) || 1; for (let i = 0; i < c.length; i++) { const a = c[i], b = c[(i + 1) % c.length], w = 1 + (Math.atan2(-(b.x - a.x) * cw, (b.y - a.y) * cw) / (2 * Math.PI) + 1) % 1 * .999, k = add(a.x, q.h, a.y, big + w); add(b.x, q.h, b.y, big + w); add(b.x, -1, b.y, big + w); add(a.x, -1, a.y, big + w); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const a of c) { x0 = Math.min(x0, a.x); x1 = Math.max(x1, a.x); z0 = Math.min(z0, a.y); z1 = Math.max(z1, a.y); } for (let j = z0 >> 8; j <= z1 >> 8; j++) for (let i = x0 >> 8; i <= x1 >> 8; i++) { const k = i + ',' + j; if (!this.bins.has(k)) this.bins.set(k, []); this.bins.get(k).push(q); }
    }
    const b = new THREE.InterleavedBuffer(new Float32Array(v), 4), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('f', new THREE.InterleavedBufferAttribute(b, 1, 3)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, mat({ side: THREE.DoubleSide, vertexShader: PV, fragmentShader: PF })); this.mesh.frustumCulled = false;
  }
  // redraw a map when the aircraft has left the middle of it; at most one a frame, unless there is nothing to show yet
  update(cp) {
    for (let i = 0; i < 2; i++) {
      const m = this.maps[i], x = Math.round(cp.x / m.step) * m.step, z = Math.round(cp.z / m.step) * m.step; if (x === m.x && z === m.z) continue; const jump = !(Math.hypot(x - m.x, z - m.z) <= m.step * 2);
      m.x = x; m.z = z; this.u.uC.value.set(x, z); this.u.uS.value = m.S; this.u.uR.value = m.R; const reach = m.S / 2 + CH / 2 + 130; for (const c of this.chunks) c.m.visible = Math.abs(c.x - x) < reach && Math.abs(c.z - z) < reach;
      const r = this.r, old = r.getClearColor(new THREE.Color()), oa = r.getClearAlpha(), ac = r.autoClear; r.setClearColor(0, 0); r.autoClear = true; r.setRenderTarget(m.t); r.render(this.scene, this.cam); r.setRenderTarget(null); r.setClearColor(old, oa); r.autoClear = ac;
      const c = U.uStC.value; if (i) { c.z = x; c.w = z; } else { c.x = x; c.y = z; } if (!jump) return;
    }
  }
  hit(x, y, z) {
    if (y > 3) return null; for (const { p, h } of this.bins.get((x >> 8) + ',' + (z >> 8)) || []) { if (y > h) continue; let inside = false; for (let i = 0, j = p.length - 2; i < p.length - 1; j = i++) { const [a, b] = p[i], [c, d] = p[j]; if (b > z !== d > z && x < (c - a) * (z - b) / (d - b) + a) inside = !inside; } if (inside) return 'a dock'; } return null;
  }
}
const PV = `in float f; out vec3 vR; out vec3 vW; flat out vec4 vN; void main(){ float k=mod(f,8.); vec3 n=vec3(0.,1.,0.); if(k>.5){float a=(k-1.)*2.*PI;n=vec3(cos(a),0.,sin(a));} vN=vec4(n,step(7.5,f)); vW=position; vR=bend(position-uCam); gl_Position=projectionMatrix*viewMatrix*vec4(vR,1.); }`;
const PF = `in vec3 vR; in vec3 vW; flat in vec4 vN; void main(){ if(uCam.y+vR.y<uClipY)discard; vec3 N=vN.xyz; float D=length(vR); vec4 n=texture(uNoise,vW.xz/19.),m=texture(uNoise,vW.xz/3.1); vec3 a=mix(vec3(.20,.175,.145),vec3(.27,.265,.25),vN.w)*(.72+.35*n.r+.25*m.g);
 float seam=vN.w>.5?6.:1.2; vec2 g=vW.xz/seam,p=fwidth(g); a*=1.-.3*(1.-smoothstep(.02,.05,abs(fract(g.x)-.5)*2.))*(1.-smoothstep(.1,.4,max(p.x,p.y))); if(N.y<.5)a*=.6*smoothstep(-.5,1.2,vW.y)+.12;
 float vis=cloudShadow(vW)*texture(uShadow,vW.xz/INNER+.5).r*planeShadow(vR); o_=vec4(aerial(a*light(N,vis,mix(.6,1.,N.y)),vR),1.); }`;
