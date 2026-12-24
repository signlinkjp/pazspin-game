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

/* ============================================================
   v0.8.1 — per-ghost capture voice (50 unique synthesis recipes)
   Each ghost's idx + seed → a deterministic recipe: family voice
   (base pitch, waveform, moan contour, formants), vibrato, breath /
   noise mix, pitch drop, tremolo, reverb / echo and playback rate.
   Pure data (no audio files added); played through lightweight
   Web Audio oscillators + filters.
   ============================================================ */
const VOICE_FAMILIES = {
  wispy:   { base: 430, waves: ['triangle', 'sine', 'sawtooth'], moans: ['wail', 'sob', 'shriek'], f: [720, 1950, 2950], breath: 0.50, dur: 1.50 },
  hooded:  { base: 190, waves: ['sawtooth', 'square'],          moans: ['moan', 'growl', 'wail'], f: [450, 1050, 2500], breath: 0.36, dur: 1.50 },
  blob:    { base: 128, waves: ['triangle', 'sine'],            moans: ['gurgle', 'moan'],       f: [330, 820, 2100],  breath: 0.58, dur: 1.45 },
  cracked: { base: 305, waves: ['square', 'sawtooth'],          moans: ['shriek', 'wail'],       f: [610, 1720, 3250], breath: 0.28, dur: 1.35 },
  doll:    { base: 520, waves: ['triangle', 'sine'],            moans: ['sob', 'shriek'],        f: [810, 2250, 3150], breath: 0.42, dur: 1.30 },
  beast:   { base: 96,  waves: ['sawtooth', 'square'],          moans: ['growl', 'moan'],        f: [400, 900, 2350],  breath: 0.32, dur: 1.60 },
  orb:     { base: 255, waves: ['sine', 'triangle'],            moans: ['whisper', 'wail'],      f: [510, 1520, 2700], breath: 0.86, dur: 1.70 },
};

function vhash(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function vrng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const vr3 = (x) => Math.round(x * 1000) / 1000;
const vclamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** Deterministic per-ghost scream / moan recipe (pure, safe without AudioContext). */
export function captureVoiceRecipe(ghost) {
  const g = ghost || {};
  const idx = Number.isFinite(g.idx) ? g.idx : 0;
  const type = VOICE_FAMILIES[g.bodyType] ? g.bodyType : 'wispy';
  const fam = VOICE_FAMILIES[type];
  const r = vrng(vhash(`midnight50:voice:${idx}:${g.seed || 0}:${g.uid || ''}`));
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const j = (lo, hi) => lo + (hi - lo) * r();
  const wave = pick(fam.waves);
  const moan = pick(fam.moans);
  const subWave = pick(['sine', 'triangle', 'square']);
  const f0 = vr3(fam.base * j(0.72, 1.42));
  const formantScale = j(0.84, 1.22);
  const formants = fam.f.map((f, i) => Math.round(f * formantScale * j(0.94, 1.08) + (i === 0 ? j(-40, 40) : 0)));
  const formantQ = [vr3(j(3.5, 8.5)), vr3(j(4.5, 10.5)), vr3(j(5.5, 12.0))];
  const formantGains = [vr3(j(0.70, 1.20)), vr3(j(0.45, 0.95)), vr3(j(0.20, 0.60))];
  const rate = vr3(j(0.78, 1.34));
  const duration = vr3(fam.dur * j(0.78, 1.28));
  const attack = vr3(j(0.008, 0.11));
  const release = vr3(j(0.20, 0.85));
  const vibratoRate = vr3(j(3.1, 9.6));
  const vibratoDepth = vr3(j(7, 95));
  const breath = vr3(vclamp(fam.breath * j(0.55, 1.25), 0.06, 0.95));
  const pitchStart = vr3(j(1.28, 2.35));
  const pitchPeak = vr3(pitchStart * j(1.02, 1.32));
  const pitchEnd = vr3(j(0.30, 0.78));
  const dropAt = vr3(j(0.22, 0.72));
  const tremoloRate = vr3(j(3.2, 14.5));
  const tremoloDepth = vr3(j(0.05, 0.78));
  const noiseFreq = Math.round(j(520, 5200));
  const noiseQ = vr3(j(0.7, 3.6));
  const reverbMs = Math.round(j(38, 178));
  const reverbFeedback = vr3(j(0.16, 0.56));
  const reverbWet = vr3(j(0.12, 0.52));
  const delayMs = vr3(j(6, 42));
  const subGain = vr3(j(0.08, 0.62));
  const subRatio = pick([0.5, 0.5, 0.75, 0.333]);
  const volume = vr3(j(0.42, 0.72));
  const signature = [type, wave, moan, f0, formants.join('/'), vibratoRate, vibratoDepth, breath, pitchStart, pitchPeak, pitchEnd, dropAt, tremoloRate, tremoloDepth, noiseFreq, noiseQ, reverbMs, reverbFeedback, reverbWet, delayMs, subGain, subRatio, rate, duration, attack, release, volume].join('|');
  return {
    idx, uid: g.uid || `G-${idx}`, bodyType: type, moan, wave, subWave,
    f0, formants, formantQ, formantGains,
    vibratoRate, vibratoDepth, breath,
    pitchStart, pitchPeak, pitchEnd, dropAt,
    tremoloRate, tremoloDepth,
    noiseFreq, noiseQ,
    reverbMs, reverbFeedback, reverbWet, delayMs,
    subGain, subRatio, rate, duration, attack, release, volume,
    signature,
  };
}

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
    // Latest requested BGM. Kept until started so a request made before the
    // AudioContext / decoded buffer is ready is never lost (first-tap = START).
    this.bgmWanted = null;
    this._pendingBgm = null;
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
      this._kickPendingBgm();
      return this.loadPromise || Promise.resolve();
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
        // If this was the requested BGM, start it the moment it is decoded.
        if (this.bgmWanted && this.bgmWanted.name === name) this._kickPendingBgm();
      } catch (e) {
        // Non-fatal: the game still runs with synthesized fallbacks.
        console.warn('[midnight50 audio] skipped', name, e && e.message);
      }
    }));
    // Fallback: start any pending BGM once the whole batch is in.
    this._kickPendingBgm();
  }

  /** Starts a BGM that was requested before its buffer was decoded (or before
   *  sound was enabled). Never auto-starts for muted / sound-off users. */
  _kickPendingBgm() {
    if (!this.ctx) return;
    const want = this._pendingBgm || this.bgmWanted;
    if (!want || !this.enabled) return;
    if (this.bgmSrc && this.bgmName === want.name) { this._pendingBgm = null; return; }
    if (!this.buffers[want.name]) return; // not decoded yet (or decode failed) — keep the request
    this._pendingBgm = null;
    this.playBgm(want.name, want.vol);
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.linearRampToValueAtTime(this.enabled ? 1 : 0, now + 0.08);
    }
    // Sound switched back on: resume the pending BGM (if any).
    if (this.enabled) this._kickPendingBgm();
  }

  /* ------------------------------ BGM -------------------------------- */

  playBgm(name, vol = 0.45) {
    // Always remember the latest request first, so nothing requested during
    // load/decode (or while muted) is dropped.
    this.bgmWanted = { name, vol };
    if (!this.enabled || !this.ctx) {
      this.bgmName = name;
      this.bgmVol = vol;
      this._pendingBgm = { name, vol };
      return;
    }
    if (this.bgmName === name && this.bgmSrc) { this.bgmVol = vol; return; }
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
    if (!buf) {
      // Decode still in flight (e.g. the very first tap was the START button):
      // keep it pending so _kickPendingBgm() starts it as soon as it is ready.
      this._pendingBgm = { name, vol };
      return;
    }
    this._pendingBgm = null;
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
    this.bgmWanted = null;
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

  /* ---------------------- v0.8.1 capture voices ---------------------- */

  _noiseBuf() {
    if (this._noise) return this._noise;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let s = 0x9e3779b9;
    for (let i = 0; i < len; i++) {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      d[i] = (s / 4294967296) * 2 - 1;
    }
    this._noise = buf;
    return buf;
  }

  /** Build one voiced scream/moan graph from a recipe. */
  _voiceGraph(rec, ts, now, dur) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    const dry = ctx.createGain(); dry.gain.value = 1; out.connect(dry); dry.connect(this.sfxBus);
    // Lightweight feedback-delay reverb (two taps) — no impulse buffers.
    const send = ctx.createGain(); send.gain.value = rec.reverbWet; out.connect(send);
    for (const ms of [rec.reverbMs, rec.delayMs]) {
      const d = ctx.createDelay(0.6); d.delayTime.value = Math.min(0.5, ms / 1000);
      const fb = ctx.createGain(); fb.gain.value = rec.reverbFeedback;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800 + rec.noiseFreq * 0.35;
      send.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(this.sfxBus);
    }
    // Formant bank (3 band-passes) → vowel-like moan / scream body.
    const voice = ctx.createGain(); voice.gain.value = 1; voice.connect(out);
    const formantMix = ctx.createGain(); formantMix.gain.value = 1;
    rec.formants.forEach((f, i) => {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = rec.formantQ[i];
      const g = ctx.createGain(); g.gain.value = rec.formantGains[i];
      formantMix.connect(bp); bp.connect(g); g.connect(voice);
    });
    // Main oscillator with moan-specific pitch contour.
    const osc = ctx.createOscillator(); osc.type = rec.wave;
    const fStart = Math.max(20, rec.f0 * rec.pitchStart * 0.82);
    const fPeak = Math.max(20, rec.f0 * rec.pitchPeak);
    const fEnd = Math.max(20, rec.f0 * rec.pitchEnd);
    const tPeak = Math.max(now + 0.02, now + dur * rec.dropAt);
    const tEnd = Math.max(tPeak + 0.02, now + dur * 0.98);
    osc.frequency.setValueAtTime(fStart, now);
    if (rec.moan === 'sob') {
      osc.frequency.exponentialRampToValueAtTime(fPeak, now + dur * 0.16);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, fPeak * 0.62), now + dur * 0.34);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, fPeak * 0.82), now + dur * 0.48);
      osc.frequency.exponentialRampToValueAtTime(fEnd, tEnd);
    } else if (rec.moan === 'gurgle' || rec.moan === 'growl') {
      osc.frequency.setValueAtTime(Math.max(20, rec.f0 * (1 + (rec.pitchStart - 1) * 0.35)), now);
      osc.frequency.exponentialRampToValueAtTime(fPeak, now + dur * 0.28);
      osc.frequency.exponentialRampToValueAtTime(fEnd, tEnd);
    } else if (rec.moan === 'shriek') {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, fPeak * 1.06), now + dur * 0.12);
      osc.frequency.setValueAtTime(Math.max(20, fPeak * 1.06), tPeak);
      osc.frequency.exponentialRampToValueAtTime(fEnd, tEnd);
    } else {
      osc.frequency.exponentialRampToValueAtTime(fPeak, Math.max(now + 0.02, now + dur * rec.dropAt * 0.55));
      osc.frequency.exponentialRampToValueAtTime(fEnd, tEnd);
    }
    // Vibrato (cents on detune).
    const vib = ctx.createOscillator(); vib.type = 'sine'; vib.frequency.value = rec.vibratoRate;
    const vibG = ctx.createGain(); vibG.gain.value = rec.vibratoDepth;
    vib.connect(vibG); vibG.connect(osc.detune);
    // Tremolo on the voice bus.
    const trem = ctx.createOscillator(); trem.type = 'sine'; trem.frequency.value = rec.tremoloRate;
    const tremG = ctx.createGain(); tremG.gain.value = rec.tremoloDepth * 0.5;
    voice.gain.value = 1 - rec.tremoloDepth * 0.5;
    trem.connect(tremG); tremG.connect(voice.gain);
    osc.connect(formantMix);
    // Sub layer (growl body).
    const sub = ctx.createOscillator(); sub.type = rec.subWave; sub.frequency.value = Math.max(20, rec.f0 * rec.subRatio);
    const subLP = ctx.createBiquadFilter(); subLP.type = 'lowpass'; subLP.frequency.value = 620;
    const subG = ctx.createGain(); subG.gain.value = rec.subGain;
    sub.connect(subLP); subLP.connect(subG); subG.connect(voice);
    // Breath / hiss noise layer.
    const noise = ctx.createBufferSource(); noise.buffer = this._noiseBuf(); noise.loop = true;
    const nbp = ctx.createBiquadFilter(); nbp.type = 'bandpass'; nbp.frequency.value = rec.noiseFreq; nbp.Q.value = rec.noiseQ;
    const ng = ctx.createGain(); ng.gain.value = rec.breath * 1.15;
    noise.connect(nbp); nbp.connect(ng); ng.connect(voice);
    // Amplitude envelope.
    out.gain.setValueAtTime(0.0001, now);
    out.gain.linearRampToValueAtTime(rec.volume, now + Math.max(0.005, rec.attack * ts));
    out.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.08, dur));
    const stopAt = now + dur + 0.08;
    for (const n of [osc, vib, trem, sub, noise]) {
      try { n.start(now); n.stop(stopAt); } catch (e) { /* ignore */ }
    }
    return { out, osc, voice };
  }

  /** Final death scream at SEALED! — returns the recipe; records lastVoice. */
  playCaptureVoice(ghost, opts = {}) {
    const rec = captureVoiceRecipe(ghost);
    this.lastVoice = { idx: rec.idx, uid: rec.uid, signature: rec.signature, ok: false, err: null, at: (typeof performance !== 'undefined' ? performance.now() : Date.now()) };
    if (!this.ctx) { this.lastVoice.err = 'no-audio-context'; return rec; }
    try {
      const now = this.ctx.currentTime + 0.012;
      const ts = 1 / rec.rate;
      this._voiceGraph(rec, ts, now, rec.duration * ts);
      this.lastVoice.ok = true;
    } catch (e) {
      this.lastVoice.err = String((e && e.message) || e);
    }
    return rec;
  }

  /** Sustained moan while BUSTERS is pulling the ghost in (pitch rises with gauge). */
  startCaptureVoice(ghost) {
    const rec = captureVoiceRecipe(ghost);
    this.activeVoice = null;
    if (!this.ctx) return rec;
    try {
      this.stopCaptureVoice(true);
      const now = this.ctx.currentTime + 0.01;
      const ts = 1 / rec.rate;
      const dur = Math.max(2.4, rec.duration * ts * 1.9);
      const held = {
        ...rec,
        attack: Math.max(0.02, rec.attack),
        volume: rec.volume * 0.6,
        pitchStart: 1 + (rec.pitchStart - 1) * 0.5,
        pitchPeak: 1 + (rec.pitchPeak - 1) * 0.55,
        pitchEnd: 0.55 + rec.pitchEnd * 0.35,
      };
      const graph = this._voiceGraph(held, ts, now, dur);
      this.activeVoice = { rec, ...graph, baseFreq: rec.f0, startedAt: now };
    } catch (e) {
      this.activeVoice = null;
    }
    return rec;
  }

  setCaptureVoiceGauge(gauge = 0) {
    if (!this.ctx || !this.activeVoice) return;
    try {
      const now = this.ctx.currentTime;
      const k = Math.min(1, Math.max(0, gauge));
      const av = this.activeVoice;
      av.osc.frequency.linearRampToValueAtTime(Math.max(20, av.baseFreq * (1 + 0.6 * k)), now + 0.08);
      av.out.gain.linearRampToValueAtTime(av.rec.volume * (0.55 + 0.6 * k), now + 0.08);
    } catch (e) { /* ignore */ }
  }

  stopCaptureVoice(fast = false) {
    const av = this.activeVoice;
    if (!av) return;
    this.activeVoice = null;
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      av.out.gain.cancelScheduledValues(now);
      av.out.gain.setValueAtTime(Math.max(0.0001, av.out.gain.value), now);
      av.out.gain.exponentialRampToValueAtTime(0.0001, now + (fast ? 0.06 : 0.16));
    } catch (e) { /* ignore */ }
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
