// audio.js — fully synthesized WebAudio: no audio files, no network.
// Drips, bells, splashes and a slow tide-organ ambient pad, all from
// oscillators and filtered noise. Starts on first user gesture.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.musicOn = true;
    this.ambientNodes = [];
    this.ambientTimer = null;
  }

  /** Create/resume the context. Safe to call on every gesture. */
  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicOn ? 0.16 : 0;
      this.musicGain.connect(this.master);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMusic(on) {
    this.musicOn = on;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.linearRampToValueAtTime(on ? 0.16 : 0, this.ctx.currentTime + 0.4);
    }
    if (on) this.startAmbient(); else this.stopAmbient();
  }

  tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0, dest = null } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(dest || this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, { gain = 0.15, filterFreq = 900, type = 'lowpass', delay = 0 } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  // ---- Named effects -------------------------------------------------------
  step() { this.noise(0.09, { gain: 0.045, filterFreq: 700 }); }              // wet footstep
  splash() { this.noise(0.28, { gain: 0.14, filterFreq: 1300 }); }
  pickup() { this.tone(880, 0.16, { gain: 0.14 }); this.tone(1318, 0.22, { gain: 0.1, delay: 0.06 }); }
  rose() { [659, 880, 1108].forEach((f, i) => this.tone(f, 0.3, { gain: 0.11, delay: i * 0.07 })); }
  relic() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.42, { type: 'triangle', gain: 0.13, delay: i * 0.09 })); }
  key() { this.tone(1568, 0.2, { type: 'triangle', gain: 0.14 }); this.tone(2093, 0.34, { type: 'triangle', gain: 0.1, delay: 0.08 }); }
  gate() {
    this.noise(0.7, { gain: 0.1, filterFreq: 240 });
    this.tone(98, 0.8, { type: 'sawtooth', gain: 0.05, slideTo: 65 });
    this.tone(392, 0.5, { gain: 0.08, delay: 0.45 });
  }
  portal() { this.tone(320, 0.5, { gain: 0.12, slideTo: 1280 }); this.tone(1280, 0.4, { gain: 0.08, slideTo: 320, delay: 0.32 }); }
  hurt() { this.tone(220, 0.3, { type: 'square', gain: 0.09, slideTo: 110 }); this.noise(0.2, { gain: 0.1, filterFreq: 500 }); }
  flare() { this.noise(0.5, { gain: 0.12, filterFreq: 2600, type: 'highpass' }); this.tone(1760, 0.6, { gain: 0.06, slideTo: 880 }); }
  echo() { [440, 554, 659].forEach((f, i) => this.tone(f, 0.7, { gain: 0.07, delay: i * 0.16 })); }
  chalk() { this.noise(0.07, { gain: 0.06, filterFreq: 3200, type: 'highpass' }); }
  crumble() { this.noise(0.55, { gain: 0.16, filterFreq: 380 }); this.tone(73, 0.5, { gain: 0.1, slideTo: 49 }); }
  sluice() { this.noise(0.4, { gain: 0.07, filterFreq: 600 }); }
  wardenAlert() { this.tone(185, 0.35, { type: 'sawtooth', gain: 0.06, slideTo: 247 }); }
  achievement() { [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.4, { type: 'triangle', gain: 0.11, delay: i * 0.08 })); }
  victory() {
    [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) =>
      this.tone(f, 0.55, { type: 'triangle', gain: 0.13, delay: i * 0.14 }));
    this.noise(1.2, { gain: 0.05, filterFreq: 1800, delay: 0.2 });
  }
  defeat() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.5, { gain: 0.11, delay: i * 0.18 })); }
  click() { this.tone(660, 0.07, { type: 'triangle', gain: 0.07 }); }
  drip() { this.tone(1150 + Math.random() * 500, 0.18, { gain: 0.035, slideTo: 520 }); }

  // ---- Ambient tide-organ --------------------------------------------------
  startAmbient() {
    if (!this.ctx || this.ambientTimer) return;
    const chords = [
      [130.81, 196.0, 261.63, 329.63],   // C major, sunlit shallows
      [110.0, 164.81, 220.0, 261.63],    // A minor, inkworks
      [98.0, 146.83, 196.0, 293.66],     // G, furnaces
      [87.31, 130.81, 174.61, 261.63],   // F, abyss
    ];
    let step = 0;
    const playChord = () => {
      if (!this.ctx) return;
      const chord = chords[step++ % chords.length];
      for (const freq of chord) {
        this.tone(freq, 6.5, { type: 'sine', gain: 0.05, dest: this.musicGain });
        this.tone(freq * 2, 6.5, { type: 'triangle', gain: 0.012, dest: this.musicGain });
      }
      if (Math.random() < 0.7) this.drip();
    };
    playChord();
    this.ambientTimer = setInterval(playChord, 6000);
  }

  stopAmbient() {
    if (this.ambientTimer) { clearInterval(this.ambientTimer); this.ambientTimer = null; }
  }
}
