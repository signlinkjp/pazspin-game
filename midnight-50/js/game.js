// ============================================================================
//  MIDNIGHT 50 — main game controller (state, input, loop, HUD, screens)
//  In-game display is instrument-only (no story subtitles); all rules live in
//  the title / how-to screens.
// ============================================================================

import './dev-guard-sdk.js';
import { createMidnightPanel } from './dev-guard-midnight-panel.js';

import {
  AREAS, FLOORS, MAP_W, MAP_H, SPAWN_1F, STAIR_ARRIVAL, PLAYER_RADIUS, wallDistance, furnitureClearance, validateWorld,
  isWalkableWorld, canStand, areaAt, isStairsTile, hasLineOfSight, tileAt,
} from './maps.js';
import { SPOTS, TOTAL_SPOTS, TOTAL_HIDE_SPOTS } from './spots.js';
import { FURNITURE, furnName, initFurnitureSprites, resetFurnitureState } from './furniture.js';
import { buildStairs3D } from './furn3d.js';
import { createTextures } from './textures.js';
import { generateGhosts, makeMarkerSprites, ensureGhostFrame, ensureScopeFrame, drawGhostPortrait, BODY_LABELS, preloadGhostSprites, ghostSpriteStatus } from './ghosts.js?v=0.8.1';
import { Renderer, BASE_PLANE, LANDSCAPE_PLANE, SCOPE_PLANE, SCOPE_ZOOM, PORTRAIT_ZOOM, MIN_WALL_DIST, SPRITE_MIN_DIST, MAX_SPRITE_SCALE, MAX_FURN_SCREEN_W, MAX_FURN_SCREEN_H, FURN_MIN_SCALE } from './raycaster.js?v=0.8.1';
import { ViewModel } from './viewmodel.js';
import { AudioEngine, captureVoiceRecipe } from './audio.js?v=0.8.1b';
import { I18N, t, areaName, spotName, ghostName, traitName } from './i18n.js?v=0.8.1';
import {
  CLOCK_SPEEDS, DIFFICULTIES, LANGUAGES, DEFAULT_DIFFICULTY, DEFAULT_CLOCK, DEFAULT_LANG,
  CLOCK_BASE_TOTAL_SECONDS, TOTAL_GHOSTS, HINTS_PER_HOUR, MAX_HINTS, ABSORB_RANGE, QUOTAS, QUOTAS_BY_MULT,
  quotasFor, goalFor, clockSecondsTotal, formatEstimate,
} from './config.js?v=0.8.1';
import { evaluateQuotas, isQuotaUrgent } from './rules.js?v=0.8.1';
import { clamp, angleDiff, hashString, lerp, TAU, mulberry32 } from './utils.js';

const $ = (id) => document.getElementById(id);
const pad2 = (n) => String(n).padStart(2, '0');

// v0.8: 3D staircase pseudo-furniture (no collider, never near-scaled)
const STAIRS3D = buildStairs3D();
const SCENE3D = FURNITURE.concat(STAIRS3D);

// v0.3 lock-on tuning: wider acquisition cone + sticky hold (hysteresis)
const LOCK_ACQ_MULT = 1.55;    // acquisition half-cone = lockCone * 1.55
const LOCK_GRACE_SEC = 0.55;   // seconds a lock survives a camera wobble outside the keep cone

/* ----------------------------- SETTINGS ------------------------------- */
const SETTINGS_KEY = 'midnight50.settings.v1';
const INTRO_KEY = 'midnight50.firstCapture.v1';
const REVEAL_RANGE = 1.25; // metres to the spot or furniture edge
const settings = {
  lang: DEFAULT_LANG,
  sound: true,
  textSize: 'std',
  sens: 5,
  difficulty: DEFAULT_DIFFICULTY,
  clock: DEFAULT_CLOCK,
};
let fixedSeed = null;

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && typeof s === 'object') {
        if (s.lang && I18N[s.lang]) settings.lang = s.lang;
        if (typeof s.sound === 'boolean') settings.sound = s.sound;
        if (['std', 'lg', 'xl'].includes(s.textSize)) settings.textSize = s.textSize;
        if (typeof s.sens === 'number' && s.sens >= 1 && s.sens <= 10) settings.sens = Math.round(s.sens);
        if (s.difficulty && DIFFICULTIES[s.difficulty]) settings.difficulty = s.difficulty;
        if (s.clock && CLOCK_SPEEDS.find((c) => c.id === s.clock)) settings.clock = s.clock;
      }
    }
  } catch (e) { /* ignore */ }
  // URL parameter overrides (useful for QA / sharing a setup)
  try {
    const q = new URLSearchParams(location.search);
    if (q.get('lang') && I18N[q.get('lang')]) settings.lang = q.get('lang');
    if (q.get('diff') && DIFFICULTIES[q.get('diff')]) settings.difficulty = q.get('diff');
    if (q.get('clock') && CLOCK_SPEEDS.find((c) => c.id === q.get('clock'))) settings.clock = q.get('clock');
    if (q.get('text') && ['std', 'lg', 'xl'].includes(q.get('text'))) settings.textSize = q.get('text');
    if (q.get('sound') === '0') settings.sound = false;
    if (q.get('seed')) {
      const raw = q.get('seed');
      fixedSeed = /^\d+$/.test(raw) ? (parseInt(raw, 10) >>> 0) : hashString(raw);
    }
  } catch (e) { /* ignore */ }
}
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ }
}
function clockIdForMult(m) {
  const c = CLOCK_SPEEDS.find((c) => Math.abs(c.mult - m) < 0.0001);
  return c ? c.id : 'x1';
}

/* ----------------------------- GAME STATE ------------------------------ */
const G = {
  screen: 'title',
  prevScreen: 'title',
  paused: false,
  difficulty: settings.difficulty,
  diff: DIFFICULTIES[settings.difficulty],
  clockId: settings.clock,
  clockMult: 1,
  totalSec: CLOCK_BASE_TOTAL_SECONDS,
  elapsed: 0,        // real seconds played in this run
  hourIndex: 1,
  quota: null,
  quotaFail: null,
  scopeHintT: 0,
  onStairsTile: false,
  stairCooldown: 0,
  hints: HINTS_PER_HOUR,
  captured: 0,
  investigated: 0,
  codex: [],
  lockGrace: 0,
  guide: null,
  emfMarkers: [],
  radarInfo: null,
  furnK: [],
  lookDrags: 0,
  lookDragPx: 0,
  swipeTurnRad: 0,
  lastShare: null,
  voiceGhostIdx: null,
  lastVoice: null,
  debugHideFurniture: false,
  floor: 1,
  x: SPAWN_1F.x,
  y: SPAWN_1F.y,
  angle: SPAWN_1F.angle,
  maxFloor: 1,
  scope: false,
  hidden: false,
  hideSpot: null,
  hideKind: null,
  hideFurn: null,
  targetFurn: null,
  furnFirst: false,
  gauge: 0,
  lockedGhost: null,
  autoCaptureIdx: null,
  starterIdx: null,
  huntRoute: [],
  routeAge: 0,
  suctionHeld: false,
  suctionBtn: false,
  suctionKey: false,
  suctionRaw: false,
  suctionLatch: false,
  suctionWarn: 0,
  lockFlash: 0,
  cutin: null,
  furnRattleT: 0,
  stunned: 0,
  shake: 0,
  shakeX: 0,
  shakeY: 0,
  bob: 0,
  stepPhase: 0,
  flicker: 1,
  timeSec: 0,
  fear: 0,
  nearDist: 99,
  lastBeat: 0,
  beatPulse: 0,
  lastBeep: 0,
  scanTimer: 0,
  hintTarget: null,
  hintUntil: 0,
  targetSpot: null,
  nearStairs: false,
  areaId: null,
  ghosts: [],
  seed: 20261222,
  debugFreezeGhosts: false,
  debugTimeScale: 1,
  emfLevel: 0,
  glitchUntil: 0,
  // v0.8: speed-linked quotas + sprite probe counters
  quotas: null,
  goal: TOTAL_GHOSTS,
  spriteInfo: { ghosts: 0, auras: 0, spotMarks: 0, hint: 0 },
  // viewmodel / spectral scope animation state
  scopeT: 0,
  suctionT: 0,
  shotFlash: 0,
  moveAmt: 0,
  bearingRot: 0,
  hasTarget: false,
  ghostScreen: null,
};

const keys = { fwd: 0, back: 0, left: 0, right: 0, turnL: 0, turnR: 0, shift: false };
const joy = { x: 0, y: 0, pointer: null };
const dgProbe = createMidnightPanel({
  getState: () => ({ screen: G.screen, paused: G.paused, floor: G.floor, captured: G.captured }),
  getInputState: () => joy.pointer === null ? [] : [joy.pointer],
  isControlActive: () => G.screen === 'playing' && !G.paused
});

let textures = null;
let renderer = null;
let audio = null;
let viewmodel = null;
let markerSprites = null;
let isTouch = true;
let frameAvg = 16;
let frameCount = 0;

/* ------------------------------- DOM ---------------------------------- */
const dom = {};
function cacheDom() {
  const ids = [
    'app', 'view', 'fxVignette', 'fxHeart', 'fxSuction', 'fxFlash', 'hiddenOverlay',
    'hud', 'floorBadge', 'areaIcon', 'areaName', 'hudClock', 'clockText', 'btnPause',
    'quotaBadge', 'quotaText',
    'chipGhost', 'numGhost', 'chipHint', 'numHint', 'chipHidden',
    'areaBanner', 'areaBannerIcon', 'areaBannerText',
    'hintToast', 'hintFloor', 'hintRoom', 'hintSpot', 'hintRadar', 'hintArrow',
    'signal', 'clockFlash', 'prompt', 'promptIcon', 'promptText',
    'miniRadar', 'radarBox', 'radarFloor', 'radarHintFlag', 'markerCanvas', 'targetGuide', 'tgArrow', 'tgDist',
    'numGhostTotal',
    'scopeOverlay', 'sensorArrow', 'sensorDist', 'emfCanvas', 'emfBars', 'emfLevel', 'scopeNeedle',
    'scopeTargetLabel', 'scopeTarget', 'scopeDist', 'lockReticle', 'lockName', 'lockRing', 'lockPct', 'scopePrompt',
    'controls', 'joystick', 'joyKnob', 'btnHint', 'hintBadge', 'btnScope', 'scopeBtnLabel',
    'btnSuction', 'suctionFill', 'suctionLabel', 'btnScopeHint', 'pcHint',
    'scopeMeter', 'smArrow', 'smDist', 'smMarker', 'smTicks',
    'huntPanel', 'huntTitle', 'huntDetail', 'huntRange', 'huntArrow', 'huntProgress', 'huntProgressFill',
    'btnCodex', 'numCodex', 'numCodexTotal', 'lockHint',
    'cutin', 'cutinSealed', 'cutinPortrait', 'cutinName', 'cutinRarity', 'cutinFamily', 'cutinPlace', 'cutinCount', 'cutinSkip',
    'codexModal', 'codexTitle', 'codexCount', 'btnCodexClose', 'codexDetailCanvas', 'codexDetailName',
    'codexDetailBadges', 'codexDetailPlace', 'codexDetailTraits', 'codexEmpty', 'codexGrid', 'btnSettingsCodex',
    'screenTitle', 'titleLang', 'diffSel', 'clockSel', 'clockNote', 'startBtn', 'btnHowto', 'btnSettingsTitle',
    'screenHowto', 'btnHowtoBack',
    'screenSettings', 'soundSel', 'setLang', 'sizeSel', 'setSens', 'sensVal', 'setDiffSel', 'setClockSel', 'clockNote2', 'btnSettingsBack', 'setAudioBody', 'setTechBody',
    'screenGameover', 'releaseFx', 'goEyebrow', 'goTitle', 'goSub', 'goQuotaMain', 'goQuotaShort', 'goCaptured', 'goSpots', 'goFloor', 'goTime', 'goCodexList', 'btnGoRetry', 'btnGoTitle', 'btnShareGo',
    'screenClear', 'clEyebrow', 'clTitle', 'clSub', 'clCaptured', 'clSpots', 'clTime', 'clReal', 'clCodexList', 'btnClRetry', 'btnClTitle', 'btnShareClear',
    'btnShareTitle', 'shareToast',
  ];
  for (const id of ids) dom[id] = $(id);
}

/* --------------------------- SMALL HELPERS ---------------------------- */
function currentGameHour() {
  return 1 + 3 * (G.elapsed / G.totalSec);
}
function fmtClock(hourFloat) {
  const h = clamp(Math.floor(hourFloat + 0.00001), 1, 4);
  const m = hourFloat >= 4 ? 0 : Math.min(59, Math.floor((hourFloat - h) * 60 + 0.00001));
  return `${pad2(h)}:${pad2(m)}`;
}
function flash(kind) {
  const el = dom.fxFlash;
  el.className = 'fx-flash';
  void el.offsetWidth;
  el.classList.add(kind);
}
function showSignal(icon, cls) {
  const el = dom.signal;
  el.textContent = icon;
  el.className = 'signal';
  void el.offsetWidth;
  el.classList.add('show', cls);
}
function showClockFlash(hhmm) {
  const el = dom.clockFlash;
  el.innerHTML = `${hhmm}<small>AM</small>`;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  dom.hudClock.classList.remove('flash');
  void dom.hudClock.offsetWidth;
  dom.hudClock.classList.add('flash');
}
function bumpChip(el) {
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
}
function isTouchDevice() {
  try {
    return window.matchMedia('(hover: none), (pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && window.innerWidth < 1024);
  } catch (e) {
    return true;
  }
}
function updatePointerMode() {
  isTouch = isTouchDevice();
  document.body.classList.toggle('no-touch', !isTouch);
  if (dom.pcHint) dom.pcHint.classList.toggle('hidden', !(G.screen === 'playing' && !isTouch));
}

/* ------------------------------- SHARE -------------------------------- */
// v0.8.1: subtle share button on title / clear / release.
// Web Share API when the browser offers it, otherwise copy the link.
const SHARE_URL = 'https://signlinkjp.github.io/pazspin-game/midnight-50/';
let shareToastTimer = 0;
function showShareToast(msg) {
  if (!dom.shareToast) return;
  dom.shareToast.textContent = msg;
  dom.shareToast.hidden = false;
  dom.shareToast.classList.remove('show');
  void dom.shareToast.offsetWidth;
  dom.shareToast.classList.add('show');
  clearTimeout(shareToastTimer);
  shareToastTimer = setTimeout(() => {
    if (!dom.shareToast) return;
    dom.shareToast.classList.remove('show');
    setTimeout(() => { if (dom.shareToast && !dom.shareToast.classList.contains('show')) dom.shareToast.hidden = true; }, 260);
  }, 1900);
}
async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) { /* fall back to execCommand below */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (e) {
    return false;
  }
}
function shareTextFor(ctx) {
  const lang = settings.lang;
  const base = t(lang, 'share.text');
  if (ctx === 'clear') return `${base}\n${t(lang, 'clear.title')} ${G.captured}/${G.goal || TOTAL_GHOSTS}`;
  if (ctx === 'gameover') return `${base}\n${t(lang, 'gameover.quotaTitle')} ${G.captured}/${G.goal || TOTAL_GHOSTS}`;
  return base;
}
async function shareGame(ctx = 'title') {
  const text = shareTextFor(ctx);
  const url = SHARE_URL;
  G.lastShare = { ctx, url, text, method: null, result: null };
  if (navigator.share) {
    try {
      await navigator.share({ title: 'MIDNIGHT 50', text, url });
      G.lastShare.method = 'web-share';
      G.lastShare.result = 'shared';
      return G.lastShare;
    } catch (err) {
      if (err && err.name === 'AbortError') {
        G.lastShare.method = 'web-share';
        G.lastShare.result = 'aborted';
        return G.lastShare;
      }
      /* not supported / blocked here → fall back to URL copy */
    }
  }
  const ok = await copyToClipboard(`${text}\n${url}`);
  G.lastShare.method = 'copy';
  G.lastShare.result = ok ? 'copied' : 'failed';
  showShareToast(t(settings.lang, ok ? 'share.copied' : 'share.failed'));
  return G.lastShare;
}

/* ----------------------------- HUD SYNC ------------------------------- */
let lastClockStr = '';
let areaBannerToken = 0;
function updateHud() {
  const goal = G.goal || TOTAL_GHOSTS;
  dom.numGhost.textContent = String(G.captured);
  if (dom.numGhostTotal) dom.numGhostTotal.textContent = String(goal);
  dom.numHint.textContent = String(G.hints);
  if (dom.numCodex) dom.numCodex.textContent = String(G.captured);
  if (dom.numCodexTotal) dom.numCodexTotal.textContent = String(goal);
  if (dom.btnCodex) dom.btnCodex.title = t(settings.lang, 'codex.title');
  dom.hintBadge.textContent = String(G.hints);
  dom.hintBadge.classList.toggle('zero', G.hints <= 0);
  dom.chipHint.classList.toggle('zero', G.hints <= 0);
  dom.chipGhost.title = t(settings.lang, 'hud.ghosts');
  dom.chipHint.title = t(settings.lang, 'hud.hints');
  dom.chipHidden.title = t(settings.lang, 'hud.hidden');
  updateQuotaHud();
}
function updateClock(force = false) {
  const h = currentGameHour();
  const str = fmtClock(h);
  if (force || str !== lastClockStr) {
    lastClockStr = str;
    dom.clockText.textContent = str;
    dom.hudClock.classList.toggle('danger', h >= 3.5);
  }
}

/* ---- v0.7: hourly quota badge (next quota / cleared / urgent blink) ---- */
let lastQuotaStr = '', lastQuotaState = '';
function updateQuotaHud() {
  if (!dom.quotaBadge) return;
  const h = currentGameHour();
  const qs = evaluateQuotas(h, G.captured, G.quotas || quotasFor(G.clockMult));
  G.quota = qs;
  const q = qs.next;
  let state = 'pending', text = '';
  if (!q) {
    state = 'done';
    text = t(settings.lang, 'quota.allClear');
  } else if (q.met) {
    state = 'done';
    text = t(settings.lang, 'quota.met', { need: q.need, time: `${pad2(q.hour)}:00` });
  } else {
    const urgent = isQuotaUrgent(q, h, G.totalSec);
    state = urgent ? 'urgent' : 'pending';
    text = t(settings.lang, 'quota.next', { n: q.remaining, time: `${pad2(q.hour)}:00` });
  }
  if (text !== lastQuotaStr || state !== lastQuotaState) {
    lastQuotaStr = text; lastQuotaState = state;
    dom.quotaBadge.dataset.state = state;
    dom.quotaText.textContent = text;
  }
  G.quotaUrgent = isQuotaUrgent(q, h, G.totalSec);
}

/* ---- v0.7: perspective distance scale inside the scope ---- */
function buildScopeScale() {
  if (!dom.smTicks) return;
  dom.smTicks.innerHTML = '';
  const maxD = G.diff.lockRange;
  for (let d = 1; d <= maxD; d += 1) {
    const tick = document.createElement('span');
    tick.className = 'sm-tick';
    tick.style.left = `${((d / maxD) * 100).toFixed(1)}%`;
    tick.dataset.m = String(d);
    const lab = document.createElement('i');
    lab.textContent = `${d}m`;
    tick.appendChild(lab);
    dom.smTicks.appendChild(tick);
  }
}

let promptCache = { mode: 'init', text: '' };
function updateButtonAndPrompt() {
  // floors / area
  dom.floorBadge.textContent = `${G.floor}F`;
  dom.floorBadge.classList.toggle('f2', G.floor === 2);
  const scopeTxt = G.scope ? t(settings.lang, 'btn.scopeOff') : t(settings.lang, 'btn.scope');
  if (dom.scopeBtnLabel.textContent !== scopeTxt) dom.scopeBtnLabel.textContent = scopeTxt;
  dom.btnScope.classList.toggle('on', G.scope);
  dom.btnScope.classList.toggle('pulse', G.scopeHintT > 0);
  dom.controls.classList.toggle('scoped', G.scope);
  updateSuctionButton();

  // center prompt: only the stairs crossing (the Search button was removed)
  const mode = G.nearStairs ? 'stairs' : null;
  const text = G.nearStairs ? `${t(settings.lang, 'btn.stairs')} · ${t(settings.lang, G.floor === 1 ? 'btn.stairsUp' : 'btn.stairsDown')}` : '';
  const icon = '🪜';
  if (mode !== promptCache.mode || text !== promptCache.text) {
    promptCache = { mode, text, icon };
    if (!mode) dom.prompt.hidden = true;
    else {
      dom.prompt.hidden = false;
      dom.promptIcon.textContent = icon;
      dom.promptText.textContent = text;
      dom.prompt.classList.add('stairs');
    }
  }
}
function showAreaBanner(area) {
  const token = ++areaBannerToken;
  dom.areaBannerIcon.textContent = area.icon;
  dom.areaBannerText.textContent = areaName(settings.lang, area.id);
  dom.areaBanner.hidden = false;
  dom.areaBanner.classList.remove('show');
  void dom.areaBanner.offsetWidth;
  dom.areaBanner.classList.add('show');
  setTimeout(() => {
    if (token !== areaBannerToken) return;
    dom.areaBanner.classList.remove('show');
    setTimeout(() => { if (token === areaBannerToken) dom.areaBanner.hidden = true; }, 380);
  }, 1700);
}

/* --------------------------- SCREEN SWITCHING ------------------------- */
function showScreen(name) {
  G.screen = name;
  dom.screenTitle.classList.toggle('hidden', name !== 'title');
  dom.screenHowto.classList.toggle('hidden', name !== 'howto');
  dom.screenSettings.classList.toggle('hidden', name !== 'settings');
  dom.screenGameover.classList.toggle('hidden', name !== 'gameover');
  dom.screenClear.classList.toggle('hidden', name !== 'clear');

  const inGame = name === 'playing';
  dom.hud.classList.toggle('hidden', !inGame);
  dom.controls.classList.toggle('hidden', !inGame);
  dom.pcHint.classList.toggle('hidden', !(inGame && !isTouch));
  if (!inGame) {
    dom.scopeOverlay.classList.add('hidden');
    dom.hiddenOverlay.classList.remove('show');
    dom.hiddenOverlay.classList.remove('peephole');
    dom.lockReticle.classList.add('hidden');
    dom.lockReticle.classList.remove('ready', 'sucking', 'warn', 'approach');
  } else {
    dom.scopeOverlay.classList.toggle('hidden', !G.scope);
  }
  document.body.dataset.screen = name;
  // Accessibility: hide game canvas from screen readers while on menus.
  dom.view.setAttribute('aria-hidden', inGame ? 'true' : 'true');
}

function resetHintUi() {
  G.hintTarget = null;
  G.hintUntil = 0;
  dom.hintToast.hidden = true;
  dom.hintRadar.hidden = true;
}

/* ------------------------------ START RUN ----------------------------- */
function startGame() {
  audio.ensure();
  audio.stopSuction();
  audio.stopCaptureVoice(true);
  G.voiceGhostIdx = null;
  G.lastVoice = null;

  G.difficulty = settings.difficulty;
  G.diff = DIFFICULTIES[G.difficulty];
  G.clockId = settings.clock;
  const cs = CLOCK_SPEEDS.find((c) => c.id === settings.clock) || CLOCK_SPEEDS[0];
  G.clockMult = cs.mult;
  G.totalSec = clockSecondsTotal(G.clockMult);
  G.quotas = quotasFor(G.clockMult);
  G.goal = goalFor(G.clockMult);
  G.spriteInfo = { ghosts: 0, auras: 0, spotMarks: 0, hint: 0 };

  G.elapsed = 0;
  G.hourIndex = 1;
  G.quota = null;
  G.quotaFail = null;
  G.quotaUrgent = false;
  G.scopeHintT = 0;
  G.onStairsTile = false;
  G.stairCooldown = 0;
  G.hints = HINTS_PER_HOUR;
  G.captured = 0;
  G.investigated = 0;
  G.codex = [];
  G.lockGrace = 0;
  G.guide = null;
  G.emfMarkers = [];
  G.radarInfo = null;
  G.furnK = FURNITURE.map(() => 1);
  G.lookDrags = 0;
  G.lookDragPx = 0;
  G.swipeTurnRad = 0;
  G.floor = 1;
  G.maxFloor = 1;
  G.x = SPAWN_1F.x;
  G.y = SPAWN_1F.y;
  G.angle = SPAWN_1F.angle;
  G.scope = false;
  G.hidden = false;
  G.hideSpot = null;
  G.hideKind = null;
  G.hideFurn = null;
  G.targetFurn = null;
  G.furnFirst = false;
  G.gauge = 0;
  G.lockedGhost = null;
  G.autoCaptureIdx = null;
  G.starterIdx = null;
  G.huntRoute = []; G.routeAge = 0; G.nextRevealCheck=0;
  G.suctionHeld = false;
  G.suctionBtn = false;
  G.suctionKey = false;
  G.suctionRaw = false;
  G.suctionLatch = false;
  G.suctionWarn = 0;
  G.lockFlash = 0;
  G.cutin = null;
  G.furnRattleT = 0;
  G.stunned = 0;
  G.shake = 0;
  G.shakeX = 0;
  G.shakeY = 0;
  G.bob = 0;
  G.stepPhase = 0;
  G.timeSec = 0;
  G.fear = 0;
  G.nearDist = 99;
  G.lastBeat = 0;
  G.beatPulse = 0;
  G.lastBeep = 0;
  G.scanTimer = 0;
  G.targetSpot = null;
  G.nearStairs = false;
  G.areaId = null;
  G.paused = false;
  G.debugFreezeGhosts = false;
  G.debugTimeScale = 1;
  G.emfLevel = 0;
  G.scopeT = 0;
  G.suctionT = 0;
  G.shotFlash = 0;
  G.moveAmt = 0;
  G.bearingRot = 0;
  G.hasTarget = false;
  G.ghostScreen = null;
  lastClockStr = '';
  lastQuotaStr = ''; lastQuotaState = '';
  lastTargetName = ''; lastLockHint = '';
  promptCache = { mode: 'init', text: '' };
  buildScopeScale();
  joy.x = 0; joy.y = 0; joy.pointer = null;
  dom.joyKnob.style.transform = 'translate(0px, 0px)';
  keys.fwd = keys.back = keys.left = keys.right = keys.turnL = keys.turnR = 0;
  keys.shift = false;

  for (const s of SPOTS) { s.investigated = false; s.ghostId = null; }
  resetFurnitureState();
  G.seed = fixedSeed !== null ? fixedSeed : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
  G.ghosts = generateGhosts(G.seed, SPOTS, TOTAL_GHOSTS, G.diff);
  assignFurnitureGhosts(G.ghosts);
  prepareFirstGhost();

  dom.scopeOverlay.classList.add('hidden');
  dom.hiddenOverlay.classList.remove('show');
  dom.hiddenOverlay.classList.remove('peephole');
  dom.chipHidden.hidden = true;
  dom.controls.classList.remove('scoped');
  G.scopeHintT = 0;
  dom.btnScope.classList.remove('pulse');
  dom.suctionFill.style.setProperty('--g', '0%');
  dom.btnSuction.classList.remove('active');
  dom.lockReticle.classList.add('hidden');
  dom.lockReticle.classList.remove('ready', 'sucking', 'warn', 'approach');
  dom.cutin.classList.add('hidden');
  dom.codexModal.classList.add('hidden');
  dom.fxSuction.style.opacity = '0';
  dom.fxHeart.style.opacity = '0';
  dom.targetGuide.classList.add('hidden');
  dom.radarHintFlag.hidden = true;
  dom.radarBox.classList.remove('f2');
  dom.radarFloor.textContent = '1F';
  const mk = dom.markerCanvas.getContext('2d');
  mk.clearRect(0, 0, dom.markerCanvas.width, dom.markerCanvas.height);
  resetHintUi();

  updateHud();
  updateClock(true);
  updateButtonAndPrompt();
  showScreen('playing');
  updatePointerMode();
  audio.playBgm('bgm-house', 0.42);

  const area = areaAt(G.floor, G.x, G.y);
  G.areaId = area.id;
  dom.areaIcon.textContent = area.icon;
  dom.areaName.textContent = areaName(settings.lang, area.id);
  showAreaBanner(area);

  onResize();
  G.guide = computeGuide();
  syncHuntUI();
}

/* --------------------------- INTERACTIONS ----------------------------- */
function computeTargetSpot() {
  if (G.hidden) return null;
  let best = null;
  let bestScore = -1;
  for (const s of SPOTS) {
    if (s.floor !== G.floor) continue;
    const dx = s.x - G.x, dy = s.y - G.y;
    const d = Math.hypot(dx, dy);
    if (d > 1.9) continue;
    const ang = Math.atan2(dy, dx);
    const aDiff = Math.abs(angleDiff(G.angle, ang));
    if (aDiff > 0.62) continue;
    if (!hasLineOfSight(G.floor, G.x, G.y, s.x, s.y)) continue;
    const score = Math.cos(aDiff) * 1.4 - d * 0.55;
    if (score > bestScore) { bestScore = score; best = s; }
  }
  return best;
}

function furnDist(f) {
  return Math.hypot(f.x - G.x, f.y - G.y) - f.r;
}
function computeTargetFurn() {
  if (G.hidden) return null;
  let best = null, bestScore = -1;
  for (const f of FURNITURE) {
    if (f.floor !== G.floor) continue;
    const dx = f.x - G.x, dy = f.y - G.y;
    const d = Math.hypot(dx, dy);
    if (d > 2.8) continue;
    const ang = Math.atan2(dy, dx);
    const aDiff = Math.abs(angleDiff(G.angle, ang));
    if (aDiff > 0.60) continue;
    if (!hasLineOfSight(G.floor, G.x, G.y, f.x, f.y)) continue;
    const edge = Math.max(0.05, d - f.r);
    if (edge > 1.75) continue;
    const score = Math.cos(aDiff) * 1.5 - edge * 0.55;
    if (score > bestScore) { bestScore = score; best = f; }
  }
  return best;
}

/** Position of a ghost's hiding place (spot OR furniture). */
function ghostAnchor(g) {
  if (g.furnIdx !== null && g.furnIdx !== undefined && FURNITURE[g.furnIdx]) {
    const f = FURNITURE[g.furnIdx];
    return { x: f.x, y: f.y, floor: f.floor, area: f.area, furn: f, spot: null };
  }
  const s = SPOTS[g.spotIdx];
  return { x: s.x, y: s.y, floor: s.floor, area: s.area, furn: null, spot: s };
}

/** Deterministically move part of the 50 ghosts into ghostable furniture. */
function assignFurnitureGhosts(ghosts) {
  const rng = mulberry32((G.seed ^ 0x9e3779b9) >>> 0);
  for (const f of FURNITURE) {
    if (!f.ghostable) continue;
    const roll = rng();
    if (roll > 0.62) continue;
    const cands = ghosts.filter((g) => g.state === 'hidden' && g.floor === f.floor && g.area === f.area && (g.furnIdx === null || g.furnIdx === undefined));
    if (!cands.length) continue;
    const g = cands[Math.floor(rng() * cands.length)];
    g.furnIdx = f.idx;
    f.ghostId = g.idx;
    if (g.spotIdx !== null && SPOTS[g.spotIdx] && SPOTS[g.spotIdx].ghostId === g.idx) SPOTS[g.spotIdx].ghostId = null;
    g.homeX = f.x; g.homeY = f.y; g.x = f.x; g.y = f.y;
  }
}

function findStandPos(spot, dist, minAng = 0) {
  for (let k = 0; k < 40; k++) {
    const ang = (k / 40) * TAU + minAng;
    const x = spot.x + Math.cos(ang) * dist;
    const y = spot.y + Math.sin(ang) * dist;
    if (!canStand(spot.floor, x, y, PLAYER_RADIUS)) continue;
    if (!hasLineOfSight(spot.floor, x, y, spot.x, spot.y)) continue;
    return { x, y, angle: Math.atan2(spot.y - y, spot.x - x) };
  }
  return null;
}

// Absorption has one physical range, independent of the wider detection cone.
function inAbsorbRange(g) {
  return !!g && g.state === 'emerged' && g.floor === G.floor &&
    Math.hypot(g.x - G.x, g.y - G.y) <= ABSORB_RANGE + 1e-9 &&
    hasLineOfSight(G.floor, G.x, G.y, g.x, g.y);
}

function canAbsorb(g) {
  return G.scope && !G.hidden && G.screen === 'playing' && inAbsorbRange(g);
}

function findReadyGhost() {
  if (G.hidden || G.screen !== 'playing' || G.paused || G.cutin) return null;
  if (inAbsorbRange(G.lockedGhost)) return G.lockedGhost;
  let best = null, dist = Infinity;
  for (const g of G.ghosts) {
    if (!inAbsorbRange(g)) continue;
    const d = Math.hypot(g.x-G.x,g.y-G.y);
    if (d < dist) { best=g; dist=d; }
  }
  return best;
}

// Find a nearby hiding place, not just a tiny spot under the crosshair.
// The furniture distance is measured to its edge and never through a wall.
function nearbyHiddenGhost() {
  if (G.hidden || G.cutin || G.screen !== 'playing') return null;
  let best = null, bestD = Infinity;
  for (const g of G.ghosts) {
    if (g.state !== 'hidden' || g.floor !== G.floor) continue;
    const a = ghostAnchor(g);
    const d = Math.max(0, Math.hypot(a.x-G.x,a.y-G.y) - (a.furn?.r || 0));
    if (d > REVEAL_RANGE || d >= bestD || !hasLineOfSight(G.floor,G.x,G.y,a.x,a.y)) continue;
    best = g; bestD = d;
  }
  return best;
}

// Pick an unobstructed actual world position within the one-metre capture range.
function closeRevealPositionFrom(px, py, floor, anchorX, anchorY, opts = {}) {
  const heading = Math.atan2(anchorY-py,anchorX-px);
  const anchorVisible=hasLineOfSight(floor,px,py,anchorX,anchorY);
  if(!anchorVisible)return null;
  const skipOverlap=!!opts.skipOverlap;
  for (const strict of (opts.strictOnly ? [true] : [true,false])) for (const r of [0.86,0.76,0.66,0.94,0.56]) {
    for (let i=0;i<32;i++) {
      const a=heading +(i%2 ? 1 : -1)*Math.ceil(i/2)*TAU/32;
      const x=px+Math.cos(a)*r,y=py+Math.sin(a)*r;
      if (!canStand(floor,x,y,PLAYER_RADIUS)) continue;
      if (!hasLineOfSight(floor,px,py,x,y) || (strict&&!hasLineOfSight(floor,x,y,anchorX,anchorY))) continue;
      if (!skipOverlap && G.ghosts.some(g=>g.state==='emerged'&&g.floor===floor&&Math.hypot(g.x-x,g.y-y)<0.45)) continue;
      return {x,y};
    }
  }
  return null;
}
function closeRevealPosition(floor, anchorX, anchorY) {
  return closeRevealPositionFrom(G.x, G.y, floor, anchorX, anchorY);
}

// v0.8.1: audit that a player can walk up to a hiding anchor (spot or ghostable
// furniture), peek through the scope in reveal range and get a close, visible
// emergence point inside the 1 m BUSTERS range.
function bestApproachForAnchor(an) {
  const rad = an.r || 0;
  const extras = [0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.18, 1.24];
  let loose = null, strictOnly = null;
  for (const extra of extras) {
    const ring = rad + extra;
    for (let k = 0; k < 96; k++) {
      const ang = (k / 96) * TAU + 0.033;
      const x = an.x + Math.cos(ang) * ring, y = an.y + Math.sin(ang) * ring;
      if (!canStand(an.floor, x, y, PLAYER_RADIUS)) continue;
      if (isStairsTile(an.floor, Math.floor(x), Math.floor(y)) && y < 2.05) continue;
      if (!hasLineOfSight(an.floor, x, y, an.x, an.y)) continue;
      const d = Math.max(0, Math.hypot(x - an.x, y - an.y) - rad);
      if (d > REVEAL_RANGE + 1e-9) continue;
      const strict = closeRevealPositionFrom(x, y, an.floor, an.x, an.y, { strictOnly: true, skipOverlap: true });
      if (strict) {
        const row = { ok: true, strict: true, d: +d.toFixed(2), stand: { x: +x.toFixed(2), y: +y.toFixed(2) }, close: { x: +strict.x.toFixed(2), y: +strict.y.toFixed(2) }, gap: +Math.hypot(strict.x - x, strict.y - y).toFixed(2) };
        if (pointReachable(an.floor, x, y)) return row;
        if (!strictOnly) strictOnly = row;
      }
      if (!loose) {
        const any = closeRevealPositionFrom(x, y, an.floor, an.x, an.y, { skipOverlap: true });
        if (any) loose = { ok: true, strict: false, d: +d.toFixed(2), stand: { x: +x.toFixed(2), y: +y.toFixed(2) }, close: { x: +any.x.toFixed(2), y: +any.y.toFixed(2) }, gap: +Math.hypot(any.x - x, any.y - y).toFixed(2) };
      }
    }
  }
  return strictOnly || loose || { ok: false, strict: false };
}
let anchorReachCache = null;
function buildReachGrids() {
  if (anchorReachCache) return anchorReachCache;
  const STEP = 0.25, W = Math.ceil(MAP_W / STEP), H = Math.ceil(MAP_H / STEP);
  const grids = {};
  for (const floor of [1, 2]) {
    const vis = new Uint8Array(W * H);
    const q = [];
    const seed = floor === 1 ? SPAWN_1F : STAIR_ARRIVAL;
    // nearest standable cell to the floor's arrival point
    let best = null, bestD = Infinity;
    for (let iy = 0; iy < H; iy++) for (let ix = 0; ix < W; ix++) {
      const x = ix * STEP, y = iy * STEP;
      const d = Math.hypot(x - seed.x, y - seed.y);
      if (d >= bestD) continue;
      if (!canStand(floor, x, y, PLAYER_RADIUS)) continue;
      if (isStairsTile(floor, Math.floor(x), Math.floor(y)) && y < 2.05) continue;
      best = iy * W + ix; bestD = d;
    }
    if (best !== null) {
      vis[best] = 1; q.push(best);
      for (let head = 0; head < q.length; head++) {
        const id = q[head], x = id % W, y = (id / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const ni = ny * W + nx;
          if (vis[ni]) continue;
          const wx = nx * STEP, wy = ny * STEP;
          if (!canStand(floor, wx, wy, PLAYER_RADIUS)) continue;
          if (isStairsTile(floor, Math.floor(wx), Math.floor(wy)) && wy < 2.05) continue;
          vis[ni] = 1; q.push(ni);
        }
      }
    }
    grids[floor] = { W, H, STEP, vis };
  }
  anchorReachCache = grids;
  return grids;
}
function pointReachable(floor, x, y) {
  const g = buildReachGrids()[floor];
  if (!g) return false;
  const ix = Math.round(x / g.STEP), iy = Math.round(y / g.STEP);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = ix + dx, ny = iy + dy;
    if (nx < 0 || ny < 0 || nx >= g.W || ny >= g.H) continue;
    if (g.vis[ny * g.W + nx]) return true;
  }
  return false;
}
function auditAnchorAccess() {
  const out = { spots: [], furniture: [], badSpots: [], badFurniture: [] };
  const finish = (r, extra) => {
    if (r.stand) r.reachable = pointReachable(extra.floor, r.stand.x, r.stand.y);
    else r.reachable = false;
    return r;
  };
  for (const s of SPOTS) {
    const r = finish(bestApproachForAnchor({ kind: 'spot', id: s.id, idx: s.idx, x: s.x, y: s.y, floor: s.floor, r: 0, area: s.area }), { floor: s.floor });
    r.reachableToAnchor = pointReachable(s.floor, s.x, s.y) || r.reachable;
    const row = { kind: 'spot', id: s.id, idx: s.idx, area: s.area, floor: s.floor, x: s.x, y: s.y, ...r };
    out.spots.push(row);
    if (!r.ok || !r.strict || !r.reachable) out.badSpots.push(row);
  }
  for (const f of FURNITURE) {
    if (!f.ghostable) continue;
    const r = finish(bestApproachForAnchor({ kind: 'furn', id: f.id, idx: f.idx, x: f.x, y: f.y, floor: f.floor, r: f.r, area: f.area }), { floor: f.floor });
    const row = { kind: 'furn', id: f.id, idx: f.idx, area: f.area, floor: f.floor, x: f.x, y: f.y, r: f.r, ...r };
    out.furniture.push(row);
    if (!r.ok || !r.strict || !r.reachable) out.badFurniture.push(row);
  }
  return out;
}
function auditCurrentGhosts() {
  const rows = G.ghosts.map((g) => {
    const a = ghostAnchor(g);
    const r = bestApproachForAnchor({ kind: a.furn ? 'furn' : 'spot', id: a.furn ? a.furn.id : (a.spot ? a.spot.id : null), idx: g.idx, x: a.x, y: a.y, floor: a.floor, r: a.furn ? a.furn.r : 0, area: a.area });
    return { ghost: g.idx, uid: g.uid, state: g.state, floor: g.floor, area: g.area, furnIdx: g.furnIdx, spotIdx: g.spotIdx, anchorX: +a.x.toFixed(3), anchorY: +a.y.toFixed(3), ...r };
  });
  return { total: rows.length, ok: rows.filter((x) => x.ok && x.strict).length, bad: rows.filter((x) => !x.ok || !x.strict), rows };
}

function prepareFirstGhost() {
  let done=false;
  try { done=localStorage.getItem(INTRO_KEY)==='1'; } catch(e) {}
  if (done || !G.ghosts.length) return;
  const g = G.ghosts.find(g=>g.floor===1 && g.area==='f1_hall') || G.ghosts[0];
  const pos = closeRevealPosition(1,G.x+Math.cos(G.angle),G.y+Math.sin(G.angle));
  if (!pos) return;
  // Move one already-generated individual, not an extra or pre-captured ghost.
  if (g.furnIdx !== null && FURNITURE[g.furnIdx]?.ghostId===g.idx) FURNITURE[g.furnIdx].ghostId=null;
  const old = SPOTS[g.spotIdx];
  if (old?.ghostId===g.idx) old.ghostId=null;
  const hall = SPOTS.filter(s=>s.floor===1&&s.area==='f1_hall'&&s.ghostId===null)
    .sort((a,b)=>Math.hypot(a.x-G.x,a.y-G.y)-Math.hypot(b.x-G.x,b.y-G.y))[0];
  if (hall) { g.spotIdx=hall.idx; hall.ghostId=g.idx; }
  g.furnIdx=null; g.floor=1; g.area='f1_hall'; g.starter=true;
  g.homeX=g.x=pos.x; g.homeY=g.y=pos.y; g.state='emerged'; g.discovered=true;
  g.revealedAt=performance.now()-1500; g.revealAge=0; g.stunTimer=0;
  G.starterIdx=g.idx; G.angle=Math.atan2(g.y-G.y,g.x-G.x);
}

function autoRevealNearby() {
  // v0.7 role split: hidden ghosts only show themselves through the scope.
  // Peek near a piece of furniture / spot with the scope raised to reveal it.
  if (!G.scope) return null;
  if (G.hidden || G.cutin || G.ghosts.some(g=>g.state==='emerged'&&g.floor===G.floor&&
      Math.hypot(g.x-G.x,g.y-G.y)<=1.6&&hasLineOfSight(G.floor,G.x,G.y,g.x,g.y))) return null;
  const g=nearbyHiddenGhost();
  if (!g) return null;
  const a=ghostAnchor(g);
  // v0.8.1: do not refuse to reveal when the immediate close spot is tight —
  // revealGhost() falls back to the nearest open, visible emergence point.
  if (a.spot && !a.spot.investigated) { a.spot.investigated=true; G.investigated++; }
  if (a.furn) a.furn.investigated=true;
  revealGhost(g);
  updateHud();
  showSignal('👻','violet');
  audio.play('creak',{vol:0.45,rate:1.18});
  try { if (navigator.vibrate) navigator.vibrate(18); } catch(e) {}
  return g;
}

function showScopeHint() {
  if (G.scope) return;
  G.scopeHintT = 1.3;
  showSignal('◎', 'cyan');
  audio.beep(0.5, 0.28);
  dom.btnScope.classList.remove('pulse');
  void dom.btnScope.offsetWidth;
  dom.btnScope.classList.add('pulse');
}

function requestCapture() {
  if (G.screen !== 'playing' || G.paused || G.cutin) return;
  // v0.7 role split: the naked-eye (gun raised) mode is exploration only.
  // No lock-on, no suction — point the player to the scope instead.
  if (!G.scope) { showScopeHint(); return; }
  if (G.autoCaptureIdx !== null && G.suctionLatch) {
    G.autoCaptureIdx=null; G.suctionLatch=false; G.suctionHeld=false; G.gauge=0;
    audio.stopSuction(); return;
  }
  if (!findReadyGhost()) autoRevealNearby();
  const g=findReadyGhost();
  if (!g) { G.suctionWarn=1.2; audio.beep(0.65,0.3); return; }
  if (G.lockedGhost!==g) { G.lockedGhost=g; G.gauge=0; G.lockGrace=LOCK_GRACE_SEC; }
  G.autoCaptureIdx=g.idx; G.suctionLatch=true; G.suctionHeld=true;
  audio.lockOn();
}

function updateSuctionButton() {
  const scoped = G.scope;
  const ready = scoped && !!findReadyGhost();
  const active = G.suctionHeld && G.autoCaptureIdx!==null;
  dom.btnSuction.classList.toggle('disabled', !ready && !active);
  dom.btnSuction.classList.toggle('in-range', ready && !active);
  dom.btnSuction.setAttribute('aria-pressed',String(active));
  // suction button exists only in scope mode; in naked-eye mode the
  // "scope to catch" guide chip takes its place.
  dom.btnSuction.hidden = !scoped;
  if (dom.btnScopeHint) dom.btnScopeHint.hidden = scoped;
  const label=t(settings.lang,active?'hunt.cancel':ready?'hunt.buttonCapture':'btn.suction');
  if (dom.suctionLabel.textContent!==label) dom.suctionLabel.textContent=label;
}

function syncHuntUI() {
  // v0.8: naked eye = pure exploration (no ghost cues, no place names, no
  // direction arrow, no EMF); reaction only appears once the scope is raised.
  const ready=findReadyGhost();
  const guide=G.guide; // v0.8: computeGuide() is null unless scoped AND a ghost reacts in range
  const g=ready || (guide ? G.ghosts[guide.ghostIdx] : null) || null;
  let state='explore',title=t(settings.lang,'hunt.explore'),detail=t(settings.lang,'hunt.exploreHelp'),range='—';
  let arrow=guide?.rot || 0;
  if (!G.scope) {
    state='explore';
    title=t(settings.lang,'hunt.explore');
    detail=t(settings.lang,'hunt.exploreHelp');
    range='—';
    arrow=0;
  } else if (G.hidden) { state='hidden'; title=t(settings.lang,'btn.exit'); detail=t(settings.lang,'hunt.exitHelp'); }
  else if (ready) {
    const first=ready.starter && G.captured===0;
    const d=Math.hypot(ready.x-G.x,ready.y-G.y);
    range=d.toFixed(2)+'m';
    state=G.suctionHeld?'capturing':'ready';
    title=G.suctionHeld?t(settings.lang,'lock.absorbing'):(first?t(settings.lang,'hunt.first'):t(settings.lang,'hunt.ready'));
    detail=G.suctionHeld?t(settings.lang,'hunt.progress',{p:Math.round(G.gauge*100)}):t(settings.lang,'hunt.tap');
    arrow=angleDiff(G.angle,Math.atan2(ready.y-G.y,ready.x-G.x));
  } else if (g && g.state!=='captured' && g.floor===G.floor) {
    const a=ghostAnchor(g);
    const d=guide?.dist ?? Math.hypot(g.x-G.x,g.y-G.y);
    range=d.toFixed(1)+'m';
    if (g.state==='hidden') {
      state='signal'; title=t(settings.lang,'hunt.signal');
      detail=t(settings.lang,'hunt.hiddenHelp',{place:a.furn?furnName(settings.lang,a.furn):spotName(settings.lang,a.spot)});
    } else {
      state='approach'; title=t(settings.lang,'hunt.approach'); detail=t(settings.lang,'hunt.move');
    }
    if (guide?.blocked) detail=t(settings.lang,'hunt.wall');
  } else {
    // scoped but nothing within scopeDetect on this floor = silence
    state='silent'; title=t(settings.lang,'hunt.silent'); detail=t(settings.lang,'hunt.silentHelp');
    range='—'; arrow=0;
  }
  const panel=dom.huntPanel;
  panel.dataset.state=state;
  if(dom.huntTitle.textContent!==title) dom.huntTitle.textContent=title;
  if(dom.huntDetail.textContent!==detail) dom.huntDetail.textContent=detail;
  if(dom.huntRange.textContent!==range) dom.huntRange.textContent=range;
  dom.huntArrow.style.setProperty('--rot',(arrow*180/Math.PI).toFixed(0)+'deg');
  dom.huntProgress.hidden=state!=='capturing';
  dom.huntProgressFill.style.width=Math.round(G.gauge*100)+'%';
}

function rangePrompt(g) {
  if (!g) return t(settings.lang, 'lock.first');
  if (G.hidden) return t(settings.lang, 'scope.hold');
  if (canAbsorb(g)) return t(settings.lang, 'hunt.tap');
  const d = Math.hypot(g.x - G.x, g.y - G.y);
  return t(settings.lang, 'lock.approach', { d: Math.max(0.01, Math.ceil((d - ABSORB_RANGE) * 100) / 100).toFixed(2) });
}

// Give ghosts a reachable, unobstructed emergence point outside furniture.
function revealGhost(g) {
  g.state = 'emerged';
  g.discovered = true;
  g.revealedAt = performance.now();
  g.revealAge = 0;
  const anchor = { x: g.homeX, y: g.homeY };
  const close=closeRevealPosition(g.floor,anchor.x,anchor.y);
  if(close){ g.homeX=close.x; g.homeY=close.y; }
  else if (!canStand(g.floor, anchor.x, anchor.y, PLAYER_RADIUS)) {
    const heading = Math.atan2(G.y - anchor.y, G.x - anchor.x);
    let clear = null;
    for (const radius of [0.35, 0.55, 0.75, 1.0, 1.3, 1.65, 2.0, 2.5, 3.0]) {
      for (let i = 0; i < 32; i++) {
        const a = heading + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU / 32;
        const x = anchor.x + Math.cos(a) * radius, y = anchor.y + Math.sin(a) * radius;
        if (!canStand(g.floor, x, y, PLAYER_RADIUS)) continue;
        if (!hasLineOfSight(g.floor, G.x, G.y, x, y)) continue;
        clear = { x, y }; break;
      }
      if (clear) break;
    }
    if (clear) { g.homeX = clear.x; g.homeY = clear.y; }
  }
  g.x = g.homeX;
  g.y = g.homeY;
  g.stunTimer = 0;
  g.cooldown = 0;
  g.revealGrace=3;
}

function enterHide(target, kind = 'spot') {
  G.hidden = true;
  G.hideKind = kind;
  if (kind === 'furn') { G.hideFurn = target; G.hideSpot = null; }
  else { G.hideSpot = target; G.hideFurn = null; }
  G.suctionHeld = false; G.suctionBtn = false; G.suctionLatch = false; G.autoCaptureIdx = null; G.suctionRaw = false;
  audio.stopSuction();
  if (kind !== 'furn' && G.scope) setScope(false);
  G.gauge = 0; G.lockedGhost = null; G.lockGrace = 0;
  dom.hiddenOverlay.classList.add('show');
  dom.hiddenOverlay.classList.toggle('peephole', kind === 'furn');
  dom.chipHidden.hidden = false;
  showSignal('🫥', 'green');
  audio.interact('cloth');
}

function exitHide() {
  G.hidden = false;
  G.hideKind = null;
  G.hideSpot = null;
  G.hideFurn = null;
  dom.hiddenOverlay.classList.remove('show');
  dom.hiddenOverlay.classList.remove('peephole');
  dom.chipHidden.hidden = true;
  showSignal('✦', 'cyan');
  audio.interact('cloth');
}

function changeFloor() {
  G.floor = G.floor === 1 ? 2 : 1;
  G.maxFloor = Math.max(G.maxFloor, G.floor);
  G.x = STAIR_ARRIVAL.x;
  G.y = STAIR_ARRIVAL.y;
  G.angle = STAIR_ARRIVAL.angle;
  if (G.scope) setScope(false);
  G.hidden = false;
  G.hideKind = null; G.hideFurn = null; G.hideSpot = null;
  dom.hiddenOverlay.classList.remove('show');
  dom.hiddenOverlay.classList.remove('peephole');
  dom.chipHidden.hidden = true;
  G.gauge = 0; G.lockedGhost = null; G.lockGrace = 0;
  G.suctionHeld = false; G.suctionBtn = false; G.suctionLatch = false; G.autoCaptureIdx = null; G.suctionRaw = false;
  audio.stopSuction();
  audio.interact('door');
  audio.playBgm(G.floor === 2 ? 'bgm-attic' : 'bgm-house', 0.42);
  flash('white');
  G.shake = Math.max(G.shake, 0.15);
  G.areaId = null;
}

function setScope(on) {
  if (G.scope === on) return;
  G.scope = on;
  G.gauge = 0;
  G.lockedGhost = null;
  G.lockGrace = 0;
  G.suctionLatch = false; G.autoCaptureIdx = null; G.suctionRaw = false; G.suctionWarn = 0;
  if (!on) { G.suctionHeld = false; G.suctionBtn = false; audio.stopSuction(); G.voiceGhostIdx = null; audio.stopCaptureVoice(); }
  if (on) {
    // the overlay fades in as the gun lifts to the centre (scopeT)
    dom.scopeOverlay.classList.remove('hidden');
    dom.scopeOverlay.style.opacity = '0';
  }
  dom.lockReticle.classList.add('hidden');
  dom.lockReticle.classList.remove('ready', 'sucking', 'warn', 'approach');
  updateButtonAndPrompt();
  if (on) audio.scopeOn(); else audio.scopeOff();
  try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* ignore */ }
}
function toggleScope() {
  if (G.screen !== 'playing' || G.paused || G.cutin) return;
  setScope(!G.scope);
}

function useHint() {
  if (G.screen !== 'playing' || G.paused || G.cutin) return;
  if (G.hints <= 0) {
    bumpChip(dom.chipHint);
    showSignal('💡', 'gold');
    audio.beep(0.65, 0.28);
    return;
  }
  const cands = G.ghosts.filter((g) => g.state === 'hidden' || g.state === 'emerged');
  if (!cands.length) return;
  let best = null, bd = Infinity;
  for (const g of cands) {
    const a = ghostAnchor(g);
    const px = g.state === 'emerged' ? g.x : a.x;
    const py = g.state === 'emerged' ? g.y : a.y;
    const d = Math.hypot(px - G.x, py - G.y) + (g.floor !== G.floor ? 40 : 0);
    if (d < bd) { bd = d; best = g; }
  }
  G.hints--;
  audio.hint();
  bumpChip(dom.chipHint);
  updateHud();
  const anchor = ghostAnchor(best);
  const emerged = best.state === 'emerged';
  G.hintTarget = {
    x: emerged ? best.x : anchor.x,
    y: emerged ? best.y : anchor.y,
    floor: best.floor,
    ghostIdx: best.idx,
  };
  G.hintUntil = performance.now() + 6500;
  dom.hintFloor.textContent = `${best.floor}F`;
  dom.hintFloor.className = 'hint-floor' + (best.floor === 2 ? ' f2' : '');
  dom.hintRoom.textContent = areaName(settings.lang, best.area);
  dom.hintSpot.textContent = emerged ? `◌ ${ghostName(settings.lang, best)}` : (anchor.furn ? furnName(settings.lang, anchor.furn) : spotName(settings.lang, anchor.spot));
  dom.hintToast.hidden = false;
  dom.hintToast.style.animation = 'none';
  void dom.hintToast.offsetWidth;
  dom.hintToast.style.animation = '';
  dom.hintRadar.hidden = false;
  showSignal('💡', 'gold');
}

/* ---------------------- CAPTURE PLACE / CODEX DATA --------------------- */
function ghostPlace(g) {
  if (g.starter) return {floor:1,area:'f1_hall',placeJa:'ホール入口',placeEn:'Hall entrance',furnIdx:null,spotId:null};
  if (g.furnIdx !== null && g.furnIdx !== undefined && FURNITURE[g.furnIdx]) {
    const f = FURNITURE[g.furnIdx];
    return { floor: f.floor, area: f.area, placeJa: f.nameJa, placeEn: f.nameEn, furnIdx: f.idx, spotId: null };
  }
  const s = SPOTS[g.spotIdx];
  return { floor: g.floor, area: g.area, placeJa: s.nameJa, placeEn: s.nameEn, furnIdx: null, spotId: s.id };
}
function makeCodexEntry(g) {
  const pl = ghostPlace(g);
  return {
    idx: g.idx, uid: g.uid, nameJa: g.nameJa, nameEn: g.nameEn,
    area: pl.area, floor: pl.floor, spotId: pl.spotId, furnIdx: pl.furnIdx,
    placeJa: pl.placeJa, placeEn: pl.placeEn,
    traits: g.traits.map((tr) => tr.key),
    traitJa: g.traits.map((tr) => tr.ja),
    traitEn: g.traits.map((tr) => tr.en),
    rarity: g.rarity || 'normal', familyJa: g.familyJa, familyEn: g.familyEn, bodyType: g.bodyType,
  };
}
function codexEntryName(e) { return settings.lang === 'ja' ? e.nameJa : e.nameEn; }
function placeLine(e) {
  const place = settings.lang === 'ja' ? e.placeJa : e.placeEn;
  return `${e.floor}F ${areaName(settings.lang, e.area)} · ${place}`;
}

function captureGhost(g) {
  g.state = 'captured';
  g.captureCount = (g.captureCount || 0) + 1;
  G.captured++;
  G.autoCaptureIdx=null;
  try { localStorage.setItem(INTRO_KEY,'1'); } catch(e) {}
  const entry = makeCodexEntry(g);
  G.codex.push(entry);
  G.gauge = 0;
  G.lockedGhost = null;
  G.lockGrace = 0;
  G.suctionHeld = false; G.suctionBtn = false; G.suctionKey = false; G.suctionLatch = false; G.autoCaptureIdx = null; G.suctionRaw = false;
  G.shotFlash = 1;
  audio.stopSuction();
  audio.stopCaptureVoice(true);
  const vrec = audio.playCaptureVoice(g);
  G.lastVoice = audio.lastVoice ? { ...audio.lastVoice } : { idx: g.idx, uid: g.uid, signature: vrec.signature, ok: false };
  audio.capture();
  flash('cyan');
  G.shake = Math.max(G.shake, 0.65);
  showSignal('✦', 'cyan');
  bumpChip(dom.chipGhost);
  dom.lockReticle.classList.add('hidden');
  dom.lockReticle.classList.remove('ready', 'sucking', 'warn', 'approach');
  dom.suctionFill.style.setProperty('--g', '0%');
  dom.btnSuction.classList.remove('active');
  updateHud();
  const pendingClear = G.captured >= (G.goal || TOTAL_GHOSTS);
  showCutin(g, entry, pendingClear);
  // Only idle portrait is needed after capture. Release high-res animation buffers.
  if (g.frames) { for(const key of Object.keys(g.frames)) { if(key!=='idle') delete g.frames[key]; } if(g.frames.idle) delete g.frames.idle.scopeFrame; }
}

/* -------------------- SEALED! CUT-IN (1.35s, tap skip) ------------------- */
function showCutin(g, entry, pendingClear) {
  G.cutin = { ghostIdx: g.idx, until: performance.now() + 1350, pendingClear: !!pendingClear };
  dom.cutinSealed.textContent = t(settings.lang, 'cutin.sealed');
  dom.cutinName.textContent = codexEntryName(entry);
  const rk = entry.rarity;
  dom.cutinRarity.textContent = t(settings.lang, 'rarity.' + rk);
  dom.cutinRarity.className = 'cutin-badge rarity ' + rk;
  const body = BODY_LABELS[entry.bodyType] || { ja: entry.familyJa, en: entry.familyEn };
  dom.cutinFamily.textContent = t(settings.lang, 'codex.family') + ': ' + (settings.lang === 'ja' ? body.ja : body.en);
  dom.cutinPlace.textContent = placeLine(entry);
  dom.cutinCount.textContent = t(settings.lang, 'cutin.count', { n: G.captured, total: G.goal || TOTAL_GHOSTS });
  dom.cutinSkip.textContent = t(settings.lang, 'cutin.skip');
  drawGhostPortrait(dom.cutinPortrait, g, { tint: rk === 'mutant' ? 'amber' : 'cyan' });
  dom.cutin.classList.remove('hidden');
  dom.cutin.style.animation = 'none';
  void dom.cutin.offsetWidth;
  dom.cutin.style.animation = '';
}
function closeCutin() {
  if (!G.cutin) return;
  const pc = G.cutin.pendingClear;
  G.cutin = null;
  dom.cutin.classList.add('hidden');
  if (pc && G.screen === 'playing') clearGame();
}
function tickCutin(now) {
  if (G.cutin && now >= G.cutin.until) closeCutin();
}

/* --------------------------- CODEX MODAL ------------------------------- */
let codexReturn = null;
function codexDetail(e) {
  dom.codexDetailName.textContent = codexEntryName(e);
  dom.codexDetailBadges.innerHTML = '';
  const r = document.createElement('span');
  r.className = 'codex-detail-badge rarity ' + e.rarity;
  r.textContent = t(settings.lang, 'rarity.' + e.rarity);
  dom.codexDetailBadges.appendChild(r);
  const body = BODY_LABELS[e.bodyType] || { ja: e.familyJa, en: e.familyEn };
  const b2 = document.createElement('span');
  b2.className = 'codex-detail-badge';
  b2.textContent = t(settings.lang, 'codex.family') + ': ' + (settings.lang === 'ja' ? body.ja : body.en);
  dom.codexDetailBadges.appendChild(b2);
  dom.codexDetailPlace.textContent = t(settings.lang, 'codex.place') + ': ' + placeLine(e);
  const trs = settings.lang === 'ja' ? (e.traitJa || []) : (e.traitEn || []);
  dom.codexDetailTraits.textContent = trs.length ? t(settings.lang, 'codex.traits') + ': ' + trs.join(' · ') : '';
  const g = G.ghosts[e.idx];
  if (g) drawGhostPortrait(dom.codexDetailCanvas, g);
}
function renderCodexModal() {
  dom.codexTitle.textContent = t(settings.lang, 'codex.title');
  dom.codexCount.textContent = t(settings.lang, 'codex.count', { n: G.codex.length, total: G.goal || TOTAL_GHOSTS });
  dom.codexEmpty.hidden = G.codex.length > 0;
  dom.codexGrid.innerHTML = '';
  const entries = G.codex.slice().reverse();
  entries.forEach((e, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'codex-entry' + (i === 0 ? ' active' : '');
    b.dataset.ghost = String(e.idx);
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    const g = G.ghosts[e.idx];
    if (g) drawGhostPortrait(cv, g);
    b.appendChild(cv);
    const nm = document.createElement('span');
    nm.className = 'codex-entry-name';
    nm.textContent = codexEntryName(e);
    b.appendChild(nm);
    const rar = document.createElement('span');
    rar.className = 'codex-entry-rar ' + e.rarity;
    rar.textContent = t(settings.lang, 'rarity.' + e.rarity);
    b.appendChild(rar);
    b.addEventListener('click', () => {
      dom.codexGrid.querySelectorAll('.codex-entry').forEach((el) => el.classList.toggle('active', el === b));
      codexDetail(e);
      audio.click();
    });
    dom.codexGrid.appendChild(b);
  });
  if (entries.length) codexDetail(entries[0]);
  else {
    dom.codexDetailName.textContent = '—';
    dom.codexDetailBadges.innerHTML = '';
    dom.codexDetailPlace.textContent = '';
    dom.codexDetailTraits.textContent = '';
    const c = dom.codexDetailCanvas.getContext('2d');
    c.clearRect(0, 0, dom.codexDetailCanvas.width, dom.codexDetailCanvas.height);
  }
}
function openCodex() {
  if (G.cutin) return;
  if (G.screen === 'playing') {
    G.paused = true;
    G.suctionBtn = false; G.suctionKey = false; G.suctionHeld = false; G.suctionLatch = false; G.autoCaptureIdx = null; G.suctionRaw = false;
    audio.stopSuction();
    if (G.scope) setScope(false);
    codexReturn = 'playing';
  } else {
    codexReturn = G.screen;
  }
  renderCodexModal();
  dom.codexModal.classList.remove('hidden');
  audio.click();
}
function closeCodex() {
  if (dom.codexModal.classList.contains('hidden')) return;
  dom.codexModal.classList.add('hidden');
  if (codexReturn === 'playing' && G.screen === 'playing') {
    G.paused = false;
    updatePointerMode();
  }
  codexReturn = null;
  audio.click();
}

function triggerHit(g) {
  G.stunned = 1.15;
  G.shake = Math.max(G.shake, 1.0);
  G.beatPulse = 1;
  flash('red');
  showSignal('⚠', 'red');
  audio.jumpscare();
  g.stunTimer = 4.5;
  g.driftAngle += Math.PI * 0.9;
  if (G.scope) { G.gauge = 0; G.suctionLatch = false; }
}

function relocateGhost(g) {
  // Ghost slips into another uninvestigated spot on the same floor.
  const candidates = SPOTS.filter((s) => s.floor === g.floor && !s.investigated && (s.ghostId === null || s.ghostId === g.idx) && s.idx !== g.spotIdx);
  if (candidates.length < 4) return;
  if (g.furnIdx !== null && g.furnIdx !== undefined && FURNITURE[g.furnIdx]) {
    if (FURNITURE[g.furnIdx].ghostId === g.idx) FURNITURE[g.furnIdx].ghostId = null;
    g.furnIdx = null;
  }
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  const oldSpot = SPOTS[g.spotIdx];
  if (oldSpot.ghostId === g.idx) oldSpot.ghostId = null;
  pick.ghostId = g.idx;
  g.spotIdx = pick.idx;
  g.homeX = pick.x;
  g.homeY = pick.y;
  g.x = pick.x;
  g.y = pick.y;
  g.state = 'hidden';
  g.discovered = false;
  g.revealAge = 0;
  if (G.lockedGhost === g) {
    G.lockedGhost = null;
    G.gauge = 0;
    G.suctionLatch = false;
    dom.lockReticle.classList.add('hidden');
  }
}

/* --------------------------- END CONDITIONS --------------------------- */
function buildCodexList(container, codex, released) {
  container.innerHTML = '';
  if (!codex.length) {
    const d = document.createElement('div');
    d.className = 'codex-chip';
    d.textContent = t(settings.lang, released ? 'gameover.none' : 'clear.codex');
    container.appendChild(d);
    return;
  }
  for (const c of codex) {
    const s = document.createElement('span');
    s.className = 'codex-chip';
    const i = document.createElement('i');
    i.textContent = c.uid;
    s.appendChild(i);
    s.appendChild(document.createTextNode((settings.lang === 'ja' ? c.nameJa : c.nameEn) + ' · ' + areaName(settings.lang, c.area)));
    container.appendChild(s);
  }
}

function buildReleaseFx() {
  const box = dom.releaseFx;
  box.innerHTML = '';
  const total = clamp(16 + G.captured * 2, 18, 36);
  for (let i = 0; i < total; i++) {
    const sp = document.createElement('span');
    sp.className = 'rel-ghost';
    const ang = Math.random() * TAU;
    const dist = 24 + Math.random() * 46; // vmin
    const dx = Math.cos(ang) * dist;
    const dy = Math.sin(ang) * dist * 0.9 - 6;
    sp.style.setProperty('--dx', dx.toFixed(1) + 'vmin');
    sp.style.setProperty('--dy', dy.toFixed(1) + 'vmin');
    sp.style.setProperty('--rot', (Math.random() * 160 - 80).toFixed(0) + 'deg');
    sp.style.setProperty('--dur', (1.25 + Math.random() * 1.15).toFixed(2) + 's');
    sp.style.setProperty('--delay', (Math.random() * 0.4).toFixed(2) + 's');
    sp.style.setProperty('--sc', (0.7 + Math.random() * 1.5).toFixed(2));
    sp.style.filter = `hue-rotate(${(Math.random() * 70 - 35).toFixed(0)}deg)`;
    box.appendChild(sp);
  }
  // restart crack flash animation
  const crack = document.querySelector('.crack-layer');
  if (crack) {
    crack.style.animation = 'none';
    void crack.offsetWidth;
    crack.style.animation = '';
  }
}

/** Evaluate the hourly quotas at game hour `h`. Returns true when the run ended. */
function applyQuotaCheck(h) {
  if (G.screen !== 'playing') return false;
  const qs = evaluateQuotas(h, G.captured, G.quotas || quotasFor(G.clockMult));
  G.quota = qs;
  if (qs.failed) { updateClock(true); updateQuotaHud(); triggerRelease(qs.failed); return true; }
  if (h >= 4) {
    updateClock(true);
    if (G.captured >= (G.goal || TOTAL_GHOSTS)) clearGame();
    return true;
  }
  updateQuotaHud();
  return false;
}

/** Release (defeat) — quota missed at 02:00 / 03:00 / 04:00. */
function triggerRelease(fail) {
  if (G.screen !== 'playing') return;
  const goal = G.goal || TOTAL_GHOSTS;
  G.quotaFail = fail || { hour: 4, need: goal, captured: G.captured, short: Math.max(0, goal - G.captured), key: 'quota.h3' };
  G.screen = 'gameover';
  G.paused = false;
  G.scope = false;
  G.hidden = false;
  G.hideKind = null; G.hideFurn = null; G.hideSpot = null;
  G.cutin = null;
  dom.cutin.classList.add('hidden');
  dom.hiddenOverlay.classList.remove('show');
  dom.hiddenOverlay.classList.remove('peephole');
  G.suctionHeld = false; G.suctionBtn = false; G.suctionKey = false; G.suctionLatch = false; G.autoCaptureIdx = null; G.suctionRaw = false;
  audio.stopSuction();
  audio.stopCaptureVoice(true);
  G.voiceGhostIdx = null;
  audio.stopBgm(0.4);
  audio.release();
  for (const g of G.ghosts) if (g.state === 'captured') g.state = 'released';
  const f = G.quotaFail;
  const timeTxt = `${pad2(f.hour)}:00`;
  const label = t(settings.lang, f.key || 'quota.h3');
  dom.goEyebrow.textContent = t(settings.lang, 'gameover.quotaEyebrow', { time: timeTxt });
  dom.goTitle.textContent = t(settings.lang, 'gameover.quotaTitle');
  dom.goSub.textContent = t(settings.lang, 'gameover.quotaSub', { label, need: f.need, got: f.captured, short: f.short });
  if (dom.goQuotaMain) dom.goQuotaMain.textContent = t(settings.lang, 'gameover.quotaMain', { label, need: f.need, got: f.captured });
  if (dom.goQuotaShort) dom.goQuotaShort.textContent = t(settings.lang, 'gameover.quotaShort', { short: f.short });
  dom.goCaptured.textContent = `${G.captured} / ${G.goal || TOTAL_GHOSTS}`;
  dom.goSpots.textContent = `${G.investigated} / ${TOTAL_SPOTS}`;
  dom.goFloor.textContent = `${G.maxFloor}F`;
  dom.goTime.textContent = timeTxt;
  buildCodexList(dom.goCodexList, G.codex, true);
  buildReleaseFx();
  showScreen('gameover');
  updatePointerMode();
}

/** Legacy alias kept for older callers/debug paths. */
function triggerTimeout() {
  const h = currentGameHour();
  const goal = G.goal || TOTAL_GHOSTS;
  const qs = evaluateQuotas(h >= 4 ? 4 : h, G.captured, G.quotas || quotasFor(G.clockMult));
  triggerRelease(qs.failed || { hour: 4, need: goal, captured: G.captured, short: Math.max(0, goal - G.captured), key: 'quota.h3' });
}

function clearGame() {
  if (G.screen !== 'playing') return;
  G.screen = 'clear';
  G.paused = false;
  G.scope = false;
  G.hidden = false;
  G.hideKind = null; G.hideFurn = null; G.hideSpot = null;
  G.cutin = null;
  dom.cutin.classList.add('hidden');
  dom.hiddenOverlay.classList.remove('show');
  dom.hiddenOverlay.classList.remove('peephole');
  G.suctionHeld = false; G.suctionBtn = false; G.suctionKey = false; G.suctionLatch = false; G.autoCaptureIdx = null; G.suctionRaw = false;
  audio.stopSuction();
  audio.stopCaptureVoice(true);
  G.voiceGhostIdx = null;
  audio.stopBgm(0.5);
  audio.clearSting();
  dom.clCaptured.textContent = `${G.captured} / ${G.goal || TOTAL_GHOSTS}`;
  dom.clSpots.textContent = `${G.investigated} / ${TOTAL_SPOTS}`;
  dom.clTime.textContent = fmtClock(currentGameHour());
  dom.clReal.textContent = formatEstimate(G.elapsed);
  buildCodexList(dom.clCodexList, G.codex, false);
  showScreen('clear');
  updatePointerMode();
}

/* ------------------------------- UPDATE ------------------------------- */
function update(dt, now) {
  G.timeSec += dt;

  // ---- clock + hourly quota deadlines (v0.7) ----
  const starter=G.starterIdx!==null?G.ghosts[G.starterIdx]:null;
  const intro=starter?.state==='emerged' && G.captured===0 && starter.floor===G.floor && Math.hypot(starter.x-G.x,starter.y-G.y)<2.0;
  if (!intro) G.elapsed += dt * (G.debugTimeScale || 1);
  const h = currentGameHour();
  if (applyQuotaCheck(h)) return;
  const hi = Math.min(3, Math.floor(h));
  if (hi > G.hourIndex) {
    G.hourIndex = hi;
    G.hints = Math.min(MAX_HINTS, G.hints + HINTS_PER_HOUR);
    audio.hourBell();
    showClockFlash(`${pad2(hi)}:00`);
    bumpChip(dom.chipHint);
    showSignal('🔔', 'gold');
    updateHud();
  }
  updateClock();
  updateQuotaHud();
  G.scopeHintT = Math.max(0, G.scopeHintT - dt);

  // ---- flashlight flicker ----
  const tsec = G.timeSec;
  let fl = 0.9 + 0.07 * Math.sin(tsec * 11.3) + 0.045 * Math.sin(tsec * 27.1);
  const dip = Math.sin(tsec * 0.83 + Math.sin(tsec * 0.37) * 2.1);
  if (dip > 0.972) fl *= 0.55 + 0.25 * Math.sin(tsec * 70);
  if (dip < -0.992) fl *= 0.82;
  G.flicker = fl;

  // ---- movement ----
  const fwd = clamp(keys.fwd - keys.back - joy.y, -1, 1);
  const strafe = clamp(keys.right - keys.left + joy.x, -1, 1);
  const turn = (keys.turnR - keys.turnL);
  if (turn !== 0) G.angle += turn * (G.scope ? 1.5 : 2.4) * dt;
  G.stunned = Math.max(0, G.stunned - dt);

  let moving = false;
  if (!G.hidden && G.stunned <= 0) {
    const speed = (keys.shift ? 2.75 : 1.85) * (G.scope ? 0.78 : 1);
    const dirX = Math.cos(G.angle), dirY = Math.sin(G.angle);
    let mx = dirX * fwd + (-dirY) * strafe;
    let my = dirY * fwd + dirX * strafe;
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }
    if (mag > 0.06) {
      const totalX = mx * speed * dt, totalY = my * speed * dt;
      const totalLen = Math.hypot(totalX, totalY);
      const steps = Math.max(1, Math.ceil(totalLen / 0.06));
      let movedDist = 0;
      for (let si = 0; si < steps; si++) {
        const sx = totalX / steps, sy = totalY / steps;
        // axis-separated slide with the full PLAYER_RADIUS collider
        if (canStand(G.floor, G.x + sx, G.y, PLAYER_RADIUS)) { movedDist += Math.abs(sx); G.x += sx; }
        if (canStand(G.floor, G.x, G.y + sy, PLAYER_RADIUS)) { movedDist += Math.abs(sy); G.y += sy; }
      }
      if (movedDist > 0.0005) {
        moving = true;
        const stride = keys.shift ? 0.82 : 0.95;
        G.stepPhase += movedDist / stride;
        if (G.stepPhase >= 1) {
          G.stepPhase -= 1;
          const area = areaAt(G.floor, G.x, G.y);
          audio.step(area.step, keys.shift);
        }
      }
    }
  }
  const bobTarget = moving ? Math.sin(G.stepPhase * TAU) * 0.9 : 0;
  G.bob = lerp(G.bob, bobTarget, Math.min(1, dt * 10));
  G.moveAmt = lerp(G.moveAmt, moving ? 1 : 0, Math.min(1, dt * 7));

  // ---- stairs: walk deep onto the staircase to change floor (no Search button) ----
  // Only the far half (y < 2.0) triggers, so the lower steps can still be stood on
  // to peek at the nearby hallway spots with the scope.
  const onStairsTile = isStairsTile(G.floor, Math.floor(G.x), Math.floor(G.y));
  const deepStairs = onStairsTile && G.y < 2.0;
  G.stairCooldown = Math.max(0, G.stairCooldown - dt);
  if (deepStairs && !G.onStairsTile && G.stairCooldown <= 0 && !G.hidden) {
    changeFloor();
    G.stairCooldown = 1.0;
    G.onStairsTile = false;
    showSignal('🪜', 'gold');
  } else if (!deepStairs) {
    G.onStairsTile = false;
  }

  // ---- area ----
  const area = areaAt(G.floor, G.x, G.y);
  if (area.id !== G.areaId) {
    G.areaId = area.id;
    dom.areaIcon.textContent = area.icon;
    dom.areaName.textContent = areaName(settings.lang, area.id);
    showAreaBanner(area);
  }

  // ---- target spot / furniture / stairs ----
  G.nearStairs = isStairsTile(G.floor, Math.floor(G.x), Math.floor(G.y));
  G.targetSpot = G.nearStairs ? null : computeTargetSpot();
  G.targetFurn = G.nearStairs ? null : computeTargetFurn();
  G.furnFirst = !!(G.targetFurn && (!G.targetSpot || furnDist(G.targetFurn) < Math.hypot(G.targetSpot.x - G.x, G.targetSpot.y - G.y) - 0.05));
  G.suctionWarn = Math.max(0, G.suctionWarn - dt);
  G.lockFlash = Math.max(0, G.lockFlash - dt * 2.4);

  // ---- haunted furniture rattle cue (creak when close) ----
  let nearRattle = false;
  for (const f of FURNITURE) {
    if (f.floor !== G.floor || f.ghostId === null) continue;
    const fg = G.ghosts[f.ghostId];
    if (!fg || fg.state !== 'hidden') continue;
    if (Math.hypot(f.x - G.x, f.y - G.y) < 3.8) { nearRattle = true; break; }
  }
  if (nearRattle) {
    G.furnRattleT -= dt;
    if (G.furnRattleT <= 0) {
      G.furnRattleT = 2.4 + Math.random() * 2.2;
      audio.play('creak', { vol: 0.2, rate: 1.22 + Math.random() * 0.24 });
    }
  }

  // Close EMF signals reveal themselves; avoid requiring pixel-perfect interaction.
  if (!G.nextRevealCheck || now>=G.nextRevealCheck) { G.nextRevealCheck=now+160; autoRevealNearby(); }
  // ---- ghosts ----
  const diff = G.diff;
  for (const g of G.ghosts) {
    if (g.state !== 'emerged') continue;
    if (g.stunTimer > 0) g.stunTimer = Math.max(0, g.stunTimer - dt);
    if (g.floor !== G.floor) continue;
    g.revealAge = (g.revealAge || 0) + dt;
    g.bobPhase += dt * 2.1;

    // Once the player actively absorbs a close ghost, it cannot flee/re-hide
    // out of the 1m radius before the capture gauge finishes.
    g.revealGrace=Math.max(0,(g.revealGrace||0)-dt);
    if (G.debugFreezeGhosts || (g.starter && G.captured===0) || g.revealGrace>0 ||
        (!G.hidden && inAbsorbRange(g))) continue;

    g.driftAngle += dt * g.driftSpeed * g.speedMul * (0.55 + diff.ghostSpeed * 0.5);
    const orbX = g.homeX + Math.cos(g.driftAngle) * g.driftRadius;
    const orbY = g.homeY + Math.sin(g.driftAngle * 1.6) * g.driftRadius * 0.7;
    let tgtX = isWalkableWorld(G.floor, orbX, orbY) ? orbX : g.homeX;
    let tgtY = isWalkableWorld(G.floor, orbX, orbY) ? orbY : g.homeY;

    const dx = G.x - g.x, dy = G.y - g.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const canChase = diff.huntRadius > 0 && g.chaseMul > 0 && !g.flee && !G.hidden && g.stunTimer <= 0 && dist < diff.huntRadius;
    if (canChase) {
      tgtX = G.x - (dx / dist) * 0.4;
      tgtY = G.y - (dy / dist) * 0.4;
      if (!isWalkableWorld(G.floor, tgtX, tgtY)) { tgtX = g.x; tgtY = g.y; }
    } else if (g.flee && G.scope && G.lockedGhost === g) {
      tgtX = g.x - (dx / dist) * 0.8;
      tgtY = g.y - (dy / dist) * 0.8;
      if (!isWalkableWorld(G.floor, tgtX, tgtY)) { tgtX = g.homeX; tgtY = g.homeY; }
    }
    const speedNow = diff.ghostSpeed * g.speedMul * (canChase ? 0.85 : 0.6) + 0.15;
    const ease = Math.min(1, dt * speedNow * 2.2);
    const ntx = g.x + (tgtX - g.x) * ease;
    const nty = g.y + (tgtY - g.y) * ease;
    if (isWalkableWorld(G.floor, ntx, nty) && furnitureClearance(G.floor, ntx, nty) >= 0.10) { g.x = ntx; g.y = nty; }

    // contact (ambush) — hiding keeps you safe
    if (!G.hidden && G.stunned <= 0 && g.stunTimer <= 0 && dist < 0.55 && !(canAbsorb(g) && (G.suctionBtn || G.suctionKey))) {
      triggerHit(g);
    }

    // relocation (HARD / NIGHTMARE)
    if (diff.relocateRate > 0 && g.revealAge > diff.relocateAfter && g.stunTimer <= 0) {
      const aiming = G.scope && G.lockedGhost === g && G.gauge > 0.12;
      if (!aiming && Math.random() < diff.relocateRate * dt) relocateGhost(g);
    }
  }

  // ---- scope lock & capture gauge (v0.3: wide cone + sticky hysteresis) ----
  // Acquisition: wide cone (lockCone * LOCK_ACQ_MULT) with a centre-of-reticle
  // priority so glancing near a ghost snaps the lock on. Keeping: a wider keep
  // cone plus a short grace timer so a small wobble never drops the lock (no
  // aim assist during grace, so deliberately turning away still releases it).
  let lock = null;
  let lockAim = false;
  if (G.scope && G.screen === 'playing') {
    const cur = G.lockedGhost;
    const curAlive = !!(cur && cur.state === 'emerged' && cur.floor === G.floor);
    let keepCone = 0, wobbleCone = 0, curDist = 99, curADiff = 9, curLos = false;
    if (curAlive) {
      const dx = cur.x - G.x, dy = cur.y - G.y;
      curDist = Math.hypot(dx, dy);
      curADiff = Math.abs(angleDiff(G.angle, Math.atan2(dy, dx)));
      curLos = hasLineOfSight(G.floor, G.x, G.y, cur.x, cur.y);
      keepCone = diff.lockCone * (G.suctionHeld ? 2.6 : 1.9);
      wobbleCone = diff.lockCone * (G.suctionHeld ? 4.4 : 3.4);
    }
    if (curAlive && curLos && curDist <= diff.lockRange * 1.28 && curADiff <= keepCone) {
      G.lockGrace = LOCK_GRACE_SEC;
      lock = cur;
      lockAim = true;
    } else if (curAlive && curLos && curDist <= diff.lockRange * 1.42 && curADiff <= wobbleCone && G.lockGrace > 0) {
      G.lockGrace = Math.max(0, G.lockGrace - dt);
      if (G.lockGrace > 0) lock = cur;
    }
    // Within one metre, proximity takes precedence over precise aim.
    // Preserve the current close ghost to avoid changing mid-absorption.
    const close = inAbsorbRange(cur) ? cur : G.ghosts.filter(inAbsorbRange)
      .sort((a, b) => Math.hypot(a.x-G.x, a.y-G.y) - Math.hypot(b.x-G.x, b.y-G.y))[0];
    if (close && !G.hidden) {
      lock = close;
      lockAim = true;
      G.lockGrace = LOCK_GRACE_SEC;
    }
    if (!lock) {
      G.lockGrace = 0;
      let bestScore = -1;
      const acqCone = diff.lockCone * LOCK_ACQ_MULT;
      for (const g of G.ghosts) {
        if (g.state !== 'emerged' || g.floor !== G.floor) continue;
        const dx = g.x - G.x, dy = g.y - G.y;
        const dist = Math.hypot(dx, dy);
        if (dist > diff.lockRange) continue;
        const aDiff = Math.abs(angleDiff(G.angle, Math.atan2(dy, dx)));
        if (aDiff > acqCone) continue;
        if (!hasLineOfSight(G.floor, G.x, G.y, g.x, g.y)) continue;
        const centre = 1 - Math.min(1, aDiff / acqCone);
        const score = Math.cos(aDiff) * 1.6 - dist * 0.045 + centre * 0.9;
        if (score > bestScore) { bestScore = score; lock = g; }
      }
    }
  } else {
    G.lockGrace = 0;
  }
  if (lock !== G.lockedGhost) {
    if (G.lockedGhost && !lock) { audio.lockLost(); G.lockGrace = 0; }
    if (lock) {
      G.gauge = 0;
      G.lockFlash = 1;
      G.lockGrace = LOCK_GRACE_SEC;
      audio.lockOn();
      try { if (navigator.vibrate) navigator.vibrate(10); } catch (e) { /* ignore */ }
    }
    G.lockedGhost = lock;
    G.suctionLatch = false; G.autoCaptureIdx=null;
  }
  if (G.scope && G.lockedGhost && lockAim) {
    // aim assist: ease the view onto the locked ghost
    const g = G.lockedGhost;
    const want = Math.atan2(g.y - G.y, g.x - G.x);
    const d = angleDiff(G.angle, want);
    const assist = diff.aimAssist * (G.suctionHeld ? 1.25 : 0.85);
    if (inAbsorbRange(g) && !G.hidden) {
      // Smoothly turn toward the close target, including off-axis captures.
      G.angle += Math.sign(d) * Math.min(Math.abs(d), 6.5 * dt);
    } else {
      G.angle += clamp(d, -1, 1) * Math.min(Math.abs(d), assist * dt);
    }
  }

  // --- manual hold compatibility plus one-tap physical capture ---
  const rawPress = !!(G.suctionBtn || G.suctionKey) && G.scope && !G.hidden && G.screen === 'playing';
  if (rawPress && !G.suctionRaw) {
    // edge: player just pressed Absorb
    if (canAbsorb(G.lockedGhost)) {
      G.suctionLatch = true;
    } else {
      G.suctionLatch = false;
      G.suctionWarn = 0.85;
      showSignal('✴', 'gold');
      audio.beep(0.55, 0.3);
    }
  }
  const auto=G.autoCaptureIdx!==null && G.autoCaptureIdx===G.lockedGhost?.idx && G.suctionLatch;
  if (!rawPress && !auto) G.suctionLatch=false;
  G.suctionRaw=rawPress;
  if (!canAbsorb(G.lockedGhost)) G.suctionLatch=false;
  if (!G.suctionLatch) G.autoCaptureIdx=null;
  const suctionActive=(rawPress||auto) && G.suctionLatch && canAbsorb(G.lockedGhost);
  G.suctionHeld = suctionActive;
  if (suctionActive && G.lockedGhost) {
    const g = G.lockedGhost;
    const dist = Math.hypot(g.x - G.x, g.y - G.y);
    const proximity = clamp(1.22 - dist * 0.07, 0.55, 1.25);
    G.gauge += dt * (g.starter&&G.captured===0 ? 1.65 : diff.gaugeFill) * proximity / (g.starter&&G.captured===0 ? 1 : g.resist);
    if (G.voiceGhostIdx !== g.idx) { G.voiceGhostIdx = g.idx; audio.startCaptureVoice(g); }
    audio.startSuction(1);
    audio.setSuction(G.gauge, 1);
    audio.setCaptureVoiceGauge(G.gauge);
    if (G.gauge >= 1) captureGhost(g);
  } else {
    if (G.voiceGhostIdx !== null) { G.voiceGhostIdx = null; audio.stopCaptureVoice(); }
    G.gauge = Math.max(0, G.gauge - dt * diff.gaugeDecay);
    audio.stopSuction();
  }

  // ---- v0.3: target direction guide + EMF reaction markers ----
  G.guide = computeGuide();
  updateHuntRoute(dt);
  G.emfMarkers = computeEmfMarkers();

  // ---- viewmodel / scope transitions ----
  const scopeWant = G.scope ? 1 : 0;
  G.scopeT += (scopeWant - G.scopeT) * Math.min(1, dt * 7.0);
  if (Math.abs(scopeWant - G.scopeT) < 0.005) G.scopeT = scopeWant;
  const suckWant = (G.scope && suctionActive && G.lockedGhost) ? 1 : 0;
  G.suctionT += (suckWant - G.suctionT) * Math.min(1, dt * 14);
  if (Math.abs(suckWant - G.suctionT) < 0.005) G.suctionT = suckWant;
  G.shotFlash = Math.max(0, G.shotFlash - dt * 1.55);
  // spectral lens overlay fades in/out with the gun raise
  const showScopeUi = G.scope || G.scopeT > 0.05;
  dom.scopeOverlay.classList.toggle('hidden', !showScopeUi);
  if (showScopeUi) dom.scopeOverlay.style.opacity = clamp((G.scopeT - 0.24) / 0.66, 0, 1).toFixed(3);
  if (!G.scope && !showScopeUi) dom.scopeOverlay.style.opacity = '1';

  // ---- proximity: heartbeat / fear / EMF ----
  let dNear = 99;
  for (const g of G.ghosts) {
    if (g.state === 'captured' || g.state === 'released') continue;
    const a = ghostAnchor(g);
    const px = g.state === 'emerged' ? g.x : a.x;
    const py = g.state === 'emerged' ? g.y : a.y;
    const d = Math.hypot(px - G.x, py - G.y) + (g.floor !== G.floor ? 20 : 0);
    if (d < dNear) dNear = d;
  }
  G.nearDist = dNear;
  let fear = clamp(1 - dNear / 7, 0, 1);
  if (G.hidden) fear *= 0.3;
  G.fear = fear;
  G.beatPulse = Math.max(0, G.beatPulse - dt * 3.0);
  G.lastBeat += dt;
  const beatInterval = lerp(1.25, 0.36, fear);
  if (fear > 0.12 && !G.hidden && G.lastBeat >= beatInterval) {
    G.lastBeat = 0;
    G.beatPulse = 1;
    audio.heartbeat(lerp(0.84, 1.36, fear), 0.16 + 0.52 * fear);
  } else if (fear <= 0.12) {
    G.lastBeat = Math.min(G.lastBeat, beatInterval);
  }

  // scope radar beeps
  if (G.scope) {
    G.scanTimer += dt;
    const bi = clamp(0.14 + dNear * 0.055, 0.13, 0.85);
    if (G.scanTimer >= bi) {
      G.scanTimer = 0;
      const pitch = clamp(1.8 - dNear * 0.11, 0.55, 1.8);
      audio.beep(pitch, 0.16 + 0.16 * fear);
    }
  }

  // EMF signal level (0..1) — noisy, stronger when close / locked
  const detectRange = diff.scopeDetect + 4;
  let level = clamp(1 - dNear / detectRange, 0, 1);
  if (G.lockedGhost) level = Math.max(level, 0.82 + 0.14 * Math.sin(tsec * 9));
  level = clamp(level + (Math.random() - 0.5) * diff.emfNoise * (0.6 + 0.8 * (1 - level)), 0, 1);
  G.emfLevel = G.emfLevel + (level - G.emfLevel) * Math.min(1, dt * 10);

  // ---- shake decay ----
  if (G.shake > 0.001) {
    G.shake = Math.max(0, G.shake - dt * 2.2);
    const amp = G.shake * 16;
    G.shakeX = (Math.random() * 2 - 1) * amp;
    G.shakeY = (Math.random() * 2 - 1) * amp;
  } else {
    G.shake = 0;
    G.shakeX = 0;
    G.shakeY = 0;
  }

  // ---- hint expiry ----
  if (G.hintUntil && now > G.hintUntil) resetHintUi();

  // ---- HUD / prompt ----
  updateButtonAndPrompt();

  // ---- adaptive render quality ----
  frameCount++;
  frameAvg = frameAvg * 0.95 + (dt * 1000) * 0.05;
  if (frameCount % 120 === 0 && frameAvg > 30 && renderer.quality > 0.6) {
    renderer.setQuality(renderer.quality - 0.12);
  }
}

/* ------------- v0.3: target guide / EMF markers / mini radar ------------- */
/** v0.8: scope reaction radius. Zero while the naked eye is used (no EMF,
 *  no reaction of any kind); through the scope it is a local scan radius
 *  (scopeDetect × 0.62), so suspicious spots either react or stay silent. */
function reactionRange(diff) {
  return diff.scopeDetect * (G.scope ? 0.62 : 0);
}

/** Arrow + remaining distance toward the locked ghost / nearest reacting ghost.
 *  v0.8: the guide only exists while scoped AND a ghost is within scopeDetect
 *  on this floor. Naked eye gets null (no hidden direction cue), and a scope
 *  with no ghost in range gets null too (= silence, no reaction). */
function computeGuide() {
  if (!G.scope) return null;
  let g = G.lockedGhost;
  if (g) {
    const d = Math.hypot(g.x - G.x, g.y - G.y);
    const rot = angleDiff(G.angle, Math.atan2(g.y - G.y, g.x - G.x));
    return { ghostIdx: g.idx, dist: d, rot, state: G.suctionHeld ? 'sucking' : 'locked', x: g.x, y: g.y };
  }
  const R = reactionRange(G.diff);
  if (R <= 0) return null;
  let best = null, bd = Infinity;
  for (const x of G.ghosts) {
    if (x.state === 'captured' || x.state === 'released' || x.floor !== G.floor) continue;
    const a = ghostAnchor(x);
    const px = x.state === 'emerged' ? x.x : a.x, py = x.state === 'emerged' ? x.y : a.y;
    const d = Math.hypot(px - G.x, py - G.y);
    if (d > R) continue;
    if (d < bd) { bd = d; best = { g: x, px, py, d }; }
  }
  if (!best) return null;
  const want = Math.atan2(best.py - G.y, best.px - G.x);
  return { ghostIdx: best.g.idx, dist: best.d, rot: angleDiff(G.angle, want), state: 'search', x: best.px, y: best.py };
}

// Half-tile navigation using actual collision geometry; cache each floor's
// standable cells. The guide points to a reachable doorway, not through a wall.
const NAV_STEP=0.5, NAV_W=MAP_W*2, NAV_H=MAP_H*2;
const navCells={1:new Int8Array(NAV_W*NAV_H),2:new Int8Array(NAV_W*NAV_H)};
function navStand(floor,ix,iy){
  if(ix<1||iy<1||ix>=NAV_W||iy>=NAV_H)return false;
  const i=iy*NAV_W+ix, c=navCells[floor];
  if(!c[i]) c[i]=canStand(floor,ix*NAV_STEP,iy*NAV_STEP,PLAYER_RADIUS)?1:-1;
  return c[i]===1;
}
function routeToGhost(g,px,py){
  const floor=G.floor, anchor=ghostAnchor(g);
  const reach=g.state==='emerged'?ABSORB_RANGE:REVEAL_RANGE+(anchor.furn?.r||0);
  let start=-1, best=Infinity;
  for(let y=Math.round(G.y*2)-2;y<=Math.round(G.y*2)+2;y++) for(let x=Math.round(G.x*2)-2;x<=Math.round(G.x*2)+2;x++){
    if(!navStand(floor,x,y))continue;
    const xx=x/2,yy=y/2,d=Math.hypot(xx-G.x,yy-G.y);
    if(d<best&&hasLineOfSight(floor,G.x,G.y,xx,yy)){start=y*NAV_W+x;best=d;}
  }
  if(start<0)return [];
  const parents=new Int32Array(NAV_W*NAV_H);parents.fill(-2);parents[start]=-1;
  const queue=[start];
  let end=-1;
  for(let j=0;j<queue.length;j++){
    const id=queue[j],x=id%NAV_W,y=(id/NAV_W)|0,wx=x/2,wy=y/2;
    if(Math.hypot(px-wx,py-wy)<=reach-0.05 && hasLineOfSight(floor,wx,wy,px,py)){end=id;break;}
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=x+dx,ny=y+dy,ni=ny*NAV_W+nx;
      if(!navStand(floor,nx,ny)||parents[ni]!==-2)continue;
      if(!canStand(floor,(x+nx)/4,(y+ny)/4,PLAYER_RADIUS))continue;
      parents[ni]=id;queue.push(ni);
    }
  }
  if(end<0)return [];
  const path=[];
  for(let id=end;id!==-1;id=parents[id])path.push({x:(id%NAV_W)/2,y:((id/NAV_W)|0)/2});
  return path.reverse();
}
function updateHuntRoute(dt) {
  if(!G.guide){G.huntRoute=[];G.routeAge=0;return;}
  const guide=G.guide,g=G.ghosts[guide.ghostIdx];
  if(!g||findReadyGhost()){G.huntRoute=[];return;}
  const d=Math.hypot(guide.x-G.x,guide.y-G.y);
  let los=hasLineOfSight(G.floor,G.x,G.y,guide.x,guide.y);
  const a=ghostAnchor(g), reach=g.state==='emerged'?ABSORB_RANGE:REVEAL_RANGE+(a.furn?.r||0);
  if(los && d>reach && d>0.001){
    for(let step=0.3;step<d-reach;step+=0.3){
      if(!canStand(G.floor,G.x+(guide.x-G.x)*step/d,G.y+(guide.y-G.y)*step/d,PLAYER_RADIUS)){los=false;break;}
    }
  }
  guide.blocked=!los;
  // For a clear line of sight, the visible beacon is the most natural cue.
  if(los){G.huntRoute=[];G.routeAge=0;return;}
  G.routeAge-=dt;
  if(G.routeAge<=0||G.routeGhost!==g.idx||G.routeFloor!==G.floor){
    G.huntRoute=routeToGhost(g,guide.x,guide.y);
    G.routeAge=0.65;G.routeGhost=g.idx;G.routeFloor=G.floor;
  }
  while(G.huntRoute.length&&Math.hypot(G.huntRoute[0].x-G.x,G.huntRoute[0].y-G.y)<0.42)G.huntRoute.shift();
  if(G.huntRoute.length){
    const next=G.huntRoute[0];
    guide.rot=angleDiff(G.angle,Math.atan2(next.y-G.y,next.x-G.x));
  }
}

/** High-reaction furniture / spots (hidden ghosts) for pulse markers.
 *  v0.8: only while the scope is raised — naked eye shows no reaction at all. */
function computeEmfMarkers() {
  if (!G.scope) return [];
  const diff = G.diff;
  const R = reactionRange(diff);
  const list = [];
  for (const g of G.ghosts) {
    if (g.state !== 'hidden' || g.floor !== G.floor) continue;
    const a = ghostAnchor(g);
    const d = Math.hypot(a.x - G.x, a.y - G.y);
    if (d > R) continue;
    const reaction = clamp(1 - d / R, 0, 1);
    const k = a.furn ? (G.furnK[a.furn.idx] || 1) : 1;
    const z = a.furn
      ? ((a.furn.boxTop || a.furn.height) * k + 0.26)
      : Math.max(0.30, (a.spot.z || 0.4) + 0.22);
    list.push({
      kind: a.furn ? 'furn' : 'spot', floor: a.floor, x: a.x, y: a.y, z, d, reaction,
      furnIdx: a.furn ? a.furn.idx : null, spotIdx: a.spot ? a.spot.idx : null, ghostIdx: g.idx,
    });
  }
  list.sort((a, b) => (b.reaction - a.reaction) || (a.d - b.d));
  return list.slice(0, 3);
}

/* ---- mini radar: cached floor-plan background (2 floors) ---- */
const RADAR_PX = 240;
const radarBg = { 1: null, 2: null };
function getRadarBg(floor) {
  if (radarBg[floor]) return radarBg[floor];
  const cv = document.createElement('canvas');
  cv.width = RADAR_PX; cv.height = RADAR_PX;
  const c = cv.getContext('2d');
  const tile = RADAR_PX / MAP_W;
  const yOff = (RADAR_PX - MAP_H * tile) / 2;
  const grid = FLOORS[floor].grid, zones = FLOORS[floor].zones;
  const solid = (xx, yy) => {
    if (xx < 0 || yy < 0 || xx >= MAP_W || yy >= MAP_H) return true;
    const cc = grid[yy][xx]; return !(cc === '.' || cc === 's');
  };
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      const ch = grid[ty][tx];
      if (ch !== '.' && ch !== 's') continue;
      const area = AREAS[zones[ty][tx]];
      c.fillStyle = (area.accent || '#6ff0ff') + '3d';
      c.fillRect(tx * tile, yOff + ty * tile, tile + 0.5, tile + 0.5);
      if (ch === 's') {
        c.fillStyle = 'rgba(255, 209, 102, 0.88)';
        c.fillRect(tx * tile + 1, yOff + ty * tile + 1, tile - 2, tile - 2);
      }
    }
  }
  c.strokeStyle = 'rgba(150, 225, 245, 0.62)';
  c.lineWidth = 1.6;
  c.beginPath();
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      const ch = grid[ty][tx];
      if (ch !== '.' && ch !== 's') continue;
      const x = tx * tile, y = yOff + ty * tile;
      if (solid(tx, ty - 1)) { c.moveTo(x, y); c.lineTo(x + tile, y); }
      if (solid(tx, ty + 1)) { c.moveTo(x, y + tile); c.lineTo(x + tile, y + tile); }
      if (solid(tx - 1, ty)) { c.moveTo(x, y); c.lineTo(x, y + tile); }
      if (solid(tx + 1, ty)) { c.moveTo(x + tile, y); c.lineTo(x + tile, y + tile); }
    }
  }
  c.stroke();
  radarBg[floor] = { cv, tile, yOff };
  return radarBg[floor];
}

let radarCtx = null;
function drawMiniRadar(now) {
  // v0.8: minimalist map — only the floor plan (rooms/hall/stairs) and the
  // player's own position + facing. No ghost blips, no hidden-spot reaction
  // pins, no hint ring, no route line.
  const cv = dom.miniRadar;
  if (!cv) return;
  if (!radarCtx) radarCtx = cv.getContext('2d');
  const c = radarCtx, S = RADAR_PX;
  const bg = getRadarBg(G.floor);
  const tile = bg.tile, yOff = bg.yOff;
  c.clearRect(0, 0, S, S);
  c.drawImage(bg.cv, 0, 0);
  const toX = (x) => x * tile;
  const toY = (y) => yOff + y * tile;
  // player arrow + view cone
  c.save();
  c.translate(toX(G.x), toY(G.y));
  c.rotate(G.angle);
  const half = Math.atan(G.scope ? SCOPE_PLANE : BASE_PLANE) * 0.88;
  const R = 30;
  const grad = c.createRadialGradient(0, 0, 2, 0, 0, R);
  grad.addColorStop(0, 'rgba(120, 240, 255, 0.42)');
  grad.addColorStop(1, 'rgba(120, 240, 255, 0)');
  c.fillStyle = grad;
  c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, -half, half); c.closePath(); c.fill();
  c.fillStyle = '#8ff6ff';
  c.strokeStyle = 'rgba(4, 12, 18, 0.9)'; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(9, 0); c.lineTo(-6, 5.5); c.lineTo(-2.5, 0); c.lineTo(-6, -5.5); c.closePath();
  c.fill(); c.stroke();
  c.restore();
  // DOM labels
  const fTxt = `${G.floor}F`;
  if (dom.radarFloor.textContent !== fTxt) dom.radarFloor.textContent = fTxt;
  dom.radarBox.classList.toggle('f2', G.floor === 2);
  if (dom.radarHintFlag) dom.radarHintFlag.hidden = true;
  G.radarInfo = {
    floor: G.floor, drawn: true, width: cv.width, height: cv.height,
    cssW: dom.radarBox.clientWidth, cssH: dom.radarBox.clientHeight,
    blips: [], hintHere: false, hintOtherFloor: false,
    player: { x: +G.x.toFixed(2), y: +G.y.toFixed(2), angle: +G.angle.toFixed(3) },
  };
}

/* ---- EMF reaction markers drawn over the view (visible through walls) ---- */
let mkCtx = null;
let mkSize = { w: 0, h: 0, dpr: 1 };
function ensureMarkerCanvas() {
  const cv = dom.markerCanvas;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth, h = window.innerHeight;
  if (mkSize.w !== w || mkSize.h !== h || mkSize.dpr !== dpr) {
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    mkSize = { w, h, dpr };
    mkCtx = null;
  }
  if (!mkCtx) mkCtx = cv.getContext('2d');
  return mkCtx;
}
function drawMarkers(now) {
  const ctx = ensureMarkerCanvas();
  const W = mkSize.w, H = mkSize.h, dpr = mkSize.dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (!renderer || !renderer.cam) return;
  const tsec = now / 1000;
  // EMF reaction markers (hidden ghost anchors): pulse ring + diamond + distance
  for (let i = 0; i < G.emfMarkers.length; i++) {
    const m = G.emfMarkers[i];
    if (findReadyGhost()) continue;
    const pr = renderer.project(m.x, m.y, m.z);
    if (!pr.visible || !pr.onScreen) continue;
    // keep the marker in a comfortable on-screen band (never buried under the
    // top HUD chips or the bottom touch controls)
    const sxM = clamp(pr.sx, 18, W - 18);
    const bandTop = G.scope ? H * 0.46 - Math.min(W, H) * 0.46 * 0.72 : H * 0.235;
    const bandBot = G.scope ? H * 0.46 + Math.min(W, H) * 0.46 * 0.30 : H * 0.62;
    const syM = clamp(pr.sy, bandTop, bandBot);
    const pulse = 0.5 + 0.5 * Math.sin(tsec * (4.5 + 3 * m.reaction) + i * 1.9);
    const hot = m.reaction;
    const sc = Math.max(0.5, Math.min(1.25, 2.1 / Math.max(0.7, pr.dist)));
    const R = (6 + 3 * hot + 1.2 * pulse) * sc;
    const a = Math.min(1, (0.34 + 0.6 * hot) * (0.85 + 0.15 * pulse));
    const cx = sxM, cy = syM;
    ctx.save();
    // cheap two-step glow (no per-frame gradients)
    ctx.fillStyle = `rgba(255, 196, 104, ${(0.10 * a).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(cx, cy, R * 2.0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(255, 205, 120, ${(0.16 * a).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.35, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255, 214, 140, ${a.toFixed(3)})`;
    ctx.lineWidth = 2;
    if (pr.occluded) ctx.setLineDash([4, 4]);   // dashed = signal through a wall
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    const d = R * 0.46;
    ctx.fillStyle = `rgba(255, 240, 200, ${Math.min(1, a + 0.18).toFixed(3)})`;
    ctx.beginPath(); ctx.moveTo(cx, cy - d); ctx.lineTo(cx + d, cy); ctx.lineTo(cx, cy + d); ctx.lineTo(cx - d, cy); ctx.closePath(); ctx.fill();
    const txt = `${t(settings.lang,'hunt.marker')} ${m.d.toFixed(1)}m`;
    ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(txt).width + 10;
    ctx.fillStyle = 'rgba(6, 10, 16, 0.72)';
    ctx.fillRect(cx - tw / 2, cy + R + 3, tw, 15);
    ctx.fillStyle = `rgba(255, 230, 180, ${Math.min(1, a + 0.2).toFixed(3)})`;
    ctx.fillText(txt, cx, cy + R + 11);
    ctx.restore();
  }
  // hinted target beacon (gold, through walls)
  if (G.hintTarget && now < G.hintUntil && G.hintTarget.floor === G.floor) {
    const pr = renderer.project(G.hintTarget.x, G.hintTarget.y, 0.45);
    if (pr.visible && pr.onScreen) {
      const pulse = 0.5 + 0.5 * Math.sin(tsec * 10);
      const R = 16 + 8 * pulse;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 220, 110, ${(0.6 + 0.35 * pulse).toFixed(3)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(pr.sx, pr.sy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(255, 240, 190, ${(0.4 + 0.3 * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(pr.sx, pr.sy, R * 1.6, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }
}

/* ------------------------- SPRITES FOR RENDER ------------------------- */
/** Where a ghost's billboard is drawn (suction pulls it toward the nozzle). */
function ghostRenderPos(g) {
  const locked = G.lockedGhost === g;
  const sucking = locked && G.suctionHeld;
  const pulling = locked ? clamp(G.gauge, 0, 1) : 0;
  const d0 = Math.hypot(g.x - G.x, g.y - G.y) || 1e-4;
  const maxPull = Math.max(0, d0 - 0.55) / d0;
  const pull = Math.min(sucking ? (0.08 + 0.40 * pulling) : 0, maxPull);
  return { x: g.x + (G.x - g.x) * pull, y: g.y + (G.y - g.y) * pull, pull };
}

function buildSprites(now, pose) {
  const out = [];
  const camFloor = G.floor;
  const tsec = G.timeSec;
  const inScope = G.scope;
  // v0.8 probe counters (debug/QA): naked eye must emit zero ghost / aura / spot marks
  const info = { ghosts: 0, auras: 0, spotMarks: 0, hint: 0 };
  G.spriteInfo = info;
  const nozzle = pose ? { nx: (pose.muzzle.x / renderer.cssW) * renderer.rw, ny: (pose.muzzle.y / renderer.cssH) * renderer.rh } : null;

  // ghosts — v0.8: visible only through the scope; naked eye shows nothing
  for (const g of G.ghosts) {
    if (!inScope) continue;
    if (g.state !== 'emerged') continue;
    if (g.floor !== camFloor) continue;
    info.ghosts++;
    const age = (now - g.revealedAt) / 1000;
    const grow = clamp(age * 2.6, 0, 1);
    const hover = g.hoverHeight + 0.035 * Math.sin(tsec * 2.1 + g.bobPhase) + 0.012*Math.sin(tsec*5.7+g.glowPhase);
    let pulse = 1;
    if (g.glow === 'pulse') pulse = 1 + 0.2 * Math.sin(tsec * 4 + g.glowPhase);
    else if (g.glow === 'flicker') pulse = Math.sin(tsec * 17 + g.glowPhase) > 0.2 ? 1.18 : 0.72;
    else if (g.glow === 'shimmer') pulse = 1 + 0.14 * Math.sin(tsec * 9 + g.glowPhase);
    else pulse = 1 + 0.1 * Math.sin(tsec * 3 + g.glowPhase);

    const locked = G.lockedGhost === g;
    const agonizing = locked && (G.suctionHeld || G.gauge > 0.02);
    const rp = ghostRenderPos(g);
    const drawGX = rp.x, drawGY = rp.y;
    const suckingNow = locked && G.suctionHeld;
    const angTo = Math.atan2(g.y - G.y, g.x - G.x);
    const inView = Math.abs(angleDiff(G.angle, angTo)) < (inScope ? 0.42 : 0.62);
    // choose animation frame: idle / blink / agony (glitch face flash)
    let frame = 'idle';
    if (grow > 0.55) {
      if (inScope && inView) {
        const blinkPhase = (tsec + g.blinkOffset) % g.blinkPeriod;
        const glitchPhase = (tsec + g.glitchOffset) % g.glitchPeriod;
        if (agonizing) frame = 'agony';
        else if (glitchPhase < 0.30) { frame = ensureGhostFrame(g, 'idle').horror ? 'blink' : 'agony'; } // painted WebPs flicker/dim eyes instead of tearing
        else if (blinkPhase < 0.13) frame = 'blink';
      } else if (!inScope && inView) {
        const blinkPhase = (tsec + g.blinkOffset) % (g.blinkPeriod * 1.7);
        if (blinkPhase < 0.11) frame = 'blink';
      }
    }
    const sp = ensureScopeFrame(g, frame);
    let h = g.height * (0.3 + 0.7 * grow);
    // v0.7 role split: in the scope the painted horror ghost is crisp and
    // vivid; with the naked eye (gun raised) it is only a dim, wavering
    // presence — a shadow that hints something is there.
    let bright = inScope ? 0.97 + 0.05 * pulse : 0.68 + 0.07 * pulse;
    let alpha = inScope ? (0.95 + 0.05 * grow) * Math.min(1, grow * 2) : (0.30 + 0.10 * Math.sin(tsec * 2.7 + g.glowPhase)) * grow;
    let jx = Math.sin(tsec*1.63+g.bobPhase)*.012 + Math.sin(tsec*4.4+g.glowPhase)*.006, jy = Math.sin(tsec*2.12+g.bobPhase)*.009;
    // ---- target highlight: locked ghost glows and pulses so it is unmistakable
    if (locked) {
      bright *= inScope ? 1.05 : 1.18 + 0.10 * Math.sin(tsec * 12);
      alpha = Math.min(1, alpha + 0.06);
      const auH = (1.22 + 0.05 * Math.sin(tsec * 9)) * h;
      out.push({
        sprite: markerSprites.aura, x: drawGX, y: drawGY,
        zBase: 0.02 + hover * 0.5 + h * 0.5 - auH * 0.5, height: auH,
        alpha: inScope ? 0.085 : 0.21 + 0.10 * Math.sin(tsec * 8 + 1), brightness: 1.4, fogAmt: 0.14,
      });
    }
    // ---- ground contact shadow + cold back-light rim + spirit motes ----
    const shadowH = 0.64 * h;
    out.push({
      sprite: markerSprites.shadow, x: drawGX, y: drawGY,
      zBase: -0.5 * shadowH, height: shadowH,
      alpha: 0.62 * grow, brightness: 0.0, fogAmt: 0.04,
    });
    const haloH = 1.16 * h;
    out.push({
      sprite: markerSprites.backlight, x: drawGX, y: drawGY,
      zBase: 0.02 + hover * 0.5 + h * 0.5 - haloH * 0.5, height: haloH,
      alpha: (inScope ? 0.075 : 0.16) * grow * (0.8 + 0.2 * Math.sin(tsec * 2.3 + g.bobPhase)) * (locked ? 1.5 : 1),
      brightness: 1.0, fogAmt: 0.2,
    });
    for (let k = 0; k < 4; k++) {
      const ka = tsec * (0.75 + k * 0.14) + g.bobPhase + k * 1.7 + g.idx * 2.3;
      const kr = 0.14 + 0.1 * Math.sin(tsec * 1.6 + k * 2.1 + g.idx);
      const mx = drawGX + Math.cos(ka) * kr, my = drawGY + Math.sin(ka) * kr * 0.8;
      const mh = 0.09 + 0.05 * Math.sin(tsec * 3.1 + k * 1.3 + g.idx);
      const mz = 0.10 + hover * 0.5 + g.height * (0.12 + 0.30 * (0.5 + 0.5 * Math.sin(g.idx * 12.9 + k * 7.3)));
      out.push({
        sprite: markerSprites.mote, x: mx, y: my,
        zBase: mz, height: mh,
        alpha: (0.42 + 0.34 * Math.sin(tsec * 4.6 + k * 2.2 + g.idx)) * grow,
        brightness: 1.15, fogAmt: 0.22,
      });
    }
    // ---- suction vortex: collapsing rings + spiralling motes pulled into the beam
    if (suckingNow) {
      const gk = clamp(G.gauge, 0, 1);
      for (let k = 0; k < 3; k++) {
        const phase = (tsec * 1.9 + k / 3) % 1;
        const ringH = (1.5 - 0.95 * phase) * h;
        out.push({
          sprite: markerSprites.ring, x: drawGX, y: drawGY,
          zBase: 0.02 + hover * 0.5 + h * 0.5 - ringH * 0.5, height: ringH,
          alpha: (1 - phase) * (0.45 + 0.4 * gk), brightness: 1.35, fogAmt: 0.1,
        });
      }
      for (let k = 0; k < 6; k++) {
        const a = tsec * 8.2 + k * 1.05 + g.idx;
        const rad = (0.32 + 0.24 * Math.sin(tsec * 3.1 + k)) * (1 - 0.55 * gk);
        const mx = drawGX + Math.cos(a) * rad, my = drawGY + Math.sin(a) * rad * 0.85;
        const mz = 0.10 + hover * 0.5 + g.height * (0.12 + 0.62 * (((k / 6) + tsec * 0.7) % 1));
        out.push({
          sprite: markerSprites.mote, x: mx, y: my,
          zBase: mz, height: 0.105,
          alpha: 0.55 + 0.3 * Math.sin(tsec * 12 + k), brightness: 1.45, fogAmt: 0.15,
        });
      }
    }
    if (agonizing) {
      // suction: the silhouette is torn, trembling and pulled hard toward the nozzle
      const gk = clamp(G.gauge, 0, 1);
      h *= 1 + 0.06 * Math.sin(tsec * 41 + g.bobPhase) - (G.suctionHeld ? 0.16 * gk : 0);
      jx = Math.sin(tsec * 63 + g.bobPhase) * (0.034 + 0.022 * gk) + Math.sin(tsec * 17.3) * 0.012;
      jy = Math.sin(tsec * 53 + g.bobPhase * 2) * (0.02 + 0.012 * gk) + (G.suctionHeld ? 0.06 + 0.05 * gk : 0.02);
      bright *= 1.04 + 0.035 * Math.sin(tsec * 37);
      alpha = Math.min(1, alpha + 0.08);
      const swap = ensureScopeFrame(g, Math.sin(tsec * 29 + g.bobPhase) > 0.25 ? 'agony' : 'idle');
      const warpK = clamp(0.30 + 0.62 * G.gauge + (G.suctionHeld ? 0.26 : 0), 0, 1.1);
      out.push({
        sprite: swap,
        x: drawGX, y: drawGY,
        zBase: 0.02 + hover * 0.5 - (G.suctionHeld ? 0.10 * gk : 0),
        height: h, alpha, brightness: bright, fogAmt: inScope ? 0.01 : 0.22, jx, jy, ghostIdx: g.idx, spectral: true,
        warp: (nozzle && inScope) ? { nx: nozzle.nx, ny: nozzle.ny, k: warpK * 0.35 } : null,
      });
      continue;
    }
    if (frame === 'agony') { bright *= inScope ? 1.03 : 1.22; alpha = Math.min(1, alpha + 0.06); }
    out.push({
      sprite: sp,
      x: drawGX, y: drawGY,
      zBase: 0.02 + hover * 0.5,
      height: h,
      alpha,
      brightness: bright,
      fogAmt: inScope ? 0.01 : 0.34,
      jx, jy, ghostIdx: g.idx, spectral: true,
    });
  }

  // ---- furniture: true 3D boxes are drawn by the raycast renderer (v0.3) ----
  // Here we only add their soft floor contact shadow and the haunted-ghost
  // aura beacon that floats right above the furniture top.
  const hotR = reactionRange(G.diff);
  for (const f of FURNITURE) {
    if (f.floor !== camFloor) continue;
    const dist = Math.hypot(f.x - G.x, f.y - G.y);
    if (dist > 15) continue;
    const k = G.furnK[f.idx] || 1;
    const fg = f.ghostId !== null ? G.ghosts[f.ghostId] : null;
    const haunted = !!(fg && fg.state === 'hidden');
    const shadowH = Math.min(0.9, f.height * 0.55 + 0.18) * k;
    out.push({
      sprite: markerSprites.shadow, x: f.x, y: f.y,
      zBase: -0.5 * shadowH, height: shadowH, alpha: 0.6, brightness: 0.0, fogAmt: 0.04,
    });
    if (inScope && haunted && dist < hotR) {
      info.auras++;
      const topZ = (f.boxTop || f.height) * k;
      const p = 1 + 0.30 * Math.sin(tsec * 5.5 + f.idx);
      const hot = 1 - dist / hotR;
      out.push({
        sprite: markerSprites.aura, x: f.x, y: f.y,
        zBase: topZ + 0.05 + 0.04 * Math.sin(tsec * 2.4 + f.idx),
        height: (0.26 + 0.10 * hot) * p,
        alpha: 0.13 + 0.12 * hot, brightness: 0.85 + 0.1 * hot, fogAmt: 0.15,
      });
    }
  }

  // hint target aura (same floor only) — explicit player action, allowed naked
  if (G.hintTarget && now < G.hintUntil && G.hintTarget.floor === camFloor) {
    info.hint = 1;
    const p = 1 + 0.3 * Math.sin(tsec * 5.5);
    out.push({
      sprite: markerSprites.aura,
      x: G.hintTarget.x, y: G.hintTarget.y,
      zBase: 0.3, height: 0.44 * p, alpha: 0.95, brightness: 1.3 * p, fogAmt: 0.2,
    });
  }

  // spot markers — v0.8: only visible through the scope (naked eye = plain room)
  if (inScope) {
    const marks = [];
    const range = 8.5;
    const spotScan = Math.max(range, hotR);
    for (const s of SPOTS) {
      if (s.floor !== camFloor) continue;
      const dx = s.x - G.x, dy = s.y - G.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > spotScan * spotScan) continue;
      const d = Math.sqrt(d2);
      if (s.ghostId !== null) {
        const g = G.ghosts[s.ghostId];
        if (g && g.state === 'hidden' && d < reactionRange(G.diff)) {
          info.auras++;
          const hot = 1 - Math.min(1, d / hotR);
          const p = 1 + 0.32 * Math.sin(tsec * 5 + s.idx);
          marks.push({ d, s: { sprite: markerSprites.aura, x: s.x, y: s.y, zBase: Math.max(0.12, s.z), height: 0.18 * p, alpha: 0.13 + 0.12 * hot, brightness: 0.95, fogAmt: 0.2 } });
          continue;
        }
      }
      if (d > range) continue;
      if (s.investigated) {
        if (d < 4.2) marks.push({ d, s: { sprite: markerSprites.seal, x: s.x, y: s.y, zBase: Math.max(0.08, s.z), height: 0.11, alpha: 0.34, brightness: 0.9, fogAmt: 0.3 } });
      } else {
        marks.push({ d, s: { sprite: markerSprites.diamond, x: s.x, y: s.y, zBase: Math.max(0.08, s.z), height: 0.13, alpha: Math.max(0.26, 0.78 - d * 0.09), brightness: 1.0, fogAmt: 0.3 } });
      }
    }
    marks.sort((a, b) => a.d - b.d);
    const cap = Math.min(marks.length, 20);
    info.spotMarks = cap;
    for (let i = 0; i < cap; i++) out.push(marks[i].s);
  }
  return out;
}

/* ------------------------------- RENDER ------------------------------- */
function renderGame(now) {
  const diff = G.diff;
  let swayA = 0, swayY = 0;
  if (G.scope) {
    swayA = Math.sin(G.timeSec * 1.05) * 0.006 + Math.sin(G.timeSec * 2.6) * 0.0028;
    swayY = Math.sin(G.timeSec * 1.6) * 0.6;
    if (G.lockedGhost) { swayA *= 0.35; swayY *= 0.3; }
    if (G.suctionHeld) { swayA += Math.sin(G.timeSec * 33) * 0.0014; swayY += Math.sin(G.timeSec * 29) * 0.5; }
  }
  const cam = {
    floor: G.floor,
    x: G.x, y: G.y,
    angle: G.angle + swayA,
    scope: G.scope,
    time: G.timeSec,
    flicker: G.flicker,
    bob: G.bob,
    shakeX: G.shakeX,
    shakeY: G.shakeY + swayY,
    furnK: G.furnK,
    glitch: G.scope ? clamp((now < G.glitchUntil ? 0.25 : 0) + (G.suctionHeld ? 0.12 : 0), 0, 0.35) : 0,
  };
  const vmState = buildViewmodelState();
  const pose = viewmodel.computePose(renderer.cssW, renderer.cssH, vmState);
  vmState.ghostScreen = null;
  const sprites = buildSprites(now, pose);
  renderer.render(cam, textures, sprites, G.debugHideFurniture ? [] : SCENE3D);
  // project the locked ghost onto the screen for the suction beam / lens FX
  if (G.scope && G.lockedGhost) {
    const g = G.lockedGhost;
    const pr = renderer.ghostProjection(g.idx) || { visible: false };
    vmState.ghostScreen = (pr.visible && !pr.occluded) ? { x: pr.sx, y: pr.sy, visible: true } : { x: 0, y: 0, visible: false };
  } else {
    vmState.ghostScreen = null;
  }
  G.ghostScreen = vmState.ghostScreen;
  viewmodel.draw(renderer.ctx, renderer.cssW, renderer.cssH, vmState);
}

function buildViewmodelState() {
  return {
    t: G.timeSec,
    bob: G.bob, stepPhase: G.stepPhase, moveAmt: G.moveAmt,
    area: G.areaId,
    scope: G.scope, scopeT: G.scopeT, suctionT: G.suctionT,
    suction: G.suctionHeld,
    locked: !!G.lockedGhost,
    gauge: G.gauge,
    near: clamp(1 - G.nearDist / 6.2, 0, 1),
    shotFlash: G.shotFlash,
    energy: G.captured / TOTAL_GHOSTS,
    bearingRot: G.bearingRot, hasTarget: G.hasTarget,
    ghostScreen: G.ghostScreen,
    lean: (keys.turnR - keys.turnL) * 0.5 - joy.x * 0.45,
  };
}

/* ------------------------ DYNAMIC DOM (scope etc.) -------------------- */
let emfCtx = null;
let domTick = 0;
let lastTargetName = '';
let lastLockHint = '';
function syncDynamicDom(now) {
  domTick++;
  const tsec = G.timeSec;

  // heartbeat vignette
  const fearOp = clamp(G.fear * (0.12 + 0.28 * G.beatPulse) + (G.stunned > 0 ? 0.28 : 0), 0, 0.52);
  dom.fxHeart.style.opacity = fearOp.toFixed(3);

  // suction glow
  const suOp = (G.scope && G.suctionHeld) ? (0.08 + 0.18 * G.gauge).toFixed(3) : '0';
  dom.fxSuction.style.opacity = suOp;

  // suction button ring
  dom.suctionFill.style.setProperty('--g', `${Math.round(G.gauge * 100)}%`);
  dom.btnSuction.classList.toggle('active', G.scope && G.suctionHeld);
  updateSuctionButton();

  // hint radar direction
  if (G.hintTarget && now < G.hintUntil) {
    let rot = 0;
    if (G.hintTarget.floor === G.floor) {
      const want = Math.atan2(G.hintTarget.y - G.y, G.hintTarget.x - G.x);
      rot = angleDiff(G.angle, want);
    }
    dom.hintArrow.style.setProperty('--rot', `${(rot * 180 / Math.PI).toFixed(1)}deg`);
  }

  // v0.3: always-on mini radar + through-wall EMF markers
  if ((domTick & 3) === 0) drawMiniRadar(now);
  if ((domTick & 1) === 0) drawMarkers(now);
  syncHuntUI();

  // v0.3: target direction guide (scope only)
  if (G.scope && G.guide && !findReadyGhost()) {
    if (dom.targetGuide.classList.contains('hidden')) dom.targetGuide.classList.remove('hidden');
    dom.targetGuide.classList.toggle('locked', G.guide.state === 'locked');
    dom.targetGuide.classList.toggle('sucking', G.guide.state === 'sucking');
    dom.tgArrow.style.setProperty('--rot', `${(G.guide.rot * 180 / Math.PI).toFixed(1)}deg`);
    const gTxt = (G.guide.blocked ? '↱ ' : '') + G.guide.dist.toFixed(1)+'m';
    if (dom.tgDist.textContent !== gTxt) dom.tgDist.textContent = gTxt;
  } else if (!dom.targetGuide.classList.contains('hidden')) {
    dom.targetGuide.classList.add('hidden');
  }

  if (!G.scope) { G.scopeMeterInfo = null; return; }

  // cold-air & lock state classes on the scope overlay
  dom.scopeOverlay.classList.toggle('locked', !!G.lockedGhost);
  dom.scopeOverlay.classList.toggle('suction', !!(G.lockedGhost && (G.suctionHeld || G.gauge > 0.05)));
  dom.scopeOverlay.classList.toggle('glitch', now < G.glitchUntil);

  // --- scope overlay ---
  // v0.8: reaction only exists for a ghost within scopeDetect on this floor
  // (G.guide is null otherwise = silence, no direction / distance shown).
  const sg = G.guide ? G.ghosts[G.guide.ghostIdx] : null;
  if (sg) {
    const want = Math.atan2(G.guide.y - G.y, G.guide.x - G.x);
    const rot = angleDiff(G.angle, want);
    dom.sensorArrow.style.setProperty('--rot', `${(rot * 180 / Math.PI).toFixed(1)}deg`);
    dom.sensorDist.textContent = `${G.guide.dist.toFixed(1)}m`;
    G.bearingRot = rot;
    G.hasTarget = true;
  } else {
    dom.sensorArrow.style.setProperty('--rot', '0deg');
    dom.sensorDist.textContent = '--.-m';
    G.bearingRot = 0;
    G.hasTarget = false;
  }
  // --- v0.7: scope distance meter + direction arrow + perspective scale ---
  {
    const dg = G.lockedGhost;
    let distM = null, rot = 0;
    if (dg) {
      distM = Math.hypot(dg.x - G.x, dg.y - G.y);
      rot = angleDiff(G.angle, Math.atan2(dg.y - G.y, dg.x - G.x));
    } else if (G.guide) {
      distM = G.guide.dist;
      rot = G.guide.rot;
    }
    const maxD = G.diff.lockRange;
    const p = distM === null ? 0 : clamp(distM / maxD, 0, 1);
    if (dom.smArrow) dom.smArrow.style.setProperty('--rot', `${(distM === null ? 0 : rot * 180 / Math.PI).toFixed(1)}deg`);
    const dtxt = distM === null ? '--.-m' : `${distM.toFixed(2)}m`;
    if (dom.smDist && dom.smDist.textContent !== dtxt) dom.smDist.textContent = dtxt;
    if (dom.smMarker) dom.smMarker.style.setProperty('--p', `${(p * 100).toFixed(1)}%`);
    if (dom.scopeMeter) {
      dom.scopeMeter.classList.toggle('locked', !!dg);
      dom.scopeMeter.classList.toggle('in-range', distM !== null && distM <= ABSORB_RANGE + 1e-6);
      dom.scopeMeter.classList.toggle('no-signal', distM === null);
    }
    G.scopeMeterInfo = { dist: distM, distTxt: dtxt, pct: +(p * 100).toFixed(1), rot: +(distM === null ? 0 : rot).toFixed(3), maxD, locked: !!dg, signal: distM !== null };
  }
  // analog needle gauge swings with the EMF / aura level
  if (dom.scopeNeedle) {
    const nv = clamp(0.08 + G.emfLevel * 0.72 + (G.lockedGhost ? 0.18 : 0) + (G.suctionHeld ? 0.1 : 0), 0, 1);
    const jitter = Math.sin(tsec * 33) * 1.8 * G.diff.emfNoise * 4;
    dom.scopeNeedle.style.setProperty('--rot', `${(-78 + nv * 156 + jitter).toFixed(1)}deg`);
  }

  // lock reticle projection
  if (G.lockedGhost) {
    const g = G.lockedGhost;
    const pr = renderer.ghostProjection(g.idx) || { visible: false };
    if (pr.visible && !pr.occluded) {
      dom.lockReticle.classList.remove('hidden');
      const maxSize = Math.min(window.innerWidth, window.innerHeight) * 0.73;
      const size = clamp(Math.max(pr.width, pr.height) * 1.04, 62, maxSize);
      dom.lockReticle.style.left = `${pr.sx.toFixed(1)}px`;
      dom.lockReticle.style.top = `${pr.sy.toFixed(1)}px`;
      dom.lockReticle.style.width = `${size.toFixed(0)}px`;
      dom.lockReticle.style.height = `${size.toFixed(0)}px`;
      dom.lockRing.style.strokeDashoffset = (263.9 * (1 - clamp(G.gauge, 0, 1))).toFixed(1);
      dom.lockPct.textContent = `${Math.round(clamp(G.gauge, 0, 1) * 100)}%`;
      const nm = ghostName(settings.lang, g);
      if (nm !== lastTargetName) { lastTargetName = nm; dom.lockName.textContent = nm; }
      const mode = G.suctionHeld ? 'sucking' : (canAbsorb(g) ? 'ready' : 'approach');
      dom.lockReticle.classList.toggle('ready', mode === 'ready');
      dom.lockReticle.classList.toggle('sucking', mode === 'sucking');
      dom.lockReticle.classList.toggle('warn', false);
      dom.lockReticle.classList.toggle('approach', mode === 'approach');
      const hintTxt = mode === 'sucking'
        ? t(settings.lang, 'lock.absorbing') + ' ' + Math.round(clamp(G.gauge, 0, 1) * 100) + '%'
        : rangePrompt(g);
      if (hintTxt !== lastLockHint) { lastLockHint = hintTxt; dom.lockHint.textContent = hintTxt; }
    } else {
      dom.lockReticle.classList.add('hidden');
    }
  } else {
    dom.lockReticle.classList.add('hidden');
    dom.lockReticle.classList.remove('ready', 'sucking', 'warn', 'approach');
  }

  // throttled text panels (6 Hz)
  if (domTick % 10 === 0) {
    const g = G.lockedGhost;
    dom.scopeTargetLabel.textContent = t(settings.lang, 'scope.target');
    dom.scopeTarget.textContent = g ? ghostName(settings.lang, g) : t(settings.lang, 'scope.nosignal');
    dom.scopeDist.textContent = g ? `${t(settings.lang, 'scope.dist')} ${Math.hypot(g.x - G.x, g.y - G.y).toFixed(2)}m` : `${t(settings.lang, 'scope.dist')} --.-m`;
    dom.scopePrompt.textContent = G.suctionHeld ? t(settings.lang, 'lock.absorbing') : rangePrompt(g);
    const lv = G.emfLevel;
    dom.emfLevel.textContent = lv.toFixed(2);
    const bars = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
    let s = '';
    for (let i = 0; i < 5; i++) {
      const v = clamp(lv * (0.9 + 0.35 * Math.sin(tsec * (3 + i) + i * 1.7)), 0, 1);
      s += bars[Math.min(7, Math.floor(v * 7.99))];
    }
    dom.emfBars.textContent = s;
  }

  // EMF waveform — amber phosphor oscilloscope with a cyan spectral harmonic
  if (!emfCtx) emfCtx = dom.emfCanvas.getContext('2d');
  const cw = dom.emfCanvas.width, ch = dom.emfCanvas.height;
  emfCtx.clearRect(0, 0, cw, ch);
  emfCtx.fillStyle = 'rgba(14, 9, 3, 0.74)';
  emfCtx.fillRect(0, 0, cw, ch);
  emfCtx.strokeStyle = 'rgba(255, 196, 110, 0.16)';
  emfCtx.lineWidth = 1;
  emfCtx.beginPath();
  emfCtx.moveTo(0, ch / 2); emfCtx.lineTo(cw, ch / 2);
  emfCtx.moveTo(cw / 3, 0); emfCtx.lineTo(cw / 3, ch);
  emfCtx.moveTo((cw * 2) / 3, 0); emfCtx.lineTo((cw * 2) / 3, ch);
  emfCtx.stroke();
  const lv = G.emfLevel;
  const noiseAmp = G.diff.emfNoise * 1.6;
  const amp = (0.18 + 0.8 * lv) * (ch * 0.36);
  emfCtx.strokeStyle = lv > 0.72 ? 'rgba(255, 236, 190, 0.98)' : 'rgba(255, 196, 110, 0.92)';
  emfCtx.lineWidth = 1.7;
  emfCtx.shadowColor = 'rgba(255, 170, 70, 0.78)';
  emfCtx.shadowBlur = 6;
  emfCtx.beginPath();
  const speed = 6 + 10 * lv + (G.lockedGhost ? 4 : 0);
  const freq = 0.16 + 0.14 * lv;
  for (let x = 0; x <= cw; x += 2) {
    const u = x / cw;
    let w = Math.sin(u * cw * freq + tsec * speed) * 0.62 + Math.sin(u * cw * freq * 2.3 + tsec * speed * 1.7) * 0.26;
    w += (Math.random() - 0.5) * noiseAmp;
    if (G.lockedGhost) w = w * 0.75 + Math.sin(u * cw * 0.5 + tsec * 20) * 0.28;
    const y = ch / 2 - w * amp;
    if (x === 0) emfCtx.moveTo(x, y); else emfCtx.lineTo(x, y);
  }
  emfCtx.stroke();
  if (G.lockedGhost) {
    emfCtx.strokeStyle = 'rgba(120, 244, 255, 0.78)';
    emfCtx.lineWidth = 1.1;
    emfCtx.shadowColor = 'rgba(110, 240, 255, 0.85)';
    emfCtx.beginPath();
    for (let x = 0; x <= cw; x += 2) {
      const u = x / cw;
      const w2 = Math.sin(u * cw * 0.28 + tsec * 14) * 0.5 + Math.sin(u * cw * 0.75 - tsec * 21) * 0.22;
      const y = ch / 2 - w2 * amp * 0.82;
      if (x === 0) emfCtx.moveTo(x, y); else emfCtx.lineTo(x, y);
    }
    emfCtx.stroke();
  }
  emfCtx.shadowBlur = 0;
}

/* ------------------------------- LOOP --------------------------------- */
let lastFrame = 0;
function loop(now) {
  const raw = (now - lastFrame) / 1000;
  lastFrame = now;
  const dt = clamp(raw, 0.001, 0.05);
  if (G.screen === 'playing') {
    if (dgProbe) dgProbe.sample(G.x, G.y);
    if (G.cutin) {
      // SEALED! cut-in: clock and ghosts are frozen while it is up
      tickCutin(now);
      if (G.screen === 'playing') { renderGame(now); syncDynamicDom(now); }
    } else {
      const t0 = performance.now();
      if (!G.paused) update(dt, now);
      const t1 = performance.now();
      renderGame(now);
      const t2 = performance.now();
      syncDynamicDom(now);
      const t3 = performance.now();
      G.cpuMs = G.cpuMs || { upd: 0, ren: 0, dom: 0 };
      G.cpuMs.upd = G.cpuMs.upd * 0.92 + (t1 - t0) * 0.08;
      G.cpuMs.ren = G.cpuMs.ren * 0.92 + (t2 - t1) * 0.08;
      G.cpuMs.dom = G.cpuMs.dom * 0.92 + (t3 - t2) * 0.08;
    }
  }
  requestAnimationFrame(loop);
}

/* ------------------------------ AUDIO INIT ---------------------------- */
let audioGestureDone = false;
function onFirstGesture() {
  audio.ensure();
  if (!audioGestureDone) {
    audioGestureDone = true;
    setTimeout(() => {
      if (G.screen === 'title') audio.playBgm('bgm-title', 0.48);
      else if (G.screen === 'playing') audio.playBgm(G.floor === 2 ? 'bgm-attic' : 'bgm-house', 0.42);
    }, 60);
  }
}

/* ------------------------------ UI BINDING ---------------------------- */
function fillLanguageSelects() {
  for (const sel of [dom.titleLang, dom.setLang]) {
    if (!sel) continue;
    sel.innerHTML = '';
    for (const l of LANGUAGES) {
      const o = document.createElement('option');
      o.value = l.code;
      o.textContent = l.label;
      sel.appendChild(o);
    }
    sel.value = settings.lang;
  }
}

// v0.8: title / howto / clock notes follow the selected clock-speed quotas
function localizeQuotaCopy() {
  const cs = CLOCK_SPEEDS.find((c) => c.id === settings.clock) || CLOCK_SPEEDS[0];
  const qs = quotasFor(cs.mult);
  const vars = { goal: qs[2].need, q1: qs[0].need, q2: qs[1].need, q3: qs[2].need, t: formatEstimate(clockSecondsTotal(cs.mult)) };
  for (const key of ['title.desc', 'howto.goal.b', 'howto.quota.b', 'clock.note', 'clear.sub']) {
    document.querySelectorAll(`[data-i18n="${key}"]`).forEach((el) => { el.textContent = t(settings.lang, key, vars); });
  }
}

function refreshSetupUi() {
  const lang = settings.lang;
  document.querySelectorAll('#diffSel button, #setDiffSel button').forEach((b) => {
    b.classList.toggle('active', b.dataset.diff === settings.difficulty);
  });
  const recMult = DIFFICULTIES[settings.difficulty].recommendedClock;
  document.querySelectorAll('#clockSel button, #setClockSel button').forEach((b) => {
    b.classList.toggle('active', b.dataset.clock === settings.clock);
    const mult = parseFloat(b.querySelector('.clock-est').dataset.mult);
    b.classList.toggle('rec', Math.abs(mult - recMult) < 0.001);
  });
  document.querySelectorAll('.clock-est').forEach((el) => {
    const mult = parseFloat(el.dataset.mult);
    el.textContent = formatEstimate(CLOCK_BASE_TOTAL_SECONDS / mult);
  });
  const cur = CLOCK_SPEEDS.find((c) => c.id === settings.clock) || CLOCK_SPEEDS[0];
  const note = t(lang, 'clock.est', { t: formatEstimate(clockSecondsTotal(cur.mult)) });
  if (dom.clockNote) dom.clockNote.textContent = note;
  if (dom.clockNote2) dom.clockNote2.textContent = note;
  localizeQuotaCopy();
  document.querySelectorAll('#soundSel button').forEach((b) => {
    b.classList.toggle('active', (b.dataset.sound === 'on') === settings.sound);
  });
  document.querySelectorAll('#sizeSel button').forEach((b) => {
    b.classList.toggle('active', b.dataset.size === settings.textSize);
  });
  if (dom.setSens) dom.setSens.value = String(settings.sens);
  if (dom.sensVal) dom.sensVal.textContent = String(settings.sens);
  if (dom.titleLang) dom.titleLang.value = settings.lang;
  if (dom.setLang) dom.setLang.value = settings.lang;
}

function applyLanguage() {
  document.documentElement.lang = settings.lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(settings.lang, el.dataset.i18n);
  });
  localizeQuotaCopy();
  updateHud();
  refreshSetupUi();
  promptCache = { mode: 'init', text: '', icon: '' };
  if (G.areaId) {
    const area = AREAS[G.areaId];
    if (area) {
      dom.areaIcon.textContent = area.icon;
      dom.areaName.textContent = areaName(settings.lang, area.id);
    }
  }
  if (G.screen === 'playing') {
    updateButtonAndPrompt();
  }
}

function applyTextSize() {
  document.documentElement.dataset.textsize = settings.textSize;
}
function applySound() {
  audio.setEnabled(settings.sound);
}

function openSettings() {
  G.prevScreen = G.screen === 'settings' ? G.prevScreen : G.screen;
  if (G.screen === 'playing') {
    G.paused = true;
    audio.stopSuction();
    G.suctionBtn = false; G.suctionKey = false; G.suctionHeld = false; G.suctionLatch = false; G.autoCaptureIdx = null; G.suctionRaw = false;
  }
  showScreen('settings');
  refreshSetupUi();
}
function closeSubScreen() {
  if (G.prevScreen === 'playing') {
    G.paused = false;
    showScreen('playing');
    updatePointerMode();
  } else {
    showScreen('title');
  }
  refreshSetupUi();
}
function openHowto() {
  G.prevScreen = G.screen === 'howto' ? G.prevScreen : G.screen;
  showScreen('howto');
}
function backToTitle() {
  G.paused = false;
  G.scope = false;
  G.hidden = false;
  G.hideKind = null; G.hideFurn = null; G.hideSpot = null;
  G.cutin = null;
  dom.cutin.classList.add('hidden');
  dom.codexModal.classList.add('hidden');
  dom.hiddenOverlay.classList.remove('show');
  dom.hiddenOverlay.classList.remove('peephole');
  G.suctionBtn = false; G.suctionKey = false; G.suctionHeld = false; G.suctionLatch = false; G.autoCaptureIdx = null; G.suctionRaw = false;
  audio.stopSuction();
  audio.stopBgm(0.5);
  resetHintUi();
  showScreen('title');
  refreshSetupUi();
  audio.playBgm('bgm-title', 0.48);
}

function bindUi() {
  // Segmented buttons
  document.querySelectorAll('#diffSel button, #setDiffSel button').forEach((btn) => {
    btn.addEventListener('click', () => {
      settings.difficulty = btn.dataset.diff;
      // recommended clock preset follows the difficulty (still freely changeable after)
      settings.clock = clockIdForMult(DIFFICULTIES[settings.difficulty].recommendedClock);
      saveSettings();
      refreshSetupUi();
      audio.ensure(); audio.toggle();
    });
  });
  document.querySelectorAll('#clockSel button, #setClockSel button').forEach((btn) => {
    btn.addEventListener('click', () => {
      settings.clock = btn.dataset.clock;
      saveSettings();
      refreshSetupUi();
      audio.ensure(); audio.toggle();
    });
  });
  document.querySelectorAll('#soundSel button').forEach((btn) => {
    btn.addEventListener('click', () => {
      settings.sound = btn.dataset.sound === 'on';
      saveSettings();
      audio.ensure();
      applySound();
      refreshSetupUi();
      if (settings.sound) audio.toggle();
    });
  });
  document.querySelectorAll('#sizeSel button').forEach((btn) => {
    btn.addEventListener('click', () => {
      settings.textSize = btn.dataset.size;
      saveSettings();
      applyTextSize();
      refreshSetupUi();
      audio.ensure(); audio.toggle();
    });
  });
  if (dom.setSens) {
    dom.setSens.addEventListener('input', () => {
      settings.sens = clamp(parseInt(dom.setSens.value, 10) || 5, 1, 10);
      dom.sensVal.textContent = String(settings.sens);
      saveSettings();
    });
  }
  for (const sel of [dom.titleLang, dom.setLang]) {
    if (!sel) continue;
    sel.addEventListener('change', () => {
      settings.lang = sel.value;
      saveSettings();
      applyLanguage();
      audio.ensure(); audio.toggle();
    });
  }

  // Screens / navigation
  dom.startBtn.addEventListener('click', () => { audio.ensure(); audio.toggle(); startGame(); });
  dom.btnHowto.addEventListener('click', () => { audio.ensure(); audio.toggle(); openHowto(); });
  dom.btnHowtoBack.addEventListener('click', () => { audio.ensure(); audio.toggle(); closeSubScreen(); });
  dom.btnSettingsTitle.addEventListener('click', () => { audio.ensure(); audio.toggle(); openSettings(); });
  dom.btnSettingsBack.addEventListener('click', () => { audio.ensure(); audio.toggle(); closeSubScreen(); });
  dom.btnPause.addEventListener('click', () => { if (G.screen === 'playing') { audio.ensure(); audio.toggle(); openSettings(); } });
  dom.btnGoRetry.addEventListener('click', () => { audio.ensure(); audio.toggle(); startGame(); });
  dom.btnGoTitle.addEventListener('click', () => { audio.ensure(); audio.toggle(); backToTitle(); });
  dom.btnClRetry.addEventListener('click', () => { audio.ensure(); audio.toggle(); startGame(); });
  dom.btnClTitle.addEventListener('click', () => { audio.ensure(); audio.toggle(); backToTitle(); });
  if (dom.btnShareTitle) dom.btnShareTitle.addEventListener('click', (e) => { e.preventDefault(); audio.ensure(); audio.toggle(); shareGame('title'); });
  if (dom.btnShareClear) dom.btnShareClear.addEventListener('click', (e) => { e.preventDefault(); audio.ensure(); audio.toggle(); shareGame('clear'); });
  if (dom.btnShareGo) dom.btnShareGo.addEventListener('click', (e) => { e.preventDefault(); audio.ensure(); audio.toggle(); shareGame('gameover'); });

  // Capture cut-in (tap to skip) + Codex modal open/close
  dom.cutin.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); audio.ensure(); closeCutin(); });
  dom.btnCodex.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); audio.ensure(); openCodex(); });
  dom.btnCodexClose.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); closeCodex(); });
  dom.btnSettingsCodex.addEventListener('click', (e) => { e.preventDefault(); audio.ensure(); audio.toggle(); openCodex(); });
  dom.codexModal.addEventListener('pointerdown', (e) => { if (e.target === dom.codexModal) closeCodex(); });

  // In-game buttons
  dom.btnScope.addEventListener('click', (e) => { e.preventDefault(); toggleScope(); });
  dom.btnScopeHint.addEventListener('click', (e) => { e.preventDefault(); if (G.screen === 'playing' && !G.paused && !G.cutin) setScope(true); });
  dom.btnHint.addEventListener('click', (e) => { e.preventDefault(); useHint(); });

  // A tap starts real timed absorption; tapping again cancels.
  dom.btnSuction.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); requestCapture(); });
  dom.btnSuction.addEventListener('contextmenu', (e) => e.preventDefault());

  // Joystick
  const updateJoy = (e) => {
    const r = dom.joystick.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = (e.clientX - cx) / (r.width * 0.36);
    let dy = (e.clientY - cy) / (r.height * 0.36);
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    joy.x = dx; joy.y = dy;
    dom.joyKnob.style.transform = `translate(${(dx * 34).toFixed(1)}px, ${(dy * 34).toFixed(1)}px)`;
  };
  if (dgProbe) dom.joystick.setAttribute('data-dg-control', 'joystick');
  dom.joystick.addEventListener('pointerdown', (e) => {
    if (G.screen !== 'playing' || G.paused) return;
    joy.pointer = e.pointerId;
    try { dom.joystick.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    updateJoy(e);
    e.preventDefault();
    e.stopPropagation();
  });
  dom.joystick.addEventListener('pointermove', (e) => {
    if (joy.pointer === e.pointerId) { updateJoy(e); e.preventDefault(); }
  });
  const endJoy = (e) => {
    if (joy.pointer !== null && (e.pointerId === undefined || e.pointerId === joy.pointer)) {
      joy.pointer = null; joy.x = 0; joy.y = 0;
      dom.joyKnob.style.transform = 'translate(0px, 0px)';
    }
  };
  dom.joystick.addEventListener('pointerup', endJoy);
  dom.joystick.addEventListener('pointercancel', endJoy);
  dom.joystick.addEventListener('lostpointercapture', endJoy);

  // Look drag: swipe anywhere over the 3D view (not buttons / joystick / modals)
  // → smooth horizontal camera rotation. Works in normal view and in scope.
  let lookId = null, lastX = 0, lastY = 0;
  const LOOK_EXCLUDE = 'button, select, input, #joystick, .action-cluster, .screen, #hud, #cutin, #codexModal, .radar-box';
  dom.app.addEventListener('pointerdown', (e) => {
    if (G.screen !== 'playing' || G.paused || G.cutin || lookId !== null) return;
    if (!dom.codexModal.classList.contains('hidden')) return;
    if (e.target && e.target.closest && e.target.closest(LOOK_EXCLUDE)) return;
    lookId = e.pointerId; lastX = e.clientX; lastY = e.clientY;
    try { dom.app.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    G.lookDrags++;
    if (e.cancelable) e.preventDefault();
  });
  window.addEventListener('pointermove', (e) => {
    if (lookId === null || e.pointerId !== lookId) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX; lastY = e.clientY;
    if (!dx) return;
    // sens 5: a 390px full-width swipe ≈ 105° (scope 0.82× ≈ 86°)
    const sensK = 0.0062 * (settings.sens / 5) * (G.scope ? 0.90 : 1);
    G.angle += dx * sensK;
    G.swipeTurnRad += dx * sensK;
    G.lookDragPx += Math.abs(dx);
    if (e.cancelable) e.preventDefault();
  });
  const endLook = (e) => {
    if (lookId !== null && (e.pointerId === undefined || e.pointerId === lookId)) lookId = null;
  };
  window.addEventListener('pointerup', endLook);
  window.addEventListener('pointercancel', endLook);

  // Keyboard
  const gameKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyQ', 'KeyE', 'KeyH', 'ShiftLeft', 'ShiftRight']);
  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (G.cutin) {
      if (!e.repeat && ['Space', 'Enter', 'Escape', 'KeyE', 'KeyH'].includes(e.code)) { e.preventDefault(); closeCutin(); }
      return;
    }
    if (!dom.codexModal.classList.contains('hidden')) {
      if (e.code === 'Escape') { e.preventDefault(); closeCodex(); }
      return;
    }
    if (G.screen === 'playing') {
      if (gameKeys.has(e.code)) e.preventDefault();
      switch (e.code) {
        case 'KeyW': case 'ArrowUp': keys.fwd = 1; break;
        case 'KeyS': case 'ArrowDown': keys.back = 1; break;
        case 'KeyA': keys.left = 1; break;
        case 'KeyD': keys.right = 1; break;
        case 'ArrowLeft': keys.turnL = 1; break;
        case 'ArrowRight': keys.turnR = 1; break;
        case 'ShiftLeft': case 'ShiftRight': keys.shift = true; break;
        case 'KeyQ': if (!e.repeat) toggleScope(); break;
        case 'KeyE': if (!e.repeat) { if (G.scope) requestCapture(); else showScopeHint(); } break;
        case 'KeyH': if (!e.repeat) useHint(); break;
        case 'Space': if (!e.repeat) requestCapture(); break;
        case 'Escape': if (!G.paused) openSettings(); break;
        default: break;
      }
    } else if (e.code === 'Escape') {
      if (G.screen === 'settings' || G.screen === 'howto') closeSubScreen();
    }
  });
  window.addEventListener('keyup', (e) => {
    switch (e.code) {
      case 'KeyW': case 'ArrowUp': keys.fwd = 0; break;
      case 'KeyS': case 'ArrowDown': keys.back = 0; break;
      case 'KeyA': keys.left = 0; break;
      case 'KeyD': keys.right = 0; break;
      case 'ArrowLeft': keys.turnL = 0; break;
      case 'ArrowRight': keys.turnR = 0; break;
      case 'ShiftLeft': case 'ShiftRight': keys.shift = false; break;
      case 'Space': G.suctionKey = false; break;
      default: break;
    }
  });
  window.addEventListener('blur', () => {
    keys.fwd = keys.back = keys.left = keys.right = keys.turnL = keys.turnR = 0;
    keys.shift = false;
    G.suctionKey = false; G.suctionBtn = false; G.autoCaptureIdx=null; G.suctionLatch=false; G.suctionHeld=false;
  });

  // First gesture → audio
  window.addEventListener('pointerdown', onFirstGesture, { capture: true });
  window.addEventListener('keydown', onFirstGesture, { capture: true });

  // Resize
  window.addEventListener('resize', () => { updatePointerMode(); onResize(); });
  window.addEventListener('orientationchange', () => setTimeout(() => { updatePointerMode(); onResize(); }, 180));
}

function onResize() {
  if (!renderer) return;
  renderer.setSize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio || 1, 2));
}

/* ----------------------------- DEBUG API ------------------------------ */
function computeTargetFor(x, y, angle, floor) {
  const old = { x: G.x, y: G.y, angle: G.angle, floor: G.floor, hidden: G.hidden };
  G.x = x; G.y = y; G.angle = angle; G.floor = floor; G.hidden = false;
  const s = computeTargetSpot();
  G.x = old.x; G.y = old.y; G.angle = old.angle; G.floor = old.floor; G.hidden = old.hidden;
  return s;
}
function debugFaceSpot(idx) {
  const s = SPOTS[idx];
  if (!s) return false;
  for (const dist of [1.0, 1.15, 1.3, 1.5]) {
    for (let k = 0; k < 48; k++) {
      const ang = (k / 48) * TAU;
      const x = s.x + Math.cos(ang) * dist;
      const y = s.y + Math.sin(ang) * dist;
      if (!canStand(s.floor, x, y, 0.22)) continue;
      if (!hasLineOfSight(s.floor, x, y, s.x, s.y)) continue;
      const facing = Math.atan2(s.y - y, s.x - x);
      const hit = computeTargetFor(x, y, facing, s.floor);
      if (hit && hit.idx === s.idx) {
        G.floor = s.floor;
        G.x = x; G.y = y; G.angle = facing;
        G.hidden = false;
        dom.hiddenOverlay.classList.remove('show');
        dom.chipHidden.hidden = true;
        G.areaId = null;
        return true;
      }
    }
  }
  return false;
}

function installDebugApi() {
  window.__midnight50 = {
    version: '0.8.1',
    spots: SPOTS,
    furniture: FURNITURE,
    stairs3D: STAIRS3D,
    areas: AREAS,
    config: {
      CLOCK_BASE_TOTAL_SECONDS, CLOCK_SPEEDS, DIFFICULTIES, TOTAL_GHOSTS, HINTS_PER_HOUR, MAX_HINTS, PLAYER_RADIUS, QUOTAS, QUOTAS_BY_MULT,
      MIN_WALL_DIST, SPRITE_MIN_DIST, MAX_SPRITE_SCALE,
      BASE_PLANE, LANDSCAPE_PLANE, SCOPE_PLANE, SCOPE_ZOOM, PORTRAIT_ZOOM, MAX_FURN_SCREEN_W, MAX_FURN_SCREEN_H, FURN_MIN_SCALE,
      LOCK_ACQ_MULT, LOCK_GRACE_SEC, ABSORB_RANGE,
    },
    get ghosts() { return G.ghosts; },
    getState() {
      return {
        screen: G.screen,
        paused: G.paused,
        difficulty: G.difficulty,
        diffId: G.diff ? G.diff.id : null,
        clockId: G.clockId,
        clockMult: G.clockMult,
        totalSec: G.totalSec,
        goal: G.goal || TOTAL_GHOSTS,
        quotas: (G.quotas || quotasFor(G.clockMult)).map((q) => ({ hour: q.hour, need: q.need, key: q.key })),
        spriteInfo: { ...G.spriteInfo },
        elapsed: G.elapsed,
        gameHour: currentGameHour(),
        hints: G.hints,
        hourIndex: G.hourIndex,
        captured: G.captured,
        quota: G.quota ? { next: G.quota.next ? { ...G.quota.next } : null, cleared: G.quota.cleared.slice(), failed: G.quota.failed ? { ...G.quota.failed } : null } : null,
        quotaFail: G.quotaFail ? { ...G.quotaFail } : null,
        quotaText: dom.quotaText ? dom.quotaText.textContent : null,
        quotaState: dom.quotaBadge ? dom.quotaBadge.dataset.state : null,
        scopeMeter: G.scopeMeterInfo ? { ...G.scopeMeterInfo } : null,
        scopeHintT: +G.scopeHintT.toFixed(2),
        sprites: ghostSpriteStatus(),
        investigated: G.investigated,
        floor: G.floor,
        maxFloor: G.maxFloor,
        x: G.x, y: G.y, angle: G.angle,
        scope: G.scope,
        hidden: G.hidden,
        hiddenKind: G.hideKind,
        hideFurn: G.hideFurn ? G.hideFurn.idx : null,
        hideSpot: G.hideSpot ? G.hideSpot.id : null,
        targetSpot: G.targetSpot ? G.targetSpot.id : null,
        targetFurn: G.targetFurn ? G.targetFurn.id : null,
        furnFirst: G.furnFirst,
        nearStairs: G.nearStairs,
        onStairsTile: G.onStairsTile,
        stairCooldown: +G.stairCooldown.toFixed(2),
        gauge: G.gauge,
        lockedGhost: G.lockedGhost ? G.lockedGhost.idx : null,
        suctionHeld: G.suctionHeld,
        suctionReady: !!findReadyGhost(),
        autoCaptureIdx:G.autoCaptureIdx, starterIdx:G.starterIdx, huntState:dom.huntPanel.dataset.state,
        ghostProjection: G.lockedGhost && renderer ? renderer.ghostProjection(G.lockedGhost.idx) : null,
        suctionLatch: G.suctionLatch,
        suctionRaw: G.suctionRaw,
        suctionWarn: G.suctionWarn,
        lockState: G.lockedGhost ? (G.suctionHeld ? 'sucking' : 'locked') : 'none',
        lockGrace: G.lockGrace,
        guide: G.guide ? { ...G.guide } : null,
        emfMarkers: G.emfMarkers.map((m) => ({ kind: m.kind, d: +m.d.toFixed(2), reaction: +m.reaction.toFixed(2), z: +m.z.toFixed(2), furnIdx: m.furnIdx, spotIdx: m.spotIdx, ghostIdx: m.ghostIdx })),
        radar: G.radarInfo ? { floor: G.radarInfo.floor, drawn: G.radarInfo.drawn, blips: G.radarInfo.blips, hintHere: G.radarInfo.hintHere, hintOtherFloor: G.radarInfo.hintOtherFloor, cssW: G.radarInfo.cssW, cssH: G.radarInfo.cssH } : null,
        furnKMin: G.furnK.length ? Math.min(...G.furnK) : 1,
        furnScaled: G.furnK.filter((k) => k < 0.999).length,
        lookDrags: G.lookDrags,
        lookDragPx: +G.lookDragPx.toFixed(1),
        swipeTurnRad: +G.swipeTurnRad.toFixed(3),
        debugHideFurniture: G.debugHideFurniture,
        cpuMs: G.cpuMs ? { upd: +G.cpuMs.upd.toFixed(2), ren: +G.cpuMs.ren.toFixed(2), dom: +G.cpuMs.dom.toFixed(2) } : null,
        cutin: !!G.cutin,
        cutinGhost: G.cutin ? G.cutin.ghostIdx : null,
        cutinRemaining: G.cutin ? Math.max(0, G.cutin.until - performance.now()) : 0,
        wallDist: wallDistance(G.floor, G.x, G.y),
        furnClear: furnitureClearance(G.floor, G.x, G.y),
        renderStats: renderer && renderer.stats ? { ...renderer.stats } : null,
        area: G.areaId,
        codex: G.codex.length,
        spotsTotal: TOTAL_SPOTS,
        hideSpots: TOTAL_HIDE_SPOTS,
        ghostsHidden: G.ghosts.filter((g) => g.state === 'hidden').length,
        ghostsEmerged: G.ghosts.filter((g) => g.state === 'emerged').length,
        furnHaunted: FURNITURE.filter((f) => f.ghostId !== null && G.ghosts[f.ghostId] && G.ghosts[f.ghostId].state === 'hidden').length,
        furnTotal: FURNITURE.length,
        suctionOn: audio ? !!audio.suctionOn : false,
        soundsOn: settings.sound,
        audioBuffers: audio ? Object.keys(audio.buffers).length : 0,
        audioState: audio && audio.ctx ? audio.ctx.state : 'none',
        bgmName: audio ? audio.bgmName : null,
        lang: settings.lang,
        textSize: settings.textSize,
        settings: { ...settings },
        share: G.lastShare ? { ...G.lastShare } : null,
        shareUrl: SHARE_URL,
        voiceGhostIdx: G.voiceGhostIdx,
        captureVoice: G.lastVoice ? { ...G.lastVoice } : null,
      };
    },
    spotInfo(idx) {
      const s = SPOTS[idx];
      if (!s) return null;
      const g = s.ghostId !== null ? G.ghosts[s.ghostId] : null;
      return { idx: s.idx, id: s.id, floor: s.floor, area: s.area, x: s.x, y: s.y, z: s.z, hide: s.hide, depth: s.depth, investigated: s.investigated, ghostId: s.ghostId, ghostState: g ? g.state : null };
    },
    ghostInfo(idx) {
      const g = G.ghosts[idx];
      if (!g) return null;
      return { idx: g.idx, uid: g.uid, state: g.state, floor: g.floor, area: g.area, spotIdx: g.spotIdx, furnIdx: g.furnIdx, rarity: g.rarity, bodyType: g.bodyType, x: g.x, y: g.y, homeX: g.homeX, homeY: g.homeY, nameJa: g.nameJa, nameEn: g.nameEn, familyJa: g.familyJa, familyEn: g.familyEn, traits: g.traits.map((t0) => t0.key), resist: g.resist };
    },
    debug: {
      teleport(floor, x, y, angle) {
        G.floor = floor; G.x = x; G.y = y;
        if (typeof angle === 'number') G.angle = angle;
        G.hidden = false;
        G.hideKind = null; G.hideFurn = null; G.hideSpot = null;
        dom.hiddenOverlay.classList.remove('show');
        dom.hiddenOverlay.classList.remove('peephole');
        dom.chipHidden.hidden = true;
        G.areaId = null;
      },
      faceSpot(idx) { return debugFaceSpot(idx); },
      faceFurn(idx) {
        const f = FURNITURE[idx];
        if (!f) return false;
        for (const dd of [f.r + PLAYER_RADIUS + 0.18, f.r + PLAYER_RADIUS + 0.36, f.r + PLAYER_RADIUS + 0.6, f.r + PLAYER_RADIUS + 0.9]) {
          for (let k = 0; k < 64; k++) {
            const a = (k / 64) * TAU + 0.05;
            const x = f.x + Math.cos(a) * dd, y = f.y + Math.sin(a) * dd;
            if (!canStand(f.floor, x, y, PLAYER_RADIUS)) continue;
            if (!hasLineOfSight(f.floor, x, y, f.x, f.y)) continue;
            const facing = Math.atan2(f.y - y, f.x - x);
            const old = { x: G.x, y: G.y, angle: G.angle, floor: G.floor, hidden: G.hidden, hideKind: G.hideKind };
            G.x = x; G.y = y; G.angle = facing; G.floor = f.floor; G.hidden = false;
            const hit = computeTargetFurn();
            const spotHit = computeTargetSpot();
            G.x = old.x; G.y = old.y; G.angle = old.angle; G.floor = old.floor; G.hidden = old.hidden;
            const first = hit && hit.idx === idx && (!spotHit || furnDist(f) < Math.hypot(spotHit.x - x, spotHit.y - y) - 0.05);
            if (first) {
              G.floor = f.floor; G.x = x; G.y = y; G.angle = facing;
              G.hidden = false; G.hideKind = null; G.hideFurn = null; G.hideSpot = null;
              dom.hiddenOverlay.classList.remove('show'); dom.hiddenOverlay.classList.remove('peephole');
              dom.chipHidden.hidden = true;
              G.areaId = null;
              return { x, y, floor: f.floor, dist: dd };
            }
          }
        }
        return false;
      },
      worldCheck() { return validateWorld(SPOTS); },
      /** Stand on a valid, unobstructed spot within reveal range of a ghost's
       *  hiding anchor (spot or furniture edge) and face it — also inside furniture.
       *  v0.8.1: prefers a reachable stand point that guarantees a close (<=1 m)
       *  emergence point, so every ghost can be peeked at, locked and BUSTERS-tapped. */
      standNearAnchor(ghostIdx, maxD = 1.1) {
        const g = G.ghosts[ghostIdx];
        if (!g) return false;
        const a = ghostAnchor(g);
        const rad = a.furn ? a.furn.r : 0;
        let pick = null, pickDd = null;
        const best = bestApproachForAnchor({ x: a.x, y: a.y, floor: a.floor, r: rad });
        if (best.ok && best.stand && best.d <= maxD + 1e-6) { pick = best.stand; pickDd = best.d; }
        if (!pick) {
          for (const dd of [0.9, 1.0, 1.05, 1.1, 0.8, 1.15, 1.2, 0.7, 0.6, 0.5]) {
            if (dd > maxD) continue;
            for (let k = 0; k < 64; k++) {
              const ang = (k / 64) * TAU + 0.05;
              const x = a.x + Math.cos(ang) * (dd + rad), y = a.y + Math.sin(ang) * (dd + rad);
              if (!canStand(a.floor, x, y, PLAYER_RADIUS)) continue;
              // never stand where the staircase would trigger (deep half: y < 2.0)
              if (isStairsTile(a.floor, Math.floor(x), Math.floor(y)) && y < 2.05) continue;
              if (!hasLineOfSight(a.floor, x, y, a.x, a.y)) continue;
              pick = { x, y }; pickDd = dd; break;
            }
            if (pick) break;
          }
        }
        if (!pick) return false;
        G.floor = a.floor; G.x = pick.x; G.y = pick.y; G.angle = Math.atan2(a.y - pick.y, a.x - pick.x);
        G.hidden = false; G.hideKind = null; G.hideFurn = null; G.hideSpot = null;
        dom.hiddenOverlay.classList.remove('show');
        dom.hiddenOverlay.classList.remove('peephole');
        dom.chipHidden.hidden = true;
        G.areaId = null;
        return { x: G.x, y: G.y, angle: G.angle, floor: a.floor, dd: pickDd };
      },
      canStand(floor, x, y, r) { return canStand(floor, x, y, r === undefined ? PLAYER_RADIUS : r); },
      wallDistance(floor, x, y) { return wallDistance(floor, x, y); },
      furnClearance(floor, x, y) { return furnitureClearance(floor, x, y); },
      rendererStats() { return renderer && renderer.stats ? { ...renderer.stats } : null; },
      placeNear(ghostIdx, dist = 2.4) {
        const g = G.ghosts[ghostIdx];
        if (!g) return false;
        for (const dd of [dist, dist - 0.2, dist + 0.2, dist - 0.4, dist + 0.4]) {
          if (dd < 0.55) continue;
          for (let k = 0; k < 64; k++) {
            const a = (k / 64) * TAU + 0.07;
            const x = g.x + Math.cos(a) * dd, y = g.y + Math.sin(a) * dd;
            if (!canStand(g.floor, x, y, PLAYER_RADIUS)) continue;
            if (!hasLineOfSight(g.floor, x, y, g.x, g.y)) continue;
            G.floor = g.floor; G.x = x; G.y = y; G.angle = Math.atan2(g.y - y, g.x - x);
            G.hidden = false;
            dom.hiddenOverlay.classList.remove('show');
            dom.chipHidden.hidden = true;
            G.areaId = null;
            return { x, y, dist: dd, floor: g.floor };
          }
        }
        return false;
      },
      aimAt(x, y) { G.angle = Math.atan2(y - G.y, x - G.x); },
      aimAtGhost(idx) { const g = G.ghosts[idx]; if (g) G.angle = Math.atan2(g.y - G.y, g.x - G.x); },
      skipTo(hourFloat) {
        G.elapsed = Math.max(0, ((hourFloat - 1) / 3) * G.totalSec);
        const h = currentGameHour();
        const hi = Math.min(3, Math.floor(h));
        while (G.hourIndex < hi) {
          G.hourIndex++;
          G.hints = Math.min(MAX_HINTS, G.hints + HINTS_PER_HOUR);
        }
        updateClock(true);
        applyQuotaCheck(h);
        return null;
      },
      /** Mark `n` ghosts as captured without cut-ins (quota rule tests). */
      simulateCaptured(n) {
        if (G.screen !== 'playing') return false;
        const goal = G.goal || TOTAL_GHOSTS;
        n = clamp(Math.floor(n), 0, goal);
        // replay from a clean slate so exactly n ghosts count as captured
        for (const g of G.ghosts) g.state = g.state === 'released' ? 'released' : 'hidden';
        G.codex = [];
        G.captured = 0;
        let done = 0;
        for (const g of G.ghosts) {
          if (done >= n) break;
          g.state = 'captured';
          G.codex.push(makeCodexEntry(g));
          done++;
        }
        G.captured = done;
        updateHud();
        if (G.captured >= goal) clearGame();
        return G.captured;
      },
      /** Pure quota evaluation for rule tests. `mult` selects the clock-speed table. */
      quotaEval(hourFloat, captured, mult) {
        const m = mult === undefined ? (G.clockMult || 1) : mult;
        return evaluateQuotas(hourFloat, captured, quotasFor(m));
      },
      ghostSprites() { return ghostSpriteStatus(); },
      shareGame(ctx) { return shareGame(ctx || 'title'); },
      captureVoiceRecipe(idx) { const g = G.ghosts[idx]; return g ? captureVoiceRecipe(g) : null; },
      allCaptureVoiceRecipes() { return G.ghosts.map((g) => captureVoiceRecipe(g)); },
      playCaptureVoice(idx) {
        const g = G.ghosts[idx];
        if (!g) return null;
        const rec = audio.playCaptureVoice(g);
        G.lastVoice = audio.lastVoice ? { ...audio.lastVoice } : null;
        return { idx: rec.idx, signature: rec.signature, lastVoice: G.lastVoice };
      },
      auditAnchorAccess() { return auditAnchorAccess(); },
      auditCurrentGhosts() { return auditCurrentGhosts(); },
      setTimeScale(v) { G.debugTimeScale = v; },
      setQuality(q) { if (renderer) renderer.setQuality(q); return renderer ? renderer.quality : null; },
      pause(b) { G.paused = !!b; },
      freezeGhosts(b) { G.debugFreezeGhosts = !!b; },
      hideFurniture(b) { G.debugHideFurniture = !!b; },
      grantHints(n) { G.hints = clamp(n, 0, MAX_HINTS); updateHud(); },
      setSuction(on) { G.suctionKey = !!on; },
      dismissCutin() { closeCutin(); },
      /** Stretch the current SEALED! cut-in deadline (for screenshots/tests). */
      holdCutin(ms = 8000) { if (G.cutin) G.cutin.until = Math.max(G.cutin.until, performance.now() + ms); return !!G.cutin; },
      captureNow(idx) {
        const g = G.ghosts[idx];
        if (!g || g.state === 'captured' || g.state === 'released') return false;
        captureGhost(g);
        return true;
      },
      captureAll() {
        if (G.screen !== 'playing') return false;
        for (const g of G.ghosts) {
          if (g.state !== 'captured') {
            g.state = 'captured';
            G.captured++;
            G.codex.push(makeCodexEntry(g));
          }
        }
        updateHud();
        clearGame();
        return true;
      },
    },
  };
}

/* -------------------------------- INIT -------------------------------- */
async function init() {
  cacheDom();
  loadSettings();
  audio = new AudioEngine('audio/');
  audio.setEnabled(settings.sound);

  textures = createTextures();
  markerSprites = makeMarkerSprites();
  initFurnitureSprites();
  renderer = new Renderer(dom.view);
  viewmodel = new ViewModel();
  onResize();

  fillLanguageSelects();
  bindUi();
  applyTextSize();
  applyLanguage();
  refreshSetupUi();
  updatePointerMode();

  showScreen('title');

  // v0.7: decode the 7 painted horror ghost WebPs once (procedural fallback
  // remains active if any file cannot be loaded).
  try { await preloadGhostSprites(); } catch (e) { console.warn('[midnight50] ghost sprite preload', e); }

  installDebugApi();
  window.addEventListener('error', (e) => { console.warn('[midnight50] window error', e.message); });

  lastFrame = performance.now();
  requestAnimationFrame(loop);
}

init();

