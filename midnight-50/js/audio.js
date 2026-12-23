// Audio engine: CC0 real recordings (Kenney / OpenGameArt via HydeCo) decoded
// into Web Audio buffers + a few synthesized layers. Zero errors if a file is
// missing (falls back silently).

const BGM_FILES = ['bgm-title', 'bgm-house', 'bgm-attic'];
const SFX_FILES = [
  'step-wood-001', 'step-wood-002', 'step-wood-003',
  'step-carpet-001', 'step-carpet-002',
  'step-tile-001', 'step-tile-002',
  'heartbeat', 'door-open', 'creak', 'book', 'cloth',
  'scope-on', 'beep', 'suction-loop', 'capture-a', 'capture-b',
  'hint', 'hour-bell', 'jumpscare', 'low-boom', 'ui-click', 'switch',
];
const ALL_FILES = [...BGM_FILES, ...SFX_FILES];

export class AudioEngine {
  constructor(base = 'audio/') {
    this.base = base;
    this.ctx = null;
    this.buffers = {};
    this.enabled = true;
    this.initStarted = false;
    this.loadPromise = null;
    this.bgmName = null;
    this.bgmGain = null;
    this.bgmSrc = null;
    this.bgmVol = 0.45;
    this.suctionSrc = null;
    this.suctionGain = null;
    this.suctionOn = false;
    this.master = null;
    this.sfxBus = null;
    this.bgmBus = null;
  }

  /** Must be called from a user gesture. Safe to call repeatedly. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return Promise.resolve();
    }
    if (this.initStarted) return this.loadPromise || Promise.resolve();
    this.initStarted = true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return Promise.resolve();
    try {
      this.ctx = new AC();
    } catch (e) {
      this.ctx = null;
      return Promise.resolve();
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? 1 : 0;
    this.master.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = 0.9;
    this.sfxBus.connect(this.master);
    this.bgmBus = this.ctx.createGain();
    this.bgmBus.gain.value = 1;
    this.bgmBus.connect(this.master);
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.loadPromise = this._loadAll();
    return this.loadPromise;
  }

  async _loadAll() {
    const ctx = this.ctx;
    if (!ctx) return;
    await Promise.all(ALL_FILES.map(async (name) => {
      try {
        const res = await fetch(`${this.base}${name}.mp3`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const ab = await res.arrayBuffer();
        const buf = await ctx.decodeAudioData(ab);
        this.buffers[name] = buf;
      } catch (e) {
        // Non-fatal: the game still runs with synthesized fallbacks.
        console.warn('[midnight50 audio] skipped', name, e && e.message);
      }
    }));
    // If a BGM was requested before loading finished, start it now.
    if (this._pendingBgm) {
      const { name, vol } = this._pendingBgm;
      this._pendingBgm = null;
      this.playBgm(name, vol);
    }
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.linearRampToValueAtTime(this.enabled ? 1 : 0, now + 0.08);
    }
  }

  /* ------------------------------ BGM -------------------------------- */

  playBgm(name, vol = 0.45) {
    if (!this.ctx) { this._pendingBgm = { name, vol }; return; }
    if (this.bgmName === name && this.bgmSrc) return;
    const buf = this.buffers[name];
    this.bgmName = name;
    this.bgmVol = vol;
    const now = this.ctx.currentTime;
    const oldGain = this.bgmGain, oldSrc = this.bgmSrc;
    if (oldGain) {
      try {
        oldGain.gain.cancelScheduledValues(now);
        oldGain.gain.setValueAtTime(oldGain.gain.value, now);
        oldGain.gain.linearRampToValueAtTime(0, now + 0.7);
      } catch (e) { /* ignore */ }
      if (oldSrc) setTimeout(() => { try { oldSrc.stop(); } catch (e) { /* ignore */ } }, 900);
    }
    this.bgmGain = null;
    this.bgmSrc = null;
    if (!buf) return;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 1.4);
    g.connect(this.bgmBus);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(g);
    src.start(now);
    this.bgmGain = g;
    this.bgmSrc = src;
  }

  stopBgm(fade = 0.6) {
    this.bgmName = null;
    this._pendingBgm = null;
    if (!this.ctx || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    const g = this.bgmGain, s = this.bgmSrc;
    try {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0, now + fade);
    } catch (e) { /* ignore */ }
    if (s) setTimeout(() => { try { s.stop(); } catch (e) { /* ignore */ } }, fade * 1000 + 120);
    this.bgmGain = null;
    this.bgmSrc = null;
  }

  /* ------------------------------ SFX -------------------------------- */

  play(name, opts = {}) {
    if (!this.enabled || !this.ctx || !this.buffers[name]) return false;
    try {
      const { vol = 1, rate = 1, when = 0, offset = 0 } = opts;
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers[name];
      src.playbackRate.value = rate;
      const g = this.ctx.createGain();
      g.gain.value = vol;
      src.connect(g);
      g.connect(this.sfxBus);
      src.start(this.ctx.currentTime + when, offset);
      return true;
    } catch (e) {
      return false;
    }
  }

  click() { this.play('ui-click', { vol: 0.5, rate: 1.0 }); }
  toggle() { this.play('switch', { vol: 0.45, rate: 1.0 }); }

  step(surface = 'wood', sprint = false) {
    let list;
    if (surface === 'carpet') list = ['step-carpet-001', 'step-carpet-002'];
    else if (surface === 'tile') list = ['step-tile-001', 'step-tile-002'];
    else list = ['step-wood-001', 'step-wood-002', 'step-wood-003'];
    const n = list[Math.floor(Math.random() * list.length)];
    this.play(n, { vol: sprint ? 0.62 : 0.46, rate: 0.9 + Math.random() * 0.18 });
  }

  heartbeat(rate = 1, vol = 0.6) {
    this.play('heartbeat', { vol, rate });
  }

  scopeOn() {
    this.play('scope-on', { vol: 0.55, rate: 1.15 });
    this.beep(1.35, 0.35);
  }
  scopeOff() {
    this.play('scope-on', { vol: 0.32, rate: 0.8 });
  }
  /** Sharp confirmation chirp when the scope locks onto a ghost. */
  lockOn() {
    this.beep(1.75, 0.42);
    this.play('switch', { vol: 0.42, rate: 1.35 });
  }
  lockLost() {
    this.beep(0.62, 0.24);
  }
  beep(pitch = 1, vol = 0.26) {
    const ok = this.play('beep', { vol, rate: 1.1 * pitch });
    if (!ok && this.ctx) this._synthBeep(pitch, vol);
  }

  interact(kind = 'open') {
    if (kind === 'cloth') this.play('cloth', { vol: 0.6, rate: 0.95 });
    else if (kind === 'book') this.play('book', { vol: 0.55, rate: 1.0 });
    else if (kind === 'creak') this.play('creak', { vol: 0.5, rate: 0.95 });
    else if (kind === 'door') this.play('door-open', { vol: 0.5, rate: 1.0 });
    else {
      const pick = Math.random();
      this.play(pick < 0.4 ? 'door-open' : pick < 0.75 ? 'creak' : 'book', { vol: 0.45, rate: 0.93 + Math.random() * 0.14 });
    }
  }

  startSuction(intensity = 1) {
    if (!this.ctx || this.suctionOn) return;
    const buf = this.buffers['suction-loop'];
    if (!buf) return;
    try {
      const g = this.ctx.createGain();
      g.gain.value = 0;
      g.connect(this.sfxBus);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = 0.9 + 0.3 * intensity;
      src.connect(g);
      src.start();
      this.suctionSrc = src;
      this.suctionGain = g;
      this.suctionOn = true;
      this.setSuction(0.5, 1);
    } catch (e) { /* ignore */ }
  }

  setSuction(gauge, intensity = 1) {
    if (!this.ctx || !this.suctionGain) return;
    try {
      const now = this.ctx.currentTime;
      const g = Math.min(1, gauge);
      // loudness and pitch both rise as the gauge fills (clear rising suction SE)
      const target = 0.25 + 0.42 * g + 0.12 * intensity;
      this.suctionGain.gain.cancelScheduledValues(now);
      this.suctionGain.gain.linearRampToValueAtTime(target, now + 0.08);
      if (this.suctionSrc) this.suctionSrc.playbackRate.linearRampToValueAtTime(0.82 + 0.95 * g, now + 0.1);
    } catch (e) { /* ignore */ }
  }

  stopSuction() {
    if (!this.ctx || !this.suctionOn) return;
    this.suctionOn = false;
    const g = this.suctionGain, s = this.suctionSrc;
    this.suctionGain = null;
    this.suctionSrc = null;
    try {
      const now = this.ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0, now + 0.18);
    } catch (e) { /* ignore */ }
    if (s) setTimeout(() => { try { s.stop(); } catch (e) { /* ignore */ } }, 260);
  }

  capture() {
    this.play('capture-a', { vol: 0.7, rate: 1.0 });
    this.play('capture-b', { vol: 0.55, rate: 1.05, when: 0.07 });
    this.play('capture-a', { vol: 0.35, rate: 1.5, when: 0.16 });
  }

  hint() {
    this.play('hint', { vol: 0.6, rate: 1.0 });
  }

  hourBell() {
    this.play('hour-bell', { vol: 0.7, rate: 0.92 });
  }

  jumpscare() {
    this.play('jumpscare', { vol: 0.72, rate: 1.0 });
    this.play('low-boom', { vol: 0.55, rate: 1.1, when: 0.02 });
  }

  release() {
    this.play('low-boom', { vol: 0.85, rate: 0.75 });
    this.play('jumpscare', { vol: 0.85, rate: 0.82, when: 0.25 });
    this.play('jumpscare', { vol: 0.6, rate: 1.22, when: 1.05 });
    this.play('low-boom', { vol: 0.7, rate: 0.6, when: 1.6 });
  }

  clearSting() {
    this.play('hour-bell', { vol: 0.55, rate: 1.35 });
    this.play('capture-b', { vol: 0.6, rate: 1.25, when: 0.12 });
    this.play('hint', { vol: 0.5, rate: 1.2, when: 0.35 });
  }

  _synthBeep(pitch = 1, vol = 0.2) {
    try {
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 880 * pitch;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      o.connect(g).connect(this.sfxBus);
      o.start(now);
      o.stop(now + 0.14);
    } catch (e) { /* ignore */ }
  }
}
