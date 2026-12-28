// Leben an der Strecke: Kurvenpfeile, Werbetafeln, Tribüne mit Zuschauern, Fahnen.
import * as THREE from '../../vendor/three.module.min.js';
import { canvasTexture } from './trackmesh.js';

const Y = new THREE.Vector3(0, 1, 0);
const SIGNS = [['TURBOKANTE', '#35f2ff'], ['DRIFT-KAFFEE', '#ffb45a'], ['FEIERABEND GP', '#ff5ac8'], ['KANTENGAS', '#5affc0'], ['BÜRO-BOXENSTOPP', '#b08cff']];

export function buildDecor(track, theme) {
  const group = new THREE.Group();
  const s = track.main.samples, m = s.length;
  const all = [track.main, ...track.extras].flatMap(p => p.samples);
  const free = (p, margin, skipNear) => !all.some(o => (skipNear === undefined || Math.abs(o.dist - skipNear) > 25) && Math.abs(o.p.y - p.y) < 6 && Math.hypot(o.p.x - p.x, o.p.z - p.z) < o.w / 2 + margin);
  const hasWall = (x, side) => x.wall === 'both' || x.wall === (side < 0 ? 'left' : 'right');
  const beside = (x, side, off, up = 0) => x.p.clone().addScaledVector(x.r, side * (x.w / 2 + off)).addScaledVector(Y, up);
  const facing = (o, from) => { o.rotation.y = Math.atan2(-from.x, -from.z); };

  // ---- Pfeiltafeln an der Außenseite scharfer Kurven (auch als Bremshinweis) ----
  const arrow = dir => canvasTexture(128, 128, g => {
    g.fillStyle = '#17182b'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#ffd23d';
    g.translate(64, 64); g.scale(dir, 1);
    g.beginPath(); g.moveTo(-40, -48); g.lineTo(2, -48); g.lineTo(46, 0); g.lineTo(2, 48); g.lineTo(-40, 48); g.lineTo(4, 0); g.fill();
  }, false);
  const boards = { 1: [], [-1]: [] };
  let lastDist = -100;
  for (let i = 6; i < m - 6; i++) {
    const a = s[i - 5].t, b = s[i + 5].t, len = s[i + 5].dist - s[i - 5].dist;
    const turn = a.z * b.x - a.x * b.z; // >0: Linkskurve
    if (Math.abs(Math.asin(Math.max(-1, Math.min(1, turn)))) / len < 1 / 80 || s[i].dist - lastDist < 9 || s[i].gap) continue;
    const side = turn > 0 ? 1 : -1; // außen: bei Linkskurve rechts
    if (!hasWall(s[i], side)) continue;
    lastDist = s[i].dist;
    boards[side].push({ pos: beside(s[i], side, 0.5, 1.9), t: s[i].t, side });
  }
  const plane = new THREE.PlaneGeometry(1.7, 1.5);
  for (const side of [1, -1]) {
    const list = boards[side];
    if (!list.length) continue;
    // Pfeil zeigt in Kurvenrichtung (Außenseite rechts → Kurve links)
    const inst = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ map: arrow(side > 0 ? -1 : 1), side: THREE.DoubleSide }), list.length);
    const d = new THREE.Object3D();
    list.forEach((b, i) => {
      d.position.copy(b.pos);
      // schräg zum Fahrer gedreht, damit man sie früh sieht
      const look = b.t.clone().applyAxisAngle(Y, b.side * 0.75);
      d.rotation.set(0, Math.atan2(-look.x, -look.z), 0); d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    });
    group.add(inst);
  }

  // ---- Werbe-Hologramme mit Fantasienamen ----
  const post = new THREE.MeshStandardMaterial({ color: 0x2a2746, roughness: 0.3, metalness: 0.85 });
  const holograms = [];
  let count = 0, last = -200;
  for (let i = 12; i < m && count < 10; i += 4) {
    const x = s[i];
    if (x.dist - last < 100 || x.gap) continue;
    const side = count % 2 ? 1 : -1;
    const p = beside(x, side, 5);
    if (!hasWall(x, side) || !free(p, 3.5, x.dist)) continue;
    const [text, color] = SIGNS[count % SIGNS.length];
    const tex = canvasTexture(512, 128, g => {
      g.fillStyle = 'rgba(10,6,40,.72)'; g.fillRect(0, 0, 512, 128);
      g.fillStyle = color; g.fillRect(0, 0, 512, 6); g.fillRect(0, 122, 512, 6); g.fillRect(12, 24, 8, 80); g.fillRect(492, 24, 8, 80);
      g.shadowColor = color; g.shadowBlur = 16;
      g.font = 'italic 900 54px Orbitron, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, 256, 68, 440);
      for (let y = 0; y < 128; y += 4) g.clearRect(0, y, 512, 1);
    }, false);
    const sign = new THREE.Group();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.5), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.25, 1.25, 1.25), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    face.position.y = 3.6;
    const emitter = new THREE.Mesh(new THREE.BoxGeometry(8, 0.3, 0.7), post); emitter.position.y = 1.9;
    sign.add(face, emitter);
    sign.position.copy(p);
    // zur Strecke gedreht, leicht dem Fahrer entgegen
    facing(sign, x.r.clone().multiplyScalar(side).addScaledVector(x.t, 0.8));
    group.add(sign);
    holograms.push({ face, phase: count });
    count++; last = x.dist;
  }

  // ---- Tribüne an der Startgeraden ----
  if (track.terrain) {
    for (const side of [-1, 1]) {
      const spots = [s[2], s[6 % m], s[12 % m]].map(x => beside(x, side, 9));
      if (!spots.every(p => free(p, 6, 0))) continue;
      const base = s[7 % m];
      const stand = new THREE.Group();
      const step = new THREE.MeshStandardMaterial({ color: 0x3a3566, roughness: 0.35, metalness: 0.7 }), roof = new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.accent).multiplyScalar(1.4) });
      const box = (w, h, d, mat, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; stand.add(b); };
      for (let k = 0; k < 5; k++) { box(26, 0.7 * (k + 1), 1.3, step, 0, 0.35 * (k + 1), -k * 1.3); box(26, 0.06, 0.06, roof, 0, 0.7 * (k + 1), -k * 1.3 + 0.66); }
      for (const x of [-12.5, 12.5]) box(0.3, 7.5, 0.3, post, x, 3.75, -5.8);
      box(27, 0.25, 7.5, roof, 0, 7.6, -3);
      const fans = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.24, 0.45, 2, 6), new THREE.MeshBasicMaterial(), 150);
      const d = new THREE.Object3D(), c = new THREE.Color();
      for (let i = 0; i < 150; i++) {
        const row = i % 5;
        d.position.set(-12.4 + (Math.floor(i / 5) * 0.84) + ((i * 7) % 5) * 0.07, 0.7 * (row + 1) + 0.45, -row * 1.3); d.updateMatrix();
        fans.setMatrixAt(i, d.matrix);
        fans.setColorAt(i, c.setHSL((i * 0.618) % 1, 0.8, 0.55));
      }
      stand.add(fans);
      stand.position.copy(beside(base, side, 8.5)).y = 0;
      facing(stand, base.r.clone().multiplyScalar(side));
      group.add(stand);
      break;
    }
  }

  // ---- Leuchtfahnen ----
  const cloth = new THREE.PlaneGeometry(2.2, 0.9, 8, 1).translate(1.1, 0, 0);
  const flags = [];
  for (let k = 0; k < 8; k++) {
    const x = s[(3 + k * 5) % m];
    for (const side of [-1, 1]) {
      if (!hasWall(x, side)) continue;
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.5, 5), post); pole.position.y = 2.25;
      const flag = new THREE.Mesh(cloth, new THREE.MeshBasicMaterial({ color: new THREE.Color(side < 0 ? theme.edgeL : theme.edgeR), transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
      flag.position.y = 3.9;
      g.add(pole, flag);
      g.position.copy(beside(x, side, 0.55, 0.9));
      g.rotation.y = Math.atan2(x.t.x, x.t.z) + Math.PI / 2;
      group.add(g);
      flags.push({ flag, phase: k + side });
    }
  }
  return {
    group,
    update(t) {
      for (const f of flags) f.flag.rotation.y = Math.sin(t * 3 + f.phase) * 0.28;
      for (const h of holograms) h.face.material.opacity = 0.9 + 0.1 * Math.sin(t * 9 + h.phase * 5) * Math.sin(t * 1.3 + h.phase);
    },
  };
}
