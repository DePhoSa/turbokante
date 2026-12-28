import * as THREE from '../../vendor/three.module.min.js';
import { THEMES } from './themes.js';
import { buildTrackMesh } from './trackmesh.js';
import { buildScenery, skyMesh } from './scenery.js';
import { Effects } from './effects.js';
import { Post } from './post.js';
import { buildDecor } from './decor.js';
import { makeCar, nameTag } from './carmodel.js';

const QUALITY = {
  niedrig: { scale: 0.7, shadows: false, post: false },
  mittel: { scale: 1.0, shadows: true, map: 1024, post: true, samples: 2 },
  hoch: { scale: 1.5, shadows: true, map: 2048, post: true, samples: 4 },
};

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.post = new Post(this.renderer);
    this.speedBlur = 0; this.clock = 0;
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.2, 3000);
    this.camMode = 0;
    this.camPos = new THREE.Vector3(); this.camDir = new THREE.Vector3(0, 0, 1);
    this.scene = null;
    this.setQuality('auto');
    addEventListener('resize', () => this.resize());
  }

  setQuality(q) {
    this.qualitySetting = q;
    this.applyLevel(q === 'auto' ? 'mittel' : q);
    this.dynamic = 1; this.frameTime = 1 / 60; this.sinceAdjust = 0;
  }
  applyLevel(level) {
    this.level = level;
    const q = QUALITY[level];
    this.renderer.shadowMap.enabled = q.shadows;
    if (this.sun) {
      this.sun.castShadow = q.shadows;
      if (q.map) { this.sun.shadow.mapSize.set(q.map, q.map); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    }
    this.scene?.traverse(o => o.material && (o.material.needsUpdate = true));
    this.resize();
  }
  resize() {
    const q = QUALITY[this.level];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, q.scale) * (this.dynamic || 1));
    this.renderer.setSize(innerWidth, innerHeight, false);
    if (q.post) { const size = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.post.setSize(size.x, size.y, q.samples); }
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  // Im Auto-Modus die Auflösung an den Laptop anpassen
  adapt(dt) {
    if (this.qualitySetting !== 'auto' || document.hidden || dt > 0.25) return;
    this.frameTime += (dt - this.frameTime) * 0.04;
    this.sinceAdjust += dt;
    if (this.sinceAdjust < 2) return;
    this.sinceAdjust = 0;
    if (this.frameTime > 1 / 48) {
      if (this.dynamic > 0.65) { this.dynamic -= 0.12; this.resize(); }
      else if (this.level !== 'niedrig') this.applyLevel('niedrig');
    } else if (this.frameTime < 1 / 58 && this.dynamic < 1) { this.dynamic = Math.min(1, this.dynamic + 0.08); this.resize(); }
  }

  load(track) {
    if (this.scene) this.scene.traverse(o => {
      o.geometry?.dispose();
      for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); }
    });
    const theme = this.theme = THEMES[track.def.theme] || THEMES.morning;
    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog(theme.fog, 170, 1150);
    // Spiegelungen auf Lack und Wasser kommen vom Himmel der Strecke
    const pmrem = new THREE.PMREMGenerator(this.renderer), skyScene = new THREE.Scene();
    skyScene.add(skyMesh(theme));
    this.env?.dispose();
    this.env = pmrem.fromScene(skyScene, 0, 1, 2000);
    pmrem.dispose();
    scene.environment = this.env.texture;
    scene.environmentIntensity = 0.45;
    scene.background = new THREE.Color(theme.fog);
    scene.add(new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, theme.hemiI));
    const sun = this.sun = new THREE.DirectionalLight(theme.sun, theme.sunI);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -55; sc.right = sc.top = 55; sc.near = 1; sc.far = 220;
    sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05;
    scene.add(sun, sun.target);
    this.trackMesh = buildTrackMesh(track, theme);
    this.decor = buildDecor(track, theme);
    scene.add(this.trackMesh.group, buildScenery(track, theme), this.decor.group);
    this.post.final.uniforms.strength.value = theme.glow ? 1.1 : 0.55;
    this.post.bright.uniforms.threshold.value = theme.glow ? 0.55 : 1.05;
    this.effects = new Effects(scene, theme);
    this.player = null; this.others = new Map();
    this.applyLevel(this.level);
  }

  setPlayer(color, stripe) {
    if (this.player) this.scene.remove(this.player.root);
    this.player = makeCar(color, { stripe });
    this.scene.add(this.player.root);
  }

  // Ghost oder Mitfahrer anlegen/aktualisieren
  other(id, name, color) {
    let o = this.others.get(id);
    if (!o) {
      o = makeCar(color, { ghost: true });
      o.tag = nameTag(name, color);
      o.root.add(o.tag);
      this.scene.add(o.root);
      this.others.set(id, o);
    }
    return o;
  }
  removeOther(id) { const o = this.others.get(id); if (o) { this.scene.remove(o.root); this.others.delete(id); } }

  updatePlayer(car, pos, quat, input, dt) {
    const p = this.player;
    p.root.position.copy(pos); p.root.quaternion.copy(quat);
    car.wheels.forEach((w, i) => {
      const mw = p.wheels[i];
      // Radposition folgt der Federung
      mw.pivot.position.y += ((w.contact ? -0.17 + Math.min(0.22, w.compression - 0.12) : -0.3) - mw.pivot.position.y) * Math.min(1, dt * 25);
      mw.spin.rotation.x = w.spin;
      if (mw.front) mw.pivot.rotation.y = -car.steer * 0.42;
    });
    // Aufbau neigt sich sichtbar in Kurven und beim Bremsen
    const roll = car.grounded ? car.steer * Math.min(1, car.speed() / 45) * 0.07 : 0;
    const pitch = car.grounded ? (input.brake ? 0.035 : input.throttle && car.speed() < 40 ? -0.03 : 0) : 0;
    p.chassis.rotation.z += (roll - p.chassis.rotation.z) * Math.min(1, dt * 8);
    p.chassis.rotation.x += (pitch - p.chassis.rotation.x) * Math.min(1, dt * 8);
  }

  updateCamera(car, pos, quat, dt, snap) {
    const cam = this.camera;
    const fwd = _f.set(0, 0, 1).applyQuaternion(quat);
    const up = _u.set(0, 1, 0).applyQuaternion(quat);
    const speed = car.speed();
    // Blickrichtung: Mischung aus Wagennase und Fahrtrichtung, damit Drifts sichtbar bleiben
    _d.copy(fwd);
    if (speed > 8 && car.vel.dot(fwd) > 0) _d.lerp(_v.copy(car.vel).normalize(), car.grounded ? 0.55 : 0.9).normalize();
    _d.y *= 0.6; _d.normalize();
    if (snap) this.camDir.copy(_d); else this.camDir.lerp(_d, 1 - Math.exp(-dt * 7)).normalize();

    if (this.camMode === 2) { // Cockpit
      cam.position.copy(pos).addScaledVector(up, 0.95).addScaledVector(fwd, -0.1);
      cam.up.copy(up);
      cam.lookAt(_v.copy(cam.position).add(fwd));
    } else {
      const dist = this.camMode === 0 ? 7.2 : 12, height = this.camMode === 0 ? 2.7 : 5.2;
      cam.position.copy(pos).addScaledVector(this.camDir, -dist);
      cam.position.y += height;
      cam.up.set(0, 1, 0);
      cam.lookAt(_v.copy(pos).addScaledVector(this.camDir, 5).setY(pos.y + 1.1 + this.camDir.y * 5));
    }
    this.speedBlur = Math.max(0, Math.min(1, (speed - 45) / 50)) + (car.turbo > 0 ? 0.5 : 0);
    const fov = 68 + Math.min(34, speed * 0.3) + (car.turbo > 0 ? 8 : 0);
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 4);
    cam.updateProjectionMatrix();
  }

  // Ruhiger Kameraflug für das Menü
  orbit(center, t, radius = 26) {
    this.speedBlur = 0;
    this.camera.up.set(0, 1, 0);
    this.camera.position.set(center.x + Math.cos(t * 0.12) * radius, center.y + 3.6, center.z + Math.sin(t * 0.12) * radius);
    this.camera.lookAt(center.x, center.y + 1, center.z);
    this.camera.fov = 60; this.camera.updateProjectionMatrix();
  }

  render(dt, focus) {
    if (!this.scene) return;
    this.trackMesh.update();
    this.effects.update(dt, focus);
    const d = this.theme.sunDir;
    this.sun.position.set(focus.x + d[0] * 90, focus.y + d[1] * 90, focus.z + d[2] * 90);
    this.sun.target.position.copy(focus);
    this.clock += dt;
    this.decor.update(this.clock);
    if (QUALITY[this.level].post) this.post.render(this.scene, this.camera, this.speedBlur);
    else this.renderer.render(this.scene, this.camera);
  }
}
const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3();
