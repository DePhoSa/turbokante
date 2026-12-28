import { Vector3, Quaternion } from './core/three.js';
import { buildTrack } from './track/builder.js';
import { Race, SAMPLE_STEPS } from './game/race.js';
import { DT } from './physics/tuning.js';
import { medalFor } from './game/medals.js';
import { TRACKS } from './tracks/index.js';
import BOTS from './tracks/testfahrer-daten.js';
import { View } from './render/view.js';
import { Sound } from './audio.js';
import { initInput, rumble } from './input.js';
import { Net } from './net/backend.js';
import { profiles, settings } from './net/store.js';
import { encodeGhost, decodeGhost } from './net/ghostcode.js';
import * as menus from './ui/menus.js';
import { el, formatTime, drawMap } from './ui/dom.js';

const $ = id => document.getElementById(id);
const FRAME = DT * SAMPLE_STEPS;

class App {
  constructor() {
    this.view = new View($('view'));
    this.sound = new Sound();
    this.net = new Net();
    this.cache = new Map();
    this.state = 'menu';
    this.ghosts = [];
    this.peers = [];
    this.prevPos = new Vector3(); this.prevQuat = new Quaternion();
    this.pos = new Vector3(); this.quat = new Quaternion();
    const s = settings.get();
    this.view.setQuality(s.quality);
    this.view.camMode = s.camera;
    this.sound.setVolume(s.sound); this.sound.setMusicVolume(s.music ?? 0.5);
    this.read = initInput(a => this.action(a));
    for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => this.sound.start(), { once: false });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'race') this.pause(); });
  }

  build(def) {
    let t = this.cache.get(def.id);
    if (!t) this.cache.set(def.id, t = buildTrack(def));
    return t;
  }

  // Strecke in die 3D-Ansicht laden (auch als Menü-Hintergrund)
  preview(def) {
    if (this.track?.def === def) return;
    this.track = this.build(def);
    this.view.load(this.track);
    this.race = new Race(this.track);
    this.refreshCar();
  }

  refreshCar() {
    const p = profiles.active();
    this.showCar(p?.color || '#ff5a36', p?.stripe || 1);
  }
  showCar(color, stripe) {
    this.view.setPlayer(color, stripe);
    this.snap();
    this.view.updatePlayer(this.race.car, this.pos, this.quat, {}, 1);
  }
  snap() {
    const c = this.race.car;
    this.prevPos.copy(c.pos); this.pos.copy(c.pos); this.prevQuat.copy(c.quat); this.quat.copy(c.quat);
  }

  async startRace(def) {
    this.preview(def);
    menus.clear();
    this.sound.start();
    this.profile = profiles.active();
    $('hud').hidden = false;
    this.stopLive();
    this.restart();
    await this.loadGhosts();
  }

  async loadGhosts() {
    const def = this.track.def, want = settings.get().ghosts, token = this.ghostToken = {};
    const list = await this.net.leaderboard(def.id);
    const picked = [];
    const own = list.find(r => r.id === this.profile.id);
    if (own && want.own) picked.push({ ...own, label: 'Meine Bestzeit', color: '#ffffff' });
    if (want.top) picked.push(...list.filter(r => r.id !== this.profile.id).slice(0, 3).map(r => ({ ...r, label: r.name })));
    const ghosts = [];
    for (const r of picked) {
      const frames = decodeGhost(await this.net.ghost(def.id, r));
      if (frames?.length) ghosts.push({ key: 'g-' + r.id, id: r.id, name: r.label, color: r.color, frames, time: r.time, splits: r.splits });
    }
    const bot = BOTS[def.id];
    if (bot && want.bot) ghosts.push({ key: 'bot', name: 'Testfahrer', color: '#3fe0d0', frames: bot.frames, time: bot.time, splits: bot.splits });
    if (token !== this.ghostToken || this.track.def !== def) return;
    this.clearGhosts();
    this.ghosts = ghosts;
    // Vergleichszeit für die Anzeige: eigene Bestzeit, sonst der Führende
    this.reference = own?.splits?.length ? own.splits : list[0]?.splits || bot?.splits;
    this.best = own?.time;
    this.leader = list[0];
  }

  clearGhosts() { for (const g of this.ghosts) this.view.removeOther(g.key); this.ghosts = []; }

  startLive() {
    const live = this.net.live;
    if (!live || this.unlisten) return;
    this.unlisten = live.listen(peers => { this.peers = peers.filter(p => p.track === this.track.def.id); }, this.track.def.id) || (() => {});
  }
  stopLive() {
    this.unlisten?.(); this.unlisten = null;
    this.net.live?.leave();
    for (const id of [...this.view.others.keys()]) if (id.startsWith('live-')) this.view.removeOther(id);
    this.peers = [];
  }

  restart() {
    this.race.restart();
    this.view.effects.clear();
    this.accumulator = 0;
    this.state = 'race';
    this.submitted = false;
    this.toastUntil = 0;
    $('hud').hidden = false;
    $('delta').textContent = ''; $('delta').className = '';
    $('center').textContent = '3';
    menus.clear();
    document.activeElement?.blur();
    this.snap();
    this.view.updateCamera(this.race.car, this.pos, this.quat, 0.016, true);
    this.startLive();
    this.sound.play('count');
    this.profile.stats.runs++;
  }

  pause() { if (this.state !== 'race' || this.race.finished) return; this.state = 'pause'; menus.pauseMenu(this); }
  resume() { this.state = 'race'; menus.clear(); document.activeElement?.blur(); }
  leaveRace() {
    this.state = 'menu';
    $('hud').hidden = true;
    this.ghostToken = null;
    this.clearGhosts();
    this.stopLive();
    profiles.update(this.profile);
    menus.trackSelect(this, this.track.def.id);
  }

  action(a) {
    if (a === 'mute') { this.sound.toggleMute(); return true; }
    if (this.state === 'menu') return false;
    if (a === 'camera') { this.view.camMode = (this.view.camMode + 1) % 3; settings.set({ camera: this.view.camMode }); }
    else if (a === 'restart') this.restart();
    else if (a === 'pause') { this.state === 'pause' ? this.resume() : this.state === 'race' && !this.race.finished ? this.pause() : this.leaveRace(); }
    else if (a === 'respawn' && this.state === 'race') { this.race.respawn(); this.handleEvents(); this.snap(); }
    return true;
  }

  toast(text, seconds = 2.5) { $('toast').textContent = text; this.toastUntil = performance.now() + seconds * 1000; }

  handleEvents() {
    const race = this.race;
    for (const e of race.events) {
      if (e.type === 'count') { $('center').textContent = String(e.n); this.sound.play('count'); }
      if (e.type === 'go') { $('center').textContent = 'LOS!'; this.goUntil = performance.now() + 700; this.sound.play('go'); }
      if (e.type === 'checkpoint' || e.type === 'lap') {
        this.sound.play('checkpoint');
        this.showDelta(e.index, e.time);
        if (e.type === 'lap') this.toast(`Runde ${race.lap + 1} von ${this.track.laps}`);
      }
      if (e.type === 'finish') this.finish();
      if (e.type === 'fell') this.toast('Abgestürzt! Zurück zum Checkpoint.');
    }
    race.events.length = 0;
  }

  showDelta(i, time) {
    const ref = this.reference?.[i], d = $('delta');
    if (!Number.isFinite(ref)) { d.className = ''; d.textContent = formatTime(time); }
    else {
      const diff = time - ref;
      d.className = diff > 0 ? 'plus' : 'minus';
      d.textContent = `${diff > 0 ? '+' : '−'}${(Math.abs(diff) / 1000).toFixed(2)}`;
    }
    this.deltaUntil = performance.now() + 2500;
  }

  finish() {
    if (this.submitted) return;
    this.submitted = true;
    const race = this.race, def = this.track.def, p = this.profile;
    const previous = menus.ownBest(def.id, p);
    const reference = this.reference;
    p.stats.finishes++;
    profiles.update(p);
    let saved = Promise.resolve(true);
    if (previous === undefined || race.time < previous) {
      const rec = { id: p.id, name: p.name, color: p.color, time: race.time, splits: race.splits.slice(), date: Date.now() };
      saved = this.net.submit(def.id, rec, encodeGhost(race.frames));
      this.best = race.time;
    }
    this.showDelta(race.splits.length - 1, race.time);
    this.sound.play('finish');
    const result = { def, time: race.time, previous, medal: medalFor(race.time, BOTS[def.id]), splits: race.splits.slice(), reference, profile: p, saved };
    const token = this.finishToken = {};
    setTimeout(() => {
      if (token !== this.finishToken || this.state !== 'race' || !this.race.finished) return;
      menus.finishScreen(this, result);
    }, 1200);
    // neue Ghosts auch dann laden, wenn man sofort mit Enter neu startet
    saved.then(() => { if (this.state !== 'menu') this.loadGhosts(); });
  }

  // Ghosts laufen exakt nach der Rennuhr
  updateGhosts(t, dt) {
    for (const g of this.ghosts) {
      const o = this.view.other(g.key, g.name, g.color);
      const f = Math.max(0, t / FRAME), i = Math.min(g.frames.length - 1, Math.floor(f)), j = Math.min(g.frames.length - 1, i + 1), k = f - Math.floor(f);
      const a = g.frames[i], b = g.frames[j], before = g.frames[Math.max(0, i - 1)], after = g.frames[Math.min(g.frames.length - 1, j + 1)];
      _a.set(a[0], a[1], a[2]); _b.set(b[0], b[1], b[2]);
      const step = _a.distanceTo(_b);
      if (step > 20) o.root.position.copy(_b); // Rücksetzen: springen statt gleiten
      else for (let n = 0; n < 3; n++) { // weiche Kurve durch die Aufnahmepunkte
        const p0 = Math.abs(before[n] - a[n]) > 20 ? a[n] : before[n], p3 = Math.abs(after[n] - b[n]) > 20 ? b[n] : after[n];
        o.root.position.setComponent(n, 0.5 * (2 * a[n] + (b[n] - p0) * k + (2 * p0 - 5 * a[n] + 4 * b[n] - p3) * k * k + (3 * a[n] - p0 - 3 * b[n] + p3) * k * k * k));
      }
      o.root.quaternion.set(a[3], a[4], a[5], a[6]).slerp(_q.set(b[3], b[4], b[5], b[6]), k);
      // Vorderräder zeigen in die Kurve, alle Räder rollen passend zum Tempo
      _q.set(a[3], a[4], a[5], a[6]).invert().multiply(_q2.set(b[3], b[4], b[5], b[6]));
      const steer = step > 20 ? 0 : Math.max(-0.42, Math.min(0.42, _q.y * 2 / FRAME * 0.4));
      this.spinWheels(o, step / FRAME, steer, dt);
      // wie ein Geist: nah am eigenen Auto durchsichtiger, aber nie ganz weg
      const near = Math.min(1, o.root.position.distanceTo(this.pos) / 8);
      for (const mat of o.materials) mat.opacity = 0.18 + 0.42 * near;
      o.tag.visible = near > 0.6;
      o.root.visible = t * 1000 < g.time + 1500;
    }
  }

  spinWheels(o, speed, steer, dt) {
    o.roll = (o.roll || 0) + Math.min(speed, 130) * dt / 0.38;
    for (const w of o.wheels) { w.spin.rotation.x = o.roll; if (w.front) w.pivot.rotation.y = steer; }
  }

  updatePeers(dt, now) {
    const seen = new Set();
    for (const p of this.peers) {
      if (!Array.isArray(p.p) || !Array.isArray(p.q) || ![...p.p, ...p.q].every(Number.isFinite)) continue;
      const id = 'live-' + p.key;
      seen.add(id);
      const color = /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#ffc43d';
      const isNew = !this.view.others.has(id);
      const o = this.view.other(id, `● ${String(p.name).slice(0, 16)}`, color);
      // Zwischen zwei Meldungen mit dem gemeldeten Tempo weiterrechnen, sonst ruckelt und hinkt der andere
      const v = Array.isArray(p.v) && p.v.length === 3 && p.v.every(x => Number.isFinite(x) && Math.abs(x) < 200) ? p.v : [0, 0, 0];
      const stamp = p.p.join();
      if (o.stamp !== stamp) { o.stamp = stamp; o.since = now; }
      const ahead = Math.min(0.4, (now - o.since) / 1000 + 0.1);
      _a.set(p.p[0] + v[0] * ahead, p.p[1] + v[1] * ahead, p.p[2] + v[2] * ahead);
      if (isNew || o.root.position.distanceToSquared(_a) > 900) o.root.position.copy(_a);
      else { o.root.position.addScaledVector(_b.set(v[0], v[1], v[2]), dt); o.root.position.lerp(_a, 1 - Math.exp(-dt * 9)); }
      this.spinWheels(o, Math.hypot(...v), 0, dt);
      o.root.quaternion.slerp(_q.set(p.q[0], p.q[1], p.q[2], p.q[3]).normalize(), 1 - Math.exp(-dt * 12));
    }
    for (const id of [...this.view.others.keys()]) if (id.startsWith('live-') && !seen.has(id)) this.view.removeOther(id);

    const live = this.net.live;
    if (live && now - (this.lastSend || 0) > 66) {
      this.lastSend = now;
      const c = this.race.car, r = v => Math.round(v * 100) / 100;
      live.send({ track: this.track.def.id, name: this.profile.name, color: this.profile.color, p: c.pos.toArray().map(r), v: c.vel.toArray().map(r), q: c.quat.toArray().map(r) }, this.track.def.id);
    }
  }

  hud(now, input) {
    const race = this.race, car = race.car, track = this.track;
    $('time').textContent = formatTime(race.time);
    $('speed').textContent = String(Math.round(car.speed() * 3.6));
    $('gear').textContent = car.vel.dot(car.forward(_a)) < -1 ? 'R' : String(this.sound.gear || 1);
    $('lap').textContent = track.closed ? `Runde ${Math.min(race.lap + 1, track.laps)}/${track.laps}` : 'A → B';
    $('cp').textContent = `Checkpoint ${race.cp}/${track.checkpoints.length}`;
    this.view.progress(race.cp);
    $('best').textContent = [this.best ? `Bestzeit ${formatTime(this.best)}` : '', this.leader ? `Führung ${formatTime(this.leader.time)} ${this.leader.name}` : ''].filter(Boolean).join(' · ');
    const keys = { l: input.steer < -0.2, r: input.steer > 0.2, u: input.throttle > 0.2, d: input.brake > 0.2 };
    for (const i of $('pedals').children) i.classList.toggle('on', keys[i.dataset.k]);
    if (now > (this.goUntil || 0) && race.countSteps === 0) $('center').textContent = '';
    if (now > (this.deltaUntil || 0) && !race.finished) { $('delta').textContent = ''; $('delta').className = ''; }
    if (now > this.toastUntil) $('toast').textContent = car.up(_a).y < 0.2 && car.speed() < 8 ? 'Festgefahren? Rücktaste oder Enter.' : '';
    drawMap($('map'), track, [
      ...this.ghosts.map(g => ({ p: this.view.others.get(g.key)?.root.position, color: g.color, r: 4 })),
      ...[...this.view.others].filter(([id]) => id.startsWith('live-')).map(([, o]) => ({ p: o.root.position, color: '#fff', r: 5 })),
      { p: car.pos, color: this.profile.color, r: 7 },
    ].filter(d => d.p));
  }

  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    const dt = Math.min(0.1, (now - (this.last || now)) / 1000);
    const real = (now - (this.last || now)) / 1000;
    this.last = now;
    const race = this.race, car = race.car;
    if (this.state === 'race') {
      this.view.adapt(real);
      const input = this.read();
      this.accumulator += dt;
      while (this.accumulator >= DT) {
        this.prevPos.copy(car.pos); this.prevQuat.copy(car.quat);
        race.step(input);
        this.accumulator -= DT;
        if (race.countSteps === 0 && !race.finished) { this.profile.stats.seconds += DT; this.profile.stats.meters += car.speed() * DT; }
        if (car.impact > 12 && now - (this.lastCrash || 0) > 250) { this.lastCrash = now; this.sound.crash(car.impact); rumble(Math.min(1, car.impact / 30), 180); }
        if (race.events.length) { const jumped = race.events.some(e => e.type === 'respawn' || e.type === 'fell'); this.handleEvents(); if (jumped) { this.snap(); this.sound.play('respawn'); } }
      }
      const k = this.accumulator / DT;
      this.pos.lerpVectors(this.prevPos, car.pos, k);
      this.quat.copy(this.prevQuat).slerp(car.quat, k);
      this.view.updatePlayer(car, this.pos, this.quat, input, dt);
      this.view.effects.car(car);
      this.view.updateCamera(car, this.pos, this.quat, dt);
      const clock = race.countSteps ? 0 : race.finished ? (this.finishClock = (this.finishClock || race.time / 1000) + dt) : (this.finishClock = null, Math.max(0, (race.steps - 1) * DT + this.accumulator));
      this.updateGhosts(clock, dt);
      this.updatePeers(dt, now);
      this.sound.car(car, input.throttle, true, input.brake);
      this.hud(now, input);
    } else {
      this.sound.car(car, 0, false);
      if (this.state === 'menu') {
        this.view.orbit(this.pos, now / 1000, 6.2);
        this.view.progress(0);
        this.track.collider.movers.forEach(m => m.setTime(now / 1000));
      }
    }
    this.view.render(dt, this.pos);
  }

  async run() {
    this.preview(TRACKS[0]);
    requestAnimationFrame(t => this.frame(t));
    menus.mainMenu(this);
    await this.net.init();
    // Menü neu zeichnen, falls sich die Anzeige "online" geändert hat
    const status = document.querySelector('.status');
    if (status) status.textContent = this.net.label;
  }
}

const _a = new Vector3(), _b = new Vector3(), _q = new Quaternion(), _q2 = new Quaternion();
const app = new App();
window.turbokante = app;
app.run().catch(e => { document.body.append(el('pre', { style: 'position:fixed;top:0;left:0;color:#f88;z-index:9' }, String(e.stack || e))); });
