// Six-degree-of-freedom floatplane model, in the class of a DHC-2 Beaver on floats.
// Blade-element style: every wing and tail strip and every float section sees its
// own local flow, so stalls, slipstream, adverse yaw, porpoising and the "hump"
// on the take-off run come out of the forces and are not scripted.
// World: x east, y up, z south. Body: x right, y up, -z forward. SI units.
import { shelter } from './waves.js';

const { sin, cos, abs, sqrt, min, max, PI, hypot, atan2, exp, tanh } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const D2R = PI / 180, HP = 745.7;

export const SPEC = {
  name: 'Beaver-class floatplane', emptyMass: 1770, crew: 170, fuelMax: 260, // kg
  I: [8300, 12900, 6600],                                                    // pitch, yaw, roll
  span: 14.63, S: 23.2, AR: 9.2, propD: 2.59, maxHP: 450, maxRPM: 2300, flapMax: 50,
};

const strips = [];
(function wing() {
  const n = 7, half = SPEC.span / 2, dy = half / n, chord = SPEC.S / SPEC.span;
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const x = s * (i + 0.5) * dy, ail = i >= 4 ? 1 : 0;
    strips.push({ kind: 'wing', p: [x, 0.82 + abs(x) * 0.022, 0.06], S: dy * chord, n: [-s * 0.035, 1, 0], inc: (3.2 - 2.2 * i / n) * D2R, flap: i < 4 ? 1 : 0.35, ail: ail * s, wash: abs(x) < 1.5 ? 1 : 0, e: i === n - 1 ? 0.82 : 1 });
  }
})();
for (const s of [-1, 1]) strips.push({ kind: 'htail', p: [s * 1.15, 0.25, 5.35], S: 2.25, n: [0, 1, 0], inc: 0.6 * D2R, wash: 0.75 });
strips.push({ kind: 'fin', p: [0, 0.75, 5.5], S: 2.35, n: [1, 0, 0], inc: 0, wash: 0.75 });
strips.push({ kind: 'fin', p: [0, -0.35, 5.0], S: 0.7, n: [1, 0, 0], inc: 0, wash: 0.4, fixed: 1 });

// bluff parts: drag areas (forward, side, vertical) and side-lift slope
const bodies = [
  { p: [0, -0.1, -1.7], f: 0.36, s: 1.5, v: 1.4, k: 1.5, wash: 0.6 },
  { p: [0, 0.1, 2.2], f: 0.10, s: 1.9, v: 1.5, k: 0.9, wash: 0.3 },
  { p: [-1.45, -1.95, -1.5], f: 0.115, s: 0.9, v: 1.2, k: 0.8, wash: 0 }, { p: [1.45, -1.95, -1.5], f: 0.115, s: 0.9, v: 1.2, k: 0.8, wash: 0 },
  { p: [-1.45, -1.8, 2.0], f: 0.03, s: 0.8, v: 1.0, k: 0.7, wash: 0 }, { p: [1.45, -1.8, 2.0], f: 0.03, s: 0.8, v: 1.0, k: 0.7, wash: 0 },
  { p: [0, -0.9, -0.2], f: 0.15, s: 0.4, v: 0.1, k: 0, wash: 0.5 },
];

// ---- float geometry (shared with the visual model)
export const FLOAT = { x: 1.45, bow: -4.25, step: 0.42, stern: 3.65, keel: -2.36, beam: 0.92, stepH: 0.17, height: 0.78, dead: 0.40, aft: 6.6 * D2R };
export function keelY(z) {
  const F = FLOAT;
  if (z > F.step) return F.keel + F.stepH + (z - F.step) * Math.tan(F.aft);
  const u = clamp((F.step - z - 1.5) / (F.step - F.bow - 1.5), 0, 1);
  return F.keel + 0.62 * Math.pow(u, 2.4);
}
export function beamAt(z) {
  const F = FLOAT;
  if (z > F.step) return F.beam * (1 - 0.62 * Math.pow((z - F.step) / (F.stern - F.step), 1.5));
  const u = clamp((F.step - z - 2.6) / (F.step - F.bow - 2.6), 0, 1); return F.beam * sqrt(max(0.02, 1 - u * u * 0.96));
}
const secs = [];
(function () {
  const F = FLOAT, add = (a, b, n, aft) => { const dz = (b - a) / n; for (let i = 0; i < n; i++) { const z = a + (i + 0.5) * dz, sl = (keelY(a + (i + 1) * dz - 1e-3) - keelY(a + i * dz + 1e-3)) / dz; const l = hypot(1, sl); for (const s of [-1, 1]) secs.push({ x: s * F.x, y: keelY(z), z, dz, b: beamAt(z), m: [0, -1 / l, sl / l], aft, side: s, d: 0 }); } };
  add(F.bow, F.step, 9, false); add(F.step, F.stern, 5, true);
})();

// points that must not touch anything
const hardPoints = [
  { p: [0, -1.15, -3.45], n: 'propeller' }, { p: [-7.25, 0.95, 0.1], n: 'left wing' }, { p: [7.25, 0.95, 0.1], n: 'right wing' },
  { p: [0, 1.9, 5.8], n: 'tail' }, { p: [0, 1.2, 0], n: 'cabin roof' }, { p: [0, -0.75, -1], n: 'fuselage' },
];

export class Seaplane {
  constructor(env) {
    this.env = env;        // { ground(x,z), water(x,z) -> level or null, waves, wind(x,y,z,t,out), obstacle(x,y,z) }
    this.pos = [0, 2, 0]; this.q = [0, 0, 0, 1]; this.vel = [0, 0, 0]; this.w = [0, 0, 0];
    this.ctl = { elev: 0, ail: 0, rud: 0, trim: 0, throttle: 0, prop: 1, flap: 0, waterRudder: false };
    this.flapPos = 0; this.surf = { e: 0, a: 0, r: 0 };
    this.rpm = 0; this.mp = 29.9; this.power = 0; this.engineOn = false; this.starter = 0; this.fuel = 180; this.payload = 0; this.moor = null; this.cht = 15;
    this.t = 0; this.crashed = null; this.onWater = false; this.wet = 0; this.g = 1; this.aoa = 0; this.beta = 0; this.ias = 0; this.tas = 0; this.stall = 0;
    this.thrust = 0; this.vi = 0; this.secs = secs; this.spray = secs.map(() => 0); this.F = [0, 0, 0]; this.M = [0, 0, 0]; this.R = new Float64Array(9);
    this.lastTouch = null; this.waterDist = 0; this.acc = 0; this.wind = [0, 0, 0]; this._w = [0, 0, 0, 0]; this.gLoad = 1; this.airTime = 0; this.agl = 0; this.dragW = 0;
    this.rot();
  }
  get mass() { return SPEC.emptyMass + SPEC.crew + this.fuel + this.payload; }
  rot() {
    const [x, y, z, w] = this.q, R = this.R;
    R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w);
    R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w);
    R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y);
  }
  reset(o) {  // {x,y,z,heading(rad, 0=north, clockwise), speed, engine, flap, payload(kg), moor}
    const h = -(o.heading || 0); this.q = [0, sin(h / 2), 0, cos(h / 2)]; this.rot();
    const lvl = this.env.water(o.x, o.z); this.pos = [o.x, o.y ?? ((lvl ?? this.env.ground(o.x, o.z)) + 2.02), o.z];
    const s = o.speed || 0; this.vel = [-this.R[2] * s, 0, -this.R[8] * s]; this.w = [0, 0, 0]; this.crashed = null; this.lastTouch = null; this.airTime = 0; this.waterDist = 0;
    this.engineOn = o.engine !== false; this.rpm = this.engineOn ? (s ? 1900 : 650) : 0; Object.assign(this.ctl, { elev: 0, ail: 0, rud: 0, trim: s ? 0.05 : 0.12, throttle: s ? 0.55 : 0, prop: s ? 0.72 : 1, flap: o.flap || 0, waterRudder: !s });
    this.flapPos = this.ctl.flap; this.fuel = 180; this.payload = o.payload || 0; this.moor = o.moor || null; this.starter = 0; this.vi = 0; this.mp = this.engineOn ? (s ? 24 : 11.5) : 29.9; this.surf = { e: 0, a: 0, r: 0 }; this.gLoad = 1;
  }
  // attitude read-outs
  get heading() { const h = atan2(-this.R[2], this.R[8]); return (h + 2 * PI) % (2 * PI); }
  get pitch() { return Math.asin(clamp(-this.R[5], -1, 1)); }
  get bank() { return atan2(-this.R[3], this.R[4]); }
  get vs() { return this.vel[1]; }

  step(dt) { this.acc += min(dt, 0.1); const h = 1 / 240; while (this.acc >= h) { this.acc -= h; if (!this.crashed) this.sub(h); } }

  force(p, fx, fy, fz) { // body-frame force at body point
    const F = this.F, M = this.M; F[0] += fx; F[1] += fy; F[2] += fz;
    M[0] += p[1] * fz - p[2] * fy; M[1] += p[2] * fx - p[0] * fz; M[2] += p[0] * fy - p[1] * fx;
  }
  sub(dt) {
    const { R, ctl, env, pos, vel, w } = this; this.t += dt; const F = this.F, M = this.M; F[0] = F[1] = F[2] = M[0] = M[1] = M[2] = 0;
    // actuators
    const mv = (a, b, r) => a + clamp(b - a, -r * dt, r * dt);
    this.surf.e = mv(this.surf.e, clamp(ctl.elev, -1, 1), 5); this.surf.a = mv(this.surf.a, clamp(ctl.ail, -1, 1), 5); this.surf.r = mv(this.surf.r, clamp(ctl.rud, -1, 1), 4);
    this.flapPos = mv(this.flapPos, ctl.flap, 0.22);
    // air
    const alt = pos[1], T = 288.15 - 0.0065 * alt, delta = Math.pow(T / 288.15, 5.2559), rho = 1.225 * delta * 288.15 / T; this.rho = rho; this.delta = delta;
    const W = env.wind(pos[0], pos[1], pos[2], this.t, this.wind);
    const ax = vel[0] - W[0], ay = vel[1] - W[1], az = vel[2] - W[2];
    const bx = R[0] * ax + R[3] * ay + R[6] * az, by = R[1] * ax + R[4] * ay + R[7] * az, bz = R[2] * ax + R[5] * ay + R[8] * az; // air velocity of CG, body
    const V = hypot(bx, by, bz), fwd = max(-bz, 0); this.tas = V; this.ias = sqrt(rho / 1.225) * max(-bz, 0);
    this.aoa = V > 2 ? atan2(-by, -bz) : 0; this.beta = V > 2 ? atan2(bx, -bz) : 0;
    this.engine(dt, rho, delta, fwd);
    const wash = 2 * this.vi;

    // ground effect uses height above whatever is below
    const gnd = env.ground(pos[0], pos[2]), wl = env.water(pos[0], pos[2]), surfY = wl === null ? gnd : max(gnd, wl); this.agl = pos[1] - 2.2 - surfY; this.surfY = surfY;
    const hb = max(0.12, (pos[1] + 0.85 - surfY) / SPEC.span), ge = (16 * hb) ** 2 / (1 + (16 * hb) ** 2);

    let CLw = 0, stall = 0; const flap = this.flapPos;
    for (const s of strips) {
      const p = s.p, w0 = w[0], w1 = w[1], w2 = w[2];
      let vx = bx + w1 * p[2] - w2 * p[1], vy = by + w2 * p[0] - w0 * p[2], vz = bz + w0 * p[1] - w1 * p[0];
      vz -= wash * s.wash; if (s.kind === 'fin') vx -= wash * 0.055 * s.wash;            // spiral slipstream
      if (s.kind === 'htail') vy += -vz * 0.0 + this.eps * max(-bz, 0);                    // wing downwash lowers tail incidence
      const n = s.n, vn = vx * n[0] + vy * n[1], vf = -vz, q = 0.5 * rho * (vf * vf + vn * vn); if (q < 1e-3) continue;
      let a = atan2(-vn, abs(vf) < 0.01 ? 0.01 : vf) + s.inc, cl, cd;
      if (s.kind === 'wing') {
        const df = flap * s.flap, da = s.ail * this.surf.a, a0 = -3.2 * D2R - df * 11.5 * D2R + da * (da * 1 > 0 ? 5.0 : 6.6) * D2R; // right aileron up for right roll
        const slope = 5.0, clmax = (1.86 + 1.02 * df) , as = clmax / slope; let ae = a - a0;
        const st = 1 / (1 + exp(-(ae - as * 1.02) / 0.036)), sn = 1 / (1 + exp((ae + 0.27) / 0.03)), sep = clamp(st + sn, 0, 1);
        const att = slope * ae, plate = 1.05 * sin(2 * a) + 0.25 * df;
        cl = att * (1 - sep) + plate * sep; if (abs(vf) < 1 && vf < 0) cl *= 0.3;
        cd = 0.0105 + 0.055 * df * df + 0.02 * df + 0.007 * abs(da) + (1 - sep) * cl * cl / (PI * 0.80 * SPEC.AR) * ge + sep * (0.12 + 1.75 * sin(a) ** 2);
        cl *= s.e; CLw += cl * s.S / SPEC.S; stall += st * s.S / SPEC.S;
      } else {
        const ctlA = s.kind === 'htail' ? (-this.surf.e * 0.33 - ctl.trim * 0.16) : s.fixed ? 0 : -this.surf.r * 0.34;
        const sl = s.kind === 'htail' ? 3.7 : 2.7, ae = a + ctlA, sep = 1 / (1 + exp(-(abs(ae) - 0.33) / 0.03));
        cl = sl * ae * (1 - sep) + 1.0 * sin(2 * ae) * sep; cd = 0.010 + cl * cl * 0.09 * (1 - sep) + sep * 1.3 * sin(ae) ** 2 + 0.03 * ctlA * ctlA;
      }
      const L = q * s.S * cl, D = q * s.S * cd, m = hypot(vf, vn) || 1, uf = vf / m, un = -vn / m; // lift perpendicular to flow in (n, forward) plane
      const fn = L * uf + D * un, ff = L * un - D * uf; this.force(p, n[0] * fn, n[1] * fn, -ff);
    }
    this.eps += ((0.62 * CLw * 2 / (PI * SPEC.AR) * (0.35 + 0.65 * ge) * 1.0) - this.eps) * min(1, dt * 8); this.CL = CLw; this.stall = stall;
    for (const b of bodies) {
      const p = b.p, vx = bx + w[1] * p[2] - w[2] * p[1], vy = by + w[2] * p[0] - w[0] * p[2], vz = bz + w[0] * p[1] - w[1] * p[0] - wash * b.wash * 0.7;
      const v = hypot(vx, vy, vz), h = 0.5 * rho; this.force(p, -h * vx * (abs(vx) * b.s + v * b.k), -h * vy * (abs(vy) * b.v + v * b.k * 0.5), -h * vz * v * b.f);
    }
    // propeller: thrust, torque reaction (partly rigged out by wing incidence, as on the real type), P-factor, gyroscopic precession (rotor spins clockwise seen from behind)
    const thr = this.thrust, om = this.rpm * PI / 30, Q = om > 20 ? this.power / om : 0; this.force([0, -0.02, -3.1], 0, 0, -thr);
    M[2] += Q * 0.45; M[1] += thr * 0.30 * clamp(this.aoa, -0.4, 0.4) * (fwd > 5 ? 1 : 0); const Hz = -9 * om; M[0] -= w[1] * Hz; M[1] += w[0] * Hz;

    this.hydro(dt); this.contacts(dt, gnd); if (this.moor) this.lines();

    // integrate
    const m = this.mass, fx = R[0] * F[0] + R[1] * F[1] + R[2] * F[2], fy = R[3] * F[0] + R[4] * F[1] + R[5] * F[2], fz = R[6] * F[0] + R[7] * F[1] + R[8] * F[2];
    this.gLoad += (F[1] / m / 9.80665 - this.gLoad) * min(1, dt * 12);
    vel[0] += fx / m * dt; vel[1] += (fy / m - 9.80665) * dt; vel[2] += fz / m * dt;
    const I = SPEC.I; const w0 = w[0], w1 = w[1], w2 = w[2];
    w[0] += (M[0] - (I[2] - I[1]) * w1 * w2) / I[0] * dt; w[1] += (M[1] - (I[0] - I[2]) * w2 * w0) / I[1] * dt; w[2] += (M[2] - (I[1] - I[0]) * w0 * w1) / I[2] * dt;
    for (let i = 0; i < 3; i++) { pos[i] += vel[i] * dt; w[i] = clamp(w[i], -8, 8); }
    const [x, y, z, k] = this.q, a = w[0] * dt / 2, b = w[1] * dt / 2, c = w[2] * dt / 2;
    const nq = [x + k * a + y * c - z * b, y + k * b + z * a - x * c, z + k * c + x * b - y * a, k - x * a - y * b - z * c], l = hypot(...nq); this.q = nq.map(v => v / l); this.rot();
    if (!isFinite(pos[0] + vel[0] + w[0])) this.crash('Simulation error');
  }

  engine(dt, rho, delta, V) {
    const c = this.ctl, A = PI / 4 * SPEC.propD ** 2; this.starter = max(0, this.starter - dt);
    if (this.fuel <= 0) this.engineOn = false;
    if (this.starter > 0 && !this.engineOn && this.fuel > 0 && this.rpm > 95 && this.starter < 1.1) this.engineOn = true;
    const avail = min(36.5, 43.5 * delta), run = this.engineOn;
    const mpT = run ? 11.5 + (avail - 11.5) * Math.pow(c.throttle, 0.85) : 29.92 * delta; this.mp += (mpT - this.mp) * min(1, dt * 4);
    const set = 1350 + (SPEC.maxRPM - 1350) * c.prop;
    let P = run ? SPEC.maxHP * HP * clamp((this.mp - 9.6) / 26.9, 0, 1.02) * clamp(this.rpm / 2300, 0.12, 1) ** 0.9 * (0.92 + 0.08 * rho / 1.225) : 0;
    const n3 = P / (0.040 * rho * SPEC.propD ** 5); const nf = Math.cbrt(max(n3, 0)) * 60;          // speed the fine-pitch blade settles at
    const wm = V * 60 / (SPEC.propD * 0.72) * (run ? 0.80 : 0.42);                                     // windmilling
    let tgt = run ? min(set, max(560, nf * (1 + V * 0.004), wm)) : min(set, V > 28 ? wm : 0); if (!run && this.starter > 0) tgt = 120;
    this.rpm += (tgt - this.rpm) * min(1, dt * (run ? 2.2 : this.starter > 0 ? 3 : 0.9)); if (!run && this.rpm < 2 && !this.starter) this.rpm = 0; this.power = P;
    // momentum theory with a profile-loss factor
    const J = V / max(3, this.rpm / 60 * SPEC.propD), eta = 0.70 + 0.17 * smooth(0, 0.7, J); const Pe = eta * P; let vi = Math.cbrt(Pe / (2 * rho * A));   // static value bounds the root from above, so Newton converges
    for (let i = 0; i < 6; i++) { const f = 2 * rho * A * vi * (V + vi) ** 2 - Pe, d = 2 * rho * A * ((V + vi) ** 2 + 2 * vi * (V + vi)) + 1; vi = max(0, vi - f / d); }
    this.vi = vi; const drag = 0.5 * rho * V * V * A * (run ? 0.075 * (1 - smooth(0, 0.35, P / (450 * HP))) : 0.10); this.thrust = 2 * rho * A * vi * (V + vi) - drag;
    if (run) { this.fuel = max(0, this.fuel - (P / HP * 0.23 + 4) / 3600 * dt); } this.cht += ((run ? 95 + 115 * P / (450 * HP) - V * 0.35 : 15) - this.cht) * dt / 45;
    this.fuelFlow = run ? (P / HP * 0.23 + 4) : 0;
  }

  hydro(dt) {
    const { R, pos, vel, w, env } = this, lvl = env.water(pos[0], pos[2]); let wet = 0, tot = 0, drag = 0;
    if (lvl === null || pos[1] - lvl > 14) { for (const s of secs) s.d = 0; this.setWet(0, dt); return; }
    const amp = shelter(lvl - env.ground(pos[0], pos[2])), out = this._w, t = this.t;
    for (let i = 0; i < secs.length; i++) {
      const s = secs[i], X = s.x, Y = s.y, Z = s.z, wx = pos[0] + R[0] * X + R[1] * Y + R[2] * Z, wy = pos[1] + R[3] * X + R[4] * Y + R[5] * Z, wz = pos[2] + R[6] * X + R[7] * Y + R[8] * Z;
      this.spray[i] = 0; if (wy - lvl > 1.6) { s.d = 0; continue; }
      env.waves.sample(wx, wz, t, amp, out); const eta = lvl + out[0];
      // velocity of section relative to the water, body frame
      const cx = w[1] * Z - w[2] * Y, cy = w[2] * X - w[0] * Z, cz = w[0] * Y - w[1] * X;
      const ry = vel[1] - out[3]; const vx = R[0] * vel[0] + R[3] * ry + R[6] * vel[2] + cx, vy = R[1] * vel[0] + R[4] * ry + R[7] * vel[2] + cy, vz = R[2] * vel[0] + R[5] * ry + R[8] * vel[2] + cz;
      const u = -vz; let d = eta - wy; if (s.aft) d -= clamp((u - 4) * 0.028, 0, 0.2);                    // trough behind the step
      s.d = d; if (d <= 0) continue;
      const b = s.b, dv = b / 2 * FLOAT.dead, ds = min(d, FLOAT.height), width = d < dv ? b * d / dv : b, area = d < dv ? b * d * d / (2 * dv) : b * (ds - dv / 2);
      const p = [X, Y + min(d, 0.8) * 0.45, Z], B = 1000 * 9.80665 * area * s.dz; tot += area * s.dz;
      this.force(p, B * (R[3] - out[1] * R[0] - out[2] * R[6]), B * (R[4] - out[1] * R[1] - out[2] * R[7]), B * (R[5] - out[1] * R[2] - out[2] * R[8]));
      // planing pressure on the vee bottom, plus slam and heave damping
      const m = s.m, vn = vx * m[0] + vy * m[1] + vz * m[2], vv = hypot(vx, vy, vz); let P = 0;
      if (vn > 0) { P = 500 * width * s.dz * (0.62 * vv * vn + 0.9 * vn * vn) + 420 * width * s.dz * vn; P = min(P, 42000); }
      else if (d > 0.05) P = max(500 * width * s.dz * (s.aft ? 0.12 : 0.05) * vv * vn + 420 * width * s.dz * vn, -B * 0.5);
      this.force(p, -m[0] * P, -m[1] * P, -m[2] * P);
      if (vn > 5.2 && u > 0 && width > 0.3) this.impact = max(this.impact || 0, vn);
      // skin friction, form drag, keel side force
      const wa = (width * 1.1 + 2 * max(0, ds - dv)) * s.dz, fz = -500 * (0.0042 * wa + (s.aft ? 0.012 : 0.010) * area) * vz * abs(vz), dd = min(d, 0.8);
      const fx = -500 * dd * s.dz * (1.0 * vx * abs(vx) + 0.75 * abs(u) * vx) - 60 * dd * s.dz * vx; this.force([X, Y + dd * 0.4, Z], clamp(fx, -26000, 26000), 0, fz); drag -= fz;
      wet++; if (u > 2.5) this.spray[i] = min(1, (u - 2.5) / 16) * min(1, width / b) * (s.aft ? 0.45 : 1);
    }
    if (this.ctl.waterRudder) for (const sd of [-1, 1]) {                    // retractable rudders on the float heels
      const X = sd * FLOAT.x, Y = -2.05, Z = 3.85, wy = pos[1] + R[3] * X + R[4] * Y + R[5] * Z; if (wy > lvl + 0.12) continue;
      const vx = R[0] * vel[0] + R[3] * vel[1] + R[6] * vel[2] + w[1] * Z - w[2] * Y, vz = R[2] * vel[0] + R[5] * vel[1] + R[8] * vel[2] - w[1] * X + w[0] * Y, u = -vz, vv = hypot(u, vx);
      const a = clamp(-atan2(vx, max(abs(u), 0.3)) * Math.sign(u || 1) - this.surf.r * 0.62, -0.7, 0.7); this.force([X, Y, Z], 500 * 0.16 * 2.6 * a * vv * (abs(u) + 0.2), 0, -500 * 0.16 * a * a * 1.2 * u * abs(u));
    }
    this.dragW = drag; this.setWet(wet / secs.length, dt);
    if (this.impact > 0) { const v = this.impact; this.impact = 0; if (v > 7.2) this.crash('Hit the water too hard'); }
  }
  setWet(f, dt) {
    const was = this.onWater; this.wet = f; this.onWater = f > 0;
    if (this.onWater) { if (!was && this.airTime > 1.5) this.lastTouch = { vs: this.vel[1], ias: this.ias, t: this.t }; this.airTime = 0; this.waterDist += hypot(this.vel[0], this.vel[2]) * dt; } else { this.airTime += dt; if (this.airTime > 3) this.waterDist = 0; }
  }

  contacts(dt, gnd) {
    const { R, pos, vel, w, env } = this; if (pos[1] - gnd > 60 && pos[1] > 260) return;
    const sp = hypot(...vel);
    if (pos[1] - gnd < 6) for (const s of secs) {                             // floats on a beach or ramp
      const wx = pos[0] + R[0] * s.x + R[1] * s.y + R[2] * s.z, wy = pos[1] + R[3] * s.x + R[4] * s.y + R[5] * s.z, wz = pos[2] + R[6] * s.x + R[7] * s.y + R[8] * s.z, d = env.ground(wx, wz) - wy; if (d <= 0) continue;
      const cx = w[1] * s.z - w[2] * s.y, cy = w[2] * s.x - w[0] * s.z, cz = w[0] * s.y - w[1] * s.x, vx = vel[0] + R[0] * cx + R[1] * cy + R[2] * cz, vy = vel[1] + R[3] * cx + R[4] * cy + R[5] * cz, vz = vel[2] + R[6] * cx + R[7] * cy + R[8] * cz;
      if (sp > 14 || vy < -3.2 || d > 1.2) return this.crash('Ran into land');
      const N = max(0, 42000 * d - 5200 * vy), h = hypot(vx, vz) + 0.05, k = min(0.55 * N, 2600 * h) / h, fx = -vx * k, fz = -vz * k;
      this.force([s.x, s.y, s.z], R[0] * fx + R[3] * N + R[6] * fz, R[1] * fx + R[4] * N + R[7] * fz, R[2] * fx + R[5] * N + R[8] * fz);
    }
    for (const h of hardPoints) {
      const p = h.p, x = pos[0] + R[0] * p[0] + R[1] * p[1] + R[2] * p[2], y = pos[1] + R[3] * p[0] + R[4] * p[1] + R[5] * p[2], z = pos[2] + R[6] * p[0] + R[7] * p[1] + R[8] * p[2];
      if (y < env.ground(x, z)) return this.crash(`The ${h.n} hit the ground`);
      const l = env.water(x, z); if (l !== null && y < l) {
        const dd = min(l - y, 0.6); if (sp > 13 || l - y > 0.9) return this.crash(`The ${h.n} hit the water`);
        const vy = vel[1]; const fy = 9000 * dd - 1500 * vy; this.force(p, R[3] * fy, R[4] * fy, R[5] * fy);
      }
      const o = env.obstacle && env.obstacle(x, y, z); if (o) return this.crash(sp < 1.5 ? 'Bumped into ' + o : 'Hit ' + o);
    }
  }
  lines() { // mooring lines: draw the aircraft in to its berth {x, z, h} and hold it there
    const { R, pos, vel, moor } = this, m = this.mass, pull = (d, v) => clamp(0.3 * d - 1.1 * v, -0.9, 0.9) * m, fx = pull(moor.x - pos[0], vel[0]), fz = pull(moor.z - pos[2], vel[2]);
    this.force([0, 0, 0], R[0] * fx + R[6] * fz, R[1] * fx + R[7] * fz, R[2] * fx + R[8] * fz);
    this.M[1] += SPEC.I[1] * (0.5 * Math.sin(this.heading - moor.h) - 1.4 * this.w[1]);
  }
  crash(why) { this.crashed = why; this.engineOn = false; this.power = this.thrust = 0; }
}
Seaplane.prototype.eps = 0;
