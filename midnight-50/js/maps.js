// Two-floor house map (30 x 19 tiles per floor) built in code so it is easy to
// verify: 1F = Bathroom / Kitchen / Living Room + Hall & Stairs,
//        2F = Bedroom / Study / Kids' Room (Attic) + Hall & Stairs.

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

/** Collision test for a circular player body. */
export function canStand(floor, x, y, radius = 0.24) {
  const offsets = [
    [radius, 0], [-radius, 0], [0, radius], [0, -radius],
    [radius * 0.7, radius * 0.7], [-radius * 0.7, radius * 0.7],
    [radius * 0.7, -radius * 0.7], [-radius * 0.7, -radius * 0.7],
  ];
  for (const [ox, oy] of offsets) {
    if (!isWalkableWorld(floor, x + ox, y + oy)) return false;
  }
  return true;
}
