// Streckenprüfer: misst, wie flüssig sich eine Strecke fahren lässt.
//   node tools/pruefer.mjs [strecke]
// Kriterien (siehe STRECKEN.md): wenig und nur sinnvolles Bremsen, keine Bremsung
// direkt nach einer Landung, kein bewegliches Teil, das saubere Fahrer bestraft.
import { TRACKS } from '../js/tracks/index.js';
import { buildTrack } from '../js/track/builder.js';
import { CAR, DT } from '../js/physics/tuning.js';
import { Vector3 } from '../js/core/three.js';
import { drive, routeFor, rennlinie } from './drive.mjs';
import { Race } from '../js/game/race.js';
import { Autopilot } from '../js/game/autopilot.js';

export const GRENZEN = {
  bremsungenJeRunde: 3,     // mehr wirkt stotternd
  bremsanteil: 0.08,        // Anteil der Fahrzeit auf der Bremse
  nachLandung: 1.0,         // s: so lange nach einem Sprung darf nicht gebremst werden müssen
  wandtreffer: 0,           // harte Treffer der sauberen Fahrt
  blockiert: 0,             // Anteil der Ankunftszeiten, zu denen die Mitte versperrt ist
  fenster: [-6, 2],         // s um die Zeit des Testfahrers, in denen Menschen ankommen
};

function lauf(track, line, opt) {
  const log = [];
  let wand = 0;
  const col = track.collider, orig = Object.getPrototypeOf(col).sphere;
  col.sphere = (c, radius, cb) => orig.call(col, c, radius, (n, depth, surface, sv) => {
    if (surface === 'wall') wand = Math.max(wand, depth);
    cb(n, depth, surface, sv);
  });
  const r = drive(track, line, { ...opt, onStep(race, input) {
    const c = race.car;
    log.push({ t: race.steps * DT, pos: c.pos.clone(), quat: c.quat.clone(), v: c.speed(), brake: input.brake > 0.5 && c.grounded,
               air: c.airTime, wand: wand > 0, lap: race.lap });
    wand = 0;
  } });
  delete col.sphere;
  return { ...r, log };
}

function besterLauf(track, line) {
  let best = null;
  for (const lat of [0.6, 0.7, 0.8, 0.9]) for (const pace of [1.25, 1.15, 1.05, 1.0, 0.94, 0.86]) {
    const r = lauf(track, line, { pace, lat, voll: true });
    if (r.finished && !r.respawns && (!best || r.time < best.time)) best = r;
  }
  return best;
}

const naechster = (line, p) => line.reduce((b, s, i) => { const d = s.p.distanceToSquared(p); return d < b.d ? { d, i, s } : b; }, { d: Infinity });
const ort = (line, p) => `Punkt ${naechster(line, p).s.point ?? '?'} (${p.x.toFixed(0)}/${p.z.toFixed(0)})`;

function bremsungen(line, log) {
  const out = [];
  let cur = null, gelandet = -99, luft = 0, ruhe = 0;
  for (const f of log) {
    if (f.air > 0.35) luft = f.air;
    else if (luft && f.air === 0) { gelandet = f.t; luft = 0; }
    if (f.brake) {
      if (!cur) cur = { pos: f.pos, von: f.v, bis: f.v, dauer: 0, nachLandung: f.t - gelandet, lap: f.lap };
      cur.bis = Math.min(cur.bis, f.v); cur.dauer += DT; ruhe = 0;
    } else if (cur && (ruhe += DT) > 0.35) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  // kurzes Antippen mit weniger als 20 km/h Verlust ist kein Bremspunkt
  return out.filter(b => b.dauer > 0.08 && (b.von - b.bis) * 3.6 >= 20);
}

function treffer(log) {
  const out = [];
  let letzte = -9;
  for (const f of log) if (f.wand) { if (f.t - letzte > 0.4) out.push(f); letzte = f.t; }
  return out;
}

// Verschiebt die Ankunft zeitlich und prüft, ob der Wagen mit dem Teil zusammenstößt
function mover(track, log, m) {
  const nah = log.filter(f => Math.hypot(f.pos.x - m.base.x, f.pos.z - m.base.z) < 30);
  if (!nah.length) return null;
  const o = new Vector3(), r = new Vector3();
  let zu = 0, alle = 0;
  const [a, b] = GRENZEN.fenster;
  for (let off = a; off <= b; off += 0.05) {
    let hit = false;
    for (let k = 0; k < nah.length && !hit; k += 2) {
      const f = nah[k];
      m.setTime(f.t + off);
      for (const [x, y, z, radius] of CAR.body) {
        o.copy(f.pos).add(r.set(x, y, z).applyQuaternion(f.quat));
        m.sphere(o, radius, () => hit = true);
      }
    }
    alle++; if (hit) zu++;
  }
  return { ankunft: nah[nah.length >> 1].t, anteil: zu / alle, tempo: nah[nah.length >> 1].v };
}

// Wer am Checkpoint aus dem Stand neu startet, muss weiterkommen (z. B. über den nächsten Sprung)
function ausDemStand(track) {
  const out = [];
  track.checkpoints.forEach((g, c) => {
    const r = new Race(track, { countdown: 0 });
    r.car.reset(g.p.clone().addScaledVector(g.sample.n, 0.6), Math.atan2(g.f.x, g.f.z));
    r.cp = c + 1; r.prev.copy(r.car.pos);
    r.lastSave = { state: r.car.save(), gate: g };
    const bot = new Autopilot(track.main.samples, track.closed, { pace: 1.25, lat: 0.82 });
    bot.seek(r.car.pos, track.main.samples.length);
    let ok = false;
    for (let n = 0; n < 200 * 25 && !ok; n++) {
      r.step(bot.input(r.car));
      if (r.events.some(e => e.type === 'respawn')) break;
      ok = r.finished || r.cp !== c + 1;
    }
    if (!ok) out.push(c + 1);
  });
  return out;
}

const only = process.argv[2];
let maengel = 0;
const mangel = text => { maengel++; console.log('  MANGEL  ' + text); };
for (const def of TRACKS) {
  if (only && !def.id.startsWith(only)) continue;
  const track = buildTrack(def);
  for (const c of ausDemStand(track)) mangel(`${def.name}: ab Checkpoint ${c} kommt man aus dem Stand nicht weiter`);
  for (const sc of [null, ...(def.shortcuts || [])]) {
    const line = routeFor(track, sc);
    // der schnellere aus Streckenmitte und Rennlinie zählt
    const laeufe = [line, rennlinie(line, track.closed)].map(l => besterLauf(track, l)).filter(Boolean);
    const best = laeufe.sort((a, b) => a.time - b.time)[0];
    console.log(`\n${def.name} – ${sc?.name || 'Ideallinie'}`);
    if (!best) { mangel('kommt nicht sauber ins Ziel'); continue; }
    const br = bremsungen(line, best.log), laps = track.laps;
    const anteil = br.reduce((s, b) => s + b.dauer, 0) / (best.time / 1000);
    console.log(`  Zeit ${(best.time / 1000).toFixed(2)}s, Schnitt ${Math.round(track.main.length * laps / best.time * 3600)} km/h, ${(br.length / laps).toFixed(1)} Bremsungen je Runde, ${(anteil * 100).toFixed(1)} % der Zeit auf der Bremse`);
    for (const b of br.filter(b => b.lap === Math.min(1, laps - 1)))
      console.log(`    Bremse bei ${ort(line, b.pos)}: ${Math.round(b.von * 3.6)} → ${Math.round(b.bis * 3.6)} km/h, ${b.dauer.toFixed(1)}s`);
    // Abkürzungen dürfen Können und Bremsen verlangen
    if (!sc && br.length / laps > GRENZEN.bremsungenJeRunde) mangel('zu viele Bremspunkte');
    if (!sc && anteil > GRENZEN.bremsanteil) mangel('zu lange auf der Bremse');
    for (const b of br) if (b.lap === 0 && b.nachLandung < GRENZEN.nachLandung && (b.von - b.bis) * 3.6 > 30) mangel(`Bremsen ${b.nachLandung.toFixed(1)}s nach der Landung bei ${ort(line, b.pos)}`);
    const tr = treffer(best.log);
    if (tr.length > GRENZEN.wandtreffer) console.log(`    Hinweis: ${tr.length} Berührungen mit Wand oder Hindernis, zuerst bei ${ort(line, tr[0].pos)}`);
    for (const m of track.collider.movers) {
      const r = mover(track, best.log, m);
      if (!r) continue;
      const text = `${m.def.type} bei ${m.base.x}/${m.base.z}: Ankunft ${r.ankunft.toFixed(1)}s mit ${Math.round(r.tempo * 3.6)} km/h, Fahrlinie zu ${Math.round(r.anteil * 100)} % der Ankunftszeiten versperrt`;
      r.anteil > GRENZEN.blockiert ? mangel(text) : console.log('    ' + text);
    }
  }
}
console.log(`\n${maengel} Mängel`);
process.exit(maengel ? 1 : 0);
