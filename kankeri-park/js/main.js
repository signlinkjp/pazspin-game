// KANKERI PARK!! — app shell: renderer, lobby, HUD, input, cameras, overlays
import * as THREE from '../vendor/three.module.min.js?v=3';
import {
  PARK, TUNE, HIDER_NAMES, KID_LOOKS, ONI_SKINS, TOD_LABELS, CAMERA_LABELS, ROLE_LABELS,
  computeRules, dist, clamp, lerpAngle,
} from './config.js?v=3';
import { createWorld } from './world.js?v=3';
import { createKid, createOni, animateChar } from './characters.js?v=3';
import { Game } from './game.js?v=3';
import { audio } from './audio.js?v=3';

const $ = id => document.getElementById(id);
const app = $('app');
const canvas = $('game-canvas');

// ------------------------------------------------ renderer / scene
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
} catch (e) {
  $('load-error').classList.remove('hidden');
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 400);
const world = createWorld(scene);
const game = new Game(scene, world, audio);
function applyExposure() {
  const cfg = world.todCfg[game.settings.tod];
  if (cfg && cfg.exposure) renderer.toneMappingExposure = cfg.exposure;
}
// screen flash used by kick / capture / camp warning (pure DOM, zero cost)
function triggerFlash(kind = 'gold') {
  const el = $('flash'); if (!el) return;
  el.className = '';
  void el.offsetWidth;
  el.className = 'flash-on ' + kind;
  clearTimeout(triggerFlash._t);
  triggerFlash._t = setTimeout(() => { el.className = ''; }, 420);
}

// expose early for debugging
window.__kankeri = { game, world, camera, renderer, audio, THREE, TUNE };

// ------------------------------------------------ settings & lobby
const DEFAULTS = { role: 'hider', count: 5, oniCount: 1, oniSkin: 'tactical', tod: 'sunset', camera: 'overhead' };
Object.assign(game.settings, DEFAULTS);
let simFrozen = false;
let paused = false;
let inMatch = false;
let matchToken = 0;

function fmtTime(sec) {
  sec = Math.max(0, Math.ceil(sec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

function refreshLobbySelection() {
  document.querySelectorAll('#lobby .opt-group').forEach(g => {
    const key = g.dataset.group;
    const val = String(game.settings[key]);
    g.querySelectorAll('.opt').forEach(b => b.classList.toggle('selected', b.dataset.value === val));
  });
  const s = game.settings;
  const r = computeRules(s);
  const notes = [];
  const pct = v => `${v >= 1 ? '+' : '−'}${Math.round(Math.abs(v - 1) * 100)}%`;
  const tierNote = {
    small: `4人1鬼バランス：鬼の足${pct(r.oniSpeedMul)} ／ 視界${r.range.toFixed(1)}m ／ 制限${fmtTime(r.timeLimit)}`,
    base: `5人1鬼バランス：鬼の足${pct(r.oniSpeedMul)} ／ 視界${r.range.toFixed(1)}m ／ 制限${fmtTime(r.timeLimit)}`,
    big1: `6〜7人1鬼バランス：鬼の足${pct(r.oniSpeedMul)} ／ ロック${r.lockTime.toFixed(2)}秒 ／ 視界${r.range.toFixed(1)}m ／ 制限${fmtTime(r.timeLimit)}`,
    big8: `8人1鬼バランス：鬼の足${pct(r.oniSpeedMul)} ／ ロック${r.lockTime.toFixed(2)}秒 ／ 視界${r.range.toFixed(1)}m ／ 制限${fmtTime(r.timeLimit)}`,
    two: `2鬼バランス：鬼の足${pct(r.oniSpeedMul)} ／ 視界${r.range.toFixed(1)}m ／ 解放ブースト${r.boostTime.toFixed(1)}秒 ／ 制限${fmtTime(r.timeLimit)}`,
    twoBig: `7〜8人2鬼バランス：鬼の足${pct(r.oniSpeedMul)} ／ 視界${r.range.toFixed(1)}m ／ 解放ブースト${r.boostTime.toFixed(1)}秒 ／ 制限${fmtTime(r.timeLimit)}`,
  }[r.tier];
  notes.push(tierNote);
  notes.push('v3公平ルール：発見後も走れば逃げ切れる（鬼とほぼ同速）／足音は6.5m以内で鬼に聞こえる');
  if (s.oniSkin === 'sengoku') notes.push('鬼スタンプ「御用！」');
  else notes.push('鬼スタンプ「確保完了。」');
  $('match-summary').innerHTML =
    `<b>${ROLE_LABELS[s.role]}</b> であそぶ ・ 隠れ <b>${r.hiderCount}人</b> vs 鬼 <b>${r.oniCount}人</b> ・ 制限時間 <b>${fmtTime(r.timeLimit)}</b><br>` +
    `ロックオン <b>${r.lockTime.toFixed(2)}秒</b> ／ 鬼の視界 <b>${r.range.toFixed(1)}m</b> ／ 解放ブースト <b>${r.boostTime.toFixed(1)}秒</b><br>` +
    `<span style="opacity:.85">${notes.join(' ・ ')}</span>`;
  $('btn-start').disabled = false;
  $('start-sub').textContent = `${ROLE_LABELS[s.role]}・${s.count}人・${TOD_LABELS[s.tod]}・${CAMERA_LABELS[s.camera]}`;
}

function applyLobbyChange(key, value, fromStart = false) {
  const prev = { ...game.settings };
  game.settings[key] = value;
  if (key === 'tod') {
    world.setTOD(value);
    applyExposure();
  }
  if (!fromStart && ['oniSkin', 'oniCount', 'role', 'count'].includes(key)) {
    // rebuild live 3D preview
    if (game.phase === 'lobby') game.buildPreview();
  }
  refreshLobbySelection();
}

document.querySelectorAll('#lobby .opt-group').forEach(g => {
  const key = g.dataset.group;
  g.querySelectorAll('.opt').forEach(btn => {
    btn.addEventListener('click', () => {
      audio.unlock(); audio.ui();
      let v = btn.dataset.value;
      if (key === 'count' || key === 'oniCount') v = parseInt(v, 10);
      applyLobbyChange(key, v);
    });
  });
});

// ------------------------------------------------ camera state
const camState = { tx: 0, tz: 0, yaw: 0, init: false, shake: 0 };
let previewCam = null;
const _v = new THREE.Vector3();

function updateCamera(dt, t) {
  const w = window.innerWidth, h = window.innerHeight;
  if (game.phase === 'lobby') {
    if (previewCam) {
      camera.fov = previewCam.fov || 40; camera.updateProjectionMatrix();
      camera.position.set(previewCam.x, previewCam.y, previewCam.z);
      camera.lookAt(previewCam.tx, previewCam.ty, previewCam.tz);
      return;
    }
    const portrait = w / h < 0.86;
    const cx = 2.05, cz = 2.45;
    if (portrait) {
      // hero shot in the top strip above the bottom sheet
      camera.fov = 46; camera.updateProjectionMatrix();
      camera.position.set(cx + Math.sin(t * 0.17) * 1.1, 3.2, cz + 13.5);
      camera.lookAt(cx, -0.4, cz + 5.2);
      return;
    }
    const ang = 0.28 + Math.sin(t * 0.17) * 0.36;
    const R = w < 980 ? 11.8 : 10.0;
    const H = 3.2;
    const cardW = w < 980 ? 470 : 480;
    const frac = cardW / w;
    const viewW = 2 * R * Math.tan(20 * Math.PI / 180) * (w / h);
    const f = Math.min(0.7, 0.5 + Math.max(0, frac - 0.36) * 0.9);
    const lookX = 2.9 - (f - 0.5) * viewW;
    camera.fov = 40; camera.updateProjectionMatrix();
    camera.position.set(lookX + Math.sin(ang) * R, H, cz + Math.cos(ang) * R);
    camera.lookAt(lookX, 1.02, cz);
    return;
  }
  const p = game.human;
  if (!p) return;
  if (!camState.init) { camState.tx = p.x; camState.tz = p.z; camState.yaw = p.yaw; camState.init = true; }
  camState.tx += (p.x - camState.tx) * Math.min(1, dt * 9);
  camState.tz += (p.z - camState.tz) * Math.min(1, dt * 9);
  const portrait = w / h < 0.8;
  if (game.settings.camera === 'overhead') {
    game.camYaw = Math.PI; // north-up: forward = (0,-1)
    const H = portrait ? 19.6 : 16.6, D = portrait ? 13.0 : 12.4;
    camera.fov = 46; camera.updateProjectionMatrix();
    const px = clamp(camState.tx, -PARK.halfW + 4.0, PARK.halfW - 4.0);
    const pz = clamp(camState.tz, -PARK.halfD + 2.8, PARK.halfD - 3.6);
    camera.position.set(px, H, pz + D);
    camera.lookAt(px, 0.4, pz - 0.5);
  } else {
    camState.yaw = lerpAngle(camState.yaw, p.yaw, Math.min(1, dt * 3.2));
    game.camYaw = camState.yaw;
    const fx = Math.sin(camState.yaw), fz = Math.cos(camState.yaw);
    camera.fov = 60; camera.updateProjectionMatrix();
    // pull the camera in when a wall / prop / fence is behind the player
    let dist = 4.7;
    for (let d = 4.7; d >= 1.3; d -= 0.3) {
      const cx = camState.tx - fx * d, cz = camState.tz - fz * d;
      if (Math.abs(cx) > PARK.fenceX - 0.5 || Math.abs(cz) > PARK.fenceZ - 0.5) continue;
      if (game.rayBlocked(camState.tx, camState.tz, cx, cz)) continue;
      if (game.resolveCircle(cx, cz, 0.32).pushed > 0.02) continue;
      if (world.cameraBlockedSpot(cx, cz)) continue;
      dist = d; break;
    }
    const height = 2.55 - (4.7 - dist) * 0.14;
    camera.position.set(camState.tx - fx * dist, height, camState.tz - fz * dist);
    camera.lookAt(camState.tx + fx * 2.4, 1.1, camState.tz + fz * 2.4);
  }
  if (camState.shake > 0) {
    camState.shake = Math.max(0, camState.shake - dt);
    const s = camState.shake * 0.35;
    camera.position.x += (Math.random() - 0.5) * s;
    camera.position.y += (Math.random() - 0.5) * s;
  }
  if (p) {
    const mode = game.settings.camera;
    world.setOccluders(mode, p.x, p.z, camera.position.x, camera.position.z);
  }
}

// ------------------------------------------------ sound / pause buttons
function updateSoundBtn() { $('btn-sound').textContent = audio.enabled ? '🔊' : '🔇'; }
$('btn-sound').addEventListener('click', () => { audio.unlock(); audio.setEnabled(!audio.enabled); updateSoundBtn(); if (audio.enabled) audio.ui(); });
$('btn-pause').addEventListener('click', () => setPaused(true));
$('btn-resume').addEventListener('click', () => setPaused(false));
$('btn-quit').addEventListener('click', () => { setPaused(false); goLobby(); });
$('btn-again').addEventListener('click', () => { audio.unlock(); $('result').classList.add('hidden'); beginMatch(); });
$('btn-lobby').addEventListener('click', () => { $('result').classList.add('hidden'); goLobby(); });

function setPaused(on) {
  if (game.phase === 'lobby' || game.phase === 'over') on = false;
  paused = on;
  $('pause').classList.toggle('hidden', !on);
  if (on) resetJoystick();
}

// help modal
$('help-body').innerHTML = `
  <p><b>舞台は、缶蹴り専用の町内公園。</b>隠れ側はふつうの町内の子どもたち。でも鬼だけは、なぜか無駄にガチです。</p>
  <h3>🏃 隠れ側（Hider）</h3>
  <ul>
    <li><b>しゃがむ</b>と植え込み・藤棚の中で完全に隠れられます（🌿マーク）。植え込みの中で動くと葉っぱがガサガサ鳴ってバレるヒントに。</li>
    <li><b>ダッシュ</b>は速いけど、足音の波紋（白いリング）が地面に出ます。<b>v3：その足音は鬼にも6.5m以内で聞こえます</b>（歩き・しゃがみは無音）。</li>
    <li><b>見つかっても、まだ逃げられる！</b> v3では隠れ側のダッシュが鬼とほぼ同じ速さ（5.75 vs 5.85）。ロックオン→「発見！」から<b>3.6秒</b>逃げ切れば鬼は見失います。立ち止まらず、鬼から離れる方向へ走って逃げよう。</li>
    <li>中央サークルの<b>缶を蹴る！（カーン！）</b>と、捕虜ゾーンの仲間が全員解放＋ダッシュブースト！缶が戻るまで鬼は発見・確保できません。</li>
    <li>時間切れまで1人でも逃げ切れば隠れ側の勝ち！</li>
  </ul>
  <h3>👁 鬼（Oni）</h3>
  <ul>
    <li>サーチライトの扇形の中・<b>14m以内</b>（人数別に変動）・遮蔽物なし・<b>0.45秒ロックオン</b>で「発見！」（人数別：4人1鬼0.45／6人以上1鬼0.30／2鬼0.42秒）。</li>
    <li>発見した相手に<b>4.1m以内</b>で近づき<b>「確保！」</b>を押すと捕虜ゾーンへ。発見から<b>3.6秒</b>逃げ切られると見失います。</li>
    <li><b>📡 サーチ（レーダー）</b>：発動中は半径<b>8.5m</b>の茂みの中まで探知して、その方へライトを向けます（クールダウン5秒）。</li>
    <li><b>👂 足音</b>：6.5m以内でダッシュされると足音が聞こえて、その方向へ様子を見に行きます。</li>
    <li>捕虜がいる間、鬼は<b>缶の周囲8.4mを見張りながら</b>隠れ場所も順番に覗き込みます。</li>
    <li>缶が飛ばされたら<b>拾って中央サークルへ戻す</b>まで確保はできません。</li>
    <li>全員確保したら鬼の勝ち！</li>
  </ul>
  <h3>⚖ 公平ルール（v3）</h3>
  <ul>
    <li><b>警備エリア警告：</b>鬼が缶の6m以内に累計8秒いると警告。レーダーが20%縮小し、隠れ側に缶の方向ガイドが出ます（2鬼は2人とも8m以内だと2倍速で溜まる）。</li>
    <li>ロックオン中は足元のリングと画面で隠れ側にもお知らせ。逃げるチャンスあり。</li>
    <li>時間帯やカメラを変えても、視界・判定距離・隠れやすさは完全に同じ。見えない相手は透けません（両カメラ共通）。</li>
  </ul>
  <h3>🎮 操作</h3>
  <ul>
    <li>スマホ：<b>画面の左半分どこでも</b>触れた場所にスティックが現れて移動／右のボタン（アクション・ダッシュ・しゃがむorサーチ・カメラ）は同時押しOK</li>
    <li>PC：WASD・矢印キー移動／Shiftダッシュ／Spaceアクション／Fしゃがむ・サーチ／Cカメラ／P一時停止</li>
    <li>スマホは<b>横向き推奨</b>（ロビーの「📱↻ 横向きで遊ぶ」ボタンで全画面＋横固定を試せます。iOS Safariは端末を回すだけでOK）</li>
  </ul>
  <p style="font-size:11px;opacity:.7">© T-maks / 缶蹴りパーク!! v3 試作 — お問い合わせ t.maks.ts@gmail.com</p>`;
$('btn-help').addEventListener('click', () => { audio.unlock(); audio.ui(); $('help').classList.remove('hidden'); });
$('btn-help-close').addEventListener('click', () => { audio.ui(); $('help').classList.add('hidden'); });
$('pause-rules').innerHTML = `<ul><li><b>隠れ側：</b>しゃがみで植え込みに隠れる／見つかっても走れば逃げ切れる（3.6秒）／缶を蹴って捕虜全員解放＋ブースト</li><li><b>鬼：</b>サーチライトでロックオン→4.1m以内で「確保！」／📡サーチで茂みの中も探知／👂6.5m以内のダッシュ足音は聞こえる／捕虜がいると缶の周囲8.4mを見張る</li><li><b>警備エリア警告：</b>缶の近くにいすぎるとレーダー縮小</li></ul>`;

// ------------------------------------------------ match flow
function beginMatch() {
  audio.unlock();
  paused = false;
  camState.init = false; camState.shake = 0;
  $('lobby').classList.add('hidden');
  $('result').classList.add('hidden');
  $('pause').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('hud').setAttribute('aria-hidden', 'false');
  inMatch = true;
  testInputOverride = null;
  game.input.mx = 0; game.input.my = 0; game.input.sprint = false;
  resetJoystick();
  game.startMatch({ ...game.settings });
  setupOverlays();
  resetHudForMatch();
  updateSoundBtn();
  const s = game.settings;
  $('btn-sub').querySelector('.act-lbl').textContent = s.role === 'hider' ? 'しゃがむ' : 'サーチ';
  $('btn-sub').querySelector('.act-ico').textContent = s.role === 'hider' ? '🌿' : '📡';
  updateCamBtn();
  updateCamera(1, 0);
  joyDockPlace();
  showJoyTip();
  matchToken++;
}

function goLobby() {
  inMatch = false; paused = false; simFrozen = false;
  $('hud').classList.add('hidden');
  $('hud').setAttribute('aria-hidden', 'true');
  $('result').classList.add('hidden');
  $('pause').classList.add('hidden');
  $('stamp').classList.add('hidden');
  $('lock-hint').classList.add('hidden');
  $('hide-count').classList.add('hidden');
  $('toast').classList.add('hidden');
  $('camp-banner').classList.add('hidden');
  $('camp-meter').classList.add('hidden');
  $('boost-badge').classList.add('hidden');
  $('warn-vignette').style.opacity = 0;
  $('overlays').innerHTML = '';
  $('lobby').classList.remove('hidden');
  game.stopToLobby();
  world.setTOD(game.settings.tod);
  applyExposure();
  refreshLobbySelection();
}

$('btn-start').addEventListener('click', () => { audio.unlock(); audio.ui(); beginMatch(); });
$('btn-rotate').addEventListener('click', () => { audio.unlock(); enterLandscapeMode(); });
document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) { tryLockLandscape(); const t = setTimeout(() => { relayoutNow(); }, 120); } });
document.addEventListener('webkitfullscreenchange', () => { if (document.webkitFullscreenElement) setTimeout(() => relayoutNow(), 120); });

// ------------------------------------------------ HUD helpers
let toastTimer = 0, stampTimer = 0;
function showToast(text, cls = '', dur = 2200) {
  const el = $('toast');
  el.textContent = text;
  el.className = cls;
  el.classList.remove('hidden');
  // restart animation
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), dur);
}
function showStamp(mainText, skin, sub, dur = 1500) {
  const el = $('stamp');
  el.querySelector('.stamp-main').textContent = mainText;
  el.querySelector('.stamp-sub').textContent = sub || '';
  el.className = skin === 'sengoku' ? 'sengoku' : '';
  el.classList.remove('hidden');
  if (stampHold) { el.style.animation = 'none'; }
  else { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
  clearTimeout(stampTimer);
  stampTimer = setTimeout(() => el.classList.add('hidden'), stampHold ? 600000 : dur);
}

let lastHud = {};
let stampHold = false;
function setText(el, text) { if (el.dataset.v !== text) { el.dataset.v = text; el.textContent = text; } }
function setHtml(el, html) { if (el.dataset.v !== html) { el.dataset.v = html; el.innerHTML = html; } }

function resetHudForMatch() {
  lastHud = {};
  $('toast').classList.add('hidden');
  $('stamp').classList.add('hidden');
  $('lock-hint').classList.add('hidden');
  $('camp-banner').classList.add('hidden');
  $('camp-meter').classList.add('hidden');
  $('boost-badge').classList.add('hidden');
  $('warn-vignette').style.opacity = 0;
  $('hide-count').classList.remove('hidden');
}

function updateCamBtn() {
  $('cam-mode-tag').textContent = game.settings.camera === 'overhead' ? '見下ろし' : '三人称';
}

function toggleCamera() {
  if (!inMatch) return;
  game.settings.camera = game.settings.camera === 'overhead' ? 'chase' : 'overhead';
  camState.init = false;
  updateCamBtn();
  audio.ui();
  showToast(game.settings.camera === 'overhead' ? '🎥 カメラ：斜め見下ろし' : '🎥 カメラ：三人称バック', '', 1200);
}

function updateHud(t, dt) {
  if (!inMatch) return;
  const h = game.human;
  if (!h) return;
  const s = game.settings, r = game.rules;
  // timer
  const timerEl = $('timer');
  const hcEl = $('hide-count');
  if (game.phase === 'hiding') {
    timerEl.textContent = 'かくれんぼ';
    timerEl.className = 'hide-phase';
    const num = clamp(Math.ceil((game.hideTimer / TUNE.hideTime) * 10), 1, 10);
    hcEl.classList.remove('hidden');
    if (hcEl.dataset.n !== String(num)) { hcEl.dataset.n = String(num); $('hide-num').textContent = String(num); }
    setText($('hide-title'), h.team === 'hider' ? 'いそいで隠れよう！' : '見ないふりして数えてる…');
  } else {
    timerEl.textContent = fmtTime(game.timeLeft);
    timerEl.className = (game.timeLeft <= 30 && game.phase === 'hunt') ? 'low' : '';
    hcEl.classList.add('hidden');
  }
  // role badge
  const badge = $('role-badge');
  if (h.team === 'hider') { badge.textContent = '🏃 隠れ側'; badge.className = 'badge hider'; }
  else { badge.textContent = s.oniSkin === 'sengoku' ? '🎌 鬼・戦国武将' : '🔦 鬼・特殊部隊'; badge.className = 'badge oni'; }
  // counts
  const total = game.hiders.length;
  const alive = game.hiders.filter(p => !p.captured).length;
  const captured = total - alive;
  setHtml($('hud-counts'), `のこり <b>${alive}</b>/${total}人 ・ 捕虜 <b>${captured}</b>${h.team === 'hider' && h.boost > 0 ? ' ・ ⚡' : ''}`);

  // status pill
  let status = '', scls = '';
  if (game.phase === 'hiding') {
    status = h.team === 'hider' ? '🌿 植え込みにしゃがむと完全に隠れられる' : '⏳ 鬼は10数えるまで動けない';
  } else if (game.phase === 'hunt') {
    if (h.team === 'hider') {
      if (h.captured) { status = '🆘 捕虜ゾーンで仲間の救援を待とう'; scls = 'danger'; }
      else if (h.called) { status = `😱 発見された！走って逃げろ！あと${Math.max(0, h.calledTimer).toFixed(1)}秒逃げ切れば見失う！`; scls = 'danger'; }
      else if (h.concealed) { status = '🌿 隠れ中（しゃがみ＋植え込み）'; scls = 'good'; }
      else if (h.boost > 0) { status = '⚡ ダッシュブースト中！'; scls = 'gold'; }
      else if (game.can.state === 'home') { status = '🥫 中央の缶を蹴ると仲間を全員解放！'; }
      else { status = '🥫 缶が飛んだ！鬼が戻すまで確保されない！'; scls = 'gold'; }
    } else {
      let earHint = false;
      for (const q of game.hiders) { if (q.captured || q.called || q.concealed) continue; if (q.speed >= 4.4 && dist(h.x, h.z, q.x, q.z) <= TUNE.hearing.oniSprintR) { earHint = true; break; } }
      if (game.can.state === 'loose') { status = '🚨 缶が飛ばされた！拾って中央サークルへ戻そう'; scls = 'danger'; }
      else if (game.can.state === 'carried') { status = '🥫 缶を持った！中央サークルへ戻そう'; scls = 'gold'; }
      else if (game.camp.active) { status = '🚨 警備エリア警告中：レーダー縮小'; scls = 'danger'; }
      else if (game.hiders.some(p => p.called)) { status = `🎯 発見！${TUNE.call.secureR.toFixed(1)}m以内に近づいて「確保!」`; scls = 'gold'; }
      else if (h.searchT > 0) { status = `📡 サーチ中：半径${TUNE.vision.searchRevealR.toFixed(1)}mの茂みの中も探知！`; scls = 'gold'; }
      else if (earHint) { status = `👂 足音が聞こえる…${TUNE.hearing.oniSprintR.toFixed(1)}m以内に誰かいる！`; scls = 'gold'; }
      else { status = `🔦 サーチライトで探そう（${game.rules.lockTime.toFixed(2)}秒ロックオン）`; }
    }
  } else if (game.phase === 'over') {
    status = '🏁 試合終了';
  }
  const pill = $('status-pill');
  setText(pill, status);
  if (pill.dataset.c !== scls) { pill.dataset.c = scls; pill.className = scls; }

  // camp meter: only while building up to a warning (the banner takes over once active)
  const showBanner = (game.phase === 'hunt') && game.camp.active;
  const showMeter = h.team === 'oni' && game.phase === 'hunt' && game.camp.t > 0.35 && !game.camp.active;
  $('camp-meter').classList.toggle('hidden', !showMeter);
  if (showMeter) {
    $('camp-fill').style.width = `${Math.min(100, (game.camp.t / TUNE.camp.limit) * 100)}%`;
    $('camp-meter').querySelector('.cm-label').textContent = `⚠ 警備エリア滞在 ${game.camp.t.toFixed(1)} / ${TUNE.camp.limit}s`;
  }
  $('camp-banner').classList.toggle('hidden', !showBanner);

  // boost badge
  if (h.team === 'hider' && h.boost > 0 && !h.captured && game.phase === 'hunt') {
    $('boost-badge').classList.remove('hidden');
    $('boost-num').textContent = h.boost.toFixed(1);
  } else $('boost-badge').classList.add('hidden');

  // lock hint + warn vignette
  let lockHint = '';
  let vig = 0;
  if (game.phase === 'hunt') {
    if (h.team === 'hider') {
      if (h.captured) lockHint = '🆘 捕虜ゾーンで待機中… 仲間の缶キックを待とう';
      else if (h.called) { lockHint = `😱 見つかった！逃げて！！（あと${Math.max(0, h.calledTimer).toFixed(1)}秒）`; vig = 0.55 + 0.25 * Math.sin(t * 14); }
      else if (h.lock > 0.04) { lockHint = '👁 ロックオンされている！しゃがむか走って逃げて！'; vig = 0.25 + h.lock * 0.5; }
      if (!h.captured && !h.concealed) {
        let nd = 99; for (const o of game.onis) nd = Math.min(nd, dist(h.x, h.z, o.x, o.z));
        if (nd < 8.5) vig = Math.max(vig, 0.16 + 0.12 * Math.sin(t * 5));
      }
    } else {
      const act = game.getActionState();
      if (game.camp.active) vig = 0.32 + 0.1 * Math.sin(t * 7);
    }
  }
  const lh = $('lock-hint');
  if (lockHint) { setText(lh, lockHint); lh.classList.remove('hidden'); } else lh.classList.add('hidden');
  $('warn-vignette').style.opacity = vig.toFixed(2);

  // action buttons
  const act = game.getActionState();
  const bAct = $('btn-action');
  if (inMatch && game.phase !== 'lobby') {
    setText(bAct.querySelector('.act-lbl'), act.label);
    bAct.querySelector('.act-ico').textContent = act.id === 'kick' ? '🥫' : act.id === 'secure' ? '🎯' : act.id === 'return' ? '⭕' : act.id === 'pickup' ? '🤲' : '⏳';
    bAct.className = `act primary ${act.enabled ? 'enabled' : 'disabled'}${act.highlight && act.enabled ? ' alert' : ''}`;
    if (game.phase === 'hiding' && h.team === 'oni') { bAct.className = 'act primary disabled'; }
  }
  // sub button
  const bSub = $('btn-sub');
  if (h.team === 'hider') {
    bSub.classList.toggle('active', !!h.crouch);
    bSub.style.opacity = h.captured ? '.5' : '1';
  } else {
    bSub.classList.toggle('active', h.searchT > 0);
    bSub.style.opacity = h.searchCd > 0 ? '.55' : '1';
    bSub.querySelector('.act-lbl').textContent = h.searchCd > 0 ? `サーチ ${h.searchCd.toFixed(1)}` : 'サーチ';
  }
  $('btn-dash').classList.toggle('active', !!game.input.sprint);
}

// ------------------------------------------------ overlays (world-anchored HTML)
let overlays = null;
function setupOverlays() {
  const layer = $('overlays');
  layer.innerHTML = '';
  overlays = { locks: new Map(), alerts: new Map(), can: null, danger: null, self: null };
  for (const p of game.hiders) {
    const ring = document.createElement('div');
    ring.className = 'ov ov-lock hidden';
    ring.innerHTML = `<svg viewBox="0 0 40 40"><circle class="lk-bg" cx="20" cy="20" r="15"></circle><circle class="lk-fg" cx="20" cy="20" r="15" stroke-dasharray="94.25" stroke-dashoffset="94.25"></circle></svg><div class="lk-ico">!</div>`;
    layer.appendChild(ring); overlays.locks.set(p.id, ring);
    const al = document.createElement('div');
    al.className = 'ov ov-alert hidden'; al.textContent = '!!';
    layer.appendChild(al); overlays.alerts.set(p.id, al);
  }
  const canEl = document.createElement('div'); canEl.className = 'ov ov-can hidden'; layer.appendChild(canEl); overlays.can = canEl;
  const dg = document.createElement('div'); dg.className = 'ov ov-danger hidden'; layer.appendChild(dg); overlays.danger = dg;
  const self = document.createElement('div'); self.className = 'ov ov-self hidden'; self.textContent = 'あなた'; layer.appendChild(self); overlays.self = self;
}

function project3(x, y, z) {
  _v.set(x, y, z).project(camera);
  const w = window.innerWidth, h = window.innerHeight;
  return {
    x: (_v.x * 0.5 + 0.5) * w, y: (-_v.y * 0.5 + 0.5) * h, z: _v.z,
    on: _v.z < 1 && _v.x > -1.02 && _v.x < 1.02 && _v.y > -1.06 && _v.y < 1.02,
  };
}
function placeEl(el, x, y) { el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`; }

function setPill(el, html, cls) {
  if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
  if (el.dataset.cls !== cls) { el.dataset.cls = cls; el.className = cls; }
}

function updateOverlays(t) {
  if (!overlays || !inMatch) return;
  const hmn = game.human;
  if (!hmn) return;
  const w = window.innerWidth, h = window.innerHeight;
  const active = game.phase === 'hunt' || game.phase === 'hiding' || game.phase === 'over';

  for (const p of game.hiders) {
    const ring = overlays.locks.get(p.id), alert = overlays.alerts.get(p.id);
    let ringShown = false, alertShown = false;
    const head = project3(p.x, 1.72 + (p.crouch ? -0.32 : 0), p.z);
    if (active) {
      if (hmn.team === 'oni' && p !== hmn && !p.captured) {
        const vis = game.isVisibleToHuman(p) || p.called;
        if (vis && p.lock > 0.015 && !p.called && head.on) {
          ringShown = true;
          ring.classList.remove('hidden');
          ring.classList.remove('called');
          const off = 94.25 * (1 - clamp(p.called ? 1 : p.lock, 0, 1));
          ring.querySelector('.lk-fg').setAttribute('stroke-dashoffset', off.toFixed(1));
          ring.querySelector('.lk-ico').textContent = p.called ? '!!' : '!';
          placeEl(ring, head.x, head.y - 34);
        } else ring.classList.add('hidden');
        if (p.called && head.on && (p.calledBy === hmn.id || true)) {
          alertShown = true; alert.classList.remove('hidden'); alert.classList.remove('small');
          alert.textContent = '発見！';
          placeEl(alert, head.x, head.y - 78);
        } else if (!alertShown) alert.classList.add('hidden');
      } else if (p !== hmn) {
        ring.classList.add('hidden');
        if (head.on) {
          if (p.captured) { alertShown = true; alert.classList.remove('hidden'); alert.classList.add('small'); alert.textContent = '🆘'; placeEl(alert, head.x, head.y - 22); }
          else if (p.called) { alertShown = true; alert.classList.remove('hidden'); alert.classList.add('small'); alert.textContent = '!!'; placeEl(alert, head.x, head.y - 30); }
        }
        if (!alertShown) alert.classList.add('hidden');
      } else {
        ring.classList.add('hidden');
        if (p.captured && head.on) { alert.classList.remove('hidden'); alert.classList.add('small'); alert.textContent = '🆘'; placeEl(alert, head.x, head.y - 8); }
        else alert.classList.add('hidden');
      }
    } else { ring.classList.add('hidden'); alert.classList.add('hidden'); }
  }

  // self tag
  const selfEl = overlays.self;
  if (hmn.captured || game.phase === 'over' || hmn.concealed) selfEl.classList.add('hidden');
  else {
    const pr = project3(hmn.x, 1.95, hmn.z);
    if (pr.on) { selfEl.classList.remove('hidden'); placeEl(selfEl, pr.x, pr.y); } else selfEl.classList.add('hidden');
  }

  // can indicator
  const canEl = overlays.can;
  const c = game.can;
  let canHtml = '', canCls = 'ov ov-can hidden', canPos = null, canOff = 0;
  if (active && game.phase === 'hunt') {
    if (hmn.team === 'hider' && game.camp.active && c.state === 'home' && !hmn.captured) {
      canHtml = `🥫 こっち！缶を蹴れ！`; canCls = 'ov ov-can big'; canPos = [c.x, 0.9, c.z]; canOff = 52;
    } else if (hmn.team === 'oni' && c.state === 'loose') {
      canHtml = `🥫 拾って中央へ戻す`; canCls = 'ov ov-can big'; canPos = [c.x, 0.6, c.z]; canOff = 44;
    } else if (hmn.team === 'oni' && c.state === 'carried') {
      canHtml = `⭕ ここへ戻す`; canCls = 'ov ov-can big'; canPos = [0, 0.8, 0]; canOff = 46;
    }
  }
  if (canPos) {
    const pr = project3(canPos[0], canPos[1], canPos[2]);
    const MGX = 80, MGT = 140, MGB = 200;
    let x = pr.x, y = pr.y - canOff, ang = 0, off = !pr.on;
    if (off) {
      let dx = pr.x - w / 2, dy = pr.y - h / 2;
      if (pr.z > 1) { dx = -dx; dy = -dy; }
      ang = Math.atan2(dy, dx);
      const cx = w / 2, cy = h / 2;
      const tx = dx !== 0 ? ((dx > 0 ? (w - MGX - cx) : (MGX - cx)) / dx) : 1e9;
      const ty = dy !== 0 ? ((dy > 0 ? (h - MGB - cy) : (MGT - cy)) / dy) : 1e9;
      const s = Math.min(Math.abs(tx), Math.abs(ty), 1);
      x = cx + dx * s; y = cy + dy * s;
    } else {
      // arrow from the player toward the target
      const pp = project3(hmn.x, 0.5, hmn.z);
      ang = Math.atan2(pr.y - pp.y, pr.x - pp.x);
    }
    const html = `<span class="arr" style="transform:rotate(${(ang * 180 / Math.PI).toFixed(0)}deg)">➤</span><span>${canHtml}</span>`;
    setPill(canEl, html, canCls);
    canEl.classList.remove('hidden');
    placeEl(canEl, clamp(x, 70, w - 70), clamp(y, MGT - 20, h - MGB + 30));
  } else { canEl.classList.add('hidden'); if (canEl.dataset.h) { canEl.dataset.h = ''; canEl.innerHTML = ''; } }

  // danger indicator (hider): nearest Oni within range, not visible
  const dg = overlays.danger;
  let showDg = false;
  if (active && hmn.team === 'hider' && !hmn.captured) {
    let oni = null, nd = 1e9;
    for (const o of game.onis) { const d = dist(hmn.x, hmn.z, o.x, o.z); if (d < nd) { nd = d; oni = o; } }
    if (oni && nd < 14.5 && !game.isVisibleToHuman(oni)) {
      showDg = true;
      const dx = (oni.x - hmn.x) / (nd || 1), dz = (oni.z - hmn.z) / (nd || 1);
      const a = project3(hmn.x, 1.2, hmn.z);
      const b = project3(hmn.x + dx * 2.6, 0.9, hmn.z + dz * 2.6);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const html = `<span class="arr" style="transform:rotate(${(ang * 180 / Math.PI).toFixed(0)}deg)">➤</span><span>👁 鬼の気配 ${nd.toFixed(0)}m</span>`;
      setPill(dg, html, 'ov ov-danger');
      dg.classList.remove('hidden');
      placeEl(dg, clamp(b.x, 80, w - 80), clamp(b.y - 18, 110, h - 190));
    }
  }
  if (!showDg) { dg.classList.add('hidden'); if (dg.dataset.h) { dg.dataset.h = ''; dg.innerHTML = ''; } }
}

// ------------------------------------------------ game events → UI
game.on('start', () => {});
game.on('huntStart', () => {
  $('hide-count').classList.add('hidden');
  showToast(game.human.team === 'hider' ? '🏃 スタート！うまく隠れよう！' : '🔦 さあ、探しにいくぞ！', 'gold', 1700);
});
game.on('kick', ({ hider, freed }) => {
  if (freed > 0) showToast(`🥫 カーン！捕虜 ${freed}人をぜんいん解放！！`, 'good', 2600);
  else showToast('🥫 カーン！ダッシュブースト！', 'gold', 1800);
  if (game.human && game.human.team === 'oni' && hider !== game.human) showToast('🚨 缶が飛ばされた！拾って中央へ！', 'bad', 2400);
  triggerFlash(freed > 0 ? 'rescue' : 'gold');
  camState.shake = Math.max(camState.shake, 0.3);
});
game.on('pickup', ({ oni }) => {
  if (game.human && game.human.team === 'hider') showToast('😳 缶を拾われた！', 'bad', 1500);
});
game.on('returned', () => showToast('✅ 缶が中央に戻った！', 'gold', 1400));
game.on('called', ({ oni, hider }) => {
  const hmn = game.human; if (!hmn) return;
  if (hider.isHuman) { /* lock-hint + red vignette already shout this loudly */ }
  else if (hmn.team === 'hider') showToast(`⚠ ${hider.name}が発見された！缶を蹴って助けよう！`, 'bad', 2200);
  else if (hmn.team === 'oni' && oni === hmn) showToast(`🎯 ${hider.name}を発見！近づいて「確保!」`, 'gold', 1900);
});
game.on('lost', ({ hider }) => {
  const hmn = game.human; if (!hmn) return;
  if (hmn.team === 'oni') showToast(`💨 ${hider.name}を見失った…`, '', 1400);
  else if (!hider.isHuman) showToast(`💨 ${hider.name}がうまく逃げた！`, 'good', 1400);
});
game.on('capture', ({ oni, hider }) => {
  const skin = ONI_SKINS[oni.skin];
  showStamp(skin.stamp, oni.skin, skin.sub, 1600);
  camState.shake = 0.6;
  triggerFlash(oni.skin === 'sengoku' ? 'sengoku' : 'cyan');
  const hmn = game.human;
  if (hmn) {
    if (hider.isHuman) showToast('😫 捕まっちゃった… 仲間の缶キックを待とう', 'bad', 2400);
    else if (hmn.team === 'hider') showToast(`🚨 ${hider.name}が捕まった！捕虜ゾーンへ`, 'bad', 2000);
    else showToast(`✅ ${hider.name}を確保！`, 'good', 1500);
  }
});
game.on('campWarn', () => {
  showToast('🚨 警備エリア警告！レーダー縮小・缶の位置が隠れ側に通知', 'bad', 2600);
  triggerFlash('danger');
});
game.on('campClear', () => showToast('✅ 警備エリア警告 解除', 'good', 1400));
game.on('end', ({ winner, alive, stats, timeLeft }) => {
  // let the stamp breathe, then show result
  const tok = matchToken;
  setTimeout(() => { if (tok === matchToken && game.phase === 'over') showResult(winner, alive, stats, timeLeft); }, 1250);
});

function showResult(winner, alive, stats, timeLeft) {
  $('hud').classList.add('hidden');
  $('hud').setAttribute('aria-hidden', 'true');
  $('stamp').classList.add('hidden');
  $('lock-hint').classList.add('hidden');
  const hmn = game.human;
  const s = game.settings;
  const card = $('result-card');
  card.classList.toggle('win-oni', winner === 'oni');
  const st = $('result-stamp');
  if (winner === 'oni') {
    $('result-icon').textContent = s.oniSkin === 'sengoku' ? '🎌' : '🔦';
    $('result-title').textContent = '鬼の勝ち！';
    $('result-sub').textContent = hmn.team === 'oni' ? '全員確保完了。お見事！' : '全員つかまってしまった…次は逃げ切ろう！';
    st.textContent = ONI_SKINS[s.oniSkin].stamp;
    st.className = s.oniSkin === 'sengoku' ? 'sengoku' : '';
    st.classList.remove('hidden');
  } else {
    $('result-icon').textContent = '🎉';
    $('result-title').textContent = '隠れ側の勝ち！';
    $('result-sub').textContent = hmn.team === 'hider' ? `見事に隠れきった！ のこり ${alive}人` : `あと一歩！ ${alive}人に逃げられた…`;
    st.classList.add('hidden');
  }
  const total = game.hiders.length;
  $('result-stats').innerHTML = `
    <div class="rs-item"><b>${stats.captures} / ${total}</b>確保した隠れ側</div>
    <div class="rs-item"><b>${stats.kicks}回</b>缶キック</div>
    <div class="rs-item"><b>${stats.rescues}人</b>捕虜解放</div>
    <div class="rs-item"><b>${stats.campWarns}回</b>警備エリア警告</div>
    <div class="rs-item"><b>${alive}人</b>逃げ切った</div>
    <div class="rs-item"><b>${winner === 'hiders' ? fmtTime(timeLeft) : '0:00'}</b>のこり時間</div>`;
  $('result').classList.remove('hidden');
  $('overlays').innerHTML = '';
  overlays = null;
}

// ------------------------------------------------ inputs: keyboard + joystick + buttons
const keys = new Set();
window.addEventListener('keydown', (e) => {
  audio.unlock();
  if (e.repeat) { if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); return; }
  keys.add(e.code);
  if (!inMatch) return;
  if (e.code === 'Space') { e.preventDefault(); game.pressAction(); flashBtn($('btn-action')); }
  else if (e.code === 'KeyC') toggleCamera();
  else if (e.code === 'KeyF') { game.pressCrouch(); game.pressSearch(); flashBtn($('btn-sub')); }
  else if (e.code === 'KeyP' || e.code === 'Escape') setPaused(!paused);
  else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
window.addEventListener('keyup', (e) => { keys.delete(e.code); });
window.addEventListener('blur', () => { keys.clear(); resetJoystick(); });

function flashBtn(btn) { btn.classList.add('active'); setTimeout(() => btn.classList.remove('active'), 140); }

// ===== v3 floating joystick: touch ANYWHERE in the left half of the screen → the stick base appears under your finger =====
const joy = { active: false, id: null, x: 0, y: 0, cx: 0, cy: 0, max: 44 };
const joyZone = $('joy-zone'), joyBase = $('joy-base'), joyKnob = $('joy-knob'), joyDock = $('joy-dock');
const JOY_EXCLUDE = '#hud-top, #actions, button, #lobby, #pause, #result, #help, #rotate-hint';
function joyDockCenter() {
  const r = joyDock.getBoundingClientRect();
  const bw = joyBase.offsetWidth || 128, bh = joyBase.offsetHeight || 128;
  return { x: r.left + bw / 2, y: r.bottom - bh / 2 };
}
function placeJoy(cx, cy) {
  const bw = joyBase.offsetWidth || 128, bh = joyBase.offsetHeight || 128;
  joyBase.style.transform = `translate3d(${(cx - bw / 2).toFixed(1)}px, ${(cy - bh / 2).toFixed(1)}px, 0)`;
}
function joyMaxRadius() {
  const bw = joyBase.offsetWidth || 128;
  return Math.max(34, Math.min(52, bw * 0.4));
}
function joyDockPlace() {
  if (!joyBase) return;
  const c = joyDockCenter();
  placeJoy(c.x, c.y);
}
function joyExcluded(target) {
  if (!target || !target.closest) return false;
  return !!target.closest(JOY_EXCLUDE);
}
function joyTopExcluded(x, y) {
  const el = document.getElementById('hud-top');             // top-left status, center timer, top-right sound/pause
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4;
}
function joyStart(e) {
  if (!inMatch || paused) return;
  if (joy.active) return;                                   // one movement finger; right-hand buttons can be pressed simultaneously
  if (e.clientX >= window.innerWidth * 0.5) return;         // left half only
  if (joyExcluded(e.target) || joyTopExcluded(e.clientX, e.clientY)) return;  // status / pause / buttons keep working as buttons
  audio.unlock();
  joy.active = true; joy.id = e.pointerId;
  joy.cx = e.clientX; joy.cy = e.clientY;                   // the base appears exactly where you touched
  joy.max = joyMaxRadius();
  joy.x = 0; joy.y = 0;
  joyZone.classList.add('active');
  placeJoy(joy.cx, joy.cy);
  joyKnob.style.transform = 'translate(-50%, -50%)';
  hideJoyTip();
  e.preventDefault();
}
function joyMove(e) {
  if (!joy.active || e.pointerId !== joy.id) return;
  let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy;
  const d = Math.hypot(dx, dy);
  const max = joy.max;
  if (d > max) { dx *= max / d; dy *= max / d; }
  joy.x = dx / max; joy.y = dy / max;
  if (Math.abs(joy.x) < 0.1) joy.x = 0;
  if (Math.abs(joy.y) < 0.1) joy.y = 0;
  joyKnob.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px))`;
  e.preventDefault();
}
function resetJoystick() {
  joy.active = false; joy.id = null; joy.x = 0; joy.y = 0;
  if (joyZone) joyZone.classList.remove('active');
  if (joyKnob) joyKnob.style.transform = 'translate(-50%, -50%)';
  joyDockPlace();                                          // glide back to the resting dock (bottom-left, semi-transparent)
}
window.addEventListener('pointerdown', joyStart, { capture: true, passive: false });
window.addEventListener('pointermove', joyMove, { passive: false });
window.addEventListener('pointerup', (e) => { if (joy.active && e.pointerId === joy.id) resetJoystick(); });
window.addEventListener('pointercancel', (e) => { if (joy.active && e.pointerId === joy.id) resetJoystick(); });
let joyTipTimer = 0;
function showJoyTip() {
  const el = $('joy-tip'); if (!el) return;
  el.classList.add('hidden');
  void el.offsetWidth;
  el.classList.remove('hidden');
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(joyTipTimer);
  joyTipTimer = setTimeout(hideJoyTip, 5200);
}
function hideJoyTip() { const el = $('joy-tip'); if (el) el.classList.add('hidden'); clearTimeout(joyTipTimer); }

// buttons (pointer events for multi-touch)
function bindPress(btn, onDown, onUp) {
  btn.addEventListener('pointerdown', (e) => {
    audio.unlock(); e.preventDefault();
    try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    btn.classList.add('active'); onDown && onDown(e);
  });
  const up = (e) => { btn.classList.remove('active'); onUp && onUp(e); };
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('lostpointercapture', up);
  btn.addEventListener('contextmenu', e => e.preventDefault());
}
let dashTouches = 0;
bindPress($('btn-dash'), () => { dashTouches++; }, () => { dashTouches = Math.max(0, dashTouches - 1); });
bindPress($('btn-action'), () => { if (inMatch && !paused) game.pressAction(); });
bindPress($('btn-sub'), () => {
  if (!inMatch || paused) return;
  if (game.human && game.human.team === 'hider') game.pressCrouch(); else game.pressSearch();
});
bindPress($('btn-cam'), () => toggleCamera());
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());
canvas.addEventListener('pointerdown', () => audio.unlock());

// v3: landscape/portrait rotation — every rotation signal (resize / orientationchange / visualViewport / screen.orientation)
// re-lays out + redraws AT ONCE, then again at 80/220/480/900ms (iOS Safari settles its toolbar a beat later) and
// restarts the rAF loop if the browser paused it while rotating.
let resizePending = false;
let lastFrameAt = 0, rafRunning = false;
const ROTATE_FOLLOWUPS = [80, 220, 480, 900];
function queueResize() {
  if (resizePending) return;
  resizePending = true;
  requestAnimationFrame(() => {
    resizePending = false;
    relayoutNow();
  });
}
function relayoutNow() {
  resize();
  syncOrientationUI();
  joyDockPlace();
  redrawNow();
  if (inMatch) { try { updateHud(camT, 0.016); updateOverlays(camT); } catch (e) { /* ignore */ } }
  // watchdog: if the animation loop was suspended during rotation, restart it
  if (!rafRunning || performance.now() - lastFrameAt > 500) { rafRunning = true; lastT = performance.now(); requestAnimationFrame(frame); }
}
let rotTimers = [];
let layoutSignals = 0;
function onOrientationMaybeChanged() {
  layoutSignals++;
  const now = performance.now();
  if (now - onOrientationMaybeChanged._t < 40) return;       // dedupe (resize + orientationchange fire together)
  onOrientationMaybeChanged._t = now;
  for (const t of rotTimers) clearTimeout(t);
  rotTimers = [];
  queueResize();
  for (const ms of ROTATE_FOLLOWUPS) rotTimers.push(setTimeout(() => { relayoutNow(); }, ms));
  syncOrientationUI();
}
function redrawNow() {
  try {
    if (game.phase === 'lobby') updateCamera(0.016, camT);
    else { game.sync(0.0001, camT); updateCamera(0.016, camT); if (inMatch) { updateHud(camT, 0.016); updateOverlays(camT); } }
    renderer.render(scene, camera);
  } catch (e) { /* ignore */ }
}
window.addEventListener('resize', onOrientationMaybeChanged);
window.addEventListener('orientationchange', onOrientationMaybeChanged);
if (window.visualViewport) { window.visualViewport.addEventListener('resize', onOrientationMaybeChanged); window.visualViewport.addEventListener('scroll', queueResize); }
if (window.screen && window.screen.orientation && window.screen.orientation.addEventListener) window.screen.orientation.addEventListener('change', onOrientationMaybeChanged);
window.addEventListener('pageshow', () => { relayoutNow(); onOrientationMaybeChanged(); });
window.addEventListener('focus', queueResize);
document.addEventListener('visibilitychange', () => { if (document.hidden && inMatch && game.phase === 'hunt') setPaused(true); else if (!document.hidden) onOrientationMaybeChanged(); });

// ===== v3 landscape helpers =====
function isLandscape() { return window.innerWidth >= window.innerHeight; }
function isCoarsePhone() { return Math.min(window.innerWidth, window.innerHeight) <= 500 && Math.max(window.innerWidth, window.innerHeight) <= 1000; }
// try to lock to landscape once we are in fullscreen (Android Chrome / installed PWA); iOS Safari simply has no such API → ignore
function tryLockLandscape() {
  try {
    if (screen.orientation && typeof screen.orientation.lock === 'function' && (document.fullscreenElement || navigator.standalone)) {
      screen.orientation.lock('landscape').catch(() => {});
    }
  } catch (e) { /* ignore */ }
}
function enterLandscapeMode() {
  audio.unlock();
  const el = document.documentElement;
  try {
    if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().then(() => tryLockLandscape()).catch(() => {});
    else if (el.webkitRequestFullscreen && !document.webkitFullscreenElement) { el.webkitRequestFullscreen(); setTimeout(tryLockLandscape, 120); }
    else tryLockLandscape();
  } catch (e) { /* ignore */ }
  setTimeout(() => {
    syncOrientationUI();
    if (!isLandscape()) showToast('📱↻ スマホを横向きにしてください（横向き推奨）', '', 2200);
  }, 350);
}
function syncOrientationUI() {
  const rot = $('btn-rotate');
  if (rot) rot.style.opacity = isLandscape() ? '0.5' : '1';
  document.body.classList.toggle('is-landscape', isLandscape());
  document.body.classList.toggle('is-portrait', !isLandscape());
}

// prevent iOS Safari pinch-zoom / double-tap zoom on the game surface
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
let lastTouchEnd = 0;
document.addEventListener('touchend', (e) => { const now = Date.now(); if (now - lastTouchEnd < 320 && e.cancelable) e.preventDefault(); lastTouchEnd = now; }, { passive: false });

const lastGoodSize = { w: 844, h: 390 };
function viewportSize() {
  let w = app.clientWidth || window.innerWidth || 0, h = app.clientHeight || window.innerHeight || 0;
  if (!w || !h) { // transient 0×0 while the device rotates: fall back to screen / last known good size
    w = w || window.innerWidth || (window.screen && window.screen.width) || lastGoodSize.w;
    h = h || window.innerHeight || (window.screen && window.screen.height) || lastGoodSize.h;
  }
  if (w < 80 || h < 80) { w = lastGoodSize.w; h = lastGoodSize.h; }
  lastGoodSize.w = w; lastGoodSize.h = h;
  return { w, h };
}
function resize() {
  const { w, h } = viewportSize();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  // keep the canvas backing store in sync with the visible area on iOS Safari
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  document.documentElement.style.setProperty('--vw', w + 'px');
  document.documentElement.style.setProperty('--vh', h + 'px');
}

function combineInputs() {
  let kx = 0, ky = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) ky -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) ky += 1;
  let mx = kx + joy.x, my = ky + joy.y;
  const d = Math.hypot(mx, my); if (d > 1) { mx /= d; my /= d; }
  if (testInputOverride) { mx = testInputOverride.mx; my = testInputOverride.my; }
  game.input.mx = mx; game.input.my = my;
  game.input.sprint = (keys.has('ShiftLeft') || keys.has('ShiftRight') || dashTouches > 0 || (testInputOverride && testInputOverride.sprint)) && !paused;
  // action edge from space handled in keydown; prevent default page scroll
}
let testInputOverride = null;

// ------------------------------------------------ main loop
let lastT = performance.now();
let camT = 0;
function frame(now) {
  rafRunning = true; lastFrameAt = performance.now();
  requestAnimationFrame(frame);
  let dt = (now - lastT) / 1000; lastT = now;
  if (dt > 0.06) dt = 0.06;
  if (dt <= 0) return;
  camT += dt;
  if (inMatch) {
    if (!paused && !simFrozen) {
      combineInputs();
      if (game.phase === 'hiding' || game.phase === 'hunt') game.update(dt);
    }
    game.sync(dt, camT);
    updateCamera(dt, camT);
    updateHud(camT, dt);
    updateOverlays(camT);
  } else {
    game.sync(dt, camT);
    updateCamera(dt, camT);
  }
  renderer.render(scene, camera);
}

// ------------------------------------------------ boot
function restoreAfterContextLoss() {
  try {
    scene.traverse(o => {
      if (!o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        for (const key of ['map', 'emissiveMap', 'alphaMap']) {
          if (m[key] && m[key].image) m[key].needsUpdate = true;
        }
        m.needsUpdate = true;
      }
    });
    world.setTOD(game.settings.tod);
    applyExposure();
    if (game.phase === 'lobby') game.buildPreview();
    updateSoundBtn();
  } catch (e) { /* ignore */ }
}
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); }, false);
canvas.addEventListener('webglcontextrestored', () => { restoreAfterContextLoss(); }, false);

function boot() {
  resize();
  world.setTOD(game.settings.tod);
  applyExposure();
  refreshLobbySelection();
  game.buildPreview();
  resetJoystick();
  updateSoundBtn();
  syncOrientationUI();
  refreshLobbySelection();
  requestAnimationFrame((t) => { lastT = t; rafRunning = true; lastFrameAt = performance.now(); frame(t); });
}
boot();

// ------------------------------------------------ debug / test API
window.__kankeri.debug = {
  chars: { createKid, createOni, animateChar },
  setSettings(partial) {
    for (const k of Object.keys(partial)) applyLobbyChange(k, partial[k], false);
  },
  start(partial = {}) {
    for (const k of Object.keys(partial)) applyLobbyChange(k, partial[k], true);
    beginMatch();
  },
  step(sec, render = true) {
    const n = Math.max(1, Math.round(sec / (1 / 60)));
    for (let i = 0; i < n; i++) {
      if (game.phase === 'hiding' || game.phase === 'hunt') game.update(1 / 60);
    }
    camT += sec;
    if (render !== false) this.renderFrame();
    return game.phase;
  },
  renderFrame() {
    game.sync(1 / 60, camT);
    camState.init = false;
    updateCamera(1, camT);
    updateHud(camT, 1 / 60);
    updateOverlays(camT);
    renderer.render(scene, camera);
    return game.phase;
  },
  input(mx, my, sprint = false) { testInputOverride = { mx, my, sprint }; game.input.mx = mx; game.input.my = my; game.input.sprint = !!sprint; },
  clearInput() { testInputOverride = null; game.input.mx = 0; game.input.my = 0; game.input.sprint = false; },
  clearLocks() { for (const p of game.hiders) { p.lock = 0; p.lockById = null; p.called = false; p.calledTimer = 0; p.calledBy = null; } for (const o of game.onis) { if (o.ai) { o.ai.lockTarget = null; o.ai.lastSeen = null; } } },
  place(id, x, z, yaw) {
    const p = game.players.find(q => q.id === id) || game.players.find(q => q.team === id) || game.players[id];
    if (!p) return null;
    p.x = x; p.z = z; if (yaw !== undefined) p.yaw = yaw;
    p.vx = 0; p.vz = 0; camState.init = false;
    return { id: p.id, x: p.x, z: p.z, yaw: p.yaw };
  },
  placeHuman(x, z, yaw) { const p = game.human; p.x = x; p.z = z; if (yaw !== undefined) p.yaw = yaw; p.vx = p.vz = 0; camState.init = false; },
  placeOni(x, z, yaw, idx = 0) { const p = game.onis[idx]; if (!p) return; p.x = x; p.z = z; if (yaw !== undefined) p.yaw = yaw; p.vx = p.vz = 0; },
  placeCan(x, z, state = 'loose') { const c = game.can; c.x = x; c.z = z; c.y = 0.15; c.vx = c.vy = c.vz = 0; c.state = state; c.carrier = null; if (state === 'loose') c.restT = 0; },
  setCamp(t) { game.camp.t = t; if (t >= TUNE.camp.limit) { game.camp.active = true; } },
  setLock(hiderIdx, v) { const p = game.hiders[hiderIdx]; if (p) { p.lock = v; p.lockById = game.human && game.human.team === 'oni' ? game.human.id : (game.onis[0] && game.onis[0].id); } },
  call(hiderIdx) { const p = game.hiders[hiderIdx]; const o = game.onis[0]; if (p && o) { game.callHider(o, p); } },
  pressAction() { return game.pressAction(); },
  pressCrouch() { game.pressCrouch(); },
  pressSearch() { game.pressSearch(); },
  toggleCamera, setCamera(mode) { if (game.settings.camera !== mode) toggleCamera(); },
  setFrozen(v) { simFrozen = !!v; },
  joy() {
    const br = joyBase.getBoundingClientRect(), kr = joyKnob.getBoundingClientRect();
    return { active: joy.active, id: joy.id, x: joy.x, y: joy.y, cx: joy.cx, cy: joy.cy, max: joy.max,
      base: { x: +(br.left + br.width / 2).toFixed(1), y: +(br.top + br.height / 2).toFixed(1), w: br.width, h: br.height },
      knob: { x: +(kr.left + kr.width / 2).toFixed(1), y: +(kr.top + kr.height / 2).toFixed(1) }, activeCls: joyZone.classList.contains('active') };
  },
  relayout() { relayoutNow(); },
  layoutSignals() { return layoutSignals; },
  dashTouches() { return dashTouches; },
  rulesFor(partial) { return computeRules({ ...game.settings, ...(partial || {}) }); },
  viewport() { return { w: window.innerWidth, h: window.innerHeight, cw: canvas.width, ch: canvas.height, cssW: canvas.style.width, cssH: canvas.style.height, aspect: camera.aspect, appW: app.clientWidth, appH: app.clientHeight, landscape: isLandscape() }; },
  simMatch(settings, opts) { return game.simulate(settings || {}, opts || {}); },
  pause(v) { setPaused(!!v); },
  state() {
    const g = game;
    return {
      phase: g.phase, paused, inMatch, timeLeft: g.timeLeft, hideTimer: g.hideTimer, elapsed: g.elapsed,
      settings: { ...g.settings }, rules: { ...g.rules }, camp: { t: g.camp.t, active: g.camp.active },
      stats: { ...g.stats }, can: { state: g.can.state, x: g.can.x, y: g.can.y, z: g.can.z, carrier: g.can.carrier },
      humanId: g.human ? g.human.id : null, camYaw: g.camYaw,
      action: g.getActionState(),
      players: g.players.map(p => ({
        id: p.id, team: p.team, isHuman: p.isHuman, x: +p.x.toFixed(2), z: +p.z.toFixed(2), yaw: +p.yaw.toFixed(2),
        speed: +p.speed.toFixed(2), crouch: !!p.crouch, captured: !!p.captured, called: !!p.called, calledTimer: +(p.calledTimer || 0).toFixed(2),
        lock: +(p.lock || 0).toFixed(2), lockById: p.lockById || null, concealed: !!p.concealed, inBush: p.inBush ? p.inBush.id : null,
        boost: +(p.boost || 0).toFixed(2), grace: +(p.grace || 0).toFixed(2), searchT: +(p.searchT || 0).toFixed(2), searchCd: +(p.searchCd || 0).toFixed(2),
        visibleToHuman: g.phase === 'lobby' ? true : g.isVisibleToHuman(p), meshVisible: p.mesh.visible,
        aiMode: p.ai ? p.ai.mode : null,
      })),
    };
  },
  colliders() { return world.colliders.length; },
  setAI(v) { game.aiEnabled = !!v; },
  rippleActive() { return game.ripples.activeCount ? game.ripples.activeCount() : -1; },
  captureHider(idx, oniIdx = 0) { const h = game.hiders[idx], o = game.onis[oniIdx] || game.onis[0]; if (!h || !o) return false; h.called = true; h.calledTimer = TUNE.call.dur; h.calledBy = o.id; return game.secure(o, h); },
  setTimeLeft(t) { game.timeLeft = t; },
  cameraInfo() { return { x: camera.position.x, y: camera.position.y, z: camera.position.z, fov: camera.fov, mode: game.settings.camera, camYaw: game.camYaw }; },
  setPreviewCam(o) { previewCam = o; },
  setStampHold(v) { stampHold = !!v; },
  resolve(x, z, r = 0.4) { return game.resolveCircle(x, z, r); },
  rayBlocked(sx, sz, tx, tz) { return game.rayBlocked(sx, sz, tx, tz); },
};
