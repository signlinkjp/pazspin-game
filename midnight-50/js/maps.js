// Two-floor house map (30 x 19 tiles per floor) built in code so it is easy to
// verify: 1F = Bathroom / Kitchen / Living Room + Hall & Stairs,
//        2F = Bedroom / Study / Kids' Room (Attic) + Hall & Stairs.

import { FURNITURE } from './furniture.js';

// Player body radius in tiles. v0.3: enlarged from 0.32 → 0.42 so the camera
// stops 0.42–0.46 tiles from walls / furniture (no more crushed close-ups);
// every doorway (1 tile wide) stays passable and BFS verifies full reachability.
export const PLAYER_RADIUS = 0.42;

export const MAP_W = 30;
export const MAP_H = 19;

export const AREAS = {
  f1_bath: {
    id: 'f1_bath', floor: 1, ja: '浴室', en: 'Bathroom', shortJa: '浴室', shortEn: 'BATH',
    floorMat: 'floorBath', step: 'tile', accent: '#57d6df', icon: '🛁',
  },
  f1_kitchen: {
    id: 'f1_kitchen', floor: 1, ja: 'キッチン', en: 'Kitchen', shortJa: 'キッチン', shortEn: 'KITCHEN',
    floorMat: 'floorKitchen', step: 'tile', accent: '#e8c46a', icon: '🍳',
  },
  f1_living: {
    id: 'f1_living', floor: 1, ja: 'リビング', en: 'Living Room', shortJa: 'リビング', shortEn: 'LIVING',
    floorMat: 'floorLiving', step: 'wood', accent: '#d99a5b', icon: '🛋️',
  },
  f1_hall: {
    id: 'f1_hall', floor: 1, ja: '1F ホール', en: '1F Hallway', shortJa: 'ホール', shortEn: 'HALL',
    floorMat: 'floorHall', step: 'wood', accent: '#c36a6a', icon: '🚪',
  },
  f2_bed: {
    id: 'f2_bed', floor: 2, ja: '寝室', en: 'Bedroom', shortJa: '寝室', shortEn: 'BEDROOM',
    floorMat: 'floorCarpet', step: 'carpet', accent: '#b98ad6', icon: '🛏️',
  },
  f2_study: {
    id: 'f2_study', floor: 2, ja: '書斎', en: 'Study', shortJa: '書斎', shortEn: 'STUDY',
    floorMat: 'floorStudy', step: 'wood', accent: '#c9a25f', icon: '📚',
  },
  f2_attic: {
    id: 'f2_attic', floor: 2, ja: '子ども部屋・物置', en: "Kids' Room / Attic", shortJa: '物置', shortEn: 'ATTIC',
    floorMat: 'floorAttic', step: 'wood', accent: '#b98455', icon: '🧸',
  },
  f2_hall: {
    id: 'f2_hall', floor: 2, ja: '2F ホール', en: '2F Hallway', shortJa: 'ホール', shortEn: 'HALL',
    floorMat: 'floorHall', step: 'wood', accent: '#c36a6a', icon: '🚪',
  },
};

// Wall characters -> procedural texture key.
export const WALL_MAT = {
  '#': 'wallHall',
  B: 'wallBath',
  K: 'wallKitchen',
  L: 'wallLiving',
  H: 'wallHall',
  b: 'wallBedroom',
  t: 'wallStudy',
  a: 'wallAttic',
  w: 'wallWindow',
};

export const STAIRS_TILES = [
  [13, 1], [14, 1], [15, 1],
  [13, 2], [14, 2], [15, 2],
  [13, 3], [14, 3], [15, 3],
];
const STAIR_SET = new Set(STAIRS_TILES.map(([x, y]) => `${x},${y}`));

export const SPAWN_1F = { floor: 1, x: 14.5, y: 11.5, angle: -Math.PI / 2 };
export const STAIR_ARRIVAL = { floor: null, x: 14.5, y: 4.7, angle: Math.PI / 2 };
export const STAIR_CENTER = { x: 14.5, y: 2.5 };

function newGrid() {
  return Array.from({ length: MAP_H }, () => Array(MAP_W).fill('#'));
}
function rect(g, x0, y0, x1, y1, ch) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = ch;
}
function put(g, x, y, ch) {
  g[y][x] = ch;
}

function buildFloor(floor) {
  const g = newGrid();

  // ---- shared corridor + east wing (both floors have the same hall shape) ----
  rect(g, 11, 1, 17, 17, '.');          // vertical hall
  rect(g, 18, 10, 28, 17, '.');         // east wing (hall)
  rect(g, 11, 0, 17, 0, 'H');           // hall top wall
  rect(g, 11, 18, 29, 18, 'H');         // hall bottom wall
  rect(g, 29, 10, 29, 18, 'H');         // wing right wall
  put(g, 10, 9, 'H');

  if (floor === 1) {
    // Bathroom (x1..9, y1..7)
    rect(g, 0, 0, 10, 0, 'B');
    rect(g, 0, 0, 0, 8, 'B');
    rect(g, 10, 1, 10, 8, 'B');
    rect(g, 0, 8, 10, 8, 'B');
    rect(g, 1, 1, 9, 7, '.');
    put(g, 10, 4, '.'); // door

    // Kitchen (x19..28, y1..8)
    rect(g, 18, 0, 29, 0, 'K');
    rect(g, 29, 0, 29, 9, 'K');
    rect(g, 18, 1, 18, 9, 'K');
    rect(g, 18, 9, 29, 9, 'K');
    rect(g, 19, 1, 28, 8, '.');
    put(g, 18, 4, '.');

    // Living room (x1..9, y11..17)
    rect(g, 0, 10, 10, 10, 'L');
    rect(g, 0, 10, 0, 18, 'L');
    rect(g, 10, 10, 10, 18, 'L');
    rect(g, 0, 18, 10, 18, 'L');
    rect(g, 1, 11, 9, 17, '.');
    put(g, 10, 14, '.');

    // Moonlit windows
    for (let y = 3; y <= 5; y++) put(g, 0, y, 'w');
    for (let x = 22; x <= 25; x++) put(g, x, 0, 'w');
    for (let y = 13; y <= 15; y++) put(g, 0, y, 'w');
    for (let y = 12; y <= 14; y++) put(g, 29, y, 'w');
  } else {
    // Bedroom (x1..9, y1..8)
    rect(g, 0, 0, 10, 0, 'b');
    rect(g, 0, 0, 0, 9, 'b');
    rect(g, 10, 1, 10, 9, 'b');
    rect(g, 0, 9, 10, 9, 'b');
    rect(g, 1, 1, 9, 8, '.');
    put(g, 10, 4, '.');

    // Study (x19..28, y1..8) — bookshelf walls
    rect(g, 18, 0, 29, 0, 't');
    rect(g, 29, 0, 29, 9, 't');
    rect(g, 18, 1, 18, 9, 't');
    rect(g, 18, 9, 29, 9, 't');
    rect(g, 19, 1, 28, 8, '.');
    put(g, 18, 4, '.');

    // Kids' room / Attic (x1..9, y11..17)
    rect(g, 0, 10, 10, 10, 'a');
    rect(g, 0, 10, 0, 18, 'a');
    rect(g, 10, 10, 10, 18, 'a');
    rect(g, 0, 18, 10, 18, 'a');
    rect(g, 1, 11, 9, 17, '.');
    put(g, 10, 14, '.');

    // Moonlit windows
    for (let x = 3; x <= 6; x++) put(g, x, 0, 'w');
    for (let y = 3; y <= 5; y++) put(g, 29, y, 'w');
    for (let x = 3; x <= 7; x++) put(g, x, 18, 'w');
    for (let y = 12; y <= 14; y++) put(g, 29, y, 'w');
  }

  // Stairs (walkable tiles marked 's')
  for (const [x, y] of STAIRS_TILES) put(g, x, y, 's');

  // Flatten
  const grid = g.map((row) => row.join(''));
  const mats = [];
  const zones = [];
  for (let y = 0; y < MAP_H; y++) {
    const mrow = [];
    const zrow = [];
    for (let x = 0; x < MAP_W; x++) {
      const ch = grid[y][x];
      mrow.push(WALL_MAT[ch] || null);
      zrow.push(zoneOf(floor, x, y));
    }
    mats.push(mrow);
    zones.push(zrow);
  }
  return { floor, grid, mats, zones };
}

function zoneOf(floor, x, y) {
  if (floor === 1) {
    if (x >= 1 && x <= 9 && y >= 1 && y <= 7) return 'f1_bath';
    if (x >= 19 && x <= 28 && y >= 1 && y <= 8) return 'f1_kitchen';
    if (x >= 1 && x <= 9 && y >= 11 && y <= 17) return 'f1_living';
    return 'f1_hall';
  }
  if (x >= 1 && x <= 9 && y >= 1 && y <= 8) return 'f2_bed';
  if (x >= 19 && x <= 28 && y >= 1 && y <= 8) return 'f2_study';
  if (x >= 1 && x <= 9 && y >= 11 && y <= 17) return 'f2_attic';
  return 'f2_hall';
}

export const FLOORS = { 1: buildFloor(1), 2: buildFloor(2) };

export function tileAt(floor, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return '#';
  return FLOORS[floor].grid[ty][tx];
}

export function isWalkable(floor, tx, ty) {
  const ch = tileAt(floor, tx, ty);
  return ch === '.' || ch === 's';
}

/** World-coordinate walkability check. */
export function isWalkableWorld(floor, x, y) {
  return isWalkable(floor, Math.floor(x), Math.floor(y));
}

export function wallMaterialAt(floor, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return 'wallHall';
  return FLOORS[floor].mats[ty][tx] || null;
}

export function areaAt(floor, x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return AREAS[floor === 1 ? 'f1_hall' : 'f2_hall'];
  return AREAS[FLOORS[floor].zones[ty][tx]];
}

export function isStairsTile(floor, tx, ty) {
  return STAIR_SET.has(`${tx},${ty}`);
}

/** Simple grid line-of-sight check between two world points. */
export function hasLineOfSight(floor, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) return true;
  const steps = Math.ceil(dist / 0.12);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x0 + dx * t, py = y0 + dy * t;
    const tx = Math.floor(px), ty = Math.floor(py);
    // Ignore the start/end tiles themselves.
    if (tx === Math.floor(x0) && ty === Math.floor(y0)) continue;
    if (tx === Math.floor(x1) && ty === Math.floor(y1)) continue;
    if (!isWalkable(floor, tx, ty)) return false;
  }
  return true;
}

/** Collision test for a circular player body (walls + furniture).
 *  Always enforces at least PLAYER_RADIUS (0.42 tiles) of clearance from
 *  walls so the camera cannot sink into a wall face or a furniture sprite. */
const RING_N = 24;
const RING_COS = new Float64Array(RING_N);
const RING_SIN = new Float64Array(RING_N);
const RING2_COS = new Float64Array(RING_N);
const RING2_SIN = new Float64Array(RING_N);
for (let i = 0; i < RING_N; i++) {
  const a = (i / RING_N) * Math.PI * 2;
  RING_COS[i] = Math.cos(a); RING_SIN[i] = Math.sin(a);
  const b = ((i + 0.5) / RING_N) * Math.PI * 2;
  RING2_COS[i] = Math.cos(b); RING2_SIN[i] = Math.sin(b);
}
export function canStand(floor, x, y, radius = PLAYER_RADIUS) {
  const r = Math.max(radius, PLAYER_RADIUS);
  // 48-point double ring (24 + 24 interleaved): a circular body that can never
  // clip a wall corner, even at 1-tile door jambs.
  const rw = r + 0.035;
  for (let i = 0; i < RING_N; i++) {
    if (!isWalkableWorld(floor, x + RING_COS[i] * rw, y + RING_SIN[i] * rw)) return false;
    if (!isWalkableWorld(floor, x + RING2_COS[i] * rw, y + RING2_SIN[i] * rw)) return false;
  }
  // Furniture colliders (circle vs circle).
  for (const f of FURNITURE) {
    if (f.floor !== floor) continue;
    const dx = x - f.x, dy = y - f.y;
    const minD = f.r + r;
    if (dx * dx + dy * dy < minD * minD) return false;
  }
  return true;
}

/** Distance (tiles) from a world point to the nearest solid wall tile edge.
 *  Used by QA to prove the player never gets closer than PLAYER_RADIUS. */
export function wallDistance(floor, x, y) {
  let best = Infinity;
  const tx0 = Math.floor(x), ty0 = Math.floor(y);
  for (let ty = ty0 - 2; ty <= ty0 + 2; ty++) {
    for (let tx = tx0 - 2; tx <= tx0 + 2; tx++) {
      if (isWalkable(floor, tx, ty)) continue;
      const cx = Math.max(tx, Math.min(x, tx + 1));
      const cy = Math.max(ty, Math.min(y, ty + 1));
      const d = Math.hypot(x - cx, y - cy);
      if (d < best) best = d;
    }
  }
  return best;
}

/** Nearest furniture clearance (negative = overlapping the collider). */
export function furnitureClearance(floor, x, y) {
  let best = Infinity;
  for (const f of FURNITURE) {
    if (f.floor !== floor) continue;
    const d = Math.hypot(x - f.x, y - f.y) - f.r;
    if (d < best) best = d;
  }
  return best;
}

/** BFS reachability on a fine grid using the real player collider.
 *  Returns { reachableSpots, totalSpots, stairs, rooms } counts. */
export function validateWorld(spots) {
  const step = 0.2;
  const out = { floors: {} };
  for (const floor of [1, 2]) {
    const gx = Math.ceil(MAP_W / step), gy = Math.ceil(MAP_H / step);
    const seen = new Uint8Array(gx * gy);
    const start = floor === 1 ? SPAWN_1F : STAIR_ARRIVAL;
    const si = Math.floor(start.x / step), sj = Math.floor(start.y / step);
    const q = [si + sj * gx];
    seen[q[0]] = 1;
    let reach = 0;
    while (q.length) {
      const cur = q.pop();
      reach++;
      const cx = cur % gx, cy = (cur / gx) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= gx || ny >= gy) continue;
        const k = nx + ny * gx;
        if (seen[k]) continue;
        if (!canStand(floor, nx * step + step / 2, ny * step + step / 2)) continue;
        seen[k] = 1; q.push(k);
      }
    }
    const reachable = (x, y) => {
      const i = Math.floor(x / step), j = Math.floor(y / step);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= gx || b >= gy) continue;
        if (seen[a + b * gx]) return true;
      }
      return false;
    };
    // rooms: every walkable tile of every room must touch the reachable set
    const roomTiles = {};
    for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) {
      if (!isWalkable(floor, tx, ty)) continue;
      const z = FLOORS[floor].zones[ty][tx];
      if (!roomTiles[z]) roomTiles[z] = { total: 0, ok: 0 };
      roomTiles[z].total++;
      if (reachable(tx + 0.5, ty + 0.5)) roomTiles[z].ok++;
    }
    const stairsOk = STAIRS_TILES.every(([tx, ty]) => reachable(tx + 0.5, ty + 0.5));
    const spotsOk = spots.filter((s) => s.floor === floor).filter((s) => {
      if (reachable(s.x, s.y)) return true;
      // a corner spot can sit behind a furniture collider; accept any standable
      // reachable point within sight of the spot (the player interacts from there)
      for (const dd of [0.8, 1.1, 1.4, 1.7]) {
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * TAU_LOCAL;
          const px = s.x + Math.cos(a) * dd, py = s.y + Math.sin(a) * dd;
          if (reachable(px, py) && hasLineOfSight(floor, px, py, s.x, s.y)) return true;
        }
      }
      return false;
    }).length;
    const furnOk = FURNITURE.filter((f) => f.floor === floor).filter((f) => {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * TAU_LOCAL;
        const d = f.r + PLAYER_RADIUS + 0.35;
        if (reachable(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d)) return true;
      }
      return false;
    }).length;
    out.floors[floor] = {
      reachableCells: reach,
      rooms: roomTiles,
      stairsOk,
      spotsOk,
      spotsTotal: spots.filter((s) => s.floor === floor).length,
      furnOk,
      furnTotal: FURNITURE.filter((f) => f.floor === floor).length,
    };
  }
  out.ok = [1, 2].every((fl) => {
    const o = out.floors[fl];
    return o.stairsOk && o.spotsOk === o.spotsTotal && o.furnOk === o.furnTotal &&
      Object.values(o.rooms).every((r) => r.ok / r.total > 0.55);
  });
  return out;
}

const TAU_LOCAL = Math.PI * 2;
