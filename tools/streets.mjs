// Streets, rails, paved land and piers from OpenStreetMap (Overpass API) -> streets.bin
// Needs only Node. Run: node tools/streets.mjs   Downloads are kept in ~/data, or in the folder named by DATA.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'; import { homedir } from 'node:os'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const DATA = process.env.DATA || join(homedir(), 'data'), OUT = join(dirname(fileURLToPath(import.meta.url)), '../game/locations/howe-sound/streets.bin');
const CE = 481868, CN = 5482968, HI = 65536, BOX = '49.19,-123.72,49.81,-122.78'; mkdirSync(DATA, { recursive: true });

async function get(name, body) {
  const f = join(DATA, name + '.json'); if (existsSync(f)) return JSON.parse(readFileSync(f)).elements;
  const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'curl', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(`[out:json][timeout:180][bbox:${BOX}];(${body});out tags geom;`) });
  const t = await r.text(); if (!r.ok) throw new Error(name + ' ' + r.status + ' ' + t.slice(0, 300)); const j = JSON.parse(t); if (j.remark) throw new Error(j.remark); writeFileSync(f, t); console.log(name, j.elements.length, 'items', (t.length / 1e6).toFixed(1), 'MB'); return j.elements;
}
const [lines, areas] = await Promise.all([
  get('streets', 'way[highway~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"];way[railway=rail];way[aeroway~"^(runway|taxiway)$"];'),
  get('areas', 'wr[landuse~"^(industrial|port|railway|commercial|retail)$"];wr[amenity=parking];wr[man_made=pier];wr[aeroway=apron];')]);

// longitude, latitude -> metres east and south of the world centre (UTM zone 10, Krueger series)
const n = 1 / 298.257223563 / (2 - 1 / 298.257223563), A = 6378137 / (1 + n) * (1 + n * n / 4), al = [n / 2 - 2 * n * n / 3, 13 * n * n / 48], e = 2 * Math.sqrt(n) / (1 + n);
function xz(lon, lat) {
  const l = (lon + 123) * Math.PI / 180, s = Math.sin(lat * Math.PI / 180), t = Math.sinh(Math.atanh(s) - e * Math.atanh(e * s)), a = Math.atan2(t, Math.cos(l)), b = Math.atanh(Math.sin(l) / Math.hypot(1, t)); let E = b, N = a;
  al.forEach((c, i) => { const k = 2 * (i + 1); E += c * Math.cos(k * a) * Math.sinh(k * b); N += c * Math.sin(k * a) * Math.cosh(k * b); }); return [500000 + .9996 * A * E - CE, CN - .9996 * A * N];
}
// drop points that move the line by less than a metre
function thin(p, tol = .8) {
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let m = tol, at = -1; const dx = p[b][0] - p[a][0], dz = p[b][1] - p[a][1], L = dx * dx + dz * dz; for (let i = a + 1; i < b; i++) { const t = L ? Math.min(1, Math.max(0, ((p[i][0] - p[a][0]) * dx + (p[i][1] - p[a][1]) * dz) / L)) : 0, d = Math.hypot(p[i][0] - p[a][0] - t * dx, p[i][1] - p[a][1] - t * dz); if (d > m) { m = d; at = i; } } if (at > 0) { keep[at] = 1; st.push([a, at], [at, b]); } } return p.filter((_, i) => keep[i]);
}
// One record: kind, size (quarter metres), point count, first point in whole metres, then steps of up to 127 m.
export const KIND = { street: 0, main: 1, gravel: 2, rail: 3, yard: 10, lot: 11, pier: 12 };
const rec = [], tally = {}; let points = 0;
function put(kind, size, g) {
  const lim = HI / 2 - 2; let run = []; const flush = () => { if (run.length > 1) write(run); run = []; }, name = Object.keys(KIND).find(k => KIND[k] === kind);
  const write = q => { const s = [q[0]]; for (const [x, z] of q.slice(1)) { const [a, b] = s[s.length - 1], m = Math.ceil(Math.max(Math.abs(x - a), Math.abs(z - b)) / 127); for (let i = 1; i <= m; i++) s.push([Math.round(a + (x - a) * i / m), Math.round(b + (z - b) * i / m)]); } if (s.length < 2 || s.length > 65535) return;
    const b = Buffer.alloc(8 + (s.length - 1) * 2); b[0] = kind; b[1] = Math.min(255, Math.round(size * 4)); b.writeUInt16LE(s.length, 2); b.writeUInt16LE(s[0][0], 4); b.writeUInt16LE(s[0][1], 6); for (let i = 1; i < s.length; i++) { b.writeInt8(s[i][0] - s[i - 1][0], 6 + i * 2); b.writeInt8(s[i][1] - s[i - 1][1], 7 + i * 2); } rec.push(b); points += s.length; tally[name] = (tally[name] || 0) + 1; };
  const p = g.metres ? g : thin(g.map(q => xz(q.lon, q.lat))); if (kind >= 10) { if (p.every(q => Math.max(Math.abs(q[0]), Math.abs(q[1])) < lim)) write(p.map(q => q.map(v => Math.round(v + HI / 2)))); return; }
  for (const q of p) if (Math.max(Math.abs(q[0]), Math.abs(q[1])) < lim) run.push(q.map(v => Math.round(v + HI / 2))); else flush(); flush();
}
const WIDTH = { motorway: 9, trunk: 9, primary: 14, secondary: 12.5, tertiary: 10.5, unclassified: 8, residential: 8, living_street: 7, service: 4.5 }, LOOSE = /gravel|dirt|unpaved|ground|compacted|earth|sand|grass/;
for (const w of lines) {
  const t = w.tags || {}, g = w.geometry; if (!g || t.tunnel && t.tunnel !== 'no' || t.covered === 'yes' || t.location === 'underground' || t.area === 'yes') continue;
  if (t.railway) { put(KIND.rail, 1.7, g); continue; } if (t.aeroway) { put(KIND.street, (parseFloat(t.width) || (t.aeroway === 'runway' ? 45 : 18)) / 2, g); continue; }
  const c = t.highway.replace('_link', ''), link = c !== t.highway, lanes = parseInt(t.lanes); if (c === 'service' && /parking_aisle|drive-through|driveway/.test(t.service || '')) continue;
  const loose = LOOSE.test(t.surface || ''), wide = parseFloat(t.width) || (link ? 6 : lanes > 1 && c !== 'residential' && c !== 'service' ? lanes * 3.4 + 1.5 : WIDTH[c]);
  put(loose ? KIND.gravel : /motorway|trunk|primary|secondary|tertiary/.test(c) && !link ? KIND.main : KIND.street, Math.min(32, wide) / 2, g);
}
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - a[1] * b[0]; } return Math.abs(s / 2); };
for (const w of areas) {
  const t = w.tags || {}, rings = w.type === 'way' ? [w.geometry] : join2((w.members || []).filter(m => m.type === 'way' && m.role !== 'inner' && m.geometry).map(m => m.geometry));
  if (t.parking && /underground|multi-storey|rooftop/.test(t.parking)) continue;
  for (const g of rings) { if (!g || g.length < 2) continue; const a = g[0], b = g[g.length - 1], closed = g.length > 3 && a.lat === b.lat && a.lon === b.lon, m = g.map(q => xz(q.lon, q.lat)), S = closed ? area(m) : 0;
    if (t.man_made === 'pier') { const h = t.floating === 'yes' ? .6 : S > 1500 ? 3 : 1.8; if (closed && S > 12) put(KIND.pier, h, g); else if (!closed) { const r = strip(m, (parseFloat(t.width) || 2.6) / 2); if (r) put(KIND.pier, h, r); } }
    else if (closed && S > 250) put(/commercial|retail/.test(t.landuse || '') || t.amenity === 'parking' ? KIND.lot : KIND.yard, 0, g); }
}
// chain the pieces of a multipolygon outline into rings
function join2(p) { const same = (a, b) => a.lat === b.lat && a.lon === b.lon, out = []; p = p.map(g => g.slice()); while (p.length) { let g = p.pop(), found = true; while (found && !same(g[0], g[g.length - 1])) { found = false; for (let i = 0; i < p.length; i++) { const q = p[i], z = g[g.length - 1]; if (same(q[0], z) || same(q[q.length - 1], z)) { g = g.concat((same(q[0], z) ? q : q.slice().reverse()).slice(1)); p.splice(i, 1); found = true; break; } } } out.push(g); } return out; }
// a walkway drawn as a line -> outline (kept in metres, so put() must not project it again)
function strip(m, r) { const p = thin(m); if (p.length < 2) return null; const L = [], R = []; p.forEach((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / l * r, z = (b[0] - a[0]) / l * r; L.push([q[0] + x, q[1] + z]); R.push([q[0] - x, q[1] - z]); }); const ring = [...L, ...R.reverse(), L[0]]; ring.metres = true; return ring; }
writeFileSync(OUT, Buffer.concat(rec)); console.log(tally, points, 'points', (Buffer.concat(rec).length / 1e6).toFixed(2), 'MB');
