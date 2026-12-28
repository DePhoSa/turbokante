// Alles rund um die Strecke: Weltall, Planeten, schwebender Untergrund, Kristalle und Felsen.
// Der Nebel wird beim Laden einmal in eine Würfeltextur gerechnet und kostet danach fast nichts.
import * as THREE from '../../vendor/three.module.min.js';
import { noise2 } from '../track/terrain.js';
import { NOISE, OUT } from './glsl.js';

function random(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const C = h => new THREE.Color(h);

export function bakeSky(renderer, theme, size) {
  const target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { space: { value: C(theme.space) }, c1: { value: C(theme.neb[0]) }, c2: { value: C(theme.neb[1]) }, c3: { value: C(theme.neb[2]) },
      galaxy: { value: theme.galaxy }, sunDir: { value: new THREE.Vector3(...theme.sunDir).normalize() }, sun: { value: C(theme.sun) } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 space, c1, c2, c3, sunDir, sun; uniform float galaxy; varying vec3 d; ${NOISE}
      void main(){
        vec3 n = normalize(d);
        vec3 w = vec3(fbm3(n*2.0), fbm3(n*2.0+11.0), fbm3(n*2.0+23.0)) - 0.5;
        float a = fbm3(n*2.3 + w*2.4), b = fbm3(n*3.4 + w*3.0 + 31.0), lanes = fbm3(n*7.0 + w*4.0 + 57.0);
        vec3 c = space;
        c += c1 * pow(smoothstep(0.42, 0.80, a), 1.6) * 0.95;
        c += c2 * pow(smoothstep(0.48, 0.82, b), 2.0) * 0.85;
        c += c3 * pow(smoothstep(0.55, 0.85, a*0.55 + b*0.55), 3.0) * 0.6;
        c *= 1.0 - smoothstep(0.48, 0.68, lanes) * 0.65;               // dunkle Staubschleier
        float band = exp(-pow(dot(n, normalize(vec3(0.35, 1.0, -0.55)))*4.5, 2.0));  // Milchstraße
        c += mix(c2, vec3(0.9, 0.85, 1.0), 0.6) * band * galaxy * (0.06 + 0.22*pow(fbm3(n*11.0), 3.0));
        for (int i = 0; i < 2; i++) {                                   // ferne Sterne
          float k = i == 0 ? 190.0 : 330.0;
          vec3 q = n*k, cell = floor(q); float r = h31(cell);
          float star = step(0.9915 - band*0.03, r) * smoothstep(0.45, 0.0, length(fract(q)-0.5));
          c += mix(vec3(0.7,0.8,1.0), vec3(1.0,0.85,0.7), h31(cell+5.0)) * star * (0.4 + 2.0*pow(h31(cell+9.0), 6.0));
        }
        float s = max(dot(n, sunDir), 0.0);
        c += sun * (pow(s, 1500.0)*6.0 + pow(s, 60.0)*0.5 + pow(s, 6.0)*0.10);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const box = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), mat);
  scene.add(box);
  new THREE.CubeCamera(0.1, 100, target).update(renderer, scene);
  box.geometry.dispose(); mat.dispose();
  return target;
}

function planet(theme, def) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(def.size, 48, 32), new THREE.ShaderMaterial({
    fog: false,
    uniforms: { a: { value: def.colors ? C(def.colors[0]) : C(def.color).multiplyScalar(0.45) }, b: { value: C(def.colors ? def.colors[1] : def.color) }, rim: { value: C(theme.accent) }, sunDir: { value: new THREE.Vector3(...theme.sunDir).normalize() } },
    vertexShader: 'varying vec3 o, n, v; void main(){ o = normalize(position); n = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform vec3 a, b, rim, sunDir; varying vec3 o, n, v; ${NOISE}
      void main(){
        float swirl = fbm3(o*3.0);
        float band = fbm3(vec3(o.y*9.0 + swirl*2.5, o.x*1.2, o.z*1.2));
        vec3 c = mix(a, b, smoothstep(0.32, 0.68, band));
        c *= 0.8 + 0.4*fbm3(o*14.0);
        float light = smoothstep(-0.25, 0.75, dot(n, sunDir));
        c *= 0.06 + light*1.05;
        c += rim * pow(1.0 - max(dot(n, v), 0.0), 3.0) * (0.3 + light);
        gl_FragColor = vec4(c, 1.0); ${OUT}
      }`,
  }));
  g.add(body);
  if (def.ring) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(def.size * 1.35, def.size * 2.2, 128, 1), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false,
      uniforms: { c: { value: C(def.ring) }, r0: { value: def.size * 1.35 }, r1: { value: def.size * 2.2 } },
      vertexShader: 'varying float r; void main(){ r = length(position.xy); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 c; uniform float r0, r1; varying float r; ${NOISE}
        void main(){ float t = (r-r0)/(r1-r0);
          float a = (0.25 + 0.75*noise2(vec2(t*38.0, 1.0))) * smoothstep(0.0,0.08,t) * smoothstep(1.0,0.8,t) * (1.0 - 0.85*smoothstep(0.04,0.0,abs(t-0.62)));
          gl_FragColor = vec4(c*(0.6+0.6*noise2(vec2(t*90.0,4.0))), a*0.8); ${OUT} }`,
    }));
    ring.rotation.set(-1.3, 0.3, 0);
    g.add(ring);
  }
  return g;
}

// Schwebende Insel: dieselben Höhen wie die Physik, weit weg von der Strecke endet sie mit leuchtender Kante
function island(track, theme, samples) {
  const t = track.terrain, near = samples.filter((_, i) => i % 3 === 0);
  const pos = new Float32Array(t.nx * t.nz * 3), edge = new Float32Array(t.nx * t.nz).fill(999), idx = [];
  const reach = 100, R = Math.ceil(reach / t.step);
  for (const s of near) {
    const ci = Math.round((s.p.x - t.x0) / t.step), cj = Math.round((s.p.z - t.z0) / t.step);
    for (let j = Math.max(0, cj - R); j <= Math.min(t.nz - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(t.nx - 1, ci + R); i++) {
      const k = j * t.nx + i, d = Math.hypot(t.x0 + i * t.step - s.p.x, t.z0 + j * t.step - s.p.z);
      if (d < edge[k]) edge[k] = d;
    }
  }
  for (let j = 0; j < t.nz; j++) for (let i = 0; i < t.nx; i++) {
    const k = j * t.nx + i, x = t.x0 + i * t.step, z = t.z0 + j * t.step;
    edge[k] += (noise2(x / 26, z / 26) - 0.5) * 34; // ausgefranster Rand
    pos.set([x, t.data[k] - 0.05, z], k * 3);
  }
  for (let j = 0; j < t.nz - 1; j++) for (let i = 0; i < t.nx - 1; i++) {
    const k = j * t.nx + i;
    if (Math.min(edge[k], edge[k + 1], edge[k + t.nx], edge[k + t.nx + 1]) > 78) continue;
    idx.push(k, k + t.nx, k + 1, k + 1, k + t.nx, k + t.nx + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('edge', new THREE.BufferAttribute(edge, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: theme.ground, roughness: 0.82, metalness: 0.15 });
  mat.onBeforeCompile = sh => {
    sh.uniforms.gridColor = { value: C(theme.grid) };
    sh.uniforms.ripple = { value: theme.ripple || 0 };
    sh.vertexShader = 'attribute float edge; varying float vEdge; varying vec3 wp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = (modelMatrix*vec4(transformed,1.0)).xyz; vEdge = edge;');
    sh.fragmentShader = `varying float vEdge; varying vec3 wp; uniform vec3 gridColor; uniform float ripple; ${NOISE}\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vEdge > 72.0) discard;
        float camD = length(wp - cameraPosition), fade = 1.0 - smoothstep(30.0, 150.0, camD);
        float big = noise2(wp.xz*0.04), mid = noise2(wp.xz*0.23);
        diffuseColor.rgb *= 0.7 + big*0.55 + (mid-0.5)*0.3 + (noise2(wp.xz*2.1)-0.5)*0.4*fade;
        diffuseColor.rgb *= 1.0 + sin(wp.x*1.7 + wp.z*0.8 + noise2(wp.xz*0.12)*11.0)*0.2*ripple*fade;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float hx = hexEdge(wp.xz/7.0), aa = fwidth(wp.x/7.0) + fwidth(wp.z/7.0);
        float line = 1.0 - smoothstep(0.012, 0.012 + aa*1.2, hx);
        totalEmissiveRadiance += gridColor * line * (0.05 + 0.4*smoothstep(0.62, 0.9, noise2(wp.xz*0.03+5.0))) * clamp(1.0 - aa*2.5, 0.0, 1.0);
        totalEmissiveRadiance += gridColor * (smoothstep(66.0, 72.0, vEdge) * 1.1 + smoothstep(40.0, 72.0, vEdge)*0.06);`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

// Leuchtende Fläche tief unter dem Hafen
function plasmaSea(theme, time) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { time, a: { value: C(theme.grid) }, b: { value: C(theme.accent) } },
    vertexShader: 'varying vec3 wp; void main(){ vec4 w = modelMatrix*vec4(position,1.0); wp = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform float time; uniform vec3 a, b; varying vec3 wp; ${NOISE}
      void main(){
        float d = length(wp - cameraPosition), far = exp(-d*0.0035);
        float n = noise2(wp.xz*0.018 + vec2(time*0.06, 0.0)), m = noise2(wp.xz*0.05 - vec2(0.0, time*0.09));
        float veins = pow(1.0 - abs(n - m), 9.0);
        float hx = 1.0 - smoothstep(0.01, 0.01 + fwidth(wp.x/14.0)*1.5, hexEdge(wp.xz/14.0));
        gl_FragColor = vec4(mix(a, b, n)*(veins*0.55 + hx*0.25)*far, 1.0); ${OUT}
      }`,
  }));
  m.rotation.x = -Math.PI / 2; m.position.y = -7;
  return m;
}

// Felsbrocken, die langsam treiben und sich drehen (rechnet komplett auf der Grafikkarte)
function driftMaterial(params, time) {
  const m = new THREE.MeshStandardMaterial(params);
  m.onBeforeCompile = sh => {
    sh.uniforms.time = time;
    sh.vertexShader = 'uniform float time; attribute vec3 spin;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float an = time*spin.x + spin.z; mat2 rm = mat2(cos(an), sin(an), -sin(an), cos(an)); objectNormal.xy = rm*objectNormal.xy;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.xy = rm*transformed.xy; transformed.y += sin(time*0.4 + spin.z)*spin.y;`);
  };
  return m;
}

function lumpy(radius, amount, seed) {
  const geo = new THREE.IcosahedronGeometry(radius, 1), p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + (noise2(v.x * 2.3 + seed + v.y, v.z * 2.3 - v.y) - 0.5) * amount);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildSpace(track, theme) {
  const group = new THREE.Group(), time = { value: 0 };
  const samples = [track.main, ...track.extras].flatMap(p => p.samples);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of samples) { minX = Math.min(minX, s.p.x); maxX = Math.max(maxX, s.p.x); minZ = Math.min(minZ, s.p.z); maxZ = Math.max(maxZ, s.p.z); }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, radius = Math.max(maxX - minX, maxZ - minZ) / 2;
  const rnd = random(track.def.id.length * 7919 + 13);
  const heightAt = track.terrain ? track.terrain.height : () => -7;
  const clear = (x, z, margin) => !samples.some(s => Math.abs(s.p.x - x) < s.w / 2 + margin && Math.abs(s.p.z - z) < s.w / 2 + margin);
  const nearest = (x, z) => { let best = Infinity; for (let i = 0; i < samples.length; i += 4) best = Math.min(best, Math.hypot(samples[i].p.x - x, samples[i].p.z - z)); return best; };
  const d = new THREE.Object3D(), col = new THREE.Color();

  group.add(track.terrain ? island(track, theme, samples) : plasmaSea(theme, time));

  // Kristalle auf der Insel: große in Grüppchen mit Abstand, kleine dicht am Rand für das Tempogefühl
  if (track.terrain) {
    const shard = new THREE.CylinderGeometry(0, 0.5, 2.6, 5, 1).translate(0, 1.3, 0);
    const crystalMat = () => new THREE.MeshStandardMaterial({ color: 0x9999aa, roughness: 0.2, metalness: 0.4, flatShading: true });
    const glow = mat => { mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb*0.75;'); }; return mat; };
    const scatter = (count, make, scale) => {
      const inst = new THREE.InstancedMesh(shard, glow(crystalMat()), count);
      let n = 0;
      for (let tries = 0; n < count && tries < count * 20; tries++) {
        const p = make();
        if (!p) continue;
        d.position.set(p.x, heightAt(p.x, p.z) - 0.2, p.z);
        d.rotation.set((rnd() - 0.5) * 0.9, rnd() * 6.3, (rnd() - 0.5) * 0.9);
        const s = scale(); d.scale.set(s * (0.6 + rnd() * 0.6), s * (0.6 + rnd()), s * (0.6 + rnd() * 0.6)); d.updateMatrix();
        inst.setMatrixAt(n, d.matrix);
        inst.setColorAt(n, col.set(theme.crystal[Math.floor(rnd() * 3)]).multiplyScalar(0.55 + rnd() * 0.45));
        n++;
      }
      inst.count = n; group.add(inst);
    };
    let last = null, left = 0;
    scatter(420, () => {
      if (!left) {
        const s = samples[Math.floor(rnd() * samples.length)], off = (rnd() < 0.5 ? -1 : 1) * (s.w / 2 + 11 + rnd() * 42);
        last = { x: s.p.x + s.r.x * off, z: s.p.z + s.r.z * off }; left = 2 + Math.floor(rnd() * 6);
      }
      left--;
      const x = last.x + (rnd() - 0.5) * 7, z = last.z + (rnd() - 0.5) * 7;
      return clear(x, z, 8) && nearest(x, z) < 58 ? { x, z } : null;
    }, () => 0.5 + rnd() * rnd() * 2.8);
    scatter(1800, () => {
      const s = samples[Math.floor(rnd() * samples.length)], off = (rnd() < 0.5 ? -1 : 1) * (s.w / 2 + 1 + rnd() * rnd() * 20);
      const x = s.p.x + s.r.x * off + (rnd() - 0.5) * 3, z = s.p.z + s.r.z * off + (rnd() - 0.5) * 3;
      return samples.some(o => o.p.y < 2 && Math.abs(o.p.x - x) < o.w / 2 + 0.6 && Math.abs(o.p.z - z) < o.w / 2 + 0.6) ? null : { x, z };
    }, () => 0.1 + rnd() * 0.22);
  }

  // Treibende Asteroiden rundherum, auch unterhalb
  for (const [count, rock, seed] of [[150, lumpy(1, 0.9, 3), 1], [90, lumpy(1, 0.6, 9), 2]]) {
    const spin = new Float32Array(count * 3);
    const inst = new THREE.InstancedMesh(rock, driftMaterial({ color: theme.rock, roughness: 0.75, metalness: 0.25, flatShading: true }, time), count);
    let n = 0;
    for (let tries = 0; n < count && tries < count * 12; tries++) {
      const x = cx + (rnd() - 0.5) * (radius * 2 + 520), z = cz + (rnd() - 0.5) * (radius * 2 + 520);
      const dist = nearest(x, z), y = dist > 95 ? -55 + rnd() * 130 : -75 + rnd() * 40;
      if (dist < 30) continue;
      const s = 1 + rnd() * rnd() * rnd() * (dist > 130 ? 24 : 7);
      d.position.set(x, track.terrain ? y : y - 8, z); d.scale.set(s, s * (0.55 + rnd() * 0.5), s * (0.6 + rnd() * 0.6)); d.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); d.updateMatrix();
      inst.setMatrixAt(n, d.matrix);
      inst.setColorAt(n, col.setScalar(0.6 + rnd() * 0.55));
      spin.set([(rnd() - 0.5) * 0.25, rnd() * 0.25, rnd() * 6.3], n * 3);
      n++;
    }
    inst.count = n;
    rock.setAttribute('spin', new THREE.InstancedBufferAttribute(spin, 3));
    inst.frustumCulled = false;
    group.add(inst);
  }

  // Raumstation: Frachtmodule und Antennenmasten auf Plattformen
  if (theme.station) {
    const metal = new THREE.MeshStandardMaterial({ color: 0x565080, roughness: 0.35, metalness: 0.8, flatShading: true });
    const light = c => new THREE.MeshBasicMaterial({ color: C(c).multiplyScalar(1.6) });
    const items = [
      [new THREE.CylinderGeometry(3, 3, 14, 8).rotateZ(Math.PI / 2), metal, 0], [new THREE.TorusGeometry(3.05, 0.16, 6, 8).rotateY(Math.PI / 2), light(theme.edgeR), 0],
      [new THREE.BoxGeometry(1, 46, 1).translate(0, 16, 0), metal, 1], [new THREE.BoxGeometry(0.22, 46, 0.22).translate(0.7, 16, 0.7), light(theme.edgeL), 1], [new THREE.SphereGeometry(0.9, 8, 6).translate(0, 40, 0), light(theme.edgeR), 1],
    ];
    const places = [[], []];
    for (let tries = 0; places[0].length + places[1].length < 70 && tries < 900; tries++) {
      const x = cx + (rnd() - 0.5) * (radius * 2 + 200), z = cz + (rnd() - 0.5) * (radius * 2 + 200);
      if (!clear(x, z, 22)) continue;
      places[rnd() < 0.62 ? 0 : 1].push({ x, z, y: -8 + rnd() * 9, r: rnd() * 6.3, s: 0.7 + rnd() * 0.8 });
    }
    for (const [geo, mat, kind] of items) {
      const inst = new THREE.InstancedMesh(geo, mat, places[kind].length);
      places[kind].forEach((p, i) => { d.position.set(p.x, p.y, p.z); d.rotation.set(0, p.r, 0); d.scale.setScalar(p.s); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); });
      group.add(inst);
    }
  }

  // Planet und Mond hängen weit draußen
  const sky = new THREE.Group();
  for (const [def, dist] of [[theme.planet, 1250], [theme.moon, 1100]]) {
    const p = planet(theme, def);
    p.position.set(...def.at).normalize().multiplyScalar(dist);
    sky.add(p);
  }
  // Funkelnde Sterne im Vordergrund
  const stars = [], phase = [];
  for (let i = 0; i < 700; i++) { const a = rnd() * 6.283, y = -0.35 + rnd() * 1.35, r = Math.sqrt(Math.max(0, 1 - y * y)); stars.push(Math.cos(a) * r * 1350, y * 1350, Math.sin(a) * r * 1350); phase.push(rnd() * 6.3); }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(stars, 3));
  sg.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 1));
  sky.add(new THREE.Points(sg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time },
    vertexShader: 'attribute float phase; uniform float time; varying float a; void main(){ a = pow(0.5+0.5*sin(time*1.7+phase*7.0), 3.0); gl_PointSize = 1.5 + 2.5*a; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying float a; void main(){ float r = length(gl_PointCoord-0.5); gl_FragColor = vec4(vec3(1.4)*(0.35+a)*smoothstep(0.5,0.1,r), 1.0); ${OUT} }`,
  })));

  // Sternschnuppen
  const comets = Array.from({ length: 3 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(2.2, 110, 6, 1, true).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C(theme.accent).multiplyScalar(1.8), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sky.add(m);
    return { m, every: 7 + i * 3.7, offset: i * 2.9 };
  });

  // Nordlicht-Schleier
  if (theme.aurora) for (let k = 0; k < 3; k++) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(900 - k * 90, 900 - k * 90, 320, 96, 1, true, k * 2.1, 2.4), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { time, c: { value: C(theme.neb[1]) }, c2: { value: C(theme.neb[0]) } },
      vertexShader: 'uniform float time; varying vec2 u; void main(){ u = uv; vec3 p = position; p.y += sin(uv.x*14.0 + time*0.25)*40.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0); }',
      fragmentShader: `uniform float time; uniform vec3 c, c2; varying vec2 u; ${NOISE}
        void main(){ float ray = noise2(vec2(u.x*90.0 + time*0.4, 0.0))*noise2(vec2(u.x*23.0 - time*0.15, 3.0));
          float a = ray * pow(1.0-u.y, 1.6) * smoothstep(0.0,0.12,u.y) * smoothstep(0.0,0.2,u.x) * smoothstep(1.0,0.8,u.x);
          gl_FragColor = vec4(mix(c, c2, u.y)*a*1.4, 1.0); ${OUT} }`,
    }));
    m.position.y = 130 + k * 55; sky.add(m);
  }
  sky.position.set(cx, 0, cz);
  group.add(sky);

  return {
    group,
    update(t, focus) {
      time.value = t;
      sky.position.set(focus.x, focus.y * 0.6, focus.z); // der Himmel bleibt in weiter Ferne
      for (const c of comets) {
        const cycle = Math.floor((t + c.offset) / c.every), u = ((t + c.offset) % c.every) / 1.6;
        c.m.visible = u < 1;
        if (!c.m.visible) continue;
        const a = cycle * 2.4 + c.offset, from = _a.set(Math.cos(a) * 900, 420 + 200 * Math.sin(cycle * 1.7), Math.sin(a) * 900);
        const to = _b.set(Math.cos(a + 0.55) * 900, from.y - 230, Math.sin(a + 0.55) * 900);
        c.m.position.lerpVectors(from, to, u);
        c.m.lookAt(_c.copy(sky.position).add(to));
        c.m.material.opacity = Math.sin(u * Math.PI) * 0.7;
      }
    },
  };
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
