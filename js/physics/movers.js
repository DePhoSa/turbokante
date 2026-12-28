import { Vector3, Quaternion } from '../core/three.js';

const Y = new Vector3(0, 1, 0);

// Beweglicher Quader. Die Lage hängt nur von der Rennzeit ab, damit alle Fahrer
// (und Ghosts) exakt dasselbe Hindernis sehen.
//  slide: pendelt entlang "axis" um "amp" Meter   rotor: dreht sich um die Hochachse
export class Mover {
  constructor(def) {
    this.def = def;
    this.half = new Vector3(...def.size).multiplyScalar(0.5);
    this.base = new Vector3(...def.pos);
    this.pos = this.base.clone();
    this.quat = new Quaternion();
    this.inv = new Quaternion();
    this.vel = new Vector3();
    this.omega = 0;
    this.yaw = (def.yaw || 0) * Math.PI / 180;
    this.setTime(0);
  }

  setTime(t) {
    const d = this.def, w = Math.PI * 2 / d.period, ph = (d.phase || 0) * Math.PI * 2;
    let yaw = this.yaw;
    this.pos.copy(this.base); this.vel.set(0, 0, 0); this.omega = 0;
    if (d.type === 'rotor') { yaw += w * t + ph; this.omega = w; }
    else {
      const a = d.axis, s = Math.sin(w * t + ph) * d.amp, ds = Math.cos(w * t + ph) * d.amp * w;
      this.pos.x += a[0] * s; this.pos.y += a[1] * s; this.pos.z += a[2] * s;
      this.vel.set(a[0] * ds, a[1] * ds, a[2] * ds);
    }
    this.quat.setFromAxisAngle(Y, yaw);
    this.inv.copy(this.quat).invert();
  }

  velocityAt(p, out) {
    out.copy(this.vel);
    if (this.omega) { out.x += this.omega * (p.z - this.pos.z); out.z -= this.omega * (p.x - this.pos.x); }
    return out;
  }

  raycast(o, d, maxDist, hit) {
    _o.subVectors(o, this.pos).applyQuaternion(this.inv);
    _d.copy(d).applyQuaternion(this.inv);
    let tmin = 0, tmax = maxDist, axis = -1, sign = 0;
    for (let i = 0; i < 3; i++) {
      const oi = _o.getComponent(i), di = _d.getComponent(i), h = this.half.getComponent(i);
      if (Math.abs(di) < 1e-9) { if (Math.abs(oi) > h) return null; continue; }
      let t1 = (-h - oi) / di, t2 = (h - oi) / di, s = -1;
      if (t1 > t2) { const x = t1; t1 = t2; t2 = x; s = 1; }
      if (t1 > tmin) { tmin = t1; axis = i; sign = s; }
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
    if (axis < 0 || tmin >= maxDist) return null;
    hit.normal.set(0, 0, 0).setComponent(axis, sign).applyQuaternion(this.quat);
    hit.surface = this.def.surface || 'road';
    _o.copy(o).addScaledVector(d, tmin);
    this.velocityAt(_o, hit.velocity);
    return tmin;
  }

  sphere(c, r, cb) {
    _o.subVectors(c, this.pos).applyQuaternion(this.inv);
    const h = this.half;
    _c.set(Math.max(-h.x, Math.min(h.x, _o.x)), Math.max(-h.y, Math.min(h.y, _o.y)), Math.max(-h.z, Math.min(h.z, _o.z)));
    _d.subVectors(_o, _c);
    let dist = _d.length(), depth;
    if (dist >= r) return;
    if (dist < 1e-6) { // Mittelpunkt im Quader: kürzester Weg hinaus
      const dx = h.x - Math.abs(_o.x), dy = h.y - Math.abs(_o.y), dz = h.z - Math.abs(_o.z);
      if (dy <= dx && dy <= dz) _d.set(0, Math.sign(_o.y) || 1, 0), dist = dy;
      else if (dx <= dz) _d.set(Math.sign(_o.x) || 1, 0, 0), dist = dx;
      else _d.set(0, 0, Math.sign(_o.z) || 1), dist = dz;
      depth = r + dist;
    } else { _d.multiplyScalar(1 / dist); depth = r - dist; }
    _d.applyQuaternion(this.quat);
    const n = _n.copy(_d);
    cb(n, depth, this.def.surface || 'wall', this.velocityAt(c, _v));
  }
}

const _o = new Vector3(), _d = new Vector3(), _c = new Vector3(), _n = new Vector3(), _v = new Vector3();
