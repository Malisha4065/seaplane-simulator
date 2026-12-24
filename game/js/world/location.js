// Loads one location (a self-contained folder of real-world data) and answers CPU queries about it.
import * as THREE from '../../lib/three.module.js';
import { U, INNER, OUTER, HN, FN, pass, fsMat, rt, noiseTexture } from './common.js';
import { parseStreets, carveDocks } from './streets.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
async function bitmap(url, note, opt = {}) {
  const res = await fetch(url); if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const rd = res.body.getReader(), parts = []; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); note(value.length); }
  return createImageBitmap(new Blob(parts, { type: url.endsWith('png') ? 'image/png' : 'image/jpeg' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...opt });
}
function pixels(b) { const c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); b.close(); return x.getImageData(0, 0, c.width, c.height).data; }
function heights(b) { const n = b.width, d = pixels(b), h = new Float32Array(n * n); for (let i = 0; i < h.length; i++) h[i] = (d[i * 4] * 256 + d[i * 4 + 1]) / 20 - 100; return h; }
const ftex = (h, n) => { const t = new THREE.DataTexture(h, n, n, THREE.RedFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };

export class Location {
  constructor(def) { this.def = def; }
  async load(r, q, progress) {
    const base = this.def.path, total = this.def.bytes; let got = 0; const note = n => { got += n; progress(Math.min(.97, got / total)); }, L = (f, o) => bitmap(base + f, note, o);
    const cs = q.color, half = cs / 2, big = { resizeWidth: half, resizeHeight: half, resizeQuality: 'high' };
    const ph = L('height.png'), pf = L('height_far.png'), pw = L('water.png'), pb = L('buildings.png'), pc = ['00', '01', '10', '11'].map(k => L(`color_${k}.jpg`, half === 3072 ? {} : big)), pcf = L('color_far.jpg'), ps = fetch(base + 'streets.bin').then(async f => { if (!f.ok) throw new Error('streets.bin: ' + f.status); const b = await f.arrayBuffer(); note(b.byteLength); return b; }), pm = L('map.jpg').catch(() => null), pcv = L('cover.jpg', { resizeWidth: 2048, resizeHeight: 2048, resizeQuality: 'high' });
    this.H = heights(await ph); this.HF = heights(await pf); { const d = pixels(await pw), w = this.W = new Uint8Array(HN * HN); for (let i = 0; i < w.length; i++) w[i] = d[i * 4]; }
    this.bld = pixels(await pb); this.streets = parseStreets(await ps); carveDocks(this.streets.piers, this.H, HN); this.map = await pm; // ready before the menu: once frames are being drawn, a late picture can wait many seconds for its turn
    U.uH.value = ftex(this.H, HN); U.uHF.value = ftex(this.HF, FN); r.initTexture(U.uH.value); r.initTexture(U.uHF.value);
    // satellite colour, four quadrants copied into one texture
    const tex = (b, srgb, aniso = 8) => { const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
    { const c = new OffscreenCanvas(cs, cs), x = c.getContext('2d'); for (let i = 0; i < 4; i++) { const b = await pc[i]; x.drawImage(b, (i % 2) * half, (i >> 1) * half); b.close(); } const t = U.uColor.value = tex(c, true); r.initTexture(t); c.width = c.height = 1; }
    U.uColorF.value = tex(await pcf, true); const cv = await pcv; { const c = new OffscreenCanvas(2048, 2048), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0); const d = x.getImageData(0, 0, 2048, 2048).data; this.cover = new Uint8Array(2048 * 2048); for (let i = 0; i < this.cover.length; i++) this.cover[i] = d[i * 4]; } U.uCover.value = tex(cv, false, 2);
    U.uNoise.value ||= noiseTexture();
    // normals from heights
    const nm = (h, n, s) => { const t = rt(n, n, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }), m = fsMat(`uniform sampler2D t;float g(ivec2 p){return texelFetch(t,clamp(p,ivec2(0),ivec2(${n - 1})),0).r;}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);float a=0.,b=0.;for(int i=-1;i<=1;i++){float w=i==0?2.:1.;a+=w*(g(p+ivec2(1,i))-g(p+ivec2(-1,i)));b+=w*(g(p+ivec2(i,1))-g(p+ivec2(i,-1)));}
vec3 N=normalize(vec3(-a/${(8 * s).toFixed(1)},1.,-b/${(8 * s).toFixed(1)}));float c=g(p),m=0.;for(int i=0;i<8;i++){float q=float(i)*.785;for(int k=1;k<4;k++){float R=float(k*k)*3.;m+=max(0.,g(p+ivec2(vec2(cos(q),sin(q))*R))-c)/(R*${s.toFixed(1)});}}
o_=vec4(N.xz*.5+.5,exp(-m/24.*1.5),1.);}`, { t: { value: h } }); pass(r, m, t); m.dispose(); return t; };
    this.nrm = nm(U.uH.value, HN, INNER / HN); this.nrmF = nm(U.uHF.value, FN, OUTER / FN); U.uN.value = this.nrm.texture; U.uNF.value = this.nrmF.texture;
    this.sh = rt(2048, 2048, { type: THREE.UnsignedByteType, format: THREE.RedFormat }); U.uShadow.value = this.sh.texture;
    this.shM = fsMat(`void main(){vec2 w=(vUv-.5)*INNER;float h=heightAt(w)+3.,v=1.;vec2 d=normalize(uSun.xz+1e-5);float tn=uSun.y/max(length(uSun.xz),1e-4);float s=40.;
for(int i=0;i<56;i++){float e=heightAt(w+d*s)-(h+tn*s);v=min(v,.5-.5*e/(s*.012+4.));if(v<=0.||h+tn*s>2700.)break;s*=1.09;s+=24.;}o_=vec4(sat(v));}`);
    r.setRenderTarget(null); this.scanLakes(); progress(1); return this;
  }
  bakeSun(r) { pass(r, this.shM, this.sh); r.setRenderTarget(null); }
  _b(h, n, size, x, z) { const u = clamp((x / size + .5) * n - .5, 0, n - 1.001), v = clamp((z / size + .5) * n - .5, 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * n + i; return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + n] * (1 - a) + h[o + n + 1] * a) * b; }
  ground(x, z) {
    const m = Math.max(Math.abs(x), Math.abs(z)), t = clamp((m - (INNER / 2 - 1800)) / 1600, 0, 1), k = 1 - t * t * (3 - 2 * t);
    return (k > 0 ? k * this._b(this.H, HN, INNER, x, z) : 0) + (k < 1 ? (1 - k) * this._b(this.HF, FN, OUTER, x, z) : 0);
  }
  cell(x, z) { const i = (x / INNER + .5) * HN | 0, j = (z / INNER + .5) * HN | 0; return i < 0 || j < 0 || i >= HN || j >= HN ? 0 : this.W[j * HN + i]; }
  // surface level of the water at a point, or null over dry land
  water(x, z) {
    if (Math.max(Math.abs(x), Math.abs(z)) < INNER / 2) { const c = this.cell(x, z); if (c && c < 255) return this.lakes[c]?.level ?? null; }
    return this.ground(x, z) < 0 ? 0 : null;
  }
  trees(x, z) { const i = (x / INNER + .5) * 2048 | 0, j = (z / INNER + .5) * 2048 | 0; return i < 0 || j < 0 || i > 2047 || j > 2047 ? 0 : this.cover[j * 2048 + i] / 255; }
  scanLakes() { // level = highest bed + the 0.4 m the baking step carved below it
    const L = this.lakes = {}, W = this.W, H = this.H; this.lakeSpans = [];
    for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) { const c = W[j * HN + i]; if (!c || c === 255) continue; const l = L[c] ||= { id: c, max: -1e9, x: 0, z: 0, n: 0 }; const h = H[j * HN + i]; if (h > l.max) l.max = h; l.x += i; l.z += j; l.n++; }
    for (const l of Object.values(L)) { l.level = l.max + .4 + 16 * .12; l.x = (l.x / l.n + .5) * 16 - INNER / 2; l.z = (l.z / l.n + .5) * 16 - INNER / 2; }
    // spans of cells, grown by one cell so the surface meets the shore
    for (let j = 1; j < HN - 1; j++) { let s = -1, id = 0; for (let i = 1; i < HN; i++) { let c = 0; if (i < HN - 1) for (let a = -1; a <= 1 && !c; a++) for (let b = -1; b <= 1; b++) { const v = W[(j + a) * HN + i + b]; if (v && v < 255) { c = v; break; } } if (c !== id) { if (id) this.lakeSpans.push([s, i, j, id]); s = i; id = c; } } }
  }
}
