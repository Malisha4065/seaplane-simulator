// Checks the mission rules without graphics: berths, loading, casting off, tying up, cargo care and stars.
import { Mission, berth, better } from '../game/js/missions.js';
import { LOCATIONS } from '../game/locations/index.js';
import { Seaplane } from '../game/js/sim/physics.js';
import { WaveField } from '../game/js/sim/waves.js';
let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(`${v ? 'ok  ' : 'FAIL'} ${n}`); };
const waves = new WaveField(); waves.set(2.5, -1, 0);
const plane = () => new Seaplane({ ground: () => -40, water: () => 0, waves, wind: (x, y, z, t, o) => { o[0] = -2.5; o[1] = o[2] = 0; return o; } });
const run = (m, s, sec, f) => { for (let i = 0; i < sec * 60 && !s.crashed; i++) { f && f(); s.step(1 / 60); m.update(1 / 60, s); } };

for (const L of LOCATIONS) for (const def of L.missions || []) {
  const m = new Mission(def, L.docks), s = plane(), n = def.name; ok(`${n}: both docks exist`, m.from && m.to); ok(`${n}: wind is gentle enough to take off in`, def.weather.wind <= 6); const start = m.spot; s.reset(start); const empty = s.mass;
  run(m, s, 10); ok(`${n}: loaded and still tied up`, m.stage === 'start' && Math.abs(s.mass - empty - def.kg) < .01 && Math.hypot(s.pos[0] - start.x, s.pos[2] - start.z) < 1.5);
  s.starter = 2.2; run(m, s, 4); ok(`${n}: a stopped engine starts and the lines come off`, s.engineOn && m.stage === 'fly' && !s.moor); ok(`${n}: clock runs`, m.time > 0 && m.time < 4);
  // put it beside the far dock, drifting in slowly from 12 m out
  const d = m.to, side = d.sides[0], c = Math.cos(d.h), q = Math.sin(d.h); s.reset({ x: d.x + side * 12 * c, z: d.z + side * 12 * q, heading: d.h + .5, payload: def.kg }); m.touch(-.8); run(m, s, .5); ok(`${n}: ties up at the far dock`, m.stage === 'unload' && !!s.moor && !s.engineOn);
  run(m, s, 40); ok(`${n}: comes to rest alongside`, Math.hypot(s.pos[0] - s.moor.x, s.pos[2] - s.moor.z) < 1 && Math.abs(Math.sin(s.heading - d.h)) < .05); ok(`${n}: unloaded with three stars`, m.stage === 'done' && s.payload === 0 && m.result.stars === 3);
}
{ const L = LOCATIONS[0], def = L.missions[0], h = L.docks[0], m = new Mission(def, L.docks), r = k => new Mission(def, L.docks);
  ok('no berth on the side with fingers', !berth(h, h.x + 8 * Math.cos(h.h), h.z + 8 * Math.sin(h.h), h.h)); const b = berth(L.docks[1], L.docks[1].x + 9, L.docks[1].z, 3); ok('berth faces the way the aircraft points', Math.cos(b.h - 3) > .9);
  m.touch(-3); ok('a hard landing hurts the cargo', m.care < 90 && m.score().stars === 1); const late = r(); late.time = def.par + 60; ok('late costs one star', late.score().stars === 2); const all = r(); all.time = def.par + 60; all.touch(-3); ok('never fewer than one star', all.score().stars === 1);
  const f = new Mission({ ...def, fragile: 2 }, L.docks); m.care = 100; m.hurt(4); f.hurt(4); ok('fragile cargo is harmed twice as fast', f.care === 92 && m.care === 96); f.worst = 1.1; m.worst = 1.1; ok('fragile cargo needs a softer landing', !f.score().marks[1].ok && m.score().marks[1].ok);
  ok('better result is kept', better({ stars: 3, time: 900 }, { stars: 2, time: 500 }).stars === 3 && better({ stars: 2, time: 900 }, { stars: 2, time: 500 }).time === 500 && better(undefined, { stars: 1, time: 5 }).stars === 1); }
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
