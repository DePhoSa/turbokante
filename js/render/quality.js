// Automatischer Grafikmodus: schätzt den Rechner an der Grafikkarte ein, misst dann die
// Bildrate und regelt Auflösung und Stufe nach. Die gefundene Stufe wird gemerkt.
export const LEVELS = ['niedrig', 'mittel', 'hoch', 'ultra'];
export const QUALITY = {
  niedrig: { dpr: 1, scale: 0.75, shadows: false, post: false, detail: 0.35, sky: 512 },
  mittel: { dpr: 1, scale: 1, shadows: true, map: 1024, post: true, samples: 2, bloom: 4, detail: 0.6, sky: 768 },
  hoch: { dpr: 1.5, scale: 1, shadows: true, map: 2048, post: true, samples: 4, bloom: 5, detail: 0.85, sky: 1024, rays: true },
  ultra: { dpr: 2, scale: 1, shadows: true, map: 4096, post: true, samples: 4, bloom: 5, detail: 1, sky: 2048, rays: true, mirror: true },
};
const KEY = 'turbokante.gfx';

export function guessLevel(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return { level: 'niedrig', name };
  if (/rtx|radeon rx|radeon pro|apple m\d|arc\(tm\) a\d|gtx 1[06-9]/i.test(name)) return { level: 'hoch', name };
  return { level: 'mittel', name };
}

export class AutoQuality {
  constructor(gl) {
    const guess = guessLevel(gl);
    this.gpu = guess.name;
    let saved;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* egal */ }
    this.level = saved?.gpu === guess.name && LEVELS.includes(saved.level) ? saved.level : guess.level;
    this.ceiling = LEVELS.length - 1;
    this.scale = this.maxScale = 1;
    this.reset();
  }
  reset() { this.times = []; this.elapsed = 0; this.good = 0; this.warmup = 1.5; }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ gpu: this.gpu, level: this.level })); } catch { /* egal */ } }

  // pro Bild aufrufen; true, wenn sich etwas geändert hat
  tick(dt) {
    if (document.hidden || dt > 0.25 || dt <= 0) return false;
    if (this.warmup > 0) { this.warmup -= dt; return false; } // Laden und Shader-Übersetzen nicht mitzählen
    this.times.push(dt); this.elapsed += dt;
    if (this.elapsed < 2) return false;
    const sorted = this.times.sort((a, b) => a - b), median = sorted[sorted.length >> 1], slow = sorted[Math.floor(sorted.length * 0.9)];
    this.times = []; this.elapsed = 0;
    const i = LEVELS.indexOf(this.level);
    const floor = i ? 0.8 : 0.6; // so weit darf die Auflösung sinken, bevor die Stufe sinkt
    if (median > 1 / 50) {
      this.good = 0;
      if (this.scale > floor) { this.scale = Math.max(floor, this.scale - 0.2); this.maxScale = this.scale; }
      else if (i > 0) { this.ceiling = i - 1; this.level = LEVELS[i - 1]; this.scale = this.maxScale = 1; this.warmup = 1; this.save(); }
      else return false;
      return true;
    }
    if (slow < 1 / 55 && ++this.good >= 2) {
      this.good = 0;
      if (this.scale < this.maxScale) { this.scale = this.maxScale; return true; }
      if (i < this.ceiling && this.scale === 1) { this.level = LEVELS[i + 1]; this.warmup = 1; this.save(); return true; }
    }
    return false;
  }
}
