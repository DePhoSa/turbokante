// Nachbearbeitung: mehrstufiges Leuchten, Tempo-Unschärfe mit Farbsäumen, Sternstreifen,
// Lichtstrahlen und Linsenreflexe (nur auf starken Rechnern), Filmkorn und Randabdunklung.
import * as THREE from '../../vendor/three.module.min.js';

const VERT = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (fragmentShader, uniforms, extra) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
const LEVELS = 5;

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    const target = opts => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, ...opts });
    this.main = target({ samples: 4 });
    this.mips = Array.from({ length: LEVELS }, () => target({ depthBuffer: false }));
    this.rays = target({ depthBuffer: false });
    // Verkleinern (13 Abtastungen sind nicht nötig, 4 reichen); beim ersten Schritt nur helle Teile
    this.down = pass(`uniform sampler2D t; uniform vec2 px; uniform float threshold; varying vec2 v;
      void main(){ vec3 c = vec3(0.0);
        for (int x = -1; x <= 1; x += 2) for (int y = -1; y <= 1; y += 2) c += min(texture2D(t, v + px*vec2(x, y)).rgb, vec3(12.0));
        c *= 0.25;
        if (threshold > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= max(l - threshold, 0.0) / max(l, 0.001); }
        gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, threshold: { value: 0 } });
    this.up = pass(`uniform sampler2D t; uniform vec2 px; varying vec2 v;
      void main(){ vec3 c = texture2D(t, v).rgb*4.0;
        c += (texture2D(t, v+vec2(px.x,0)).rgb + texture2D(t, v-vec2(px.x,0)).rgb + texture2D(t, v+vec2(0,px.y)).rgb + texture2D(t, v-vec2(0,px.y)).rgb)*2.0;
        c += texture2D(t, v+px).rgb + texture2D(t, v-px).rgb + texture2D(t, v+vec2(px.x,-px.y)).rgb + texture2D(t, v-vec2(px.x,-px.y)).rgb;
        gl_FragColor = vec4(c/16.0*0.85, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.ray = pass(`uniform sampler2D t; uniform vec2 sun; varying vec2 v;
      void main(){ vec2 p = v, d = (v - sun) / 28.0; vec3 c = vec3(0.0); float w = 1.0;
        for (int i = 0; i < 28; i++) { p -= d; c += texture2D(t, p).rgb * w; w *= 0.93; }
        gl_FragColor = vec4(c/13.0, 1.0); }`, { t: { value: null }, sun: { value: new THREE.Vector2() } });
    this.final = pass(`uniform sampler2D t, glow, rays; uniform float speed, strength, time, flash, sunOn, aspect; uniform vec2 sun; uniform vec3 sunColor, flashColor; varying vec2 v;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
      float h(vec2 p){ p = fract(p*vec2(123.34, 345.45)); p += dot(p, p+34.345); return fract(p.x*p.y); }
      void main(){
        vec2 d = v - vec2(0.5, 0.52);
        float edge = dot(d, d);
        float k = speed * smoothstep(0.02, 0.4, edge);
        vec2 ab = d * (0.0015 + speed*0.007) * smoothstep(0.02, 0.3, edge);
        vec3 c = vec3(texture2D(t, v - ab).r, texture2D(t, v).g, texture2D(t, v + ab).b);
        if (speed > 0.001) { // nach außen verwischen, die Mitte bleibt scharf
          for (int i = 1; i <= 6; i++) c += texture2D(t, v - d * k * float(i) * 0.012).rgb;
          c /= 7.0;
          float a = atan(d.y, d.x*aspect), s = h(vec2(floor(a*90.0), floor(time*18.0)));
          c += vec3(0.6, 0.8, 1.0) * step(0.93, s) * smoothstep(0.12, 0.45, edge) * max(speed - 0.25, 0.0) * 0.35;
        }
        c += texture2D(glow, v).rgb * strength;
        if (sunOn > 0.0) {
          c += texture2D(rays, v).rgb * sunColor * sunOn * 0.55;
          vec2 q = vec2((v.x - sun.x)*aspect, v.y - sun.y);
          float vis = sunOn * smoothstep(0.6, 2.5, dot(texture2D(t, clamp(sun, 0.001, 0.999)).rgb, vec3(0.333)));
          c += sunColor * vis * (exp(-abs(q.y)*90.0) * exp(-abs(q.x)*3.0) * 0.5);       // Lichtstreifen
          for (int i = 1; i <= 4; i++) {                                                // Linsenreflexe
            vec2 g = mix(sun, vec2(0.5), float(i)*0.55); vec2 gq = vec2((v.x-g.x)*aspect, v.y-g.y);
            c += sunColor * vis * smoothstep(0.012, 0.0, abs(length(gq) - 0.018*float(i))) * 0.08;
          }
        }
        c += flashColor * flash * smoothstep(0.05, 0.5, edge);
        c = aces(c * 0.95);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, 1.14);
        c = mix(c, c*c*(3.0-2.0*c), 0.16);
        c *= 1.0 - edge * 0.45;
        c = pow(max(c, 0.0), vec3(1.0/2.2));
        c += (h(v*911.0 + fract(time)) - 0.5) / 90.0;
        gl_FragColor = vec4(c, 1.0);
      }`, { t: { value: null }, glow: { value: null }, rays: { value: null }, speed: { value: 0 }, strength: { value: 0.62 }, time: { value: 0 }, flash: { value: 0 },
      sunOn: { value: 0 }, aspect: { value: 1.77 }, sun: { value: new THREE.Vector2() }, sunColor: { value: new THREE.Color() }, flashColor: { value: new THREE.Color() } });
  }

  setSize(w, h, samples, levels) {
    this.levels = levels;
    if (this.main.samples !== samples) { this.main.samples = samples; this.main.dispose(); }
    this.main.setSize(w, h);
    this.mips.forEach((m, i) => m.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
    this.rays.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    this.final.uniforms.aspect.value = w / Math.max(1, h);
  }

  draw(material, target) { this.quad.material = material; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }

  render(scene, camera, { speed, sun, rays, time }) {
    const r = this.r, u = this.final.uniforms, mips = this.mips.slice(0, this.levels);
    r.setRenderTarget(this.main);
    r.render(scene, camera);
    let src = this.main;
    for (const [i, m] of mips.entries()) {
      this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.threshold.value = i ? 0 : 0.85;
      this.draw(this.down, m); src = m;
    }
    u.sunOn.value = 0;
    if (rays && sun) {
      this.ray.uniforms.t.value = mips[1].texture; this.ray.uniforms.sun.value.set(sun.x, sun.y);
      this.draw(this.ray, this.rays);
      u.sun.value.set(sun.x, sun.y); u.sunOn.value = sun.k;
    }
    r.autoClear = false;
    for (let i = mips.length - 1; i > 0; i--) {
      this.up.uniforms.t.value = mips[i].texture; this.up.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height);
      this.draw(this.up, mips[i - 1]);
    }
    r.autoClear = true;
    u.t.value = this.main.texture; u.glow.value = mips[0].texture; u.rays.value = this.rays.texture; u.speed.value = speed; u.time.value = time;
    this.draw(this.final, null);
  }
}
