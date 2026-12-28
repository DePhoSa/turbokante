// Der Testfahrer: folgt einer Linie (Streckenmitte oder eigene Abkürzung), bremst vor Kurven.
import { Vector3 } from '../core/three.js';
import { CAR, SURFACES } from '../physics/tuning.js';

export class Autopilot {
  // line: Array aus { p, surface, gap }, closed: Rundkurs
  constructor(line, closed, opt = {}) {
    this.line = line; this.closed = closed;
    this.pace = opt.pace ?? 1;
    this.i = 0;
    const n = line.length;
    this.vmax = line.map((s, i) => {
      const a = line[this.wrap(i - 5)].p, b = s.p, c = line[this.wrap(i + 5)].p;
      const ab = Math.hypot(b.x - a.x, b.z - a.z), bc = Math.hypot(c.x - b.x, c.z - b.z), ca = Math.hypot(a.x - c.x, a.z - c.z);
      const cross = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
      const k = ab * bc * ca > 1e-3 ? 2 * cross / (ab * bc * ca) : 0;
      const grip = SURFACES[s.surface || 'road'].grip;
      const lat = grip < 0.3 ? 3.4 : CAR.grip * grip * (opt.lat ?? 0.78);
      let v = k > 1e-4 ? Math.sqrt(lat / k) : 120;
      // opt.voll (Streckenprüfer): Abtrieb und Kurvenneigung mitrechnen wie ein geübter Fahrer
      if (opt.voll && grip >= 0.3) {
        const share = opt.lat ?? 0.78, rest = k - share * grip * CAR.downforce;
        const neigung = CAR.gravity * Math.sin(Math.abs(s.bank || 0));
        v = rest > 1e-4 ? Math.sqrt((share * grip * CAR.grip + neigung) / rest) : 120;
      }
      if (s.speed) v = Math.min(v, s.speed);
      return Math.min(120, v);
    });
  }

  wrap(i) { const n = this.line.length; return this.closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)); }

  seek(pos, window = 40) {
    let best = Infinity, bi = this.i;
    for (let k = -8; k <= window; k++) {
      const j = this.wrap(this.i + k), d = this.line[j].p.distanceToSquared(pos);
      if (d < best) { best = d; bi = j; }
    }
    if (best > 900) for (let j = 0; j < this.line.length; j++) { // verloren: ganze Linie absuchen
      const d = this.line[j].p.distanceToSquared(pos);
      if (d < best) { best = d; bi = j; }
    }
    this.i = bi;
  }

  input(car) {
    this.seek(car.pos);
    const v = car.speed();
    const look = 7 + v * 0.22;
    let j = this.i, acc = 0;
    while (acc < look) { const nj = this.wrap(j + 1); if (nj === j) break; acc += this.line[j].p.distanceTo(this.line[nj].p); j = nj; }
    const target = this.line[j].p;
    car.forward(_f); _f.y = 0; _f.normalize();
    _d.subVectors(target, car.pos); _d.y = 0; _d.normalize();
    const angle = Math.atan2(_f.z * _d.x - _f.x * _d.z, _f.dot(_d)); // + = links
    let steer = Math.max(-1, Math.min(1, -angle * 3.2));

    // erlaubtes Tempo anhand der Kurven voraus
    let allowed = 120, dist = 0, k = this.i;
    const ground = SURFACES[car.surface] || SURFACES.road;
    const decel = CAR.brake * ground.brake * 0.45;
    while (dist < 220) {
      allowed = Math.min(allowed, Math.sqrt((this.vmax[k] * this.pace) ** 2 + 2 * decel * dist));
      const nk = this.wrap(k + 1); if (nk === k) break;
      dist += this.line[k].p.distanceTo(this.line[nk].p); k = nk;
    }
    let throttle = v < allowed ? 1 : 0, brake = v > allowed + 2.5 && car.grounded ? 1 : 0;
    if (brake && Math.abs(steer) > 0.7 && v < allowed * 1.15) { brake = 0; throttle = 0; } // erst einlenken
    if (brake) steer = Math.max(-0.34, Math.min(0.34, steer)); // kein ungewollter Drift
    if (!car.grounded) { throttle = 1; brake = car.angvel.length() > 0.8 ? 1 : 0; }
    return { throttle, brake, steer };
  }
}
const _f = new Vector3(), _d = new Vector3();
