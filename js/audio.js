// Alle Geräusche werden live erzeugt, es gibt keine Tondateien.
export class Sound {
  constructor() { this.ctx = null; this.volume = 0.6; }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(ctx.destination);
    const gain = (v, to = this.master) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    const filter = (type, freq, q, to) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.connect(to); return f; };

    this.engine = gain(0);
    this.engineFilter = filter('lowpass', 900, 3, this.engine);
    this.oscs = [['sawtooth', 1, 0.5], ['square', 0.5, 0.35], ['sawtooth', 2.01, 0.14]].map(([type, mult, v]) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = 60 * mult; o.connect(gain(v, this.engineFilter)); o.start(); return { o, mult };
    });
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = noise;
    const loop = (type, freq, q) => {
      const g = gain(0), f = filter(type, freq, q, g), s = ctx.createBufferSource();
      s.buffer = noise; s.loop = true; s.connect(f); s.start(); return { g, f };
    };
    this.skid = loop('bandpass', 1100, 5);
    this.wind = loop('lowpass', 500, 0.6);
    this.rumble = loop('lowpass', 180, 1);
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }

  car(car, throttle, active) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.04);
    if (!active) { for (const g of [this.engine, this.skid.g, this.wind.g, this.rumble.g]) set(g.gain, 0); return; }
    const v = car.speed() * 3.6;
    const gears = [0, 65, 120, 175, 235, 300, 460];
    let g = 1; while (g < 6 && v > gears[g]) g++;
    this.gear = g;
    const rpm = car.grounded ? 0.3 + 0.7 * Math.min(1.1, (v - gears[g - 1] * 0.55) / (gears[g] - gears[g - 1] * 0.55)) : throttle ? 1.05 : 0.6;
    const freq = 45 + rpm * 135 + g * 6;
    for (const { o, mult } of this.oscs) set(o.frequency, freq * mult);
    set(this.engineFilter.frequency, 500 + rpm * 1600 + throttle * 700);
    set(this.engine.gain, 0.11 + throttle * 0.09);
    const loose = car.surface !== 'road' && car.surface !== 'boost' && car.surface !== 'turbo';
    const slide = car.grounded && v > 30 && (car.drifting || Math.abs(car.slip) > 0.12);
    set(this.skid.g.gain, slide && !loose ? Math.min(0.14, 0.04 + Math.abs(car.slip) * 0.22) : 0);
    set(this.skid.f.frequency, 900 + v * 2);
    set(this.rumble.g.gain, car.grounded && loose ? Math.min(0.5, v / 250) : 0);
    set(this.wind.g.gain, Math.min(0.22, (v / 340) ** 2 * 0.3 + (car.grounded ? 0 : 0.05)));
    set(this.wind.f.frequency, 300 + v * 4);
  }

  tone(freq, dur = 0.15, type = 'triangle', vol = 0.25, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur);
  }
  crash(strength) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise; f.type = 'lowpass'; f.frequency.value = 500;
    g.gain.setValueAtTime(Math.min(0.6, strength / 40), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 0.3);
  }
  play(name) {
    if (name === 'count') this.tone(440, 0.18);
    if (name === 'go') this.tone(880, 0.45);
    if (name === 'checkpoint') { this.tone(660, 0.1); this.tone(990, 0.16, 'triangle', 0.2, 0.08); }
    if (name === 'finish') [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.25, i * 0.12));
    if (name === 'turbo') this.tone(220, 0.5, 'sawtooth', 0.12);
  }
}
