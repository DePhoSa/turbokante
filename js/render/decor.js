// Leben an der Strecke: Kurvenpfeile, Werbetafeln, Tribüne mit Zuschauern, Fahnen.
import * as THREE from '../../vendor/three.module.min.js';
import { canvasTexture } from './trackmesh.js';

const Y = new THREE.Vector3(0, 1, 0);
const SIGNS = [['TURBOKANTE', '#14152a', '#ffc43d'], ['DRIFT-KAFFEE', '#fff4e0', '#7a3b1d'], ['FEIERABEND GP', '#e8503e', '#ffffff'], ['KANTENGAS', '#0f6b66', '#eafffb'], ['BÜRO-BOXENSTOPP', '#3a2a7a', '#ffffff']];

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

  // ---- Werbetafeln mit Fantasienamen ----
  const post = new THREE.MeshStandardMaterial({ color: 0x3a3d4c, roughness: 0.6 });
  let count = 0, last = -200;
  for (let i = 12; i < m && count < 12; i += 4) {
    const x = s[i];
    if (x.dist - last < 90 || x.gap) continue;
    const side = count % 2 ? 1 : -1;
    const p = beside(x, side, 4.5);
    if (!hasWall(x, side) || !free(p, 3.5, x.dist) || (!track.terrain && p.y > 30)) continue;
    const [text, bg, fg] = SIGNS[count % SIGNS.length];
    const tex = canvasTexture(512, 128, g => {
      g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
      g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(10, 10, 492, 108);
      g.fillStyle = fg; g.font = 'italic 900 58px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, 256, 68, 460);
    }, false);
    const sign = new THREE.Group();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.5), new THREE.MeshBasicMaterial({ map: tex, color: theme.glow ? 0x6a6a7a : 0xffffff }));
    face.position.set(0, 3.4, 0.16);
    const back = new THREE.Mesh(new THREE.BoxGeometry(10.3, 2.8, 0.28), post);
    back.position.y = 3.4; back.castShadow = true;
    sign.add(back, face);
    const ground = track.terrain ? 0 : -6;
    for (const px of [-4, 4]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, p.y - ground + 2.2, 0.3), post); leg.position.set(px, (ground - p.y + 2.2) / 2, 0); sign.add(leg); }
    sign.position.copy(p);
    // zur Strecke gedreht, leicht dem Fahrer entgegen
    facing(sign, x.r.clone().multiplyScalar(side).addScaledVector(x.t, 0.8));
    group.add(sign);
    count++; last = x.dist;
  }

  // ---- Tribüne an der Startgeraden ----
  if (track.terrain) {
    for (const side of [-1, 1]) {
      const spots = [s[2], s[6 % m], s[12 % m]].map(x => beside(x, side, 9));
      if (!spots.every(p => free(p, 6, 0))) continue;
      const base = s[7 % m];
      const stand = new THREE.Group();
      const step = new THREE.MeshStandardMaterial({ color: 0xd8d8e4, roughness: 0.8 }), roof = new THREE.MeshStandardMaterial({ color: theme.wallB, roughness: 0.5 });
      const box = (w, h, d, mat, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; stand.add(b); };
      for (let k = 0; k < 5; k++) box(26, 0.7 * (k + 1), 1.3, step, 0, 0.35 * (k + 1), -k * 1.3);
      for (const x of [-12.5, 12.5]) box(0.3, 7.5, 0.3, post, x, 3.75, -5.8);
      box(27, 0.25, 7.5, roof, 0, 7.6, -3);
      const fans = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.24, 0.45, 2, 6), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 150);
      const d = new THREE.Object3D(), c = new THREE.Color();
      for (let i = 0; i < 150; i++) {
        const row = i % 5;
        d.position.set(-12.4 + (Math.floor(i / 5) * 0.84) + ((i * 7) % 5) * 0.07, 0.7 * (row + 1) + 0.45, -row * 1.3); d.updateMatrix();
        fans.setMatrixAt(i, d.matrix);
        fans.setColorAt(i, c.setHSL((i * 0.618) % 1, 0.65, 0.55));
      }
      stand.add(fans);
      stand.position.copy(beside(base, side, 8.5)).y = 0;
      facing(stand, base.r.clone().multiplyScalar(side));
      group.add(stand);
      break;
    }
  }

  // ---- Fahnen ----
  const cloth = new THREE.PlaneGeometry(2.2, 1.1, 8, 1).translate(1.1, 0, 0);
  const flags = [];
  for (let k = 0; k < 8; k++) {
    const x = s[(3 + k * 5) % m];
    for (const side of [-1, 1]) {
      if (!hasWall(x, side)) continue;
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.5, 5), post); pole.position.y = 2.25;
      const flag = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ color: [theme.accent, theme.wallB, 0xffffff][k % 3], side: THREE.DoubleSide, roughness: 0.7 }));
      flag.position.y = 3.9;
      g.add(pole, flag);
      g.position.copy(beside(x, side, 0.55, 0.9));
      g.rotation.y = Math.atan2(x.t.x, x.t.z) + Math.PI / 2;
      group.add(g);
      flags.push({ flag, phase: k + side });
    }
  }
  return { group, update(t) { for (const f of flags) f.flag.rotation.y = Math.sin(t * 3 + f.phase) * 0.28; } };
}
