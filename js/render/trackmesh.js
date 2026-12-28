import * as THREE from '../../vendor/three.module.min.js';
import { solidCorners } from '../track/builder.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Sammelt Vierecke mit Farbe und baut daraus ein Netz
class Quads {
  constructor() { this.pos = []; this.col = []; this.uv = []; this.nor = []; }
  add(a, b, c, d, color, uv, n) {
    const push = (p, u, nn) => {
      this.pos.push(p.x, p.y, p.z); this.col.push(color.r, color.g, color.b);
      this.uv.push(u[0], u[1]); this.nor.push(nn.x, nn.y, nn.z);
    };
    const flat = n || new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize();
    const n4 = Array.isArray(flat) ? flat : [flat, flat, flat, flat];
    const t = uv || [[0, 0], [1, 0], [1, 1], [0, 1]];
    push(a, t[0], n4[0]); push(b, t[1], n4[1]); push(c, t[2], n4[2]);
    push(a, t[0], n4[0]); push(c, t[2], n4[2]); push(d, t[3], n4[3]);
  }
  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    return new THREE.Mesh(g, material);
  }
}

export function canvasTexture(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

const noise = (g, w, h, n, alpha) => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    g.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${alpha * rnd()})` : `rgba(0,0,0,${alpha * rnd()})`;
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3);
  }
};

function surfaceTexture(kind) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = kind === 'road' ? '#c4c4c4' : '#fff'; g.fillRect(0, 0, w, h);
    if (kind === 'road') {
      noise(g, w, h, 2600, 0.16);
      for (const x of [62, 100, 140, 178]) { const gr = g.createLinearGradient(x, 0, x + 22, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x, 0, 22, h); }
      g.fillStyle = '#fff'; g.fillRect(8, 0, 7, h); g.fillRect(w - 15, 0, 7, h);
      g.fillStyle = '#fff'; g.fillRect(w / 2 - 2, 20, 4, h / 2 - 20);
    } else if (kind === 'dirt') {
      noise(g, w, h, 3200, 0.3);
      g.fillStyle = 'rgba(0,0,0,.12)';
      for (const x of [70, 96, 160, 186]) g.fillRect(x, 0, 12, h);
    } else if (kind === 'ice') {
      noise(g, w, h, 600, 0.1);
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.5;
      for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo((i * 67) % w, (i * 41) % h); g.lineTo((i * 67) % w + 40, (i * 41) % h + 16); g.stroke(); }
    } else if (kind === 'pad') {
      g.fillStyle = '#241a3a'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      for (let y = 0; y < h; y += 64) { g.beginPath(); g.moveTo(20, y); g.lineTo(w / 2, y + 40); g.lineTo(w - 20, y); g.lineTo(w - 20, y + 20); g.lineTo(w / 2, y + 60); g.lineTo(20, y + 20); g.fill(); }
    } else noise(g, w, h, 2000, 0.14);
  });
}

// Körnung der Fahrbahn als Oberflächenrelief
function grainNormals() {
  const N = 256, data = new Uint8Array(N * N * 4);
  let seed = 5;
  const h = Float32Array.from({ length: N * N }, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = (i, j) => h[((j + N) % N) * N + ((i + N) % N)];
    data.set([128 + (at(x - 1, y) - at(x + 1, y)) * 90, 128 + (at(x, y - 1) - at(x, y + 1)) * 90, 255, 255], (y * N + x) * 4);
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.repeat.set(3, 3);
  t.needsUpdate = true;
  return t;
}

export function buildTrackMesh(track, theme) {
  const group = new THREE.Group();
  const roads = {}, walls = new Quads(), curbs = new Quads(), body = new Quads(), pads = { boost: new Quads(), turbo: new Quads() };
  const C = h => new THREE.Color(h);
  const roadColor = { road: C(theme.road).multiplyScalar(1.7), dirt: C(theme.dirt || 0x8f6a48), ice: C(theme.ice || 0xa8dcf0), snow: C(theme.snow || 0xd5e0ec), grass: C(theme.ground), sand: C(theme.ground), boost: C(0x3df0ff), turbo: C(0xffb400) };
  const wallA = C(theme.wallA), wallB = C(theme.wallB), under = C(theme.road).multiplyScalar(0.55), side = C(theme.wallA).multiplyScalar(0.55);
  const paths = [track.main, ...track.extras];
  const all = paths.flatMap(p => p.samples);

  for (const path of paths) {
    const s = path.samples, m = s.length, count = path.closed ? m : m - 1;
    for (let i = 0; i < count; i++) {
      const a = s[i], b = s[(i + 1) % m];
      if (a.gap) continue;
      const v0 = a.dist / 16, v1 = (a.dist + a.p.distanceTo(b.p)) / 16;
      const isPad = a.surface === 'boost' || a.surface === 'turbo';
      if (isPad) pads[a.surface].add(a.left, a.right, b.right, b.left, roadColor[a.surface], [[0, v0 * 2], [1, v0 * 2], [1, v1 * 2], [0, v1 * 2]], [a.n, a.n, b.n, b.n]);
      else {
        const kind = a.surface;
        (roads[kind] ||= new Quads()).add(a.left, a.right, b.right, b.left, roadColor[kind], [[0, v0], [1, v0], [1, v1], [0, v1]], [a.n, a.n, b.n, b.n]);
      }
      // Randsteine an beiden Seiten
      if (a.surface === 'road' || a.surface === 'boost' || a.surface === 'turbo') {
        const c = Math.floor(a.dist / 3) % 2 ? wallA : wallB;
        for (const [p, q, sign] of [[a.left, b.left, 1], [a.right, b.right, -1]]) {
          const p0 = p.clone().addScaledVector(a.n, 0.025), q0 = q.clone().addScaledVector(b.n, 0.025);
          const p1 = p0.clone().addScaledVector(a.r, sign * 0.85), q1 = q0.clone().addScaledVector(b.r, sign * 0.85);
          sign > 0 ? curbs.add(p0, p1, q1, q0, c, null, [a.n, a.n, b.n, b.n]) : curbs.add(p1, p0, q0, q1, c, null, [a.n, a.n, b.n, b.n]);
        }
      }
      // Unterbau
      const la = a.left.clone().addScaledVector(a.n, -0.9), lb = b.left.clone().addScaledVector(b.n, -0.9);
      const ra = a.right.clone().addScaledVector(a.n, -0.9), rb = b.right.clone().addScaledVector(b.n, -0.9);
      body.add(a.left, b.left, lb, la, side);
      body.add(b.right, a.right, ra, rb, side);
      body.add(la, lb, rb, ra, under);
      // Sprungkanten hervorheben
      const prevGap = s[(i - 1 + m) % m].gap, nextGap = s[(i + 1) % m].gap;
      if (nextGap) body.add(rb, b.right, b.left, lb, C(theme.accent));
      if (prevGap) body.add(ra, la, a.left, a.right, C(theme.accent));
      // Banden
      const color = Math.floor(a.dist / 6) % 2 ? wallA : wallB;
      for (const [edge, p, q, sign] of [['left', a.left, b.left, -1], ['right', a.right, b.right, 1]]) {
        if (a.wall !== 'both' && a.wall !== edge) {
          const c = Math.floor(a.dist / 3) % 2 ? wallA : wallB; // Randstein ohne Bande
          const pi = p.clone().addScaledVector(a.r, -sign * 0.7).addScaledVector(a.n, 0.03), qi = q.clone().addScaledVector(b.r, -sign * 0.7).addScaledVector(b.n, 0.03);
          const pe = p.clone().addScaledVector(a.n, 0.03), qe = q.clone().addScaledVector(b.n, 0.03);
          sign < 0 ? walls.add(pe, pi, qi, qe, c, null, a.n) : walls.add(pi, pe, qe, qi, c, null, a.n);
          continue;
        }
        const p1 = p.clone().addScaledVector(a.n, 1.1), q1 = q.clone().addScaledVector(b.n, 1.1);
        const po = p1.clone().addScaledVector(a.r, sign * 0.35), qo = q1.clone().addScaledVector(b.r, sign * 0.35);
        const pb = p.clone().addScaledVector(a.r, sign * 0.35).addScaledVector(a.n, -0.9), qb = q.clone().addScaledVector(b.r, sign * 0.35).addScaledVector(b.n, -0.9);
        if (sign < 0) { walls.add(p, q, q1, p1, color); walls.add(p1, q1, qo, po, color); walls.add(po, qo, qb, pb, color); }
        else { walls.add(q, p, p1, q1, color); walls.add(q1, p1, po, qo, color); walls.add(qo, po, pb, qb, color); }
      }
    }
  }

  const lam = opts => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.78, ...opts });
  const grain = grainNormals();
  if (curbs.pos.length) { const mesh = curbs.mesh(lam({ roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -1 })); mesh.receiveShadow = true; group.add(mesh); }
  for (const [kind, q] of Object.entries(roads)) {
    const asphalt = kind === 'road' || kind === 'dirt';
    const mesh = q.mesh(lam({ map: surfaceTexture(kind), ...(asphalt ? { normalMap: grain, normalScale: new THREE.Vector2(0.5, 0.5), roughness: kind === 'road' ? 0.62 : 0.95 } : {}), ...(kind === 'ice' ? { roughness: 0.12, metalness: 0.35 } : {}) }));
    mesh.receiveShadow = true; group.add(mesh);
  }
  const padTex = surfaceTexture('pad');
  for (const q of Object.values(pads)) if (q.pos.length) group.add(q.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, map: padTex, side: THREE.DoubleSide })));
  const wm = walls.mesh(theme.glow ? lam({ emissive: 0x221133 }) : lam()); wm.receiveShadow = true; group.add(wm);
  const bm = body.mesh(lam()); bm.castShadow = true; group.add(bm);

  if (theme.glow) { // Neonkante auf den Banden
    const pts = [];
    for (const path of paths) for (let i = 0; i < path.samples.length - 1; i++) {
      const a = path.samples[i], b = path.samples[i + 1];
      if (a.gap) continue;
      for (const [edge, p, q] of [['left', a.left, b.left], ['right', a.right, b.right]]) {
        const h = a.wall === 'both' || a.wall === edge ? 1.16 : 0.1;
        pts.push(p.x, p.y + h, p.z, q.x, q.y + h, q.z);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: theme.accent })));
  }

  if (!track.closed) for (const end of [track.main.samples[0], track.main.samples[track.main.samples.length - 1]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(end.w + 0.7, 2.4, 0.5), new THREE.MeshLambertMaterial({ color: theme.wallB }));
    wall.position.copy(end.p).y += 1.2; wall.rotation.y = Math.atan2(end.t.x, end.t.z); group.add(wall);
  }

  // Pfeiler unter hohen Abschnitten
  const pillars = [];
  let lastD = 0;
  for (const s of track.main.samples) {
    if (s.gap || s.p.y < 2.6 || s.dist - lastD < 22) continue;
    if (all.some(o => o.p.y < s.p.y - 3 && Math.hypot(o.p.x - s.p.x, o.p.z - s.p.z) < o.w / 2 + 2)) continue;
    lastD = s.dist; pillars.push(s);
  }
  if (pillars.length) {
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 1, 2.2), new THREE.MeshLambertMaterial({ color: C(theme.wallA).multiplyScalar(0.65) }), pillars.length);
    const d = new THREE.Object3D();
    pillars.forEach((s, i) => {
      const h = s.p.y - 0.8 + (track.collider.ground ? 0 : 12);
      d.position.set(s.p.x, s.p.y - 0.9 - h / 2, s.p.z); d.scale.set(1, h, 1); d.rotation.y = Math.atan2(s.t.x, s.t.z); d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    });
    inst.castShadow = true; group.add(inst);
  }

  // Feste Hindernisse und Rampen
  for (const def of track.def.solids || []) {
    const k = solidCorners(def), q = new Quads(), c = C(theme.accent), d = c.clone().multiplyScalar(0.7);
    q.add(k.e, k.h, k.g, k.f, c); q.add(k.a, k.e, k.f, k.b, d); q.add(k.c, k.g, k.h, k.d, d); q.add(k.a, k.d, k.h, k.e, d); q.add(k.b, k.f, k.g, k.c, d);
    group.add(q.mesh(lam()));
  }

  // Tore: Checkpoints (Akzentfarbe) und Start/Ziel (kariert)
  const checker = canvasTexture(256, 32, (g) => {
    for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#14141c' : '#fff'; g.fillRect(x * 16, y * 16, 16, 16); }
  });
  const gates = [];
  const arch = (gt, finish) => {
    const g = new THREE.Group(), w = gt.sample.w / 2 + 0.6;
    const mat = new THREE.MeshLambertMaterial({ color: 0x2a2d3a });
    const glow = new THREE.MeshBasicMaterial(finish ? { map: checker } : { color: theme.accent });
    for (const x of [-w, w]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7, 0.6), mat); post.position.set(x, 3.2, 0); post.castShadow = true; g.add(post); }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 2 + 0.6, finish ? 1.6 : 0.7, 0.5), glow); bar.position.y = 6.7; g.add(bar);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(gt.sample.w, finish ? 2.2 : 0.8), new THREE.MeshBasicMaterial({ ...(finish ? { map: checker } : { color: theme.accent }), transparent: true, opacity: 0.85 }));
    line.rotation.x = -Math.PI / 2; line.position.y = 0.06; g.add(line);
    g.position.copy(gt.p);
    g.rotation.y = Math.atan2(gt.f.x, gt.f.z);
    group.add(g);
    return { group: g, glow };
  };
  track.checkpoints.forEach(c => gates.push(arch(c, false)));
  arch(track.finish, true);

  // Bewegliche Teile
  const movers = track.collider.movers.map(m => {
    const [x, y, z] = m.def.size;
    const stripes = canvasTexture(64, 64, (g) => {
      g.fillStyle = '#ffd23d'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#1b1b26';
      for (let i = -64; i < 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 80, 64); g.lineTo(i + 64, 64); g.fill(); }
    });
    stripes.repeat.set(Math.max(1, Math.round(Math.max(x, z) / 2)), 1);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), new THREE.MeshLambertMaterial({ map: stripes, emissive: 0x332200 }));
    mesh.castShadow = true; group.add(mesh);
    return { mover: m, mesh };
  });

  return { group, gates, update() { for (const { mover, mesh } of movers) { mesh.position.copy(mover.pos); mesh.quaternion.copy(mover.quat); } } };
}
