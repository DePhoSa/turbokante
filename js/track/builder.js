import { Vector3 } from '../core/three.js';
import { Collider } from '../physics/collider.js';
import { Mover } from '../physics/movers.js';
import { makeTerrain } from './terrain.js';

const Y = new Vector3(0, 1, 0);
const WALL_H = 1.1;

// Ein Streckenpunkt: [x, höhe, z, { optionen }]. Optionen gelten ab diesem Punkt:
//   w: Breite, b: Kurvenneigung (Grad, + = linke Seite höher), s: Belag,
//   wall: 'both' | 'left' | 'right' | 'none', gap: true (Lücke = Sprung)
function parsePoints(points, defaults) {
  let cur = { w: 14, b: 0, s: 'road', wall: 'both', ...defaults };
  return points.map(([x, y, z, opt = {}]) => {
    // Breite, Belag und Wände bleiben bestehen; Neigung, Lücke und Turbo gelten nur an ihrem Punkt
    const { b = 0, gap = false, pad = null, ...keep } = opt;
    cur = { ...cur, ...keep };
    return { p: new Vector3(x, y, z), ...cur, b, gap, pad };
  });
}

function catmull(p0, p1, p2, p3, t, out) {
  const d = (a, b) => Math.max(1e-4, Math.sqrt(a.distanceTo(b))); // zentripetal
  const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
  const u = t1 + (t2 - t1) * t;
  const L = (a, b, ta, tb) => new Vector3().copy(a).multiplyScalar((tb - u) / (tb - ta)).addScaledVector(b, (u - ta) / (tb - ta));
  const a1 = L(p0, p1, t0, t1), a2 = L(p1, p2, t1, t2), a3 = L(p2, p3, t2, t3);
  const b1 = L(a1, a2, t0, t2), b2 = L(a2, a3, t1, t3);
  return out.copy(L(b1, b2, t1, t2));
}

export function samplePath(points, closed, defaults) {
  const pts = parsePoints(points, defaults), n = pts.length;
  const at = i => {
    if (closed) return pts[(i + n) % n].p;
    if (i < 0) return pts[0].p.clone().multiplyScalar(2).sub(pts[1].p);
    if (i >= n) return pts[n - 1].p.clone().multiplyScalar(2).sub(pts[n - 2].p);
    return pts[i].p;
  };
  const samples = [], pointIndex = [];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const A = pts[i], B = pts[(i + 1) % n];
    const steps = Math.max(2, Math.ceil(A.p.distanceTo(B.p) / 2));
    pointIndex[i] = samples.length;
    for (let k = 0; k < steps; k++) {
      const t = k / steps, e = t * t * (3 - 2 * t);
      samples.push({
        p: catmull(at(i - 1), at(i), at(i + 1), at(i + 2), t, new Vector3()),
        w: A.w + (B.w - A.w) * e, bank: (A.b + (B.b - A.b) * e) * Math.PI / 180,
        surface: A.pad && k < Math.min(steps, 5) ? A.pad : A.s, wall: A.wall, gap: A.gap, point: i,
      });
    }
  }
  if (!closed) {
    const A = pts[n - 1];
    pointIndex[n - 1] = samples.length;
    samples.push({ p: A.p.clone(), w: A.w, bank: A.b * Math.PI / 180, surface: A.s, wall: A.wall, gap: false, point: n - 1 });
  }
  // Steilkurven dürfen nicht im Boden versinken
  for (const s of samples) s.p.y = Math.max(s.p.y, Math.abs(Math.sin(s.bank)) * s.w / 2 + 0.22);
  // Achsen je Querschnitt
  const m = samples.length;
  let dist = 0;
  for (let i = 0; i < m; i++) {
    const s = samples[i];
    const prev = samples[closed ? (i - 1 + m) % m : Math.max(0, i - 1)].p;
    const next = samples[closed ? (i + 1) % m : Math.min(m - 1, i + 1)].p;
    s.t = new Vector3().subVectors(next, prev).normalize();
    s.r = new Vector3().crossVectors(s.t, Y).normalize();   // nach rechts
    s.r.applyAxisAngle(s.t, s.bank);
    s.n = new Vector3().crossVectors(s.r, s.t).normalize(); // nach oben
    s.left = s.p.clone().addScaledVector(s.r, -s.w / 2);
    s.right = s.p.clone().addScaledVector(s.r, s.w / 2);
    s.dist = dist;
    dist += s.p.distanceTo(next);
  }
  return { samples, pointIndex, closed, length: dist };
}

function addRibbon(col, path) {
  const s = path.samples, m = s.length;
  const count = path.closed ? m : m - 1;
  for (let i = 0; i < count; i++) {
    const a = s[i], b = s[(i + 1) % m];
    if (a.gap) continue;
    col.addTri(a.left, a.right, b.right, a.surface, a.n, a.n, b.n);
    col.addTri(a.left, b.right, b.left, a.surface, a.n, b.n, b.n);
    const walls = [];
    if (a.wall === 'both' || a.wall === 'left') walls.push([a.left, b.left]);
    if (a.wall === 'both' || a.wall === 'right') walls.push([a.right, b.right]);
    for (const [p, q] of walls) {
      const p0 = p.clone().addScaledVector(a.n, -0.4), q0 = q.clone().addScaledVector(b.n, -0.4);
      const p1 = p.clone().addScaledVector(a.n, WALL_H), q1 = q.clone().addScaledVector(b.n, WALL_H);
      col.addTri(p0, q0, q1, 'wall');
      col.addTri(p0, q1, p1, 'wall');
    }
  }
}

// Fester Quader bzw. Rampe: { pos, size:[breite, höhe, länge], yaw, ramp, surface }
export function solidCorners(b) {
  const [w, h, l] = b.size, yaw = (b.yaw || 0) * Math.PI / 180;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const P = (x, y, z) => new Vector3(b.pos[0] + x * c + z * s, b.pos[1] + y, b.pos[2] - x * s + z * c);
  const x = w / 2, z = l / 2, front = h, back = b.ramp ? 0.02 : h;
  return { // z- ist die Einfahrt, z+ das Ende
    a: P(-x, 0, -z), b: P(x, 0, -z), c: P(x, 0, z), d: P(-x, 0, z),
    e: P(-x, back, -z), f: P(x, back, -z), g: P(x, front, z), h: P(-x, front, z),
  };
}

function addSolid(col, def) {
  const k = solidCorners(def), top = def.surface || 'road';
  const quad = (p, q, r, s, surf) => { col.addTri(p, q, r, surf); col.addTri(p, r, s, surf); };
  quad(k.e, k.h, k.g, k.f, top);
  quad(k.a, k.e, k.f, k.b, 'wall'); quad(k.c, k.g, k.h, k.d, 'wall');
  quad(k.a, k.d, k.h, k.e, 'wall'); quad(k.b, k.f, k.g, k.c, 'wall');
}

function gate(sample, extra = 2) {
  const f = sample.t.clone(); f.y = 0; f.normalize();
  const r = new Vector3().crossVectors(f, Y).normalize();
  return { p: sample.p.clone(), f, r, half: sample.w / 2 + extra, sample };
}

export function buildTrack(def) {
  const closed = def.laps !== undefined;
  const main = samplePath(def.points, closed, def.defaults);
  const extras = (def.extras || []).map(e => samplePath(e.points, false, { ...def.defaults, ...e.defaults }));
  const col = new Collider();
  let terrain = null;
  if (def.ground && def.ground !== 'void' && def.ground !== 'water') {
    terrain = makeTerrain([main, ...extras].flatMap(p => p.samples), def.ground);
    col.ground = { y: 0, surface: def.ground, height: terrain.height };
  }
  addRibbon(col, main);
  extras.forEach(e => addRibbon(col, e));
  (def.solids || []).forEach(s => addSolid(col, s));
  if (!closed) for (const end of [main.samples[0], main.samples[main.samples.length - 1]]) { // Abschluss an Anfang und Ende
    const up = p => p.clone().addScaledVector(end.n, 2.4);
    col.addTri(end.left, end.right, up(end.right), 'wall'); col.addTri(end.left, up(end.right), up(end.left), 'wall');
  }
  col.movers = (def.movers || []).map(m => new Mover(m));

  const s = main.samples;
  const idx = i => main.pointIndex[i];
  const checkpoints = def.checkpoints.map(c => typeof c === 'number' ? gate(s[idx(c)]) : gate(s[idx(c.at)], c.extra));
  let finishIndex, startIndex;
  if (closed) { finishIndex = 5; startIndex = 2; }
  else { finishIndex = idx(def.finish ?? def.points.length - 2); startIndex = 3; }
  const finish = gate(s[finishIndex]);
  const st = s[startIndex];
  const start = { pos: st.p.clone().addScaledVector(st.n, 0.6), yaw: Math.atan2(st.t.x, st.t.z) };

  let minY = Infinity;
  for (const x of s) minY = Math.min(minY, x.p.y);
  return { def, main, extras, terrain, collider: col, checkpoints, finish, start, closed,
           laps: def.laps || 1, killY: col.ground ? -20 : minY - 14 };
}
