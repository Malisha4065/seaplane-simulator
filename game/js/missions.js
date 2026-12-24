// Mission rules without any drawing: stages, guidance, cargo care and the final stars.
const KT = 1.94384, { hypot, cos, sin, max, min, abs, PI } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => a - Math.round(a / (2 * PI)) * 2 * PI;
export const TIE_SPEED = 3, LOAD_TIME = 8, SMOOTH = 1.3, CARE = 90; // m/s, s, m/s of sink, %

// The nearest place alongside a dock for an aircraft at x, z, or null when it is on a side without berths.
export function berth(d, x, z, heading) {
  const c = cos(d.h), s = sin(d.h), dx = x - d.x, dz = z - d.z, u = dx * c + dz * s, v = -dx * s + dz * c, H = d.len / 2; // u to the right of the dock, v towards the hut
  const side = u < 0 ? -1 : 1; if (!d.sides.includes(side)) return null;
  const flip = heading !== undefined && cos(heading - d.h) < 0, U = side * 5.1, V = clamp(v, 6 - H, H - 18); // clear of the hut's roof
  return { x: d.x + U * c - V * s, z: d.z + U * s + V * c, h: d.h + (flip ? PI : 0), off: abs(u), along: max(0, abs(v) - H) };
}

export class Mission {
  constructor(def, docks) {
    this.def = def; this.from = docks.find(d => d.id === def.from); this.to = docks.find(d => d.id === def.to);
    this.stage = 'load'; this.loaded = 0; this.time = 0; this.care = 100; this.worst = 0; this.landed = false; this.flown = false; this.result = null;
    this.frail = def.fragile || 1; this.smooth = SMOOTH / Math.sqrt(this.frail); // fragile cargo needs a softer landing
  }
  // how to put the aircraft at the start: tied up, engine off, empty
  get spot() { const d = this.from, b = berth(d, d.x + d.sides[0] * 5 * cos(d.h), d.z + d.sides[0] * 5 * sin(d.h), d.h); return { x: b.x, z: b.z, heading: b.h, engine: false, moor: b }; }
  range(p) { return hypot(this.to.x - p.pos[0], this.to.z - p.pos[2]); }
  bearing(p) { return (Math.atan2(this.to.x - p.pos[0], -(this.to.z - p.pos[2])) + 2 * PI) % (2 * PI); }
  hurt(v) { this.care = max(0, this.care - v * this.frail); }
  touch(vs) { const v = max(0, -vs); this.worst = max(this.worst, v); this.landed = true; const free = 1.8 / Math.sqrt(this.frail); if (v > free) this.hurt((v - free) * 14); }
  update(dt, p) { // returns the name of the stage when it changes
    const was = this.stage, d = this.def;
    if (was === 'load') { this.loaded = min(1, this.loaded + dt / LOAD_TIME); p.payload = d.kg * this.loaded; if (this.loaded === 1) this.stage = 'start'; }
    else if (was === 'start') { if (p.engineOn && p.rpm > 450) { p.moor = null; this.stage = 'fly'; } }
    else if (was === 'fly') {
      this.time += dt; if (p.airTime > 3) this.flown = true;
      this.hurt((max(0, p.gLoad - 2) + max(0, .1 - p.gLoad) + max(0, abs(p.bank) - 1.05) * .5) * 25 * dt);
      const b = p.onWater && hypot(p.vel[0], p.vel[2]) < TIE_SPEED && this.range(p) < 60 && berth(this.to, p.pos[0], p.pos[2], p.heading);
      if (b && b.off < 15 && b.along < 8) { p.moor = b; p.ctl.throttle = 0; p.engineOn = false; this.stage = 'unload'; }
    } else if (was === 'unload') { if (hypot(p.vel[0], p.vel[2]) < .5) this.loaded = max(0, this.loaded - dt / LOAD_TIME); p.payload = d.kg * this.loaded; if (this.loaded === 0) { this.stage = 'done'; this.result = this.score(); } }
    return this.stage !== was ? this.stage : null;
  }
  score() {
    const t = Math.round(this.time), marks = [
      { name: 'On time', ok: t <= this.def.par, text: `${clock(t)}, target ${clock(this.def.par)}` },
      { name: 'Smooth landing', ok: this.worst <= this.smooth, text: `${Math.round(this.worst * 196.85 / 10) * 10} ft/min, target ${Math.round(this.smooth * 196.85 / 10) * 10} or less` },
      { name: 'Cargo care', ok: this.care >= CARE, text: `${Math.floor(this.care)}%, target ${CARE}% or more` }];
    return { stars: max(1, marks.filter(m => m.ok).length), time: t, marks };
  }
  task(p) {
    const n = this.to.name, r = this.range(p), d = this.def; switch (this.stage) {
      case 'load': return `Loading ${d.kg} kg of ${d.cargo}`; case 'start': return 'Loaded. Press I to start the engine and cast off.'; case 'unload': return `Tied up. Unloading ${d.cargo}`; case 'done': return 'Delivered';
      default: if (!p.onWater) return r > 6000 ? `Fly to the ${n}` : `Land on the water near the ${n}`;
        if (!this.landed && r > 3000) return `Take off for the ${n}`; if (r > 3000) return `You are far from the ${n}. Take off again.`;
        return r > 250 ? `Taxi to the ${n}` : hypot(p.vel[0], p.vel[2]) > TIE_SPEED ? `Slow down. Tie up below ${Math.round(TIE_SPEED * KT)} knots.` : 'Come alongside. Press I to stop the engine and drift in.';
    }
  }
}
export const clock = s => `${s / 60 | 0}:${String(Math.round(s) % 60).padStart(2, '0')}`;
export const toGo = m => m > 1852 ? (m / 1852).toFixed(1) + ' nm' : m > 950 ? (m / 1852).toFixed(2) + ' nm' : Math.round(m / 10) * 10 + ' m';
// keep the better of two results
export const better = (a, b) => !a || b.stars > a.stars || b.stars === a.stars && b.time < a.time ? { stars: b.stars, time: b.time } : a;
