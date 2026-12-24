// The controller that holds 60 frames a second, run against pretend computers.
import assert from 'node:assert';
import { adapt, ranged, FAR0 } from '../game/js/adapt.js';
const run = (cost, n = 400) => { const a = { scale: 1, far: FAR0, rise: 0 }, log = []; for (let i = 0; i < n; i++) { adapt(a, Math.max(16.7, cost(a)), 1.5); log.push({ ...a }); } return { ...a, log }; };
const fast = run(() => 6); assert.equal(fast.far, 1); assert.equal(fast.scale, 1);
const slow = run(() => 60); assert.equal(slow.far, 0); assert.equal(slow.scale, .5);
const mid = run(a => 22 * a.scale ** 2 + 2 * a.far); assert(mid.far === FAR0 && mid.scale >= .7 && mid.scale < 1, 'normal range is kept while the picture is still sharp enough');
const edge = run(a => 12 + 8 * a.far); assert(edge.scale === 1 && edge.far >= FAR0); assert(edge.log.slice(200).filter((s, i, l) => i && s.far !== l[i - 1].far).length < 14, 'the range does not keep hunting');
const back = { scale: .5, far: 0, rise: 0 }; for (let i = 0; i < 200; i++) adapt(back, 16.7, 1.5); assert.deepEqual([back.scale, back.far], [1, 1]);
assert.deepEqual([0, FAR0, 1].map(f => ranged([3, 5, 9], f)), [3, 5, 9]);
console.log('adapt: all passed');
