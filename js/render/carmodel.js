import * as THREE from '../../vendor/three.module.min.js';

export const CAR_COLORS = ['#ff5a36', '#ffc43d', '#2fd47a', '#27c4e8', '#4a6cff', '#a55cff', '#ff4fa3', '#f2f2f2', '#2b2e3b'];

// Seitenprofil (z = vorne, y = oben) zu einem Körper mit Breite "w" extrudieren
function profile(points, w, bevel = 0.09) {
  const s = new THREE.Shape();
  points.forEach(([z, y], i) => i ? s.lineTo(z, y) : s.moveTo(z, y));
  const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelSize: bevel * 0.8, bevelThickness: bevel, bevelSegments: 4, curveSegments: 6 });
  g.rotateY(-Math.PI / 2);
  g.translate(w / 2 - bevel, 0, 0);
  return g;
}

let glowTex;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c); glowTex.userData.shared = true;
  return glowTex;
}

// Geister sind Hologramme: helle Ränder, wandernde Linien
function hologram(color, time) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.15).multiplyScalar(1.1), transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
  m.onBeforeCompile = sh => {
    sh.uniforms.time = time;
    sh.vertexShader = 'varying vec3 hn, hv, hw;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nhn = normalize(normalMatrix*normal); hv = -mvPosition.xyz; hw = (modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = 'uniform float time; varying vec3 hn, hv, hw;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      float rim = pow(1.0 - abs(dot(normalize(hn), normalize(hv))), 1.6);
      gl_FragColor.rgb *= 0.04 + rim*1.1 + 0.18*step(0.6, fract(hw.y*7.0 - time*2.0));`);
  };
  return m;
}

export function makeCar(color = '#ff5a36', { ghost = false, stripe = 1 } = {}) {
  const root = new THREE.Group(), chassis = new THREE.Group();
  root.add(chassis);
  const materials = [], time = { value: 0 };
  let holo;
  const mat = (c, extra = {}) => {
    if (ghost) { if (!holo) { holo = hologram(color, time); materials.push(holo); } return holo; }
    return new THREE.MeshStandardMaterial({ color: c, roughness: 0.28, metalness: 0.6, envMapIntensity: 1.6, ...extra });
  };
  const neonColor = new THREE.Color(color === '#2b2e3b' ? '#6dfcff' : color).lerp(new THREE.Color(0xffffff), 0.3);
  const neon = (k = 2.2) => ghost ? mat() : new THREE.MeshBasicMaterial({ color: neonColor.clone().multiplyScalar(k) });
  const paint = ghost ? mat() : new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.8, emissive: color, emissiveIntensity: 0.1 });
  const dark = mat('#15162a', { roughness: 0.4, metalness: 0.7 }), glass = mat('#10243c', { roughness: 0.04, metalness: 0.95, envMapIntensity: 2.6 });
  const trim = mat(color === '#f2f2f2' ? '#2b2e3b' : '#eef0ff', { roughness: 0.25, metalness: 0.5 });
  const add = (geo, m, x = 0, y = 0, z = 0, parent = chassis) => {
    const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = !ghost; parent.add(mesh); return mesh;
  };
  const box = (w, h, d, m, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, parent);

  // Rumpf: "Kometenpfeil" mit freistehenden Rädern
  add(profile([[2.3, -0.2], [2.26, -0.1], [1.5, 0.08], [0.9, 0.21], [0.2, 0.28], [-0.7, 0.36], [-1.65, 0.32], [-1.85, 0.05], [-1.75, -0.22], [-1.2, -0.3], [1.7, -0.3]], 0.9), paint);
  for (const x of [-0.6, 0.6]) add(profile([[1.0, -0.26], [0.55, 0.06], [-0.1, 0.16], [-1.25, 0.12], [-1.55, -0.06], [-1.45, -0.28]], 0.5, 0.11), paint, x);
  add(profile([[0.75, 0.2], [0.35, 0.52], [-0.1, 0.66], [-0.6, 0.62], [-1.25, 0.32]], 0.6, 0.14), glass);  // Kanzel
  add(profile([[-0.5, 0.6], [-0.9, 0.76], [-1.8, 0.62], [-1.3, 0.3]], 0.11, 0.03), trim);                  // Finne
  box(2.05, 0.055, 0.42, dark, 0, 0.6, -1.78);                                                             // Heckflügel
  box(2.05, 0.02, 0.07, neon(), 0, 0.635, -1.96);
  for (const x of [-1.02, 1.02]) { box(0.07, 0.46, 0.6, paint, x, 0.48, -1.76); box(0.02, 0.05, 0.5, neon(), x * 1.04, 0.66, -1.76); }
  for (const x of [-0.3, 0.3]) box(0.07, 0.34, 0.12, dark, x, 0.42, -1.68);
  box(2.0, 0.05, 0.42, dark, 0, -0.29, 2.1);                                                               // Frontflügel
  box(2.0, 0.025, 0.06, neon(), 0, -0.27, 2.32);
  for (const x of [-0.99, 0.99]) box(0.06, 0.2, 0.5, trim, x, -0.2, 2.1);
  for (const x of [-0.87, 0.87]) box(0.015, 0.035, 1.9, neon(), x, -0.12, -0.28);                          // Leuchtleisten
  box(1.3, 0.08, 1.2, dark, 0, -0.27, -1.0);
  if (stripe === 1) box(0.2, 0.02, 1.2, trim, 0, 0.19, 1.3).rotation.x = 0.2;
  if (stripe === 2) for (const x of [-0.22, 0.22]) box(0.1, 0.02, 1.2, trim, x, 0.19, 1.3).rotation.x = 0.2;
  if (stripe === 3) for (const x of [-0.855, 0.855]) box(0.02, 0.1, 1.5, trim, x, 0.03, -0.35);
  // Triebwerke
  const flames = [], tails = [];
  for (const x of [-0.34, 0.34]) {
    add(new THREE.CylinderGeometry(0.17, 0.21, 0.34, 16, 1, true).rotateX(Math.PI / 2), dark, x, 0.02, -1.86).material.side = THREE.DoubleSide;
    add(new THREE.TorusGeometry(0.17, 0.028, 8, 20), neon(1.2), x, 0.02, -2.04);
    if (!ghost) {
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.6, 2.6), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      flame.position.set(x, 0.02, -2.02); chassis.add(flame); flames.push(flame);
    }
  }
  for (const x of [-0.72, 0.72]) {
    const t = box(0.26, 0.07, 0.06, ghost ? mat() : new THREE.MeshBasicMaterial({ color: 0xff2244 }), x, 0.06, -1.6);
    tails.push(t);
  }
  if (!ghost) for (const x of [-0.28, 0.28]) box(0.22, 0.035, 0.05, new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 2.2, 2.6) }), x, -0.1, 2.27);

  const wheels = [];
  const tyre = new THREE.LatheGeometry([[0.24, -0.2], [0.34, -0.21], [0.39, -0.15], [0.4, 0], [0.39, 0.15], [0.34, 0.21], [0.24, 0.2]].map(([r, y]) => new THREE.Vector2(r, y)), 24).rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(0.25, 0.25, 0.34, 16).rotateZ(Math.PI / 2);
  const ring = new THREE.TorusGeometry(0.27, 0.022, 8, 32).rotateY(Math.PI / 2);
  const spoke = new THREE.BoxGeometry(0.38, 0.46, 0.055);
  for (const [x, z, front] of [[1.04, 1.35, true], [-1.04, 1.35, true], [1.06, -1.3, false], [-1.06, -1.3, false]]) {
    const pivot = new THREE.Group(), spin = new THREE.Group();
    pivot.position.set(x, -0.18, z); pivot.add(spin); root.add(pivot);
    add(tyre, dark, 0, 0, 0, spin);
    add(rim, dark, 0, 0, 0, spin);
    for (let k = 0; k < 3; k++) add(spoke, trim, 0, 0, 0, spin).rotation.x = k * Math.PI / 3;
    add(ring, neon(2.4), Math.sign(x) * 0.215, 0, 0, spin);
    box(0.55, 0.05, 0.09, dark, x * 0.6, -0.1, z + 0.1); box(0.55, 0.05, 0.09, dark, x * 0.6, -0.2, z - 0.12);
    wheels.push({ pivot, spin, front });
  }

  let underglow;
  if (!ghost) { // Leuchten unter dem Wagen
    underglow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 6).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: glowTexture(), color: neonColor.clone().multiplyScalar(0.9), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    underglow.position.y = -0.5; root.add(underglow);
  } else { // Geister: erst unsichtbar die Tiefe zeichnen, damit keine inneren Teile durchscheinen
    const depth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
    const meshes = [];
    root.traverse(o => o.isMesh && meshes.push(o));
    for (const mesh of meshes) {
      const pre = new THREE.Mesh(mesh.geometry, depth);
      pre.position.copy(mesh.position); pre.rotation.copy(mesh.rotation); pre.scale.copy(mesh.scale); pre.renderOrder = 1; mesh.renderOrder = 2;
      mesh.parent.add(pre);
    }
  }
  return { root, chassis, wheels, materials, time, flames, tails, underglow, color: neonColor };
}

export function nameTag(name, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = 'bold 28px Orbitron, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(250, g.measureText(name).width + 34);
  g.fillStyle = 'rgba(12,8,40,.7)'; g.beginPath(); g.roundRect(128 - w / 2, 8, w, 46, 6); g.fill();
  g.fillStyle = color; g.fillRect(128 - w / 2, 8, 6, 46);
  g.fillStyle = '#fff'; g.fillText(name, 132, 32, 220);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(5, 1.25, 1); s.position.y = 2.1; s.renderOrder = 3;
  return s;
}
