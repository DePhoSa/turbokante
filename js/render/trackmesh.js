import * as THREE from '../../vendor/three.module.min.js';
import { solidCorners } from '../track/builder.js';
import { NOISE, OUT } from './glsl.js';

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

// Fahrbahn: Lack mit Spiegelung, darauf im Shader Leuchtlinien und Muster je Belag
function roadMaterial(kind, theme, time, grain) {
  const P = {
    road: { roughness: 0.34, metalness: 0.45, envMapIntensity: 0.9 },
    dirt: { roughness: 0.92, metalness: 0.05 },
    ice: { roughness: 0.07, metalness: 0.6, envMapIntensity: 1.6 },
    snow: { roughness: 0.7, metalness: 0.05 },
    boost: { roughness: 0.3, metalness: 0.4 },
    turbo: { roughness: 0.3, metalness: 0.4 },
  }[kind] || { roughness: 0.9 };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...P, ...(kind === 'road' || kind === 'dirt' ? { normalMap: grain, normalScale: new THREE.Vector2(0.3, 0.3) } : {}) });
  const BODY = {
    road: `float n = noise2(ru*vec2(60.0, 520.0));
      diffuseColor.rgb *= 0.86 + 0.28*n*near + 0.2*noise2(ru*vec2(5.0, 9.0));
      float tr = exp(-pow((ru.x-0.3)*11.0,2.0)) + exp(-pow((ru.x-0.7)*11.0,2.0));
      diffuseColor.rgb *= 1.0 - 0.25*tr;
      float hx = 1.0 - smoothstep(0.0, 0.015 + fwidth(ru.x*7.0)*1.5, hexEdge(vec2(ru.x*7.0, ru.y*7.0)));
      glow += mix(eL, eR, ru.x) * hx * 0.028 * near;
      glow += mix(eL, eR, ru.x) * pow(fract(ru.y*0.5 - time*0.7), 18.0) * 0.22 * smoothstep(0.4, 0.5, abs(ru.x-0.5));
      glow += vec3(0.75,0.8,1.0) * line(0.5, 0.006) * step(fract(ru.y*2.0), 0.45) * 0.5;`,
    dirt: `float g = noise2(ru*vec2(48.0, 400.0)), big = noise2(ru*vec2(6.0, 12.0));
      diffuseColor.rgb *= 0.65 + 0.5*big + 0.4*(g-0.5)*near;
      diffuseColor.rgb *= 1.0 - 0.3*(exp(-pow((ru.x-0.3)*14.0,2.0)) + exp(-pow((ru.x-0.7)*14.0,2.0)));
      glow += vec3(1.0,0.65,0.25) * step(0.965, noise2(ru*vec2(90.0, 700.0))) * near * 1.2;`,
    ice: `float c = noise2(ru*vec2(17.0, 46.0)) - noise2(ru*vec2(33.0, 21.0)+4.0);
      float crack = 1.0 - smoothstep(0.0, 0.03 + fwidth(c), abs(c));
      glow += vec3(0.35,0.85,1.0) * (crack*0.22*near + 0.08 + 0.12*noise2(ru*vec2(3.0, 4.0)));`,
    snow: `diffuseColor.rgb *= 0.88 + 0.22*noise2(ru*vec2(12.0, 40.0));
      glow += vec3(0.8,0.9,1.0) * step(0.975, noise2(ru*vec2(150.0, 900.0))) * near;`,
    boost: `float ch = fract(ru.y*3.0 - abs(ru.x-0.5)*1.4 - time*2.6);
      glow += vec3(0.15,0.9,1.0) * (smoothstep(0.0,0.1,ch)*smoothstep(0.55,0.4,ch)*1.5 + 0.12);`,
    turbo: `float ch = fract(ru.y*3.0 - abs(ru.x-0.5)*1.4 - time*3.6);
      glow += mix(vec3(1.0,0.25,0.05), vec3(1.0,0.75,0.1), ch) * (smoothstep(0.0,0.1,ch)*smoothstep(0.6,0.45,ch)*1.8 + 0.18);`,
  }[kind] || '';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { time, eL: { value: new THREE.Color(theme.edgeL) }, eR: { value: new THREE.Color(theme.edgeR) } });
    sh.vertexShader = 'varying vec2 ru;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nru = uv;');
    sh.fragmentShader = `varying vec2 ru; uniform float time; uniform vec3 eL, eR; ${NOISE}
      float line(float at, float w){ float aa = fwidth(ru.x); return (1.0 - smoothstep(w, w + aa*1.5, abs(ru.x-at))) * clamp(w/(aa*0.6), 0.0, 1.0); }\n` + sh.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float near = 1.0 - smoothstep(25.0, 110.0, length(vViewPosition));
        vec3 glow = vec3(0.0);
        ${BODY}
        glow += eL * line(0.028, 0.008) * 1.5 + eR * line(0.972, 0.008) * 1.5;
        totalEmissiveRadiance += glow;`);
  };
  m.customProgramCacheKey = () => 'road-' + kind;
  return m;
}

// Leuchtende Streifen, die in Fahrtrichtung pulsieren
function neonMaterial(time) {
  return new THREE.ShaderMaterial({
    vertexColors: true, side: THREE.DoubleSide, uniforms: { time },
    vertexShader: 'varying vec3 c; varying vec2 u; varying float d; void main(){ c = color; u = uv; vec4 mv = modelViewMatrix*vec4(position,1.0); d = -mv.z; gl_Position = projectionMatrix*mv; }',
    fragmentShader: `uniform float time; varying vec3 c; varying vec2 u; varying float d;
      void main(){ float p = 1.35 + 1.3*pow(fract(u.x*0.6 - time*0.8), 8.0);
        gl_FragColor = vec4(c*p*(0.55 + 0.45*exp(-d*0.004)), 1.0); ${OUT} }`,
  });
}

// Durchscheinendes Hologramm (Tore, Ringe)
function holoMaterial(color, time, strength = 1) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { time, c: { value: new THREE.Color(color) }, k: { value: strength } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform float time, k; uniform vec3 c; varying vec2 u;
      void main(){ float scan = 0.6 + 0.4*sin(u.y*60.0 - time*7.0);
        float a = (pow(1.0-u.y, 2.5)*0.55 + pow(abs(u.x-0.5)*2.0, 6.0)*0.35) * scan;
        gl_FragColor = vec4(c*a*k, 1.0); ${OUT} }`,
  });
}

export function buildTrackMesh(track, theme) {
  const group = new THREE.Group(), time = { value: 0 };
  const roads = {}, walls = new Quads(), neon = new Quads(), curbs = new Quads(), body = new Quads();
  const C = h => new THREE.Color(h);
  const roadColor = { road: C(theme.road), dirt: C(0x6e4526), ice: C(0x1d5a86), snow: C(0x9fb6d8), boost: C(0x10283a), turbo: C(0x2a1410), grass: C(theme.ground), sand: C(theme.ground) };
  const wallA = C(theme.wall), wallB = C(theme.wall).multiplyScalar(0.55), under = C(theme.road).multiplyScalar(0.5), side = C(theme.wall).multiplyScalar(0.7);
  const eL = C(theme.edgeL), eR = C(theme.edgeR), warn = C(0xff8a1f), white = C(0xd8dcff);
  const paths = [track.main, ...track.extras];
  const all = paths.flatMap(p => p.samples);

  // schmales Leuchtband zwischen zwei Querschnitten
  const strip = (p, q, na, nb, lift, height, color, d0, d1) => {
    const p0 = p.clone().addScaledVector(na, lift), q0 = q.clone().addScaledVector(nb, lift);
    neon.add(p0, q0, q0.clone().addScaledVector(nb, height), p0.clone().addScaledVector(na, height), color, [[d0, 0], [d1, 0], [d1, 1], [d0, 1]]);
  };

  for (const path of paths) {
    const s = path.samples, m = s.length, count = path.closed ? m : m - 1;
    for (let i = 0; i < count; i++) {
      const a = s[i], b = s[(i + 1) % m];
      if (a.gap) continue;
      const v0 = a.dist / 16, v1 = (a.dist + a.p.distanceTo(b.p)) / 16, d0 = v0, d1 = v1;
      const kind = a.surface;
      (roads[kind] ||= new Quads()).add(a.left, a.right, b.right, b.left, roadColor[kind] || roadColor.road, [[0, v0], [1, v0], [1, v1], [0, v1]], [a.n, a.n, b.n, b.n]);
      // Unterbau mit Leuchtfuge
      const la = a.left.clone().addScaledVector(a.n, -0.9), lb = b.left.clone().addScaledVector(b.n, -0.9);
      const ra = a.right.clone().addScaledVector(a.n, -0.9), rb = b.right.clone().addScaledVector(b.n, -0.9);
      body.add(a.left, b.left, lb, la, side);
      body.add(b.right, a.right, ra, rb, side);
      body.add(la, lb, rb, ra, under);
      strip(la, lb, a.n, b.n, 0.05, 0.12, eL, d0, d1);
      strip(ra, rb, a.n, b.n, 0.05, 0.12, eR, d0, d1);
      // Sprungkanten hervorheben
      const prevGap = s[(i - 1 + m) % m].gap, nextGap = s[(i + 1) % m].gap;
      const lip = (p, q) => neon.add(p.clone().addScaledVector(b.n, 0.04), q.clone().addScaledVector(b.n, 0.04), q.clone().addScaledVector(b.n, 0.04).addScaledVector(b.t, 0.8), p.clone().addScaledVector(b.n, 0.04).addScaledVector(b.t, 0.8), warn);
      if (nextGap) lip(b.left.clone().addScaledVector(b.t, -0.8), b.right.clone().addScaledVector(b.t, -0.8));
      if (prevGap) lip(a.left, a.right);
      // Banden
      const block = Math.floor(a.dist / 6) % 2;
      for (const [edge, p, q, sign, col] of [['left', a.left, b.left, -1, eL], ['right', a.right, b.right, 1, eR]]) {
        if (a.wall !== 'both' && a.wall !== edge) {
          // offene Kante: blinkende Warnstreifen statt Bande
          const c = Math.floor(a.dist / 3) % 2 ? warn : white;
          const pi = p.clone().addScaledVector(a.r, -sign * 0.6).addScaledVector(a.n, 0.03), qi = q.clone().addScaledVector(b.r, -sign * 0.6).addScaledVector(b.n, 0.03);
          const pe = p.clone().addScaledVector(a.n, 0.03), qe = q.clone().addScaledVector(b.n, 0.03);
          sign < 0 ? curbs.add(pe, pi, qi, qe, c, null, a.n) : curbs.add(pi, pe, qe, qi, c, null, a.n);
          continue;
        }
        const p1 = p.clone().addScaledVector(a.n, 1.1), q1 = q.clone().addScaledVector(b.n, 1.1);
        const po = p1.clone().addScaledVector(a.r, sign * 0.35), qo = q1.clone().addScaledVector(b.r, sign * 0.35);
        const pb = p.clone().addScaledVector(a.r, sign * 0.35).addScaledVector(a.n, -0.9), qb = q.clone().addScaledVector(b.r, sign * 0.35).addScaledVector(b.n, -0.9);
        const wc = block ? wallA : wallB;
        if (sign < 0) { walls.add(p, q, q1, p1, wc); walls.add(p1, q1, qo, po, wc); walls.add(po, qo, qb, pb, wc); }
        else { walls.add(q, p, p1, q1, wc); walls.add(q1, p1, po, qo, wc); walls.add(qo, po, pb, qb, wc); }
        const inward = a.r.clone().multiplyScalar(-sign * 0.02);
        strip(p1.clone().add(inward), q1.clone().add(inward), a.n, b.n, -0.16, 0.2, col, d0, d1);
        if (Math.floor(a.dist / 3) % 3 === 0) strip(p.clone().add(inward), q.clone().add(inward), a.n, b.n, 0.34, 0.1, block ? white : col, d0, d1);
      }
    }
  }

  const grain = grainNormals();
  for (const [kind, q] of Object.entries(roads)) { const mesh = q.mesh(roadMaterial(kind, theme, time, grain)); mesh.receiveShadow = true; group.add(mesh); }
  const metal = opts => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.3, metalness: 0.65, ...opts });
  if (curbs.pos.length) group.add(curbs.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 })));
  if (walls.pos.length) { const wm = walls.mesh(metal()); wm.receiveShadow = true; group.add(wm); }
  const bm = body.mesh(metal()); bm.castShadow = true; group.add(bm);
  group.add(neon.mesh(neonMaterial(time)));

  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2746, roughness: 0.25, metalness: 0.85 });
  const bright = (c, k = 1.7) => new THREE.MeshBasicMaterial({ color: C(c).multiplyScalar(k) });

  if (!track.closed) for (const end of [track.main.samples[0], track.main.samples[track.main.samples.length - 1]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(end.w + 0.7, 2.4, 0.5), dark);
    wall.position.copy(end.p).y += 1.2; wall.rotation.y = Math.atan2(end.t.x, end.t.z); group.add(wall);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(end.w + 0.8, 0.2, 0.6), bright(theme.edgeR));
    bar.position.copy(wall.position); bar.rotation.copy(wall.rotation); group.add(bar);
  }

  // Schwebestützen: Ringe und Lichtstrahl unter hohen Abschnitten
  const pillars = [];
  let lastD = 0;
  for (const s of track.main.samples) {
    if (s.gap || s.p.y < 2.6 || s.dist - lastD < 22) continue;
    if (all.some(o => o.p.y < s.p.y - 3 && Math.hypot(o.p.x - s.p.x, o.p.z - s.p.z) < o.w / 2 + 2)) continue;
    lastD = s.dist; pillars.push(s);
  }
  if (pillars.length) {
    const d = new THREE.Object3D();
    const add = (geo, mat, fn) => { const inst = new THREE.InstancedMesh(geo, mat, pillars.length); pillars.forEach((s, i) => { fn(s); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); }); inst.frustumCulled = false; group.add(inst); };
    const floor = s => track.terrain ? 0 : s.p.y - 18;
    add(new THREE.CylinderGeometry(0.5, 1.1, 1, 8, 1, true), holoMaterial(theme.accent, time, 1.4), s => { const h = s.p.y - 0.9 - floor(s); d.position.set(s.p.x, floor(s) + h / 2, s.p.z); d.scale.set(1.6, h, 1.6); });
    add(new THREE.CylinderGeometry(1.4, 0.8, 0.8, 8), dark, s => { d.position.set(s.p.x, s.p.y - 1.3, s.p.z); d.scale.set(1, 1, 1); });
    add(new THREE.TorusGeometry(1.7, 0.09, 6, 20).rotateX(Math.PI / 2), bright(theme.accent, 1.5), s => { d.position.set(s.p.x, s.p.y - 1.9, s.p.z); d.scale.set(1, 1, 1); });
  }

  // Feste Hindernisse und Rampen
  for (const def of track.def.solids || []) {
    const k = solidCorners(def), q = new Quads(), c = C(theme.wall), d = c.clone().multiplyScalar(0.7);
    q.add(k.e, k.h, k.g, k.f, c); q.add(k.a, k.e, k.f, k.b, d); q.add(k.c, k.g, k.h, k.d, d); q.add(k.a, k.d, k.h, k.e, d); q.add(k.b, k.f, k.g, k.c, d);
    const mesh = q.mesh(metal());
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 30), new THREE.LineBasicMaterial({ color: C(theme.accent).multiplyScalar(2) })));
    group.add(mesh);
  }

  // Tore: leuchtende Portale. Start/Ziel kariert mit Schriftzug.
  const banner = canvasTexture(1024, 128, g => {
    for (let x = 0; x < 64; x++) for (const y of [0, 112]) { g.fillStyle = (x + (y ? 1 : 0)) % 2 ? '#35f2ff' : '#ffffff'; g.fillRect(x * 16, y, 16, 16); }
    g.fillStyle = '#fff'; g.font = '900 68px Orbitron, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('START · ZIEL', 512, 66);
  }, false);
  document.fonts?.load('900 68px Orbitron').then(() => {
    const g = banner.image.getContext('2d');
    g.clearRect(0, 16, 1024, 96); g.font = '900 68px Orbitron'; g.fillText('START · ZIEL', 512, 66); banner.needsUpdate = true;
  }, () => {});
  const arch = (gt, finish) => {
    const g = new THREE.Group(), w = gt.sample.w / 2 + 0.6;
    const glow = bright(finish ? 0xffffff : theme.accent, finish ? 1.3 : 1.8);
    const holo = holoMaterial(finish ? theme.edgeL : theme.accent, time, finish ? 0.8 : 1.1);
    for (const x of [-w, w]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.45, 7, 6), dark); post.position.set(x, 3.2, 0); post.castShadow = true; g.add(post);
      const light = new THREE.Mesh(new THREE.BoxGeometry(0.1, 6.4, 0.1), glow); light.position.set(x - Math.sign(x) * 0.36, 3.3, 0); g.add(light);
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), glow); tip.position.set(x, 7.4, 0); g.add(tip);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 2, 0.22, 0.3), glow); bar.position.y = 6.7; g.add(bar);
    if (finish) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.6, w * 0.2), new THREE.MeshBasicMaterial({ map: banner, transparent: true, side: THREE.DoubleSide }));
      sign.position.y = 8.2; sign.rotation.y = Math.PI; g.add(sign);
    }
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, 6.6), holo); veil.position.y = 3.35; veil.scale.y = -1; g.add(veil); // dichter oben, Sicht bleibt frei
    const line = new THREE.Mesh(new THREE.PlaneGeometry(gt.sample.w, finish ? 1.6 : 0.6), bright(finish ? theme.edgeL : theme.accent, 1.2));
    line.rotation.x = -Math.PI / 2; line.position.y = 0.05; g.add(line);
    g.position.copy(gt.p);
    g.rotation.y = Math.atan2(gt.f.x, gt.f.z);
    group.add(g);
    return { group: g, glow, holo };
  };
  const gates = track.checkpoints.map(c => arch(c, false));
  arch(track.finish, true);

  // Lichtringe über den Sprüngen zeigen die Flugbahn
  const ring = new THREE.TorusGeometry(1, 0.022, 8, 72);
  const ringAt = (s, up, color) => {
    const m = new THREE.Mesh(ring, bright(color, 1.5));
    m.position.copy(s.p).y += up; m.scale.setScalar(s.w * 0.72); m.lookAt(_look.copy(m.position).add(s.t));
    group.add(m);
  };
  const ms = track.main.samples;
  for (let i = 1; i < ms.length; i++) if (ms[i].gap && !ms[i - 1].gap) {
    let n = 0; while (ms[(i + n) % ms.length].gap) n++;
    ringAt(ms[(i - 3 + ms.length) % ms.length], 2.2, theme.edgeL);
    ringAt(ms[(i + Math.floor(n / 2)) % ms.length], 2.2, theme.edgeR);
    ringAt(ms[(i + n + 3) % ms.length], 2.2, theme.edgeL);
  }

  // Bewegliche Teile
  const stripes = canvasTexture(64, 64, g => {
    g.fillStyle = '#ffb020'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#231430';
    for (let i = -64; i < 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 80, 64); g.lineTo(i + 64, 64); g.fill(); }
  });
  const movers = track.collider.movers.map(m => {
    const [x, y, z] = m.def.size;
    const tex = stripes.clone(); tex.repeat.set(Math.max(1, Math.round(Math.max(x, z) / 2)), 1);
    const geo = new THREE.BoxGeometry(x, y, z);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0x999999, roughness: 0.4, metalness: 0.3 }));
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: C(0xffd060).multiplyScalar(2.5) })));
    mesh.castShadow = true; group.add(mesh);
    return { mover: m, mesh };
  });

  let done = -1;
  return {
    group, gates,
    // durchfahrene Checkpoints werden grün und blass
    progress(cp) {
      if (cp === done) return;
      done = cp;
      gates.forEach((g, i) => {
        g.glow.color.set(i < cp ? 0x2aff8a : theme.accent).multiplyScalar(i < cp ? 0.7 : i === cp ? 2.4 : 1.4);
        g.holo.uniforms.c.value.set(i < cp ? 0x2aff8a : theme.accent);
        g.holo.uniforms.k.value = i < cp ? 0.25 : i === cp ? 1.3 : 0.6;
      });
    },
    update(t) { time.value = t; for (const { mover, mesh } of movers) { mesh.position.copy(mover.pos); mesh.quaternion.copy(mover.quat); } },
  };
}
const _look = new THREE.Vector3();
