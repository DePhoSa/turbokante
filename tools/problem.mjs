// Zeigt, wo der Testfahrer hängen bleibt: node tools/problem.mjs strecke tempo
import { TRACKS } from '../js/tracks/index.js';
import { buildTrack } from '../js/track/builder.js';
import { Race } from '../js/game/race.js';
import { Autopilot } from '../js/game/autopilot.js';
const [id, pace = 1] = process.argv.slice(2);
const tr = buildTrack(TRACKS.find(t => t.id === id)), r = new Race(tr, { countdown: 0.5 }), b = new Autopilot(tr.main.samples, tr.closed, { pace: +pace });
let stuck = 0; const trail = [];
for (let n = 0; n < 200 * 150 && !r.finished; n++) {
  r.step(b.input(r.car));
  const c = r.car;
  if (n % 100 === 0) { trail.push(`${c.pos.toArray().map(x => Math.round(x))} v${Math.round(c.speed() * 3.6)} up${c.up(c.pos.clone()).y.toFixed(1)}${c.grounded ? '' : ' Luft'}`); if (trail.length > 10) trail.shift(); }
  stuck = c.speed() < 4 && n > 400 ? stuck + 0.005 : 0;
  if (stuck > 3 || c.pos.distanceToSquared(tr.main.samples[b.i].p) > 3000) { console.log('hängt:\n ' + trail.join('\n ')); break; }
}
console.log(pace, r.finished, r.time, 'CP', r.cp, 'Runde', r.lap);
