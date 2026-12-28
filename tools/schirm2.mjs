import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '.';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:8080');
await page.evaluate(() => localStorage.setItem('tk.profiles', JSON.stringify([{ id: 'ptest001', name: 'Fahrer A', color: '#27c4e8', stripe: 2, stats: { runs: 0, finishes: 0, meters: 0, seconds: 0 } }])));
await page.reload(); await page.waitForTimeout(2000);
const shots = [['morgenwiese-3', 7.5], ['brueckenschlag-2', 13.2], ['staubkessel-3', 15.6], ['frostgrat-2', 6], ['nachtwerk-2', 2.9]];
for (const [id, t] of shots) {
  await page.evaluate(async ([id, t]) => {
    const app = window.turbokante;
    const { trackById } = await import('./js/tracks/index.js');
    const { Autopilot } = await import('./js/game/autopilot.js');
    await app.startRace(trackById(id));
    const bot = new Autopilot(app.track.main.samples, app.track.closed, { pace: id === 'nachtwerk-2' ? 1.15 : 1.1 });
    for (let i = 0; i < (t + 3) * 200; i++) app.race.step(bot.input(app.race.car));
    app.race.events.length = 0; document.getElementById('center').textContent = '';
    app.snap(); app.view.updateCamera(app.race.car, app.pos, app.quat, 0.1, true);
    app.read = () => ({ throttle: 1, brake: 0, steer: 0 });
    for (let i = 0; i < 30; i++) app.view.updateCamera(app.race.car, app.pos, app.quat, 0.1);
  }, [id, t]);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/t-${id}.png` });
}
// Komplette Fahrt: Zielbildschirm, Bestenliste, eigener Ghost
await page.evaluate(async () => {
  const app = window.turbokante;
  const { trackById } = await import('./js/tracks/index.js');
  const { Autopilot } = await import('./js/game/autopilot.js');
  app.state = 'pause';
  await app.startRace(trackById('nachtwerk-2'));
  app.state = 'pause';
  const bot = new Autopilot(app.track.main.samples, false, { pace: 1.15 });
  while (!app.race.finished) { app.race.step(bot.input(app.race.car)); app.handleEvents(); }
  app.state = 'race'; app.read = () => ({ throttle: 0, brake: 0, steer: 0 });
});
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/z-ziel.png` });
console.log('Zeit/Frames', await page.evaluate(() => [window.turbokante.race.time, window.turbokante.ghosts.map(g => g.name)]));
console.log('Fehler:', errors.length ? errors.slice(0, 8) : 'keine');
await browser.close();
