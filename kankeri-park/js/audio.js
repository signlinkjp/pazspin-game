// KANKERI PARK!! — fully procedural Web Audio synthesizer (no audio assets)
// Unlocked on first user gesture (iOS Safari requires resume inside a gesture).

export class KankeriAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this._noiseBuf = null;
    this._lastStep = 0;
    this._lastHeart = 0;
    this._lastLock = 0;
    this._lastRadio = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) { /* ignore */ } }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.9 : 0;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 5;
      this.master.connect(comp); comp.connect(this.ctx.destination);
      this._makeNoise();
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) { this.ctx = null; }
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.02);
    }
  }

  _makeNoise() {
    const len = Math.floor(this.ctx.sampleRate * 1.0);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noiseBuf = buf;
  }

  get ok() { return !!this.ctx && this.enabled && this.ctx.state === 'running'; }

  // --- primitives ---
  tone(freq, dur, { type = 'sine', gain = 0.2, when = 0, slideTo = null, attack = 0.005, curve = 'exp' } = {}) {
    if (!this.ok) return;
    const c = this.ctx, t0 = c.currentTime + when;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }

  noise(dur, { gain = 0.2, when = 0, freq = 1200, q = 0.8, type = 'bandpass', slideTo = null } = {}) {
    if (!this.ok) return;
    const c = this.ctx, t0 = c.currentTime + when;
    const s = c.createBufferSource(); s.buffer = this._noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t0, Math.random() * 0.4); s.stop(t0 + dur + 0.03);
  }

  // --- aluminum can ---
  _canPing(gain = 0.3, when = 0, pitch = 1) {
    if (!this.ok) return;
    const base = [1840, 2610, 3480, 4720, 6150];
    const amps = [0.55, 0.4, 0.28, 0.16, 0.09];
    base.forEach((f, i) => {
      this.tone(f * pitch * (1 + (Math.random() - 0.5) * 0.02), 0.16 + i * 0.05, {
        type: i % 2 ? 'triangle' : 'sine', gain: gain * amps[i], when,
      });
    });
    this.noise(0.05, { gain: gain * 0.7, when, freq: 3200 * pitch, q: 1.4, type: 'highpass' });
    this.tone(220 * pitch, 0.09, { type: 'sine', gain: gain * 0.75, when, slideTo: 120 });
  }

  kick() {
    // カーン！ + カラカラ…
    this._canPing(0.55, 0, 1);
    this.tone(980, 0.22, { type: 'square', gain: 0.05, when: 0.005, slideTo: 1320 });
    for (let i = 0; i < 7; i++) {
      this._canPing(0.2 * Math.pow(0.78, i), 0.14 + i * 0.115, 0.94 + i * 0.035 + Math.random() * 0.05);
    }
  }

  canBounce(intensity = 0.5) {
    this._canPing(Math.min(0.42, 0.1 + intensity * 0.35), 0, 0.92 + Math.random() * 0.14);
  }

  canReturn() {
    this._canPing(0.3, 0, 1.04);
    this.tone(660, 0.12, { type: 'triangle', gain: 0.1, when: 0.02 });
    this.tone(880, 0.16, { type: 'triangle', gain: 0.1, when: 0.1 });
  }

  // --- footsteps & movement ---
  step(sprint = false) {
    if (!this.ok) return;
    const now = this.ctx.currentTime;
    if (now - this._lastStep < 0.16) return;
    this._lastStep = now;
    this.noise(0.045, { gain: sprint ? 0.09 : 0.05, freq: sprint ? 900 : 620, q: 1.2, type: 'lowpass' });
    this.tone(sprint ? 150 : 120, 0.045, { type: 'sine', gain: sprint ? 0.06 : 0.035 });
  }

  rustle() {
    this.noise(0.14, { gain: 0.07, freq: 2600, q: 0.7, type: 'bandpass', slideTo: 1700 });
  }

  heartbeat() {
    if (!this.ok) return;
    const now = this.ctx.currentTime;
    if (now - this._lastHeart < 0.72) return;
    this._lastHeart = now;
    this.tone(62, 0.13, { type: 'sine', gain: 0.32, slideTo: 42 });
    this.tone(56, 0.11, { type: 'sine', gain: 0.22, when: 0.17, slideTo: 40 });
  }

  // --- Oni gadgets ---
  lockTick(progress = 0) {
    if (!this.ok) return;
    const now = this.ctx.currentTime;
    if (now - this._lastLock < 0.11) return;
    this._lastLock = now;
    this.tone(680 + progress * 900, 0.07, { type: 'square', gain: 0.035 });
  }

  radio() {
    if (!this.ok) return;
    const now = this.ctx.currentTime;
    if (now - this._lastRadio < 0.5) return;
    this._lastRadio = now;
    this.noise(0.09, { gain: 0.05, freq: 2400, q: 3, type: 'bandpass' });
  }

  called() {
    // dramatic "!!" lock-on alert
    this.tone(880, 0.09, { type: 'square', gain: 0.09 });
    this.tone(1320, 0.14, { type: 'square', gain: 0.09, when: 0.09 });
    this.noise(0.25, { gain: 0.08, freq: 4200, q: 0.6, type: 'highpass' });
  }

  radar() {
    this.tone(1500, 0.35, { type: 'sine', gain: 0.1, slideTo: 420 });
    this.tone(220, 0.2, { type: 'square', gain: 0.03, when: 0.02 });
  }

  stamp(skin = 'tactical') {
    if (skin === 'sengoku') {
      // 御用！ — taiko thump + horagai-like brass blast
      this.tone(74, 0.32, { type: 'sine', gain: 0.55, slideTo: 42 });
      this.noise(0.12, { gain: 0.25, freq: 240, q: 0.7, type: 'lowpass' });
      this.tone(392, 0.5, { type: 'sawtooth', gain: 0.07, when: 0.04, slideTo: 440 });
      this.tone(587, 0.5, { type: 'triangle', gain: 0.06, when: 0.04 });
      this.tone(74, 0.3, { type: 'sine', gain: 0.4, when: 0.22, slideTo: 42 });
    } else {
      // 確保完了。 — radio chirp + heavy armored slam
      this.noise(0.06, { gain: 0.12, freq: 2800, q: 4.5, type: 'bandpass' });
      this.tone(1245, 0.05, { type: 'square', gain: 0.07, when: 0.0 });
      this.tone(1660, 0.07, { type: 'square', gain: 0.07, when: 0.07 });
      this.tone(86, 0.3, { type: 'sine', gain: 0.52, slideTo: 40 });
      this.noise(0.14, { gain: 0.26, freq: 420, q: 0.8, type: 'lowpass' });
      this.tone(210, 0.18, { type: 'triangle', gain: 0.1, when: 0.02, slideTo: 120 });
    }
  }

  freed() {
    // celebratory rescue sparkle
    const notes = [523, 659, 784, 1047, 1319];
    notes.forEach((f, i) => {
      this.tone(f, 0.22, { type: 'triangle', gain: 0.11, when: i * 0.07 });
      this.tone(f * 2, 0.12, { type: 'sine', gain: 0.05, when: i * 0.07 });
    });
    this.noise(0.35, { gain: 0.06, freq: 5200, q: 0.5, type: 'highpass', when: 0.05 });
  }

  warning() {
    this.tone(520, 0.16, { type: 'square', gain: 0.09 });
    this.tone(390, 0.22, { type: 'square', gain: 0.09, when: 0.16 });
  }

  whistle(short = false) {
    this.tone(2350, 0.14, { type: 'sine', gain: 0.13, slideTo: 2750 });
    if (!short) {
      this.tone(2750, 0.1, { type: 'sine', gain: 0.13, when: 0.14, slideTo: 2350 });
      this.tone(2350, 0.3, { type: 'sine', gain: 0.14, when: 0.24, slideTo: 2800 });
    }
    this.noise(0.1, { gain: 0.03, freq: 3000, q: 2, type: 'bandpass' });
  }

  countBeep() { this.tone(880, 0.09, { type: 'triangle', gain: 0.12 }); }
  goBeep() { this.tone(1175, 0.22, { type: 'triangle', gain: 0.14 }); this.tone(1760, 0.25, { type: 'triangle', gain: 0.1, when: 0.02 }); }

  fanfare(hiderWin) {
    const seq = hiderWin ? [523, 659, 784, 1047, 784, 1047, 1319] : [196, 185, 165, 131, 165, 196];
    const step = hiderWin ? 0.11 : 0.16;
    seq.forEach((f, i) => {
      this.tone(f, 0.28, { type: hiderWin ? 'triangle' : 'sawtooth', gain: hiderWin ? 0.13 : 0.06, when: i * step });
      if (hiderWin) this.tone(f * 0.5, 0.28, { type: 'sine', gain: 0.07, when: i * step });
    });
    if (hiderWin) this.noise(0.6, { gain: 0.05, freq: 6000, q: 0.5, type: 'highpass', when: 0.25 });
  }

  ui() { this.tone(740, 0.05, { type: 'triangle', gain: 0.08 }); }
}

export const audio = new KankeriAudio();
