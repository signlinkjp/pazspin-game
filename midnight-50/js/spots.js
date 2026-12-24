// 216 interactive / hiding spots (programmatically placed around every room).
// 6 rooms x 32 (16 themed items x 2 variants) + 2 hallways x 12 (6 items x 2) = 216.

import { FLOORS, AREAS, isWalkable, canStand, hasLineOfSight, PLAYER_RADIUS, SPAWN_1F, STAIR_ARRIVAL, MAP_W, MAP_H, isStairsTile } from './maps.js';
import { mulberry32, hashString, shuffle } from './utils.js';

/* ============================================================
   v0.8.1 — catchability guarantee for hiding spots.
   A spot is usable only when a player can actually walk to a
   standable point within reveal range (1.25 m) that has a clear
   line of sight to it. Spots sealed off by clutter / corners
   (e.g. the attic top-left pocket) are filtered out before the
   deterministic selection, so every one of the 216 spots stays
   approachable.
   ============================================================ */
const REACH_STEP = 0.25;
const reachCache = {};
function getReachGrid(floor) {
  if (reachCache[floor]) return reachCache[floor];
  const W = Math.ceil(MAP_W / REACH_STEP), H = Math.ceil(MAP_H / REACH_STEP);
  const vis = new Uint8Array(W * H);
  const seed = floor === 1 ? SPAWN_1F : STAIR_ARRIVAL;
  let best = -1, bestD = Infinity;
  for (let iy = 0; iy < H; iy++) for (let ix = 0; ix < W; ix++) {
    const x = ix * REACH_STEP, y = iy * REACH_STEP;
    const d = Math.hypot(x - seed.x, y - seed.y);
    if (d >= bestD) continue;
    if (!canStand(floor, x, y, PLAYER_RADIUS)) continue;
    if (isStairsTile(floor, Math.floor(x), Math.floor(y)) && y < 2.05) continue;
    best = iy * W + ix; bestD = d;
  }
  if (best >= 0) {
    vis[best] = 1;
    const q = [best];
    for (let head = 0; head < q.length; head++) {
      const id = q[head], x = id % W, y = (id / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const ni = ny * W + nx;
        if (vis[ni]) continue;
        const wx = nx * REACH_STEP, wy = ny * REACH_STEP;
        if (!canStand(floor, wx, wy, PLAYER_RADIUS)) continue;
        if (isStairsTile(floor, Math.floor(wx), Math.floor(wy)) && wy < 2.05) continue;
        vis[ni] = 1; q.push(ni);
      }
    }
  }
  reachCache[floor] = { W, H, vis };
  return reachCache[floor];
}
function isReachableNear(floor, x, y) {
  const g = getReachGrid(floor);
  const ix = Math.round(x / REACH_STEP), iy = Math.round(y / REACH_STEP);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = ix + dx, ny = iy + dy;
    if (nx < 0 || ny < 0 || nx >= g.W || ny >= g.H) continue;
    if (g.vis[ny * g.W + nx]) return true;
  }
  return false;
}
function candidateAccessible(floor, c) {
  for (const dd of [0.5, 0.7, 0.9, 1.05, 1.2]) {
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2 + 0.05;
      const px = c.x + Math.cos(a) * dd, py = c.y + Math.sin(a) * dd;
      if (!canStand(floor, px, py, PLAYER_RADIUS)) continue;
      if (isStairsTile(floor, Math.floor(px), Math.floor(py)) && py < 2.05) continue;
      if (!hasLineOfSight(floor, px, py, c.x, c.y)) continue;
      if (isReachableNear(floor, px, py)) return true;
    }
  }
  return false;
}

const ROOM_ITEMS = {
  f1_bath: [
    { ja: '浴槽の縁', en: 'Bathtub rim', z: 0.36 },
    { ja: '排水口', en: 'Drain', z: 0.09 },
    { ja: '鏡裏', en: 'Behind the mirror', z: 0.72 },
    { ja: '洗面台の下', en: 'Under the sink', z: 0.25 },
    { ja: '洗濯カゴ', en: 'Laundry basket', z: 0.32, hide: true },
    { ja: 'タオル掛け', en: 'Towel rack', z: 0.64 },
    { ja: 'シャンプー棚', en: 'Shampoo shelf', z: 0.78 },
    { ja: '換気扇', en: 'Vent fan', z: 0.9 },
    { ja: '床タイルの継ぎ目', en: 'Loose floor tile', z: 0.07 },
    { ja: 'バスマットの下', en: 'Under the bath mat', z: 0.06, hide: true },
    { ja: '蛇口の裏', en: 'Behind the faucet', z: 0.5 },
    { ja: '窓辺の小瓶', en: 'Bottle on the sill', z: 0.7 },
    { ja: '棚の奥', en: 'Back of the shelf', z: 0.6 },
    { ja: 'バスタブのカーテン裏', en: 'Behind the shower curtain', z: 0.55, hide: true },
    { ja: '天井の染み', en: 'Ceiling stain', z: 0.94 },
    { ja: '脱衣所の隅', en: 'Corner of the changing area', z: 0.17 },
  ],
  f1_kitchen: [
    { ja: '冷蔵庫の中', en: 'Inside the fridge', z: 0.52 },
    { ja: '冷凍庫', en: 'Freezer drawer', z: 0.4 },
    { ja: '吊り戸棚', en: 'Upper cupboard', z: 0.85, hide: true },
    { ja: 'オーブン', en: 'Oven', z: 0.45 },
    { ja: 'シンク下', en: 'Under the sink', z: 0.25, hide: true },
    { ja: '引き出し', en: 'Kitchen drawer', z: 0.55 },
    { ja: '食器棚', en: 'China cabinet', z: 0.6 },
    { ja: 'レンジフード', en: 'Range hood', z: 0.9 },
    { ja: 'ゴミ箱', en: 'Trash bin', z: 0.2 },
    { ja: '調味料ラック', en: 'Spice rack', z: 0.72 },
    { ja: 'コンロ横', en: 'Beside the stove', z: 0.5 },
    { ja: 'パントリー', en: 'Pantry shelf', z: 0.55 },
    { ja: '窓辺の鉢植え', en: 'Potted plant on the sill', z: 0.68 },
    { ja: 'カウンターの下', en: 'Under the counter', z: 0.3, hide: true },
    { ja: '食卓の下', en: 'Under the dining table', z: 0.12 },
    { ja: '換気扇の網', en: 'Range hood filter', z: 0.92 },
  ],
  f1_living: [
    { ja: 'ソファの下', en: 'Under the sofa', z: 0.1, hide: true },
    { ja: 'クッションの間', en: 'Between the cushions', z: 0.42 },
    { ja: 'テレビ台', en: 'TV stand', z: 0.35 },
    { ja: '本棚', en: 'Bookshelf', z: 0.7 },
    { ja: '暖炉の中', en: 'Inside the fireplace', z: 0.3 },
    { ja: 'カーテン裏', en: 'Behind the curtain', z: 0.55, hide: true },
    { ja: '写真立て', en: 'Picture frame', z: 0.68 },
    { ja: 'サイドテーブル', en: 'Side table', z: 0.45 },
    { ja: '観葉植物の鉢', en: 'Plant pot', z: 0.25 },
    { ja: '絨毯の下', en: 'Under the rug', z: 0.05, hide: true },
    { ja: 'レコード棚', en: 'Record shelf', z: 0.6 },
    { ja: '飾り棚', en: 'Display cabinet', z: 0.65 },
    { ja: '時計の下', en: 'Under the clock', z: 0.82 },
    { ja: '靴箱の奥', en: 'Back of the shoe cabinet', z: 0.35 },
    { ja: 'ソファの背もたれ裏', en: 'Behind the sofa back', z: 0.6 },
    { ja: '花瓶の影', en: 'Shadow of the vase', z: 0.7 },
  ],
  f2_bed: [
    { ja: 'ベッドの下', en: 'Under the bed', z: 0.09, hide: true },
    { ja: '枕の下', en: 'Under the pillow', z: 0.45 },
    { ja: 'クローゼット', en: 'Closet', z: 0.6, hide: true },
    { ja: 'ナイトテーブル', en: 'Nightstand', z: 0.5 },
    { ja: '鏡台', en: 'Vanity mirror', z: 0.65 },
    { ja: 'カーテン裏', en: 'Behind the curtain', z: 0.55, hide: true },
    { ja: '衣装ケース', en: 'Storage case', z: 0.3 },
    { ja: '棚の上', en: 'Top of the shelf', z: 0.88 },
    { ja: 'スリッパの中', en: 'Inside the slipper', z: 0.06 },
    { ja: 'チェストの奥', en: 'Back of the chest', z: 0.35 },
    { ja: 'ベビーベッドの下', en: 'Under the crib', z: 0.1, hide: true },
    { ja: '壁の掛け時計', en: 'Wall clock', z: 0.85 },
    { ja: 'ドレッサーの引き出し', en: 'Dresser drawer', z: 0.5 },
    { ja: '枕元の本', en: 'Book by the pillow', z: 0.42 },
    { ja: 'バスローブの裏', en: 'Behind the bathrobe', z: 0.6 },
    { ja: '押し入れ', en: 'Closet alcove', z: 0.5, hide: true },
  ],
  f2_study: [
    { ja: '本棚の奥', en: 'Back of the bookshelf', z: 0.6 },
    { ja: '机の下', en: 'Under the desk', z: 0.12, hide: true },
    { ja: '書類の山', en: 'Pile of papers', z: 0.5 },
    { ja: '引き出し', en: 'Desk drawer', z: 0.45 },
    { ja: '地球儀の裏', en: 'Behind the globe', z: 0.68 },
    { ja: '金庫の中', en: 'Inside the safe', z: 0.4 },
    { ja: 'カーテン裏', en: 'Behind the curtain', z: 0.55, hide: true },
    { ja: '椅子の背もたれ', en: 'Chair back', z: 0.55 },
    { ja: 'インク瓶', en: 'Ink bottle', z: 0.6 },
    { ja: '古い書物', en: 'Old tome', z: 0.65 },
    { ja: '壁の地図の裏', en: 'Behind the wall map', z: 0.72, hide: true },
    { ja: '書斎ロッカー', en: 'Study locker', z: 0.5, hide: true },
    { ja: 'ランプの影', en: 'Shadow of the lamp', z: 0.62 },
    { ja: 'チェストの上', en: 'Top of the chest', z: 0.7 },
    { ja: '本の間', en: 'Between the books', z: 0.6 },
    { ja: '羽根ペン立て', en: 'Quill holder', z: 0.58 },
  ],
  f2_attic: [
    { ja: 'おもちゃ箱', en: 'Toy box', z: 0.25, hide: true },
    { ja: 'ぬいぐるみの山', en: 'Pile of plush toys', z: 0.4 },
    { ja: '衣装ケース', en: 'Costume case', z: 0.35, hide: true },
    { ja: '天窓の下', en: 'Under the skylight', z: 0.5 },
    { ja: '段ボールの奥', en: 'Back of the cardboard boxes', z: 0.3, hide: true },
    { ja: 'ベビーベッド', en: 'Crib', z: 0.5 },
    { ja: '木馬の裏', en: 'Behind the rocking horse', z: 0.45 },
    { ja: '積み木の山', en: 'Pile of blocks', z: 0.2 },
    { ja: '屋根裏の梁', en: 'Attic beam', z: 0.9 },
    { ja: '古いトランク', en: 'Old trunk', z: 0.3 },
    { ja: '人形の家の中', en: 'Inside the dollhouse', z: 0.35, hide: true },
    { ja: '物干しラックの裏', en: 'Behind the drying rack', z: 0.55 },
    { ja: '壁の落書きの下', en: 'Under the wall drawing', z: 0.4 },
    { ja: '収納棚', en: 'Storage shelf', z: 0.6 },
    { ja: '子供用テントの中', en: 'Inside the play tent', z: 0.3, hide: true },
    { ja: '絵本の棚', en: 'Picture-book shelf', z: 0.5 },
  ],
  f1_hall: [
    { ja: '靴箱', en: 'Shoe cabinet', z: 0.4 },
    { ja: '傘立て', en: 'Umbrella stand', z: 0.5 },
    { ja: '階段の手すり', en: 'Stair handrail', z: 0.65 },
    { ja: '花瓶台', en: 'Vase table', z: 0.6 },
    { ja: '壁の額縁', en: 'Wall frame', z: 0.75 },
    { ja: '物置棚', en: 'Hall closet', z: 0.5, hide: true },
  ],
  f2_hall: [
    { ja: '本棚', en: 'Hall bookshelf', z: 0.6 },
    { ja: '花瓶', en: 'Hall vase', z: 0.55 },
    { ja: '階段の手すり', en: 'Stair handrail', z: 0.65 },
    { ja: '壁の姿見', en: 'Hall mirror', z: 0.7 },
    { ja: '古い電話台', en: 'Old phone table', z: 0.45 },
    { ja: '清掃ロッカー', en: 'Cleaning locker', z: 0.5, hide: true },
  ],
};

const AREA_ORDER = [
  ['f1_bath', 1], ['f1_kitchen', 1], ['f1_living', 1], ['f1_hall', 1],
  ['f2_bed', 2], ['f2_study', 2], ['f2_attic', 2], ['f2_hall', 2],
];

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const VARIANTS = [
  { ja: '', en: '' },
  { ja: '（奥）', en: ' (back)' },
];

export const SPOT_TARGETS = { f1_bath: 32, f1_kitchen: 32, f1_living: 32, f1_hall: 12, f2_bed: 32, f2_study: 32, f2_attic: 32, f2_hall: 12 };

function buildAreaSpots(floor, areaId, items, idStart) {
  const zone = FLOORS[floor].zones;
  const wallC = [];
  const centerC = [];
  for (let y = 0; y < zone.length; y++) {
    for (let x = 0; x < zone[y].length; x++) {
      if (zone[y][x] !== areaId || !isWalkable(floor, x, y)) continue;
      let wallCount = 0;
      for (const [dx, dy] of DIRS) {
        if (!isWalkable(floor, x + dx, y + dy)) {
          wallCount++;
          wallC.push({ x: x + 0.5 + dx * 0.42, y: y + 0.5 + dy * 0.42, tx: x, ty: y, center: false });
        }
      }
      if (wallCount === 0) centerC.push({ x: x + 0.5, y: y + 0.5, tx: x, ty: y, center: true });
    }
  }
  const rng = mulberry32(hashString('midnight50:spots:' + areaId));
  const allPositions = shuffle(rng, wallC).concat(shuffle(rng, centerC));
  const positions = allPositions.filter((c) => candidateAccessible(floor, c));
  const needed = items.length * 2;
  if (positions.length < needed) throw new Error(`Not enough candidate positions in ${areaId}: ${positions.length} < ${needed}`);
  const chosen = positions.slice(0, needed);

  const names = [];
  for (const it of items) {
    for (let v = 0; v < 2; v++) {
      names.push({
        ja: it.ja + VARIANTS[v].ja,
        en: it.en + VARIANTS[v].en,
        z: it.z,
        v,
        hide: !!(it.hide && v === 1),
      });
    }
  }
  // Deterministic pairing of names to candidate positions.
  const order = shuffle(rng, names.map((_, i) => i));
  const spots = [];
  for (let i = 0; i < needed; i++) {
    const n = names[order[i]];
    const p = chosen[i];
    spots.push({
      id: `${areaId}_${String(i + 1).padStart(2, '0')}`,
      area: areaId,
      floor,
      x: Math.round(p.x * 1000) / 1000,
      y: Math.round(p.y * 1000) / 1000,
      tx: p.tx,
      ty: p.ty,
      z: n.z,
      nameJa: n.ja,
      nameEn: n.en,
      hide: n.hide,
      // depth 0..3: wall-side / rear variant (+1) / center of the room (+2)
      depth: (p.center ? 2 : 0) + (n.v === 1 ? 1 : 0),
      investigated: false,
      ghostId: null,
    });
  }
  return spots;
}

export function generateSpots() {
  const all = [];
  for (const [areaId, floor] of AREA_ORDER) {
    const list = buildAreaSpots(floor, areaId, ROOM_ITEMS[areaId], all.length);
    for (const s of list) {
      s.idx = all.length;
      all.push(s);
    }
  }
  return all;
}

export const SPOTS = generateSpots();
export const TOTAL_SPOTS = SPOTS.length;
export const TOTAL_HIDE_SPOTS = SPOTS.filter((s) => s.hide).length;

export function areaSpotCounts() {
  const counts = {};
  for (const a of Object.keys(AREAS)) counts[a] = 0;
  for (const s of SPOTS) counts[s.area] = (counts[s.area] || 0) + 1;
  return counts;
}
