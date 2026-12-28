// Eigene Musik, live gespielt: ruhige Flächen im Menü, mit Schlagzeug und Bass im Rennen.
const BPM = 108, STEP = 60 / BPM / 4;
// a-Moll-Weite: Am9 – Fmaj7 – Cmaj7 – G(add9)
const CHORDS = [
  { bass: 45, notes: [57, 60, 64, 71] },
  { bass: 41, notes: [57, 60, 64, 69] },
  { bass: 48, notes: [55, 59, 64, 67] },
  { bass: 43, notes: [55, 59, 62, 69] },
];
const ARP = [0, 2, 1, 3, 2, 0, 3, 1];
const hz = m => 440 * 2 ** ((m - 69) / 12);

export class Music {
  constructor(ctx, out, reverb, noise) {
    this.ctx = ctx; this.noise = noise; this.mode = 'menu'; this.step = 0; this.time = ctx.currentTime + 0.1;
    this.out = ctx.createGain(); this.out.connect(out);
    this.wet = ctx.createGain(); this.wet.gain.value = 0.6; this.wet.connect(reverb);
    // Echo im Achtel-plus-Takt für die Melodiestimme
    const delay = this.echo = ctx.createDelay(1), back = ctx.createGain(), send = ctx.createGain();
    delay.delayTime.value = STEP * 3; back.gain.value = 0.38; send.gain.value = 0.5;
    delay.connect(back); back.connect(delay); delay.connect(send); send.connect(this.out);
    // Vorausplanen, damit ruckelnde Bilder den Takt nicht stören
    setInterval(() => this.schedule(), 60);
  }

  setMode(mode) { this.mode = mode; }

  schedule() {
    if (this.ctx.state !== 'running') return;
    if (this.time < this.ctx.currentTime) this.time = this.ctx.currentTime + 0.05;
    while (this.time < this.ctx.currentTime + 0.25) { this.play(this.step, this.time); this.step++; this.time += STEP; }
  }

  play(step, t) {
    const bar = Math.floor(step / 16), s = step % 16, chord = CHORDS[Math.floor(bar / 2) % 4], race = this.mode === 'race';
    if (s === 0 && bar % 2 === 0) for (const n of chord.notes) this.pad(hz(n), t, STEP * 32, race ? 0.02 : 0.034);
    if (s % 2 === 0 && (race || bar % 8 >= 4)) {
      const n = chord.notes[ARP[(s / 2) % 8]] + (bar % 8 >= 6 ? 24 : 12);
      this.note('triangle', hz(n), t, 0.22, race ? 0.045 : 0.035, true);
    }
    if (race) {
      if (s % 4 === 0) this.kick(t);
      if (s % 2 === 0) this.note('sawtooth', hz(chord.bass - 12 + (s % 4 === 2 ? 12 : 0)), t, STEP * 1.7, 0.09, false, 420);
      if (s % 4 === 2) this.hat(t, 0.05, 0.05);
      if (s % 2 === 1 && bar % 4 === 3) this.hat(t, 0.02, 0.02);
      if (s === 4 || s === 12) this.hat(t, 0.16, 0.07, 1900);
    } else if (s === 0) this.note('sine', hz(chord.bass - 12), t, STEP * 14, 0.09);
  }

  env(t, dur, vol, attack = 0.005) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.out);
    return g;
  }
  note(type, freq, t, dur, vol, echo = false, cutoff) {
    const o = this.ctx.createOscillator(), g = this.env(t, dur, vol);
    o.type = type; o.frequency.value = freq;
    if (cutoff) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff * 3, t); f.frequency.exponentialRampToValueAtTime(cutoff, t + dur); o.connect(f); f.connect(g); }
    else o.connect(g);
    if (echo) g.connect(this.echo);
    o.start(t); o.stop(t + dur + 0.02);
  }
  pad(freq, t, dur, vol) {
    const f = this.ctx.createBiquadFilter(), g = this.env(t, dur + 0.8, vol, 1.2);
    f.type = 'lowpass'; f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(1800, t + dur * 0.6); f.frequency.linearRampToValueAtTime(700, t + dur);
    f.connect(g); g.connect(this.wet);
    for (const detune of [-9, 9]) { const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = detune; o.connect(f); o.start(t); o.stop(t + dur + 0.85); }
  }
  kick(t) {
    const o = this.ctx.createOscillator(), g = this.env(t, 0.25, 0.28, 0.002);
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    o.connect(g); o.start(t); o.stop(t + 0.3);
  }
  hat(t, dur, vol, freq = 7500) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.env(t, dur, vol, 0.002);
    s.buffer = this.noise; f.type = freq > 4000 ? 'highpass' : 'bandpass'; f.frequency.value = freq;
    s.connect(f); f.connect(g); if (freq < 4000) g.connect(this.wet);
    s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
}
