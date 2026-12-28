import { TRACKS } from '../js/tracks/index.js';
import { buildTrack } from '../js/track/builder.js';
import { Race } from '../js/game/race.js';
import { Autopilot } from '../js/game/autopilot.js';
import { routeFor } from './drive.mjs';
import { DT } from '../js/physics/tuning.js';
const [id, pace = 1, secs = 20, every = 100, scI] = process.argv.slice(2);
const def = TRACKS.find(t => t.id === id), track = buildTrack(def);
const race = new Race(track, { countdown: 0.5 });
const line = routeFor(track, scI !== undefined ? def.shortcuts[+scI] : null);
const bot = new Autopilot(line, track.closed, { pace: +pace });
for (let n = 0; n < secs / DT; n++) {
  const inp = bot.input(race.car); race.step(inp);
  const c = race.car;
  for (const e of race.events) console.log('   >>', e.type, e.index ?? '', (n*DT).toFixed(1));
  if (n % +every === 0) console.log(`t=${(n*DT).toFixed(1)} p=${c.pos.toArray().map(x=>x.toFixed(1))} v=${(c.speed()*3.6).toFixed(0)} i=${bot.i} line=${line[bot.i].p.toArray().map(x=>x.toFixed(0))} up=${c.up(c.pos.clone()).y.toFixed(2)} in=${inp.throttle},${inp.brake},${inp.steer.toFixed(1)} ${c.surface}${c.drifting?' D':''}${c.grounded?'':' AIR'}`);
}
