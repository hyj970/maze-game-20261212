// Tiny WebAudio synth: sonar pings, pearl chimes, gate clunk, crab snap.
// No audio files, everything is oscillators created on first user gesture.
export class ReefAudio {
  constructor() { this.ctx = null; this.muted = false; }
  wake() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
  tone(freq, dur = 0.15, type = 'sine', gain = 0.08, slide = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  step() { this.tone(190 + Math.random() * 40, 0.05, 'triangle', 0.018); }
  pearl(n) { this.tone(660 + n * 90, 0.22, 'sine', 0.07); this.tone(1320 + n * 90, 0.3, 'sine', 0.03); }
  key() { [523, 659, 784].forEach((f, i) => setTimeout(() => this.tone(f, 0.25, 'triangle', 0.07), i * 90)); }
  gate() { this.tone(120, 0.5, 'square', 0.05, -60); this.tone(880, 0.6, 'sine', 0.05, 440); }
  snap() { this.tone(900, 0.12, 'sawtooth', 0.06, -650); }
  sonar() { this.tone(1180, 0.7, 'sine', 0.045, -500); }
  win() { [392, 523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.45, 'triangle', 0.08), i * 130)); }
}
