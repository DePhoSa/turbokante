import { Race } from '../js/game/race.js';
import { Autopilot } from '../js/game/autopilot.js';
import { samplePath } from '../js/track/builder.js';
import { DT } from '../js/physics/tuning.js';
import { Vector3 } from '../js/core/three.js';

// Ideallinie wie ein Mensch: Kurven anschneiden statt stur in der Mitte fahren
export function rennlinie(line, closed, rand = 2.2) {
  const n = line.length, off = new Array(n).fill(0);
  const at = i => closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i));
  const p = line.map(s => s.p.clone()), mid = new Vector3();
  for (const k of [16, 10, 6, 3]) for (let it = 0; it < 60; it++) for (let i = 0; i < n; i++) {
    const s = line[i];
    if (!s.r || (!closed && (i < k || i >= n - k))) continue;
    mid.addVectors(p[at(i - k)], p[at(i + k)]).multiplyScalar(0.5).sub(s.p);
    const max = Math.max(0, s.w / 2 - rand);
    off[i] = Math.max(-max, Math.min(max, mid.dot(s.r)));
    p[i].copy(s.p).addScaledVector(s.r, off[i]);
  }
  return line.map((s, i) => ({ ...s, p: p[i] }));
}

// Fahrlinie: Streckenmitte, optional mit einem Abschnitt durch eine Abkürzung ersetzt
export function routeFor(track, sc) {
  const s = track.main.samples, idx = track.main.pointIndex;
  if (!sc) return s;
  const a = idx[sc.from], b = idx[sc.to];
  const pts = [s[a], ...sc.via.map(([x, y, z]) => ({ p: s[a].p.clone().set(x, y, z) })), s[b]].map(o => [o.p.x, o.p.y, o.p.z]);
  const cut = samplePath(pts, false, {}).samples.map(c => ({ ...c, surface: s[a].surface }));
  return [...s.slice(0, a), ...cut, ...s.slice(b + 1)];
}

export function drive(track, line, { pace = 1, lat, voll, verbose = false, maxSeconds = 400, onStep } = {}) {
  const race = new Race(track, { countdown: 0.5 });
  const bot = new Autopilot(line, track.closed, { pace, lat, voll });
  let vmax = 0, jumps = 0, stuck = 0, wasAir = false;
  let n = 0;
  while (!race.finished && n++ < maxSeconds / DT) {
    const input = bot.input(race.car);
    race.step(input);
    if (onStep && race.countSteps === 0) onStep(race, input, bot);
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
