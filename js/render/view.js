import * as THREE from '../../vendor/three.module.min.js';
import { THEMES } from './themes.js';
import { buildTrackMesh } from './trackmesh.js';
import { buildSpace, bakeSky } from './space.js';
import { Effects } from './effects.js';
import { Post } from './post.js';
import { buildDecor } from './decor.js';
import { makeCar, nameTag } from './carmodel.js';
import { QUALITY, AutoQuality } from './quality.js';

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.post = new Post(this.renderer);
    this.auto = new AutoQuality(this.renderer.getContext());
    this.speedBlur = 0; this.clock = 0; this.flash = 0; this.shake = 0; this.dip = 0;
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.2, 3000);
    this.camMode = 0;
    this.camPos = new THREE.Vector3(); this.camDir = new THREE.Vector3(0, 0, 1);
    this.scene = null;
    this.setQuality('auto');
    addEventListener('resize', () => this.resize());
  }

  setQuality(q) {
    this.qualitySetting = QUALITY[q] ? q : 'auto';
    this.auto.scale = this.auto.maxScale = 1; this.auto.reset();
    this.applyLevel(this.qualitySetting === 'auto' ? this.auto.level : q);
  }
  applyLevel(level) {
    const skyChanged = this.level && QUALITY[this.level].sky !== QUALITY[level].sky;
    this.level = level;
    const q = QUALITY[level];
    this.renderer.shadowMap.enabled = q.shadows;
    if (this.sun) {
      this.sun.castShadow = q.shadows;
      if (q.map && this.sun.shadow.mapSize.x !== q.map) { this.sun.shadow.mapSize.set(q.map, q.map); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    }
    if (this.scene) {
      if (skyChanged) this.bake();
      this.scene.traverse(o => {
        if (o.material) o.material.needsUpdate = true;
        if (o.isInstancedMesh) o.userData.full ??= o.count;
      });
      // Auf schwachen Rechnern weniger Deko; Schilder und Stützen bleiben vollständig
      this.space.group.traverse(o => {
        if (o.isInstancedMesh) o.count = Math.ceil(o.userData.full * q.detail);
      });
      this.mirrorSetup();
    }
    this.resize();
  }
  resize() {
    const q = QUALITY[this.level];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, q.dpr) * q.scale * this.auto.scale);
    this.renderer.setSize(innerWidth, innerHeight, false);
    if (q.post) { const size = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.post.setSize(size.x, size.y, q.samples, q.bloom); }
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  // Im Auto-Modus Auflösung und Stufe an den Rechner anpassen
  adapt(dt) {
    if (this.qualitySetting !== 'auto' || !this.auto.tick(dt)) return;
    if (this.auto.level !== this.level) this.applyLevel(this.auto.level);
    else this.resize();
  }

  // Himmel der Strecke einmal vorberechnen: Hintergrund und Spiegelungen
  bake() {
    this.sky?.dispose(); this.env?.dispose();
    this.sky = bakeSky(this.renderer, this.theme, QUALITY[this.level].sky);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.env = pmrem.fromCubemap(this.sky.texture);
    pmrem.dispose();
    this.scene.background = this.sky.texture;
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = 0.9;
  }

  // Auf der höchsten Stufe spiegelt der eigene Wagen seine Umgebung live
  mirrorSetup() {
    const on = QUALITY[this.level].mirror && this.player;
    if (on && !this.mirror) {
      this.mirror = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
      this.mirrorCam = new THREE.CubeCamera(0.5, 1500, this.mirror);
    }
    this.player?.root.traverse(o => {
      if (o.material?.isMeshStandardMaterial) { o.material.envMap = on ? this.mirror.texture : null; o.material.needsUpdate = true; }
    });
  }

  load(track) {
    if (this.scene) this.scene.traverse(o => {
      o.geometry?.dispose();
      for (const m of [].concat(o.material || [])) { if (m.map && !m.map.userData.shared) m.map.dispose(); m.normalMap?.dispose(); m.dispose(); }
    });
    const theme = this.theme = THEMES[track.def.theme] || THEMES.morning;
    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog(theme.fog, 220, 1400);
    this.bake();
    scene.add(new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, theme.hemiI));
    const sun = this.sun = new THREE.DirectionalLight(theme.sun, theme.sunI);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -45; sc.right = sc.top = 45; sc.near = 1; sc.far = 220;
    sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05;
    scene.add(sun, sun.target);
    this.trackMesh = buildTrackMesh(track, theme);
    this.space = buildSpace(track, theme);
    this.decor = buildDecor(track, theme);
    scene.add(this.trackMesh.group, this.space.group, this.decor.group);
    this.effects = new Effects(scene, theme);
    this.post.final.uniforms.sunColor.value.set(theme.sun);
    this.sunDir = new THREE.Vector3(...theme.sunDir).normalize();
    this.player = null; this.others = new Map();
    this.applyLevel(this.level);
    // Shader vorab übersetzen, damit es beim Losfahren nicht ruckelt
    this.renderer.setRenderTarget(QUALITY[this.level].post ? this.post.main : null);
    this.renderer.compile(scene, this.camera);
    this.renderer.setRenderTarget(null);
  }

  setPlayer(color, stripe) {
    if (this.player) this.scene.remove(this.player.root);
    this.player = makeCar(color, { stripe });
    this.scene.add(this.player.root);
    this.mirrorSetup();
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

  progress(cp) { this.trackMesh?.progress(cp); }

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
    // Triebwerke, Bremslichter und Unterbodenlicht
    const thrust = car.turbo > 0 ? 1.8 : input.throttle > 0.2 ? 0.3 + Math.min(0.35, car.speed() / 200) : 0.08;
    for (const f of p.flames) { f.scale.z += (thrust * (0.85 + Math.random() * 0.3) - f.scale.z) * Math.min(1, dt * 18); f.material.color.setRGB(...(car.turbo > 0 ? [2.2, 0.8, 0.2] : [0.15, 0.55, 1.3])); }
    for (const t of p.tails) t.material.color.setRGB(input.brake ? 5 : 1.6, 0.06, 0.12);
    if (p.underglow) p.underglow.visible = car.grounded;
    if (dt < 0.5 && car.speed() > 1) this.effects.trail(pos, quat, car.speed());
  }

  updateCamera(car, pos, quat, dt, snap) {
    const cam = this.camera;
    cam.clearViewOffset();
    const fwd = _f.set(0, 0, 1).applyQuaternion(quat);
    const up = _u.set(0, 1, 0).applyQuaternion(quat);
    const speed = car.speed();
    // Blickrichtung: Mischung aus Wagennase und Fahrtrichtung, damit Drifts sichtbar bleiben
    _d.copy(fwd);
    if (speed > 8 && car.vel.dot(fwd) > 0) _d.lerp(_v.copy(car.vel).normalize(), car.grounded ? 0.55 : 0.9).normalize();
    _d.y *= 0.6; _d.normalize();
    if (snap) { this.camDir.copy(_d); this.shake = 0; this.dip = 0; } else this.camDir.lerp(_d, 1 - Math.exp(-dt * 7)).normalize();

    // Ruckeln bei Landung, Aufprall und Turbo
    const fx = this.effects;
    if (fx.landed) { this.dip = fx.landed * 0.55; this.shake = Math.max(this.shake, fx.landed * 0.6); fx.landed = 0; }
    if (car.impact > 8) this.shake = Math.max(this.shake, Math.min(1, car.impact / 30));
    if (car.turbo > 0 && !this.boosted) { this.flash = 0.6; this.post.final.uniforms.flashColor.value.setRGB(1, 0.45, 0.15); }
    this.boosted = car.turbo > 0;
    this.shake *= Math.exp(-dt * 6); this.dip *= Math.exp(-dt * 7);

    if (this.camMode === 2) { // Cockpit
      cam.position.copy(pos).addScaledVector(up, 0.95).addScaledVector(fwd, -0.1);
      cam.up.copy(up);
      cam.lookAt(_v.copy(cam.position).add(fwd));
    } else {
      const dist = this.camMode === 0 ? 7.2 : 12, height = this.camMode === 0 ? 2.7 : 5.2;
      cam.position.copy(pos).addScaledVector(this.camDir, -dist);
      cam.position.y += height - this.dip;
      cam.up.set(0, 1, 0);
      cam.lookAt(_v.copy(pos).addScaledVector(this.camDir, 5).setY(pos.y + 1.1 + this.camDir.y * 5));
    }
    const rumble = this.shake * 0.22 + Math.max(0, speed - 60) / 100 * 0.018 + (car.turbo > 0 ? 0.03 : 0);
    cam.position.x += (Math.random() - 0.5) * rumble; cam.position.y += (Math.random() - 0.5) * rumble;
    this.speedBlur = Math.max(0, Math.min(1, (speed - 45) / 50)) + (car.turbo > 0 ? 0.5 : 0);
    const fov = 68 + Math.min(34, speed * 0.3) + (car.turbo > 0 ? 8 : 0);
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 4);
    cam.updateProjectionMatrix();
  }

  // Ruhiger Kameraflug für das Menü; auf breiten Bildschirmen steht der Wagen rechts neben dem Menü
  orbit(center, t, radius = 26) {
    this.speedBlur = 0;
    const cam = this.camera;
    cam.up.set(0, 1, 0);
    cam.position.set(center.x + Math.cos(t * 0.12) * radius, center.y + 1.7, center.z + Math.sin(t * 0.12) * radius);
    cam.lookAt(center.x, center.y + 0.5, center.z);
    cam.fov = 58;
    if (innerWidth > 900) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.17, 0, innerWidth, innerHeight);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }

  sunOnScreen() {
    _v.copy(this.sunDir).multiplyScalar(1000).add(this.camera.position).project(this.camera);
    if (_v.z > 1) return null;
    const x = _v.x * 0.5 + 0.5, y = _v.y * 0.5 + 0.5;
    const off = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5));
    return off < 0.75 ? { x, y, k: Math.min(1, (0.75 - off) * 4) } : null;
  }

  render(dt, focus) {
    if (!this.scene) return;
    this.clock += dt;
    this.trackMesh.update(this.clock);
    this.effects.update(dt, focus);
    this.space.update(this.clock, focus);
    this.decor.update(this.clock);
    const d = this.theme.sunDir;
    this.sun.position.set(focus.x + d[0] * 90, focus.y + d[1] * 90, focus.z + d[2] * 90);
    this.sun.target.position.copy(focus);
    for (const o of this.others.values()) o.time.value = this.clock;
    const q = QUALITY[this.level];
    this.effects.fx.mat.uniforms.scale.value = this.renderer.domElement.height / 2 / Math.tan(this.camera.fov * Math.PI / 360);
    if (q.mirror && this.mirror && this.player && (this.mirrorFrame = (this.mirrorFrame || 0) + 1) % 2 === 0) {
      this.player.root.visible = false;
      this.mirrorCam.position.copy(focus).y += 0.6;
      this.mirrorCam.update(this.renderer, this.scene);
      this.player.root.visible = true;
    }
    this.flash *= Math.exp(-dt * 5);
    this.post.final.uniforms.flash.value = this.flash;
    if (q.post) this.post.render(this.scene, this.camera, { speed: this.speedBlur, sun: this.sunOnScreen(), rays: q.rays, time: this.clock });
    else this.renderer.render(this.scene, this.camera);
  }
}
const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3();
