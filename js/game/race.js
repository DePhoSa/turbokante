import { Vector3 } from '../core/three.js';
import { Car } from '../physics/car.js';
import { DT } from '../physics/tuning.js';

export const SAMPLE_STEPS = 10; // Ghost: 20 Aufnahmen pro Sekunde
export const COUNTDOWN = 3;

const NEUTRAL = { throttle: 0, brake: 0, steer: 0 };

export class Race {
  constructor(track, { countdown = COUNTDOWN } = {}) {
    this.track = track;
    this.car = new Car(track.collider);
    this.countdownLength = countdown;
    this.restart();
  }

  restart() {
    const t = this.track;
    this.car.reset(t.start.pos, t.start.yaw);
    this.countSteps = Math.round(this.countdownLength / DT);
    this.steps = 0;
    this.cp = 0; this.lap = 0;
    this.finished = false;
    this.time = 0;
    this.splits = [];
    this.frames = [];
    this.lastSave = null;
    this.respawns = 0;
    this.events = [];
    this.prev = this.car.pos.clone();
    this.respawnedAt = -10;
    t.collider.movers.forEach(m => m.setTime(0));
    this.record();
  }

  get countdown() { return this.countSteps * DT; }

  step(input) {
    this.events.length = 0;
    if (this.countSteps > 0) {
      const before = Math.ceil(this.countdown);
      this.countSteps--;
      if (Math.ceil(this.countdown) !== before) this.events.push({ type: this.countSteps ? 'count' : 'go', n: Math.ceil(this.countdown) });
      // Federung einschwingen lassen, Wagen steht
      this.car.step({ throttle: 0, brake: 0, steer: input.steer || 0 });
      return;
    }
    if (this.finished) { this.car.step({ throttle: 0, brake: this.car.vel.length() > 8 ? 1 : 0, steer: 0 }); return; }

    this.steps++;
    this.time = Math.round(this.steps * DT * 1000);
    const movers = this.track.collider.movers;
    if (movers.length) movers.forEach(m => m.setTime(this.steps * DT));
    this.prev.copy(this.car.pos);
    this.car.step(input);
    if (this.steps % SAMPLE_STEPS === 0) this.record();
    this.checkGates();
    if (this.car.pos.y < this.track.killY) { this.events.push({ type: 'fell' }); this.respawn(); }
  }

  record() {
    const c = this.car;
    this.frames.push([c.pos.x, c.pos.y, c.pos.z, c.quat.x, c.quat.y, c.quat.z, c.quat.w]);
  }

  crossed(g) {
    _a.subVectors(this.prev, g.p); _b.subVectors(this.car.pos, g.p);
    if (!(_a.dot(g.f) < 0 && _b.dot(g.f) >= 0)) return false;
    return Math.abs(_b.dot(g.r)) <= g.half && _b.y > -3 && _b.y < 9;
  }

  checkGates() {
    const t = this.track, cps = t.checkpoints;
    if (this.cp < cps.length && this.crossed(cps[this.cp])) {
      this.cp++;
      this.splits.push(this.time);
      this.lastSave = { state: this.car.save(), gate: cps[this.cp - 1] };
      this.events.push({ type: 'checkpoint', index: this.splits.length - 1, time: this.time });
    } else if (this.cp === cps.length && this.crossed(t.finish)) {
      this.lap++;
      this.splits.push(this.time);
      if (this.lap >= t.laps) {
        this.finished = true;
        this.record();
        this.events.push({ type: 'finish', time: this.time });
      } else {
        this.cp = 0;
        this.lastSave = { state: this.car.save(), gate: t.finish };
        this.events.push({ type: 'lap', index: this.splits.length - 1, time: this.time });
      }
    }
  }

  // Zurück zum letzten Checkpoint: erst mit dem damaligen Schwung ("fliegend"),
  // bei erneutem Drücken kurz danach aus dem Stand.
  respawn() {
    if (this.finished || this.countSteps > 0) return;
    if (!this.lastSave) return this.restart();
    const standing = this.steps * DT - this.respawnedAt < 1.2;
    this.respawns++;
    if (standing) {
      const g = this.lastSave.gate;
      this.car.reset(_a.copy(g.p).addScaledVector(g.sample.n, 0.6), Math.atan2(g.f.x, g.f.z));
    } else this.car.load(this.lastSave.state);
    this.respawnedAt = this.steps * DT;
    this.prev.copy(this.car.pos);
    this.events.push({ type: 'respawn', standing });
  }
}

const _a = new Vector3(), _b = new Vector3();
export { NEUTRAL };
