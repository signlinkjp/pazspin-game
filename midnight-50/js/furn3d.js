// ============================================================================
//  MIDNIGHT 50 — TRUE 3D FURNITURE (zero image files, 100% procedural)
//  Each furniture piece is a set of axis-aligned boxes (after 90° rotation)
//  with procedural 32x32 material textures (planks / fabric / books / glass…).
//  The raycaster renders them per-face with a real per-pixel depth buffer so
//  they occlude (and are occluded by) walls and ghosts correctly, and show a
//  real front / side / top as you walk around them.
// ============================================================================

import { clamp } from './utils.js';

const TS = 32; // texture size (32x32 RGB per material)

function hsh(x, y, s = 0) {
  let n = (x | 0) * 374761393 + (y | 0) * 668265263 + (s | 0) * 362437;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function makeMat(fn) {
  const arr = new Uint8Array(TS * TS * 3);
  for (let y = 0; y < TS; y++) {
    for (let x = 0; x < TS; x++) {
      const c = fn(x / TS, y / TS, x, y);
      const i = (y * TS + x) * 3;
      arr[i] = clamp(c[0], 0, 255) | 0;
      arr[i + 1] = clamp(c[1], 0, 255) | 0;
      arr[i + 2] = clamp(c[2], 0, 255) | 0;
    }
  }
  return arr;
}
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function addN(c, n) { return [c[0] + n, c[1] + n, c[2] + n]; }

/* --------------------------- MATERIAL LIBRARY --------------------------- */
const MATS = {};           // key -> Uint8Array(32*32*3)
const MAT_META = {};       // key -> { su, sv } world tiles per texture repeat

function defMat(name, su, sv, fn) { MATS[name] = makeMat(fn); MAT_META[name] = { su, sv }; }

// wood planks (vertical grain)
function plankGen(c1, c2, seed) {
  return (u, v, x, y) => {
    const pu = u * 4;
    const pi = Math.floor(pu);
    const t = 0.25 + 0.65 * hsh(pi, 3, seed);
    let c = mix(c1, c2, t);
    const seam = (pu - pi) < 0.075 ? 0.52 : 1;
    const grain = (hsh(x, Math.floor(y / 2) + pi * 11, seed + 5) - 0.5) * 18;
    return addN([c[0] * seam, c[1] * seam, c[2] * seam], grain);
  };
}
function plankHGen(c1, c2, seed) {
  return (u, v, x, y) => {
    const pv = v * 4;
    const pi = Math.floor(pv);
    const t = 0.25 + 0.65 * hsh(pi, 7, seed);
    let c = mix(c1, c2, t);
    const seam = (pv - pi) < 0.075 ? 0.52 : 1;
    const grain = (hsh(Math.floor(x / 2) + pi * 11, y, seed + 5) - 0.5) * 18;
    return addN([c[0] * seam, c[1] * seam, c[2] * seam], grain);
  };
}

const C = {
  woodL: [168, 128, 82], woodD: [70, 48, 28], woodM: [122, 88, 52],
  dWoodL: [92, 68, 46], dWoodD: [36, 25, 16],
  mahogL: [150, 76, 58], mahogD: [66, 28, 22],
  creamL: [236, 226, 200], creamD: [150, 138, 110],
  porcL: [246, 252, 250], porcD: [156, 176, 176],
  brassL: [240, 204, 120], brassD: [120, 84, 28],
  ironL: [112, 128, 142], ironD: [36, 44, 52],
  brickL: [128, 84, 66], brickD: [64, 40, 32],
  crimL: [132, 44, 54], crimD: [44, 12, 18],
  tealL: [96, 164, 160], tealD: [24, 60, 64],
  linL: [206, 196, 172], linD: [110, 100, 82],
  greenL: [96, 142, 100], greenD: [28, 56, 34],
  goldL: [224, 186, 92], goldD: [116, 86, 26],
};

defMat('wood', 1.1, 1.1, plankGen(C.woodD, C.woodL, 11));
defMat('woodH', 1.1, 1.1, plankHGen(C.woodD, C.woodL, 12));
defMat('dwood', 1.0, 1.0, plankGen(C.dWoodD, C.dWoodL, 21));
defMat('mahog', 1.0, 1.0, plankGen(C.mahogD, C.mahogL, 31));
defMat('woodTop', 1.0, 1.0, (u, v, x, y) => {
  // tabletop planks running along u with soft sheen
  const pv = v * 5; const pi = Math.floor(pv);
  const c = mix(C.woodD, C.woodL, 0.35 + 0.55 * hsh(pi, 5, 41));
  const seam = (pv - pi) < 0.06 ? 0.6 : 1;
  const sheen = 10 * Math.sin(u * Math.PI * 2 + pi);
  return addN([c[0] * seam, c[1] * seam, c[2] * seam], (hsh(x, y, 42) - 0.5) * 16 + sheen);
});

defMat('cream', 1.0, 1.0, (u, v, x, y) => {
  // enamel: left door seam + chrome handle bar
  let c = mix(C.creamD, C.creamL, 0.55 + 0.35 * Math.sin(v * Math.PI));
  if (!(u > 0.03 && u < 0.97 && v > 0.02 && v < 0.98)) c = mix(c, [40, 36, 30], 0.55);
  const seam = Math.abs(u - 0.5) < 0.018 ? 0.55 : 1;
  const handle = (u > 0.86 && u < 0.93 && ((v > 0.12 && v < 0.42) || (v > 0.56 && v < 0.86))) ? 1 : 0;
  if (handle) c = [210, 216, 224];
  const n = (hsh(x, y, 51) - 0.5) * 10;
  return [c[0] * seam + n, c[1] * seam + n, c[2] * seam + n];
});

defMat('porcelain', 1.0, 1.0, (u, v, x, y) => {
  const c = mix(C.porcD, C.porcL, clamp(0.35 + 0.85 * v, 0, 1));
  const streak = (u > 0.08 && u < 0.16) ? 14 : 0;
  const n = (hsh(x, y, 61) - 0.5) * 8;
  return [c[0] + streak + n, c[1] + streak + n, c[2] + streak + n];
});

defMat('basin', 1.0, 1.0, (u, v, x, y) => {
  if (u > 0.16 && u < 0.84 && v > 0.16 && v < 0.84) {
    const d = Math.hypot((u - 0.5) * 1.6, (v - 0.5) * 1.6);
    if (d < 0.44) {
      const w = 0.5 + 0.5 * Math.sin((u + v) * 22 + hsh(x, y, 71) * 0.6);
      return mix([20, 62, 70], [76, 146, 152], w * 0.7) ;
    }
  }
  return addN(mix(C.porcD, C.porcL, 0.35 + 0.8 * v), (hsh(x, y, 72) - 0.5) * 8);
});

defMat('water', 1.0, 1.0, (u, v, x, y) => {
  const w = 0.5 + 0.5 * Math.sin((u * 3 + v * 5) * Math.PI * 2 + hsh(x, y, 81) * 1.4);
  const c = mix([16, 54, 64], [74, 150, 158], w * 0.85 + 0.08);
  const gl = hsh(x, y, 82) > 0.985 ? 46 : 0;
  return [c[0] + gl, c[1] + gl, c[2] + gl];
});

defMat('brass', 1.0, 1.0, (u, v, x, y) => {
  const band = 0.72 + 0.28 * Math.sin((v * 4 + u * 0.6) * Math.PI);
  const c = mix(C.brassD, C.brassL, band);
  const hi = (Math.abs(u - 0.3) < 0.05) ? 40 : 0;
  return addN(c, hi + (hsh(x, y, 91) - 0.5) * 14);
});

defMat('iron', 1.0, 1.0, (u, v, x, y) => {
  const c = mix(C.ironD, C.ironL, 0.25 + 0.55 * Math.abs(u - 0.3) * 1.4);
  const rivet = ((Math.abs((u * 4) % 1 - 0.5) < 0.12) && (Math.abs((v * 4) % 1 - 0.5) < 0.12)) ? 36 : 0;
  return addN(c, rivet + (hsh(x, y, 101) - 0.5) * 12);
});

defMat('black', 1.0, 1.0, (u, v, x, y) => addN([26, 26, 31], (hsh(x, y, 111) - 0.5) * 12));

defMat('brick', 1.0, 0.5, (u, v, x, y) => {
  const row = Math.floor(v * 4);
  const uu = u * 2 + (row % 2) * 0.5;
  const col = Math.floor(uu);
  const mortar = ((v * 4) % 1 < 0.12) || ((uu - col) < 0.06);
  if (mortar) return addN([52, 44, 40], (hsh(x, y, 121) - 0.5) * 8);
  const c = mix(C.brickD, C.brickL, 0.35 + 0.55 * hsh(col, row, 122));
  return addN(c, (hsh(x, y, 123) - 0.5) * 16);
});

defMat('firebox', 1.0, 1.0, (u, v, x, y) => {
  let c = mix([8, 6, 5], [40, 18, 10], 0.3 + 0.3 * hsh(x, y, 131));
  const ember = Math.max(0, 1 - Math.hypot((u - 0.5) * 1.4, (v - 0.82) * 2.4));
  if (ember > 0.08 && hsh(x, y, 132) > 0.35) {
    c = mix(c, [255, 150, 50], ember * (0.55 + 0.45 * hsh(x, y, 133)));
  }
  return c;
});

defMat('crimson', 1.0, 1.0, (u, v, x, y) => {
  const w = ((Math.floor(u * 16) + Math.floor(v * 16)) % 2) ? 8 : -8;
  const c = mix(C.crimD, C.crimL, 0.52 + 0.18 * Math.sin(v * 12));
  return addN(c, w + (hsh(x, y, 141) - 0.5) * 12);
});
defMat('teal', 1.0, 1.0, (u, v, x, y) => {
  const w = ((Math.floor(u * 16) + Math.floor(v * 16)) % 2) ? 8 : -8;
  const c = mix(C.tealD, C.tealL, 0.55 + 0.15 * Math.sin(u * 10));
  return addN(c, w + (hsh(x, y, 151) - 0.5) * 12);
});
defMat('linen', 1.0, 1.0, (u, v, x, y) => {
  const w = ((Math.floor(u * 16) + Math.floor(v * 16)) % 2) ? 6 : -6;
  return addN(mix(C.linD, C.linL, 0.62 + 0.14 * Math.sin(v * 8)), w + (hsh(x, y, 161) - 0.5) * 10);
});
defMat('green', 1.0, 1.0, (u, v, x, y) => addN(mix(C.greenD, C.greenL, 0.5 + 0.2 * Math.sin(v * 9)), (hsh(x, y, 171) - 0.5) * 14));
defMat('gold', 1.0, 1.0, (u, v, x, y) => addN(mix(C.goldD, C.goldL, 0.55 + 0.35 * Math.sin(v * 6 + u * 2)), (hsh(x, y, 181) - 0.5) * 12));

defMat('white', 1.0, 1.0, (u, v, x, y) => {
  let c = mix([176, 176, 170], [246, 246, 240], 0.55 + 0.3 * Math.sin(v * 5 + 0.5));
  const fold = Math.abs(((u * 2 + v * 0.4) % 1) - 0.5) < 0.04 ? -22 : 0;
  return addN(c, fold + (hsh(x, y, 191) - 0.5) * 8);
});

defMat('glass', 1.0, 1.0, (u, v, x, y) => {
  // antique mirror glass: cold blue-green with diagonal highlight streaks
  let c = mix([36, 66, 76], [138, 180, 186], 0.35 + 0.45 * (0.5 + 0.5 * Math.sin((u + v) * 5)));
  const streak = (((u * 1.0 + v * 1.6) % 0.5) < 0.035) ? 52 : 0;
  const edge = (u < 0.05 || u > 0.95 || v < 0.04 || v > 0.96) ? 0.62 : 1;
  return addN([c[0] * edge + streak, c[1] * edge + streak, c[2] * edge + streak], (hsh(x, y, 201) - 0.5) * 10);
});

defMat('wicker', 0.7, 0.7, (u, v, x, y) => {
  const a = Math.floor(u * 8) % 2, b = Math.floor(v * 8) % 2;
  const w = (a ^ b) ? 14 : -14;
  const c = mix([76, 54, 28], [186, 150, 92], 0.4 + 0.3 * (a ? 1 : 0.4));
  const line = ((u * 8) % 1 < 0.16 || (v * 8) % 1 < 0.16) ? 0.55 : 1;
  return addN([c[0] * line, c[1] * line, c[2] * line], w + (hsh(x, y, 211) - 0.5) * 10);
});

defMat('books', 1.35, 0.42, (u, v, x, y) => {
  // book spines on shelves: shelf boards horizontal + coloured spines
  const sv = v * 4;
  const row = Math.floor(sv);
  if ((sv - row) < 0.16) return addN([64, 46, 28], (hsh(x, y, 221) - 0.5) * 12); // shelf board
  const si = Math.floor(u * 16 + row * 3.1);
  const spine = hsh(si, row, 222);
  const pal = [[132, 40, 44], [40, 76, 108], [58, 96, 58], [156, 120, 52], [96, 60, 110], [150, 140, 120], [60, 52, 44]];
  let c = pal[Math.floor(spine * pal.length) % pal.length];
  c = mix(c, [22, 16, 12], 0.18 + 0.2 * hsh(x, y, 223));
  const gap = ((u * 16 + row * 3.1) % 1) < 0.12 ? 0.42 : 1;
  const top = ((sv - row) > 0.80) ? 0.62 : 1; // shadow under the board
  return addN([c[0] * gap * top, c[1] * gap * top, c[2] * gap * top], (hsh(x, y, 224) - 0.5) * 10);
});

defMat('shelf', 1.0, 0.62, (u, v, x, y) => {
  const sv = v * 3 + 0.12;
  const row = Math.floor(sv);
  if ((sv - row) < 0.13 || (sv - row) > 0.9) return addN([48, 34, 20], (hsh(x, y, 231) - 0.5) * 12);
  const c = mix([38, 28, 18], [86, 62, 38], 0.4 + 0.3 * hsh(x, y, 232));
  // bottles & boxes on shelves
  const bi = Math.floor(u * 12 + row * 5);
  const bh = hsh(bi, row, 233);
  if (bh > 0.55 && ((u * 12 + row * 5) % 1) > 0.22 && ((u * 12 + row * 5) % 1) < 0.72) {
    if ((sv - row) > 0.28) {
      const cols = [[90, 150, 150], [168, 60, 70], [210, 200, 170], [150, 170, 70]];
      return addN(cols[Math.floor(bh * 97) % cols.length], (hsh(x, y, 234) - 0.5) * 16);
    }
  }
  return addN(c, (hsh(x, y, 235) - 0.5) * 12);
});

defMat('cabinet', 1.0, 1.0, (u, v, x, y) => {
  const door = (Math.floor(u * 3) + 0.5) / 3;
  const du = (u * 3) % 1;
  let c = mix(C.woodD, C.woodM, 0.5 + 0.25 * Math.sin(v * 8));
  if (du < 0.06 || du > 0.94 || v < 0.06 || v > 0.94) c = [40, 28, 18];
  if (v > 0.55 && v < 0.62 && du > 0.4 && du < 0.6) c = [222, 186, 108]; // brass knob
  const n = (hsh(x, y, 241) - 0.5) * 12;
  return addN(c, n + (du > 0.08 && du < 0.2 ? 12 : 0));
});

defMat('china', 1.0, 1.0, (u, v, x, y) => {
  // upper glass cabinet with plates, lower drawers
  if (v < 0.54) {
    const c = mix([18, 40, 46], [70, 110, 116], 0.45 + 0.2 * Math.sin(u * 6 + v * 4));
    const cx = ((u * 4) % 1) - 0.5, cy = ((v * 2.2) % 1) - 0.5;
    const d = Math.hypot(cx, cy);
    if (d < 0.34) {
      const plate = d < 0.26 ? [226, 216, 190] : [150, 120, 60];
      return plate;
    }
    const streak = ((u + v * 1.4) % 0.5) < 0.04 ? 40 : 0;
    const frame = (u < 0.05 || u > 0.95 || v < 0.03 || (v > 0.50 && v < 0.55) || Math.abs(u - 0.5) < 0.02) ? [52, 34, 20] : null;
    if (frame) return frame;
    return addN(c, streak);
  }
  let c = mix(C.dWoodD, C.dWoodL, 0.35 + 0.3 * Math.sin(u * 8));
  const du = (u * 2) % 1;
  if (v > 0.54 && v < 0.63) c = [46, 32, 20];
  if (du > 0.42 && du < 0.58 && ((v > 0.70 && v < 0.80) || (v > 0.86 && v < 0.94))) c = [224, 188, 110];
  return addN(c, (hsh(x, y, 251) - 0.5) * 12);
});

defMat('drawers', 1.0, 1.0, (u, v, x, y) => {
  let c = mix(C.mahogD, C.mahogL, 0.45 + 0.25 * Math.sin(v * 9));
  const dv = (v * 3) % 1;
  if (dv < 0.07 || dv > 0.93 || u < 0.06 || u > 0.94) c = [40, 22, 16];
  if (dv > 0.42 && dv < 0.58 && u > 0.42 && u < 0.58) c = [226, 190, 110]; // knob
  return addN(c, (hsh(x, y, 261) - 0.5) * 12);
});

defMat('wardrobe', 1.0, 1.0, (u, v, x, y) => {
  let c = mix(C.dWoodD, C.dWoodL, 0.45 + 0.25 * Math.sin(v * 7));
  const du = (u * 2) % 1;
  const seam = Math.abs(u - 0.5) < 0.025 || du < 0.045 || u < 0.035 || u > 0.965 ? 0.5 : 1;
  if (v < 0.05 || v > 0.95) c = [44, 30, 20];
  if (v > 0.45 && v < 0.53 && ((u > 0.42 && u < 0.47) || (u > 0.53 && u < 0.58))) c = [230, 196, 116];
  return addN([c[0] * seam, c[1] * seam, c[2] * seam], (hsh(x, y, 271) - 0.5) * 12);
});

defMat('clock', 1.0, 1.0, (u, v, x, y) => {
  let c = mix(C.dWoodD, C.dWoodL, 0.4 + 0.25 * Math.sin(v * 8));
  // pale clock face in upper section
  const cx = (u - 0.5) * 1.1, cy = (v - 0.27) * 1.6;
  const d = Math.hypot(cx, cy);
  if (d < 0.33) {
    c = mix([150, 136, 100], [246, 232, 190], 1 - d * 2.2);
    if (d < 0.1) c = [52, 36, 20];
    const ang = Math.atan2(cy, cx);
    if (d > 0.16 && ((ang > -1.57 && ang < -1.35) || (ang > -0.1 && ang < 0.12))) c = [40, 28, 16];
  } else if (d < 0.40) c = [184, 146, 66]; // brass ring
  if (u < 0.05 || u > 0.95) c = [34, 22, 14];
  return addN(c, (hsh(x, y, 281) - 0.5) * 10);
});

defMat('burner', 1.0, 1.0, (u, v, x, y) => {
  let c = addN([44, 50, 58], (hsh(x, y, 291) - 0.5) * 12);
  for (const cx of [0.3, 0.72]) {
    const d = Math.hypot((u - cx) * 1.8, (v - 0.5) * 1.3);
    if (d < 0.30) c = mix([10, 12, 16], [90, 104, 118], d < 0.2 ? 0.4 : 0.75);
    if (d < 0.13) c = [74, 128, 206];
  }
  return c;
});

defMat('runner', 1.0, 1.0, (u, v, x, y) => {
  const base = mix(C.woodD, C.woodL, 0.45 + 0.35 * hsh(Math.floor(v * 5), 5, 301));
  if (u > 0.36 && u < 0.64) {
    let c = [224, 214, 186];
    if ((u > 0.39 && u < 0.42) || (u > 0.58 && u < 0.61)) c = [150, 44, 52];
    return addN(c, (hsh(x, y, 302) - 0.5) * 10);
  }
  return addN(base, (hsh(x, y, 303) - 0.5) * 14);
});

defMat('leather', 1.0, 1.0, (u, v, x, y) => {
  let c = mix([42, 30, 20], [104, 74, 46], 0.45 + 0.25 * Math.sin(u * 6 + v * 3));
  const tuft = (Math.abs((u * 4) % 1 - 0.5) < 0.06 || Math.abs((v * 4) % 1 - 0.5) < 0.06) ? 0.72 : 1;
  return addN([c[0] * tuft, c[1] * tuft, c[2] * tuft], (hsh(x, y, 311) - 0.5) * 12);
});

defMat('paper', 1.0, 1.0, (u, v, x, y) => addN(mix([150, 136, 100], [232, 222, 192], 0.6 + 0.2 * Math.sin(u * 9)), (hsh(x, y, 321) - 0.5) * 14));

defMat('crate', 1.0, 1.0, (u, v, x, y) => {
  let c = mix(C.woodD, C.woodL, 0.35 + 0.45 * hsh(Math.floor(v * 4), 2, 331));
  const brace = Math.abs((u - v) % 1) < 0.07 || Math.abs((u + v) % 1) < 0.07 ? 0.68 : 1;
  const frame = (u < 0.07 || u > 0.93 || v < 0.07 || v > 0.93) ? 0.58 : 1;
  const k = brace * frame;
  return addN([c[0] * k, c[1] * k, c[2] * k], (hsh(x, y, 332) - 0.5) * 14);
});

defMat('globe', 1.0, 1.0, (u, v, x, y) => {
  const n1 = Math.sin(u * 9 + Math.sin(v * 6) * 1.5), n2 = Math.sin(v * 8 + Math.sin(u * 5) * 1.3);
  const land = (n1 + n2) > 0.55;
  let c = land ? [96, 130, 70] : mix([22, 56, 96], [62, 110, 156], 0.4 + 0.3 * Math.sin(u * 7));
  const grid = (Math.abs((u * 6) % 1 - 0.5) < 0.03 || Math.abs((v * 6) % 1 - 0.5) < 0.03) ? 0.7 : 1;
  return addN([c[0] * grid, c[1] * grid, c[2] * grid], (hsh(x, y, 341) - 0.5) * 10);
});

defMat('safe', 1.0, 1.0, (u, v, x, y) => {
  let c = mix([26, 30, 34], [96, 104, 112], 0.35 + 0.25 * Math.sin(u * 5));
  const cx = (u - 0.5) * 1.4, cy = (v - 0.5) * 1.2;
  const d = Math.hypot(cx, cy);
  if (d < 0.24) c = d < 0.1 ? [30, 32, 36] : [208, 180, 110];
  const bolt = (Math.abs(cx - 0.34) < 0.05 && Math.abs(cy) < 0.14) ? [148, 154, 160] : null;
  if (bolt) c = bolt;
  const edge = (u < 0.06 || u > 0.94 || v < 0.06 || v > 0.94) ? 0.6 : 1;
  return addN([c[0] * edge, c[1] * edge, c[2] * edge], (hsh(x, y, 351) - 0.5) * 10);
});

defMat('toybox', 1.0, 1.0, (u, v, x, y) => {
  let c = mix(C.crimD, C.crimL, 0.4 + 0.3 * Math.sin(u * 5 + v * 2));
  if (v < 0.2) c = mix(C.goldD, C.goldL, 0.5 + 0.3 * Math.sin(u * 9));
  // gold star in the middle
  const cx = Math.abs(u - 0.5) * 2, cy = Math.abs(v - 0.58) * 2;
  if (cx + cy < 0.42 || cy < 0.12) c = mix(C.goldD, C.goldL, 0.75);
  return addN(c, (hsh(x, y, 361) - 0.5) * 12);
});

defMat('trunk', 1.0, 1.0, (u, v, x, y) => {
  let c = mix([44, 28, 16], [128, 86, 48], 0.45 + 0.25 * Math.sin(v * 7));
  if (u < 0.1 || u > 0.9) c = [36, 24, 14]; // straps
  if ((u < 0.1 || u > 0.9) && v > 0.38 && v < 0.58) c = [222, 186, 108]; // buckle
  if (v < 0.26) c = mix(c, [20, 12, 6], 0.5); // lid seam
  if (v > 0.26 && v < 0.32) c = [30, 18, 10];
  return addN(c, (hsh(x, y, 371) - 0.5) * 12);
});

defMat('case', 1.0, 1.0, (u, v, x, y) => {
  let c = mix([124, 116, 100], [212, 204, 182], 0.4 + 0.3 * Math.sin(v * 12));
  const rib = (Math.abs((u * 6) % 1 - 0.5) < 0.1) ? 0.72 : 1;
  if (v > 0.44 && v < 0.56) c = [92, 86, 72]; // zip seam
  return addN([c[0] * rib, c[1] * rib, c[2] * rib], (hsh(x, y, 381) - 0.5) * 10);
});

defMat('casePurple', 1.0, 1.0, (u, v, x, y) => {
  let c = mix([58, 38, 66], [150, 112, 156], 0.35 + 0.35 * Math.sin(v * 9));
  const trim = (v < 0.08 || v > 0.92 || u < 0.05 || u > 0.95) ? [196, 162, 96] : null;
  if (trim) c = trim;
  if (v > 0.44 && v < 0.54 && u > 0.3 && u < 0.7) c = [214, 186, 110];
  return addN(c, (hsh(x, y, 391) - 0.5) * 10);
});

defMat('mat', 1.0, 1.0, (u, v, x, y) => {
  let c = mix([184, 184, 176], [246, 246, 240], 0.55 + 0.25 * Math.sin(u * 10 + v * 6));
  const quilt = (Math.abs((u * 5) % 1 - 0.5) < 0.04 || Math.abs((v * 4) % 1 - 0.5) < 0.04) ? 0.86 : 1;
  return addN([c[0] * quilt, c[1] * quilt, c[2] * quilt], (hsh(x, y, 401) - 0.5) * 8);
});

/* ---- v0.8 clutter & staircase materials ---- */
defMat('cardboard', 1.0, 1.0, (u, v, x, y) => {
  // corrugated cardboard with packing tape seam and old stains
  let c = mix([112, 78, 44], [186, 142, 88], 0.45 + 0.22 * Math.sin(v * 14) + 0.12 * hsh(x, y, 411));
  if (Math.abs(u - 0.5) < 0.055) c = mix(c, [206, 176, 122], 0.75);            // tape
  if (u < 0.045 || u > 0.955 || v < 0.045 || v > 0.955) c = mix(c, [48, 32, 18], 0.5);
  if (hsh(x, y, 412) > 0.965) c = mix(c, [70, 54, 38], 0.45);                    // stain
  const rib = (Math.floor(v * 8) % 2) ? 6 : -6;
  return addN(c, rib + (hsh(x, y, 413) - 0.5) * 12);
});
defMat('newspaper', 1.0, 1.0, (u, v, x, y) => {
  // yellowed papers: headline bars & dense text lines
  let c = mix([162, 152, 128], [226, 218, 196], 0.5 + 0.25 * Math.sin(v * 10));
  const colX = Math.floor(u * 24);
  const rowY = Math.floor(v * 30);
  if ((colX % 8) < 5 && hsh(colX, rowY, 421) > 0.42) c = mix(c, [38, 34, 30], 0.72);
  if (rowY === 3 && colX % 8 < 6) c = mix(c, [24, 20, 18], 0.85);
  const edge = (u < 0.04 || u > 0.96 || v < 0.04 || v > 0.96) ? 0.6 : 1;
  return addN([c[0] * edge, c[1] * edge, c[2] * edge], (hsh(x, y, 422) - 0.5) * 10);
});
defMat('rubbish', 1.0, 1.0, (u, v, x, y) => {
  // crinkled dark bin bag with glossy creases
  const fold = 0.5 + 0.5 * Math.sin(u * 13 + v * 7 + hsh(x, y, 431) * 2.2);
  let c = mix([10, 12, 16], [54, 62, 74], fold * 0.62);
  const spec = (Math.abs(Math.sin(u * 21 + v * 9)) > 0.965) ? 46 : 0;
  return addN(c, spec + (hsh(x, y, 432) - 0.5) * 10);
});
defMat('tvBody', 1.0, 1.0, (u, v, x, y) => {
  // 70s wooden TV cabinet front with speaker grille and dials
  let c = mix([38, 26, 16], [104, 74, 44], 0.4 + 0.2 * Math.sin(v * 9));
  const grille = (u > 0.60 && u < 0.92 && v > 0.22 && v < 0.86);
  if (grille) c = (Math.floor(v * 26) % 2) ? [22, 18, 14] : [76, 58, 38];
  if (u > 0.60 && u < 0.92 && v > 0.22 && v < 0.86 && Math.abs((v * 3) % 1 - 0.5) < 0.07) c = [190, 160, 98];
  return addN(c, (hsh(x, y, 441) - 0.5) * 12);
});
defMat('tvScreen', 1.0, 1.0, (u, v, x, y) => {
  // dead CRT glass: dark blue-green with pale diagonal reflection & snow specks
  let c = mix([8, 16, 18], [42, 72, 74], 0.3 + 0.25 * Math.sin(u * 5 + v * 4));
  const streak = (((u * 1.0 + v * 1.8) % 0.5) < 0.045) ? 42 : 0;
  if (hsh(x, y, 451) > 0.985) c = addN(c, 90);
  const edge = (u < 0.06 || u > 0.94 || v < 0.06 || v > 0.94) ? 0.35 : 1;
  return addN([c[0] * edge + streak, c[1] * edge + streak, c[2] * edge + streak], 0);
});
defMat('paint', 1.0, 1.0, (u, v, x, y) => {
  // old paint can: metal rim with a coloured label band and dried drips
  let c = mix([104, 112, 118], [188, 196, 202], 0.35 + 0.3 * Math.sin(u * 9));
  if (v < 0.10 || v > 0.9) c = [64, 70, 76];
  else if (u > 0.12 && u < 0.88 && v > 0.28 && v < 0.72) c = [86, 128, 74];
  if (u > 0.2 && u < 0.7 && v > 0.70 && (hsh(Math.floor(u * 20), 0, 461) > 0.62)) c = mix(c, [60, 104, 58], 0.8);
  return addN(c, (hsh(x, y, 462) - 0.5) * 12);
});
defMat('artwork', 1.0, 1.0, (u, v, x, y) => {
  // torn old portrait: dark varnish, pale face, crack lines
  let c = mix([18, 14, 12], [74, 52, 34], 0.35 + 0.25 * Math.sin(u * 4 + v * 6));
  const d = Math.hypot((u - 0.5) * 1.5, (v - 0.42) * 1.9);
  if (d < 0.26) c = mix([150, 128, 98], [214, 194, 160], 1 - d * 3);
  if (d < 0.1) c = [36, 26, 18];
  const crack = Math.abs(Math.sin(u * 9 + v * 13)) < 0.045 ? 0.25 : 1;
  const tear = (u > 0.62 && v > 0.55 && ((u - 0.62) + (v - 0.55) > 0.52)) ? 0.08 : 1;
  return [c[0] * crack * tear, c[1] * crack * tear, c[2] * crack * tear];
});
defMat('stairRunner', 1.0, 1.0, (u, v, x, y) => {
  // worn crimson stair carpet with brass stair-rod bands at each step edge
  let c = mix([70, 18, 24], [142, 44, 52], 0.45 + 0.2 * Math.sin(v * 16) + 0.1 * hsh(x, y, 471));
  const band = (v < 0.10 || v > 0.90) ? [168, 132, 62] : null;
  if (band) c = band;
  if (u < 0.06 || u > 0.94) c = mix(c, [30, 16, 12], 0.5);
  return addN(c, (hsh(x, y, 472) - 0.5) * 12);
});

/* ----------------------- GEOMETRY: LOCAL BOX SPECS ----------------------- */
// Local frame: u = width (left/right), v = depth (back/front), z = height.
// A box is {u0,u1,v0,v1,z0,z1, m, mx, my, mt } — mx = faces on x=const (sides
// for rot 0), my = faces on y=const (front/back), mt = top face.
const KINDS = {};
function B(u0, u1, v0, v1, z0, z1, m, opt = {}) {
  return {
    u0, u1, v0, v1, z0, z1,
    mx: opt.mx || opt.side || m,
    my: opt.my || opt.front || m,
    mt: opt.mt || opt.top || m,
  };
}
function defKind(name, rot, boxes) { KINDS[name] = { rot: rot || 0, boxes }; }

/* ---- 1F Bathroom ---- */
// v0.3: heights tuned to eye level 0.5 so table/desk/bed tops (天板) show from above
defKind('bathtub', 0, [
  B(-0.60, 0.60, -0.40, 0.40, 0.06, 0.40, 'porcelain', { mt: 'water', my: 'porcelain' }),
  B(-0.50, 0.50, -0.32, 0.32, 0.00, 0.06, 'brass'),
  B(0.44, 0.56, -0.32, -0.22, 0.40, 0.58, 'brass'),      // faucet
  B(-0.64, -0.56, -0.40, -0.30, 0.08, 0.38, 'brass'),    // tap column
]);
defKind('sinkMirror', 0, [
  B(-0.15, 0.15, -0.16, 0.16, 0.00, 0.34, 'porcelain', { mt: 'porcelain' }),
  B(-0.34, 0.34, -0.24, 0.24, 0.34, 0.45, 'porcelain', { mt: 'basin' }),
  B(0.05, 0.15, -0.20, -0.10, 0.45, 0.58, 'brass'),       // faucet
  B(-0.32, 0.32, -0.28, -0.20, 0.55, 1.05, 'glass', { my: 'glass', mx: 'brass' }),
  B(-0.35, 0.35, -0.29, -0.19, 0.51, 0.56, 'brass'),
  B(-0.35, 0.35, -0.29, -0.19, 1.04, 1.09, 'brass'),
]);
defKind('bathShelf', 90, [
  B(-0.30, 0.30, -0.20, 0.28, 0.00, 1.00, 'dwood', { mx: 'shelf', my: 'shelf', mt: 'woodH' }),
]);
defKind('laundryBasket', 0, [
  B(-0.29, 0.29, -0.29, 0.29, 0.00, 0.34, 'wicker', { mt: 'linen' }),
  B(-0.22, 0.22, -0.20, 0.20, 0.34, 0.42, 'linen', { mt: 'linen' }),
]);

/* ---- 1F Kitchen ---- */
defKind('fridge', 0, [
  B(-0.36, 0.36, -0.40, 0.40, 0.02, 1.20, 'cream', { mt: 'cream', mx: 'cream', my: 'cream' }),
  B(-0.30, 0.30, -0.42, -0.39, 0.16, 0.44, 'iron'),
]);
defKind('stoveCounter', 0, [
  B(-0.52, 0.52, -0.34, 0.34, 0.00, 0.37, 'wood', { my: 'cabinet', mx: 'wood', mt: 'woodH' }),
  B(-0.55, 0.55, -0.36, 0.36, 0.37, 0.44, 'cream', { mt: 'cream' }),
  B(-0.30, 0.30, -0.30, 0.02, 0.44, 0.485, 'iron', { mt: 'burner' }),
  B(-0.18, 0.18, -0.44, -0.36, 0.92, 1.15, 'iron'),        // range hood
]);
defKind('chinaCabinet', 270, [
  B(-0.34, 0.34, -0.04, 0.54, 0.00, 1.12, 'dwood', { mx: 'dwood', my: 'china', mt: 'dwood' }),
  B(-0.36, 0.36, -0.06, 0.56, 1.10, 1.18, 'woodH'),
]);
defKind('diningTable', 0, [
  B(-0.58, 0.58, -0.32, 0.32, 0.36, 0.43, 'wood', { mt: 'runner' }),
  B(-0.52, -0.44, -0.26, -0.18, 0.00, 0.36, 'dwood'),
  B(0.44, 0.52, -0.26, -0.18, 0.00, 0.36, 'dwood'),
  B(-0.52, -0.44, 0.18, 0.26, 0.00, 0.36, 'dwood'),
  B(0.44, 0.52, 0.18, 0.26, 0.00, 0.36, 'dwood'),
]);
defKind('diningChair', 0, [
  B(-0.18, 0.18, -0.18, 0.18, 0.24, 0.30, 'wood', { mt: 'crimson' }),
  B(-0.18, 0.18, -0.19, -0.13, 0.30, 0.54, 'dwood', { mx: 'dwood', my: 'dwood' }),
  B(-0.16, -0.10, -0.16, -0.10, 0.00, 0.24, 'dwood'),
  B(0.10, 0.16, -0.16, -0.10, 0.00, 0.24, 'dwood'),
  B(-0.16, -0.10, 0.10, 0.16, 0.00, 0.24, 'dwood'),
  B(0.10, 0.16, 0.10, 0.16, 0.00, 0.24, 'dwood'),
]);
defKind('fireplace', 0, [
  B(-0.52, 0.52, -0.34, 0.34, 0.00, 0.84, 'brick', { mt: 'dwood' }),
  B(-0.56, 0.56, -0.36, 0.38, 0.82, 0.90, 'dwood', { mt: 'woodH' }),
  B(-0.26, 0.26, -0.365, -0.32, 0.04, 0.46, 'firebox', { my: 'firebox' }),
]);
defKind('bookshelf', 90, [
  B(-0.36, 0.36, -0.26, 0.30, 0.00, 1.12, 'dwood', { mx: 'books', my: 'books', mt: 'woodH' }),
]);
defKind('grandClock', 0, [
  B(-0.22, 0.22, -0.30, 0.26, 0.00, 1.04, 'dwood', { my: 'clock', mx: 'dwood' }),
  B(-0.24, 0.24, -0.28, 0.24, 1.04, 1.36, 'dwood', { mt: 'brass' }),
]);
defKind('sofa', 0, [
  B(-0.56, 0.56, -0.34, 0.34, 0.08, 0.26, 'crimson', { mt: 'crimson' }),
  B(-0.56, 0.56, 0.18, 0.36, 0.26, 0.48, 'crimson', { mt: 'crimson' }),
  B(-0.62, -0.52, -0.36, 0.36, 0.08, 0.40, 'crimson', { mt: 'crimson' }),
  B(0.52, 0.62, -0.36, 0.36, 0.08, 0.40, 'crimson', { mt: 'crimson' }),
  B(-0.56, -0.50, -0.32, -0.26, 0.00, 0.08, 'dwood'),
  B(0.50, 0.56, -0.32, -0.26, 0.00, 0.08, 'dwood'),
  B(-0.56, -0.50, 0.26, 0.32, 0.00, 0.08, 'dwood'),
  B(0.50, 0.56, 0.26, 0.32, 0.00, 0.08, 'dwood'),
]);
defKind('lowTable', 0, [
  B(-0.40, 0.40, -0.24, 0.24, 0.22, 0.28, 'wood', { mt: 'woodTop' }),
  B(-0.34, -0.28, -0.19, -0.13, 0.00, 0.22, 'dwood'),
  B(0.28, 0.34, -0.19, -0.13, 0.00, 0.22, 'dwood'),
  B(-0.34, -0.28, 0.13, 0.19, 0.00, 0.22, 'dwood'),
  B(0.28, 0.34, 0.13, 0.19, 0.00, 0.22, 'dwood'),
]);

/* ---- 2F Bedroom ---- */
defKind('bed', 0, [
  B(-0.56, 0.56, -0.42, 0.44, 0.12, 0.33, 'dwood', { mt: 'mat', my: 'dwood' }),
  B(-0.58, 0.58, -0.45, -0.36, 0.00, 0.66, 'dwood', { mt: 'woodH' }),
  B(-0.34, 0.30, -0.32, -0.10, 0.33, 0.42, 'linen', { mt: 'white' }),
  B(-0.56, 0.56, 0.02, 0.44, 0.33, 0.40, 'teal', { mt: 'teal' }),
  B(-0.54, -0.46, 0.34, 0.42, 0.00, 0.12, 'dwood'),
  B(0.46, 0.54, 0.34, 0.42, 0.00, 0.12, 'dwood'),
]);
defKind('wardrobe', 90, [
  B(-0.34, 0.34, -0.26, 0.30, 0.00, 1.18, 'dwood', { mx: 'dwood', my: 'wardrobe', mt: 'woodH' }),
]);
defKind('vanityMirror', 0, [
  B(-0.20, 0.20, -0.20, 0.20, 0.00, 0.30, 'mahog'),
  B(-0.38, 0.38, -0.30, 0.26, 0.30, 0.38, 'mahog', { mt: 'woodTop' }),
  B(-0.30, 0.30, -0.31, -0.25, 0.42, 0.98, 'glass', { mx: 'brass', my: 'glass' }),
  B(-0.32, 0.32, -0.32, -0.24, 0.96, 1.01, 'brass'),
]);
defKind('chestOfDrawers', 0, [
  B(-0.36, 0.36, -0.28, 0.28, 0.06, 0.64, 'mahog', { my: 'drawers', mx: 'woodH', mt: 'mahog' }),
  B(-0.32, -0.26, -0.24, -0.18, 0.00, 0.06, 'dwood'),
  B(0.26, 0.32, -0.24, -0.18, 0.00, 0.06, 'dwood'),
  B(-0.32, -0.26, 0.18, 0.24, 0.00, 0.06, 'dwood'),
  B(0.26, 0.32, 0.18, 0.24, 0.00, 0.06, 'dwood'),
]);
defKind('clothingCase', 0, [
  B(-0.40, 0.40, -0.25, 0.25, 0.00, 0.38, 'case', { mx: 'case', my: 'case', mt: 'case' }),
  B(-0.36, 0.36, -0.21, 0.21, 0.38, 0.43, 'case', { mt: 'case' }),
]);
defKind('nightstand', 0, [
  B(-0.22, 0.22, -0.20, 0.20, 0.04, 0.36, 'dwood', { my: 'drawers', mx: 'dwood', mt: 'woodTop' }),
  B(-0.18, -0.13, -0.16, -0.11, 0.00, 0.04, 'dwood'),
  B(0.13, 0.18, -0.16, -0.11, 0.00, 0.04, 'dwood'),
  B(-0.18, -0.13, 0.11, 0.16, 0.00, 0.04, 'dwood'),
  B(0.13, 0.18, 0.11, 0.16, 0.00, 0.04, 'dwood'),
]);

/* ---- 2F Study ---- */
defKind('studyDesk', 0, [
  B(-0.60, 0.60, -0.32, 0.32, 0.38, 0.45, 'wood', { mt: 'woodTop' }),
  B(-0.56, -0.34, -0.28, 0.26, 0.00, 0.38, 'mahog', { my: 'drawers', mx: 'mahog' }),
  B(0.34, 0.56, -0.28, 0.26, 0.00, 0.38, 'mahog', { my: 'drawers', mx: 'mahog' }),
  B(-0.34, 0.34, -0.30, 0.10, 0.24, 0.38, 'mahog', { my: 'drawers' }),
  B(-0.16, 0.14, -0.16, 0.10, 0.45, 0.48, 'paper', { mt: 'paper' }),   // papers / ledger
]);
defKind('studyChair', 0, [
  B(-0.19, 0.19, -0.19, 0.19, 0.26, 0.34, 'leather', { mt: 'leather' }),
  B(-0.19, 0.19, -0.20, -0.13, 0.34, 0.62, 'leather', { mt: 'dwood', mx: 'dwood' }),
  B(-0.17, -0.11, -0.17, -0.11, 0.00, 0.26, 'dwood'),
  B(0.11, 0.17, -0.17, -0.11, 0.00, 0.26, 'dwood'),
  B(-0.17, -0.11, 0.11, 0.17, 0.00, 0.26, 'dwood'),
  B(0.11, 0.17, 0.11, 0.17, 0.00, 0.26, 'dwood'),
]);
defKind('bookshelf2', 270, [
  B(-0.34, 0.34, -0.06, 0.50, 0.00, 1.15, 'dwood', { mx: 'books', my: 'books', mt: 'woodH' }),
]);
defKind('globe', 0, [
  B(-0.14, 0.14, -0.14, 0.14, 0.00, 0.12, 'dwood'),
  B(-0.20, 0.20, -0.20, 0.20, 0.12, 0.46, 'globe', { mt: 'globe' }),
]);
defKind('safe', 0, [
  B(-0.32, 0.32, -0.30, 0.30, 0.00, 0.44, 'safe', { my: 'safe', mx: 'safe', mt: 'iron' }),
  B(-0.36, 0.36, -0.33, 0.33, 0.44, 0.49, 'iron', { mt: 'iron' }),
]);
defKind('woodenCrate', 0, [
  B(-0.30, 0.30, -0.30, 0.30, 0.00, 0.38, 'crate', { mx: 'crate', my: 'crate', mt: 'crate' }),
]);

/* ---- 2F Kids' Room / Attic ---- */
defKind('crib', 0, [
  B(-0.42, 0.42, -0.42, 0.42, 0.10, 0.24, 'dwood', { mt: 'mat' }),
  B(-0.46, -0.40, -0.46, -0.40, 0.00, 0.52, 'woodH'),
  B(0.40, 0.46, -0.46, -0.40, 0.00, 0.52, 'woodH'),
  B(-0.46, -0.40, 0.40, 0.46, 0.00, 0.52, 'woodH'),
  B(0.40, 0.46, 0.40, 0.46, 0.00, 0.52, 'woodH'),
  B(-0.44, 0.44, -0.45, -0.41, 0.40, 0.47, 'woodH'),
  B(-0.44, 0.44, 0.41, 0.45, 0.40, 0.47, 'woodH'),
  B(-0.45, -0.41, -0.44, 0.44, 0.40, 0.47, 'woodH'),
  B(0.41, 0.45, -0.44, 0.44, 0.40, 0.47, 'woodH'),
]);
defKind('rockingHorse', 0, [
  B(-0.26, 0.26, -0.11, 0.11, 0.20, 0.40, 'wood'),
  B(-0.38, -0.20, -0.10, 0.10, 0.36, 0.56, 'wood'),
  B(-0.24, -0.16, -0.10, -0.05, 0.00, 0.20, 'dwood'),
  B(0.16, 0.24, -0.10, -0.05, 0.00, 0.20, 'dwood'),
  B(-0.24, -0.16, 0.05, 0.10, 0.00, 0.20, 'dwood'),
  B(0.16, 0.24, 0.05, 0.10, 0.00, 0.20, 'dwood'),
  B(-0.30, 0.30, -0.14, 0.14, 0.00, 0.05, 'dwood'), // rocker base
]);
defKind('atticShelf', 90, [
  B(-0.34, 0.34, -0.24, 0.30, 0.00, 1.00, 'dwood', { mx: 'shelf', my: 'shelf', mt: 'woodH' }),
]);
defKind('toyBox', 0, [
  B(-0.36, 0.36, -0.30, 0.30, 0.00, 0.34, 'toybox', { mx: 'toybox', my: 'toybox', mt: 'gold' }),
  B(-0.30, 0.30, -0.22, 0.20, 0.34, 0.42, 'gold', { mt: 'gold' }),
]);
defKind('oldTrunk', 0, [
  B(-0.36, 0.36, -0.26, 0.26, 0.00, 0.30, 'trunk', { mx: 'trunk', my: 'trunk', mt: 'trunk' }),
  B(-0.34, 0.34, -0.24, 0.24, 0.30, 0.37, 'trunk', { mt: 'trunk' }),
]);
defKind('costumeCase', 0, [
  B(-0.36, 0.36, -0.26, 0.26, 0.00, 0.38, 'casePurple', { mx: 'casePurple', my: 'casePurple', mt: 'mahog' }),
]);

/* ---- v0.8 clutter: messy-house props (cardboard, books, bags, broken frame…) ---- */
defKind('towelPile', 0, [
  B(-0.24, 0.24, -0.18, 0.18, 0.00, 0.10, 'white', { mx: 'white', my: 'white', mt: 'white' }),
  B(-0.22, 0.20, -0.16, 0.16, 0.10, 0.20, 'teal', { mx: 'teal', my: 'teal', mt: 'teal' }),
  B(-0.20, 0.22, -0.18, 0.14, 0.20, 0.30, 'linen', { mx: 'linen', my: 'linen', mt: 'linen' }),
]);
defKind('mopBucket', 0, [
  B(-0.20, 0.16, -0.18, 0.18, 0.00, 0.26, 'iron', { mx: 'iron', my: 'iron', mt: 'basin' }),
  B(0.18, 0.24, -0.04, 0.02, 0.00, 0.58, 'dwood', { mx: 'dwood', my: 'dwood', mt: 'dwood' }),
  B(0.10, 0.26, -0.12, 0.06, 0.00, 0.09, 'linen', { mx: 'linen', my: 'linen', mt: 'linen' }),
]);
defKind('cardboardBox', 0, [
  B(-0.30, 0.30, -0.24, 0.24, 0.00, 0.42, 'cardboard', { mx: 'cardboard', my: 'cardboard', mt: 'cardboard' }),
  B(-0.05, 0.05, -0.245, 0.245, 0.42, 0.43, 'cardboard', { mt: 'cardboard' }),
]);
defKind('boxStack', 0, [
  B(-0.34, 0.34, -0.28, 0.28, 0.00, 0.36, 'cardboard', { mx: 'cardboard', my: 'cardboard', mt: 'cardboard' }),
  B(-0.28, 0.26, -0.24, 0.20, 0.36, 0.64, 'cardboard', { mx: 'cardboard', my: 'cardboard', mt: 'cardboard' }),
  B(-0.20, 0.18, -0.18, 0.14, 0.64, 0.88, 'cardboard', { mx: 'cardboard', my: 'cardboard', mt: 'cardboard' }),
]);
defKind('fallenChair', 0, [
  // toppled dining chair lying on its side
  B(-0.22, 0.22, -0.22, 0.22, 0.05, 0.13, 'wood', { mt: 'crimson' }),
  B(-0.22, 0.22, 0.22, 0.46, 0.01, 0.09, 'dwood', { mt: 'dwood' }),
  B(-0.32, -0.22, -0.20, -0.12, 0.04, 0.12, 'dwood'),
  B(-0.32, -0.22, 0.10, 0.18, 0.04, 0.12, 'dwood'),
  B(0.22, 0.32, -0.20, -0.12, 0.04, 0.12, 'dwood'),
  B(0.22, 0.32, 0.10, 0.18, 0.04, 0.12, 'dwood'),
]);
defKind('bookPile', 0, [
  // uneven stacks of books and magazines
  B(-0.24, 0.22, -0.18, 0.16, 0.00, 0.055, 'books', { mx: 'books', my: 'books', mt: 'paper' }),
  B(-0.20, 0.24, -0.15, 0.19, 0.055, 0.11, 'crimson', { mx: 'crimson', my: 'crimson', mt: 'paper' }),
  B(-0.23, 0.19, -0.18, 0.14, 0.11, 0.165, 'teal', { mx: 'teal', my: 'teal', mt: 'paper' }),
  B(-0.18, 0.22, -0.13, 0.17, 0.165, 0.215, 'leather', { mx: 'leather', my: 'leather', mt: 'paper' }),
  B(-0.16, 0.16, -0.12, 0.10, 0.215, 0.255, 'newspaper', { mx: 'newspaper', my: 'newspaper', mt: 'newspaper' }),
]);
defKind('magazinePile', 0, [
  B(-0.22, 0.22, -0.16, 0.16, 0.00, 0.04, 'newspaper', { mx: 'newspaper', my: 'newspaper', mt: 'newspaper' }),
  B(-0.20, 0.24, -0.18, 0.14, 0.04, 0.08, 'paper', { mx: 'paper', my: 'paper', mt: 'newspaper' }),
  B(-0.24, 0.18, -0.14, 0.18, 0.08, 0.12, 'newspaper', { mx: 'newspaper', my: 'newspaper', mt: 'newspaper' }),
  B(-0.18, 0.20, -0.16, 0.15, 0.12, 0.155, 'crimson', { mx: 'crimson', my: 'crimson', mt: 'newspaper' }),
]);
defKind('trashBag', 0, [
  B(-0.26, 0.18, -0.22, 0.20, 0.00, 0.34, 'rubbish', { mx: 'rubbish', my: 'rubbish', mt: 'rubbish' }),
  B(-0.14, -0.02, -0.12, -0.02, 0.34, 0.44, 'white', { mt: 'white' }),
  B(0.04, 0.30, -0.10, 0.22, 0.00, 0.24, 'rubbish', { mx: 'rubbish', my: 'rubbish', mt: 'rubbish' }),
]);
defKind('brokenFrame', 0, [
  // a cracked picture frame leaning against the wall with loose glass shards
  B(-0.30, 0.30, -0.04, 0.04, 0.00, 0.54, 'gold', { mx: 'gold', my: 'artwork', mt: 'gold' }),
  B(-0.34, 0.34, -0.055, 0.055, 0.54, 0.585, 'gold', { mx: 'gold', my: 'gold', mt: 'gold' }),
  B(-0.34, 0.34, -0.055, 0.055, -0.005, 0.035, 'gold', { mx: 'gold', my: 'gold', mt: 'gold' }),
  B(-0.14, 0.08, 0.06, 0.14, 0.00, 0.025, 'glass', { mt: 'glass' }),
  B(0.12, 0.30, 0.05, 0.11, 0.00, 0.02, 'glass', { mt: 'glass' }),
]);
defKind('storageRack', 90, [
  // metal storage rack in the attic/storeroom with boxes on its shelves
  B(-0.38, 0.38, -0.26, 0.26, 0.00, 0.04, 'iron'),
  B(-0.38, -0.33, -0.26, 0.26, 0.00, 1.08, 'iron'),
  B(0.33, 0.38, -0.26, 0.26, 0.00, 1.08, 'iron'),
  B(-0.38, 0.38, -0.26, -0.22, 0.30, 0.34, 'iron', { mt: 'dwood' }),
  B(-0.38, 0.38, -0.26, 0.26, 0.30, 0.335, 'iron', { mt: 'dwood' }),
  B(-0.38, 0.38, -0.26, 0.26, 0.60, 0.635, 'iron', { mt: 'dwood' }),
  B(-0.38, 0.38, -0.26, 0.26, 0.90, 0.935, 'iron', { mt: 'dwood' }),
  B(-0.30, 0.02, -0.18, 0.16, 0.335, 0.56, 'cardboard', { mx: 'cardboard', my: 'cardboard', mt: 'cardboard' }),
  B(-0.26, 0.10, -0.16, 0.14, 0.635, 0.82, 'newspaper', { mx: 'newspaper', my: 'newspaper', mt: 'newspaper' }),
  B(0.08, 0.30, -0.18, 0.12, 0.635, 0.74, 'crimson', { mx: 'crimson', my: 'crimson', mt: 'paper' }),
]);
defKind('oldTV', 0, [
  // old CRT television set: wooden cabinet, dead screen, speaker grille
  B(-0.32, 0.32, -0.24, 0.24, 0.00, 0.36, 'tvBody', { mx: 'tvBody', my: 'tvBody', mt: 'woodTop' }),
  B(-0.25, 0.14, -0.26, -0.245, 0.09, 0.31, 'tvScreen', { mx: 'iron', my: 'tvScreen' }),
  B(0.20, 0.28, -0.26, -0.245, 0.12, 0.30, 'iron', { my: 'tvBody' }),
]);
defKind('paintCans', 0, [
  B(-0.30, -0.12, -0.14, 0.04, 0.00, 0.20, 'paint', { mx: 'paint', my: 'paint', mt: 'iron' }),
  B(-0.10, 0.06, -0.18, -0.02, 0.00, 0.18, 'paint', { mx: 'paint', my: 'paint', mt: 'iron' }),
  B(0.08, 0.24, -0.10, 0.08, 0.00, 0.20, 'paint', { mx: 'paint', my: 'paint', mt: 'iron' }),
  B(0.02, 0.30, 0.02, 0.22, 0.00, 0.03, 'newspaper', { mt: 'newspaper' }),
]);
defKind('suitcase', 0, [
  B(-0.24, 0.24, -0.11, 0.11, 0.00, 0.52, 'case', { mx: 'case', my: 'case', mt: 'case' }),
  B(-0.09, 0.09, -0.04, 0.04, 0.52, 0.58, 'leather', { mx: 'leather', my: 'leather', mt: 'leather' }),
  B(-0.26, 0.26, -0.13, 0.13, 0.50, 0.53, 'leather', { mx: 'leather', my: 'leather', mt: 'leather' }),
]);
defKind('clutterPile', 0, [
  // heap of misc junk: small box, magazines, books
  B(-0.30, 0.04, -0.22, 0.14, 0.00, 0.28, 'cardboard', { mx: 'cardboard', my: 'cardboard', mt: 'cardboard' }),
  B(0.00, 0.32, -0.20, 0.08, 0.00, 0.15, 'newspaper', { mx: 'newspaper', my: 'newspaper', mt: 'newspaper' }),
  B(-0.12, 0.16, 0.08, 0.24, 0.00, 0.20, 'books', { mx: 'books', my: 'books', mt: 'paper' }),
  B(-0.20, 0.10, -0.16, 0.06, 0.28, 0.36, 'leather', { mx: 'leather', my: 'leather', mt: 'leather' }),
]);
/* ---- props sitting ON tables / desks (z starts at the table top) ---- */
defKind('tableProps', 0, [
  B(-0.38, -0.20, -0.10, 0.10, 0.43, 0.47, 'white', { mt: 'white' }),
  B(0.16, 0.26, -0.12, -0.02, 0.43, 0.47, 'white', { mt: 'white' }),
  B(0.02, 0.10, 0.02, 0.10, 0.43, 0.62, 'glass', { mx: 'glass', my: 'glass', mt: 'glass' }),
  B(-0.10, 0.08, -0.20, -0.12, 0.43, 0.45, 'paper', { mt: 'paper' }),
  B(0.28, 0.36, 0.08, 0.16, 0.43, 0.55, 'brass', { mx: 'brass', my: 'brass', mt: 'brass' }),
]);
defKind('lowTableProps', 0, [
  B(-0.24, -0.02, -0.14, 0.10, 0.28, 0.31, 'newspaper', { mx: 'newspaper', my: 'newspaper', mt: 'newspaper' }),
  B(-0.22, -0.06, -0.12, 0.08, 0.31, 0.335, 'paper', { mx: 'paper', my: 'paper', mt: 'newspaper' }),
  B(0.10, 0.18, -0.06, 0.02, 0.28, 0.37, 'porcelain', { mx: 'porcelain', my: 'porcelain', mt: 'basin' }),
  B(0.18, 0.28, 0.06, 0.16, 0.28, 0.36, 'glass', { mx: 'glass', my: 'glass', mt: 'glass' }),
]);
defKind('deskProps', 0, [
  B(-0.38, -0.30, -0.14, -0.06, 0.45, 0.60, 'brass', { mx: 'brass', my: 'brass', mt: 'brass' }),
  B(-0.46, -0.22, -0.24, 0.02, 0.60, 0.72, 'green', { mx: 'green', my: 'green', mt: 'gold' }),
  B(0.02, 0.26, -0.14, 0.06, 0.45, 0.47, 'paper', { mx: 'paper', my: 'paper', mt: 'paper' }),
  B(-0.06, 0.14, 0.08, 0.20, 0.45, 0.54, 'books', { mx: 'books', my: 'books', mt: 'paper' }),
  B(0.28, 0.35, 0.08, 0.15, 0.45, 0.53, 'black', { mx: 'black', my: 'black', mt: 'black' }),
]);

/** Fallback box for any kind without a bespoke spec. */
function fallbackBoxes(f) {
  const hw = Math.max(0.22, f.r * 0.7);
  return [B(-hw, hw, -hw, hw, 0, Math.max(0.35, f.height), 'wood', { mt: 'woodTop' })];
}

function rotateBox(b, cx, cy, rot) {
  let u0 = cx + b.u0, u1 = cx + b.u1, v0 = cy + b.v0, v1 = cy + b.v1;
  let x0, x1, y0, y1;
  if (rot === 90) {            // world x = cx - v ; world y = cy + u
    x0 = cx - b.v1; x1 = cx - b.v0; y0 = cy + b.u0; y1 = cy + b.u1;
  } else if (rot === 180) {    // world x = cx - u ; world y = cy - v
    x0 = cx - b.u1; x1 = cx - b.u0; y0 = cy - b.v1; y1 = cy - b.v0;
  } else if (rot === 270) {    // world x = cx + v ; world y = cy - u
    x0 = cx + b.v0; x1 = cx + b.v1; y0 = cy - b.u1; y1 = cy - b.u0;
  } else {                     // rot 0: world x = cx + u ; world y = cy + v
    x0 = cx + b.u0; x1 = cx + b.u1; y0 = cy + b.v0; y1 = cy + b.v1;
  }
  // Local u-end faces / v-end faces map to world x / y faces depending on rot.
  const swap = rot === 90 || rot === 270;
  return {
    x0, x1, y0, y1, z0: b.z0, z1: b.z1,
    mx: swap ? b.my : b.mx, my: swap ? b.mx : b.my, mt: b.mt,
  };
}

/* ---- v0.8 3D staircase (1F ↔ 2F stairwell: treads, carpet runner, handrails) ----
   Pseudo-furniture objects rendered by the same per-pixel depth-buffered
   box renderer, but NOT in FURNITURE: they add no collider and never scale
   down near the lens (noScale). Both floors share the same stairwell tiles
   (x13..15, y1..3); each flight rises toward the north wall (y=1). */
export const STAIR_GEOM = { x0: 13.0, x1: 16.0, y0: 1.0, y1: 4.0, steps: 9, rise: 0.052 };
export function buildStairs3D() {
  const G0 = STAIR_GEOM;
  const boxes = [];
  const stepD = (G0.y1 - G0.y0) / G0.steps;
  for (let i = 0; i < G0.steps; i++) {
    const y1 = G0.y1 - i * stepD;
    const y0 = y1 - stepD;
    const top = G0.rise * (i + 1);
    // solid step block: south face = riser, top = wooden tread
    boxes.push({ x0: 13.03, x1: 15.97, y0, y1, z0: 0, z1: top, mx: 'wood', my: 'dwood', mt: 'woodTop' });
    // crimson carpet runner on the middle of the tread
    boxes.push({ x0: 14.14, x1: 15.86, y0: y0 + 0.015, y1: y1 - 0.015, z0: top - 0.006, z1: top + 0.008, mx: 'crimson', my: 'crimson', mt: 'stairRunner' });
    // handrail bars following the slope on both sides
    boxes.push({ x0: 13.02, x1: 13.12, y0, y1, z0: top + 0.20, z1: top + 0.28, mx: 'mahog', my: 'mahog', mt: 'mahog' });
    boxes.push({ x0: 15.88, x1: 15.98, y0, y1, z0: top + 0.20, z1: top + 0.28, mx: 'mahog', my: 'mahog', mt: 'mahog' });
  }
  // balusters every other step
  for (let i = 0; i < G0.steps; i += 2) {
    const yb = G0.y1 - (i + 0.5) * stepD;
    const top = G0.rise * (i + 1);
    boxes.push({ x0: 13.03, x1: 13.11, y0: yb - 0.035, y1: yb + 0.035, z0: top * 0.4, z1: top + 0.22, mx: 'dwood', my: 'dwood', mt: 'mahog' });
    boxes.push({ x0: 15.89, x1: 15.97, y0: yb - 0.035, y1: yb + 0.035, z0: top * 0.4, z1: top + 0.22, mx: 'dwood', my: 'dwood', mt: 'mahog' });
  }
  // newel posts at the foot of the staircase
  boxes.push({ x0: 13.0, x1: 13.13, y0: 3.80, y1: 3.96, z0: 0, z1: 0.42, mx: 'mahog', my: 'mahog', mt: 'brass' });
  boxes.push({ x0: 15.87, x1: 16.0, y0: 3.80, y1: 3.96, z0: 0, z1: 0.42, mx: 'mahog', my: 'mahog', mt: 'brass' });
  const zTop = G0.rise * G0.steps + 0.30;
  const mk = (floor) => ({
    idx: `stairs_${floor}`, id: `stairs_${floor}`, stair: true, noScale: true, floor,
    boxes: boxes.map((b) => ({ ...b })),
    aabb: { x0: G0.x0, x1: G0.x1, y0: G0.y0, y1: G0.y1, zTop },
    boxTop: zTop, zTop,
  });
  return [mk(1), mk(2)];
}

/** Build world-space boxes + overall bounds for every furniture instance. */
export function initFurniture3D(list) {
  for (const f of list) {
    if (f.boxes) continue;
    const kd = KINDS[f.kind];
    const local = kd ? kd.boxes : fallbackBoxes(f);
    const rot = kd ? kd.rot : 0;
    const boxes = local.map((b) => rotateBox(b, f.x, f.y, rot));
    f.boxes = boxes;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, zTop = 0;
    for (const b of boxes) {
      if (b.x0 < x0) x0 = b.x0; if (b.x1 > x1) x1 = b.x1;
      if (b.y0 < y0) y0 = b.y0; if (b.y1 > y1) y1 = b.y1;
      if (b.z1 > zTop) zTop = b.z1;
    }
    f.aabb = { x0, x1, y0, y1, zTop };
    f.boxTop = zTop;
    f.rot = rot;
  }
  return list;
}

export { MATS, MAT_META, KINDS };
