// Wind-sea spectrum (JONSWAP, limited fetch) sampled into three tileable cascades.
// The same wave lists drive the GPU water surface and the float hydrodynamics,
// so the aircraft rides the waves you see.
export const G = 9.80665;
export const TILES = [97, 23, 5.3];       // metres
export const BANDS = [[97, 9], [9, 1.9], [1.9, 0.22]];
export const N = 40;

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function spectrum(k, U, F) {                // omnidirectional S(k), m^3
  const w = Math.sqrt(G * k), wp = 22 * Math.cbrt(G * G / (U * F));
  const a = 0.076 * Math.pow(U * U / (F * G), 0.22), sg = w <= wp ? 0.07 : 0.09;
  const r = Math.exp(-((w - wp) ** 2) / (2 * sg * sg * wp * wp));
  const S = a * G * G / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * Math.pow(3.3, r);
  return S * 0.5 * Math.sqrt(G / k);
}

// dirX/dirZ: direction the wind blows TOWARDS
export function makeWaves(U, dirX, dirZ, fetch = 15000) {
  U = Math.max(U, 0.8);
  const base = Math.atan2(dirZ, dirX), out = [];
  for (let c = 0; c < 3; c++) {
    const L = TILES[c], k0 = 2 * Math.PI / BANDS[c][0], k1 = 2 * Math.PI / BANDS[c][1], R = rng(11 + c * 97), list = [];
    const nr = 10, nt = N / nr, lr = Math.log(k1 / k0) / nr;
    for (let i = 0; i < nr; i++) for (let j = 0; j < nt; j++) {
      const k = k0 * Math.exp(lr * (i + R())), u = (j + R()) / nt;
      // stratified over a cos^2 lobe, inverse sampled numerically
      let th = -Math.PI / 2; { let lo = -Math.PI / 2, hi = Math.PI / 2; for (let q = 0; q < 20; q++) { th = (lo + hi) / 2; ((th + Math.PI / 2) + Math.sin(2 * th) / 2) / Math.PI < u ? lo = th : hi = th; } }
      const f = 2 * Math.PI / L;
      let nx = Math.round(Math.cos(base + th) * k / f), nz = Math.round(Math.sin(base + th) * k / f);
      if (!nx && !nz) nx = 1;
      const kx = nx * f, kz = nz * f, kk = Math.hypot(kx, kz);
      const a = Math.sqrt(2 * spectrum(k, U, fetch) * k * lr / nt) * (c === 2 ? 0.8 : 1);
      list.push({ kx, kz, a, w: Math.sqrt(G * kk + 7.3e-5 * kk ** 3), p: R() * 6.2832 });
    }
    out.push(list);
  }
  return out;
}

export class WaveField {
  constructor() { this.set(4, 1, 0); }
  set(U, dx, dz) {
    this.U = U; this.sets = makeWaves(U, dx, dz);
    const l = [...this.sets[0], ...this.sets[1]]; this.n = l.length;
    this.kx = Float64Array.from(l, v => v.kx); this.kz = Float64Array.from(l, v => v.kz);
    this.a = Float64Array.from(l, v => v.a); this.w = Float64Array.from(l, v => v.w); this.p = Float64Array.from(l, v => v.p);
    this.Hs = 4 * Math.sqrt(l.reduce((s, v) => s + v.a * v.a / 2, 0));
  }
  // out: [height, dh/dx, dh/dz, dh/dt]
  sample(x, z, t, amp, out) {
    let h = 0, hx = 0, hz = 0, ht = 0; const { kx, kz, a, w, p, n } = this;
    for (let i = 0; i < n; i++) { const q = kx[i] * x + kz[i] * z - w[i] * t + p[i], s = a[i] * Math.sin(q), c = a[i] * Math.cos(q); h += c; hx -= kx[i] * s; hz -= kz[i] * s; ht += w[i] * s; }
    out[0] = h * amp; out[1] = hx * amp; out[2] = hz * amp; out[3] = ht * amp; return out;
  }
}
// sheltered water near the shore is calmer; identical expression in the water shader
export const shelter = depth => { const t = Math.min(1, Math.max(0, depth / 45)); return 0.3 + 0.7 * t * t * (3 - 2 * t); };
