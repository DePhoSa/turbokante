// Nachbearbeitung in einem schlanken Durchgang: Leuchten um helle Stellen,
// Farbabstimmung, Randabdunklung und Tempo-Unschärfe.
import * as THREE from '../../vendor/three.module.min.js';

const VERT = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    const target = opts => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, ...opts });
    this.main = target({ samples: 4 });
    this.a = target({ depthBuffer: false }); this.b = target({ depthBuffer: false });
    this.bright = pass(`uniform sampler2D t; uniform vec2 px; uniform float threshold; varying vec2 v;
      void main(){ vec3 c = vec3(0.0);
        for (int x = -1; x <= 1; x += 2) for (int y = -1; y <= 1; y += 2) c += texture2D(t, v + px*vec2(x, y)).rgb;
        c *= 0.25; float l = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(min(c * max(l - threshold, 0.0) / max(l, 0.001), vec3(4.0)), 1.0); }`,
      { t: { value: null }, px: { value: new THREE.Vector2() }, threshold: { value: 0.9 } });
    this.blur = pass(`uniform sampler2D t; uniform vec2 dir; varying vec2 v;
      void main(){ vec3 c = texture2D(t, v).rgb * 0.227;
        c += (texture2D(t, v + dir*1.385).rgb + texture2D(t, v - dir*1.385).rgb) * 0.316;
        c += (texture2D(t, v + dir*3.231).rgb + texture2D(t, v - dir*3.231).rgb) * 0.070;
        gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, dir: { value: new THREE.Vector2() } });
    this.final = pass(`uniform sampler2D t, glow; uniform float speed, exposure, strength, saturation; varying vec2 v;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
      void main(){
        vec2 d = v - vec2(0.5, 0.52);
        float edge = dot(d, d);
        vec3 c = texture2D(t, v).rgb;
        if (speed > 0.001) { // nach außen verwischen, die Mitte bleibt scharf
          float k = speed * smoothstep(0.03, 0.4, edge);
          for (int i = 1; i <= 5; i++) c += texture2D(t, v - d * k * float(i) * 0.014).rgb;
          c /= 6.0;
        }
        c += texture2D(glow, v).rgb * strength;
        c = aces(c * exposure * 0.82);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, saturation);
        c = mix(c, c*c*(3.0-2.0*c), 0.18);           // etwas mehr Kontrast
        c *= 1.0 - edge * 0.42;
        gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0/2.2)), 1.0);
      }`, { t: { value: null }, glow: { value: null }, speed: { value: 0 }, exposure: { value: 1.1 }, strength: { value: 0.6 }, saturation: { value: 1.14 } });
  }

  setSize(w, h, samples) {
    if (this.main.samples !== samples) { this.main.samples = samples; this.main.dispose(); }
    this.main.setSize(w, h);
    this.w = Math.max(1, w >> 2); this.h = Math.max(1, h >> 2);
    this.a.setSize(this.w, this.h); this.b.setSize(this.w, this.h);
    this.bright.uniforms.px.value.set(1 / w, 1 / h);
  }

  draw(material, target) { this.quad.material = material; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }

  render(scene, camera, speed) {
    const r = this.r;
    r.setRenderTarget(this.main);
    r.render(scene, camera);
    this.bright.uniforms.t.value = this.main.texture;
    this.draw(this.bright, this.a);
    for (const spread of [1, 2.2]) {
      this.blur.uniforms.t.value = this.a.texture; this.blur.uniforms.dir.value.set(spread / this.w, 0); this.draw(this.blur, this.b);
      this.blur.uniforms.t.value = this.b.texture; this.blur.uniforms.dir.value.set(0, spread / this.h); this.draw(this.blur, this.a);
    }
    const u = this.final.uniforms;
    u.t.value = this.main.texture; u.glow.value = this.a.texture; u.speed.value = speed;
    this.draw(this.final, null);
  }
}
