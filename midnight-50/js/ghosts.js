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
const MOUTHS = ['jagged', 'wide', 'jagged', 'grin', 'wide', 'o'];  // scarier bias, removed stitch/none
const EYE_COUNTS = [1, 2, 2, 2, 3, 4];
const EYE_STYLES = ['pin', 'white', 'slit', 'void', 'bulge'];
const GLOWS = ['pulse', 'flicker', 'shimmer', 'ring'];
const MOTIONS = ['bob', 'weave', 'drift', 'hover'];
const EYE_COLORS = ['#ff2020', '#ff4040', '#ff0000', '#cc0000', '#ff3030', '#8b0000'];  // blood red eyes

// High-resolution sprite canvas per archetype (zero image files — Canvas 2D).
const SPRITE_DIMS = {
  wispy: [256, 384],
  hooded: [256, 384],
  blob: [288, 210],
  cracked: [264, 354],
  doll: [240, 280],
  beast: [272, 340],
  orb: [272, 340],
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
    g.eyeCount = pick(r, [2,3,3,4,4,5,6]);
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
    Object.defineProperty(g, 'sprite', { configurable: true, get() { return ensureGhostFrame(g, 'idle'); } });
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
  if (base.horror) {
    // Painted horror WebP: keep the translucent smoke edges, push the figure
    // forward against the spectral scene and add the thin cyan contour.
    const alphaAt = (x,y) => x>=0 && x<w && y>=0 && y<h ? data[(y*w+x)*4+3] : 0;
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const i=(y*w+x)*4, a=data[i+3];
      if (a<4) {
        const around=Math.max(alphaAt(x-2,y),alphaAt(x+2,y),alphaAt(x,y-2),alphaAt(x,y+2));
        if (around>150) { out[i]=98;out[i+1]=142;out[i+2]=151;out[i+3]=Math.min(105,(around-a)*.34); }
        continue;
      }
      for (let c=0;c<3;c++) {
        const v=data[i+c]/255;
        out[i+c]=Math.min(252, 5+247*Math.pow(v,.99));
      }
      // push the figure solid so the painted horror ghost reads crisp in the scope
      out[i+3]=Math.min(255, Math.round(a < 24 ? 20 + a*1.25 : Math.max(236, a*1.15 + 110)));
    }
    // The raycaster draws sprites into a low-res pixel buffer (~220x470). A 2x
    // box-filtered scope frame avoids fine-detail aliasing (pepper noise) so the
    // painted ghost stays clean and crisp on screen.
    const W2 = Math.max(1, Math.ceil(w / 2)), H2 = Math.max(1, Math.ceil(h / 2));
    const small = new Uint8ClampedArray(W2 * H2 * 4);
    const emit2 = new Uint8Array(W2 * H2);
    for (let y2 = 0; y2 < H2; y2++) for (let x2 = 0; x2 < W2; x2++) {
      let sr = 0, sg = 0, sb = 0, sa = 0, se = 0, n = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const x = x2 * 2 + dx, y = y2 * 2 + dy;
        if (x >= w || y >= h) continue;
        const i = (y * w + x) * 4, a = out[i + 3];
        sr += out[i] * a; sg += out[i + 1] * a; sb += out[i + 2] * a; sa += a;
        se += emit ? emit[y * w + x] : 0; n++;
      }
      const o = (y2 * W2 + x2) * 4;
      if (sa > 0) {
        small[o] = Math.round(sr / sa); small[o + 1] = Math.round(sg / sa); small[o + 2] = Math.round(sb / sa);
        small[o + 3] = Math.round(sa / Math.max(1, n));
      }
      emit2[y2 * W2 + x2] = Math.round(se / Math.max(1, n));
    }
    base.scopeFrame={ w:W2,h:H2,data:small,emit:emit2,smooth:true };
    return base.scopeFrame;
  }
  const alphaAt = (x,y) => x>=0 && x<w && y>=0 && y<h ? data[(y*w+x)*4+3] : 0;
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const i=(y*w+x)*4, a=data[i+3];
    const around=Math.max(alphaAt(x-2,y),alphaAt(x+2,y),alphaAt(x,y-2),alphaAt(x,y+2));
    if(a<27) {
      if(around>166) { out[i]=98;out[i+1]=142;out[i+2]=151;out[i+3]=Math.min(105,(around-a)*.45); }
      continue;
    }
    // Lift shadow detail without raising dark eye sockets into a gray fog.
    for(let c=0;c<3;c++) {
      const v=data[i+c]/255;
      out[i+c]=Math.min(251, 7+244*Math.pow(v,.91));
    }
    out[i+3]=Math.min(255, (a-18)*1.28);
  }
  base.scopeFrame={ w,h,data:out,emit,smooth:true };
  return base.scopeFrame;
}

/* --------------------- PAINTED HORROR SPRITE IMAGES --------------------- */
// One transparent WebP per archetype (assets/ghosts/<bodyType>.webp). The
// files are loaded once; each individual ghost still gets its own cached
// sprite buffer (palette tint, optional mirror, blink / agony frames) so the
// raycaster (fog, spectral scope lift, suction warp) and codex keep working
// unchanged. Until the images are ready — or if loading fails — the
// procedural painter above remains the safe fallback.
export const GHOST_SPRITE_FILES = {
  wispy: 'assets/ghosts/wispy.webp',
  hooded: 'assets/ghosts/hooded.webp',
  blob: 'assets/ghosts/blob.webp',
  cracked: 'assets/ghosts/cracked.webp',
  doll: 'assets/ghosts/doll.webp',
  beast: 'assets/ghosts/beast.webp',
  orb: 'assets/ghosts/orb.webp',
};
const HORROR_IMG = {};
let horrorPreload = null;

function ghostAssetUrl(rel) {
  try { return new URL('../' + rel, import.meta.url).href; } catch (e) { return rel; }
}

/** Which archetype WebPs are decoded and usable right now. */
export function ghostSpriteStatus() {
  const out = {};
  for (const key of Object.keys(GHOST_SPRITE_FILES)) {
    const b = HORROR_IMG[key];
    out[key] = !!(b && b.ok) ? { ok: true, w: b.w, h: b.h } : { ok: false };
  }
  return out;
}

export function preloadGhostSprites() {
  if (horrorPreload) return horrorPreload;
  const keys = Object.keys(GHOST_SPRITE_FILES);
  horrorPreload = Promise.all(keys.map((key) => new Promise((resolve) => {
    if (typeof Image === 'undefined') { HORROR_IMG[key] = { ok: false }; resolve(); return; }
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        if (!w || !h) throw new Error('empty image');
        const cv = makeCanvas(w, h);
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(img, 0, 0);
        HORROR_IMG[key] = { ok: true, w, h, data: cx.getImageData(0, 0, w, h).data };
      } catch (e) {
        HORROR_IMG[key] = { ok: false, error: String(e) };
      }
      resolve();
    };
    img.onerror = () => { HORROR_IMG[key] = { ok: false, error: 'load error' }; resolve(); };
    img.src = ghostAssetUrl(GHOST_SPRITE_FILES[key]);
  }))).then(() => ghostSpriteStatus());
  return horrorPreload;
}

function makeHorrorSprite(g, frame, base) {
  const W = base.w, H = base.h, src = base.data;
  const out = new Uint8ClampedArray(W * H * 4);
  const emit = new Uint8Array(W * H);
  const pal = PALETTES[(g.palIdx || 0) % PALETTES.length];
  const hb = mulberry32(((g.seed >>> 0) ^ 0x6d2b79f5) >>> 0);
  // per-individual colour grade derived from its horror palette
  const mist = pal.mist, mean = (mist[0] + mist[1] + mist[2]) / 3 || 1;
  const tr = 1 + (mist[0] / mean - 1) * 0.26;
  const tg = 1 + (mist[1] / mean - 1) * 0.26;
  const tb = 1 + (mist[2] / mean - 1) * 0.26;
  const bright = 0.94 + hb() * 0.16;
  const mirror = ((g.variant || 0) & 1) === 1 && g.bodyType !== 'orb';
  const agony = frame === 'agony';
  const blink = frame === 'blink';
  const phase = (g.seed % 997) * 0.013;
  for (let y = 0; y < H; y++) {
    // agony: subtle horizontal tearing / wobble on top of the true image
    const rowShift = agony ? Math.round(1.3 * Math.sin(y * 0.115 + phase) + 2.2 * Math.sin(y * 0.031 + phase * 2.3)) : 0;
    for (let x = 0; x < W; x++) {
      let sx = mirror ? W - 1 - x : x;
      if (rowShift) { sx += rowShift; if (sx < 0) sx = 0; else if (sx >= W) sx = W - 1; }
      const i = (y * W + sx) * 4;
      const a = src[i + 3];
      if (a === 0) continue;
      const r = src[i], gg = src[i + 1], b = src[i + 2];
      const lum = 0.299 * r + 0.587 * gg + 0.114 * b;
      // emissive channel: only the hottest glints + blood-red eye pinpoints
      let e = 0;
      if (lum > 196) e = Math.min(1, (lum - 196) / 55);
      if (r > 118 && r > gg * 1.45 && r > b * 1.45) e = Math.max(e, Math.min(1, (r - 108) / 100));
      if (e < 0.1) e = 0;
      let nr = r * tr * bright, ng = gg * tg * bright, nb = b * tb * bright;
      if (agony) { nr *= 1.07; ng *= 0.9; nb *= 0.93; e = Math.min(1, e * 1.22); }
      if (blink && e > 0.35) { nr *= 0.2; ng *= 0.2; nb *= 0.2; e = 0; }
      else if (blink) { nr *= 0.92; ng *= 0.92; nb *= 0.92; }
      const o = (y * W + x) * 4;
      out[o] = nr > 255 ? 255 : nr;
      out[o + 1] = ng > 255 ? 255 : ng;
      out[o + 2] = nb > 255 ? 255 : nb;
      out[o + 3] = a;
      if (e > 0) emit[y * W + x] = Math.round(e * 255);
    }
  }
  return { w: W, h: H, data: out, emit, smooth: true, horror: true };
}

function eyeLayout(n, rx, ry) {
  if (n === 1) return [[0, -ry * 0.06]];
  if (n === 2) return [[-rx * 0.42, -ry * 0.08], [rx * 0.42, -ry * 0.08]];
  if (n === 3) return [[0, -ry * 0.44], [-rx * 0.44, ry * 0.04], [rx * 0.44, ry * 0.04]];
  return [[-rx * 0.42, -ry * 0.2], [rx * 0.42, -ry * 0.2], [-rx * 0.34, ry * 0.22], [rx * 0.34, ry * 0.22]];
}

/* ---- low-level drawing helpers (virtual coordinate space, 100 units wide) ---- */

function glowDot(ink,x,y,r,col,strength=1) {
  const {c,e}=ink;
  const st=clamp(strength,0,1), rr=Math.max(.42,r*.62);
  c.save();
  const gr=c.createRadialGradient(x,y,0,x,y,rr*2.05);
  gr.addColorStop(0,ra(col,.79*st));gr.addColorStop(.45,ra(col,.18*st));gr.addColorStop(1,ra(col,0));
  c.fillStyle=gr;c.beginPath();c.arc(x,y,rr*2.05,0,TAU);c.fill();
  c.fillStyle=ra(mixc(col,[248,245,228],.22),st);
  c.beginPath();c.ellipse(x,y,rr*.76,rr*.86,0,0,TAU);c.fill();
  c.fillStyle=ra([255,249,236],.9*st);c.beginPath();c.arc(x-rr*.18,y-rr*.2,Math.max(.18,rr*.23),0,TAU);c.fill();
  c.restore();
  // Only the pinpoint, not the socket, emits light. Use the current face transform.
  e.save();e.setTransform(c.getTransform());e.fillStyle=ra([255,255,255],.66*st);
  e.beginPath();e.ellipse(x,y,rr*.85,rr*.92,0,0,TAU);e.fill();e.restore();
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
  c.strokeStyle = ra(col, alpha*.83);
  c.lineWidth = lw*.83;
  c.shadowColor = ra(col, 0.9);
  c.shadowBlur = blur * ink.S * .42;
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

function drawMouth(ink,spec,x,y,w,kind,o={}){
  const c=ink.c, pal=spec.pal,r=mulberry32((spec.g.seed^0x77aa11)>>>0);
  const agony=!!o.agony;if(agony)kind='wide';
  c.save();c.translate(x,y);
  if(kind==='stitch'||kind==='none'){
    c.strokeStyle='rgba(4,5,8,.94)';c.lineWidth=Math.max(.6,w*.11);
    c.beginPath();c.moveTo(-w*.88,-w*.05);c.bezierCurveTo(-w*.2,w*.06,w*.44,w*.15,w*.88,-w*.1);c.stroke();
    if(kind==='stitch')for(let k=0;k<8;k++){
      const xx=w*(-.77+k*.22),yy=w*(.02+.03*Math.sin(k)),hh=w*(.15+r()*.1);
      c.fillStyle='rgba(20,15,19,.92)';for(const d of [-1,1]){c.beginPath();c.arc(xx,yy+hh*d,.46,0,TAU);c.fill();}
      c.beginPath();c.moveTo(xx-.18,yy-hh);c.quadraticCurveTo(xx+w*.055,yy,xx+.24,yy+hh);
      c.strokeStyle='rgba(3,4,6,.93)';c.lineWidth=.68;c.stroke();
      c.strokeStyle='rgba(176,177,166,.73)';c.lineWidth=.25;c.stroke();
    }
    c.restore();return;
  }
  const ww=w*(kind==='grin'?1.09:kind==='o'?.34:kind==='jagged'?.92:.71);
  const hh=w*(kind==='grin'?.37:kind==='o'?.61:kind==='jagged'?.57:agony?1.43:1.04);
  const corn=kind==='grin'?-.24*w:-.18*hh;
  const top=kind==='o'?-.72*hh:-.18*hh;
  const bottom=kind==='grin'?.68*hh:hh;
  const shape=()=>{c.beginPath();c.moveTo(-ww,corn);
    c.bezierCurveTo(-ww*.48,top- hh*.36,ww*.42,top-hh*.31,ww,corn-.06*w);
    c.bezierCurveTo(ww*.97,bottom*.48,ww*.58,bottom,0,bottom*1.06);
    c.bezierCurveTo(-ww*.59,bottom,-ww*.94,bottom*.51,-ww,corn);c.closePath();};
  mistBlob(c,0,hh*.27,ww*1.30,hh*1.38,[15,10,18],.72);
  shape();const gr=c.createLinearGradient(0,top,0,bottom);gr.addColorStop(0,'#302227');gr.addColorStop(.24,'#050508');gr.addColorStop(.78,'#09080d');gr.addColorStop(1,'#2c2029');c.fillStyle=gr;c.fill();c.strokeStyle='rgba(10,10,14,.85)';c.lineWidth=.55;c.stroke();
  c.save();shape();c.clip();
  const teeth=kind==='o'?6:kind==='grin'?14:kind==='jagged'?16:10;
  for(const side of [-1,1])for(let i=0;i<teeth;i++){
    const t=(i+.5)/teeth, tx=(t*2-1)*ww*.87;
    const arc=Math.sin(t*Math.PI), tw=ww*(1.58/teeth)*(.69+r()*.25);
    const yy=side<0?top-.045*hh-arc*hh*.15:bottom*(.72+.23*arc);
    const len=(side<0?1:.64)*Math.min(w*.28,hh*(.45+r()*.20))*(.82+r()*.40);
    if(r()<.11)continue;
    const q=c.createLinearGradient(tx-tw,yy,tx+tw,yy-side*len);
    q.addColorStop(0,'#777971');q.addColorStop(.38,'#d9d9c5');q.addColorStop(.74,'#b8b4a0');q.addColorStop(1,'#55584f');
    c.beginPath();c.moveTo(tx-tw,yy);c.lineTo(tx+tw,yy);
    c.quadraticCurveTo(tx+tw*.82,yy-side*len*.62,tx+tw*.35,yy-side*len);
    c.quadraticCurveTo(tx-tw*.24,yy-side*len*(.87+r()*.14),tx-tw*.66,yy-side*len*.79);c.closePath();c.fillStyle=q;c.fill();
    c.strokeStyle='rgba(14,17,18,.77)';c.lineWidth=.22;c.stroke();
  }
  c.restore();
  c.beginPath();c.moveTo(-ww*.72,bottom*.64);c.quadraticCurveTo(0,bottom*1.18,ww*.66,bottom*.67);
  c.strokeStyle=ra(shade(pal.skin,.7),.69);c.lineWidth=.42;c.stroke();
  if(kind==='wide'||kind==='grin'){
    for(const side of [-1,1]){c.beginPath();c.moveTo(side*ww,corn);c.quadraticCurveTo(side*ww*1.17,corn-hh*.30,side*ww*1.12,corn-hh*.52);c.strokeStyle='rgba(4,5,8,.67)';c.lineWidth=.41;c.stroke();}
  }
  c.restore();
}
/**
 * Draws a face (pale corpse type / porcelain mask / doll) and returns the
 * world-space eye descriptors so hair/illumination layers can reference them.
 */
function drawFace(ink,spec,f) {
  const c=ink.c, g=spec.g, pal=spec.pal, rx=f.rx, ry=f.ry, tilt=f.tilt||0;
  const mask=f.style==='mask', closed=f.closed===true||spec.closed, agony=f.agony??spec.agony;
  const skin=f.skin||pal.skin, rand=mulberry32((g.seed^Math.round(f.cx*419+f.cy*109))>>>0);
  const asym=(rand()-.5)*.12, eyesOut=[];
  const tone=(v,a=1)=>ra(shade(skin,v),a);
  c.save();c.translate(f.cx,f.cy);c.rotate(tilt);
  // A narrow anatomical jaw, pronounced cheekbones and an asymmetric brow,
  // lit obliquely instead of as a flat cartoon oval.
  const head=()=>{c.beginPath();c.moveTo(-rx*.09,-ry);
    c.bezierCurveTo(rx*.53,-ry*1.04,rx*.99,-ry*.68,rx*.95,-ry*.23);
    c.bezierCurveTo(rx*.96,ry*.02,rx*.84,ry*.2,rx*.62,ry*.36);
    c.bezierCurveTo(rx*.56,ry*.55,rx*.58,ry*.68,rx*.34,ry*.87);
    c.quadraticCurveTo(rx*.04,ry*1.08,-rx*.28,ry*.92);
    c.bezierCurveTo(-rx*.53,ry*.72,-rx*.65,ry*.53,-rx*.66,ry*.31);
    c.bezierCurveTo(-rx*.92,ry*.13,-rx, -ry*.14,-rx*.99,-ry*.37);
    c.bezierCurveTo(-rx*.94,-ry*.78,-rx*.58,-ry*.98,-rx*.09,-ry);c.closePath();};
  const base=c.createLinearGradient(-rx*.75,-ry*.55,rx*.95,ry*.58);
  base.addColorStop(0,tone(1.12,.99));base.addColorStop(.29,tone(.94,.99));
  base.addColorStop(.62,tone(.60,.99));base.addColorStop(1,tone(.27,.98));
  head();c.fillStyle=base;c.fill();
  rimStroke(ink,head,mixc(pal.rim,[180,210,213],.25),.58,.57,.85);
  c.save();head();c.clip();
  const dab=(x,y,w,h,col,alpha)=>mistBlob(c,x*rx,y*ry,w*rx,h*ry,col,alpha);
  const hi=mixc(skin,[234,232,216],.30);
  dab(-.2,-.67,.63,.37,hi,.53);
  dab(-.73,-.02,.26,.39,[5,7,10],.72);
  dab(.73,.02,.24,.48,[3,4,7],.78);
  dab(-.57,.14,.26,.18,hi,.63);dab(.55,.15,.29,.20,hi,.31);
  dab(-.55,.42,.36,.29,[10,9,12],.83);dab(.48,.43,.36,.29,[4,6,10],.78);
  dab(-.07,.78,.34,.19,hi,.32);dab(.1,.92,.45,.16,[0,0,0],.40);
  // Skin/porcelain micro texture: deterministic layered stains, fine pores,
  // flaking glaze and broken vein-like lines. Clipped to the real head path.
  for(let i=0;i<65;i++){
    const x=(rand()-.5)*1.85,y=(rand()-.5)*1.93;
    dab(x,y,.035+rand()*.20,.025+rand()*.16,i%3===0?[50,43,52]:[29,34,37],.035+rand()*.18);
  }
  for(let i=0;i<560;i++){
    const x=(rand()-.5)*rx*2,y=(rand()-.5)*ry*2,r=.10+rand()*.26;
    c.fillStyle=i%4===0?ra(hi,.12+rand()*.25):'rgba(18,15,22,'+(.09+rand()*.23)+')';
    c.fillRect(x,y,r,r*(.6+rand()*1.2));
  }
  const nCracks=mask?18:12;
  for(let j=0;j<nCracks;j++){
    let x=(rand()-.5)*rx*1.8,y=(rand()-.5)*ry*1.6;
    const pts=[[x,y]],steps=3+Math.floor(rand()*4);
    for(let k=0;k<steps;k++){x+=(rand()-.48)*rx*.29;y+=ry*(.07+rand()*.10);pts.push([x,y]);}
    const path=()=>{c.beginPath();c.moveTo(...pts[0]);for(const pt of pts.slice(1))c.lineTo(...pt);};
    path();c.strokeStyle=ra(hi,mask?.48:.18);c.lineWidth=mask?.72:.40;c.stroke();
    c.save();c.translate(-.35,.28);path();c.strokeStyle=mask?'rgba(13,15,17,.86)':'rgba(22,32,39,.47)';c.lineWidth=mask?.47:.28;c.stroke();c.restore();
    const t=pts[Math.min(2,pts.length-1)];
    c.beginPath();c.moveTo(...t);c.lineTo(t[0]+(rand()-.5)*rx*.45,t[1]+ry*.13);c.strokeStyle='rgba(10,14,17,.46)';c.lineWidth=.27;c.stroke();
  }
  // Nose ridge and two deep nostrils; avoid the simple dot-nose look.
  dab(-.065,.07,.17,.36,hi,.65);dab(.14,.14,.15,.29,[7,10,14],.77);
  c.fillStyle='rgba(5,6,9,.92)';c.beginPath();
  c.moveTo(-rx*.05,ry*.12);c.bezierCurveTo(-rx*.10,ry*.20,-rx*.23,ry*.29,-rx*.16,ry*.35);
  c.quadraticCurveTo(-rx*.04,ry*.39,0,ry*.28);c.quadraticCurveTo(rx*.07,ry*.39,rx*.18,ry*.34);
  c.bezierCurveTo(rx*.2,ry*.26,rx*.08,ry*.18,-rx*.05,ry*.12);c.fill();
  // Shallow forehead grooves and deeper downward cheek creases.
  for(let k=0;k<4;k++){
    const y=-ry*(.73-k*.085),w=rx*(.49+k*.055);
    c.beginPath();c.moveTo(-w,y);c.quadraticCurveTo(-rx*.1,y-ry*.06,w*.85,y+ry*.022);
    c.strokeStyle=k%3===0?'rgba(140,15,25,0.7)':'rgba(20,21,25,.55)';c.lineWidth=.33;c.stroke();
  }
  for(const side of [-1,1]){
    for(let k=0;k<4;k++){
      c.beginPath();c.moveTo(side*rx*(.43+k*.061),ry*.18);c.bezierCurveTo(side*rx*(.67+k*.027),ry*.38,side*rx*.46,ry*.65,side*rx*(.26+k*.045),ry*.72);
      c.strokeStyle='rgba(15,17,22,'+(.32-k*.046)+')';c.lineWidth=.4;c.stroke();
    }
  }
  c.restore();
  // Eyes have distinct black cavities and visible irises, almost no bloom.
  const eyeN=f.eyeCount??g.eyeCount;
  const layout=eyeLayout(eyeN,rx,ry);
  const erBase=Math.min(rx,ry)*(f.eyeScale||.25);
  const styles=[g.eyeStyle,g.eyeStyle2,g.eyeStyle,g.eyeStyle2];
  const addEye=(ex,ey,erx,ery,style,i)=>{
    const eyeColor=(f.eyeCols&&f.eyeCols[i])||spec.eyeCol;
    c.save();c.translate(ex,ey);c.rotate((i%2===0?-1:1)*(.13+asym));
    const oval=()=>{c.beginPath();c.moveTo(-erx*1.43,-ery*.13);
      c.bezierCurveTo(-erx*.93,-ery*1.16,erx*.68,-ery*1.24,erx*1.30,-ery*.12);
      c.bezierCurveTo(erx*.96,ery*.94,-erx*.76,ery*1.15,-erx*1.43,-ery*.13);c.closePath()};
    mistBlob(c,0,.11*ery,erx*2.4,ery*2.1,[1,1,3],0.98);
    oval();c.fillStyle='#050609';c.fill();
    c.strokeStyle=tone(.87,.73);c.lineWidth=Math.max(.28,erx*.07);c.stroke();
    c.save();oval();c.clip();
    if(closed){c.strokeStyle=tone(.72,.9);c.lineWidth=Math.max(.5,erx*.16);c.beginPath();c.moveTo(-erx,-ery*.08);c.quadraticCurveTo(0,ery*.27,erx,-ery*.12);c.stroke();}
    else if(style==='white'||style==='bulge'){
      const ix=(g.gazeX||0)*erx*.38,iy=(g.gazeY||0)*ery*.40;
      const eg=c.createRadialGradient(-erx*.28,-ery*.35,.2,0,0,erx*1.24);
      eg.addColorStop(0,'#e4e2cf');eg.addColorStop(.5,'#a9b1ae');eg.addColorStop(1,'#3b4448');
      c.fillStyle=eg;c.beginPath();c.ellipse(0,0,erx*.93,ery*.73,0,0,TAU);c.fill();
      for(let n=0;n<9;n++){const a=n*TAU/9+asym;c.strokeStyle='rgba(73,34,44,.62)';c.lineWidth=.22;c.beginPath();c.moveTo(Math.cos(a)*erx*.89,Math.sin(a)*ery*.68);c.lineTo(Math.cos(a)*erx*.53+.2,Math.sin(a)*ery*.34);c.stroke();}
      c.fillStyle='#161b20';c.beginPath();c.arc(ix,iy,erx*.33,0,TAU);c.fill();
      c.strokeStyle=ra(eyeColor,.65);c.lineWidth=.28;c.stroke();
      c.fillStyle='#020307';c.beginPath();c.arc(ix,iy,erx*.17,0,TAU);c.fill();
      glowDot(ink,ix-erx*.14,iy-ery*.15,Math.max(.24,erx*.18),eyeColor,.82);
    }else if(style==='slit'){
      c.fillStyle=ra(eyeColor,.83);c.beginPath();c.ellipse(0,0,erx*.16,ery*.60,-.09,0,TAU);c.fill();
      glowDot(ink,0,0,Math.max(.28,erx*.16),eyeColor,.72);
    }else{
      // Tiny pupils suspended in impossibly deep sockets.
      glowDot(ink,erx*(style==='void'?.22:(g.gazeX||0)*.28),-ery*.12,Math.max(.39,erx*(style==='void'?.23:.37)),eyeColor,.93);
    }
    c.restore();
    c.beginPath();c.moveTo(-erx*1.38,-ery*.2);c.quadraticCurveTo(-erx*.17,-ery*1.38,erx*1.30,-ery*.19);
    c.strokeStyle='rgba(4,6,9,.89)';c.lineWidth=Math.max(.42,erx*.16);c.stroke();
    c.beginPath();c.moveTo(-erx*1.1,ery*.42);c.quadraticCurveTo(0,ery*1.10,erx*.95,ery*.36);
    c.strokeStyle=tone(.92,.44);c.lineWidth=.34;c.stroke();c.restore();
    if(!closed&&eyeCountTrail(i,spec))tearStreak(c,ex+erx*.10,ey+ery*.59,ry*(.38+(i%3)*.07),erx*.21,[9,12,17],.72);
    eyesOut.push({x:f.cx+Math.cos(tilt)*ex-Math.sin(tilt)*ey,y:f.cy+Math.sin(tilt)*ex+Math.cos(tilt)*ey,r:erx,style});
  };
  for(let i=0;i<layout.length;i++){
    let ex=layout[i][0]*(f.eyeSpread||1),ey=layout[i][1]+(i%2?1:-1)*asym*ry;
    let er=erBase*(i>=2?.70:1)*(1+(i%2?asym:-asym));
    addEye(ex,ey,er,er*(i%2?.88:1.04),(f.eyeStyles&&f.eyeStyles[i])||styles[i%styles.length]||'void',i);
  }
  const extra=f.extraEyes||0;
  for(let i=0;i<extra;i++){
    const a=i*TAU/extra+.6+(g.idx%5)*.17;
    const er=erBase*(.46+(i%3)*.12);
    addEye(Math.cos(a)*rx*.75,Math.sin(a)*ry*.65,er,er*.94,i%2?'void':'pin',i+4);
  }
  // Mouth: keep the identifying expression (sealed, stretched, grinning)
  // but deepen the surrounding cheeks and add a contrasting lower lip.
  if(f.mouth!==false){
    const my=ry*(f.mouthY??.54),mw=rx*(f.mouthScale||.74);
    mistBlob(c,0,my,mw*1.10,ry*.21,[9,9,12],.62);
    let kind=f.mouth||g.mouth;
    if(kind==='none'||kind==='stitch'||kind==='o')kind='jagged';
    drawMouth(ink,spec,asym*rx*.5,my,mw,kind,{agony});
  }
  c.restore();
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

function drawHand(ink,x,y,ang,len,pal,alpha=.95,fingers=4){
  const c=ink.c,skin=pal.skin;c.save();c.translate(x,y);c.rotate(ang);
  const pg=c.createLinearGradient(-len*.18,-len*.15,len*.21,len*.15);pg.addColorStop(0,ra(shade(skin,.34),alpha));pg.addColorStop(.45,ra(shade(skin,.9),alpha));pg.addColorStop(1,ra(shade(skin,.36),alpha));
  c.beginPath();c.ellipse(-len*.065,0,len*.22,len*.155,0,0,TAU);c.fillStyle=pg;c.fill();
  for(let i=0;i<fingers;i++){
    const t=fingers===1?.5:i/(fingers-1),a=(t-.5)*1.28;
    const fl=len*(.75+.42*Math.sin(t*Math.PI));
    const p0=[0,(t-.5)*len*.22],p1=[Math.cos(a)*fl*.39,Math.sin(a)*fl*.42],p2=[Math.cos(a)*fl*.72,Math.sin(a*1.45)*fl*.8],p3=[Math.cos(a*1.13)*fl*.91,Math.sin(a*1.75)*fl*.99];
    const path=()=>{c.beginPath();c.moveTo(...p0);c.lineTo(...p1);c.lineTo(...p2);c.lineTo(...p3);};
    path();c.strokeStyle='rgba(1,2,5,.97)';c.lineWidth=Math.max(1.5,len*.133);c.stroke();
    path();c.strokeStyle=ra(shade(skin,.63),alpha);c.lineWidth=Math.max(.7,len*.085);c.stroke();
    c.save();c.translate(-.22,-.18);path();c.strokeStyle=ra(shade(skin,1.12),alpha*.62);c.lineWidth=.42;c.stroke();c.restore();
    for(const p of [p1,p2]){c.fillStyle=ra(shade(skin,.42),alpha);c.beginPath();c.ellipse(...p,len*.052,len*.045,a,0,TAU);c.fill();}
    const na=Math.atan2(p3[1]-p2[1],p3[0]-p2[0]),nx=p3[0]+Math.cos(na)*len*.14,ny=p3[1]+Math.sin(na)*len*.14;
    c.beginPath();c.moveTo(p3[0]-.49*Math.sin(na),p3[1]+.49*Math.cos(na));c.lineTo(nx,ny);c.lineTo(p3[0]+.49*Math.sin(na),p3[1]-.49*Math.cos(na));c.closePath();c.fillStyle=ra([12,15,17],alpha);c.fill();
    c.strokeStyle=ra([137,148,146],.43*alpha);c.lineWidth=.26;c.stroke();
  }
  c.restore();
}

/* --------------------------- ARCHETYPES ---------------------------------- */

// Engraved highlights, depth and matted textile fibers on clothing.
function clothRelief(c,shape,cx,y,h,w,pal,seed){
  const r=mulberry32(seed>>>0);c.save();shape();c.clip();
  for(let j=0;j<15;j++){
    const fx=cx+(j-7)*w/14,fy=y+8+r()*h*.09,ex=fx+(r()-.5)*w*.22;
    const bend=(r()-.5)*w*.34;
    const g=c.createLinearGradient(fx-2,0,fx+3,0);g.addColorStop(0,ra([0,0,0],0));g.addColorStop(.38,ra([0,0,0],.59));g.addColorStop(.65,ra(pal.rim,.25));g.addColorStop(1,ra(pal.rim,0));
    c.strokeStyle=g;c.lineWidth=3+r()*4;c.beginPath();c.moveTo(cx+(fx-cx)*.24,fy);c.bezierCurveTo(fx+bend,fy+h*.22,ex-bend,fy+h*.68,ex,fy+h);c.stroke();
  }
  for(let i=0;i<420;i++){
    const x=cx+(r()-.5)*w*1.4,yy=y+r()*h;
    c.fillStyle=i%5===0?ra(pal.rim,.17):'rgba(0,0,0,.23)';c.fillRect(x,yy,.18+r()*.40,.25+r()*.95);
  }
  c.restore();
}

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
  drawHair(ink, spec, { seed: g.seed ^ 0x1a2b, count: 82, cx, cy: headY - 1, rx: hrx * 1.12, ry: hry * 1.02, len: VH * 0.72 * (0.7 + 0.5 * g.hairLen), spread: 18, thick: 1.35 });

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
  rimStroke(ink, bodyPath, pal.rim, 0.48, .72, 1.3);
  clothRelief(c,bodyPath,cx,topY,100,61,pal,g.seed^0x8c21);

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
    const locks = 17;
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
    for(let k=0;k<13;k++){
      const f=k/12,sx=cx+side*hrx*(.13+f*1.0),sy=headY-hry*(.98-.23*f);
      const ex=cx+side*(hrx*(.72+f*.69)+Math.sin(k*1.3)*1.9),ey=headY+hry*(1.20+f*.92);
      const w=2.6+Math.sin(f*Math.PI)*3.9;
      const grad=c.createLinearGradient(sx-w,0,sx+w,0);
      grad.addColorStop(0,ra(pal.hair,1));grad.addColorStop(.5,ra(mixc(pal.hair,pal.hairHi,.18),.99));grad.addColorStop(1,ra(pal.hair,1));
      c.beginPath();c.moveTo(sx-w*.53,sy);c.bezierCurveTo(sx+side*2-w,sy+12,ex-w*.65,ey-18,ex,ey);
      c.bezierCurveTo(ex+w*.65,ey-18,sx+side*2+w,sy+12,sx+w*.53,sy);c.closePath();c.fillStyle=grad;c.fill();
      c.beginPath();c.moveTo(sx+.3,sy+2);c.bezierCurveTo(sx+side*2,sy+12,ex-.22,ey-14,ex,ey-2);c.strokeStyle=ra(pal.hairHi,.27);c.lineWidth=.35;c.stroke();
    }
    c.restore();
    drawHair(ink, spec, { seed: g.seed ^ 0x2c3d, count: 22, cx, cy: headY - 2, rx: hrx * 0.96, ry: hry * 0.96, len: hry * 2.3, spread: 5, thick: 1.1 });
    // re-light the visible eye peeking through the strands
    const vis = eyeInfo.find((e) => Math.sign(e.x - cx) === -side) || eyeInfo[0];
    if (vis && !spec.closed) glowDot(ink, vis.x, vis.y, Math.max(0.7, vis.r * 0.5), spec.eyeCol, 0.9);
  } else {
    drawHair(ink, spec, { seed: g.seed ^ 0x2c3d, count: 7, cx, cy: headY - 2, rx: hrx * 1.02, ry: hry * 1.0, len: hry * 2.2, spread: 13, thick: 0.95 });
    // the face emerges clearly from between the locks — eyes shine through
    for (const e of eyeInfo) if(!spec.closed) glowDot(ink, e.x, e.y, Math.max(0.7, e.r * 0.42), spec.eyeCol, 0.75);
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
    rimStroke(ink, cloak, pal.rim, 0.55, .79, 1.5);
    clothRelief(c,cloak,cx,26,94,64,pal,spec.g.seed^0xaa23);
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
  rimStroke(ink, cloak, pal.rim, 0.55, .79, 1.5);
    clothRelief(c,cloak,cx,26,94,64,pal,spec.g.seed^0xaa23);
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
    c.strokeStyle = 'rgba(2,2,4,0.95)'; c.lineWidth = 5.1;
    c.beginPath(); c.moveTo(bx, VH * 0.55); c.quadraticCurveTo(kx, ky, hx, hy); c.stroke();
    c.strokeStyle = ra(shade(pal.skin, 0.43), 0.93); c.lineWidth = 2.9;
    c.beginPath(); c.moveTo(bx, VH * 0.55); c.quadraticCurveTo(kx, ky, hx, hy); c.stroke();
    c.strokeStyle=ra(shade(pal.skin,.95),.52);c.lineWidth=.65;c.beginPath();c.moveTo(bx-.2,VH*.55-.2);c.quadraticCurveTo(kx-.4,ky-.6,hx,hy);c.stroke();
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
    if(!spec.closed) glowDot(ink, miss * 9.9, -1.4, 0.85, spec.eyeCol, 0.7);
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
    if(!spec.closed) glowDot(ink, cx + Math.cos(tilt) * vis, cy + Math.sin(tilt) * vis - 1.8, 1.15, spec.eyeCol, 0.95);
  } else {
    // peeking face gripping the bottom edge with long fingers
    drawFace(ink, spec, { cx, cy: cy + 2, rx: 20.5, ry: 24.5, tilt, skin: mixc(pal.skin, [0, 0, 0], 0.12), style: 'pale', mouthScale: 0.7, eyeScale: 0.24 });
    drawHand(ink, cx - 25, cy + 21, -Math.PI * 0.44, 17, pal, 0.92, 4);
    drawHand(ink, cx + 25, cy + 21, -Math.PI * 0.56, 17, pal, 0.88, 4);
    drawHair(ink, spec, { seed: g.seed ^ 0x2f2f, count: 14, cx, cy: cy - 3, rx: 21, ry: 24, len: 28, spread: 19, thick: 1.05 });
  }
}

function drawBeast(ink,spec){
  const c=ink.c,pal=spec.pal,g=spec.g,r=spec.rng,VH=spec.VH;
  const cx=50+(r()-.5)*5,skin=mixc(pal.skin,[44,53,57],.37),tilt=g.headTilt*.65+.10;
  const col=(v,a=1)=>ra(shade(skin,v),a);
  const joint=(x,y,rx,ry,angle)=>{c.save();c.translate(x,y);c.rotate(angle);
    const gr=c.createRadialGradient(-rx*.32,-ry*.24,.1,0,0,Math.max(rx,ry));
    gr.addColorStop(0,col(1.16));gr.addColorStop(.50,col(.70));gr.addColorStop(1,col(.23));
    c.beginPath();c.ellipse(0,0,rx,ry,0,0,TAU);c.fillStyle=gr;c.fill();c.restore();};
  // Elongated, articulated skeleton arms: higher shoulder on one side.
  for(const side of [-1,1]){
    const sy=37+(side===1?5:-3),sx=cx+side*16,ex=cx+side*(29+r()*3),ey=73+(side===1?6:-4),hx=cx+side*(22+r()*3),hy=105+(side===1?-4:2);
    const arm=()=>{c.beginPath();c.moveTo(sx-side*4,sy-3);c.bezierCurveTo(sx+side*8,sy-3,ex+side*6,ey-12,ex+side*4,ey);
      c.bezierCurveTo(ex+side*5,ey+10,hx+side*3,hy-8,hx+side*2,hy);
      c.lineTo(hx-side*2,hy+1);c.bezierCurveTo(hx-side*3,hy-8,ex-side*4,ey+12,ex-side*3,ey);
      c.bezierCurveTo(ex-side*3,ey-13,sx-side*5,sy+6,sx-side*4,sy-3);c.closePath();};
    const gr=c.createLinearGradient(Math.min(sx,ex)-5,sy,Math.max(sx,ex)+6,ey);
    gr.addColorStop(0,col(.20));gr.addColorStop(.36,col(.95));gr.addColorStop(.66,col(.64));gr.addColorStop(1,col(.24));
    arm();c.fillStyle=gr;c.fill();rimStroke(ink,arm,pal.rim,.35,.55,.7);
    joint(ex,ey,4.3,5.2,side*.5);
    c.beginPath();c.moveTo(sx,sy+4);c.quadraticCurveTo(ex,ey-12,ex,ey);c.quadraticCurveTo(ex+side*2,ey+10,hx,hy-3);
    c.strokeStyle=col(1.05,.60);c.lineWidth=.62;c.stroke();
    drawHand(ink,hx,hy,side>0?Math.PI*.39:Math.PI*.63,19,pal,.96,5);
  }
  // Concave chest and predatory silhouette, not a round torso.
  const torso=()=>{c.beginPath();c.moveTo(cx-7,21);c.bezierCurveTo(cx-16,24,cx-24,32,cx-20,46);
    c.bezierCurveTo(cx-18,56,cx-11,67,cx-8,83);c.quadraticCurveTo(cx-16,97,cx-11,110);
    c.lineTo(cx-20,121);c.lineTo(cx-5,114);c.lineTo(cx-2,VH-3);c.lineTo(cx+7,113);c.lineTo(cx+16,120);
    c.quadraticCurveTo(cx+12,104,cx+10,95);c.bezierCurveTo(cx+7,80,cx+13,68,cx+17,55);
    c.bezierCurveTo(cx+29,35,cx+19,25,cx+8,23);c.closePath();};
  const bg=c.createLinearGradient(cx-20,23,cx+25,75);
  bg.addColorStop(0,col(.40));bg.addColorStop(.29,col(.99));bg.addColorStop(.56,col(.60));bg.addColorStop(1,col(.23));
  torso();c.fillStyle=bg;c.fill();rimStroke(ink,torso,pal.rim,.4,.54,1.0);
  c.save();torso();c.clip();
  mistBlob(c,cx-1,74,11,23,[0,2,5],.79);
  mistBlob(c,cx+5,51,8,18,[6,10,13],.66);
  for(let i=0;i<7;i++){
    const y=40+i*5.6,w=17-i*.94;
    for(const side of [-1,1]){
      const rib=()=>{c.beginPath();c.moveTo(cx+side*2.1,y-2);c.bezierCurveTo(cx+side*w*.46,y-5,cx+side*w,y-2,cx+side*w*.91,y+1.9);c.quadraticCurveTo(cx+side*w*.58,y+5,cx+side*4.1,y+5.1);};
      rib();c.strokeStyle=col(.20,.94);c.lineWidth=2.6-i*.15;c.stroke();
      c.save();c.translate(-.25,-.65);rib();c.strokeStyle=col(i%3===0?1.25:1.07,.89);c.lineWidth=1.1-i*.06;c.stroke();c.restore();
    }
  }
  for(let i=0;i<10;i++){const y=39+i*5.8;mistBlob(c,cx+.2*Math.sin(i),y,2.3,2,skin,.48);}
  for(let i=0;i<90;i++){const x=cx+(r()-.5)*36,y=47+r()*69;mistBlob(c,x,y,.3+r()*2,.5+r()*1.3,[10,17,18],.11+r()*.22);}
  c.restore();
  // Head pushed forward and crooked neck.
  joint(cx-1,31,9,15,-.27);
  drawFace(ink,spec,{cx:cx+1,cy:27,rx:16.3,ry:21.6,tilt,skin:mixc(skin,pal.skin,.36),style:'pale',
    mouthScale:.86,mouth:g.mouth==='none'?'jagged':g.mouth,eyeScale:.27,mouthY:.56});
  if(g.variant%2===0)drawHair(ink,spec,{seed:g.seed^0x7c7c,count:15,cx:cx+1,cy:13,rx:12,ry:9,len:17,spread:20,thick:.75});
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
  mistBlob(c, cx, cy, 46, 34, pal.mist, 0.075);

  // A central full skull, surrounded by six disembodied, skewed faces.
  // Draw smaller heads first; each uses its own face-space transform.
  const faces=4+(g.idx%3);
  for(let i=faces-1;i>=0;i--){
    const a=i*TAU/Math.max(1,faces-1)+.65+(g.seed%13)*.045;
    const d=i===0?0:26+rng()*8;
    const fx=cx+Math.cos(a)*d,fy=cy+Math.sin(a)*d*.81-(i===0?6:0);
    const fr=i===0?17.3:8.5+rng()*2.2;
    c.save();c.globalAlpha=i===0?1:.87;
    drawFace(ink,spec,{cx:fx,cy:fy,rx:fr,ry:fr*1.25,tilt:i===0?g.headTilt*.45:(i%2?-1:1)*(.19+rng()*.32),
      skin:shade(pal.skin,i===0?1:.73),style:i%3===1?'mask':'pale',eyeCount:i===0?Math.max(2,g.eyeCount):2,
      eyeStyles:i===0?['void','white','pin','slit']:['void','pin'],eyeScale:.27,
      mouth:i===0?(g.mouth==='none'?'wide':g.mouth):(i%2?'o':'jagged'),mouthScale:.76});
    c.restore();
  }
  // bottom dissolve (handled globally)
}

/* --------------------------- MAIN SPRITE ENTRY --------------------------- */

export function makeGhostSprite(g, frame = 'idle') {
  const base = HORROR_IMG[g.bodyType];
  if (base && base.ok) {
    try { return makeHorrorSprite(g, frame, base); } catch (e) { /* fall back to procedural */ }
  }
  return makeProceduralGhostSprite(g, frame);
}

function makeProceduralGhostSprite(g, frame = 'idle') {
  const dims = SPRITE_DIMS[g.bodyType] || SPRITE_DIMS.wispy;
  const W = dims[0], H = dims[1];
  const cv = makeCanvas(W, H);
  const ctx = cv.getContext('2d');
  const ecv = makeCanvas(W, H);
  const ectx = ecv.getContext('2d');
  const S = W / 100;
  const VH = H / S;
  const pal = PALETTES[(g.palIdx || 0) % PALETTES.length];
  const salt = 0x1b873593; // identical anatomy in idle/blink/agony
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
    mistBlob(ctx, mx, my, 24 + rng() * 18, 20 + rng() * 16, pal.mist, 0.028 + rng() * 0.045);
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
    const from = VH * 0.73;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const gd = ctx.createLinearGradient(0, from, 0, VH);
    gd.addColorStop(0, 'rgba(0,0,0,0)');
    gd.addColorStop(0.5, 'rgba(0,0,0,0.17)');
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
  for (let i = 0; i < Math.round(W*H*.055); i++) {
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
  // Low-amplitude procedural weathering on the rendered form itself.
  // Correlated noise gives fabric and bone a tangible, non-flat surface.
  const img = ctx.getImageData(0, 0, W, H);
  const hash=(x,y)=>{let a=Math.imul(x+g.seed,0x45d9f3b)^Math.imul(y+17,0x27d4eb2d);a=Math.imul(a^(a>>>16),0x7feb352d);return ((a^(a>>>15))>>>0)/4294967295;};
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=(y*W+x)*4;if(img.data[i+3]<65)continue;
    const coarse=hash(x>>3,y>>3)-.5,grain=hash(x,y)-.5,mid=hash(x>>1,y>>1)-.5;
    const m=1+.13*coarse+.065*mid+.065*grain;
    for(let k=0;k<3;k++)img.data[i+k]=clamp(img.data[i+k]*m,0,255);
  }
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
  ctx.shadowColor = 'rgba(151,177,181,0.23)';
  ctx.shadowBlur = Math.max(3, W * 0.017);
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

