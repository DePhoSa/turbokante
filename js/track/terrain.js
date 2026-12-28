// Gelände rund um die Strecke: in Streckennähe flach, weiter außen Hügel bzw. Dünen.
// Physik und Grafik benutzen dieselben Höhen.
const HEIGHTS = { grass: 18, sand: 24, snow: 28 };
const STEP = 6, MARGIN = 520, FLAT = 26, RISE = 75;

const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = t => t * t * (3 - 2 * t);
export function noise2(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function makeTerrain(samples, surface) {
  const amp = HEIGHTS[surface] || 0;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const s of samples) { x0 = Math.min(x0, s.p.x); x1 = Math.max(x1, s.p.x); z0 = Math.min(z0, s.p.z); z1 = Math.max(z1, s.p.z); }
  x0 -= MARGIN; x1 += MARGIN; z0 -= MARGIN; z1 += MARGIN;
  const nx = Math.ceil((x1 - x0) / STEP) + 1, nz = Math.ceil((z1 - z0) / STEP) + 1;
  const h = new Float32Array(nx * nz);
  const near = samples.filter((_, i) => i % 3 === 0).map(s => [s.p.x, s.p.z]);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * STEP, z = z0 + j * STEP;
    let best = Infinity;
    for (const [px, pz] of near) { const d = (px - x) * (px - x) + (pz - z) * (pz - z); if (d < best) best = d; }
    const d = Math.sqrt(best);
    if (d <= FLAT) continue;
    const rise = smooth(Math.min(1, (d - FLAT) / RISE));
    const n = noise2(x / 70, z / 70) * 0.65 + noise2(x / 27, z / 27) * 0.25 + noise2(x / 190, z / 190) * 0.7;
    h[j * nx + i] = rise * amp * Math.max(0, n - 0.35);
  }
  const at = (i, j) => h[Math.max(0, Math.min(nz - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))];
  const height = (x, z) => {
    const fx = (x - x0) / STEP, fz = (z - z0) / STEP, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    // Dreiecke wie im sichtbaren Netz
    return u + v <= 1
      ? at(i, j) + (at(i + 1, j) - at(i, j)) * u + (at(i, j + 1) - at(i, j)) * v
      : at(i + 1, j + 1) + (at(i, j + 1) - at(i + 1, j + 1)) * (1 - u) + (at(i + 1, j) - at(i + 1, j + 1)) * (1 - v);
  };
  return { x0, z0, nx, nz, step: STEP, data: h, height };
}
