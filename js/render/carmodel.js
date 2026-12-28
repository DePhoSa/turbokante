import * as THREE from '../../vendor/three.module.min.js';

export const CAR_COLORS = ['#ff5a36', '#ffc43d', '#2fd47a', '#27c4e8', '#4a6cff', '#a55cff', '#ff4fa3', '#f2f2f2', '#2b2e3b'];

// Seitenprofil (z = vorne, y = oben) zu einem Körper mit Breite "w" extrudieren
function profile(points, w, bevel = 0.06) {
  const s = new THREE.Shape();
  points.forEach(([z, y], i) => i ? s.lineTo(z, y) : s.moveTo(z, y));
  const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 4 });
  g.rotateY(-Math.PI / 2);
  g.translate(w / 2 - bevel, 0, 0);
  return g;
}

export function makeCar(color = '#ff5a36', { ghost = false, stripe = 1 } = {}) {
  const root = new THREE.Group(), chassis = new THREE.Group();
  root.add(chassis);
  const materials = [];
  const mat = (c, extra = {}) => {
    if (!ghost) return new THREE.MeshStandardMaterial({ color: c, roughness: 0.32, metalness: 0.35, envMapIntensity: 1.2, flatShading: true, ...extra });
    const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.45, depthWrite: false });
    materials.push(m);
    return m;
  };
  const paint = mat(color), dark = mat('#20222c', { roughness: 0.75, metalness: 0.1 }), glass = mat('#8fd6ff', { roughness: 0.08, metalness: 0.7 }), trim = mat(color === '#f2f2f2' ? '#2b2e3b' : '#f2f2f2');
  const add = (geo, m, x = 0, y = 0, z = 0, parent = chassis) => {
    const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = !ghost; parent.add(mesh); return mesh;
  };
  // Rumpf: keilförmiger "Pfeil" mit freistehenden Rädern
  add(profile([[2.15, -0.22], [2.2, -0.08], [0.9, 0.2], [-0.2, 0.3], [-1.65, 0.34], [-1.8, -0.2], [-1.2, -0.3], [1.6, -0.3]], 0.95), paint);
  add(profile([[0.85, -0.28], [0.55, 0.08], [-1.2, 0.14], [-1.45, -0.28]], 1.75), paint);         // Seitenkästen
  add(profile([[0.62, 0.2], [0.05, 0.62], [-0.55, 0.64], [-1.25, 0.3]], 0.66), glass);             // Kanzel
  add(profile([[-0.5, 0.62], [-0.75, 0.72], [-1.7, 0.36], [-1.2, 0.3]], 0.16), trim);              // Finne
  add(new THREE.BoxGeometry(1.95, 0.08, 0.5), dark, 0, 0.55, -1.72);                               // Heckflügel
  for (const x of [-0.9, 0.9]) add(new THREE.BoxGeometry(0.08, 0.42, 0.56), paint, x, 0.45, -1.72);
  add(new THREE.BoxGeometry(0.1, 0.34, 0.1), dark, 0, 0.36, -1.66);
  add(new THREE.BoxGeometry(1.9, 0.07, 0.36), dark, 0, -0.27, 2.05);                               // Frontflügel
  for (const x of [-0.93, 0.93]) add(new THREE.BoxGeometry(0.07, 0.2, 0.46), trim, x, -0.2, 2.05);
  if (stripe === 1) add(new THREE.BoxGeometry(0.22, 0.02, 1.4), trim, 0, 0.2, 1.3).rotation.x = 0.23;
  if (stripe === 2) for (const x of [-0.24, 0.24]) add(new THREE.BoxGeometry(0.12, 0.02, 1.4), trim, x, 0.2, 1.3).rotation.x = 0.23;
  if (stripe === 3) for (const x of [-0.89, 0.89]) add(new THREE.BoxGeometry(0.02, 0.12, 1.6), trim, x, -0.08, -0.3);
  for (const x of [-0.25, 0.25]) add(new THREE.BoxGeometry(0.2, 0.12, 0.08), ghost ? dark : new THREE.MeshBasicMaterial({ color: 0xff3344 }), x, 0.1, -1.82);

  const wheels = [];
  const tyre = new THREE.CylinderGeometry(0.38, 0.38, 0.4, 14); tyre.rotateZ(Math.PI / 2);
  const hub = new THREE.BoxGeometry(0.42, 0.42, 0.12);
  for (const [x, z, front] of [[1.02, 1.35, true], [-1.02, 1.35, true], [1.04, -1.3, false], [-1.04, -1.3, false]]) {
    const pivot = new THREE.Group(), spin = new THREE.Group();
    pivot.position.set(x, -0.18, z); pivot.add(spin); root.add(pivot);
    add(tyre, dark, 0, 0, 0, spin);
    add(hub, trim, 0, 0, 0, spin);
    add(new THREE.BoxGeometry(0.5, 0.08, 0.1), dark, x * 0.62, -0.14, z);
    wheels.push({ pivot, spin, front });
  }
  // Geister: erst unsichtbar die Tiefe zeichnen, damit keine inneren Teile durchscheinen
  if (ghost) {
    const depth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
    const meshes = [];
    root.traverse(o => o.isMesh && meshes.push(o));
    for (const mesh of meshes) {
      const pre = new THREE.Mesh(mesh.geometry, depth);
      pre.position.copy(mesh.position); pre.rotation.copy(mesh.rotation); pre.scale.copy(mesh.scale); pre.renderOrder = 1; mesh.renderOrder = 2;
      mesh.parent.add(pre);
    }
  }
  return { root, chassis, wheels, materials };
}

export function nameTag(name, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = 'bold 30px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(250, g.measureText(name).width + 34);
  g.fillStyle = 'rgba(14,16,28,.65)'; g.beginPath(); g.roundRect(128 - w / 2, 8, w, 46, 12); g.fill();
  g.fillStyle = color; g.fillRect(128 - w / 2 + 8, 24, 8, 14);
  g.fillStyle = '#fff'; g.fillText(name, 134, 32, 220);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(5, 1.25, 1); s.position.y = 2.1; s.renderOrder = 3;
  return s;
}
