// ============================================================================
//  MIDNIGHT 50 — main game controller (state, input, loop, HUD, screens)
//  In-game display is instrument-only (no story subtitles); all rules live in
//  the title / how-to screens.
// ============================================================================

import {
  AREAS, SPAWN_1F, STAIR_ARRIVAL,
  isWalkableWorld, canStand, areaAt, isStairsTile, hasLineOfSight, tileAt,
} from './maps.js';
import { SPOTS, TOTAL_SPOTS, TOTAL_HIDE_SPOTS } from './spots.js';
import { createTextures } from './textures.js';
import { generateGhosts, makeMarkerSprites, ensureGhostFrame } from './ghosts.js';
import { Renderer, BASE_PLANE, SCOPE_ZOOM } from './raycaster.js';
import { ViewModel } from './viewmodel.js';
import { AudioEngine } from './audio.js';
import { I18N, t, areaName, spotName, ghostName, traitName } from './i18n.js';
import {
  CLOCK_SPEEDS, DIFFICULTIES, LANGUAGES, DEFAULT_DIFFICULTY, DEFAULT_CLOCK, DEFAULT_LANG,
  CLOCK_BASE_TOTAL_SECONDS, TOTAL_GHOSTS, HINTS_PER_HOUR, MAX_HINTS,
  clockSecondsTotal, formatEstimate,
} from './config.js';
import { clamp, angleDiff, hashString, lerp, TAU } from './utils.js';

const $ = (id) => document.getElementById(id);
const pad2 = (n) => String(n).padStart(2, '0');

/* ----------------------------- SETTINGS ------------------------------- */
const SETTINGS_KEY = 'midnight50.settings.v1';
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
  hints: HINTS_PER_HOUR,
  captured: 0,
  investigated: 0,
  codex: [],
  floor: 1,
  x: SPAWN_1F.x,
  y: SPAWN_1F.y,
  angle: SPAWN_1F.angle,
  maxFloor: 1,
  scope: false,
  hidden: false,
  hideSpot: null,
  gauge: 0,
  lockedGhost: null,
  suctionHeld: false,
  suctionBtn: false,
  suctionKey: false,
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
    'chipGhost', 'numGhost', 'chipSpot', 'numSpot', 'numSpotTotal', 'chipHint', 'numHint', 'chipHidden',
    'areaBanner', 'areaBannerIcon', 'areaBannerText',
    'hintToast', 'hintFloor', 'hintRoom', 'hintSpot', 'hintRadar', 'hintArrow',
    'signal', 'clockFlash', 'prompt', 'promptIcon', 'promptText',
    'scopeOverlay', 'sensorArrow', 'sensorDist', 'emfCanvas', 'emfBars', 'emfLevel', 'scopeNeedle',
    'scopeTargetLabel', 'scopeTarget', 'scopeDist', 'lockReticle', 'lockName', 'lockRing', 'lockPct', 'scopePrompt',
    'controls', 'joystick', 'joyKnob', 'btnHint', 'hintBadge', 'btnScope', 'scopeBtnLabel',
    'btnInteract', 'interactIcon', 'interactLabel', 'btnSuction', 'suctionFill', 'pcHint',
    'screenTitle', 'titleLang', 'diffSel', 'clockSel', 'clockNote', 'startBtn', 'btnHowto', 'btnSettingsTitle',
    'screenHowto', 'btnHowtoBack',
    'screenSettings', 'soundSel', 'setLang', 'sizeSel', 'setSens', 'sensVal', 'setDiffSel', 'setClockSel', 'clockNote2', 'btnSettingsBack', 'setAudioBody', 'setTechBody',
    'screenGameover', 'releaseFx', 'goEyebrow', 'goTitle', 'goSub', 'goCaptured', 'goSpots', 'goFloor', 'goTime', 'goCodexList', 'btnGoRetry', 'btnGoTitle',
    'screenClear', 'clEyebrow', 'clTitle', 'clSub', 'clCaptured', 'clSpots', 'clTime', 'clReal', 'clCodexList', 'btnClRetry', 'btnClTitle',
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

/* ----------------------------- HUD SYNC ------------------------------- */
let lastClockStr = '';
let areaBannerToken = 0;
function updateHud() {
  dom.numGhost.textContent = String(G.captured);
  dom.numSpot.textContent = String(G.investigated);
  dom.numSpotTotal.textContent = String(TOTAL_SPOTS);
  dom.numHint.textContent = String(G.hints);
  dom.hintBadge.textContent = String(G.hints);
  dom.hintBadge.classList.toggle('zero', G.hints <= 0);
  dom.chipHint.classList.toggle('zero', G.hints <= 0);
  dom.chipGhost.title = t(settings.lang, 'hud.ghosts');
  dom.chipSpot.title = t(settings.lang, 'hud.spots');
  dom.chipHint.title = t(settings.lang, 'hud.hints');
  dom.chipHidden.title = t(settings.lang, 'hud.hidden');
  dom.numSpotTotal.parentElement.parentElement.title = t(settings.lang, 'hud.spots');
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
let promptCache = { mode: 'init', text: '' };
let btnCache = 'init';
function updateButtonAndPrompt() {
  // floors / area
  dom.floorBadge.textContent = `${G.floor}F`;
  dom.floorBadge.classList.toggle('f2', G.floor === 2);

  // contextual action button
  let st;
  if (G.hidden) st = 'exit';
  else if (G.nearStairs) st = G.floor === 1 ? 'stairsUp' : 'stairsDown';
  else if (G.targetSpot && G.targetSpot.hide && G.targetSpot.investigated) st = 'hide';
  else st = 'search';
  if (st !== btnCache) {
    btnCache = st;
    dom.interactLabel.textContent = t(settings.lang, 'btn.' + st);
    dom.interactIcon.textContent = st === 'hide' ? '🫥' : st === 'exit' ? '🚪' : (st === 'stairsUp' || st === 'stairsDown') ? '🪜' : '🔎';
    dom.btnInteract.classList.toggle('hide-mode', st === 'hide');
    dom.btnInteract.classList.toggle('stairs-mode', st === 'stairsUp' || st === 'stairsDown');
  }
  const scopeTxt = G.scope ? t(settings.lang, 'btn.scopeOff') : t(settings.lang, 'btn.scope');
  if (dom.scopeBtnLabel.textContent !== scopeTxt) dom.scopeBtnLabel.textContent = scopeTxt;
  dom.btnScope.classList.toggle('on', G.scope);
  dom.btnSuction.classList.toggle('disabled', !G.scope);

  // center prompt (object name only — instrument-style, no sentences)
  let mode = null, text = '', icon = '🔎';
  if (!G.hidden) {
    if (G.nearStairs) {
      mode = 'stairs';
      icon = '🪜';
      text = `${t(settings.lang, 'btn.stairs')} · ${t(settings.lang, G.floor === 1 ? 'btn.stairsUp' : 'btn.stairsDown')}`;
    } else if (G.targetSpot) {
      mode = 'spot';
      const hiding = G.targetSpot.hide && G.targetSpot.investigated;
      icon = hiding ? '🫥' : '🔎';
      text = spotName(settings.lang, G.targetSpot);
    }
  }
  if (mode !== promptCache.mode || text !== promptCache.text || icon !== promptCache.icon) {
    promptCache = { mode, text, icon };
    if (!mode) dom.prompt.hidden = true;
    else {
      dom.prompt.hidden = false;
      dom.promptIcon.textContent = icon;
      dom.promptText.textContent = text;
      dom.prompt.classList.toggle('stairs', mode === 'stairs');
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

  G.difficulty = settings.difficulty;
  G.diff = DIFFICULTIES[G.difficulty];
  G.clockId = settings.clock;
  const cs = CLOCK_SPEEDS.find((c) => c.id === settings.clock) || CLOCK_SPEEDS[0];
  G.clockMult = cs.mult;
  G.totalSec = clockSecondsTotal(G.clockMult);

  G.elapsed = 0;
  G.hourIndex = 1;
  G.hints = HINTS_PER_HOUR;
  G.captured = 0;
  G.investigated = 0;
  G.codex = [];
  G.floor = 1;
  G.maxFloor = 1;
  G.x = SPAWN_1F.x;
  G.y = SPAWN_1F.y;
  G.angle = SPAWN_1F.angle;
  G.scope = false;
  G.hidden = false;
  G.hideSpot = null;
  G.gauge = 0;
  G.lockedGhost = null;
  G.suctionHeld = false;
  G.suctionBtn = false;
  G.suctionKey = false;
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
  promptCache = { mode: 'init', text: '', icon: '' };
  btnCache = 'init';
  joy.x = 0; joy.y = 0; joy.pointer = null;
  dom.joyKnob.style.transform = 'translate(0px, 0px)';
  keys.fwd = keys.back = keys.left = keys.right = keys.turnL = keys.turnR = 0;
  keys.shift = false;

  for (const s of SPOTS) { s.investigated = false; s.ghostId = null; }
  G.seed = fixedSeed !== null ? fixedSeed : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
  G.ghosts = generateGhosts(G.seed, SPOTS, TOTAL_GHOSTS, G.diff);

  dom.scopeOverlay.classList.add('hidden');
  dom.hiddenOverlay.classList.remove('show');
  dom.chipHidden.hidden = true;
  dom.suctionFill.style.setProperty('--g', '0%');
  dom.btnSuction.classList.remove('active');
  dom.lockReticle.classList.add('hidden');
  dom.fxSuction.style.opacity = '0';
  dom.fxHeart.style.opacity = '0';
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

function findStandPos(spot, dist, minAng = 0) {
  for (let k = 0; k < 40; k++) {
    const ang = (k / 40) * TAU + minAng;
    const x = spot.x + Math.cos(ang) * dist;
    const y = spot.y + Math.sin(ang) * dist;
    if (!canStand(spot.floor, x, y, 0.2)) continue;
    if (!hasLineOfSight(spot.floor, x, y, spot.x, spot.y)) continue;
    return { x, y, angle: Math.atan2(spot.y - y, spot.x - x) };
  }
  return null;
}

function revealGhost(g) {
  g.state = 'emerged';
  g.discovered = true;
  g.revealedAt = performance.now();
  g.revealAge = 0;
  g.x = g.homeX;
  g.y = g.homeY;
  g.stunTimer = 0;
  g.cooldown = 0;
}

function doInteract() {
  if (G.screen !== 'playing' || G.paused) return;
  if (G.hidden) { exitHide(); return; }
  if (G.nearStairs) { changeFloor(); return; }
  const s = G.targetSpot;
  if (!s) return;
  if (!s.investigated) {
    s.investigated = true;
    G.investigated++;
    audio.interact('open');
    updateHud();
    bumpChip(dom.chipSpot);
    G.shake = Math.max(G.shake, 0.18);
    const g = s.ghostId !== null ? G.ghosts[s.ghostId] : null;
    if (g && g.state === 'hidden') {
      revealGhost(g);
      showSignal('👻', 'violet');
      flash('gold');
      audio.play('creak', { vol: 0.55, rate: 1.18 });
      G.shake = Math.max(G.shake, 0.35);
      if (G.scope) dom.scopeTarget.textContent = ghostName(settings.lang, g);
    } else {
      showSignal('✦', 'cyan');
    }
  } else if (s.hide) {
    enterHide(s);
  } else {
    showSignal('✦', 'cyan');
  }
}

function enterHide(s) {
  G.hidden = true;
  G.hideSpot = s;
  G.suctionHeld = false; G.suctionBtn = false;
  audio.stopSuction();
  if (G.scope) setScope(false);
  G.gauge = 0; G.lockedGhost = null;
  dom.hiddenOverlay.classList.add('show');
  dom.chipHidden.hidden = false;
  showSignal('🫥', 'green');
  audio.interact('cloth');
}

function exitHide() {
  G.hidden = false;
  G.hideSpot = null;
  dom.hiddenOverlay.classList.remove('show');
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
  dom.hiddenOverlay.classList.remove('show');
  dom.chipHidden.hidden = true;
  G.gauge = 0; G.lockedGhost = null;
  G.suctionHeld = false; G.suctionBtn = false;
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
  if (!on) { G.suctionHeld = false; G.suctionBtn = false; audio.stopSuction(); }
  if (on) {
    // the overlay fades in as the gun lifts to the centre (scopeT)
    dom.scopeOverlay.classList.remove('hidden');
    dom.scopeOverlay.style.opacity = '0';
  }
  dom.lockReticle.classList.add('hidden');
  btnCache = 'init';
  updateButtonAndPrompt();
  if (on) audio.scopeOn(); else audio.scopeOff();
  try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* ignore */ }
}
function toggleScope() {
  if (G.screen !== 'playing' || G.paused) return;
  setScope(!G.scope);
}

function useHint() {
  if (G.screen !== 'playing' || G.paused) return;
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
    const px = g.state === 'emerged' ? g.x : SPOTS[g.spotIdx].x;
    const py = g.state === 'emerged' ? g.y : SPOTS[g.spotIdx].y;
    const d = Math.hypot(px - G.x, py - G.y) + (g.floor !== G.floor ? 40 : 0);
    if (d < bd) { bd = d; best = g; }
  }
  G.hints--;
  audio.hint();
  bumpChip(dom.chipHint);
  updateHud();
  const spot = SPOTS[best.spotIdx];
  const emerged = best.state === 'emerged';
  G.hintTarget = {
    x: emerged ? best.x : spot.x,
    y: emerged ? best.y : spot.y,
    floor: best.floor,
    ghostIdx: best.idx,
  };
  G.hintUntil = performance.now() + 6500;
  dom.hintFloor.textContent = `${best.floor}F`;
  dom.hintFloor.className = 'hint-floor' + (best.floor === 2 ? ' f2' : '');
  dom.hintRoom.textContent = areaName(settings.lang, best.area);
  dom.hintSpot.textContent = emerged ? `◌ ${ghostName(settings.lang, best)}` : spotName(settings.lang, spot);
  dom.hintToast.hidden = false;
  dom.hintToast.style.animation = 'none';
  void dom.hintToast.offsetWidth;
  dom.hintToast.style.animation = '';
  dom.hintRadar.hidden = false;
  showSignal('💡', 'gold');
}

function captureGhost(g) {
  g.state = 'captured';
  g.captureCount = (g.captureCount || 0) + 1;
  G.captured++;
  G.codex.push({
    idx: g.idx, uid: g.uid, nameJa: g.nameJa, nameEn: g.nameEn,
    area: g.area, floor: g.floor, spotId: SPOTS[g.spotIdx].id,
    traits: g.traits.map((tr) => tr.key),
  });
  G.gauge = 0;
  G.lockedGhost = null;
  G.suctionHeld = false; G.suctionBtn = false;
  G.shotFlash = 1;
  audio.stopSuction();
  audio.capture();
  flash('cyan');
  G.shake = Math.max(G.shake, 0.65);
  showSignal('✦', 'cyan');
  bumpChip(dom.chipGhost);
  dom.lockReticle.classList.add('hidden');
  dom.suctionFill.style.setProperty('--g', '0%');
  dom.btnSuction.classList.remove('active');
  updateHud();
  if (G.captured >= TOTAL_GHOSTS) clearGame();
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
  if (G.scope) { G.gauge = 0; }
}

function relocateGhost(g) {
  // Ghost slips into another uninvestigated spot on the same floor.
  const candidates = SPOTS.filter((s) => s.floor === g.floor && !s.investigated && (s.ghostId === null || s.ghostId === g.idx) && s.idx !== g.spotIdx);
  if (candidates.length < 4) return;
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

function triggerTimeout() {
  if (G.screen !== 'playing') return;
  G.screen = 'gameover';
  G.paused = false;
  G.scope = false;
  G.hidden = false;
  G.suctionHeld = false; G.suctionBtn = false; G.suctionKey = false;
  audio.stopSuction();
  audio.stopBgm(0.4);
  audio.release();
  for (const g of G.ghosts) if (g.state === 'captured') g.state = 'released';
  dom.goCaptured.textContent = `${G.captured} / ${TOTAL_GHOSTS}`;
  dom.goSpots.textContent = `${G.investigated} / ${TOTAL_SPOTS}`;
  dom.goFloor.textContent = `${G.maxFloor}F`;
  dom.goTime.textContent = '04:00';
  buildCodexList(dom.goCodexList, G.codex, true);
  buildReleaseFx();
  showScreen('gameover');
  updatePointerMode();
}

function clearGame() {
  if (G.screen !== 'playing') return;
  G.screen = 'clear';
  G.paused = false;
  G.scope = false;
  G.hidden = false;
  G.suctionHeld = false; G.suctionBtn = false; G.suctionKey = false;
  audio.stopSuction();
  audio.stopBgm(0.5);
  audio.clearSting();
  dom.clCaptured.textContent = `${G.captured} / ${TOTAL_GHOSTS}`;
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

  // ---- clock ----
  G.elapsed += dt * (G.debugTimeScale || 1);
  const h = currentGameHour();
  if (h >= 4 && G.captured < TOTAL_GHOSTS) {
    updateClock(true);
    triggerTimeout();
    return;
  }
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
    const speed = (keys.shift ? 2.75 : 1.85) * (G.scope ? 0.62 : 1);
    const dirX = Math.cos(G.angle), dirY = Math.sin(G.angle);
    let mx = dirX * fwd + (-dirY) * strafe;
    let my = dirY * fwd + dirX * strafe;
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }
    if (mag > 0.06) {
      const nx = G.x + mx * speed * dt;
      const ny = G.y + my * speed * dt;
      let movedDist = 0;
      if (canStand(G.floor, nx, G.y, 0.23)) { movedDist += Math.abs(nx - G.x); G.x = nx; }
      if (canStand(G.floor, G.x, ny, 0.23)) { movedDist += Math.abs(ny - G.y); G.y = ny; }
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

  // ---- area ----
  const area = areaAt(G.floor, G.x, G.y);
  if (area.id !== G.areaId) {
    G.areaId = area.id;
    dom.areaIcon.textContent = area.icon;
    dom.areaName.textContent = areaName(settings.lang, area.id);
    showAreaBanner(area);
  }

  // ---- target spot / stairs ----
  G.nearStairs = isStairsTile(G.floor, Math.floor(G.x), Math.floor(G.y));
  G.targetSpot = G.nearStairs ? null : computeTargetSpot();

  // ---- ghosts ----
  const diff = G.diff;
  for (const g of G.ghosts) {
    if (g.state !== 'emerged') continue;
    if (g.stunTimer > 0) g.stunTimer = Math.max(0, g.stunTimer - dt);
    if (g.floor !== G.floor) continue;
    g.revealAge = (g.revealAge || 0) + dt;
    g.bobPhase += dt * 2.1;

    if (G.debugFreezeGhosts) continue;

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
    if (isWalkableWorld(G.floor, ntx, nty)) { g.x = ntx; g.y = nty; }

    // contact (ambush) — hiding keeps you safe
    if (!G.hidden && G.stunned <= 0 && g.stunTimer <= 0 && dist < 0.55) {
      triggerHit(g);
    }

    // relocation (HARD / NIGHTMARE)
    if (diff.relocateRate > 0 && g.revealAge > diff.relocateAfter && g.stunTimer <= 0) {
      const aiming = G.scope && G.lockedGhost === g && G.gauge > 0.12;
      if (!aiming && Math.random() < diff.relocateRate * dt) relocateGhost(g);
    }
  }

  // ---- scope lock & capture gauge ----
  let lock = null;
  if (G.scope && G.screen === 'playing') {
    let bestScore = -1;
    for (const g of G.ghosts) {
      if (g.state !== 'emerged' || g.floor !== G.floor) continue;
      const dx = g.x - G.x, dy = g.y - G.y;
      const dist = Math.hypot(dx, dy);
      if (dist > diff.lockRange) continue;
      const aDiff = Math.abs(angleDiff(G.angle, Math.atan2(dy, dx)));
      if (aDiff > diff.lockCone) continue;
      if (!hasLineOfSight(G.floor, G.x, G.y, g.x, g.y)) continue;
      const score = Math.cos(aDiff) * 1.5 - dist * 0.05;
      if (score > bestScore) { bestScore = score; lock = g; }
    }
  }
  if (lock !== G.lockedGhost) {
    if (lock) {
      // (re)acquire
      if (G.lockedGhost !== lock) G.gauge = 0;
    }
    G.lockedGhost = lock;
  }
  if (G.scope && G.lockedGhost) {
    // aim assist: ease the view onto the locked ghost
    const g = G.lockedGhost;
    const want = Math.atan2(g.y - G.y, g.x - G.x);
    const d = angleDiff(G.angle, want);
    const assist = diff.aimAssist * (G.suctionHeld ? 1.0 : 0.6);
    G.angle += clamp(d, -1, 1) * Math.min(Math.abs(d), assist * dt);
  }

  const suctionActive = (G.suctionBtn || G.suctionKey) && G.scope && !G.hidden;
  G.suctionHeld = suctionActive;
  if (suctionActive && G.lockedGhost) {
    const g = G.lockedGhost;
    const dist = Math.hypot(g.x - G.x, g.y - G.y);
    const proximity = clamp(1.22 - dist * 0.07, 0.55, 1.25);
    G.gauge += dt * diff.gaugeFill * proximity / g.resist;
    audio.startSuction(1);
    audio.setSuction(G.gauge, 1);
    if (G.gauge >= 1) captureGhost(g);
  } else {
    G.gauge = Math.max(0, G.gauge - dt * diff.gaugeDecay);
    audio.stopSuction();
  }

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
    const px = g.state === 'emerged' ? g.x : SPOTS[g.spotIdx].x;
    const py = g.state === 'emerged' ? g.y : SPOTS[g.spotIdx].y;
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

/* ------------------------- SPRITES FOR RENDER ------------------------- */
function buildSprites(now, pose) {
  const out = [];
  const camFloor = G.floor;
  const tsec = G.timeSec;
  const inScope = G.scope;
  const nozzle = pose ? { nx: (pose.muzzle.x / renderer.cssW) * renderer.rw, ny: (pose.muzzle.y / renderer.cssH) * renderer.rh } : null;

  // ghosts
  for (const g of G.ghosts) {
    if (g.state !== 'emerged') continue;
    if (g.floor !== camFloor) continue;
    const age = (now - g.revealedAt) / 1000;
    const grow = clamp(age * 2.6, 0, 1);
    const hover = g.hoverHeight + 0.04 * Math.sin(tsec * 2.1 + g.bobPhase);
    let pulse = 1;
    if (g.glow === 'pulse') pulse = 1 + 0.2 * Math.sin(tsec * 4 + g.glowPhase);
    else if (g.glow === 'flicker') pulse = Math.sin(tsec * 17 + g.glowPhase) > 0.2 ? 1.18 : 0.72;
    else if (g.glow === 'shimmer') pulse = 1 + 0.14 * Math.sin(tsec * 9 + g.glowPhase);
    else pulse = 1 + 0.1 * Math.sin(tsec * 3 + g.glowPhase);

    const locked = G.lockedGhost === g;
    const agonizing = locked && (G.suctionHeld || G.gauge > 0.02);
    const angTo = Math.atan2(g.y - G.y, g.x - G.x);
    const inView = Math.abs(angleDiff(G.angle, angTo)) < (inScope ? 0.42 : 0.62);
    // choose animation frame: idle / blink / agony (glitch face flash)
    let frame = 'idle';
    if (grow > 0.55) {
      if (inScope && inView) {
        const blinkPhase = (tsec + g.blinkOffset) % g.blinkPeriod;
        const glitchPhase = (tsec + g.glitchOffset) % g.glitchPeriod;
        if (agonizing) frame = 'agony';
        else if (glitchPhase < 0.085) { frame = 'agony'; G.glitchUntil = Math.max(G.glitchUntil, now + 120); }
        else if (blinkPhase < 0.13) frame = 'blink';
      } else if (!inScope && inView) {
        const blinkPhase = (tsec + g.blinkOffset) % (g.blinkPeriod * 1.7);
        if (blinkPhase < 0.11) frame = 'blink';
      }
    }
    const sp = ensureGhostFrame(g, frame);
    let h = g.height * (0.3 + 0.7 * grow);
    let bright = (inScope ? 1.36 : 0.94) * pulse;
    let alpha = (0.9 + 0.08 * Math.sin(tsec * 3.3 + g.glowPhase)) * grow;
    let jx = 0, jy = 0;
    // ---- ground contact shadow + cold back-light rim + spirit motes ----
    const shadowH = 0.64 * h;
    out.push({
      sprite: markerSprites.shadow, x: g.x, y: g.y,
      zBase: -0.5 * shadowH, height: shadowH,
      alpha: 0.62 * grow, brightness: 0.0, fogAmt: 0.04,
    });
    const haloH = 1.16 * h;
    out.push({
      sprite: markerSprites.backlight, x: g.x, y: g.y,
      zBase: 0.02 + hover * 0.5 + h * 0.5 - haloH * 0.5, height: haloH,
      alpha: 0.34 * grow * (0.8 + 0.2 * Math.sin(tsec * 2.3 + g.bobPhase)),
      brightness: 1.0, fogAmt: 0.2,
    });
    for (let k = 0; k < 4; k++) {
      const ka = tsec * (0.75 + k * 0.14) + g.bobPhase + k * 1.7 + g.idx * 2.3;
      const kr = 0.14 + 0.1 * Math.sin(tsec * 1.6 + k * 2.1 + g.idx);
      const mx = g.x + Math.cos(ka) * kr, my = g.y + Math.sin(ka) * kr * 0.8;
      const mh = 0.09 + 0.05 * Math.sin(tsec * 3.1 + k * 1.3 + g.idx);
      const mz = 0.10 + hover * 0.5 + g.height * (0.12 + 0.30 * (0.5 + 0.5 * Math.sin(g.idx * 12.9 + k * 7.3)));
      out.push({
        sprite: markerSprites.mote, x: mx, y: my,
        zBase: mz, height: mh,
        alpha: (0.42 + 0.34 * Math.sin(tsec * 4.6 + k * 2.2 + g.idx)) * grow,
        brightness: 1.15, fogAmt: 0.22,
      });
    }
    if (agonizing) {
      // suction: the silhouette is torn, trembling and stretched
      h *= 1 + 0.055 * Math.sin(tsec * 41 + g.bobPhase);
      jx = Math.sin(tsec * 63 + g.bobPhase) * 0.03 + Math.sin(tsec * 17.3) * 0.012;
      jy = Math.sin(tsec * 53 + g.bobPhase * 2) * 0.018 + (G.suctionHeld ? 0.06 : 0.02);
      bright *= 1.16 + 0.12 * Math.sin(tsec * 37);
      alpha = Math.min(1, alpha + 0.08);
      const swap = ensureGhostFrame(g, Math.sin(tsec * 29 + g.bobPhase) > 0.25 ? 'agony' : 'idle');
      const warpK = clamp(0.28 + 0.55 * G.gauge + (G.suctionHeld ? 0.24 : 0), 0, 1.05);
      out.push({
        sprite: swap,
        x: g.x, y: g.y,
        zBase: 0.02 + hover * 0.5,
        height: h, alpha, brightness: bright, fogAmt: 0.22, jx, jy,
        warp: (nozzle && inScope) ? { nx: nozzle.nx, ny: nozzle.ny, k: warpK } : null,
      });
      continue;
    }
    if (frame === 'agony') { bright *= 1.22; alpha = Math.min(1, alpha + 0.06); }
    out.push({
      sprite: sp,
      x: g.x, y: g.y,
      zBase: 0.02 + hover * 0.5,
      height: h,
      alpha,
      brightness: bright,
      fogAmt: inScope ? 0.2 : 0.28,
      jx, jy,
    });
  }

  // hint target aura (same floor only)
  if (G.hintTarget && now < G.hintUntil && G.hintTarget.floor === camFloor) {
    const p = 1 + 0.3 * Math.sin(tsec * 5.5);
    out.push({
      sprite: markerSprites.aura,
      x: G.hintTarget.x, y: G.hintTarget.y,
      zBase: 0.3, height: 0.44 * p, alpha: 0.95, brightness: 1.3 * p, fogAmt: 0.2,
    });
  }

  // spot markers
  const marks = [];
  const range = inScope ? 8.5 : 5.0;
  for (const s of SPOTS) {
    if (s.floor !== camFloor) continue;
    const dx = s.x - G.x, dy = s.y - G.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > range * range) continue;
    const d = Math.sqrt(d2);
    if (s.ghostId !== null) {
      const g = G.ghosts[s.ghostId];
      if (g && g.state === 'hidden' && inScope && d < G.diff.scopeDetect) {
        const p = 1 + 0.32 * Math.sin(tsec * 5 + s.idx);
        marks.push({ d, s: { sprite: markerSprites.aura, x: s.x, y: s.y, zBase: Math.max(0.12, s.z), height: 0.34 * p, alpha: 0.95, brightness: 1.25 * p, fogAmt: 0.2 } });
        continue;
      }
    }
    if (s.investigated) {
      if (d < 4.2) marks.push({ d, s: { sprite: markerSprites.seal, x: s.x, y: s.y, zBase: Math.max(0.08, s.z), height: 0.11, alpha: 0.34, brightness: 0.9, fogAmt: 0.3 } });
    } else if (inScope || d < 4.4) {
      marks.push({ d, s: { sprite: markerSprites.diamond, x: s.x, y: s.y, zBase: Math.max(0.08, s.z), height: 0.13, alpha: Math.max(0.26, 0.78 - d * 0.09), brightness: 1.0, fogAmt: 0.3 } });
    }
  }
  marks.sort((a, b) => a.d - b.d);
  const cap = Math.min(marks.length, 20);
  for (let i = 0; i < cap; i++) out.push(marks[i].s);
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
    glitch: G.scope ? clamp((now < G.glitchUntil ? 1.0 : 0) + ((G.suctionHeld || G.gauge > 0.05) && G.lockedGhost ? 0.5 + 0.4 * Math.sin(G.timeSec * 19) : 0), 0, 1.4) : 0,
  };
  const vmState = buildViewmodelState();
  const pose = viewmodel.computePose(renderer.cssW, renderer.cssH, vmState);
  vmState.ghostScreen = null;
  const sprites = buildSprites(now, pose);
  renderer.render(cam, textures, sprites);
  // project the locked ghost onto the screen for the suction beam / lens FX
  if (G.scope && G.lockedGhost) {
    const g = G.lockedGhost;
    const zc = 0.02 + g.hoverHeight * 0.5 + g.height * 0.5;
    const pr = renderer.project(g.x, g.y, zc);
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
function syncDynamicDom(now) {
  domTick++;
  const tsec = G.timeSec;

  // heartbeat vignette
  const fearOp = clamp(G.fear * (0.28 + 0.72 * G.beatPulse) + (G.stunned > 0 ? 0.4 : 0), 0, 0.95);
  dom.fxHeart.style.opacity = fearOp.toFixed(3);

  // suction glow
  const suOp = (G.scope && G.suctionHeld) ? (0.28 + 0.55 * G.gauge).toFixed(3) : '0';
  dom.fxSuction.style.opacity = suOp;

  // suction button ring
  dom.suctionFill.style.setProperty('--g', `${Math.round(G.gauge * 100)}%`);
  dom.btnSuction.classList.toggle('active', G.scope && G.suctionHeld);

  // hint radar direction
  if (G.hintTarget && now < G.hintUntil) {
    let rot = 0;
    if (G.hintTarget.floor === G.floor) {
      const want = Math.atan2(G.hintTarget.y - G.y, G.hintTarget.x - G.x);
      rot = angleDiff(G.angle, want);
    }
    dom.hintArrow.style.setProperty('--rot', `${(rot * 180 / Math.PI).toFixed(1)}deg`);
  }

  if (!G.scope) return;

  // cold-air & lock state classes on the scope overlay
  dom.scopeOverlay.classList.toggle('locked', !!G.lockedGhost);
  dom.scopeOverlay.classList.toggle('suction', !!(G.lockedGhost && (G.suctionHeld || G.gauge > 0.05)));
  dom.scopeOverlay.classList.toggle('glitch', now < G.glitchUntil);

  // --- scope overlay ---
  // nearest target for direction sensor = nearest uncaptured ghost (any floor)
  let nearest = null, nd = 99;
  for (const g of G.ghosts) {
    if (g.state === 'captured' || g.state === 'released') continue;
    const px = g.state === 'emerged' ? g.x : SPOTS[g.spotIdx].x;
    const py = g.state === 'emerged' ? g.y : SPOTS[g.spotIdx].y;
    const d = Math.hypot(px - G.x, py - G.y) + (g.floor !== G.floor ? 12 : 0);
    if (d < nd) { nd = d; nearest = { g, px, py, d }; }
  }
  if (nearest) {
    const want = Math.atan2(nearest.py - G.y, nearest.px - G.x);
    const rot = angleDiff(G.angle, want);
    dom.sensorArrow.style.setProperty('--rot', `${(rot * 180 / Math.PI).toFixed(1)}deg`);
    dom.sensorDist.textContent = nearest.g.floor === G.floor ? `${nearest.d.toFixed(1)}m` : `${nearest.g.floor}F`;
    G.bearingRot = rot;
    G.hasTarget = true;
  } else {
    dom.sensorArrow.style.setProperty('--rot', '0deg');
    dom.sensorDist.textContent = '--.-m';
    G.bearingRot = 0;
    G.hasTarget = false;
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
    const zc = 0.02 + g.hoverHeight * 0.5 + g.height * 0.5;
    const pr = renderer.project(g.x, g.y, zc);
    if (pr.visible && !pr.occluded) {
      dom.lockReticle.classList.remove('hidden');
      const maxSize = Math.min(window.innerWidth, window.innerHeight) * 0.64;
      const size = clamp(pr.unitCss * (g.height || 1) * 0.78, 76, maxSize);
      dom.lockReticle.style.left = `${pr.sx.toFixed(1)}px`;
      dom.lockReticle.style.top = `${pr.sy.toFixed(1)}px`;
      dom.lockReticle.style.width = `${size.toFixed(0)}px`;
      dom.lockReticle.style.height = `${size.toFixed(0)}px`;
      dom.lockRing.style.strokeDashoffset = (263.9 * (1 - clamp(G.gauge, 0, 1))).toFixed(1);
      dom.lockPct.textContent = `${Math.round(clamp(G.gauge, 0, 1) * 100)}%`;
      const nm = ghostName(settings.lang, g);
      if (nm !== lastTargetName) { lastTargetName = nm; dom.lockName.textContent = nm; }
    } else {
      dom.lockReticle.classList.add('hidden');
    }
  } else {
    dom.lockReticle.classList.add('hidden');
  }

  // throttled text panels (6 Hz)
  if (domTick % 10 === 0) {
    const g = G.lockedGhost;
    dom.scopeTargetLabel.textContent = t(settings.lang, 'scope.target');
    dom.scopeTarget.textContent = g ? ghostName(settings.lang, g) : t(settings.lang, 'scope.nosignal');
    dom.scopeDist.textContent = g ? `${t(settings.lang, 'scope.dist')} ${Math.hypot(g.x - G.x, g.y - G.y).toFixed(1)}m` : `${t(settings.lang, 'scope.dist')} --.-m`;
    dom.scopePrompt.textContent = g ? t(settings.lang, 'scope.locked') + ' · ' + t(settings.lang, 'scope.hold') : t(settings.lang, 'scope.hold');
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
    if (!G.paused) update(dt, now);
    renderGame(now);
    syncDynamicDom(now);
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
  updateHud();
  refreshSetupUi();
  promptCache = { mode: 'init', text: '', icon: '' };
  btnCache = 'init';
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
    G.suctionBtn = false; G.suctionKey = false; G.suctionHeld = false;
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
  G.suctionBtn = false; G.suctionKey = false; G.suctionHeld = false;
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

  // In-game buttons
  dom.btnScope.addEventListener('click', (e) => { e.preventDefault(); toggleScope(); });
  dom.btnInteract.addEventListener('click', (e) => { e.preventDefault(); doInteract(); });
  dom.btnHint.addEventListener('click', (e) => { e.preventDefault(); useHint(); });

  // Suction: hold
  const pressSuction = (e) => {
    if (G.screen !== 'playing' || G.paused) return;
    try { dom.btnSuction.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    G.suctionBtn = true;
    e.preventDefault();
  };
  const releaseSuction = (e) => {
    if (e && e.pointerId !== undefined && G._suctionPointer !== undefined && G._suctionPointer !== null && e.pointerId !== G._suctionPointer) return;
    G.suctionBtn = false;
  };
  dom.btnSuction.addEventListener('pointerdown', (e) => { G._suctionPointer = e.pointerId; pressSuction(e); });
  dom.btnSuction.addEventListener('pointerup', (e) => { G._suctionPointer = null; releaseSuction(e); });
  dom.btnSuction.addEventListener('pointercancel', (e) => { G._suctionPointer = null; G.suctionBtn = false; });
  dom.btnSuction.addEventListener('lostpointercapture', () => { G._suctionPointer = null; G.suctionBtn = false; });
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

  // Look drag (anywhere on the view / app that is not a control or screen)
  let lookId = null, lastX = 0, lastY = 0;
  dom.app.addEventListener('pointerdown', (e) => {
    if (G.screen !== 'playing' || G.paused) return;
    if (e.target.closest('button, select, input, #joystick, .action-cluster, .screen, #hud')) return;
    lookId = e.pointerId; lastX = e.clientX; lastY = e.clientY;
    try { dom.app.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  window.addEventListener('pointermove', (e) => {
    if (lookId === null || e.pointerId !== lookId) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX; lastY = e.clientY;
    const sensK = (0.0038) * (settings.sens / 5) * (G.scope ? 0.55 : 1);
    G.angle += dx * sensK;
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
        case 'KeyE': if (!e.repeat) doInteract(); break;
        case 'KeyH': if (!e.repeat) useHint(); break;
        case 'Space': G.suctionKey = true; break;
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
    G.suctionKey = false; G.suctionBtn = false;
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
    version: '0.1.0',
    spots: SPOTS,
    areas: AREAS,
    config: { CLOCK_BASE_TOTAL_SECONDS, CLOCK_SPEEDS, DIFFICULTIES, TOTAL_GHOSTS, HINTS_PER_HOUR, MAX_HINTS },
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
        elapsed: G.elapsed,
        gameHour: currentGameHour(),
        hints: G.hints,
        hourIndex: G.hourIndex,
        captured: G.captured,
        investigated: G.investigated,
        floor: G.floor,
        maxFloor: G.maxFloor,
        x: G.x, y: G.y, angle: G.angle,
        scope: G.scope,
        hidden: G.hidden,
        targetSpot: G.targetSpot ? G.targetSpot.id : null,
        nearStairs: G.nearStairs,
        gauge: G.gauge,
        lockedGhost: G.lockedGhost ? G.lockedGhost.idx : null,
        area: G.areaId,
        codex: G.codex.length,
        spotsTotal: TOTAL_SPOTS,
        hideSpots: TOTAL_HIDE_SPOTS,
        ghostsHidden: G.ghosts.filter((g) => g.state === 'hidden').length,
        ghostsEmerged: G.ghosts.filter((g) => g.state === 'emerged').length,
        soundsOn: settings.sound,
        audioBuffers: audio ? Object.keys(audio.buffers).length : 0,
        audioState: audio && audio.ctx ? audio.ctx.state : 'none',
        bgmName: audio ? audio.bgmName : null,
        lang: settings.lang,
        textSize: settings.textSize,
        settings: { ...settings },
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
      return { idx: g.idx, uid: g.uid, state: g.state, floor: g.floor, area: g.area, spotIdx: g.spotIdx, x: g.x, y: g.y, homeX: g.homeX, homeY: g.homeY, nameJa: g.nameJa, nameEn: g.nameEn, traits: g.traits.map((t0) => t0.key), bodyType: g.bodyType, resist: g.resist };
    },
    debug: {
      teleport(floor, x, y, angle) {
        G.floor = floor; G.x = x; G.y = y;
        if (typeof angle === 'number') G.angle = angle;
        G.hidden = false;
        dom.hiddenOverlay.classList.remove('show');
        dom.chipHidden.hidden = true;
        G.areaId = null;
      },
      faceSpot(idx) { return debugFaceSpot(idx); },
      placeNear(ghostIdx, dist = 2.4) {
        const g = G.ghosts[ghostIdx];
        if (!g) return false;
        for (const dd of [dist, dist - 0.2, dist + 0.2, dist - 0.4, dist + 0.4]) {
          if (dd < 1.2) continue;
          for (let k = 0; k < 64; k++) {
            const a = (k / 64) * TAU + 0.07;
            const x = g.x + Math.cos(a) * dd, y = g.y + Math.sin(a) * dd;
            if (!canStand(g.floor, x, y, 0.22)) continue;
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
        if (h >= 4 && G.captured < TOTAL_GHOSTS) triggerTimeout();
        return null;
      },
      setTimeScale(v) { G.debugTimeScale = v; },
      freezeGhosts(b) { G.debugFreezeGhosts = !!b; },
      grantHints(n) { G.hints = clamp(n, 0, MAX_HINTS); updateHud(); },
      setSuction(on) { G.suctionKey = !!on; },
      captureAll() {
        if (G.screen !== 'playing') return false;
        for (const g of G.ghosts) {
          if (g.state !== 'captured') {
            g.state = 'captured';
            G.captured++;
            G.codex.push({ idx: g.idx, uid: g.uid, nameJa: g.nameJa, nameEn: g.nameEn, area: g.area, floor: g.floor, spotId: SPOTS[g.spotIdx].id, traits: g.traits.map((tr) => tr.key) });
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
function init() {
  cacheDom();
  loadSettings();
  audio = new AudioEngine('audio/');
  audio.setEnabled(settings.sound);

  textures = createTextures();
  markerSprites = makeMarkerSprites();
  renderer = new Renderer(dom.view);
  viewmodel = new ViewModel();
  onResize();

  fillLanguageSelects();
  bindUi();
  applyTextSize();
  applyLanguage();
  refreshSetupUi();
  updatePointerMode();

  dom.numSpotTotal.textContent = String(TOTAL_SPOTS);
  showScreen('title');

  installDebugApi();
  window.addEventListener('error', (e) => { console.warn('[midnight50] window error', e.message); });

  lastFrame = performance.now();
  requestAnimationFrame(loop);
}

init();
