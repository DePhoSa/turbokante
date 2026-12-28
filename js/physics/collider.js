import { Vector3 } from '../core/three.js';

const CELL = 10;
const key = (i, j) => (i + 2048) * 4096 + (j + 2048);

export class Collider {
  constructor() {
    this.tris = [];
    this.grid = new Map();
    this.ground = null;   // { y, surface } - ebener Boden, oder null
    this.movers = [];     // bewegliche Quader (siehe movers.js)
    this.stamp = 0;
  }

  // a,b,c: Ecken; na,nb,nc: optionale Eckennormalen (glatte Fahrbahn)
  addTri(a, b, c, surface, na, nb, nc) {
    const n = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a));
    if (n.lengthSq() < 1e-8) return;
    n.normalize();
    const t = { a, b, c, n, na: na || n, nb: nb || n, nc: nc || n, surface, seen: 0 };
    this.tris.push(t);
    const x0 = Math.floor(Math.min(a.x, b.x, c.x) / CELL), x1 = Math.floor(Math.max(a.x, b.x, c.x) / CELL);
    const z0 = Math.floor(Math.min(a.z, b.z, c.z) / CELL), z1 = Math.floor(Math.max(a.z, b.z, c.z) / CELL);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const k = key(i, j);
      let l = this.grid.get(k);
      if (!l) this.grid.set(k, l = []);
      l.push(t);
    }
  }

  query(minX, minZ, maxX, maxZ, out) {
    out.length = 0;
    const s = ++this.stamp;
    for (let i = Math.floor(minX / CELL); i <= Math.floor(maxX / CELL); i++)
      for (let j = Math.floor(minZ / CELL); j <= Math.floor(maxZ / CELL); j++) {
        const l = this.grid.get(key(i, j));
        if (!l) continue;
        for (const t of l) if (t.seen !== s) { t.seen = s; out.push(t); }
      }
    return out;
  }

  // Strahl von o in Richtung d (normiert). Liefert den nächsten befahrbaren Treffer.
  raycast(o, d, maxDist, hit) {
    let best = maxDist, found = false;
    const ex = o.x + d.x * maxDist, ez = o.z + d.z * maxDist;
    const list = this.query(Math.min(o.x, ex), Math.min(o.z, ez), Math.max(o.x, ex), Math.max(o.z, ez), _list);
    for (const t of list) {
      if (t.surface === 'wall') continue;
      _e1.subVectors(t.b, t.a); _e2.subVectors(t.c, t.a);
      _p.crossVectors(d, _e2);
      const det = _e1.dot(_p);
      if (Math.abs(det) < 1e-9) continue;
      const inv = 1 / det;
      _s.subVectors(o, t.a);
      const u = _s.dot(_p) * inv;
      if (u < -1e-5 || u > 1 + 1e-5) continue;
      _q.crossVectors(_s, _e1);
      const v = d.dot(_q) * inv;
      if (v < -1e-5 || u + v > 1 + 1e-5) continue;
      const dist = _e2.dot(_q) * inv;
      if (dist < 0 || dist >= best) continue;
      hit.normal.set(0, 0, 0)
        .addScaledVector(t.na, 1 - u - v).addScaledVector(t.nb, u).addScaledVector(t.nc, v).normalize();
      if (hit.normal.dot(d) > 0) continue; // Unterseite
      best = dist; found = true;
      hit.surface = t.surface; hit.velocity.set(0, 0, 0);
    }
    if (this.ground && d.y < -1e-4) {
      let dist = (this.ground.y - o.y) / d.y;
      const h = this.ground.height;
      if (h) { // zweimal nachführen reicht bei den sanften Hügeln
        for (let k = 0; k < 2; k++) dist = (h(o.x + d.x * Math.max(0, dist), o.z + d.z * Math.max(0, dist)) - o.y) / d.y;
      }
      if (dist >= 0 && dist < best) {
        best = dist; found = true;
        this.groundNormal(o.x + d.x * dist, o.z + d.z * dist, hit.normal); hit.surface = this.ground.surface; hit.velocity.set(0, 0, 0);
      }
    }
    for (const m of this.movers) {
      const dist = m.raycast(o, d, best, hit);
      if (dist !== null) { best = dist; found = true; }
    }
    hit.dist = best;
    return found;
  }

  groundNormal(x, z, out) {
    const h = this.ground.height;
    if (!h) return out.set(0, 1, 0);
    return out.set(h(x - 1, z) - h(x + 1, z), 2, h(x, z - 1) - h(x, z + 1)).normalize();
  }

  // Alle Berührungen einer Kugel: cb(normal, tiefe, fläche, geschwindigkeit)
  sphere(center, r, cb) {
    const list = this.query(center.x - r, center.z - r, center.x + r, center.z + r, _list2);
    for (const t of list) {
      closestPoint(center, t, _cp);
      _d.subVectors(center, _cp);
      const d2 = _d.lengthSq();
      if (d2 >= r * r || d2 < 1e-10) continue;
      const dist = Math.sqrt(d2);
      _d.multiplyScalar(1 / dist);
      if (t.surface !== 'wall' && _d.dot(t.n) < 0) continue; // von unten durch die Fahrbahn
      cb(_d, r - dist, t.surface, ZERO);
    }
    if (this.ground) {
      const gy = this.ground.height ? this.ground.height(center.x, center.z) : this.ground.y;
      if (center.y - r < gy) cb(this.groundNormal(center.x, center.z, _gn), gy - (center.y - r), this.ground.surface, ZERO);
    }
    for (const m of this.movers) m.sphere(center, r, cb);
  }
}

const ZERO = new Vector3(), _gn = new Vector3();
const _list = [], _list2 = [];
const _e1 = new Vector3(), _e2 = new Vector3(), _p = new Vector3(), _s = new Vector3(), _q = new Vector3();
const _cp = new Vector3(), _d = new Vector3();
const _ab = new Vector3(), _ac = new Vector3(), _ap = new Vector3(), _bp = new Vector3(), _cq = new Vector3();

function closestPoint(p, t, out) {
  const { a, b, c } = t;
  _ab.subVectors(b, a); _ac.subVectors(c, a); _ap.subVectors(p, a);
  const d1 = _ab.dot(_ap), d2 = _ac.dot(_ap);
  if (d1 <= 0 && d2 <= 0) return out.copy(a);
  _bp.subVectors(p, b);
  const d3 = _ab.dot(_bp), d4 = _ac.dot(_bp);
  if (d3 >= 0 && d4 <= d3) return out.copy(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return out.copy(a).addScaledVector(_ab, d1 / (d1 - d3));
  _cq.subVectors(p, c);
  const d5 = _ab.dot(_cq), d6 = _ac.dot(_cq);
  if (d6 >= 0 && d5 <= d6) return out.copy(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return out.copy(a).addScaledVector(_ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0)
    return out.copy(b).addScaledVector(_cq.subVectors(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6)));
  const denom = 1 / (va + vb + vc);
  return out.copy(a).addScaledVector(_ab, vb * denom).addScaledVector(_ac, vc * denom);
}
