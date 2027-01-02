// KANKERI PARK!! v1 — shared configuration, tuning & map data
// Units: meters. x = east(+), z = south(+). North = -z.

export const PARK = {
  halfW: 25.0,      // playable half width (x in [-25, 25])
  halfD: 19.0,      // playable half depth (z in [-19, 19])
  fenceX: 25.45,
  fenceZ: 19.45,
  plazaR: 8.3,
  circleR: 2.8,
};

// Chalk prison (captured zone), right beside the center circle (west side)
export const PRISON = { x1: -7.1, x2: -4.1, z1: -2.1, z2: 2.1, cx: -5.6, cz: 0 };

// Seats for captured hiders inside the prison chalk box
export const PRISON_SEATS = [
  { x: -6.35, z: -1.35 }, { x: -6.35, z: -0.45 }, { x: -6.35, z: 0.45 }, { x: -6.35, z: 1.35 },
  { x: -5.25, z: -1.35 }, { x: -5.25, z: -0.45 }, { x: -5.25, z: 0.45 },
];
// Where freed hiders pop out after the can is kicked
export const FREED_SPOTS = [
  { x: -4.0, z: -2.9 }, { x: -5.4, z: -2.9 }, { x: -6.8, z: -2.9 },
  { x: -4.0, z: 2.9 }, { x: -5.4, z: 2.9 }, { x: -6.8, z: 2.9 },
  { x: -7.8, z: 0.0 },
];

// Bush / conceal zones: crouching inside hides a hider (leaves rustle when moving)
export const BUSH_ZONES = [
  { id: 'slideBush', name: 'すべり台横の植え込み', x1: 3.45, z1: -18.3, x2: 4.85, z2: -16.9 },
  { id: 'gymBushA', name: 'ジャングルジム裏', x1: 22.05, z1: -1.5, x2: 23.35, z2: -0.2 },
  { id: 'gymBushB', name: '鉄棒裏の植え込み', x1: 21.8, z1: 4.95, x2: 23.1, z2: 6.25 },
  { id: 'bikeBushA', name: '自販機裏の植え込み', x1: 18.9, z1: 16.85, x2: 20.2, z2: 18.15 },
  { id: 'bikeBushB', name: '自転車置き場の植え込み', x1: 13.35, z1: 16.95, x2: 14.65, z2: 18.2 },
  { id: 'trellis', name: '藤棚の下', x1: -0.95, z1: 15.45, x2: 0.95, z2: 16.75 },
  { id: 'hedgeBush1', name: 'L字生け垣（西）', x1: -19.72, z1: 12.35, x2: -18.3, z2: 14.2 },
  { id: 'hedgeBush2', name: 'L字生け垣（東）', x1: -15.45, z1: 11.55, x2: -13.55, z2: 13.45 },
  { id: 'hedgeBush3', name: '生け垣の角', x1: -9.55, z1: 13.45, x2: -7.95, z2: 15.1 },
  { id: 'swingBush', name: 'ブランコ裏の植え込み', x1: -13.8, z1: -18.2, x2: -12.4, z2: -16.85 },
];
export const BUSH_BY_ID = Object.fromEntries(BUSH_ZONES.map(b => [b.id, b]));

// AI hiding spots (2 per landmark = 16). bush:true → crouch here to be concealed.
export const HIDE_SPOTS = [
  // 1 North: slide & sandbox
  { id: 'slide-under', lm: 0, x: -1.2, z: -16.2, bush: false, label: 'すべり台のトンネル下' },
  { id: 'slide-bush', lm: 0, x: 4.15, z: -17.6, bush: true, label: 'すべり台横の植え込み' },
  // 2 NE: restroom & fountain
  { id: 'wc-in', lm: 1, x: 18.3, z: -14.9, bush: false, label: 'トイレの中' },
  { id: 'wc-back', lm: 1, x: 17.2, z: -17.0, bush: false, label: 'トイレ裏' },
  // 3 East: jungle gym & bars
  { id: 'gym-a', lm: 2, x: 22.7, z: -0.85, bush: true, label: 'ジャングルジム裏' },
  { id: 'gym-b', lm: 2, x: 22.45, z: 5.6, bush: true, label: '鉄棒裏の植え込み' },
  // 4 SE: bikes & vending
  { id: 'bike-a', lm: 3, x: 19.55, z: 17.5, bush: true, label: '自販機裏の植え込み' },
  { id: 'bike-b', lm: 3, x: 14.0, z: 17.6, bush: true, label: '自転車置き場の植え込み' },
  // 5 South: benches, notice board, wisteria trellis
  { id: 'board-back', lm: 4, x: -5.2, z: 18.25, bush: false, label: '掲示板の裏' },
  { id: 'trellis', lm: 4, x: 0.0, z: 16.1, bush: true, label: '藤棚の下' },
  // 6 SW: L-shaped hedges
  { id: 'hedge-1', lm: 5, x: -19.0, z: 13.3, bush: true, label: 'L字生け垣（西）' },
  { id: 'hedge-2', lm: 5, x: -14.5, z: 12.55, bush: true, label: 'L字生け垣（東）' },
  // 7 West: shed & tires
  { id: 'shed-in', lm: 6, x: -20.95, z: 0.9, bush: false, label: '倉庫の中' },
  { id: 'shed-back', lm: 6, x: -23.65, z: 0.3, bush: false, label: '倉庫の裏' },
  // 8 NW: giant zelkova & swings
  { id: 'tree-back', lm: 7, x: -19.55, z: -16.45, bush: false, label: 'ケヤキの木の裏' },
  { id: 'swing-bush', lm: 7, x: -13.1, z: -17.55, bush: true, label: 'ブランコ裏の植え込み' },
];

export const LANDMARKS = [
  { id: 'slide', name: 'すべり台＆砂場', icon: '🛝', cx: 0.6, cz: -15.6 },
  { id: 'restroom', name: '公衆トイレ＆水飲み場', icon: '🚻', cx: 17.0, cz: -14.2 },
  { id: 'gym', name: 'ジャングルジム＆鉄棒', icon: '🤸', cx: 20.8, cz: 0.2 },
  { id: 'bikes', name: '自転車置き場＆自販機', icon: '🚲', cx: 17.5, cz: 14.8 },
  { id: 'south', name: 'ベンチ＆掲示板＆藤棚', icon: '🪑', cx: 0.0, cz: 15.8 },
  { id: 'hedges', name: 'L字生け垣', icon: '🌿', cx: -16.0, cz: 12.6 },
  { id: 'shed', name: '町内倉庫＆タイヤ跳び', icon: '🏚️', cx: -20.5, cz: 0.6 },
  { id: 'tree', name: 'ケヤキの木＆ブランコ', icon: '🌳', cx: -16.5, cz: -15.2 },
];

// Oni patrol waypoints (ring, all > 10m from center so CPU Oni never camps)
export const ONI_PATROL = [
  { x: 0.0, z: -11.6 }, { x: 10.2, z: -10.2 }, { x: 12.6, z: 0.5 }, { x: 10.4, z: 10.8 },
  { x: 0.4, z: 11.7 }, { x: -10.4, z: 11.2 }, { x: -12.4, z: 1.4 }, { x: -10.8, z: -10.6 },
];
// Extra "flush" look-around points near the landmarks
export const ONI_FLUSH = [
  { x: 1.4, z: -12.9 }, { x: 13.6, z: -11.2 }, { x: 17.6, z: 2.2 }, { x: 12.2, z: 13.2 },
  { x: 0.0, z: 12.9 }, { x: -11.6, z: 10.2 }, { x: -16.6, z: 3.4 }, { x: -13.0, z: -13.4 },
];

export const TUNE = {
  // --- v3 balance: hider sprint is nearly oni speed; being called is no longer a death sentence ---
  hider: { walk: 3.65, sprint: 5.75, crouch: 1.95, boostMul: 1.28, radius: 0.40, accel: 24 },
  oni: { walk: 4.05, sprint: 5.85, radius: 0.48, accel: 22 },
  can: {
    radius: 0.15, gravity: 19, restitution: 0.52, friction: 2.4, rollFriction: 2.1,
    kickSpeed: 12.6, kickUp: 4.8, pickupDist: 1.4, returnR: 2.6,
  },
  vision: {
    halfAngle: 38 * Math.PI / 180,
    halfAngleSearch: 50 * Math.PI / 180,
    range: 14,
    range2OniMul: 0.85,
    campRangeMul: 0.8,
    lockTime: 0.45,
    lockTimeBig1Oni: 0.38,
    lockTime2Oni: 0.55,
    lockDecay: 1.8,
    concealSenseR: 2.3,
    searchRevealR: 8.5,   // v3: while サーチ (radar pulse) is active, concealed hiders within this radius are sensed
    searchMul: 1.4,
    searchDur: 1.4,
    searchCd: 5.0,
  },
  call: { dur: 3.6, secureR: 4.1, cpuSecureR: 3.6, cpuReact: 0.3, calledSlow: 0.96 },
  // v3: sprint footsteps (ripples) are also HEARD by the Oni (CPU Oni investigates; the human Oni gets a 👂 hint)
  hearing: { oniSprintR: 6.5, dur: 1.5 },
  // v3 AI fairness knobs: guard ring around the can while prisoners wait; one rescuer at a time
  ai: { guardRing: 8.4, guardSpeed: 1.0, guardOni0Only: true, rescueOniDist: 7.2, rescueNearest: 5.2, rescueOne: true, rescueClaimT: 9, rescueLead: 1.5, snoopDist: 4.8 },
  // v3 per-match-size balance tiers (read by computeRules). base = 4〜5人1鬼 (no tier).
  base: { speedMul: 0.985, lockTime: 0.45, rangeMul: 1, timeLimit: 180 },          // 5人1鬼 (default)
  small: { speedMul: 0.92, lockTime: 0.45, rangeMul: 0.9, timeLimit: 180 },        // 4人1鬼 (3 hiders vs 1 oni)
  big1: { speedMul: 1.05, lockTime: 0.30, rangeMul: 1.08, timeLimit: 210 },        // 6〜7人1鬼
  big8: { speedMul: 1.07, lockTime: 0.30, rangeMul: 1.12, timeLimit: 210 },        // 8人1鬼
  two: { speedMul: 0.8, lockTime: 0.42, rangeMul: 0.85, boostTime: 4.0, timeLimit: 165 },       // 4〜6人2鬼
  twoBig: { speedMul: 0.93, lockTime: 0.42, rangeMul: 0.9, boostTime: 4.0, timeLimit: 180 },    // 7〜8人2鬼
  camp: { nearR: 6, bothR: 8, limit: 8, decay: 0.6, releaseAt: 4.5, cap: 12 },
  kick: { dist: 1.9, boost1: 3.5, boost2: 4.0, grace: 1.2 },
  hideTime: 4.2,
  hiderEyeRange: 15,
  rippleRadius: 16,
};

export const HIDER_NAMES = ['たける', 'みなみ', 'はると', 'ゆい', 'そうた', 'あおい', 'ひなた'];

// Cute everyday kid outfits (shirt, shorts, hair, cap?, pigtails?, bag?)
export const KID_LOOKS = [
  { shirt: 0xffd23f, pants: 0x2f4b7c, hair: 0x2b1d12, skin: 0xffd9b0, cap: 0xe8483f, pigtail: false, bag: null, sneaker: 0xffffff },
  { shirt: 0x4aa3f0, pants: 0x33363d, hair: 0x1e1a18, skin: 0xf7c99b, cap: null, pigtail: false, bag: 0xe23d3d, sneaker: 0xf2f2f2 },
  { shirt: 0x6fcf6a, pants: 0x6b4a2b, hair: 0x3a2617, skin: 0xffd9b0, cap: 0x3d7fe0, pigtail: false, bag: null, sneaker: 0xf4f4f4 },
  { shirt: 0xff8fb1, pants: 0x5a4b8a, hair: 0x3b2314, skin: 0xffe0c0, cap: null, pigtail: true, bag: null, sneaker: 0xfff0f5 },
  { shirt: 0xff9a3c, pants: 0x3a5a40, hair: 0x221712, skin: 0xf3c391, cap: 0x2f9e6e, pigtail: false, bag: null, sneaker: 0xffffff },
  { shirt: 0xf5f1e6, pants: 0x2b5f8a, hair: 0x2c1e16, skin: 0xffd9b0, cap: null, pigtail: false, bag: 0x2d6cdf, sneaker: 0xff6b6b },
  { shirt: 0xa77bf0, pants: 0x30323a, hair: 0x2e1d12, skin: 0xffd9b0, cap: null, pigtail: true, bag: null, sneaker: 0xf5f5f5 },
];

// Reinforcement labels for captured hiders in prison (no emoji dependency, drawn in world)
export const ONI_SKINS = {
  tactical: { label: '特殊部隊・潜入捜査官風', stamp: '確保完了。', sub: 'TARGET SECURED', glow: 0x1fc8f5, glowHex: '#1fc8f5' },
  sengoku: { label: '戦国武将・忍者風', stamp: '御用！', sub: 'GOT YOU!', glow: 0xff9422, glowHex: '#ff9422' },
};

export const TOD_KEYS = ['sunset', 'day', 'twilight'];
export const TOD_LABELS = { sunset: '夕暮れ', day: '放課後の快晴', twilight: '街灯トワイライト' };
export const CAMERA_LABELS = { overhead: '斜め見下ろし', chase: '三人称バック' };
export const ROLE_LABELS = { hider: '隠れ側', oni: '鬼' };

export function tierFor(settings) {
  const n = settings.count, two = settings.oniCount === 2;
  if (two) return n >= 7 ? { id: 'twoBig', ...TUNE.twoBig } : { id: 'two', ...TUNE.two };
  if (n >= 8) return { id: 'big8', ...TUNE.big8 };
  if (n >= 6) return { id: 'big1', ...TUNE.big1 };
  if (n <= 4) return { id: 'small', ...TUNE.small };
  return { id: 'base', ...TUNE.base };
}

export function computeRules(settings) {
  const n = settings.count;
  const two = settings.oniCount === 2;
  const v = TUNE.vision;
  const t = tierFor(settings);
  return {
    tier: t.id,
    timeLimit: t.timeLimit,
    lockTime: t.lockTime,
    range: v.range * t.rangeMul,
    oniSpeedMul: t.speedMul,
    boostTime: two ? TUNE.kick.boost2 : TUNE.kick.boost1,
    hiderCount: n - settings.oniCount,
    oniCount: settings.oniCount,
  };
}

export function insideBush(x, z) {
  for (const b of BUSH_ZONES) {
    if (x >= b.x1 && x <= b.x2 && z >= b.z1 && z <= b.z2) return b;
  }
  return null;
}

export function dist2(ax, az, bx, bz) {
  const dx = ax - bx, dz = az - bz;
  return dx * dx + dz * dz;
}
export function dist(ax, az, bx, bz) { return Math.sqrt(dist2(ax, az, bx, bz)); }
export function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
export function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
export function angleDiff(a, b) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
