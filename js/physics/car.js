import { Vector3, Quaternion } from '../core/three.js';
import { CAR, SURFACES, DT } from './tuning.js';

const G = CAR.gravity, SUS = CAR.suspension, I = CAR.inertia;

export class Car {
  constructor(collider) {
    this.world = collider;
    this.pos = new Vector3();
    this.quat = new Quaternion();
    this.vel = new Vector3();
    this.angvel = new Vector3();
    this.wheels = CAR.wheels.map(w => ({
      local: new Vector3(...w), contact: false, compression: 0, surface: 'road',
      point: new Vector3(), normal: new Vector3(0, 1, 0), spin: 0,
    }));
    this.hit = { normal: new Vector3(), velocity: new Vector3(), surface: 'road', dist: 0 };
    this.reset(new Vector3(), 0);
  }

  reset(pos, yaw) {
    this.pos.copy(pos);
    this.quat.setFromAxisAngle(new Vector3(0, 1, 0), yaw);
    this.vel.set(0, 0, 0); this.angvel.set(0, 0, 0);
    this.drifting = false; this.drift = 0; this.turbo = 0; this.grounded = true; this.airTime = 0;
    this.steer = 0; this.brakeTime = 0; this.impact = 0; this.surface = 'road'; this.slip = 0;
  }

  save() {
    return { pos: this.pos.clone(), quat: this.quat.clone(), vel: this.vel.clone(), angvel: this.angvel.clone(),
             drifting: this.drifting, drift: this.drift, turbo: this.turbo };
  }
  load(s) {
    this.reset(s.pos, 0);
    this.quat.copy(s.quat); this.vel.copy(s.vel); this.angvel.copy(s.angvel);
    this.drifting = s.drifting; this.drift = s.drift || 0; this.turbo = s.turbo;
  }

  forward(out) { return out.set(0, 0, 1).applyQuaternion(this.quat); }
  up(out) { return out.set(0, 1, 0).applyQuaternion(this.quat); }
  speed() { return this.vel.length(); }

  // input: { throttle: 0..1, brake: 0..1, steer: -1 (links) .. 1 (rechts) }
  step(input) {
    const dt = DT;
    this.impact = Math.max(0, this.impact - dt * 60);
    // Tastatur-Lenkung: sehr schnell, aber nicht sprunghaft
    this.brakeTime = input.brake > 0.5 ? this.brakeTime + dt : 0;
    // Gegenlenken und Loslassen greifen schneller als das Einlenken
    const back = Math.abs(input.steer) < Math.abs(this.steer) || input.steer * this.steer < 0;
    const rateSteer = (back ? 18 : 11) * dt;
    this.steer += Math.max(-rateSteer, Math.min(rateSteer, input.steer - this.steer));

    this.up(U); this.forward(F);
    const force = acc.set(0, -G, 0);
    const torque = tq.set(0, 0, 0);
    const down = D.copy(U).negate();
    const maxDist = SUS.lift + SUS.rest + SUS.radius;
    let contacts = 0, turboHit = 0, boost = 0;
    N.set(0, 0, 0);
    const surfCount = {};
    platformVel.set(0, 0, 0);

    for (const w of this.wheels) {
      r.copy(w.local).applyQuaternion(this.quat);
      o.copy(this.pos).add(r).addScaledVector(U, SUS.lift);
      w.contact = this.world.raycast(o, down, maxDist, this.hit) && this.hit.normal.dot(U) > 0.35;
      if (!w.contact) { w.compression = Math.max(-0.12, w.compression - dt * 2); continue; }
      const h = this.hit;
      w.compression = maxDist - h.dist;
      w.surface = h.surface;
      w.normal.copy(h.normal);
      w.point.copy(o).addScaledVector(down, h.dist);
      contacts++;
      N.add(h.normal);
      platformVel.add(h.velocity);
      surfCount[h.surface] = (surfCount[h.surface] || 0) + 1;
      const s = SURFACES[h.surface];
      if (s.turbo) turboHit = s.turbo;
      if (s.boost) boost = s.boost;

      // Federung
      arm.subVectors(w.point, this.pos);
      pv.crossVectors(this.angvel, arm).add(this.vel).sub(h.velocity);
      const vn = pv.dot(h.normal);
      // beim Ausfedern stärker gedämpft, damit nichts nachfedert oder hüpft
      let f = SUS.k * w.compression - (vn > 0 ? SUS.c * 2 : SUS.c) * vn;
      if (w.compression > 0.3) f += SUS.bump * (w.compression - 0.3) - SUS.c * Math.min(0, vn);
      if (f <= 0) continue;
      f = Math.min(f, 120);
      force.addScaledVector(h.normal, f);
      torque.add(tmp.crossVectors(arm, h.normal).multiplyScalar(f));
    }

    const wasGrounded = this.grounded;
    this.grounded = contacts >= 2;
    // Landung: den Aufschlag schlucken statt zurückzuprallen
    if (this.airTime > 0.12 && contacts) {
      tmp.copy(N).normalize();
      const down_ = this.vel.dot(tmp);
      if (down_ < 0) this.vel.addScaledVector(tmp, -down_ * 0.75);
      // Drehungen beim Aufsetzen beruhigen (nur Gieren bleibt)
      const yawPart = this.angvel.dot(tmp);
      this.angvel.multiplyScalar(0.93).addScaledVector(tmp, yawPart * 0.07);
    }
    this.vel.addScaledVector(force, dt);
    this.applyTorque(torque, dt);
    // Sobald ein Rad Kontakt hat, legt sich der Wagen flach auf die Fahrbahn
    if (contacts) {
      tmp.copy(N).normalize();
      this.angvel.addScaledVector(rel.crossVectors(U, tmp), 28 * dt);
    }

    if (turboHit) this.turbo = turboHit;

    if (this.grounded) {
      if (!wasGrounded && this.airTime > 0.25) this.impact = Math.max(this.impact, Math.min(30, this.airTime * 14));
      this.airTime = 0;
      N.normalize();
      platformVel.multiplyScalar(1 / contacts);
      let best = 0;
      for (const k in surfCount) if (surfCount[k] > best) { best = surfCount[k]; this.surface = k; }
      this.drive(input, SURFACES[this.surface], boost, dt);
    } else {
      this.airTime += dt;
      this.drifting = this.drifting && this.airTime < 0.3;
      this.slip = 0;
      // Luftbremse: Bremse antippen stoppt die Drehung (wichtiger Trick für saubere Landungen)
      if (input.brake > 0.5) this.angvel.multiplyScalar(Math.exp(-dt * 11));
      else {
        this.angvel.addScaledVector(U, -this.steer * 0.9 * dt);
        // sanftes Aufrichten, damit Sprünge beherrschbar bleiben
        tmp.crossVectors(U, Yaxis);
        this.angvel.addScaledVector(tmp, 4 * dt);
        this.angvel.multiplyScalar(Math.exp(-dt * 0.9));
        // Rollen um die Längsachse stark dämpfen, damit der Wagen nicht kippt
        this.angvel.addScaledVector(this.forward(F), -this.angvel.dot(F) * Math.min(1, 4 * dt));
      }
    }

    if (this.turbo > 0) {
      this.turbo -= dt;
      if (this.grounded && this.vel.length() < 125) this.vel.addScaledVector(this.forward(F), 30 * dt);
    }

    // Luftwiderstand
    const sp = this.vel.length();
    if (sp > 0) this.vel.multiplyScalar(Math.max(0, 1 - (0.00006 * sp + (sp > 110 ? (sp - 110) * 0.004 : 0)) * dt));

    this.pos.addScaledVector(this.vel, dt);
    this.integrateRotation(dt);
    this.collide();

    const vf = this.vel.dot(this.forward(F));
    for (const w of this.wheels) w.spin += vf / SUS.radius * dt;
  }

  drive(input, s, boost, dt) {
    const F_ = f.copy(this.forward(F));
    F_.addScaledVector(N, -F_.dot(N)).normalize();
    side.crossVectors(N, F_).normalize(); // zeigt nach links
    rel.subVectors(this.vel, platformVel);
    const vn = rel.dot(N);
    let vf = rel.dot(F_), vl = rel.dot(side);
    const planar = Math.hypot(vf, vl);
    this.slip = planar > 4 ? Math.atan2(vl, Math.abs(vf)) : 0;

    // ---- Drift beginnen / beenden (Bremse antippen beim Lenken) ----
    if (!this.drifting) {
      if (vf > CAR.driftMinSpeed && ((input.brake > 0.5 && Math.abs(this.steer) > 0.35) ||
          (s.slide && Math.abs(this.slip) > 0.14))) this.drifting = true;
    } else if (planar < CAR.driftMinSpeed * 0.6 || vf < 4 || (Math.abs(this.slip) < 0.06 && Math.abs(this.steer) < 0.36)) {
      this.drifting = false;
    }

    // Der Grip wechselt weich zwischen Fahren und Driften, ohne Schlag beim Fangen
    this.drift += Math.max(-dt * 4.5, Math.min(dt * 9, (this.drifting ? 1 : 0) - this.drift));
    const d = this.drift;

    // ---- Längsrichtung ----
    let a = 0;
    if (input.throttle > 0) {
      if (vf < -1) a += CAR.brake * s.brake;
      else {
        const x = Math.max(0, vf) / CAR.topSpeed;
        if (x < 1) a += CAR.engine * s.accel * input.throttle * (1 - x * x * 0.8 - 0.2 * x) ;
      }
    }
    if (input.brake > 0) {
      // kurz antippen = Drift, gedrückt halten = wirklich bremsen
      const hold = Math.max(0, Math.min(1, (this.brakeTime - 0.22) / 0.25));
      const drifting = CAR.driftBrake + (CAR.driftBrakeHeld - CAR.driftBrake) * hold;
      if (vf > 1) a -= (this.drifting ? drifting : CAR.brake) * s.brake * input.brake;
      else if (vf > -CAR.reverseTop && !input.throttle) a -= CAR.reverse * s.accel * input.brake;
    }
    if (boost && vf < 115) a += boost;
    if (vf > 3) a -= s.drag * Math.min(1, vf / 30);
    else if (vf < -3) a += s.drag * 0.5;
    if (!input.throttle && !input.brake) a -= Math.sign(vf) * Math.min(Math.abs(vf) / dt, 2.2);
    if (this.drifting) a -= Math.abs(this.slip) * 9 * s.grip; // Driften kostet etwas Schwung
    vf += a * dt;

    // ---- Seitenführung ----
    const limit = (CAR.grip + CAR.downforce * planar * planar) * s.grip;
    const max = limit * (1 - d * (1 - (Math.abs(this.steer) < 0.2 ? 0.85 : CAR.driftGrip))) * dt;
    const rate = (14 - d * 10.4) * Math.max(0.25, s.response);
    const before = Math.hypot(vf, vl);
    const dvl = -Math.max(-max, Math.min(max, vl * Math.min(1, rate * dt)));
    vl += dvl;
    // Reifen lenken den Schwung um, statt ihn zu vernichten
    const after = Math.hypot(vf, vl);
    if (after > 1 && before > after) {
      const keep = this.drifting ? 0.72 : 0.93;
      const k = (after + (before - after) * keep) / after;
      vf *= k; vl *= k;
    }
    if (planar < 0.6 && !input.throttle && !input.brake) { vf = 0; vl = 0; }

    this.vel.copy(platformVel).addScaledVector(F_, vf).addScaledVector(side, vl).addScaledVector(N, vn);

    // ---- Lenkung ----
    const v = Math.abs(vf);
    let yaw = Math.min(CAR.maxYaw, v / 4.6, limit * 1.04 / Math.max(v, 1));
    if (s.grip < 0.3) yaw = Math.min(1.5, v / 6);          // Eis: Nase dreht, Wagen rutscht weiter
    else if (s.slide) yaw = Math.min(CAR.maxYaw, v / 4.6, limit * 1.5 / Math.max(v, 1));
    let target = -this.steer * yaw * Math.sign(vf || 1);
    if (this.drifting) {
      target *= CAR.driftYaw;
      const excess = Math.abs(this.slip) - (s.grip < 0.3 ? 0.9 : CAR.maxSlip);
      // Fahrzeugnase zurück in Fahrtrichtung, bevor sich der Wagen eindreht
      if (excess > 0) target += Math.sign(this.slip) * excess * 6;
      // Lenkung losgelassen: die Nase dreht sich in Fahrtrichtung
      if (Math.abs(this.steer) < 0.2) target += this.slip * (s.grip < 0.3 ? 1.4 : 1.8);
    }
    const wn = this.angvel.dot(N);
    const resp = CAR.yawResponse * Math.max(0.3, s.response);
    this.angvel.addScaledVector(N, (target - wn) * Math.min(1, resp * dt));
    // Nicken/Rollen am Boden dämpfen
    tmp.copy(this.angvel).addScaledVector(N, -this.angvel.dot(N));
    this.angvel.addScaledVector(tmp, -Math.min(1, 5 * dt));
  }

  applyTorque(t, dt) {
    qi.copy(this.quat).invert();
    tl.copy(t).applyQuaternion(qi);
    tl.x /= I.x; tl.y /= I.y; tl.z /= I.z;
    this.angvel.addScaledVector(tl.applyQuaternion(this.quat), dt);
  }

  integrateRotation(dt) {
    const w = this.angvel.length();
    if (w < 1e-6) return;
    if (w > 12) this.angvel.multiplyScalar(12 / w);
    dq.setFromAxisAngle(tmp.copy(this.angvel).normalize(), Math.min(w, 12) * dt);
    this.quat.premultiply(dq).normalize();
  }

  collide() {
    for (const [x, y, z, radius] of CAR.body) {
      r.set(x, y, z).applyQuaternion(this.quat);
      o.copy(this.pos).add(r);
      this.world.sphere(o, radius, (n, depth, surface, sv) => {
        const floor = n.y > 0.65 && surface !== 'wall';
        this.pos.addScaledVector(n, depth);
        o.addScaledVector(n, depth);
        arm.copy(r);
        pv.crossVectors(this.angvel, arm).add(this.vel).sub(sv);
        const vn = pv.dot(n);
        if (vn >= 0) return;
        const rn = tmp.crossVectors(arm, n);
        const j = -vn * (floor ? 1.05 : 1.12) / (1 + rn.lengthSq() / 2.2);
        this.vel.addScaledVector(n, j);
        this.applyTorque(tmp.crossVectors(arm, n).multiplyScalar(j * (floor ? 0.7 : 0.3)), 1);
        // Reibung an der Wand bzw. beim Rutschen auf dem Dach
        pv.addScaledVector(n, -vn);
        const vt = pv.length();
        if (vt > 0.01) this.vel.addScaledVector(pv, -Math.min(vt, j * (floor ? 0.25 : 0.09)) / vt);
        this.impact = Math.max(this.impact, -vn);
      });
    }
  }
}

const Yaxis = new Vector3(0, 1, 0);
const U = new Vector3(), F = new Vector3(), D = new Vector3(), N = new Vector3(), f = new Vector3(), side = new Vector3();
const acc = new Vector3(), tq = new Vector3(), r = new Vector3(), o = new Vector3(), arm = new Vector3(), pv = new Vector3();
const tmp = new Vector3(), rel = new Vector3(), tl = new Vector3(), platformVel = new Vector3();
const qi = new Quaternion(), dq = new Quaternion();
