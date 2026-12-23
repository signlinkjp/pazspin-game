// Procedural ghost generator: names, palettes, body/eyes/mouth/glow/motion,
// traits and high-resolution horror sprites — all derived from a per-ghost
// seed, so the species is effectively infinite (24x24x30x24x24x30 names x
// 7 archetypes x variants x eye counts x eye styles x mouths ...).

import { mulberry32, pick, hsl2rgb, clamp } from './utils.js';

const PREFIX_JA = ['呪われた', '古びた', '夜泣きの', 'さまよう', '穢れた', '冷たい', 'はぐれ', '影の', '無名の', '咎人の', '迷える', 'とり憑いた', '怯えた', '恨みの', '眠れぬ', '彷徨う', '還らぬ', '屋根裏の', '水底の', '鏡の中の', '十三夜の', '煤けた', '病んだ', '黄昏の'];
const ATTR_JA = ['緋色の', '蒼白の', '瑠璃の', '常闇の', '霧の', '錆びた', '月光の', '腐敗した', '泣き濡れた', '無音の', '揺らめく', '硝子の', '煤けた', '血染めの', '凍てつく', '灰色の', '翡翠の', '紫紺の', '白亜の', '鈍色の', '宵闇の', '燐光の', '朽ちた', '濡れた'];
const TYPE_JA = ['泣き女', '小僧', '翁', '花嫁', '道化師', '双子', '首なし騎士', '書物喰らい', '水棲鬼', '人形遣い', '影法師', '灯喰らい', '眠り姫', '風呂場の主', '台所の祟り', '屋根裏の何か', '鏡の住人', '迷子', '帳の主', '時計守', '歌い手', '覗き魔', 'ため息', '泥棒猫', '番人', '祈祷師', '穴蔵の民', '窓辺の影', '寝息', '耳鳴り'];

const PREFIX_EN = ['Cursed', 'Ancient', 'Wailing', 'Drifting', 'Tainted', 'Cold', 'Stray', 'Shadow', 'Nameless', 'Sinful', 'Lost', 'Possessed', 'Frightened', 'Spiteful', 'Sleepless', 'Wandering', 'Unreturned', 'Loft', 'Sunken', 'Mirror', 'Thirteenth', 'Sooty', 'Ailing', 'Twilight'];
const ATTR_EN = ['Crimson', 'Pale', 'Lapis', 'Ebon', 'Misty', 'Rusted', 'Moonlit', 'Rotten', 'Tear-soaked', 'Silent', 'Flickering', 'Glass', 'Soot-black', 'Bloodstained', 'Frozen', 'Ashen', 'Emerald', 'Violet', 'Ivory', 'Lead-gray', 'Dusk', 'Phosphor', 'Decayed', 'Damp'];
const TYPE_EN = ['Weeping Woman', 'Urchin', 'Old Man', 'Bride', 'Jester', 'Twins', 'Headless Knight', 'Book-Eater', 'Water Ghoul', 'Puppeteer', 'Shadow Figure', 'Lamp-Eater', 'Sleeping Princess', 'Bathroom Master', 'Kitchen Haunt', 'Attic Thing', 'Mirror Dweller', 'Lost Child', 'Curtain Lord', 'Clock Warden', 'Singer', 'Peeping Fiend', 'Sigh', 'Thieving Cat', 'Guardian', 'Medium', 'Burrow Folk', 'Window Shade', 'Sleeper', 'Ear-Ringing'];

export const GHOST_NAME_COMBOS =
  PREFIX_JA.length * ATTR_JA.length * TYPE_JA.length * PREFIX_EN.length * ATTR_EN.length * TYPE_EN.length;

/** Archetype (系統) display labels, ja / en. */
export const BODY_LABELS = {
  wispy: { ja: '長身の女霊', en: 'Tall Woman Spirit' },
  hooded: { ja: '布被り・仮面の霊', en: 'Hooded / Masked Spirit' },
  blob: { ja: '這いずる影', en: 'Crawling Shadow' },
  cracked: { ja: '多眼の異形', en: 'Many-Eyed Aberration' },
  doll: { ja: '生首', en: 'Severed Head' },
  beast: { ja: '長指の異形', en: 'Long-Fingered Fiend' },
  orb: { ja: '煙の群霊', en: 'Smoke Swarm' },
};
export const RARITY_KEYS = ['normal', 'rare', 'mutant'];

// Seven horror archetypes (keys kept for compatibility):
//  wispy   = 長身の女霊 (長い黒髪の着物姿)
//  hooded  = 布被り / 包帯 / 能面の霊
//  blob    = 這いずる影 (低く広がる影と無数の腕)
//  cracked = 多眼の異形 (ひび割れた仮面と無数の目)
//  doll    = 生首 (顔だけが闇から覗く)
//  beast   = 痩せた長指の異形
//  orb     = 煙の群霊 (霧の中の無数の顔)
const BODY_TYPES = ['wispy', 'hooded', 'blob', 'cracked', 'doll', 'beast', 'orb'];
const MOUTHS = ['o', 'grin', 'jagged', 'stitch', 'wide', 'none'];
const EYE_COUNTS = [1, 2, 2, 2, 3, 4];
const EYE_STYLES = ['pin', 'white', 'slit', 'void', 'bulge'];
const GLOWS = ['pulse', 'flicker', 'shimmer', 'ring'];
const MOTIONS = ['bob', 'weave', 'drift', 'hover'];
const EYE_COLORS = ['#fff6c8', '#ffffff', '#d8fbff', '#ffe2a8', '#c6ffd9'];

// High-resolution sprite canvas per archetype (zero image files — Canvas 2D).
const SPRITE_DIMS = {
  wispy: [168, 252],
  hooded: [168, 252],
  blob: [192, 140],
  cracked: [176, 236],
  doll: [144, 168],
  beast: [176, 220],
  orb: [176, 220],
};

// Corpses / shrouds: desaturated horror palettes. Eye colours stay saturated
// so they cut through the night-vision tint via the emissive channel.
const PALETTES = [
  { skin: [206, 202, 186], robe: [27, 30, 37], hair: [4, 5, 9], hairHi: [70, 82, 98], rim: [168, 178, 184], mist: [110, 140, 140], eyePale: [255, 246, 218], eyeRed: [255, 36, 20] },
  { skin: [152, 176, 180], robe: [10, 18, 24], hair: [3, 5, 8], hairHi: [50, 70, 80], rim: [128, 172, 178], mist: [70, 120, 128], eyePale: [214, 250, 255], eyeRed: [255, 52, 40] },
  { skin: [170, 162, 168], robe: [14, 12, 18], hair: [5, 4, 8], hairHi: [78, 68, 86], rim: [158, 150, 168], mist: [100, 88, 124], eyePale: [255, 255, 250], eyeRed: [255, 42, 54] },
  { skin: [204, 186, 142], robe: [22, 18, 12], hair: [8, 6, 5], hairHi: [92, 76, 52], rim: [188, 172, 128], mist: [130, 110, 74], eyePale: [255, 234, 168], eyeRed: [255, 58, 26] },
  { skin: [190, 152, 150], robe: [20, 8, 10], hair: [6, 3, 4], hairHi: [82, 46, 50], rim: [172, 130, 130], mist: [118, 52, 58], eyePale: [255, 244, 232], eyeRed: [255, 22, 22] },
  { skin: [176, 188, 158], robe: [11, 15, 10], hair: [4, 5, 3], hairHi: [62, 78, 54], rim: [150, 172, 138], mist: [86, 110, 78], eyePale: [232, 255, 178], eyeRed: [255, 196, 60] },
  { skin: [174, 164, 190], robe: [12, 9, 20], hair: [4, 4, 8], hairHi: [68, 58, 92], rim: [160, 148, 186], mist: [98, 82, 130], eyePale: [242, 228, 255], eyeRed: [255, 46, 96] },
  { skin: [196, 200, 212], robe: [12, 15, 26], hair: [3, 5, 10], hairHi: [58, 70, 96], rim: [170, 182, 206], mist: [92, 108, 142], eyePale: [230, 242, 255], eyeRed: [255, 40, 58] },
];

const TRAITS = [
  { key: 'lightShy', ja: '光に弱い', en: 'Light-shy', resist: 0.75 },
  { key: 'timid', ja: '臆病', en: 'Timid', resist: 1.0, flee: true },
  { key: 'stubborn', ja: 'しつこい', en: 'Stubborn', resist: 1.35 },
  { key: 'nocturnal', ja: '夜型', en: 'Nocturnal', speed: 1.35 },
  { key: 'sluggish', ja: '重たい', en: 'Heavy', speed: 0.55 },
  { key: 'curious', ja: '好奇心旺盛', en: 'Curious', chase: 1.45 },
  { key: 'homebody', ja: '人見知り', en: 'Homebody', chase: 0 },
  { key: 'wailer', ja: '泣き声', en: 'Wailer', freq: 1.4 },
  { key: 'glutton', ja: '霊気喰らい', en: 'Aura Eater', resist: 1.15 },
  { key: 'ancient', ja: '古のもの', en: 'Ancient', resist: 1.1, speed: 0.8 },
];

function pickWeightedIndex(rng, weights) {
  let total = 0;
  for (const w of weights) total += w;
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

/** Weighted sampling without replacement. */
export function weightedSample(rng, items, weightFn, k) {
  const pool = items.slice();
  const out = [];
  for (let n = 0; n < k && pool.length; n++) {
    const weights = pool.map(weightFn);
    const idx = pickWeightedIndex(rng, weights);
    out.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return out;
}

export function generateGhosts(seed, spots, count, diff) {
  const rng = mulberry32((seed ^ 0x51ed270b) >>> 0);
  const weights = diff.depthWeights;
  const chosen = weightedSample(rng, spots, (s) => weights[Math.min(weights.length - 1, s.depth)], count);

  const ghosts = [];
  for (let i = 0; i < chosen.length; i++) {
    const spot = chosen[i];
    spot.ghostId = i;
    const gSeed = (Math.floor(rng() * 0xffffffff) ^ (i * 2654435761)) >>> 0;
    const r = mulberry32(gSeed);
    const g = {
      idx: i,
      seed: gSeed,
      uid: 'G-' + gSeed.toString(16).toUpperCase().padStart(8, '0').slice(0, 6),
      spotIdx: spot.idx,
      area: spot.area,
      floor: spot.floor,
      homeX: spot.x,
      homeY: spot.y,
      x: spot.x,
      y: spot.y,
      state: 'hidden', // hidden | emerged | captured | released
      discovered: false,
      revealedAt: 0,
      driftAngle: r() * Math.PI * 2,
      driftSpeed: 0.35 + r() * 0.5,
      driftRadius: 0.35 + r() * 0.3,
      bobPhase: r() * Math.PI * 2,
      hoverHeight: 0.06 + r() * 0.12,
      stunTimer: 0,
      aimTimer: 0,
      cooldown: 0,
      captures: 0,
      furnIdx: null,   // set when the ghost hides in a furniture piece
      rarity: 'normal',
      captureCount: 0,
    };

    // Name
    const pI = Math.floor(r() * PREFIX_JA.length);
    const aI = Math.floor(r() * ATTR_JA.length);
    const tI = Math.floor(r() * TYPE_JA.length);
    const pE = Math.floor(r() * PREFIX_EN.length);
    const aE = Math.floor(r() * ATTR_EN.length);
    const tE = Math.floor(r() * TYPE_EN.length);
    g.nameJa = `${PREFIX_JA[pI]} ${ATTR_JA[aI]} ${TYPE_JA[tI]}`;
    g.nameEn = `${PREFIX_EN[pE]} ${ATTR_EN[aE]} ${TYPE_EN[tE]}`;
    g.familyJa = TYPE_JA[tI];
    g.familyEn = TYPE_EN[tE];

    // Look
    g.hue = Math.floor(r() * 360);
    g.hue2 = (g.hue + 30 + Math.floor(r() * 50)) % 360;
    g.bodyType = pick(r, BODY_TYPES);
    g.mouth = pick(r, MOUTHS);
    g.eyeCount = pick(r, EYE_COUNTS);
    g.glow = pick(r, GLOWS);
    g.motion = pick(r, MOTIONS);
    g.eyeColor = pick(r, EYE_COLORS);
    g.height = 0.82 + r() * 0.34;
    g.voiceFreq = 90 + r() * 620;
    g.glowPhase = r() * Math.PI * 2;

    // Horror look parameters
    g.palIdx = Math.floor(r() * PALETTES.length);
    const pal = PALETTES[g.palIdx];
    g.color = pal.mist.slice();
    g.color2 = pal.skin.slice();
    g.eyeStyle = pick(r, EYE_STYLES);
    g.eyeStyle2 = pick(r, EYE_STYLES);
    g.eyeWarm = r() < 0.4;
    g.variant = Math.floor(r() * 4);
    g.headTilt = (r() - 0.5) * 0.55;
    g.hairLen = 0.55 + r() * 0.45;
    g.gazeX = (r() - 0.5) * 0.6;
    g.gazeY = (r() - 0.5) * 0.25;
    g.blinkOffset = r() * 30;
    g.blinkPeriod = 2.9 + r() * 4.6;
    g.glitchOffset = r() * 30;
    g.glitchPeriod = 5.5 + r() * 8.5;

    // Per-archetype body proportions on screen
    if (g.bodyType === 'blob') g.height *= 0.52;
    else if (g.bodyType === 'doll') g.height *= 0.74;
    else if (g.bodyType === 'orb') g.height *= 0.95;
    else if (g.bodyType === 'beast') g.height *= 0.94;

    // Traits (1-2)
    const t1 = pick(r, TRAITS);
    let t2 = pick(r, TRAITS);
    if (t2.key === t1.key) t2 = null;
    g.traits = t2 ? [t1, t2] : [t1];
    g.resist = 1;
    g.speedMul = 1;
    g.chaseMul = 1;
    g.flee = false;
    for (const t of g.traits) {
      if (t.resist) g.resist *= t.resist;
      if (t.speed) g.speedMul *= t.speed;
      if (t.chase !== undefined) g.chaseMul = t.chase;
      if (t.flee) g.flee = true;
    }
    // Rarity roll (appended last so all earlier seeded traits stay stable).
    const rarityRoll = r();
    g.rarity = rarityRoll < 0.12 ? 'mutant' : rarityRoll < 0.40 ? 'rare' : 'normal';
    g.frames = {};
    g.sprite = ensureGhostFrame(g, 'idle');
    ghosts.push(g);
  }
  return ghosts;
}

/* ----------------------------- SPRITE ART ------------------------------- */

const TAU = Math.PI * 2;

function ra(c, a) {
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
}
function shade(c, k) {
  return [clamp(c[0] * k, 0, 255), clamp(c[1] * k, 0, 255), clamp(c[2] * k, 0, 255)];
}
function mixc(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Lazily generate & cache one animation frame for a ghost. */
export function ensureGhostFrame(g, frame) {
  if (!g.frames) g.frames = {};
  let sp = g.frames[frame];
  if (!sp) {
    sp = makeGhostSprite(g, frame);
    g.frames[frame] = sp;
  }
  return sp;
}

// Scope-only cached variant: preserve every individual's face and colours,
// remove the faint mist veil, strengthen opacity and lift dark fabric detail.
// A thin cyan contour makes the silhouette readable against the spectral scene.
export function ensureScopeFrame(g, frame) {
  const base = ensureGhostFrame(g, frame);
  if (base.scopeFrame) return base.scopeFrame;
  const { w, h, data, emit } = base;
  const out = new Uint8ClampedArray(data.length);
  const alphaAt = (x, y) => x >= 0 && x < w && y >= 0 && y < h ? data[(y*w+x)*4+3] : 0;
  for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
    const i=(y*w+x)*4, a=data[i+3];
    const around=Math.max(alphaAt(x-2,y),alphaAt(x+2,y),alphaAt(x,y-2),alphaAt(x,y+2));
    if (a < 46) {
      if (around >= 120) {
        out[i]=110; out[i+1]=239; out[i+2]=246; out[i+3]=Math.min(190,around-a);
      }
      continue;
    }
    // Midtones lift; dark eyes and facial lines are still darker than skin.
    for (let c=0;c<3;c++) out[i+c]=Math.min(245, 16 + 227 * Math.pow(data[i+c]/255,0.72));
    out[i+3]=Math.min(255, (a-34)*1.55+35);
  }
  base.scopeFrame={ w,h,data:out,emit,smooth:true };
  return base.scopeFrame;
}

function eyeLayout(n, rx, ry) {
  if (n === 1) return [[0, -ry * 0.06]];
  if (n === 2) return [[-rx * 0.42, -ry * 0.08], [rx * 0.42, -ry * 0.08]];
  if (n === 3) return [[0, -ry * 0.44], [-rx * 0.44, ry * 0.04], [rx * 0.44, ry * 0.04]];
  return [[-rx * 0.42, -ry * 0.2], [rx * 0.42, -ry * 0.2], [-rx * 0.34, ry * 0.22], [rx * 0.34, ry * 0.22]];
}

/* ---- low-level drawing helpers (virtual coordinate space, 100 units wide) ---- */

function glowDot(ink, x, y, r, col, strength = 1) {
  const { c, e } = ink;
  const st = clamp(strength, 0, 1.4);
  c.save();
  c.globalCompositeOperation = 'lighter';
  const gr = c.createRadialGradient(x, y, 0, x, y, r * 4.4);
  gr.addColorStop(0, ra(mixc(col, [255, 255, 255], 0.55), Math.min(1, 0.98 * st)));
  gr.addColorStop(0.16, ra(col, Math.min(1, 0.85 * st)));
  gr.addColorStop(0.42, ra(col, 0.3 * st));
  gr.addColorStop(1, ra(col, 0));
  c.fillStyle = gr;
  c.beginPath(); c.arc(x, y, r * 4.4, 0, TAU); c.fill();
  c.fillStyle = ra(mixc(col, [255, 255, 255], 0.75), Math.min(1, st));
  c.beginPath(); c.arc(x, y, r * 0.62, 0, TAU); c.fill();
  c.restore();
  e.save();
  e.globalCompositeOperation = 'lighter';
  const eg = e.createRadialGradient(x, y, 0, x, y, r * 3.8);
  eg.addColorStop(0, `rgba(255,255,255,${Math.min(1, st)})`);
  eg.addColorStop(0.28, `rgba(255,255,255,${Math.min(1, 0.6 * st)})`);
  eg.addColorStop(1, 'rgba(255,255,255,0)');
  e.fillStyle = eg;
  e.beginPath(); e.arc(x, y, r * 3.8, 0, TAU); e.fill();
  e.restore();
}

function mistBlob(ctx, x, y, rx, ry, col, alpha) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, ra(col, alpha));
  g.addColorStop(0.5, ra(col, alpha * 0.45));
  g.addColorStop(1, ra(col, 0));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
  ctx.restore();
}

function socket(ink, x, y, rx, ry, strength = 1) {
  const c = ink.c;
  c.save();
  c.translate(x, y); c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(1,1,3,${0.97 * strength})`);
  g.addColorStop(0.5, `rgba(2,2,5,${0.92 * strength})`);
  g.addColorStop(0.82, `rgba(4,4,8,${0.42 * strength})`);
  g.addColorStop(1, 'rgba(4,4,8,0)');
  c.fillStyle = g;
  c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill();
  c.restore();
}

function tearStreak(ctx, x, y, len, w, col, alpha) {
  ctx.save();
  const g = ctx.createLinearGradient(0, y, 0, y + len);
  g.addColorStop(0, ra(col, alpha));
  g.addColorStop(0.6, ra(col, alpha * 0.75));
  g.addColorStop(1, ra(col, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x - w * 0.9, y + len * 0.6, x - w * 0.2, y + len);
  ctx.lineTo(x + w * 0.2, y + len);
  ctx.quadraticCurveTo(x + w * 0.9, y + len * 0.6, x + w, y);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function skullPath(c, rx, ry) {
  c.beginPath();
  c.moveTo(0, -ry);
  c.bezierCurveTo(rx * 0.62, -ry, rx * 1.02, -ry * 0.62, rx * 0.98, -ry * 0.12);
  c.bezierCurveTo(rx * 1.0, ry * 0.2, rx * 0.84, ry * 0.44, rx * 0.62, ry * 0.62);
  c.bezierCurveTo(rx * 0.5, ry * 0.86, rx * 0.22, ry, 0, ry);
  c.bezierCurveTo(-rx * 0.22, ry, -rx * 0.5, ry * 0.86, -rx * 0.62, ry * 0.62);
  c.bezierCurveTo(-rx * 0.84, ry * 0.44, -rx * 1.0, ry * 0.2, -rx * 0.98, -ry * 0.12);
  c.bezierCurveTo(-rx * 1.02, -ry * 0.62, -rx * 0.62, -ry, 0, -ry);
  c.closePath();
}

function rimStroke(ink, pathFn, col, alpha = 0.48, lw = 0.9, blur = 2.4) {
  const c = ink.c;
  c.save();
  c.strokeStyle = ra(col, alpha);
  c.lineWidth = lw;
  c.shadowColor = ra(col, 0.9);
  c.shadowBlur = blur * ink.S;
  pathFn();
  c.stroke();
  c.restore();
}

/* ------------------------------- FACE ----------------------------------- */

function drawOneEye(ink, spec, x, y, erx, ery, style, o = {}) {
  const c = ink.c;
  const pal = spec.pal;
  const col = o.col || spec.eyeCol;
  const gaze = o.gaze || [0, 0];
  socket(ink, x, y, erx * 1.7, ery * 1.85, 1);
  if (o.closed) {
    c.save();
    c.strokeStyle = 'rgba(3,3,6,0.95)';
    c.lineWidth = Math.max(0.8, ery * 0.26);
    c.beginPath();
    c.moveTo(x - erx, y + ery * 0.05);
    c.quadraticCurveTo(x, y + ery * 0.55, x + erx, y + ery * 0.05);
    c.stroke();
    c.strokeStyle = ra(shade(pal.skin, 0.7), 0.55);
    c.lineWidth = Math.max(0.4, ery * 0.1);
    c.beginPath();
    c.moveTo(x - erx * 0.8, y + ery * 0.18);
    c.quadraticCurveTo(x, y + ery * 0.58, x + erx * 0.8, y + ery * 0.18);
    c.stroke();
    c.restore();
    return;
  }
  if (style === 'white' || style === 'bulge') {
    const sc = style === 'bulge' ? 1.2 : 0.98;
    const ix = x + gaze[0] * erx * 0.55;
    const iy = y + gaze[1] * ery * 0.55;
    c.save();
    const g = c.createRadialGradient(x - erx * 0.2, y - ery * 0.25, 0, x, y, erx * 1.25);
    g.addColorStop(0, 'rgba(244,242,230,0.98)');
    g.addColorStop(0.7, 'rgba(204,201,188,0.95)');
    g.addColorStop(1, 'rgba(112,108,100,0.7)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(x, y, erx * sc, ery * sc * 0.95, 0, 0, TAU); c.fill();
    // bloodshot veins
    c.strokeStyle = 'rgba(128,18,18,0.55)';
    c.lineWidth = Math.max(0.22, erx * 0.065);
    for (let k = 0; k < 5; k++) {
      const a = -2.5 + k * 0.95 + (o.vseed || 0) * 0.13;
      const sx = x + Math.cos(a) * erx * 0.92 * sc;
      const sy = y + Math.sin(a) * ery * 0.88 * sc;
      c.beginPath();
      c.moveTo(sx, sy);
      c.quadraticCurveTo(x + Math.cos(a) * erx * 0.48, y + Math.sin(a) * ery * 0.4, ix + (sx - x) * 0.12, iy + (sy - y) * 0.12);
      c.stroke();
    }
    if (o.glowingIris) {
      glowDot(ink, ix, iy, Math.max(0.65, erx * 0.3), col, 0.95);
    } else {
      c.fillStyle = 'rgba(5,4,8,0.98)';
      c.beginPath(); c.arc(ix, iy, Math.max(0.8, erx * 0.3), 0, TAU); c.fill();
      c.fillStyle = ra(col, 0.95);
      c.beginPath(); c.arc(ix, iy, Math.max(0.4, erx * 0.13), 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.beginPath(); c.arc(ix - erx * 0.1, iy - ery * 0.1, Math.max(0.25, erx * 0.06), 0, TAU); c.fill();
    }
    // upper-lid shadow
    c.strokeStyle = 'rgba(4,3,7,0.82)';
    c.lineWidth = Math.max(0.45, erx * 0.13);
    c.beginPath(); c.ellipse(x, y, erx * sc, ery * sc * 0.95, 0, Math.PI * 1.04, Math.PI * 1.96); c.stroke();
    c.restore();
    return;
  }
  if (style === 'slit') {
    c.save();
    c.translate(x, y);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, ery * 1.15);
    g.addColorStop(0, ra(mixc(col, [255, 255, 255], 0.55), 0.95));
    g.addColorStop(0.5, ra(col, 0.72));
    g.addColorStop(1, ra(col, 0));
    c.fillStyle = g;
    c.beginPath(); c.ellipse(0, 0, erx * 0.3, ery * 1.05, 0, 0, TAU); c.fill();
    c.restore();
    glowDot(ink, x, y, Math.max(0.6, Math.min(erx, ery) * 0.32), col, 0.88);
    return;
  }
  if (style === 'void') {
    socket(ink, x, y, erx * 1.25, ery * 1.3, 1);
    glowDot(ink, x + erx * 0.22, y - ery * 0.12, Math.max(0.42, erx * 0.14), col, 0.55);
    return;
  }
  // 'pin' — pinpoint pupil drowning in a black socket
  socket(ink, x, y, erx * 1.35, ery * 1.45, 1);
  glowDot(ink, x + gaze[0] * erx * 0.3, y + gaze[1] * ery * 0.3, Math.max(0.62, erx * 0.27), col, 1);
}

function drawMouth(ink, spec, x, y, w, kind, o = {}) {
  const c = ink.c;
  const pal = spec.pal;
  const S = ink.S;
  const rng = mulberry32((spec.g.seed ^ 0x77aa11) >>> 0);
  const agony = !!o.agony;
  if (agony) kind = 'wide';
  c.save();
  c.translate(x, y);

  if (kind === 'o') {
    // gaping round void
    const rx = w * 0.3, ry = w * 0.48;
    const rim = c.createRadialGradient(0, 0, ry * 0.35, 0, 0, ry * 1.35);
    rim.addColorStop(0, 'rgba(0,0,0,0)');
    rim.addColorStop(0.55, 'rgba(40,4,8,0.55)');
    rim.addColorStop(1, 'rgba(20,2,4,0)');
    c.fillStyle = rim;
    c.beginPath(); c.ellipse(0, 0, rx * 1.7, ry * 1.5, 0, 0, TAU); c.fill();
    const g = c.createRadialGradient(0, ry * 0.25, 0, 0, 0, ry);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.65, 'rgba(6,2,4,0.98)');
    g.addColorStop(1, 'rgba(30,6,8,0.9)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, TAU); c.fill();
    rimStroke(ink, () => { c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, TAU); }, pal.skin, 0.35, 0.6, 1.5);
    tearStreak(c, 0, ry * 0.6, ry * 1.6, rx * 0.28, [8, 4, 6], 0.7);
  } else if (kind === 'grin') {
    // slit smile cut almost ear to ear
    const ww = w * 1.55;
    const g = c.createLinearGradient(-ww, 0, ww, 0);
    g.addColorStop(0, 'rgba(2,2,4,0.96)');
    g.addColorStop(0.5, 'rgba(16,3,6,0.98)');
    g.addColorStop(1, 'rgba(2,2,4,0.96)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(-ww, -w * 0.2);
    c.quadraticCurveTo(-ww * 0.45, w * 0.42, 0, w * 0.38);
    c.quadraticCurveTo(ww * 0.5, w * 0.42, ww, -w * 0.32);
    c.quadraticCurveTo(ww * 0.4, -w * 0.02, 0, w * 0.02);
    c.quadraticCurveTo(-ww * 0.45, -w * 0.04, -ww, -w * 0.2);
    c.closePath(); c.fill();
    // corner cuts into cheeks
    c.strokeStyle = 'rgba(4,2,4,0.85)';
    c.lineWidth = Math.max(0.5, w * 0.07);
    c.beginPath(); c.moveTo(-ww, -w * 0.2); c.quadraticCurveTo(-ww * 1.12, -w * 0.42, -ww * 1.08, -w * 0.7); c.stroke();
    c.beginPath(); c.moveTo(ww, -w * 0.32); c.quadraticCurveTo(ww * 1.1, -w * 0.55, ww * 1.12, -w * 0.82); c.stroke();
    // slivers of teeth
    c.fillStyle = 'rgba(226,220,198,0.82)';
    const teeth = Math.max(5, Math.round(ww * 0.5));
    for (let i = 0; i < teeth; i++) {
      const t = (i + 0.5) / teeth;
      const px = -ww + 2 * ww * t;
      const py = -w * 0.2 + Math.sin(t * Math.PI) * w * 0.27;
      if (rng() < 0.72) {
        const tw = (2 * ww / teeth) * 0.42;
        c.beginPath();
        c.moveTo(px - tw, py);
        c.lineTo(px + tw, py + (rng() - 0.5) * 0.6);
        c.lineTo(px + (rng() - 0.5) * 0.5, py + w * (0.1 + rng() * 0.12));
        c.closePath(); c.fill();
      }
    }
  } else if (kind === 'jagged') {
    // torn maw with uneven fangs
    const ww = w * 1.02, hh = w * 0.5;
    c.fillStyle = 'rgba(4,2,4,0.97)';
    c.beginPath();
    const pts = [];
    const n = 9;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      pts.push([-ww + 2 * ww * t, -hh * 0.55 * Math.sin(t * Math.PI) * (0.7 + 0.5 * rng())]);
    }
    for (let i = n - 1; i >= 0; i--) {
      const t = i / (n - 1);
      pts.push([-ww + 2 * ww * t, hh * 0.72 * Math.sin(t * Math.PI) * (0.7 + 0.5 * rng())]);
    }
    c.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts) c.lineTo(p[0], p[1]);
    c.closePath(); c.fill();
    // fangs from both lips
    c.fillStyle = 'rgba(222,214,190,0.86)';
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.6) / 7.4;
      const px = -ww * 0.86 + 1.72 * ww * t;
      const topY = -hh * 0.42 * Math.sin(t * Math.PI);
      if (rng() < 0.85) {
        const len = hh * (0.45 + rng() * 0.55);
        c.beginPath();
        c.moveTo(px - 0.9, topY); c.lineTo(px + 0.9, topY); c.lineTo(px + (rng() - 0.5) * 0.8, topY + len); c.closePath(); c.fill();
      }
      if (rng() < 0.7) {
        const by = hh * 0.7 * Math.sin(t * Math.PI);
        const len = hh * (0.4 + rng() * 0.5);
        c.beginPath();
        c.moveTo(px - 0.8, by); c.lineTo(px + 0.8, by); c.lineTo(px + (rng() - 0.5) * 0.8, by - len); c.closePath(); c.fill();
      }
    }
    tearStreak(c, ww * 0.2, hh * 0.5, hh * 1.3, 0.8, [90, 8, 10], 0.6);
  } else if (kind === 'stitch') {
    // lips sewn shut
    c.strokeStyle = 'rgba(70,26,30,0.8)';
    c.lineWidth = Math.max(1.1, w * 0.1);
    c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(0, w * 0.12, w, 0); c.stroke();
    c.strokeStyle = 'rgba(205,196,180,0.8)';
    c.lineWidth = Math.max(0.5, w * 0.045);
    c.beginPath(); c.moveTo(-w * 0.95, 0); c.quadraticCurveTo(0, w * 0.1, w * 0.95, 0); c.stroke();
    const n = 6;
    for (let i = 0; i < n; i++) {
      const px = -w * 0.8 + (1.6 * w * i) / (n - 1);
      const py = Math.sin(((i / (n - 1)) * 2 - 1) * 1.2) * w * 0.02;
      c.strokeStyle = 'rgba(10,8,10,0.95)';
      c.lineWidth = Math.max(0.55, w * 0.055);
      c.beginPath(); c.moveTo(px - w * 0.02, py - w * 0.26); c.lineTo(px + w * 0.04, py + w * 0.28); c.stroke();
      c.strokeStyle = 'rgba(198,190,176,0.7)';
      c.lineWidth = Math.max(0.25, w * 0.02);
      c.beginPath(); c.moveTo(px - w * 0.02, py - w * 0.26); c.lineTo(px + w * 0.04, py + w * 0.28); c.stroke();
    }
    c.fillStyle = 'rgba(110,10,12,0.7)';
    c.beginPath(); c.arc(-w * 1.02, 0, Math.max(0.5, w * 0.07), 0, TAU); c.fill();
  } else if (kind === 'wide') {
    // unhinged jaw dropping into darkness
    const ww = w * 0.62;
    const hh = w * (agony ? 1.75 : 1.3);
    const outer = c.createRadialGradient(0, hh * 0.1, ww * 0.2, 0, hh * 0.1, hh * 1.15);
    outer.addColorStop(0, 'rgba(0,0,0,1)');
    outer.addColorStop(0.55, 'rgba(14,2,5,0.98)');
    outer.addColorStop(0.85, 'rgba(58,10,12,0.88)');
    outer.addColorStop(1, 'rgba(90,22,22,0)');
    c.fillStyle = outer;
    c.beginPath();
    c.moveTo(-ww, -w * 0.1);
    c.bezierCurveTo(-ww * 1.18, hh * 0.45, -ww * 0.72, hh * 1.22, 0, hh * 1.25);
    c.bezierCurveTo(ww * 0.72, hh * 1.22, ww * 1.18, hh * 0.45, ww, -w * 0.1);
    c.quadraticCurveTo(0, w * 0.08, -ww, -w * 0.1);
    c.closePath(); c.fill();
    // upper teeth
    c.fillStyle = 'rgba(224,216,192,0.88)';
    for (let i = 0; i < 6; i++) {
      const px = -ww * 0.78 + (1.56 * ww * i) / 5;
      const len = w * (0.2 + rng() * 0.16);
      c.beginPath(); c.moveTo(px - w * 0.1, -w * 0.06); c.lineTo(px + w * 0.1, -w * 0.06); c.lineTo(px + (rng() - 0.5) * 0.6, len); c.closePath(); c.fill();
    }
    // lower teeth
    for (let i = 0; i < 5; i++) {
      const px = -ww * 0.62 + (1.24 * ww * i) / 4;
      const yb = hh * (0.98 - 0.14 * Math.abs((i / 4) * 2 - 1));
      c.beginPath(); c.moveTo(px - w * 0.09, yb); c.lineTo(px + w * 0.09, yb); c.lineTo(px + (rng() - 0.5) * 0.5, yb - w * 0.17); c.closePath(); c.fill();
    }
    // stretched jaw sides
    rimStroke(ink, () => {
      c.beginPath();
      c.moveTo(-ww, -w * 0.1);
      c.bezierCurveTo(-ww * 1.18, hh * 0.45, -ww * 0.72, hh * 1.22, 0, hh * 1.25);
      c.bezierCurveTo(ww * 0.72, hh * 1.22, ww * 1.18, hh * 0.45, ww, -w * 0.1);
    }, pal.skin, 0.5, 0.65, 1.6);
  } else {
    // 'none' — smoothed-over absence of a mouth
    c.strokeStyle = 'rgba(30,20,22,0.38)';
    c.lineWidth = Math.max(0.6, w * 0.055);
    c.beginPath(); c.moveTo(-w * 0.72, 0); c.quadraticCurveTo(0, w * 0.06, w * 0.72, 0); c.stroke();
    mistBlob(c, 0, w * 0.14, w * 0.9, w * 0.3, [0, 0, 0], 0.28);
  }
  c.restore();
}

/**
 * Draws a face (pale corpse type / porcelain mask / doll) and returns the
 * world-space eye descriptors so hair/illumination layers can reference them.
 */
function drawFace(ink, spec, f) {
  const c = ink.c;
  const pal = spec.pal;
  const S = ink.S;
  const closed = f.closed === true || spec.closed === true;
  const agony = f.agony !== undefined ? f.agony : spec.agony;
  const skin = f.skin || pal.skin;
  const rx = f.rx, ry = f.ry;
  const tilt = f.tilt || 0;
  const eyesOut = [];

  c.save();
  c.translate(f.cx, f.cy);
  c.rotate(tilt);

  // --- head base ---
  if (f.style === 'mask') {
    c.save();
    c.shadowColor = ra(pal.rim, 0.6);
    c.shadowBlur = 3 * S;
    const g = c.createLinearGradient(0, -ry, 0, ry);
    g.addColorStop(0, ra(mixc(skin, [255, 255, 255], 0.2), 0.98));
    g.addColorStop(0.55, ra(skin, 0.97));
    g.addColorStop(1, ra(shade(skin, 0.6), 0.95));
    c.fillStyle = g;
    skullPath(c, rx, ry);
    c.fill();
    c.restore();
    // cracks across porcelain
    c.save();
    c.strokeStyle = 'rgba(18,14,18,0.8)';
    c.lineWidth = Math.max(0.45, rx * 0.035);
    const cr = mulberry32((spec.g.seed ^ 0x3c3c) >>> 0);
    for (let k = 0; k < 4; k++) {
      let px = (cr() - 0.5) * rx * 1.2, py = -ry * (0.6 + cr() * 0.35);
      c.beginPath(); c.moveTo(px, py);
      for (let s = 0; s < 5; s++) {
        px += (cr() - 0.5) * rx * 0.42;
        py += ry * 0.28;
        c.lineTo(px, py);
      }
      c.stroke();
    }
    c.restore();
  } else {
    const g = c.createRadialGradient(-rx * 0.18, -ry * 0.28, rx * 0.12, 0, 0, ry * 1.28);
    g.addColorStop(0, ra(mixc(skin, [255, 255, 248], 0.22), 0.97));
    g.addColorStop(0.52, ra(skin, 0.95));
    g.addColorStop(0.85, ra(shade(skin, 0.62), 0.9));
    g.addColorStop(1, ra(shade(skin, 0.36), 0));
    c.fillStyle = g;
    skullPath(c, rx, ry);
    c.fill();
  }
  // rim light on the head
  rimStroke(ink, () => skullPath(c, rx, ry), pal.rim, 0.42, 0.8, 2.2);

  // hollow cheeks / brow shadow
  mistBlob(c, -rx * 0.55, ry * 0.3, rx * 0.42, ry * 0.42, [0, 0, 0], 0.36);
  mistBlob(c, rx * 0.55, ry * 0.3, rx * 0.42, ry * 0.42, [0, 0, 0], 0.36);
  mistBlob(c, 0, -ry * 0.42, rx * 0.9, ry * 0.35, [0, 0, 0], 0.34);
  if (f.style !== 'mask') mistBlob(c, 0, ry * 0.92, rx * 0.5, ry * 0.18, [0, 0, 0], 0.35);

  // brow ridge crease (uncanny sternness)
  if (f.brow !== false) {
    c.strokeStyle = 'rgba(8,6,10,0.55)';
    c.lineWidth = Math.max(0.6, rx * 0.06);
    c.beginPath();
    c.moveTo(-rx * 0.7, -ry * 0.34);
    c.quadraticCurveTo(0, -ry * 0.2, rx * 0.7, -ry * 0.36);
    c.stroke();
  }

  // --- eyes ---
  const layout = eyeLayout(f.eyeCount ?? spec.g.eyeCount, rx, ry);
  const styles = [spec.g.eyeStyle, spec.g.eyeStyle2, spec.g.eyeStyle, spec.g.eyeStyle2];
  const erBase = Math.min(rx, ry) * (f.eyeScale || 0.23);
  const gaze = [spec.g.gazeX || 0, spec.g.gazeY || 0];
  for (let i = 0; i < layout.length; i++) {
    const ex = layout[i][0] * (f.eyeSpread || 1);
    const ey = layout[i][1];
    let erx = erBase, ery = erBase * 1.08;
    // intentional asymmetry: one eye slightly larger / skewed
    if (layout.length >= 2) {
      if (i === 0) { erx *= 1 + (spec.asym || 0) * 0.28; ery *= 1 + (spec.asym || 0) * 0.2; }
      if (i === 1) { erx *= 1 - (spec.asym || 0) * 0.22; ery *= 1 - (spec.asym || 0) * 0.18; }
      if (i === 1) erx *= f.rightEyeScale || 1;
      if (i >= 2) { erx *= 0.66; ery *= 0.66; }
    }
    const style = (f.eyeStyles && f.eyeStyles[i]) || styles[i % styles.length];
    const col = f.eyeCols && f.eyeCols[i] ? f.eyeCols[i] : spec.eyeCol;
    const open = !closed;
    drawOneEye(ink, spec, ex, ey, erx, ery, style, {
      closed, col, gaze, glowingIris: spec.g.eyeWarm || style === 'bulge', vseed: i + spec.g.idx,
    });
    // dark tear-trails from the socket
    if (open && eyeCountTrail(i, spec)) {
      tearStreak(c, ex + erx * 0.1, ey + ery * 0.6, ry * (0.42 + 0.2 * ((i * 37 % 5) / 5)), erx * 0.34, [4, 3, 6], 0.72);
    }
    eyesOut.push({ x: f.cx + Math.cos(tilt) * ex - Math.sin(tilt) * ey, y: f.cy + Math.sin(tilt) * ex + Math.cos(tilt) * ey, r: erx, style });
  }
  // extra anomalous eyes for multi-eyed aberrations
  const extra = f.extraEyes || 0;
  for (let i = 0; i < extra; i++) {
    const a = (i / Math.max(1, extra)) * TAU + 0.7 + (spec.g.idx % 7) * 0.23;
    const ex = Math.cos(a) * rx * (0.62 + 0.12 * (i % 3));
    const ey = Math.sin(a) * ry * (0.55 + 0.1 * (i % 2)) + ry * 0.05;
    const er = erBase * (0.5 + 0.28 * ((i * 53 % 7) / 7));
    const style = i % 2 ? 'void' : (spec.g.eyeWarm ? 'pin' : 'white');
    drawOneEye(ink, spec, ex, ey, er, er * 1.05, style, { closed, col: spec.eyeCol, gaze: [0.1, 0.1], vseed: i + 9 });
    eyesOut.push({ x: f.cx + Math.cos(tilt) * ex - Math.sin(tilt) * ey, y: f.cy + Math.sin(tilt) * ex + Math.cos(tilt) * ey, r: er, style });
  }

  // --- nose (two pinched nostrils) ---
  if (f.nose !== false) {
    c.fillStyle = 'rgba(8,5,8,0.62)';
    c.beginPath(); c.ellipse(-rx * 0.1, ry * 0.27, rx * 0.055, ry * 0.04, 0.2, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(rx * 0.1, ry * 0.27, rx * 0.055, ry * 0.04, -0.2, 0, TAU); c.fill();
    mistBlob(c, 0, ry * 0.3, rx * 0.16, ry * 0.2, [0, 0, 0], 0.22);
  }

  // --- mouth ---
  if (f.mouth !== false) {
    const my = ry * (f.mouthY !== undefined ? f.mouthY : 0.62);
    drawMouth(ink, spec, 0, my, rx * (f.mouthScale || 0.72), f.mouth || spec.g.mouth, { agony });
  }
  c.restore();

  // convert eye descriptors from translated/rotated local space
  return eyesOut;
}

function eyeCountTrail(i, spec) {
  return (i + spec.g.idx) % 3 !== 0;
}

/* ------------------------------ HAIR ------------------------------------- */

function drawHair(ink, spec, o) {
  const c = ink.c;
  const pal = spec.pal;
  const rng = mulberry32((o.seed >>> 0) || 0x1234567);
  for (let i = 0; i < o.count; i++) {
    const t = rng();
    const ang = Math.PI + Math.PI * t;
    const sx = o.cx + Math.cos(ang) * o.rx * (0.92 + 0.1 * rng());
    const sy = o.cy + Math.sin(ang) * o.ry * 0.95;
    const len = o.len * (0.55 + 0.62 * rng());
    const sway = (rng() - 0.5) * o.spread;
    const ex = sx + sway * 0.55;
    const ey = sy + len;
    const c1x = sx + sway * 0.2 + (rng() - 0.5) * o.spread * 0.3;
    const c1y = sy + len * 0.34;
    const c2x = ex - sway * 0.12 + (rng() - 0.5) * o.spread * 0.18;
    const c2y = sy + len * 0.7;
    const w = (o.thick || 1.1) * (0.5 + 0.95 * rng());
    c.strokeStyle = ra(pal.hair, 0.45 + 0.5 * rng());
    c.lineWidth = w;
    c.beginPath(); c.moveTo(sx, sy); c.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey); c.stroke();
    if (rng() < 0.62) {
      c.strokeStyle = ra(pal.hairHi, 0.24 + 0.3 * rng());
      c.lineWidth = w * 0.42;
      c.beginPath(); c.moveTo(sx, sy); c.bezierCurveTo(c1x + 0.5, c1y, c2x + 0.4, c2y, ex, ey); c.stroke();
    }
  }
}

/* ------------------------------ HANDS ------------------------------------ */

function drawHand(ink, x, y, ang, len, pal, alpha = 0.95, fingers = 4) {
  const c = ink.c;
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  const skin = pal.skin;
  c.fillStyle = ra(shade(skin, 0.62), 0.92 * alpha);
  c.beginPath(); c.ellipse(0, 0, len * 0.2, len * 0.15, 0, 0, TAU); c.fill();
  for (let i = 0; i < fingers; i++) {
    const t = fingers === 1 ? 0.5 : i / (fingers - 1);
    const a = (t - 0.5) * 1.05;
    const fl = len * (0.72 + 0.4 * Math.sin(t * Math.PI));
    const k1x = Math.cos(a) * fl * 0.56, k1y = Math.sin(a) * fl * 0.56;
    const k2x = k1x + Math.cos(a * 1.55) * fl * 0.5, k2y = k1y + Math.sin(a * 1.55) * fl * 0.5;
    c.strokeStyle = 'rgba(3,3,6,0.85)';
    c.lineWidth = Math.max(1.2, len * 0.14);
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(k1x, k1y, k2x, k2y); c.stroke();
    c.strokeStyle = ra(skin, 0.9 * alpha);
    c.lineWidth = Math.max(0.6, len * 0.07);
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(k1x, k1y, k2x, k2y); c.stroke();
    c.fillStyle = 'rgba(8,6,10,0.92)';
    c.beginPath(); c.arc(k2x, k2y, Math.max(0.52, len * 0.065), 0, TAU); c.fill();
  }
  c.restore();
}

/* --------------------------- ARCHETYPES ---------------------------------- */

function drawWispy(ink, spec) {
  const c = ink.c, pal = spec.pal, g = spec.g;
  const rng = spec.rng;
  const VH = spec.VH;
  const variant = g.variant % 2;
  const cx = 50 + (rng() - 0.5) * 4;
  const headY = 30 + (rng() - 0.5) * 2.5;
  const hrx = 16.6, hry = 21.2;
  const tilt = g.headTilt * 0.55;

  // back hair curtain
  drawHair(ink, spec, { seed: g.seed ^ 0x1a2b, count: 46, cx, cy: headY - 1, rx: hrx * 1.12, ry: hry * 1.02, len: VH * 0.72 * (0.7 + 0.5 * g.hairLen), spread: 18, thick: 1.35 });

  const topY = headY + hry * 0.5;
  const bodyPath = () => {
    c.beginPath();
    c.moveTo(cx - 5.6, topY - 2);
    c.bezierCurveTo(cx - 17, topY + 5, cx - 25, topY + 12, cx - 27.5, topY + 34);
    c.bezierCurveTo(cx - 32, topY + 52, cx - 23, topY + 66, cx - 30, topY + 93);
    c.lineTo(cx - 35, topY + 104);
    c.bezierCurveTo(cx - 24, topY + 99, cx - 17, topY + 106, cx - 10, topY + 96);
    c.lineTo(cx - 5, topY + 112);
    c.lineTo(cx + 1, topY + 97);
    c.lineTo(cx + 6, topY + 109);
    c.lineTo(cx + 12, topY + 95);
    c.bezierCurveTo(cx + 19, topY + 103, cx + 27, topY + 98, cx + 33, topY + 102);
    c.bezierCurveTo(cx + 27, topY + 70, cx + 32, topY + 52, cx + 27.5, topY + 34);
    c.bezierCurveTo(cx + 25, topY + 12, cx + 17, topY + 5, cx + 5.6, topY - 2);
    c.closePath();
  };
  bodyPath();
  const robeTop = mixc(pal.robe, pal.skin, 0.3);
  const bg = c.createLinearGradient(0, topY, 0, topY + 110);
  bg.addColorStop(0, ra(robeTop, 0.96));
  bg.addColorStop(0.3, ra(pal.robe, 0.94));
  bg.addColorStop(0.78, ra(shade(pal.robe, 0.55), 0.86));
  bg.addColorStop(1, ra(shade(pal.robe, 0.35), 0.25));
  c.fillStyle = bg;
  c.fill();
  rimStroke(ink, bodyPath, pal.rim, 0.5, 1.0, 2.6);

  // cloth folds + collar
  c.strokeStyle = 'rgba(0,0,0,0.4)';
  c.lineWidth = 1.1;
  for (const [ox, bend] of [[-12, 4], [-2, 2], [10, -4]]) {
    c.beginPath(); c.moveTo(cx + ox * 0.4, topY + 14); c.quadraticCurveTo(cx + ox + bend, topY + 54, cx + ox * 1.08, topY + 86); c.stroke();
  }
  c.strokeStyle = ra(mixc(pal.robe, pal.skin, 0.45), 0.5);
  c.lineWidth = 1.0;
  c.beginPath(); c.moveTo(cx - 5, topY); c.lineTo(cx + 1, topY + 17); c.lineTo(cx + 5, topY); c.stroke();
  // grime / old blood
  mistBlob(c, cx + (rng() - 0.5) * 10, topY + 46 + rng() * 20, 8, 13, [58, 8, 10], 0.25);

  // neck
  c.fillStyle = ra(shade(pal.skin, 0.5), 0.92);
  c.fillRect(cx - 3.2, topY - 7, 6.4, 10);

  // dangling hands
  if (variant === 1) {
    drawHand(ink, cx - 29, topY + 56, Math.PI * 0.56, 13.5, pal, 0.92, 4);
    drawHand(ink, cx + 28.5, topY + 46, Math.PI * 0.45, 13, pal, 0.82, 4);
  }

  // face (drawn before front hair)
  const eyeInfo = drawFace(ink, spec, { cx, cy: headY, rx: hrx, ry: hry, tilt, skin: pal.skin, style: 'pale', mouthScale: 0.8 });

  // long side locks falling over the shoulders and down the robe
  for (const side of [-1, 1]) {
    const locks = 9;
    for (let i = 0; i < locks; i++) {
      const sx = cx + side * (hrx * 0.55 + rng() * hrx * 0.55);
      const sy = headY - hry * 0.35 + rng() * hry * 0.45;
      const ex = cx + side * (hrx * 0.75 + rng() * hrx * 0.9 + (rng() - 0.5) * 8);
      const ey = topY + (14 + rng() * 56) * (0.55 + 0.65 * g.hairLen);
      c.strokeStyle = ra(pal.hair, 0.6 + 0.38 * rng());
      c.lineWidth = 1.0 + rng() * 1.3;
      c.beginPath(); c.moveTo(sx, sy);
      c.bezierCurveTo(sx + side * 4, sy + 16, ex + side * 4, ey - 22, ex, ey);
      c.stroke();
      if (rng() < 0.55) {
        c.strokeStyle = ra(pal.hairHi, 0.26 + 0.3 * rng());
        c.lineWidth = 0.5 + rng() * 0.4;
        c.beginPath(); c.moveTo(sx, sy);
        c.bezierCurveTo(sx + side * 4.6, sy + 16, ex + side * 4.6, ey - 22, ex, ey);
        c.stroke();
      }
    }
  }

  // front hair
  if (variant === 0) {
    // heavy curtain: one side of the face swallowed by hair, one eye peeking
    const side = (g.idx % 2 === 0) ? 1 : -1;
    c.save();
    c.globalAlpha = 0.94;
    c.fillStyle = ra(pal.hair, 0.96);
    c.beginPath();
    c.moveTo(cx + side * hrx * 1.02 + (side < 0 ? -hrx * 1.4 : 0), headY - hry * 1.02);
    c.lineTo(cx + side * hrx * 1.05, headY - hry * 1.05);
    c.bezierCurveTo(cx + side * hrx * 0.25, headY - hry * 0.55, cx + side * hrx * 0.12, headY + hry * 0.25, cx + side * hrx * 0.6, headY + hry * 1.08);
    c.bezierCurveTo(cx + side * hrx * 0.9, headY + hry * 1.5, cx + side * hrx * 1.3, headY + hry * 1.1, cx + side * hrx * 1.55, headY + hry * 1.28);
    c.lineTo(cx + side * hrx * 1.55, headY - hry * 1.05);
    c.closePath(); c.fill();
    c.restore();
    drawHair(ink, spec, { seed: g.seed ^ 0x2c3d, count: 22, cx, cy: headY - 2, rx: hrx * 0.96, ry: hry * 0.96, len: hry * 2.3, spread: 5, thick: 1.1 });
    // re-light the visible eye peeking through the strands
    const vis = eyeInfo.find((e) => Math.sign(e.x - cx) === -side) || eyeInfo[0];
    if (vis) glowDot(ink, vis.x, vis.y, Math.max(0.7, vis.r * 0.5), spec.eyeCol, 0.9);
  } else {
    drawHair(ink, spec, { seed: g.seed ^ 0x2c3d, count: 7, cx, cy: headY - 2, rx: hrx * 1.02, ry: hry * 1.0, len: hry * 2.2, spread: 13, thick: 0.95 });
    // the face emerges clearly from between the locks — eyes shine through
    for (const e of eyeInfo) glowDot(ink, e.x, e.y, Math.max(0.7, e.r * 0.42), spec.eyeCol, 0.75);
  }
  // stray strands across the face
  drawHair(ink, spec, { seed: g.seed ^ 0x5e6f, count: variant === 0 ? 7 : 3, cx, cy: headY - 3, rx: hrx * 0.7, ry: hry * 0.9, len: hry * 1.9, spread: 8, thick: 0.55 });
}

function drawHooded(ink, spec) {
  const c = ink.c, pal = spec.pal, g = spec.g;
  const rng = spec.rng;
  const VH = spec.VH;
  const variant = g.variant % 3;
  const cx = 50 + (rng() - 0.5) * 4;
  const headY = 31;
  const tilt = g.headTilt * 0.5;

  if (variant === 0) {
    // --- tattered shroud / hood ---
    const cloak = () => {
      c.beginPath();
      c.moveTo(cx, 1);
      c.bezierCurveTo(cx + 15, 4, cx + 23, 16, cx + 22.5, 30);
      c.bezierCurveTo(cx + 30, 42, cx + 33, 58, cx + 31, 80);
      c.bezierCurveTo(cx + 36, 94, cx + 27, 102, cx + 34, 114);
      c.lineTo(cx + 23, 110); c.lineTo(cx + 14, 121); c.lineTo(cx + 6, 109);
      c.lineTo(cx - 2, 123); c.lineTo(cx - 9, 108); c.lineTo(cx - 19, 117);
      c.lineTo(cx - 27, 106); c.lineTo(cx - 35, 112);
      c.bezierCurveTo(cx - 28, 100, cx - 35, 90, cx - 31, 78);
      c.bezierCurveTo(cx - 34, 58, cx - 30, 42, cx - 22.5, 30);
      c.bezierCurveTo(cx - 23, 16, cx - 15, 4, cx, 1);
      c.closePath();
    };
    cloak();
    const bg = c.createLinearGradient(0, 4, 0, VH);
    bg.addColorStop(0, ra(mixc(pal.robe, pal.skin, 0.22), 0.97));
    bg.addColorStop(0.4, ra(pal.robe, 0.95));
    bg.addColorStop(0.85, ra(shade(pal.robe, 0.5), 0.85));
    bg.addColorStop(1, ra(shade(pal.robe, 0.3), 0.2));
    c.fillStyle = bg; c.fill();
    rimStroke(ink, cloak, pal.rim, 0.55, 1.05, 2.8);
    // hood folds
    c.strokeStyle = 'rgba(0,0,0,0.42)'; c.lineWidth = 1.2;
    for (const [x0, y0, x1, y1, x2, y2] of [[cx - 12, 22, cx - 20, 60, cx - 22, 96], [cx + 12, 22, cx + 20, 60, cx + 21, 94], [cx - 4, 44, cx - 7, 70, cx - 5, 98], [cx + 5, 44, cx + 7, 70, cx + 6, 96]]) {
      c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x1, y1, x2, y2); c.stroke();
    }
    // hood opening — a black chasm
    c.save();
    c.fillStyle = 'rgba(1,1,3,0.97)';
    c.beginPath(); c.ellipse(cx, headY + 1, 16, 19.5, 0, 0, TAU); c.fill();
    const hg = c.createRadialGradient(cx, headY + 6, 1, cx, headY + 2, 24);
    hg.addColorStop(0, ra(shade(pal.robe, 2.2), 0.5)); hg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = hg; c.beginPath(); c.ellipse(cx, headY + 1, 17, 20.5, 0, 0, TAU); c.fill();
    c.restore();
    rimStroke(ink, () => { c.beginPath(); c.ellipse(cx, headY + 1, 16, 19.5, 0, 0, TAU); }, pal.rim, 0.42, 0.85, 2.2);
    // face inside the dark: pale lower half + eyes
    drawFace(ink, spec, { cx, cy: headY + 4, rx: 13, ry: 16.5, tilt, skin: shade(pal.skin, 0.72), style: 'pale', mouthScale: 0.62, eyeScale: 0.26 });
  } else if (variant === 1) {
    // --- bandage-wrapped figure ---
    const figure = () => {
      c.beginPath();
      c.moveTo(cx - 6, 12);
      c.bezierCurveTo(cx + 6, 12, cx + 11, 22, cx + 10, 33);
      c.bezierCurveTo(cx + 22, 42, cx + 25, 62, cx + 22, 84);
      c.bezierCurveTo(cx + 25, 96, cx + 18, 106, cx + 21, 118);
      c.lineTo(cx + 8, 112); c.lineTo(cx - 1, 122); c.lineTo(cx - 10, 110); c.lineTo(cx - 23, 116);
      c.bezierCurveTo(cx - 21, 98, cx - 26, 84, cx - 23, 62);
      c.bezierCurveTo(cx - 25, 44, cx - 14, 38, cx - 11, 31);
      c.bezierCurveTo(cx - 12, 22, cx - 8, 12, cx - 6, 12);
      c.closePath();
    };
    figure();
    const bg = c.createLinearGradient(0, 10, 0, VH);
    bg.addColorStop(0, ra(shade(pal.skin, 0.7), 0.96));
    bg.addColorStop(0.5, ra(shade(pal.skin, 0.42), 0.94));
    bg.addColorStop(1, ra(shade(pal.skin, 0.22), 0.5));
    c.fillStyle = bg; c.fill();
    // overlapping bandage strips
    const st = mulberry32((g.seed ^ 0x55aa) >>> 0);
    c.save();
    c.beginPath();
    c.moveTo(cx - 6, 12);
    c.bezierCurveTo(cx + 6, 12, cx + 11, 22, cx + 10, 33);
    c.bezierCurveTo(cx + 22, 42, cx + 25, 62, cx + 22, 84);
    c.bezierCurveTo(cx + 25, 96, cx + 18, 106, cx + 21, 118);
    c.lineTo(cx + 8, 112); c.lineTo(cx - 1, 122); c.lineTo(cx - 10, 110); c.lineTo(cx - 23, 116);
    c.bezierCurveTo(cx - 21, 98, cx - 26, 84, cx - 23, 62);
    c.bezierCurveTo(cx - 25, 44, cx - 14, 38, cx - 11, 31);
    c.bezierCurveTo(cx - 12, 22, cx - 8, 12, cx - 6, 12);
    c.closePath();
    c.clip();
    for (let y = 14; y < 122; y += 5 + st() * 3.5) {
      c.save();
      c.translate(cx + (st() - 0.5) * 12, y);
      c.rotate((st() - 0.5) * 0.5);
      c.fillStyle = ra(shade(pal.skin, 0.55 + st() * 0.45), 0.5 + st() * 0.35);
      c.fillRect(-30, -2.2, 60, 3.6 + st() * 1.6);
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.fillRect(-30, 1.6, 60, 0.8);
      c.restore();
    }
    // seeped blood stains
    mistBlob(c, cx + 5, 66, 7, 14, [84, 8, 10], 0.42);
    mistBlob(c, cx - 6, 92, 6, 12, [70, 6, 8], 0.35);
    c.restore();
    rimStroke(ink, figure, pal.rim, 0.35, 0.9, 2.2);
    // head: wrapped globe with one dark eye gap
    c.save();
    const hg2 = c.createRadialGradient(cx - 5, 21, 1, cx, 27, 24);
    hg2.addColorStop(0, ra(shade(pal.skin, 0.92), 0.98));
    hg2.addColorStop(0.7, ra(shade(pal.skin, 0.5), 0.95));
    hg2.addColorStop(1, ra(shade(pal.skin, 0.25), 0.4));
    c.fillStyle = hg2;
    c.beginPath(); c.ellipse(cx, 27, 15.5, 19, 0, 0, TAU); c.fill();
    for (let i = 0; i < 10; i++) {
      const yy = 11 + i * 3.6;
      c.save(); c.translate(cx, yy); c.rotate((st() - 0.5) * 0.55);
      c.fillStyle = ra(shade(pal.skin, 0.6 + st() * 0.4), 0.55 + st() * 0.3);
      c.fillRect(-17, -1.5, 34, 3.0);
      c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(-17, 1.3, 34, 0.75);
      c.restore();
    }
    // dark eye slit exposing the eye underneath
    c.fillStyle = 'rgba(2,2,4,0.95)';
    c.beginPath(); c.ellipse(cx + 1, 28.5, 10.4, 4.4, -0.14, 0, TAU); c.fill();
    c.restore();
    rimStroke(ink, () => { c.beginPath(); c.ellipse(cx, 27, 15.5, 19, 0, 0, TAU); }, pal.rim, 0.42, 0.85, 2.2);
    const ecol = spec.eyeCol;
    drawOneEye(ink, spec, cx - 3.4, 28.4, 3.1, 3.4, g.eyeStyle === 'void' ? 'pin' : g.eyeStyle, { col: ecol, gaze: [g.gazeX, g.gazeY], glowingIris: g.eyeWarm });
    drawOneEye(ink, spec, cx + 5.6, 28.0, 2.8, 3.0, g.eyeStyle2, { col: ecol, gaze: [g.gazeX, g.gazeY], glowingIris: g.eyeWarm });
    // torn mouth gap in bandage
    c.save();
    c.fillStyle = 'rgba(4,2,4,0.92)';
    c.beginPath(); c.ellipse(cx, 39.5, 5.2, 2.8, 0.08, 0, TAU); c.fill();
    c.restore();
    drawMouth(ink, spec, cx, 39.5, 7.0, g.mouth === 'none' ? 'stitch' : g.mouth, {});
  } else {
    // --- hooded figure with a cracked noh mask ---
    drawHoodedBody(ink, spec, cx, 3, pal);
    drawFace(ink, spec, { cx, cy: headY + 1, rx: 15, ry: 19, tilt, skin: mixc(pal.skin, [255, 255, 250], 0.3), style: 'mask', mouthScale: 0.55, eyeScale: 0.22,
      eyeStyles: g.idx % 2 ? ['slit', 'slit', 'void', 'void'] : ['void', 'void', 'slit', 'void'] });
    // mask chin string / shadow
    c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 0.8;
    c.beginPath(); c.moveTo(cx - 15, headY + 5); c.quadraticCurveTo(cx - 22, headY + 14, cx - 17, headY + 24); c.stroke();
    c.beginPath(); c.moveTo(cx + 15, headY + 5); c.quadraticCurveTo(cx + 22, headY + 14, cx + 17, headY + 24); c.stroke();
  }
}

function drawHoodedBody(ink, spec, cx, top, pal) {
  const c = ink.c;
  const cloak = () => {
    c.beginPath();
    c.moveTo(cx, top);
    c.bezierCurveTo(cx + 15, top + 3, cx + 23, top + 15, cx + 22.5, top + 28);
    c.bezierCurveTo(cx + 30, top + 39, cx + 33, top + 55, cx + 31, top + 77);
    c.bezierCurveTo(cx + 35, top + 90, cx + 26, top + 99, cx + 33, top + 112);
    c.lineTo(cx + 22, top + 107); c.lineTo(cx + 13, top + 118); c.lineTo(cx + 5, top + 106);
    c.lineTo(cx - 3, top + 120); c.lineTo(cx - 10, top + 105); c.lineTo(cx - 20, top + 114);
    c.lineTo(cx - 27, top + 103); c.lineTo(cx - 34, top + 110);
    c.bezierCurveTo(cx - 27, top + 98, cx - 34, top + 88, cx - 30, top + 76);
    c.bezierCurveTo(cx - 33, top + 55, cx - 29, top + 39, cx - 22.5, top + 28);
    c.bezierCurveTo(cx - 23, top + 15, cx - 15, top + 3, cx, top);
    c.closePath();
  };
  cloak();
  const bg = c.createLinearGradient(0, top, 0, top + 118);
  bg.addColorStop(0, ra(mixc(pal.robe, pal.skin, 0.2), 0.97));
  bg.addColorStop(0.4, ra(pal.robe, 0.95));
  bg.addColorStop(0.85, ra(shade(pal.robe, 0.5), 0.85));
  bg.addColorStop(1, ra(shade(pal.robe, 0.3), 0.2));
  c.fillStyle = bg; c.fill();
  rimStroke(ink, cloak, pal.rim, 0.55, 1.05, 2.8);
  // dark hood rim around the mask
  c.fillStyle = 'rgba(1,1,3,0.95)';
  c.beginPath(); c.ellipse(cx, top + 29, 18.5, 22.5, 0, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.42)'; c.lineWidth = 1.2;
  for (const [x0, y0, x1, y1, x2, y2] of [[cx - 13, top + 20, cx - 21, top + 58, cx - 23, top + 94], [cx + 13, top + 20, cx + 21, top + 58, cx + 22, top + 92]]) {
    c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x1, y1, x2, y2); c.stroke();
  }
}

function drawBlob(ink, spec) {
  const c = ink.c, pal = spec.pal, g = spec.g;
  const rng = spec.rng;
  const variant = g.variant % 2;
  const VH = spec.VH;   // ~72.7
  const cx = 50 + (rng() - 0.5) * 4;

  // wide crawling shadow mass
  c.beginPath();
  {
    c.moveTo(6, VH - 4);
    c.bezierCurveTo(12, VH * 0.45, 24, VH * 0.36, cx - 12, VH * 0.3);
    c.bezierCurveTo(cx - 4, VH * 0.1, cx + 10, VH * 0.14, cx + 16, VH * 0.32);
    c.bezierCurveTo(cx + 30, VH * 0.34, 88, VH * 0.5, 95, VH - 4);
    c.bezierCurveTo(78, VH - 1, 60, VH - 5, 44, VH - 1);
    c.bezierCurveTo(30, VH - 5, 16, VH - 1, 6, VH - 4);
    c.closePath();
  }
  const bg = c.createLinearGradient(0, VH * 0.15, 0, VH);
  bg.addColorStop(0, ra(mixc(pal.robe, [0, 0, 0], 0.35), 0.97));
  bg.addColorStop(0.5, ra(shade(pal.robe, 0.5), 0.96));
  bg.addColorStop(1, ra([2, 2, 4], 0.9));
  c.fillStyle = bg; c.fill();
  rimStroke(ink, () => {
    c.beginPath();
    c.moveTo(6, VH - 4);
    c.bezierCurveTo(12, VH * 0.45, 24, VH * 0.36, cx - 12, VH * 0.3);
    c.bezierCurveTo(cx - 4, VH * 0.1, cx + 10, VH * 0.14, cx + 16, VH * 0.32);
    c.bezierCurveTo(cx + 30, VH * 0.34, 88, VH * 0.5, 95, VH - 4);
  }, pal.rim, 0.5, 1.0, 2.6);

  // spidery limbs / grasping arms
  const arms = 6 + (g.idx % 3);
  for (let i = 0; i < arms; i++) {
    const t = i / (arms - 1);
    const bx = 14 + t * 72;
    const dir = t < 0.5 ? -1 : 1;
    const a0 = -Math.PI * (0.55 + 0.5 * (i % 3) / 2) * (1 - t) - Math.PI * 0.35 * t;
    const len = VH * (0.45 + 0.3 * rng());
    const kx = bx + Math.cos(a0) * len * 0.6, ky = VH * 0.5 + Math.sin(a0) * len * 0.55;
    const hx = kx + dir * len * (0.25 + rng() * 0.25), hy = ky - len * (0.1 + rng() * 0.3);
    c.strokeStyle = 'rgba(2,2,4,0.95)'; c.lineWidth = 3.2;
    c.beginPath(); c.moveTo(bx, VH * 0.55); c.quadraticCurveTo(kx, ky, hx, hy); c.stroke();
    c.strokeStyle = ra(shade(pal.skin, 0.55), 0.75); c.lineWidth = 1.1;
    c.beginPath(); c.moveTo(bx, VH * 0.55); c.quadraticCurveTo(kx, ky, hx, hy); c.stroke();
    // clawed fingers at the tip
    for (let k = -1; k <= 1; k++) {
      const fa = Math.atan2(hy - ky, hx - kx) + k * 0.45;
      c.strokeStyle = ra(shade(pal.skin, 0.6), 0.8); c.lineWidth = 0.8;
      c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + Math.cos(fa) * 5.5, hy + Math.sin(fa) * 5.5); c.stroke();
    }
  }

  if (variant === 0) {
    // crawling woman: long hair dragging along the floor
    drawHair(ink, spec, { seed: g.seed ^ 0x6b6b, count: 30, cx, cy: VH * 0.24, rx: 12, ry: 9, len: VH * 0.55, spread: 34, thick: 1.15 });
    const tilt = g.headTilt * 0.7;
    drawFace(ink, spec, { cx, cy: VH * 0.36, rx: 13.5, ry: 15.2, tilt, skin: pal.skin, style: 'pale', mouthScale: 0.72 });
    // clawing hand in front
    drawHand(ink, cx - 22, VH * 0.74, -0.25, 13, pal, 0.95, 4);
    drawHand(ink, cx + 24, VH * 0.7, Math.PI + 0.3, 12, pal, 0.9, 4);
  } else {
    // crawling shadow with a face emerging from its centre
    mistBlob(c, cx, VH * 0.42, 20, 14, [0, 0, 0], 0.75);
    const tilt = g.headTilt * 0.5;
    drawFace(ink, spec, { cx: cx + (rng() - 0.5) * 4, cy: VH * 0.38, rx: 13, ry: 14.6, tilt, skin: shade(pal.skin, 0.85), style: 'pale', mouthScale: 0.7, extraEyes: 0 });
    // extra tiny faces in the mass
    for (let i = 0; i < 2; i++) {
      const fx = cx + (i === 0 ? -24 : 25), fy = VH * (0.44 + i * 0.08);
      mistBlob(c, fx, fy, 9, 8, [0, 0, 0], 0.6);
      drawFace(ink, spec, { cx: fx, cy: fy, rx: 6.4, ry: 7.4, tilt: (i ? 0.3 : -0.3), skin: shade(pal.skin, 0.6), style: 'pale', mouthScale: 0.6, eyeScale: 0.3, mouth: 'o', nose: false, brow: false });
    }
  }
  // bottom fog
  const fg = c.createLinearGradient(0, VH * 0.75, 0, VH);
  fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(1, 'rgba(0,0,0,0.75)');
  c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = fg; c.fillRect(0, VH * 0.75, 100, VH * 0.25); c.restore();
}

function drawCracked(ink, spec) {
  const c = ink.c, pal = spec.pal, g = spec.g;
  const rng = spec.rng;
  const VH = spec.VH;
  const cx = 50 + (rng() - 0.5) * 4;
  // dark slender body / neck
  const body = () => {
    c.beginPath();
    c.moveTo(cx - 9, 62);
    c.bezierCurveTo(cx - 20, 74, cx - 22, 92, cx - 16, 108);
    c.lineTo(cx - 24, 124); c.lineTo(cx - 8, 116); c.lineTo(cx + 1, 130); c.lineTo(cx + 10, 114); c.lineTo(cx + 25, 122);
    c.bezierCurveTo(cx + 18, 104, cx + 22, 88, cx + 12, 72);
    c.bezierCurveTo(cx + 15, 64, cx + 10, 56, cx + 3, 54);
    c.lineTo(cx - 3, 54);
    c.closePath();
  };
  body();
  const bg = c.createLinearGradient(0, 54, 0, VH);
  bg.addColorStop(0, ra(mixc(pal.robe, pal.skin, 0.25), 0.95));
  bg.addColorStop(0.5, ra(pal.robe, 0.94));
  bg.addColorStop(1, ra(shade(pal.robe, 0.35), 0.25));
  c.fillStyle = bg; c.fill();
  rimStroke(ink, body, pal.rim, 0.48, 0.95, 2.4);
  // tendrils sprouting from shoulders
  for (let i = 0; i < 7; i++) {
    const sx = cx + (i - 3) * 6.5, dir = i < 3 ? -1 : 1;
    c.strokeStyle = ra(shade(pal.robe, 1.6), 0.75); c.lineWidth = 1.15;
    c.beginPath(); c.moveTo(sx, 64);
    c.bezierCurveTo(sx + dir * 10, 56, sx + dir * 16, 44 + rng() * 12, sx + dir * (10 + rng() * 14), 30 + rng() * 16);
    c.stroke();
  }
  // head: oversized cracked porcelain mask
  const tilt = g.headTilt * 0.55;
  const eyeData = drawFace(ink, spec, {
    cx, cy: 40, rx: 24.5, ry: 29.5, tilt,
    skin: mixc(pal.skin, [255, 255, 250], 0.18), style: 'mask',
    eyeCount: Math.max(2, g.eyeCount), eyeScale: 0.19, mouthScale: 0.82,
    extraEyes: 2 + (g.idx % 3),
  });
  // deep cracks splitting the mask
  c.save();
  c.translate(cx, 40); c.rotate(tilt);
  const cr = mulberry32((g.seed ^ 0x9e9e) >>> 0);
  c.strokeStyle = 'rgba(2,2,4,0.95)';
  for (let k = 0; k < 3; k++) {
    c.lineWidth = 0.7 + cr() * 0.8;
    let px = -24 + cr() * 20, py = -29 + cr() * 6;
    c.beginPath(); c.moveTo(px, py);
    for (let s = 0; s < 7; s++) {
      px += (cr() - 0.35) * 10;
      py += 6 + cr() * 5;
      c.lineTo(px, py);
      if (cr() < 0.4) { // branch
        const bx = px, by = py;
        c.lineTo(bx + (cr() - 0.5) * 10, by + 4 + cr() * 4);
        c.moveTo(bx, by);
      }
    }
    c.stroke();
  }
  // missing shard revealing void at the edge
  c.fillStyle = 'rgba(1,1,3,0.97)';
  c.beginPath();
  c.moveTo(24, -14); c.lineTo(14, -3); c.lineTo(22, 2); c.lineTo(25, 12); c.lineTo(30, -2); c.closePath(); c.fill();
  c.restore();
  // drifting shards
  for (let i = 0; i < 5; i++) {
    const a = cr() * TAU, d = 30 + cr() * 12;
    const sx2 = cx + Math.cos(a) * d, sy2 = 42 + Math.sin(a) * d * 0.8;
    c.save(); c.translate(sx2, sy2); c.rotate(cr() * TAU);
    c.fillStyle = ra(shade(pal.skin, 0.75), 0.7);
    c.beginPath(); c.moveTo(-3.5, -1.5); c.lineTo(3.5, -2.5); c.lineTo(1.5, 3); c.closePath(); c.fill();
    c.restore();
  }
  // blood tears weeping from every eye
  for (const e of eyeData) {
    if (cr() < 0.55) tearStreak(c, e.x, e.y + e.r * 0.9, 10 + cr() * 14, Math.max(0.45, e.r * 0.3), [110, 8, 12], 0.72);
  }
}

function drawDoll(ink, spec) {
  const c = ink.c, pal = spec.pal, g = spec.g;
  const rng = spec.rng;
  const VH = spec.VH;
  const cx = 50 + (rng() - 0.5) * 5;
  const cy = 44 + (rng() - 0.5) * 4;
  const variant = g.variant % 3;
  const tilt = g.headTilt * 0.65;

  // hanging hair / tendons below the floating head
  drawHair(ink, spec, { seed: g.seed ^ 0x4d4d, count: 22, cx, cy: cy + 8, rx: 17, ry: 16, len: VH * 0.42, spread: 14, thick: 1.25 });

  // severed neck stump with dangling strands
  const neck = () => {
    c.beginPath();
    c.moveTo(cx - 7.5, cy + 17);
    c.bezierCurveTo(cx - 8, cy + 25, cx - 5, cy + 30, cx - 2, cy + 33);
    c.lineTo(cx + 4, cy + 31); c.lineTo(cx + 8, cy + 26);
    c.bezierCurveTo(cx + 9, cy + 22, cx + 8, cy + 18, cx + 7, cy + 16);
    c.closePath();
  };
  neck();
  c.fillStyle = ra(shade(pal.skin, 0.32), 0.95); c.fill();
  c.fillStyle = 'rgba(70,6,8,0.85)';
  c.beginPath(); c.ellipse(cx + 1, cy + 30, 4.2, 2.4, 0.2, 0, TAU); c.fill();
  rimStroke(ink, neck, pal.rim, 0.35, 0.8, 2);
  for (let i = 0; i < 5; i++) {
    const sx = cx - 4 + i * 2.2;
    c.strokeStyle = 'rgba(96, 12, 14, 0.8)'; c.lineWidth = 1.0 - i * 0.1;
    c.beginPath(); c.moveTo(sx, cy + 29); c.quadraticCurveTo(sx + (rng() - 0.5) * 4, cy + 40, sx + (rng() - 0.5) * 8, VH * (0.72 + rng() * 0.2)); c.stroke();
  }

  if (variant === 0) {
    // porcelain doll head
    const eyeData = drawFace(ink, spec, {
      cx, cy, rx: 23.5, ry: 27.5, tilt, skin: mixc(pal.skin, [255, 255, 250], 0.22), style: 'mask',
      mouthScale: 0.7, eyeCount: Math.max(2, g.eyeCount === 1 ? 2 : g.eyeCount), eyeScale: 0.2,
    });
    // cracked seam across the face
    c.save(); c.translate(cx, cy); c.rotate(tilt);
    c.strokeStyle = 'rgba(10,8,12,0.8)'; c.lineWidth = 0.75;
    c.beginPath(); c.moveTo(-21, -12); c.lineTo(-9, -2); c.lineTo(-13, 6); c.lineTo(-2, 14); c.lineTo(2, 23); c.stroke();
    // missing eye: black socket replaces one eye
    const miss = g.idx % 2 === 0 ? -1 : 1;
    socket(ink, miss * 9.9, -2.2, 8.8, 9.2, 1);
    glowDot(ink, miss * 9.9, -1.4, 0.85, spec.eyeCol, 0.7);
    // rosy doll cheek tint
    mistBlob(c, -13, 8, 6, 4, [150, 40, 44], 0.25);
    mistBlob(c, 13, 8, 6, 4, [150, 40, 44], 0.25);
    c.restore();
    // front hair strands framing the doll face
    drawHair(ink, spec, { seed: g.seed ^ 0x2f2f, count: 10, cx, cy: cy - 4, rx: 23, ry: 26, len: 23, spread: 13, thick: 1.05 });
    void eyeData;
  } else if (variant === 1) {
    // pale human head with long flowing hair
    drawFace(ink, spec, { cx, cy, rx: 22.5, ry: 26.5, tilt, skin: pal.skin, style: 'pale', mouthScale: 0.75, eyeScale: 0.23 });
    drawHair(ink, spec, { seed: g.seed ^ 0x2f2f, count: 30, cx, cy: cy - 2, rx: 24, ry: 26.5, len: VH * 0.5, spread: 28, thick: 1.25 });
    // one eye peeking through
    const vis = g.idx % 2 ? 9.2 : -9.2;
    glowDot(ink, cx + Math.cos(tilt) * vis, cy + Math.sin(tilt) * vis - 1.8, 1.15, spec.eyeCol, 0.95);
  } else {
    // peeking face gripping the bottom edge with long fingers
    drawFace(ink, spec, { cx, cy: cy + 2, rx: 20.5, ry: 24.5, tilt, skin: mixc(pal.skin, [0, 0, 0], 0.12), style: 'pale', mouthScale: 0.7, eyeScale: 0.24 });
    drawHand(ink, cx - 25, cy + 21, -Math.PI * 0.44, 17, pal, 0.92, 4);
    drawHand(ink, cx + 25, cy + 21, -Math.PI * 0.56, 17, pal, 0.88, 4);
    drawHair(ink, spec, { seed: g.seed ^ 0x2f2f, count: 14, cx, cy: cy - 3, rx: 21, ry: 24, len: 28, spread: 19, thick: 1.05 });
  }
}

function drawBeast(ink, spec) {
  const c = ink.c, pal = spec.pal, g = spec.g;
  const rng = spec.rng;
  const VH = spec.VH;
  const cx = 50 + (rng() - 0.5) * 4;
  const skin = mixc(pal.skin, pal.robe, 0.2);

  // hunched back / emaciated torso
  const torso = () => {
    c.beginPath();
    c.moveTo(cx - 6, 22);
    c.bezierCurveTo(cx - 20, 20, cx - 30, 32, cx - 28, 50);
    c.bezierCurveTo(cx - 26, 66, cx - 18, 78, cx - 14, 96);
    c.bezierCurveTo(cx - 20, 104, cx - 16, 114, cx - 8, 118);
    c.lineTo(cx + 6, 116); c.lineTo(cx + 17, 112);
    c.bezierCurveTo(cx + 22, 100, cx + 15, 84, cx + 17, 68);
    c.bezierCurveTo(cx + 28, 56, cx + 24, 34, cx + 12, 28);
    c.bezierCurveTo(cx + 9, 23, cx + 6, 20, cx - 6, 22);
    c.closePath();
  };
  torso();
  const bg = c.createLinearGradient(cx - 28, 20, cx + 26, 118);
  bg.addColorStop(0, ra(shade(skin, 0.8), 0.95));
  bg.addColorStop(0.45, ra(shade(skin, 0.5), 0.94));
  bg.addColorStop(1, ra(shade(skin, 0.22), 0.6));
  c.fillStyle = bg; c.fill();
  rimStroke(ink, torso, pal.rim, 0.45, 0.9, 2.4);
  // ribs & spine
  c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 1.0;
  for (let i = 0; i < 5; i++) {
    const y = 40 + i * 7;
    c.beginPath(); c.moveTo(cx - 16 + i * 1.6, y); c.quadraticCurveTo(cx - 2, y + 4, cx + 12 - i * 1.2, y - 1); c.stroke();
  }
  // spine ridges along the hunched back
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const bx = cx - 20 + t * 4, by = 24 + t * 26;
    c.fillStyle = ra(shade(skin, 0.9), 0.8);
    c.beginPath(); c.moveTo(bx - 3, by); c.lineTo(bx - 6, by - 4); c.lineTo(bx + 1, by - 1); c.closePath(); c.fill();
  }
  // long arms with elongated clawed fingers
  for (const side of [-1, 1]) {
    const sx = cx + side * 20, sy = 42;
    const ex = cx + side * 31, ey = 78;
    const hx = cx + side * 20, hy = 100;
    c.strokeStyle = 'rgba(3,3,6,0.92)'; c.lineWidth = 7.4;
    c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(ex, (sy + ey) / 2, ex - side * 2, ey); c.quadraticCurveTo(ex + side * 2, ey + 10, hx, hy); c.stroke();
    c.strokeStyle = ra(shade(skin, 0.72), 0.95); c.lineWidth = 5.0;
    c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(ex, (sy + ey) / 2, ex - side * 2, ey); c.quadraticCurveTo(ex + side * 2, ey + 10, hx, hy); c.stroke();
    c.strokeStyle = ra(shade(skin, 1.1), 0.5); c.lineWidth = 1.1;
    c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(ex, (sy + ey) / 2, ex - side * 2, ey); c.stroke();
    drawHand(ink, hx, hy, side > 0 ? Math.PI * 0.42 : Math.PI * 0.58, 20, pal, 0.95, 5);
  }
  // head thrust forward with hanging jaw
  const tilt = g.headTilt * 0.5 + 0.06;
  drawFace(ink, spec, {
    cx: cx + 1, cy: 28, rx: 15, ry: 18.5, tilt, skin, style: 'pale',
    mouthScale: 0.9, mouth: g.mouth === 'none' ? 'jagged' : g.mouth, eyeScale: 0.24, mouthY: 0.66,
  });
  // tuft of matted hair on the crown
  drawHair(ink, spec, { seed: g.seed ^ 0x7c7c, count: 12, cx: cx + 1, cy: 16, rx: 12, ry: 9, len: 15, spread: 22, thick: 0.9 });
}

function drawOrb(ink, spec) {
  const c = ink.c, pal = spec.pal, g = spec.g;
  const rng = spec.rng;
  const VH = spec.VH;
  const cx = 50 + (rng() - 0.5) * 4;
  const cy = VH * 0.46;

  // smoky cloud body: overlapping dark soft blobs
  for (let i = 0; i < 26; i++) {
    const a = rng() * TAU, d = Math.pow(rng(), 0.7) * 40;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d * 0.72;
    mistBlob(c, x, y, 14 + rng() * 14, 10 + rng() * 12, shade(pal.robe, 0.8 + rng() * 0.8), 0.4 + rng() * 0.3);
  }
  // trailing tendrils to the bottom
  for (let i = 0; i < 10; i++) {
    const sx = cx - 24 + rng() * 48;
    c.strokeStyle = ra(shade(pal.robe, 1.4), 0.5);
    c.lineWidth = 1.2 + rng() * 1.2;
    c.beginPath(); c.moveTo(sx, cy + 10);
    c.bezierCurveTo(sx + (rng() - 0.5) * 14, cy + 26, sx + (rng() - 0.5) * 18, VH * 0.8, sx + (rng() - 0.5) * 12, VH - 2);
    c.stroke();
  }
  // faint cold aura
  mistBlob(c, cx, cy, 46, 34, pal.mist, 0.22);

  // faces / skulls drifting inside the cloud
  const faces = 4 + (g.idx % 3);
  for (let i = 0; i < faces; i++) {
    const a = (i / faces) * TAU + 0.5 + rng() * 0.4;
    const d = i === 0 ? 0 : 22 + rng() * 13;
    const fx = cx + Math.cos(a) * d;
    const fy = cy + Math.sin(a) * d * 0.6 - (i === 0 ? 3 : 0);
    const fr = i === 0 ? 14.5 : 6.8 + rng() * 4.2;
    const alpha = i === 0 ? 0.9 : 0.55 + rng() * 0.3;
    c.save();
    c.globalAlpha = alpha;
    const g2 = c.createRadialGradient(fx - fr * 0.2, fy - fr * 0.25, 1, fx, fy, fr * 1.2);
    g2.addColorStop(0, ra(mixc(pal.skin, [255, 255, 250], 0.2), 0.95));
    g2.addColorStop(0.7, ra(shade(pal.skin, 0.6), 0.9));
    g2.addColorStop(1, ra(shade(pal.skin, 0.3), 0));
    c.fillStyle = g2;
    skullPath(c, fr, fr * 1.18);
    c.fill();
    // sunken sockets + eyes + tiny mouth
    const ex = fr * 0.4, ey = -fr * 0.1;
    socket(ink, fx - ex, fy + ey, fr * 0.42, fr * 0.46, 1);
    socket(ink, fx + ex, fy + ey, fr * 0.42, fr * 0.46, 1);
    glowDot(ink, fx - ex, fy + ey, Math.max(0.55, fr * 0.17), spec.eyeCol, 1);
    glowDot(ink, fx + ex, fy + ey, Math.max(0.55, fr * 0.17), spec.eyeCol, 1);
    c.fillStyle = 'rgba(3,2,4,0.9)';
    c.beginPath(); c.ellipse(fx, fy + fr * 0.5, fr * 0.2, fr * 0.32, 0, 0, TAU); c.fill();
    c.restore();
  }
  // bottom dissolve (handled globally)
}

/* --------------------------- MAIN SPRITE ENTRY --------------------------- */

export function makeGhostSprite(g, frame = 'idle') {
  const dims = SPRITE_DIMS[g.bodyType] || SPRITE_DIMS.wispy;
  const W = dims[0], H = dims[1];
  const cv = makeCanvas(W, H);
  const ctx = cv.getContext('2d');
  const ecv = makeCanvas(W, H);
  const ectx = ecv.getContext('2d');
  const S = W / 100;
  const VH = H / S;
  const pal = PALETTES[(g.palIdx || 0) % PALETTES.length];
  const salt = frame === 'idle' ? 0x1b873593 : frame === 'blink' ? 0x9e3779b9 : 0x85ebca6b;
  const rng = mulberry32(((g.seed >>> 0) ^ salt) >>> 0);
  const eyeCol = g.eyeWarm ? pal.eyeRed : pal.eyePale;
  const spec = {
    g, pal, VH, S, frame,
    closed: frame === 'blink',
    agony: frame === 'agony',
    rng,
    eyeCol,
    asym: ((g.seed % 100) / 100 - 0.5) * 1.2,
  };
  for (const c2 of [ctx, ectx]) {
    c2.setTransform(S, 0, 0, S, 0, 0);
    c2.lineCap = 'round';
    c2.lineJoin = 'round';
  }

  // 1) cold mist aura behind the figure (almost invisible in flashlight view,
  //    ghostly green haze through the night-vision scope)
  for (let i = 0; i < 6; i++) {
    const mx = 50 + (rng() - 0.5) * 46;
    const my = VH * (0.2 + rng() * 0.55);
    mistBlob(ctx, mx, my, 24 + rng() * 18, 20 + rng() * 16, pal.mist, 0.1 + rng() * 0.08);
  }

  // 2) archetype
  switch (g.bodyType) {
    case 'hooded': drawHooded(inkOf(ctx, ectx, spec), spec); break;
    case 'blob': drawBlob(inkOf(ctx, ectx, spec), spec); break;
    case 'cracked': drawCracked(inkOf(ctx, ectx, spec), spec); break;
    case 'doll': drawDoll(inkOf(ctx, ectx, spec), spec); break;
    case 'beast': drawBeast(inkOf(ctx, ectx, spec), spec); break;
    case 'orb': drawOrb(inkOf(ctx, ectx, spec), spec); break;
    default: drawWispy(inkOf(ctx, ectx, spec), spec); break;
  }

  // 3) ragged bottom dissolve into fog (not for the low crawler / floating head
  //    which define their own fades)
  const useGlobalDissolve = g.bodyType === 'wispy' || g.bodyType === 'hooded' || g.bodyType === 'cracked' || g.bodyType === 'beast' || g.bodyType === 'orb';
  if (useGlobalDissolve) {
    const from = VH * 0.66;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const gd = ctx.createLinearGradient(0, from, 0, VH);
    gd.addColorStop(0, 'rgba(0,0,0,0)');
    gd.addColorStop(0.5, 'rgba(0,0,0,0.34)');
    gd.addColorStop(1, 'rgba(0,0,0,0.95)');
    ctx.fillStyle = gd;
    ctx.fillRect(0, from, 100, VH - from);
    // ragged wisps eaten out of the hem
    for (let i = 0; i < 14; i++) {
      const wx = rng() * 100, wy = VH * (0.8 + rng() * 0.2), wr = 3 + rng() * 8;
      const wg = ctx.createRadialGradient(wx, wy, 0, wx, wy, wr);
      wg.addColorStop(0, 'rgba(0,0,0,0.9)'); wg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = wg;
      ctx.beginPath(); ctx.arc(wx, wy, wr, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  // 4) film grain / static speckles (kills the too-clean vector look)
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 1500; i++) {
    const x = Math.floor(rng() * W), y = Math.floor(rng() * H);
    if (rng() < 0.7) ctx.fillStyle = `rgba(0,0,0,${0.1 + rng() * 0.22})`;
    else ctx.fillStyle = `rgba(210,220,225,${0.05 + rng() * 0.12})`;
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.restore();

  // 5) emissive channel from the second canvas (eyes / pinpoint pupils)
  const ed = ectx.getImageData(0, 0, W, H).data;
  const emit = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const a = ed[i * 4 + 3];
    if (a) emit[i] = a;
  }
  const img = ctx.getImageData(0, 0, W, H);
  return { w: W, h: H, data: img.data, emit, smooth: true };
}

function inkOf(c, e, spec) {
  return { c, e, S: spec.S, spec };
}

/** Draw this individual ghost's actual cached sprite into a portrait canvas
 *  (used by the SEALED! capture cut-in and the capture codex). Zero images. */
export function drawGhostPortrait(canvas, g, opts = {}) {
  if (!canvas || !g) return false;
  const sp = ensureGhostFrame(g, 'idle');
  const W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  // spectral backdrop glow (cyan x amber)
  const tint = opts.tint || 'cyan';
  const bg = ctx.createRadialGradient(W / 2, H * 0.48, 2, W / 2, H * 0.48, Math.max(W, H) * 0.56);
  if (tint === 'amber') {
    bg.addColorStop(0, 'rgba(255,204,120,0.30)');
    bg.addColorStop(0.45, 'rgba(120,70,40,0.18)');
    bg.addColorStop(1, 'rgba(10,8,14,0)');
  } else {
    bg.addColorStop(0, 'rgba(130,244,255,0.30)');
    bg.addColorStop(0.45, 'rgba(70,110,190,0.18)');
    bg.addColorStop(1, 'rgba(6,8,18,0)');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // faint scan rings
  ctx.save();
  ctx.strokeStyle = 'rgba(160,240,255,0.16)';
  ctx.lineWidth = Math.max(1, W * 0.006);
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.arc(W / 2, H * 0.52, Math.min(W, H) * (0.20 + i * 0.11), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  // ghost sprite (cached pixel buffer drawn through a temp canvas)
  let tmp = g._portraitTmp;
  if (!tmp || tmp.width !== sp.w || tmp.height !== sp.h) {
    tmp = document.createElement('canvas');
    tmp.width = sp.w; tmp.height = sp.h;
    try {
      tmp.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(sp.data), sp.w, sp.h), 0, 0);
    } catch (e) { return false; }
    g._portraitTmp = tmp;
  }
  const pad = H * 0.06;
  const scale = Math.min((W - pad * 2) / sp.w, (H - pad * 2) / sp.h);
  const dw = sp.w * scale, dh = sp.h * scale;
  const dx = (W - dw) / 2, dy = H - dh - pad * 0.4;
  ctx.save();
  ctx.shadowColor = 'rgba(120,236,255,0.65)';
  ctx.shadowBlur = Math.max(8, W * 0.045);
  ctx.drawImage(tmp, dx, dy, dw, dh);
  ctx.restore();
  ctx.drawImage(tmp, dx, dy, dw, dh);
  return true;
}

/** Tiny procedural billboard sprites for spot markers / scope auras. */
export function makeMarkerSprites() {
  function sprite(draw, w = 32, h = 32, smooth = false) {
    const cv = makeCanvas(w, h);
    const ctx = cv.getContext('2d');
    draw(ctx, w, h);
    const sp = { w, h, data: ctx.getImageData(0, 0, w, h).data };
    if (smooth) sp.smooth = true;
    return sp;
  }
  const diamond = sprite((ctx) => {
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 15);
    g.addColorStop(0, 'rgba(190,255,255,0.95)');
    g.addColorStop(0.35, 'rgba(90,220,255,0.55)');
    g.addColorStop(1, 'rgba(90,220,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32);
    ctx.strokeStyle = 'rgba(210,255,255,0.95)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(16, 7); ctx.lineTo(24, 16); ctx.lineTo(16, 25); ctx.lineTo(8, 16); ctx.closePath(); ctx.stroke();
  }, 32, 32, true);
  const aura = sprite((ctx) => {
    const g = ctx.createRadialGradient(20, 20, 1, 20, 20, 20);
    g.addColorStop(0, 'rgba(255,240,170,0.95)');
    g.addColorStop(0.3, 'rgba(255,170,90,0.65)');
    g.addColorStop(0.65, 'rgba(190,110,255,0.32)');
    g.addColorStop(1, 'rgba(120,60,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 40, 40);
    ctx.strokeStyle = 'rgba(255,225,170,0.9)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(20, 20, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(20, 20, 6, 0, Math.PI * 2); ctx.stroke();
  }, 40, 40, true);
  const seal = sprite((ctx) => {
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 14);
    g.addColorStop(0, 'rgba(190,255,220,0.85)');
    g.addColorStop(0.5, 'rgba(90,255,180,0.3)');
    g.addColorStop(1, 'rgba(90,255,180,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32);
    ctx.strokeStyle = 'rgba(190,255,220,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(16, 16, 9, 0, Math.PI * 2); ctx.stroke();
  }, 32, 32, true);
  // ground contact shadow (darkens the floor under a standing ghost)
  const shadow = sprite((ctx) => {
    ctx.save();
    ctx.translate(32, 32);
    ctx.scale(1, 0.62);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 30);
    g.addColorStop(0, 'rgba(0,0,0,0.78)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.42)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }, 64, 64, true);
  // faint cold back-light halo behind an emerged ghost
  const backlight = sprite((ctx) => {
    const g = ctx.createRadialGradient(32, 34, 2, 32, 34, 31);
    g.addColorStop(0, 'rgba(176,228,255,0.55)');
    g.addColorStop(0.42, 'rgba(120,180,255,0.26)');
    g.addColorStop(1, 'rgba(90,120,230,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(32, 34, 30, 30, 0, 0, Math.PI * 2); ctx.fill();
  }, 64, 64, true);
  // tiny flickering spirit mote orbiting the ghost
  const mote = sprite((ctx) => {
    const g = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
    g.addColorStop(0, 'rgba(210,250,255,0.95)');
    g.addColorStop(0.4, 'rgba(120,236,255,0.55)');
    g.addColorStop(1, 'rgba(120,180,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(8, 8, 8, 0, Math.PI * 2); ctx.fill();
  }, 16, 16, true);
  // collapsing suction vortex ring (cyan x violet)
  const ring = sprite((ctx) => {
    ctx.strokeStyle = 'rgba(150,246,255,0.95)';
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(32, 32, 24, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(186,130,255,0.7)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(32, 32, 19, 0.4, Math.PI * 1.7); ctx.stroke();
    ctx.setLineDash([]);
  }, 64, 64, true);
  return { diamond, aura, seal, shadow, backlight, mote, ring };
}

