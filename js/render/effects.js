import * as THREE from '../../vendor/three.module.min.js';

// Rauch, Staub, Funken, Schneefall und Reifenspuren mit festen Puffern (keine Speicher-Ruckler)
export class Effects {
  constructor(scene, theme) {
    const N = this.N = 350;
    this.pos = new Float32Array(N * 3).fill(-999); this.col = new Float32Array(N * 3);
    this.vel = new Float32Array(N * 3); this.life = new Float32Array(N); this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.3, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, opacity: 0.6 }));
    this.points.frustumCulled = false;
    scene.add(this.points);

    const M = this.M = 900;
    this.skid = new Float32Array(M * 18).fill(-999); this.skidNext = 0;
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.skid, 3).setUsage(THREE.DynamicDrawUsage));
    this.skidMesh = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0x0c0c12, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.skidMesh.frustumCulled = false;
    scene.add(this.skidMesh);
    this.last = [null, null];

    if (theme.snowfall) {
      const p = new Float32Array(900 * 3);
      for (let i = 0; i < p.length; i += 3) { p[i] = Math.random() * 80 - 40; p[i + 1] = Math.random() * 30; p[i + 2] = Math.random() * 80 - 40; }
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(p, 3));
      this.snow = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, transparent: true, opacity: 0.85 }));
      this.snow.frustumCulled = false;
      scene.add(this.snow);
    }
  }

  spawn(p, color, spread, up, life = 0.6) {
    const i = this.next = (this.next + 1) % this.N, k = i * 3;
    this.pos[k] = p.x; this.pos[k + 1] = p.y + 0.15; this.pos[k + 2] = p.z;
    this.vel[k] = (Math.random() - 0.5) * spread; this.vel[k + 1] = Math.random() * up; this.vel[k + 2] = (Math.random() - 0.5) * spread;
    this.col[k] = color.r; this.col[k + 1] = color.g; this.col[k + 2] = color.b;
    this.life[i] = life;
  }

  car(car) {
    const v = car.speed();
    for (let s = 0; s < 2; s++) {
      const w = car.wheels[2 + s];
      const loose = w.surface !== 'road' && w.surface !== 'boost' && w.surface !== 'turbo';
      const sliding = w.contact && (car.drifting || Math.abs(car.slip) > 0.12) && v > 8;
      if (w.contact && v > 12 && (loose || sliding) && Math.random() < 0.5) this.spawn(w.point, DUST[w.surface] || SMOKE, 3, 2.5);
      if (sliding && !loose) {
        const p = w.point.clone().addScaledVector(w.normal, 0.04);
        const side = new THREE.Vector3(1, 0, 0).applyQuaternion(car.quat).multiplyScalar(0.17);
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
    if (car.impact > 6) for (let i = 0; i < 4; i++) this.spawn(car.pos, SPARK, 14, 5, 0.3);
    if (car.turbo > 0) this.spawn(new THREE.Vector3(0, 0, -2.1).applyQuaternion(car.quat).add(car.pos), SPARK, 2, 1, 0.25);
  }

  update(dt, center) {
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) continue;
      const k = i * 3;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[k + 1] = -999; continue; }
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
    if (this.snow) {
      const a = this.snow.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) { let y = a.getY(i) - dt * 4; if (y < 0) y += 30; a.setY(i, y); }
      a.needsUpdate = true;
      this.snow.position.set(center.x, center.y - 8, center.z);
    }
  }

  clear() { this.skid.fill(-999); this.skidMesh.geometry.attributes.position.needsUpdate = true; this.life.fill(0); this.pos.fill(-999); this.last = [null, null]; }
}

const C = h => new THREE.Color(h);
const SMOKE = C(0xdddde4), SPARK = C(0xffb133);
const DUST = { dirt: C(0xb98a5a), sand: C(0xe8bd7e), grass: C(0x8fae5a), snow: C(0xffffff), ice: C(0xcfefff) };
