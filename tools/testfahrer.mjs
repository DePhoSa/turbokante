// Der automatische Testfahrer: fährt jede Strecke (und jede Abkürzung) komplett ab.
//   node tools/testfahrer.mjs [strecke] [--verbose] [--save]
import { writeFileSync } from 'node:fs';
import { TRACKS } from '../js/tracks/index.js';
import { buildTrack } from '../js/track/builder.js';
import { drive, routeFor } from './drive.mjs';

const args = process.argv.slice(2);
const only = args.find(a => !a.startsWith('--'));
const verbose = args.includes('--verbose');
const results = {};
let failed = 0;

for (const def of TRACKS) {
  if (only && def.id !== only) continue;
  const track = buildTrack(def);
  const routes = [{ name: 'Ideallinie', sc: null }, ...(def.shortcuts || []).map(sc => ({ name: sc.name, sc }))];
  for (const { name, sc } of routes) {
    const line = routeFor(track, sc);
    let best = null;
    // mehrere Fahrstile probieren, der beste zählt
    for (const lat of [0.66, 0.74, 0.82]) for (const pace of [1.25, 1.15, 1.05, 1.0, 0.94, 0.86, 0.76]) {
      const r = drive(track, line, { pace, lat, verbose: verbose && pace === 0.94 });
      if (r.finished && (!best || r.respawns < best.respawns || (r.respawns === best.respawns && r.time < best.time))) best = { ...r, pace: `${pace}/${lat}` };
      else if (!best?.finished && (!best || r.progress > best.progress)) best = { ...r, pace };
    }
    const ok = best.finished && best.respawns === 0;
    if (!ok) failed++;
    console.log(`${ok ? 'OK  ' : 'FEHL'} ${def.name.padEnd(15)} ${name.padEnd(14)} ` +
      (best.finished ? `Zeit ${(best.time / 1000).toFixed(2)}s` : `nur CP ${best.cp} Runde ${best.lap + 1}`) +
      ` | Respawns ${best.respawns} | Vmax ${Math.round(best.vmax * 3.6)} km/h | Sprünge ${best.jumps} | ${Math.round(track.main.length)} m | Tempo ${best.pace}`);
    if (!sc && ok) results[def.id] = { time: best.time, splits: best.splits, frames: best.frames };
  }
}
if (args.includes('--save')) {
  const pack = Object.fromEntries(Object.entries(results).map(([id, r]) =>
    [id, { time: r.time, splits: r.splits, frames: r.frames.map(f => f.map((v, i) => Math.round(v * (i < 3 ? 100 : 1000)) / (i < 3 ? 100 : 1000))) }]));
  writeFileSync(new URL('../js/tracks/testfahrer-daten.js', import.meta.url),
    '// Erzeugt von tools/testfahrer.mjs --save\nexport default ' + JSON.stringify(pack) + ';\n');
}
process.exit(failed ? 1 : 0);
