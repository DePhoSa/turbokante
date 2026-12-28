// Zwei Browser fahren gleichzeitig: sehen sie sich, teilen sie Bestenliste und Ghost?
// Nutzt eine nachgebaute Firebase-Datenbank auf diesem Rechner (braucht "npm start").
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const data = {}, streams = [];
const walk = (parts, make) => parts.reduce((o, k) => o && (o[k] ??= make ? {} : undefined), data);
createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const parts = url.pathname.replace(/\.json$/, '').split('/').filter(Boolean);
  res.setHeader('access-control-allow-origin', '*'); res.setHeader('access-control-allow-methods', 'GET,PUT,DELETE');
  if (req.method === 'OPTIONS') return res.end();
  if (req.headers.accept === 'text/event-stream') {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write(`event: put\ndata: ${JSON.stringify({ path: '/', data: walk(parts) ?? null })}\n\n`);
    streams.push({ prefix: parts.join('/'), res });
    return;
  }
  let body = '';
  req.on('data', d => body += d);
  req.on('end', () => {
    if (req.method === 'PUT' || req.method === 'DELETE') {
      const value = req.method === 'PUT' ? JSON.parse(body) : null;
      if (typeof value === "object" && value?.at) value.at = Date.now();
      const parent = walk(parts.slice(0, -1), true), key = parts.at(-1);
      if (value === null) delete parent[key]; else parent[key] = value;
      const path = parts.join('/');
      for (const s of streams) if (path.startsWith(s.prefix + '/')) s.res.write(`event: put\ndata: ${JSON.stringify({ path: path.slice(s.prefix.length), data: value })}\n\n`);
    }
    res.end(JSON.stringify(walk(parts) ?? null));
  });
}).listen(8099);

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
async function driver(name) {
  const context = await browser.newContext({ viewport: { width: 640, height: 360 } });
  await context.route('**/js/net/config.js', r => r.fulfill({ contentType: 'text/javascript', body: "export const FIREBASE_URL = 'http://localhost:8099';" }));
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(name + ': ' + e.message));
  await page.goto('http://localhost:8080');
  await page.waitForTimeout(1500);
  await page.fill('input[type=text]', name);
  await page.click('button[type=submit]');
  await page.click('#m-race');
  await page.click('button.primary');
  return page;
}
const a = await driver('Fahrer A');
// Fahrer A fährt Nachtwerk komplett (mit dem Testfahrer am Steuer)
await a.evaluate(async () => {
  const app = window.turbokante;
  const { trackById } = await import('./js/tracks/index.js');
  const { Autopilot } = await import('./js/game/autopilot.js');
  await app.startRace(trackById('nachtwerk-2'));
  app.state = 'pause';
  const bot = new Autopilot(app.track.main.samples, false, { pace: 1.25, lat: 0.82 });
  while (!app.race.finished) { app.race.step(bot.input(app.race.car)); app.handleEvents(); }
});
await a.waitForTimeout(2000);
const b = await driver('Fahrer B');
for (const p of [a, b]) await p.evaluate(async () => {
  const app = window.turbokante, { trackById } = await import('./js/tracks/index.js');
  await app.startRace(trackById('nachtwerk-2'));
});
await a.keyboard.down('ArrowUp');
await b.waitForTimeout(6000);
for (const [name, p] of [['Fahrer A', a], ['Fahrer B', b]]) console.log(name, await p.evaluate(() => {
  const app = window.turbokante;
  return { live: [...app.view.others.keys()].filter(k => k.startsWith('live-')).length, ghosts: app.ghosts.map(g => g.name), führung: app.leader && `${app.leader.name} ${app.leader.time}` };
}));
await b.screenshot({ path: process.argv[2] || 'zweifahrer.png' });
console.log('Fehler:', errors.length ? errors : 'keine');
await browser.close();
process.exit(0);
