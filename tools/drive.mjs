import { Race } from '../js/game/race.js';
import { Autopilot } from '../js/game/autopilot.js';
import { samplePath } from '../js/track/builder.js';
import { DT } from '../js/physics/tuning.js';

// Fahrlinie: Streckenmitte, optional mit einem Abschnitt durch eine Abkürzung ersetzt
export function routeFor(track, sc) {
  const s = track.main.samples, idx = track.main.pointIndex;
  if (!sc) return s;
  const a = idx[sc.from], b = idx[sc.to];
  const pts = [s[a], ...sc.via.map(([x, y, z]) => ({ p: s[a].p.clone().set(x, y, z) })), s[b]].map(o => [o.p.x, o.p.y, o.p.z]);
  const cut = samplePath(pts, false, {}).samples.map(c => ({ ...c, surface: s[a].surface }));
  return [...s.slice(0, a), ...cut, ...s.slice(b + 1)];
}

export function drive(track, line, { pace = 1, lat, verbose = false, maxSeconds = 400 } = {}) {
  const race = new Race(track, { countdown: 0.5 });
  const bot = new Autopilot(line, track.closed, { pace, lat });
  let vmax = 0, jumps = 0, stuck = 0, wasAir = false;
  let n = 0;
  while (!race.finished && n++ < maxSeconds / DT) {
    race.step(bot.input(race.car));
    const c = race.car, v = c.speed();
    vmax = Math.max(vmax, v);
    const air = c.airTime > 0.35;
    if (air && !wasAir) jumps++;
    wasAir = air;
    if (race.countSteps === 0) stuck = v < 4 ? stuck + DT : 0;
    if (verbose && n % 200 === 0) console.log(
      `  t=${(n * DT).toFixed(0)} pos=${c.pos.toArray().map(x => x.toFixed(0))} v=${(v * 3.6).toFixed(0)} cp=${race.cp} i=${bot.i} ${c.surface}${c.drifting ? ' drift' : ''}${c.grounded ? '' : ' luft'}`);
    if (stuck > 3 || c.pos.distanceToSquared(line[bot.i].p) > 3000) {
      stuck = 0; race.respawn(); race.respawnedAt = -10; race.respawn(); bot.i = 0; bot.seek(c.pos, line.length);
      if (race.respawns > 12) break;
    }
  }
  return { finished: race.finished, time: race.time, respawns: race.respawns, cp: race.cp, lap: race.lap,
           progress: race.splits.length, splits: race.splits, frames: race.frames, vmax, jumps };
}
