// Synthesized sound: no audio files, only oscillators. A gentle generative
// chart-room ambience (slow plucked pentatonic notes over a low pad) plus
// small effects for pickups, gates, flares, splashes and the gold gate.

export class AtlasAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = 0;
    this.chordAt = 0;
  }

  /** Browsers only allow audio after a gesture; call on first input. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type, gain, slideTo, delay) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    amp.gain.setValueAtTime(0, t0);
    amp.gain.linearRampToValueAtTime(gain || 0.12, t0 + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, gain, freq) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const length = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq || 900;
    const amp = this.ctx.createGain();
    amp.gain.value = gain || 0.1;
    src.connect(filter).connect(amp).connect(this.master);
    src.start(t0);
  }

  step() { this.noise(0.05, 0.015, 500); }
  splash() { this.noise(0.22, 0.07, 700); }
  rose() { this.tone(880, 0.18, 'sine', 0.1); this.tone(1318, 0.26, 'sine', 0.08, null, 0.07); }
  key() { this.tone(659, 0.14, 'triangle', 0.12); this.tone(988, 0.3, 'triangle', 0.1, null, 0.09); }
  gate() { this.noise(0.5, 0.08, 300); this.tone(98, 0.6, 'sawtooth', 0.05, 65); }
  fragment() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.09, null, i * 0.08)); }
  flareThrow() { this.tone(1200, 0.25, 'sine', 0.05, 500); }
  flareLight() { this.noise(0.35, 0.09, 2400); this.tone(1568, 0.4, 'sine', 0.05); }
  hurt() { this.tone(220, 0.3, 'sawtooth', 0.12, 110); this.noise(0.2, 0.08, 600); }
  stake() { this.tone(392, 0.2, 'triangle', 0.1); this.tone(587, 0.35, 'triangle', 0.09, null, 0.1); }
  heart() { this.tone(587, 0.2, 'sine', 0.1); this.tone(880, 0.35, 'sine', 0.09, null, 0.1); }
  bridgeCrack() { this.noise(0.18, 0.1, 1600); }
  denied() { this.tone(185, 0.18, 'square', 0.05); }
  win() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.11, null, i * 0.13));
    this.noise(0.8, 0.03, 3000);
  }
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.1, null, i * 0.18)); }

  /** Slow generative music: a plucked note every few seconds over a pad. */
  updateMusic(dt, playing) {
    if (!this.ctx || this.muted || !playing) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 1.6 + Math.random() * 2.2;
    const roots = [196, 220, 174.6, 164.8];
    const root = roots[this.chordAt % roots.length];
    if (Math.random() < 0.3) {
      this.chordAt += 1;
      this.tone(root / 2, 4.5, 'sine', 0.05);
      this.tone(root * 0.75, 4.5, 'sine', 0.03);
    }
    const scale = [1, 1.125, 1.335, 1.5, 1.78, 2, 2.25];
    const note = root * 2 * scale[Math.floor(Math.random() * scale.length)];
    this.tone(note, 1.4, 'triangle', 0.045);
    if (Math.random() < 0.35) this.tone(note * 1.5, 1.1, 'sine', 0.03, null, 0.22);
  }
}
