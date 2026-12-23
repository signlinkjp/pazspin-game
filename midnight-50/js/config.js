// ============================================================================
//  MIDNIGHT 50 — TUNING CENTER
//  ★ 1×のとき、ゲーム内時計 01:00 → 04:00 (3時間) に使う実時間（秒）。
//    ここ1箇所を変えるだけで全時計モードの実時間が一括で変わります。
//    v0.8: 怖がりながらじっくり探す「じっくりモード」を30分前後に。
//    ×1.0=30:00（1h=10分） / ×1.25=24:00 / ×1.5=20:00 / ×2.0=15:00 / ×3.0=10:00。
// ============================================================================
export const CLOCK_BASE_TOTAL_SECONDS = 1800; // 30:00 at ×1.0 (×1.25=24:00 / ×1.5=20:00 / ×2=15:00 / ×3=10:00)

export const TOTAL_GHOSTS = 50;
export const ABSORB_RANGE = 1.0; // world tiles = metres; all difficulty levels
export const HINTS_PER_HOUR = 3;
export const MAX_HINTS = 9;

// v0.7 hourly quotas at ×1.0: by 02:00 ≥15 sealed, by 03:00 ≥30, by 04:00 all 50.
// Missing a deadline releases every captured ghost immediately (defeat).
export const QUOTAS = [
  { hour: 2, need: 15, key: 'quota.h1' },
  { hour: 3, need: 30, key: 'quota.h2' },
  { hour: 4, need: 50, key: 'quota.h3' },
];

// v0.8 speed-linked quotas / goals: [by 02:00, by 03:00, by 04:00].
// Faster clock = shorter real time, so the required total scales to match.
//   ×1.0  (30:00, 1h=10:00): 15 / 30 / 50  (goal 50 · 36 s per ghost)
//   ×1.25 (24:00, 1h= 8:00): 15 / 30 / 50  (goal 50 · 28.8 s per ghost)
//   ×1.5  (20:00, 1h= 6:40): 15 / 30 / 50  (goal 50 · 24 s per ghost)
//   ×2.0  (15:00, 1h= 5:00): 12 / 24 / 36  (goal 36 · 25 s per ghost)
//   ×3.0  (10:00, 1h= 3:20): 10 / 20 / 30  (goal 30 · 20 s per ghost)
export const QUOTAS_BY_MULT = {
  1: [15, 30, 50],
  1.25: [15, 30, 50],
  1.5: [15, 30, 50],
  2: [12, 24, 36],
  3: [10, 20, 30],
};
export function quotasFor(mult) {
  const arr = QUOTAS_BY_MULT[mult] || QUOTAS_BY_MULT[1];
  return [
    { hour: 2, need: arr[0], key: 'quota.h1' },
    { hour: 3, need: arr[1], key: 'quota.h2' },
    { hour: 4, need: arr[2], key: 'quota.h3' },
  ];
}
export function goalFor(mult) {
  const arr = QUOTAS_BY_MULT[mult] || QUOTAS_BY_MULT[1];
  return arr[arr.length - 1];
}

// Clock speed multipliers (selectable in title / settings).
export const CLOCK_SPEEDS = [
  { id: 'x1', mult: 1.0 },
  { id: 'x125', mult: 1.25 },
  { id: 'x15', mult: 1.5 },
  { id: 'x2', mult: 2.0 },
  { id: 'x3', mult: 3.0 },
];

// Difficulty tunes HOW ghosts hide and HOW hard they are to find / seal.
//   depthWeights : weighting for spots of depth 0(shallow) / 1 / 2 / 3(deep center)
//   scopeDetect  : distance (tiles) at which hidden ghosts' aura is visible in scope
//   lockRange    : max lock-on distance in scope (tiles)
//   lockCone     : half-angle (rad) for lock-on
//   aimAssist    : how strongly the scope eases onto a locked ghost (rad/s)
//   emfNoise     : EMF waveform noise / jitter amplitude (0..1)
//   gaugeFill    : capture gauge fill speed (per second) at close range
//   gaugeDecay   : gauge decay speed when not suctioning
//   ghostSpeed   : roaming speed of emerged ghosts (tiles/s)
//   huntRadius   : how far an emerged ghost will drift toward the player (tiles)
//   relocateAfter: seconds after which a roaming ghost may slip back into a spot
//   relocateRate : probability per second (after relocateAfter) to re-hide elsewhere
//   recommendedClock: clock multiplier preset applied when difficulty is chosen
export const DIFFICULTIES = {
  easy: {
    id: 'easy', label: 'EASY', recommendedClock: 1.0,
    depthWeights: [5, 2, 1, 0.5],
    scopeDetect: 12, lockRange: 9, lockCone: 0.42, aimAssist: 1.7,
    emfNoise: 0.07, gaugeFill: 1.15, gaugeDecay: 0.55,
    ghostSpeed: 0.45, huntRadius: 0, relocateAfter: 999, relocateRate: 0,
  },
  normal: {
    id: 'normal', label: 'NORMAL', recommendedClock: 1.0,
    depthWeights: [1, 1, 1, 1],
    scopeDetect: 9, lockRange: 7, lockCone: 0.32, aimAssist: 1.25,
    emfNoise: 0.15, gaugeFill: 0.85, gaugeDecay: 0.9,
    ghostSpeed: 0.7, huntRadius: 3.5, relocateAfter: 999, relocateRate: 0,
  },
  hard: {
    id: 'hard', label: 'HARD', recommendedClock: 1.25,
    depthWeights: [1, 2, 3, 4],
    scopeDetect: 6.5, lockRange: 5.5, lockCone: 0.24, aimAssist: 0.9,
    emfNoise: 0.26, gaugeFill: 0.62, gaugeDecay: 1.3,
    ghostSpeed: 0.95, huntRadius: 4.5, relocateAfter: 6, relocateRate: 0.05,
  },
  nightmare: {
    id: 'nightmare', label: 'NIGHTMARE', recommendedClock: 1.5,
    depthWeights: [1, 2, 4, 6],
    scopeDetect: 4.6, lockRange: 4.6, lockCone: 0.17, aimAssist: 0.55,
    emfNoise: 0.4, gaugeFill: 0.42, gaugeDecay: 1.7,
    ghostSpeed: 1.25, huntRadius: 6, relocateAfter: 4, relocateRate: 0.13,
  },
};

export const LANGUAGES = [
  { code: 'ja', label: '日本語' },
  { code: 'en', label: 'English' },
  { code: 'ko', label: '한국어' },
  { code: 'zh-CN', label: '简体中文' },
  { code: 'zh-TW', label: '繁體中文' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'pt', label: 'Português' },
  { code: 'vi', label: 'Tiếng Việt' },
  { code: 'id', label: 'Bahasa Indonesia' },
  { code: 'th', label: 'ไทย' },
];

export const DEFAULT_DIFFICULTY = 'normal';
export const DEFAULT_CLOCK = 'x1';
export const DEFAULT_LANG = 'ja';

export function clockSecondsTotal(mult) {
  return CLOCK_BASE_TOTAL_SECONDS / mult;
}

export function formatEstimate(seconds) {
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

