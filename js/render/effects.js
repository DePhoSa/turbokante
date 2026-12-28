import * as THREE from '../../vendor/three.module.min.js';
import { glowTexture } from './carmodel.js';

const C = (r, g, b) => new THREE.Color(r, g, b);
const SPARK = C(3, 1.6, 0.4), BLUE = C(0.5, 1.6, 3), PINK = C(3, 0.5, 2), FLAME = C(3, 0.9, 0.2);
const DUST = { dirt: C(1.1, 0.6, 0.25), sand: C(1.2, 0.6, 0.2), grass: C(0.2, 0.9, 0.7), snow: C(0.8, 0.9, 1.2), ice: C(0.4, 1, 1.5) };

// Runde Leuchtpunkte, additiv gemischt, Größe und Verblassen pro Teilchen
class Particles {
  constructor(scene, n) {
    this.N = n; this.next = 0;
    this.pos = new Float32Array(n * 3).fill(-999); this.col = new Float32Array(n * 3); this.size = new Float32Array(n);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.base = new Float32Array(n); this.fall = new Float32Array(n);
    const g = this.geo = new THREE.BufferGeometry();
    for (const [k, a, s] of [['position', this.pos, 3], ['color', this.col, 3], ['size', this.size, 1]]) g.setAttribute(k, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      uniforms: { map: { value: glowTexture() }, scale: { value: 500 } },
      vertexShader: 'attribute float size; uniform float scale; varying vec3 c; void main(){ c = color; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = min(96.0, size*scale/-mv.z); gl_Position = projectionMatrix*mv; }',
      fragmentShader: `uniform sampler2D map; varying vec3 c; void main(){ gl_FragColor = vec4(c * texture2D(map, gl_PointCoord).a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const points = new THREE.Points(g, this.mat);
    points.frustumCulled = false;
    scene.add(points);
  }
  spawn(p, color, { spread = 2, up = 1, life = 0.6, size = 0.5, fall = 0, vel } = {}) {
    const i = this.next = (this.next + 1) % this.N, k = i * 3;
    this.pos[k] = p.x; this.pos[k + 1] = p.y + 0.1; this.pos[k + 2] = p.z;
    this.vel[k] = (Math.random() - 0.5) * spread + (vel?.x || 0); this.vel[k + 1] = Math.random() * up + (vel?.y || 0); this.vel[k + 2] = (Math.random() - 0.5) * spread + (vel?.z || 0);
    this.col.set([color.r, color.g, color.b], k);
    this.life[i] = this.max[i] = life; this.base[i] = size; this.fall[i] = fall;
  }
  update(dt) {
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) continue;
      const k = i * 3;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[k + 1] = -999; this.size[i] = 0; continue; }
      this.vel[k + 1] -= this.fall[i] * dt;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      this.size[i] = this.base[i] * (this.life[i] / this.max[i]);
    }
    for (const a of Object.values(this.geo.attributes)) a.needsUpdate = true;
  }
  clear() { this.life.fill(0); this.pos.fill(-999); this.size.fill(0); }
}

// Lichtspur hinter einem Rücklicht
class Trail {
  constructor(scene, color, n = 36) {
    this.n = n; this.points = [];
    this.pos = new Float32Array(n * 6); this.col = new Float32Array(n * 6);
    const g = this.geo = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.color = color;
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  push(p, up, strength) {
    this.points.unshift({ p: p.clone(), up: up.clone(), s: strength, age: 0 });
    if (this.points.length > this.n) this.points.pop();
  }
  update(dt) {
    for (const q of this.points) q.age += dt;
    for (let i = 0; i < this.n; i++) {
      const q = this.points[Math.min(i, this.points.length - 1)], k = i * 6;
      if (!q) { this.col.fill(0, k, k + 6); continue; }
      const f = Math.max(0, 1 - q.age / 0.45), w = 0.07 * f;
      this.pos.set([q.p.x + q.up.x * w, q.p.y + q.up.y * w, q.p.z + q.up.z * w, q.p.x - q.up.x * w, q.p.y - q.up.y * w, q.p.z - q.up.z * w], k);
      const a = i < this.points.length ? f * f * q.s : 0;
      this.col.set([this.color.r * a, this.color.g * a, this.color.b * a, this.color.r * a, this.color.g * a, this.color.b * a], k);
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
  }
  clear() { this.points.length = 0; }
}

export class Effects {
  constructor(scene, theme) {
    this.fx = new Particles(scene, 700);
    this.trails = [new Trail(scene, C(2.6, 0.25, 0.5)), new Trail(scene, C(2.6, 0.25, 0.5))];

    // Sternenstaub um den Wagen: macht das Tempo sichtbar
    const n = 500, p = new Float32Array(n * 3);
    for (let i = 0; i < p.length; i += 3) { p[i] = Math.random() * 90 - 45; p[i + 1] = Math.random() * 24 - 4; p[i + 2] = Math.random() * 90 - 45; }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: theme.accent, size: 0.16, map: glowTexture(), transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.dust.frustumCulled = false;
    scene.add(this.dust);

    const M = this.M = 900;
    this.skid = new Float32Array(M * 18).fill(-999); this.skidNext = 0;
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.skid, 3).setUsage(THREE.DynamicDrawUsage));
    this.skidMesh = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.edgeL).multiplyScalar(0.55), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.skidMesh.frustumCulled = false;
    scene.add(this.skidMesh);
    this.last = [null, null];

    // Druckwelle nach Sprüngen
    this.wave = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.accent).multiplyScalar(2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.wave.visible = false; this.waveT = 1;
    scene.add(this.wave);
    this.driftTime = 0; this.airTime = 0; this.landed = 0; this.drifting = false; this.turbo = 0;
  }

  car(car) {
    const v = car.speed(), fx = this.fx;
    const back = _v.set(0, 0, -1).applyQuaternion(car.quat), up = _u.set(0, 1, 0).applyQuaternion(car.quat);
    this.driftTime = car.drifting ? this.driftTime + 1 / 60 : 0;
    this.drifting = car.drifting; this.turbo = car.turbo;
    // Landung
    if (this.airTime > 0.3 && car.airTime === 0) {
      this.landed = Math.min(1, this.airTime);
      this.wave.position.copy(car.pos).addScaledVector(up, -0.45); this.wave.quaternion.copy(car.quat); this.waveT = 0; this.wave.visible = true;
      for (let i = 0; i < 40; i++) fx.spawn(car.pos, i % 2 ? BLUE : PINK, { spread: 16, up: 4, life: 0.5, size: 0.45, fall: 14, vel: _w.copy(car.vel).multiplyScalar(0.6) });
    }
    this.airTime = car.airTime;
    for (let s = 0; s < 2; s++) {
      const w = car.wheels[2 + s];
      const loose = w.surface !== 'road' && w.surface !== 'boost' && w.surface !== 'turbo';
      const sliding = w.contact && (car.drifting || Math.abs(car.slip) > 0.12) && v > 8;
      if (w.contact && v > 12 && loose && Math.random() < 0.7) fx.spawn(w.point, DUST[w.surface] || BLUE, { spread: 3, up: 2.5, life: 0.55, size: 0.9, vel: _w.copy(back).multiplyScalar(3) });
      if (sliding && !loose) {
        // Driftfunken wechseln die Farbe, je länger der Drift dauert
        const color = this.driftTime > 1.6 ? PINK : this.driftTime > 0.6 ? SPARK : BLUE;
        for (let i = 0; i < 2; i++) fx.spawn(w.point, color, { spread: 5, up: 3, life: 0.3, size: 0.24, fall: 12, vel: _w.copy(car.vel).multiplyScalar(0.75) });
        const p = w.point.clone().addScaledVector(w.normal, 0.04);
        const side = new THREE.Vector3(1, 0, 0).applyQuaternion(car.quat).multiplyScalar(0.14);
        const cur = [p.clone().add(side), p.sub(side)], last = this.last[s];
        if (last && last[0].distanceToSquared(cur[0]) < 16) {
          if (last[0].distanceToSquared(cur[0]) > 0.5) {
            const k = (this.skidNext = (this.skidNext + 1) % this.M) * 18;
            [last[0], last[1], cur[1], last[0], cur[1], cur[0]].forEach((q, i) => q.toArray(this.skid, k + i * 3));
            this.skidMesh.geometry.attributes.position.needsUpdate = true;
            this.last[s] = cur;
          }
        } else this.last[s] = cur;
      } else this.last[s] = null;
    }
    if (car.impact > 6) for (let i = 0; i < 6; i++) fx.spawn(car.pos, SPARK, { spread: 14, up: 5, life: 0.35, size: 0.3, fall: 18, vel: _w.copy(car.vel).multiplyScalar(0.5) });
    if (car.turbo > 0) for (let i = 0; i < 2; i++) fx.spawn(_w.copy(back).multiplyScalar(2.2).add(car.pos), i ? FLAME : SPARK, { spread: 1.4, up: 0.8, life: 0.3, size: 0.8, vel: car.vel.clone().multiplyScalar(0.6) });
  }

  // Lichtspuren an der gezeichneten (geglätteten) Position des Wagens
  trail(pos, quat, speed) {
    const s = Math.max(0, Math.min(1, (speed - 25) / 45));
    const up = _u.set(0, 1, 0).applyQuaternion(quat);
    this.trails.forEach((t, i) => t.push(_w.set(i ? 0.72 : -0.72, 0.06, -1.65).applyQuaternion(quat).add(pos), up, s * 0.8));
  }

  update(dt, center) {
    this.fx.update(dt);
    for (const t of this.trails) t.update(dt);
    if (this.waveT < 1) {
      this.waveT += dt * 2.4;
      this.wave.scale.setScalar(1 + this.waveT * 11);
      this.wave.material.opacity = Math.max(0, 1 - this.waveT) * 0.8;
      this.wave.visible = this.waveT < 1;
    }
    // der Staub bleibt in der Welt stehen und wird nur umgesetzt, wenn man ihn hinter sich lässt
    const a = this.dust.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), z = a.getZ(i), y = a.getY(i);
      if (Math.abs(x - center.x) > 45) a.setX(i, x + 90 * Math.round((center.x - x) / 90));
      if (Math.abs(z - center.z) > 45) a.setZ(i, z + 90 * Math.round((center.z - z) / 90));
      if (Math.abs(y - center.y - 8) > 12) a.setY(i, center.y - 4 + Math.random() * 24);
    }
    a.needsUpdate = true;
  }

  clear() {
    this.skid.fill(-999); this.skidMesh.geometry.attributes.position.needsUpdate = true;
    this.fx.clear(); for (const t of this.trails) t.clear();
    this.last = [null, null]; this.airTime = 0; this.landed = 0; this.driftTime = 0; this.turbo = 0; this.drifting = false; this.waveT = 1; this.wave.visible = false;
  }
}

const _u = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
