// Alle Geräusche und die Musik entstehen live im Browser, es gibt keine Tondateien.
// Aufbau: Effekte, Menütöne und Musik laufen über eigene Regler in einen Begrenzer,
// ein künstlicher Hall liefert die Weite ("Weltraum").
import { Music } from './music.js';

const GEARS = [0, 62, 112, 165, 225, 295, 460]; // km/h
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export class Sound {
  constructor() {
    this.ctx = null; this.volume = 0.6; this.musicVolume = 0.5; this.muted = false;
    this.gear = 1; this.rpm = 0.2; this.prev = { air: 0, turbo: 0, throttle: 0, gear: 1 };
  }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = this.ctx = new C({ latencyHint: 'interactive' });

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.22;
    comp.connect(ctx.destination);
    this.master = this.gain(this.muted ? 0 : 1, comp);
    this.sfx = this.gain(this.volume, this.master);
    this.musicBus = this.gain(this.musicVolume * 1.3, this.master);

    // Hall: abklingendes Rauschen als Raumantwort
    const reverb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
    reverb.buffer = ir;
    reverb.connect(this.gain(0.32, this.master));
    this.reverb = reverb;

    const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = noise;

    this.buildEngine();
    this.skid = this.loop('bandpass', 1150, 7);
    this.skid2 = this.loop('bandpass', 2300, 12);
    this.squeal = this.osc('sawtooth', 620, this.filter('bandpass', 1500, 6, this.skid.g));
    this.squeal.gain.gain.value = 0.12;
    this.wind = this.loop('bandpass', 500, 0.7);
    this.windHigh = this.loop('highpass', 2600, 0.5);
    this.rumble = this.loop('lowpass', 190, 1.2);
    this.grit = this.loop('bandpass', 2600, 1.4);

    this.music = new Music(ctx, this.musicBus, reverb, noise);
    this.music.setMode(this.mode || 'menu');
    this.bindMenuSounds();
    // im Hintergrund-Tab schweigt alles
    document.addEventListener('visibilitychange', () => document.hidden ? ctx.suspend() : ctx.resume());
  }

  gain(v, to) { const g = this.ctx.createGain(); g.gain.value = v; g.connect(to); return g; }
  filter(type, freq, q, to) { const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.connect(to); return f; }
  loop(type, freq, q) {
    const g = this.gain(0, this.sfx), f = this.filter(type, freq, q, g), s = this.ctx.createBufferSource();
    s.buffer = this.noise; s.loop = true; s.connect(f); s.start(0, Math.random() * 2);
    return { g, f };
  }
  osc(type, freq, to, level = 1) {
    const o = this.ctx.createOscillator(), gain = this.gain(level, to);
    o.type = type; o.frequency.value = freq; o.connect(gain); o.start();
    return { o, gain };
  }

  // Motor: Zündfolge mit Obertönen, leichte Verzerrung, Bass darunter, Turbinenpfeifen darüber
  buildEngine() {
    const ctx = this.ctx;
    this.engine = this.gain(0, this.sfx);
    this.engineFilter = this.filter('lowpass', 900, 1.6, this.engine);
    const shaper = ctx.createWaveShaper(), curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(2.2 * x + 0.25 * x * x) * 0.9; }
    shaper.curve = curve; shaper.oversample = '2x';
    shaper.connect(this.filter('peaking', 340, 1.1, this.engineFilter));
    const drive = this.gain(0.8, shaper);

    const harmonics = [0, 1, 0.72, 0.5, 0.62, 0.3, 0.34, 0.16, 0.22, 0.1, 0.12, 0.06, 0.08];
    const wave = ctx.createPeriodicWave(new Float32Array(harmonics.length), Float32Array.from(harmonics));
    this.cyl = [[1, 0.42, -4], [1, 0.34, 7], [0.5, 0.5, 0]].map(([mult, level, detune]) => {
      const v = this.osc('sine', 60 * mult, drive, level);
      v.o.setPeriodicWave(wave); v.o.detune.value = detune;
      return { o: v.o, mult };
    });
    this.sub = this.osc('sine', 40, this.engine, 0.55);
    this.whine = this.osc('triangle', 600, this.engine, 0);
    // unruhiger Leerlauf: die Lautstärke flattert im Takt der halben Drehzahl
    this.flutter = this.ctx.createOscillator(); this.flutter.frequency.value = 15;
    this.flutterDepth = this.gain(0, drive.gain);
    this.flutter.connect(this.flutterDepth); this.flutter.start();
  }

  setVolume(v) { this.volume = v; this.muted = false; if (this.ctx) { this.sfx.gain.value = v; this.master.gain.value = 1; } }
  setMusicVolume(v) { this.musicVolume = v; if (this.ctx) this.musicBus.gain.value = v * 1.3; }
  toggleMute() { this.muted = !this.muted; if (this.ctx) this.master.gain.value = this.muted ? 0 : 1; }
  setMode(mode) { if (mode === this.mode) return; this.mode = mode; this.music?.setMode(mode); }

  car(car, throttle, active, brake = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, set = (p, v, tc = 0.035) => p.setTargetAtTime(v, t, tc);
    this.setMode(active ? 'race' : 'menu');
    if (!active) {
      for (const g of [this.engine, this.skid.g, this.skid2.g, this.wind.g, this.windHigh.g, this.rumble.g, this.grit.g]) set(g.gain, 0, 0.08);
      this.prev.air = 0;
      return;
    }
    const v = car.speed() * 3.6, p = this.prev;
    let g = p.gear;
    while (g < 6 && v > GEARS[g]) g++;
    while (g > 1 && v < GEARS[g - 1] - 8) g--; // etwas Abstand, damit der Gang nicht pendelt
    this.gear = g;

    const low = GEARS[g - 1] * 0.55;
    const want = car.grounded ? 0.22 + 0.78 * clamp((v - low) / (GEARS[g] - low), 0, 1.08) : throttle ? 1.12 : 0.55;
    this.rpm += (want - this.rpm) * (car.grounded ? 0.35 : 0.08);
    const rpm = this.rpm;
    const freq = 38 + rpm * 118 + g * 5;
    for (const c of this.cyl) set(c.o.frequency, freq * c.mult, 0.02);
    set(this.sub.o.frequency, freq * 0.5);
    set(this.whine.o.frequency, 500 + v * 7 + rpm * 500);
    set(this.whine.gain.gain, 0.012 + clamp((v - 120) / 300) * 0.045);
    set(this.flutter.frequency, freq * 0.25);
    set(this.flutterDepth.gain, 0.35 * clamp(1 - v / 90));
    set(this.engineFilter.frequency, 420 + rpm * 1500 + throttle * 1500 + v * 2);
    set(this.engine.gain, 0.12 + throttle * 0.1);

    if (g > p.gear && car.grounded) this.shift();
    if (p.throttle > 0.5 && throttle < 0.1 && rpm > 0.7) this.crackle();
    p.gear = g; p.throttle = throttle;

    const loose = car.surface !== 'road' && car.surface !== 'boost' && car.surface !== 'turbo';
    const slip = Math.abs(car.slip);
    let slide = 0;
    if (car.grounded && v > 25) {
      if (car.drifting || slip > 0.1) slide = clamp(0.3 + slip * 2.2);
      else if (brake > 0.5 && v > 60) slide = 0.3;
    }
    const screech = slide && !loose ? slide : 0;
    set(this.skid.g.gain, screech * 0.16);
    set(this.skid2.g.gain, screech * screech * 0.11);
    set(this.skid.f.frequency, 850 + v * 1.8 + slip * 300);
    set(this.skid2.f.frequency, 2000 + v * 2.5);
    set(this.squeal.o.frequency, 520 + v * 0.9 + slip * 260 + Math.sin(t * 23) * 14);

    const air = !car.grounded;
    set(this.wind.g.gain, Math.min(0.3, (v / 330) ** 2 * 0.34 + (air ? 0.09 : 0)), air ? 0.15 : 0.08);
    set(this.wind.f.frequency, 260 + v * 3.2);
    set(this.windHigh.g.gain, clamp((v - 150) / 250) * 0.07 + (air && v > 80 ? 0.03 : 0));
    const roll = car.grounded ? clamp(v / 260) : 0;
    set(this.rumble.g.gain, roll * (loose ? 0.6 : 0.14));
    set(this.rumble.f.frequency, loose ? 260 : 150);
    set(this.grit.g.gain, loose && car.surface !== 'snow' && car.surface !== 'ice' ? roll * (0.05 + slide * 0.12) : car.grounded && car.surface === 'ice' ? roll * 0.03 : 0);
    set(this.grit.f.frequency, car.surface === 'ice' ? 5200 : 1800 + v * 4);

    // Absprung, Landung, Turbo aus dem Fahrzeugzustand ablesen
    if (p.air > 0.25 && car.grounded) this.land(clamp(p.air / 1.4, 0.25));
    p.air = car.airTime;
    if (car.turbo > p.turbo + 0.3) this.play('turbo');
    p.turbo = car.turbo;
  }

  // ---- Einzelgeräusche ----
  tone(freq, dur = 0.15, type = 'triangle', vol = 0.25, delay = 0, { to, wet = 0, slide } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.gain(0, to || this.sfx);
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); if (wet) g.connect(this.gain(wet, this.reverb));
    o.start(t); o.stop(t + dur + 0.02);
  }
  burst(type, from, to, dur, vol, { q = 1, attack = 0.005, delay = 0, wet = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(), g = this.gain(0, this.sfx), f = this.filter(type, from, q, g);
    s.buffer = this.noise; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    if (wet) g.connect(this.gain(wet, this.reverb));
    s.connect(f); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  shift() {
    const t = this.ctx.currentTime;
    this.engine.gain.cancelScheduledValues(t);
    this.engine.gain.setTargetAtTime(0.05, t, 0.012);
    this.engine.gain.setTargetAtTime(0.22, t + 0.07, 0.03);
    this.burst('bandpass', 1800, 500, 0.09, 0.09, { q: 2, delay: 0.05 });
  }
  crackle() { for (let i = 0; i < 4; i++) this.burst('bandpass', 700 + Math.random() * 900, 250, 0.05, 0.1 * Math.random() + 0.03, { q: 2, delay: 0.05 + i * 0.06 + Math.random() * 0.04 }); }
  land(strength) {
    this.tone(120, 0.28, 'sine', 0.55 * strength, 0, { slide: 38 });
    this.burst('lowpass', 900, 120, 0.22, 0.4 * strength, { wet: 0.4 });
    this.burst('bandpass', 2400, 900, 0.12, 0.12 * strength, { q: 3 });
  }
  crash(strength) {
    const s = clamp(strength / 40, 0.15, 1);
    this.burst('lowpass', 1400, 140, 0.35, 0.55 * s, { wet: 0.5 });
    this.burst('bandpass', 3200, 1500, 0.3, 0.18 * s, { q: 6 });
    this.tone(95, 0.3, 'sine', 0.4 * s, 0, { slide: 40 });
  }
  play(name) {
    const wet = { wet: 0.5 };
    if (name === 'count') this.tone(440, 0.22, 'square', 0.12, 0, wet);
    if (name === 'go') { this.tone(880, 0.55, 'square', 0.14, 0, wet); this.tone(1320, 0.55, 'sine', 0.14, 0, wet); this.burst('highpass', 500, 5000, 0.5, 0.1); }
    if (name === 'checkpoint') { this.tone(988, 0.18, 'sine', 0.22, 0, wet); this.tone(1480, 0.3, 'sine', 0.18, 0.07, wet); }
    if (name === 'finish') [523, 659, 784, 1047, 1319].forEach((f, i) => { this.tone(f, 0.7, 'triangle', 0.2, i * 0.09, wet); this.tone(f * 2, 0.4, 'sine', 0.07, i * 0.09, wet); });
    if (name === 'turbo') { this.burst('bandpass', 300, 4200, 0.7, 0.35, { q: 1.4, attack: 0.12, wet: 0.4 }); this.tone(110, 0.7, 'sawtooth', 0.1, 0, { slide: 660 }); }
    if (name === 'respawn') { this.burst('bandpass', 3000, 300, 0.3, 0.16, { q: 2, attack: 0.08 }); this.tone(330, 0.2, 'sine', 0.14, 0.05, { slide: 660 }); }
    if (name === 'hover') this.tone(1500, 0.05, 'sine', 0.05);
    if (name === 'click') { this.tone(700, 0.09, 'triangle', 0.16, 0, { slide: 1100 }); this.tone(1760, 0.12, 'sine', 0.07, 0.02, wet); }
  }
  bindMenuSounds() {
    const target = e => e.target.closest?.('button, [role="button"], .card');
    let last = null;
    addEventListener('pointerover', e => { const b = target(e); if (b && b !== last) this.play('hover'); last = b; });
    addEventListener('click', e => { if (target(e)) this.play('click'); });
  }
}
