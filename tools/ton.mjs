// Prüft, dass Menü und Rennen hörbar sind und nichts übersteuert (braucht "npm start").
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('TUNNEL')) errors.push(m.text()); });
await page.goto('http://localhost:8080');
await page.evaluate(() => localStorage.setItem('tk.profiles', JSON.stringify([{ id: 'ptest001', name: 'Fahrer A', color: '#27c4e8', stripe: 2, stats: {} }])));
await page.reload(); await page.waitForTimeout(1500);
await page.mouse.click(600, 20);
const level = (sec) => page.evaluate(async sec => {
  const s = window.turbokante.sound, a = s.ctx.createAnalyser(); a.fftSize = 2048; s.master.connect(a);
  const d = new Float32Array(2048); let peak = 0, sum = 0, n = 0;
  for (let i = 0; i < sec * 20; i++) {
    await new Promise(r => setTimeout(r, 50));
    a.getFloatTimeDomainData(d);
    for (const x of d) { peak = Math.max(peak, Math.abs(x)); sum += x * x; n++; }
  }
  return { state: s.ctx.state, mode: s.mode, rms: +Math.sqrt(sum / n).toFixed(3), peak: +peak.toFixed(2), gang: s.gear };
}, sec);
console.log('Menü', await level(4));
await page.evaluate(async () => { const { trackById } = await import('./js/tracks/index.js'); await window.turbokante.startRace(trackById('morgenwiese')); });
await page.waitForTimeout(3500);
await page.keyboard.down('ArrowUp');
console.log('Vollgas', await level(5));
await page.keyboard.down('ArrowRight'); await page.keyboard.down('ArrowDown');
console.log('Drift', await level(1.5));
await page.evaluate(() => { const s = window.turbokante.sound; s.land(1); s.crash(35); for (const n of ['turbo', 'respawn', 'finish', 'click', 'hover', 'go', 'checkpoint']) s.play(n); });
console.log('Alles zugleich', await level(1));
console.log('Fehler:', errors.length ? errors.slice(0, 8) : 'keine');
await browser.close();
