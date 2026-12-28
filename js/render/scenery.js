import * as THREE from '../../vendor/three.module.min.js';
import { noise2 } from '../track/terrain.js';

function random(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

// Körper unregelmäßig verbeulen, damit nichts nach Bauklotz aussieht
function rough(geo, amount, seed = 1) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise2(v.x * 1.7 + seed * 9 + v.y, v.z * 1.7 - v.y * 0.8 + seed) - 0.5;
    const m = 1 + n * amount;
    p.setXYZ(i, v.x * m, v.y * (1 + n * amount * 0.5), v.z * m);
  }
  geo.computeVertexNormals();
  return geo;
}
// Farbschichten nach Höhe in die Ecken schreiben
function banded(geo, colors, size) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    col.set(colors[Math.abs(Math.floor(p.getY(i) / size + noise2(p.getX(i), p.getZ(i)) * 0.6)) % colors.length]);
    col.toArray(c, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}

// Alle Dekoobjekte sind Instanzen: wenige Zeichenaufrufe, schnell auch auf Laptops
function parts(type, theme) {
  const L = (c, extra) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.92, flatShading: true, ...extra });
  const B = c => new THREE.MeshBasicMaterial({ color: c });
  const at = (g, x, y, z) => (g.translate(x, y, z), g);
  const blob = (r, x, y, z, seed) => at(rough(new THREE.IcosahedronGeometry(r, 1), 0.5, seed), x, y, z);
  switch (type) {
    case 'tree': return [[at(new THREE.CylinderGeometry(0.22, 0.45, 3.6, 6), 0, 1.8, 0), L(0x6b4428)],
      [blob(2.3, 0, 4.7, 0, 1), L(0x2f7a38)], [blob(1.7, 1.2, 5.6, 0.4, 2), L(0x47983f)], [blob(1.5, -1.0, 5.9, -0.5, 3), L(0x63ad45)]];
    case 'pine': return [[at(new THREE.CylinderGeometry(0.25, 0.4, 2.2, 6), 0, 1.1, 0), L(0x5a3d2b)],
      [at(rough(new THREE.ConeGeometry(2.4, 3.6, 9, 2), 0.25, 1), 0, 3.4, 0), L(0x23503f)], [at(rough(new THREE.ConeGeometry(1.9, 3.2, 9, 2), 0.25, 2), 0, 5.1, 0), L(0x2e6650)],
      [at(rough(new THREE.ConeGeometry(1.35, 2.8, 9, 2), 0.25, 3), 0, 6.7, 0), L(0x4a8270)], [at(new THREE.ConeGeometry(0.7, 1.3, 9), 0, 8.0, 0), L(0xf4f9ff)]];
    case 'bush': return [[blob(1.1, 0, 0.7, 0, 4), L(theme.snowfall ? 0xd9e6f2 : 0x3f8a3c)], [blob(0.7, 0.9, 0.45, 0.3, 5), L(theme.snowfall ? 0xeef5fc : 0x5aa343)]];
    case 'rock': return [[at(rough(new THREE.IcosahedronGeometry(1.8, 1), 0.7, 6), 0, 0.6, 0), L(theme.rock || theme.mountain)],
      [at(rough(new THREE.IcosahedronGeometry(0.8, 1), 0.7, 7), 1.9, 0.25, 0.5), L(theme.rock || theme.mountain)]];
    case 'cactus': return [[at(new THREE.CapsuleGeometry(0.55, 5, 3, 9), 0, 3, 0), L(0x3f7d4a)],
      [at(new THREE.CapsuleGeometry(0.32, 1.8, 3, 7), 1.35, 4.1, 0), L(0x4a8a50)], [at(new THREE.CapsuleGeometry(0.28, 0.9, 3, 7).rotateZ(Math.PI / 2), 0.8, 3.0, 0), L(0x4a8a50)],
      [at(new THREE.CapsuleGeometry(0.3, 1.2, 3, 7), -1.2, 3.1, 0), L(0x3f7d4a)], [at(new THREE.CapsuleGeometry(0.26, 0.8, 3, 7).rotateZ(Math.PI / 2), -0.7, 2.4, 0), L(0x3f7d4a)]];
    case 'mesa': {
      const strata = [0xa8482c, 0xc4663a, 0xd98a4e, 0x8f3b2b];
      return [[at(banded(rough(new THREE.CylinderGeometry(7, 10, 13, 11, 8), 0.3, 8), strata, 1.7), 0, 6, 0), L(0xffffff, { vertexColors: true })],
        [at(banded(rough(new THREE.CylinderGeometry(4.6, 6.2, 6, 9, 4), 0.3, 9), strata, 1.5), 0.8, 15, 0.4), L(0xffffff, { vertexColors: true })]];
    }
    case 'balloon': return [[at(new THREE.SphereGeometry(3.4, 16, 12).scale(1, 1.18, 1), 0, 24, 0), L(0xe8503e, { flatShading: false, roughness: 0.5 })],
      [at(new THREE.TorusGeometry(3.3, 0.3, 6, 24).rotateX(Math.PI / 2), 0, 24, 0), L(0xffd45a)], [at(new THREE.BoxGeometry(1.2, 1, 1.2), 0, 18.2, 0), L(0x7a5230)]];
    case 'container': return [[at(new THREE.BoxGeometry(12, 3, 3), 0, 1.5, 0), L(0xb03a5b)], [at(new THREE.BoxGeometry(12, 3, 3), 1, 4.5, 0), L(0x2a7f8f)],
      [at(new THREE.BoxGeometry(10, 0.15, 0.15), 1, 6.1, 1.5), B(theme.accent)]];
    case 'crane': return [[at(new THREE.BoxGeometry(1.4, 34, 1.4), 0, 17, 0), L(0x4a4470)], [at(new THREE.BoxGeometry(22, 1.2, 1.2), 7, 33, 0), L(0x4a4470)],
      [at(new THREE.SphereGeometry(0.5, 6, 4), 18, 32, 0), B(0xff4466)], [at(new THREE.BoxGeometry(0.2, 34, 0.2), 0.8, 17, 0.8), B(theme.wallB)]];
    case 'lamp': return [[at(new THREE.CylinderGeometry(0.15, 0.2, 9, 5), 0, 4.5, 0), L(0x555077)], [at(new THREE.SphereGeometry(0.7, 8, 6), 0, 9.3, 0), B(0xfff1b8)]];
    // Kleinzeug direkt an der Strecke
    case 'tuft': return [[at(new THREE.ConeGeometry(0.16, 0.55, 3), 0, 0.22, 0), L(theme.tuft)], [at(new THREE.ConeGeometry(0.13, 0.42, 3).rotateZ(0.5), -0.2, 0.16, 0.05), L(theme.tuft)],
      [at(new THREE.ConeGeometry(0.13, 0.45, 3).rotateZ(-0.45), 0.2, 0.17, -0.05), L(theme.tuft)]];
    case 'pebble': return [[at(rough(new THREE.IcosahedronGeometry(0.22, 0), 0.8, 3), 0, 0.07, 0), L(theme.rock || theme.mountain)]];
  }
}

// Boden mit Farbverlauf nach Höhe, feiner Körnung und (bei Sand) Windrippeln
function groundMaterial(theme) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 wp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = `varying vec3 wp;
      float h2(vec2 p){ p = fract(p*vec2(123.34, 345.45)); p += dot(p, p+34.345); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float fade = 1.0 - smoothstep(30.0, 140.0, length(wp - cameraPosition));
      float big = vn(wp.xz*0.035), mid = vn(wp.xz*0.22), fine = vn(wp.xz*2.3);
      diffuseColor.rgb *= 0.86 + big*0.22 + (mid-0.5)*0.14 + (fine-0.5)*0.22*fade;
      float ripple = sin(wp.x*1.9 + wp.z*0.7 + vn(wp.xz*0.12)*11.0);
      diffuseColor.rgb *= 1.0 + ripple*${(theme.ripple || 0).toFixed(3)}*fade;`);
  };
  return m;
}

function groundMesh(track, theme) {
  const t = track.terrain, geo = new THREE.BufferGeometry();
  const pos = new Float32Array(t.nx * t.nz * 3), col = new Float32Array(t.nx * t.nz * 3), idx = [];
  const low = new THREE.Color(theme.ground), patch = new THREE.Color(theme.ground2), high = new THREE.Color(theme.high), c = new THREE.Color();
  for (let j = 0; j < t.nz; j++) for (let i = 0; i < t.nx; i++) {
    const k = j * t.nx + i, x = t.x0 + i * t.step, z = t.z0 + j * t.step, y = t.data[k];
    pos.set([x, y - 0.04, z], k * 3);
    c.copy(low).lerp(patch, Math.min(1, Math.max(0, noise2(x / 34, z / 34) * 2.6 - 0.8))).lerp(high, Math.min(1, y / 11));
    c.toArray(col, k * 3);
    if (i < t.nx - 1 && j < t.nz - 1) idx.push(k, k + t.nx, k + 1, k + 1, k + t.nx, k + t.nx + 1);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, groundMaterial(theme));
  mesh.receiveShadow = true;
  return mesh;
}

export function skyMesh(theme) {
  return new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 18), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(theme.skyTop) }, bottom: { value: new THREE.Color(theme.skyBottom) }, sunDir: { value: new THREE.Vector3(...theme.sunDir).normalize() },
      sun: { value: new THREE.Color(theme.sun) }, cloud: { value: new THREE.Color(theme.cloud) }, cover: { value: theme.cover } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top, bottom, sun, sunDir, cloud; uniform float cover; varying vec3 d;
      float h2(vec2 p){ p = fract(p*vec2(123.34, 345.45)); p += dot(p, p+34.345); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec3 n = normalize(d);
        float h = pow(clamp(n.y*1.5, 0.0, 1.0), 0.6); vec3 c = mix(bottom, top, h);
        float s = max(dot(n, sunDir), 0.0); c += sun * (pow(s, 900.0)*3.0 + pow(s, 40.0)*0.35 + pow(s, 5.0)*0.12);
        if (n.y > 0.0) {
          vec2 p = n.xz / (n.y + 0.16) * vec2(1.4, 2.3);
          float f = vn(p)*0.55 + vn(p*2.3+7.0)*0.28 + vn(p*5.1+3.0)*0.17;
          float a = smoothstep(1.0-cover, 1.25-cover*0.6, f) * smoothstep(0.02, 0.2, n.y);
          c = mix(c, cloud * (0.82 + 0.3*vn(p*3.0)) + sun*pow(s, 6.0)*0.3, a*0.85);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
}

export function buildScenery(track, theme) {
  const group = new THREE.Group();
  const samples = [track.main, ...track.extras].flatMap(p => p.samples);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of samples) { minX = Math.min(minX, s.p.x); maxX = Math.max(maxX, s.p.x); minZ = Math.min(minZ, s.p.z); maxZ = Math.max(maxZ, s.p.z); }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const radius = Math.max(maxX - minX, maxZ - minZ) / 2;
  const heightAt = track.terrain ? track.terrain.height : () => -6;

  if (track.terrain) group.add(groundMesh(track, theme));
  else { // Wasser
    const water = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: theme.ground, roughness: 0.14, metalness: 0.75 }));
    water.rotation.x = -Math.PI / 2; water.position.set(cx, -6, cz);
    group.add(water);
  }

  const rnd = random(track.def.id.length * 7919 + 13);
  const d = new THREE.Object3D();
  const instances = (type, list, shadows) => {
    for (const [geo, mat] of parts(type, theme)) {
      const inst = new THREE.InstancedMesh(geo, mat, list.length), tint = new THREE.Color();
      list.forEach((p, i) => {
        d.position.set(p.x, heightAt(p.x, p.z) - 0.08, p.z); d.scale.setScalar(p.s); d.rotation.set(0, p.r, 0); d.updateMatrix();
        inst.setMatrixAt(i, d.matrix);
        inst.setColorAt(i, tint.setScalar(0.82 + (i * 37 % 17) / 48)); // leichte Helligkeitsunterschiede
      });
      inst.castShadow = shadows;
      group.add(inst);
    }
  };

  // Große Dekoration mit Abstand zur Strecke, gern in Grüppchen
  const buckets = {};
  const want = theme.water ? 110 : 520;
  let placed = 0, last = null;
  for (let tries = 0; placed < want && tries < want * 12; tries++) {
    const cluster = last && rnd() < 0.55;
    const x = cluster ? last.x + (rnd() - 0.5) * 16 : cx + (rnd() - 0.5) * (radius * 2 + 300);
    const z = cluster ? last.z + (rnd() - 0.5) * 16 : cz + (rnd() - 0.5) * (radius * 2 + 300);
    const type = cluster ? last.type : theme.scenery[Math.floor(rnd() * theme.scenery.length)];
    const clear = type === 'mesa' || type === 'crane' || type === 'container' ? 22 : 9;
    if (samples.some(s => Math.abs(s.p.x - x) < s.w / 2 + clear && Math.abs(s.p.z - z) < s.w / 2 + clear)) continue;
    (buckets[type] ||= []).push({ x, z, s: 0.65 + rnd() * 0.75, r: rnd() * Math.PI * 2 });
    last = type === 'mesa' || type === 'crane' || type === 'balloon' ? null : { x, z, type };
    placed++;
  }
  for (const [type, list] of Object.entries(buckets)) instances(type, list, type !== 'balloon');

  // Büschel und Kiesel am Streckenrand geben Tempogefühl
  if (track.terrain) {
    const small = { tuft: [], pebble: [] };
    for (let i = 0; i < 5200; i++) {
      const s = samples[Math.floor(rnd() * samples.length)];
      const off = (rnd() < 0.5 ? -1 : 1) * (s.w / 2 + 1 + rnd() * rnd() * 22);
      const x = s.p.x + s.r.x * off + (rnd() - 0.5) * 3, z = s.p.z + s.r.z * off + (rnd() - 0.5) * 3;
      if (samples.some(o => o.p.y < 2 && Math.abs(o.p.x - x) < o.w / 2 + 0.6 && Math.abs(o.p.z - z) < o.w / 2 + 0.6)) continue;
      small[rnd() < theme.tufts ? 'tuft' : 'pebble'].push({ x, z, s: 0.6 + rnd() * 1.1, r: rnd() * 6 });
    }
    for (const [type, list] of Object.entries(small)) if (list.length) instances(type, list, false);
  }

  // Zwei gestaffelte Bergketten am Horizont
  for (const [ring, count, color, h0, h1] of [[430, 34, theme.mountain, 45, 110], [640, 30, theme.far, 110, 190]]) {
    const geo = rough(new THREE.ConeGeometry(1, 1, 14, 6), 0.55, ring);
    const mount = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }), count);
    for (let i = 0; i < count; i++) {
      const a = i / count * Math.PI * 2 + rnd() * 0.15, R = radius + ring + rnd() * 120, h = h0 + rnd() * (h1 - h0);
      d.position.set(cx + Math.cos(a) * R, h / 2 - 10, cz + Math.sin(a) * R); d.scale.set(80 + rnd() * 90, h, 80 + rnd() * 90); d.rotation.set(0, rnd() * 6, 0); d.updateMatrix();
      mount.setMatrixAt(i, d.matrix);
    }
    group.add(mount);
  }

  const sky = skyMesh(theme);
  sky.position.set(cx, 0, cz);
  group.add(sky);
  if (theme.stars) {
    const pts = [];
    for (let i = 0; i < 900; i++) { const a = rnd() * 6.283, y = 0.15 + rnd() * 0.85, r = Math.sqrt(1 - y * y); pts.push(cx + Math.cos(a) * r * 1300, y * 1300, cz + Math.sin(a) * r * 1300); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    group.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false })));
  }
  return group;
}
