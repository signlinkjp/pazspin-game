// Zero-image raycasting renderer (originality edition).
//  - 256x256 painterly procedural textures with smooth bilinear sampling
//  - per-room ambient / fog colour + flickering tungsten vs moonlight
//  - corner ambient occlusion + gloss reflections on floors
//  - "analog spectral" scope lens: cyan (spirit) x amber (vacuum tube) duotone
//  - depth-tested billboard sprites with suction warp toward the muzzle
//  - atmosphere: floating dust / bathroom steam / moon shafts

import { FLOORS, MAP_W, MAP_H, WALL_MAT, AREAS } from './maps.js';
import { clamp } from './utils.js';
import { MATS, MAT_META } from './furn3d.js';

// ---- v0.3 camera FOV: portrait-tuned wide view ----
// plane scale = tan(hfov/2). 0.92 gives a ~85° horizontal sweep on a 390x844
// phone (was 0.66 / 66.8°, which felt like binoculars in narrow rooms).
export const BASE_PLANE = 0.92;         // portrait normal view (~85.2°)
export const LANDSCAPE_PLANE = 0.86;    // PC / landscape view (~81.4°)
export const SCOPE_PLANE = 0.75;        // scope view (~60.2°, was 0.30 / 33.4°)
export const SCOPE_ZOOM = BASE_PLANE / SCOPE_PLANE;
export const PORTRAIT_ZOOM = 0.86;      // vertical relief factor in portrait (more of the room fits)

// ---- near-camera safety clamps (fixes "camera crushed into screen") ----
// Wall columns can never be closer than this, so a wall pressed against the lens
// cannot stretch a single texel column across the whole screen.
export const MIN_WALL_DIST = 0.30;
// Billboard sprites (ghosts / markers) never draw closer than this transformY
// nor larger than this multiple of the internal screen height.
export const SPRITE_MIN_DIST = 0.35;
export const MAX_SPRITE_SCALE = 1.12;
// 3D furniture: a piece close to the camera is softly shrunk around its
// footprint so a sink / column never fills the whole screen (fraction of the
// screen width / height that one furniture piece may cover).
export const MAX_FURN_SCREEN_W = 0.76;
export const MAX_FURN_SCREEN_H = 1.02;
export const FURN_MIN_SCALE = 0.26;

/* --------------------------- ROOM PALETTES ------------------------------ */
// ambient: RGB multiplier added to the lit texture; fog: far-haze RGB add;
// fa/ff/fs: flicker amplitude / frequency / slow wobble.
const ZONE_IDS = ['f1_bath', 'f1_kitchen', 'f1_living', 'f1_hall', 'f2_bed', 'f2_study', 'f2_attic', 'f2_hall'];
const ZONE_INDEX = {};
ZONE_IDS.forEach((id, i) => { ZONE_INDEX[id] = i; });

const ZONE_PAL = [
  { amb: [0.045, 0.082, 0.088], fog: [5, 30, 28], fa: 0.07, ff: 7.3, fs: 0.9 },   // bath: celadon steam
  { amb: [0.108, 0.078, 0.036], fog: [30, 18, 6], fa: 0.20, ff: 9.7, fs: 1.3 },   // kitchen: amber bulb
  { amb: [0.104, 0.048, 0.040], fog: [30, 6, 12], fa: 0.11, ff: 5.1, fs: 0.8 },   // living: crimson
  { amb: [0.052, 0.056, 0.094], fog: [10, 12, 34], fa: 0.05, ff: 3.1, fs: 0.6 },   // hall: indigo
  { amb: [0.066, 0.046, 0.086], fog: [16, 8, 32], fa: 0.07, ff: 4.3, fs: 0.7 },   // bedroom: violet
  { amb: [0.092, 0.066, 0.038], fog: [28, 18, 8], fa: 0.12, ff: 6.7, fs: 1.0 },   // study: sepia lamp
  { amb: [0.068, 0.052, 0.036], fog: [24, 15, 6], fa: 0.06, ff: 3.7, fs: 0.5 },   // attic: dusty sepia
  { amb: [0.052, 0.056, 0.094], fog: [10, 12, 34], fa: 0.05, ff: 3.1, fs: 0.6 },   // 2F hall
];
const WALL_ZONE = { wallBath: 0, wallKitchen: 1, wallLiving: 2, wallHall: 3, wallBedroom: 4, wallStudy: 5, wallAttic: 6, wallWindow: -1 };
const FLOOR_GLOSS = { floorBath: 0.62, floorHall: 0.55, floorWood: 0.36, floorStudy: 0.30, floorKitchen: 0.26, floorCarpet: 0.04, floorLiving: 0.04, floorAttic: 0.05 };

/* ------------------ SPECTRAL SCOPE DUOTONE LUT (cyan x amber) ----------- */
const GRADE_STOPS = [
  [0.00, 8, 13, 22],
  [0.12, 22, 43, 57],
  [0.28, 42, 79, 98],
  [0.44, 65, 118, 137],
  [0.58, 96, 155, 171],
  [0.70, 136, 183, 194],
  [0.80, 179, 203, 205],
  [0.90, 214, 218, 211],
  [1.00, 235, 230, 221],
];
const GRADE_LUT = new Uint8Array(64 * 3);
(function buildGradeLut() {
  for (let i = 0; i < 64; i++) {
    const L = i / 63;
    let a = GRADE_STOPS[0], b = GRADE_STOPS[GRADE_STOPS.length - 1];
    for (let s = 0; s < GRADE_STOPS.length - 1; s++) {
      if (L >= GRADE_STOPS[s][0] && L <= GRADE_STOPS[s + 1][0]) { a = GRADE_STOPS[s]; b = GRADE_STOPS[s + 1]; break; }
    }
    const t = (L - a[0]) / Math.max(1e-6, b[0] - a[0]);
    GRADE_LUT[i * 3] = a[1] + (b[1] - a[1]) * t;
    GRADE_LUT[i * 3 + 1] = a[2] + (b[2] - a[2]) * t;
    GRADE_LUT[i * 3 + 2] = a[3] + (b[3] - a[3]) * t;
  }
})();

/* ------------------------- tiny deterministic rng ------------------------ */
function h32(n) {
  let x = (n | 0) * 374761393 + 668265263;
  x = (x ^ (x >>> 13)) * 1274126177;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967295;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.low = document.createElement('canvas');
    this.lowCtx = this.low.getContext('2d');
    this.cssW = 390;
    this.cssH = 844;
    this.dpr = 1;
    this.quality = 1;
    this.rw = 0;
    this.rh = 0;
    this.img = null;
    this.buf32 = null;
    this.zBuf = null;
    this.depthBuf = null;
    this.wallTop = null;
    this.wallBot = null;
    this.cone = null;
    this.cam = null;
    this.floorMats = { 1: null, 2: null };
    this.palGrid = { 1: null, 2: null };
    this.glossGrid = { 1: null, 2: null };
    this.windows = { 1: [], 2: [] };
    for (const fl of [1, 2]) {
      const F = FLOORS[fl];
      const zone = F.zones;
      const fm = [];
      const pg = new Uint8Array(MAP_W * MAP_H);
      const gg = new Float32Array(MAP_W * MAP_H);
      for (let y = 0; y < MAP_H; y++) {
        const row = new Array(MAP_W).fill(null);
        for (let x = 0; x < MAP_W; x++) {
          const ch = F.grid[y][x];
          const pidx = y * MAP_W + x;
          pg[pidx] = ZONE_INDEX[zone[y][x]] || 0;
          if (ch === 'w') this.windows[fl].push({ x: x + 0.5, y: y + 0.5 });
          if (ch === '.' || ch === 's') {
            const m = AREAS[zone[y][x]].floorMat;
            row[x] = m;
            gg[pidx] = FLOOR_GLOSS[m] || 0;
          }
        }
        fm.push(row);
      }
      this.floorMats[fl] = fm;
      this.palGrid[fl] = pg;
      this.glossGrid[fl] = gg;
    }
  }

  setSize(cssW, cssH, dpr) {
    this.cssW = Math.max(1, Math.round(cssW));
    this.cssH = Math.max(1, Math.round(cssH));
    this.dpr = Math.min(dpr || 1, 2);
    this.canvas.width = Math.round(this.cssW * this.dpr);
    this.canvas.height = Math.round(this.cssH * this.dpr);
    this.canvas.style.width = this.cssW + 'px';
    this.canvas.style.height = this.cssH + 'px';
    this.applyInternalSize();
  }

  setQuality(q) {
    const nq = clamp(q, 0.55, 1.15);
    if (Math.abs(nq - this.quality) < 0.04) return;
    this.quality = nq;
    this.applyInternalSize();
  }

  applyInternalSize() {
    const aspect = this.cssW / this.cssH;
    const targetPx = 104000 * this.quality * this.quality;
    let rw = Math.round(Math.sqrt(targetPx * aspect));
    rw = Math.max(140, Math.min(470, rw));
    const rh = Math.round(rw / aspect);
    this.rw = rw;
    this.rh = rh;
    this.low.width = rw;
    this.low.height = rh;
    this.img = this.lowCtx.createImageData(rw, rh);
    this.buf32 = new Uint32Array(this.img.data.buffer);
    this.zBuf = new Float32Array(rw);
    this.depthBuf = new Float32Array(rw * rh);
    this.wallTop = new Int16Array(rw);
    this.wallBot = new Int16Array(rw);
    this.cone = new Float32Array(rw);
  }

  render(cam, textures, sprites, furniture) {
    const rw = this.rw, rh = this.rh;
    const out = this.buf32;
    const zBuf = this.zBuf;
    const wt = this.wallTop, wb = this.wallBot;
    const coneArr = this.cone;
    const grid = FLOORS[cam.floor].grid;
    const floorMats = this.floorMats[cam.floor];
    const palGrid = this.palGrid[cam.floor];
    const glossGrid = this.glossGrid[cam.floor];
    const posX = cam.x, posY = cam.y;
    const dirX = Math.cos(cam.angle), dirY = Math.sin(cam.angle);
    const scope = !!cam.scope;
    const landscape = this.cssW / this.cssH > 1.35;
    const basePlane = landscape ? LANDSCAPE_PLANE : BASE_PLANE;
    const viewZoom = landscape ? 1.0 : PORTRAIT_ZOOM;
    const fovTan = scope ? SCOPE_PLANE : basePlane;
    const zoom = (scope ? basePlane / SCOPE_PLANE : 1) * viewZoom;
    const planeX = -dirY * fovTan, planeY = dirX * fovTan;
    const bob = cam.bob || 0;
    const shakeY = cam.shakeY || 0;
    const horizon = rh * 0.5 + bob * rh * 0.006 + shakeY * rh * 0.01;
    const flicker = cam.flicker ?? 1;
    const time = cam.time || 0;

    // camera's room palette index
    const cpx = clamp(Math.floor(posX), 0, MAP_W - 1), cpy = clamp(Math.floor(posY), 0, MAP_H - 1);
    const camZone = palGrid[cpy * MAP_W + cpx];

    // per-zone flickering light (warm tungsten bulbs vs steady cold moon)
    const zK = this._zK || (this._zK = new Float32Array(8));
    for (let zi = 0; zi < 8; zi++) {
      const P = ZONE_PAL[zi];
      let k = 1 + P.fa * (0.55 * Math.sin(time * P.ff + Math.sin(time * P.fs) * 1.7 + zi * 1.3) + 0.30 * Math.sin(time * P.ff * 2.17 + zi * 2.1));
      if (Math.sin(time * 0.53 + zi * 2.1) > 0.975) k *= 0.80;
      zK[zi] = k;
    }

    // lighting constants
    const ambK = scope ? 1.42 : 1.0;
    const flashPow = scope ? 1.65 : 1.85;
    const FR = 1.0, FG = 0.95, FB = 0.86;         // warm flashlight
    const attA = scope ? 0.045 : 0.16;
    const attB = scope ? 0.03 : 0.105;
    const fogStart = scope ? 5.0 : 2.3;
    const fogRange = scope ? 11 : 8.0;
    const fogMixMax = scope ? 0.62 : 0.95;
    const fogScale = scope ? 0.30 : 1.0;
    const conePow = scope ? 2.1 : 1.5;
    const ceilingMul = 0.40;
    const SPEC_GAIN = 0.85;
    const LUT = GRADE_LUT;

    // Precompute cone per column
    for (let x = 0; x < rw; x++) {
      const cx = Math.abs((2 * x) / rw - 1);
      const c = 1 - cx * 1.02;
      coneArr[x] = c > 0 ? Math.pow(c, conePow) : 0;
    }

    // ---------------------------- WALLS --------------------------------
    let minPerp = 60;
    for (let x = 0; x < rw; x++) {
      const cameraX = (2 * x) / rw - 1;
      const rayDirX = dirX + planeX * cameraX;
      const rayDirY = dirY + planeY * cameraX;
      let mapX = Math.floor(posX), mapY = Math.floor(posY);
      const deltaDistX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
      const deltaDistY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);
      let stepX, stepY, sideDistX, sideDistY;
      if (rayDirX < 0) { stepX = -1; sideDistX = (posX - mapX) * deltaDistX; }
      else { stepX = 1; sideDistX = (mapX + 1 - posX) * deltaDistX; }
      if (rayDirY < 0) { stepY = -1; sideDistY = (posY - mapY) * deltaDistY; }
      else { stepY = 1; sideDistY = (mapY + 1 - posY) * deltaDistY; }

      let hit = false, side = 0, ch = '#', guard = 0;
      while (!hit && guard++ < 80) {
        if (sideDistX < sideDistY) { sideDistX += deltaDistX; mapX += stepX; side = 0; }
        else { sideDistY += deltaDistY; mapY += stepY; side = 1; }
        if (mapX < 0 || mapY < 0 || mapX >= MAP_W || mapY >= MAP_H) { hit = true; ch = '#'; break; }
        ch = grid[mapY][mapX];
        if (ch !== '.' && ch !== 's') hit = true;
      }

      let perp = side === 0
        ? (mapX - posX + (1 - stepX) / 2) / (rayDirX || 1e-9)
        : (mapY - posY + (1 - stepY) / 2) / (rayDirY || 1e-9);
      if (perp < MIN_WALL_DIST) perp = MIN_WALL_DIST;
      if (perp > 60) perp = 60;
      if (perp < minPerp) minPerp = perp;
      zBuf[x] = perp;

      let wallX = side === 0 ? posY + perp * rayDirY : posX + perp * rayDirX;
      wallX -= Math.floor(wallX);
      const texKey = WALL_MAT[ch] || 'wallHall';
      const tex = textures[texKey];
      const tData = tex.data;

      const lineH = (rh * zoom) / perp;
      const drawStart = Math.floor(horizon - lineH * 0.5);
      const drawEnd = Math.floor(horizon + lineH * 0.5);
      wt[x] = drawStart;
      wb[x] = drawEnd;

      // lighting
      const zi = WALL_ZONE[texKey];
      const pzi = zi < 0 ? camZone : zi;
      const pal = ZONE_PAL[pzi];
      const att = 1 / (1 + attA * perp + attB * perp * perp);
      const lit = flashPow * coneArr[x] * att * flicker;
      const amb = ambK * zK[pzi];
      let lr, lg, lb;
      if (zi < 0) {
        // moonlit window: emissive cold glow
        lr = 0.50 + lit * 0.62; lg = 0.58 + lit * 0.68; lb = 0.74 + lit * 0.76;
      } else {
        lr = amb * pal.amb[0] + lit * FR;
        lg = amb * pal.amb[1] + lit * FG;
        lb = amb * pal.amb[2] + lit * FB;
      }
      if (side === 1) { lr *= 0.72; lg *= 0.72; lb *= 0.72; }

      const fogF = clamp((perp - fogStart) / fogRange, 0, 1) * fogMixMax;
      const fogOut = fogF * fogScale;
      const or = pal.fog[0] * fogOut;
      const og = pal.fog[1] * fogOut;
      const ob = pal.fog[2] * fogOut;

      // bilinear sample coordinates (256-texel texture)
      const txf = wallX * 256 - 0.5;
      let tx0 = Math.floor(txf);
      const fu = txf - tx0;
      tx0 &= 255;
      const tx1 = (tx0 + 1) & 255;
      const hu0 = 1 - fu, hu1 = fu;
      const step = 256 / lineH;
      let texPos = (drawStart - horizon + lineH * 0.5) * step;
      const y0 = Math.max(0, drawStart), y1 = Math.min(rh - 1, drawEnd);
      let colIdx = y0 * rw + x;
      for (let y = y0; y <= y1; y++) {
        let ty0 = Math.floor(texPos);
        const fv = texPos - ty0;
        texPos += step;
        if (ty0 < 0) ty0 = 0; else if (ty0 > 255) ty0 = 255;
        const ty1 = ty0 < 255 ? ty0 + 1 : 255;
        const hv0 = 1 - fv;
        const r0 = (ty0 * 256 + tx0) * 3, r1 = (ty0 * 256 + tx1) * 3;
        const r2 = (ty1 * 256 + tx0) * 3, r3 = (ty1 * 256 + tx1) * 3;
        let rr = ((tData[r0] * hu0 + tData[r1] * hu1) * hv0 + (tData[r2] * hu0 + tData[r3] * hu1) * fv) * lr + or;
        let gg = ((tData[r0 + 1] * hu0 + tData[r1 + 1] * hu1) * hv0 + (tData[r2 + 1] * hu0 + tData[r3 + 1] * hu1) * fv) * lg + og;
        let bb = ((tData[r0 + 2] * hu0 + tData[r1 + 2] * hu1) * hv0 + (tData[r2 + 2] * hu0 + tData[r3 + 2] * hu1) * fv) * lb + ob;
        if (scope) {
          let L = (rr * 0.26 + gg * 0.58 + bb * 0.16) * (1 / 255);
          if (L > 1) L = 1;
          const li = ((L * 63 + 0.5) | 0) * 3;
          rr = LUT[li]; gg = LUT[li + 1]; bb = LUT[li + 2];
        } else {
          if (rr > 255) rr = 255; if (gg > 255) gg = 255; if (bb > 255) bb = 255;
        }
        out[colIdx] = 0xff000000 | ((bb | 0) << 16) | ((gg | 0) << 8) | (rr | 0);
        colIdx += rw;
      }
    }

    // ---- per-pixel depth buffer: start with the wall depth of each column ----
    // (row-major fill → sequential writes, cache-friendly)
    const dBuf = this.depthBuf;
    for (let y = 0; y < rh; y++) {
      const base = y * rw;
      for (let x = 0; x < rw; x++) dBuf[base + x] = zBuf[x];
    }

    // ------------------------- FLOOR & CEILING ---------------------------
    const rayDirX0 = dirX - planeX, rayDirY0 = dirY - planeY;
    const rayDirX1 = dirX + planeX, rayDirY1 = dirY + planeY;
    const ceilTex = textures.ceiling.data;
    const floorTexCache = {};
    const floorZone = {};
    const hInt = horizon | 0;
    const inv255 = 1 / 255;

    // pre-fetch floor textures and their zone indices lazily per material
    for (let y = 0; y < rh; y++) {
      if (y === hInt) continue;
      const isFloor = y > horizon;
      const p = isFloor ? y - horizon : horizon - y;
      if (p < 0.5) continue;
      const rowDist = (0.5 * rh * zoom) / p;
      if (rowDist > 45) continue;
      const stepX = (rowDist * (rayDirX1 - rayDirX0)) / rw;
      const stepY = (rowDist * (rayDirY1 - rayDirY0)) / rw;
      let fx = posX + rowDist * rayDirX0;
      let fy = posY + rowDist * rayDirY0;
      const attRow = 1 / (1 + attA * rowDist + attB * rowDist * rowDist);
      const flashRow = flashPow * attRow * flicker;
      const fogF = clamp((rowDist - fogStart) / fogRange, 0, 1) * fogMixMax;
      const fogOut = fogF * fogScale;
      // far rows blend toward the mean colour to kill shimmering
      const lodT = clamp((rowDist - 5.5) / 9, 0, 0.42);
      const yBase = y * rw;
      for (let x = 0; x < rw; x++, fx += stepX, fy += stepY) {
        if (isFloor) {
          if (y <= wb[x]) continue;
        } else {
          if (y >= wt[x]) continue;
        }
        const cxI = fx | 0, cyI = fy | 0;
        const inMap = cxI >= 0 && cyI >= 0 && cxI < MAP_W && cyI < MAP_H;
        const pidx = cyI * MAP_W + cxI;
        const zi = inMap ? palGrid[pidx] : camZone;
        const pal = ZONE_PAL[zi];
        const amb = ambK * zK[zi];
        const cone = coneArr[x];
        const fl = flashRow * (0.16 + 0.84 * cone);
        let lr = amb * pal.amb[0] + fl * FR;
        let lg = amb * pal.amb[1] + fl * FG;
        let lb = amb * pal.amb[2] + fl * FB;

        // corner AO: floor/ceiling pixels right next to a wall are occluded
        const rel = rowDist / (zBuf[x] || 1);
        let ao = 0;
        if (rel > 0.78) { ao = (rel - 0.78) * 2.1; if (ao > 0.52) ao = 0.52; }
        const kk = (isFloor ? 1 : ceilingMul) * (1 - ao);

        let td, mean;
        if (isFloor) {
          const fm = inMap ? floorMats[cyI][cxI] : null;
          const fk = fm || 'floorHall';
          let te = floorTexCache[fk];
          if (!te) te = floorTexCache[fk] = textures[fk];
          td = te.data; mean = te.mean;
        } else {
          td = ceilTex; mean = textures.ceiling.mean;
        }
        // bilinear sample with wrap
        const pu = fx * 256, pv = fy * 256;
        const uf = pu - Math.floor(pu), vf = pv - Math.floor(pv);
        let u0 = Math.floor(pu); let v0 = Math.floor(pv);
        const ua = u0 & 255, ub = (u0 + 1) & 255, va = v0 & 255, vb = (v0 + 1) & 255;
        const hu0 = 1 - uf, hu1 = uf, hv0 = 1 - vf, hv1 = vf;
        const ia = (va * 256 + ua) * 3, ib = (va * 256 + ub) * 3, ic = (vb * 256 + ua) * 3, id = (vb * 256 + ub) * 3;
        let tr = (td[ia] * hu0 + td[ib] * hu1) * hv0 + (td[ic] * hu0 + td[id] * hu1) * hv1;
        let tg = (td[ia + 1] * hu0 + td[ib + 1] * hu1) * hv0 + (td[ic + 1] * hu0 + td[id + 1] * hu1) * hv1;
        let tb = (td[ia + 2] * hu0 + td[ib + 2] * hu1) * hv0 + (td[ic + 2] * hu0 + td[id + 2] * hu1) * hv1;
        if (lodT > 0) {
          tr += (mean[0] - tr) * lodT; tg += (mean[1] - tg) * lodT; tb += (mean[2] - tb) * lodT;
        }
        let rr = tr * lr * kk + pal.fog[0] * fogOut;
        let gg = tg * lg * kk + pal.fog[1] * fogOut;
        let bb = tb * lb * kk + pal.fog[2] * fogOut;

        // specular gloss streak from the flashlight on polished floors
        if (isFloor && inMap) {
          const gl = glossGrid[pidx];
          if (gl > 0) {
            const sp = gl * attRow * cone * cone * flicker * SPEC_GAIN;
            const s255 = sp * 255;
            rr += s255; gg += s255 * 0.94; bb += s255 * 0.82;
          }
        }

        if (scope) {
          let L = (rr * 0.26 + gg * 0.58 + bb * 0.16) * inv255;
          if (L > 1) L = 1;
          const li = ((L * 63 + 0.5) | 0) * 3;
          rr = LUT[li]; gg = LUT[li + 1]; bb = LUT[li + 2];
        } else {
          if (rr > 255) rr = 255; if (gg > 255) gg = 255; if (bb > 255) bb = 255;
        }
        out[yBase + x] = 0xff000000 | ((bb | 0) << 16) | ((gg | 0) << 8) | (rr | 0);
      }
    }

    // ------------------------- 3D FURNITURE -----------------------------
    // True axis-aligned box furniture (procedural materials, per-pixel depth).
    const furnStats = { drawn: 0, pixels: 0, minK: 1, stairDrawn: 0, stairPixels: 0 };
    if (furniture && furniture.length) {
      this._renderFurniture(furniture, {
        floor: cam.floor, rw, rh, posX, posY, dirX, dirY, planeX, planeY, fovTan, zoom, horizon, out, zBuf, dBuf,
        coneArr, zK, camZone, palGrid, ambK, flashPow, attA, attB, fogStart, fogRange, fogMixMax, fogScale,
        flicker, scope, LUT, FR, FG, FB, furnStats, camHeat: cam.furnK || null,
      });
    }

    // --------------------------- SPRITES --------------------------------
    const invDet = 1 / (planeX * dirY - dirX * planeY);
    let maxSpriteScale = 0;
    this.scopeGhostProjections = new Map();
    if (sprites && sprites.length) {
      const sorted = sprites.slice().sort((a, b) => {
        const da = (a.x - posX) ** 2 + (a.y - posY) ** 2;
        const db = (b.x - posX) ** 2 + (b.y - posY) ** 2;
        return db - da;
      });
      for (const s of sorted) {
        const relX = s.x - posX, relY = s.y - posY;
        const tX = invDet * (dirY * relX - dirX * relY);
        let tY = invDet * (-planeY * relX + planeX * relY);
        if (tY < 0.02) continue;
        const rawDepth = tY;
        // near clamp: a ghost / furniture standing on the lens is drawn at a
        // minimum distance so its sprite never explodes over the whole screen
        if (tY < SPRITE_MIN_DIST) tY = SPRITE_MIN_DIST;
        const cx = (rw / 2) * (1 + tX / tY);
        const unit = (rh * zoom) / tY;
        const sp = s.sprite;
        const sw = sp.w, sh = sp.h;
        // max draw-scale cap: no sprite taller than rh * MAX_SPRITE_SCALE
        const fullH = unit * s.height;
        let unitEff = unit;
        // The circular scope, not the tall phone screen, determines the
        // maximum body size: this keeps the head and silhouette in the lens.
        const spectral = !!s.spectral;
        const lensMin = Math.min(rw, rh);
        const aspect = sw / sh;
        const capH = spectral ? Math.min(lensMin * 0.77 / Math.max(1, aspect), rh * MAX_SPRITE_SCALE) : rh * MAX_SPRITE_SCALE;
        if (fullH > capH) unitEff = unit * capH / fullH;
        const hPx = unitEff * s.height;
        if (hPx < 0.5) continue;
        if (hPx / rh > maxSpriteScale) maxSpriteScale = hPx / rh;
        const wPx = hPx * (sw / sh);
        const warp = s.warp || null;
        const wk = warp ? clamp(warp.k || 0, 0, 1.2) : 0;
        const effH = hPx * (1 + 0.55 * wk);
        const left = cx - wPx / 2 + (s.jx || 0) * wPx;
        const worldTop = horizon + unitEff * (0.5 - s.zBase) - hPx + (s.jy || 0) * hPx;
        // At close range use the lens-safe vertical band. Horizontal position
        // and actual wall/furniture clipping remain world-space.
        const lensCenter = rh * 0.46;
        const lensHalf = lensMin * 0.42;
        const top = spectral ? (rawDepth<1.35 ? lensCenter-effH/2 : clamp(worldTop, lensCenter-lensHalf, lensCenter+lensHalf-effH)) : worldTop;
        const x0 = Math.max(0, Math.floor(left));
        const x1 = Math.min(rw - 1, Math.ceil(left + wPx) - 1);
        const y0 = Math.max(0, Math.floor(top));
        const y1 = Math.min(rh - 1, Math.ceil(top + effH) - 1);
        if (x1 < x0 || y1 < y0) continue;
        const fog = clamp((tY - fogStart) / (fogRange * 1.2), 0, 1) * (s.fogAmt ?? 0.35);
        const fogK = 1 - fog;
        const alphaMul = s.alpha ?? 1;
        const bright = s.brightness ?? 1;
        const sd = sp.data;
        const emArr = sp.emit || null;
        const smooth = !!sp.smooth;
        // spectral lens: ghosts read as cold cyan spectres with warm/white eyes
        const tintR = spectral ? 0.96 : scope ? 0.44 : 1, tintG = 1, tintB = spectral ? 1.03 : scope ? 1.12 : 1;
        const addR = 0, addG = spectral ? 0 : scope ? 4 : 0, addB = spectral ? 0 : scope ? 8 : 0;
        const emR = scope ? 1.18 : 1.12, emG = scope ? 1.04 : 1.12, emB = scope ? 0.92 : 1.12;
        const emAdd = 26;
        if (smooth) {
          let bodyPixels = 0;
          const depth = spectral ? rawDepth : tY;
          const uStep = sw / wPx;
          const vStep = sh / effH;
          const nozzleX = warp ? warp.nx : 0;
          for (let x = x0; x <= x1; x++) {
            if (zBuf[x] < depth - 0.04) continue;
            let idx = y0 * rw + x;
            for (let y = y0; y <= y1; y++, idx += rw) {
              if (dBuf[idx] < depth - 0.04) continue;
              const vD = (y + 0.5 - top) / effH;
              let vf, uf;
              if (wk > 0.01) {
                // suction: lower body stretched toward the muzzle/nozzle + taper
                const vS = Math.pow(clamp(vD, 0, 1), 1 + 0.42 * wk);
                vf = vS * sh - 0.5;
                const sc = 1 + 0.36 * wk * vD;
                const xs = cx + (x - cx) / sc - (nozzleX - cx) * wk * Math.pow(vD, 1.6) * 0.9;
                uf = (xs + 0.5 - left) * uStep - 0.5;
              } else {
                vf = (y + 0.5 - top) * vStep - 0.5;
                uf = (x + 0.5 - left) * uStep - 0.5;
              }
              let u0 = Math.floor(uf), fu = uf - u0;
              if (u0 < 0) { u0 = 0; fu = 0; } else if (u0 >= sw - 1) { u0 = sw - 1; fu = 0; }
              const u1 = u0 + 1 < sw ? u0 + 1 : u0;
              let v0 = Math.floor(vf), fv = vf - v0;
              if (v0 < 0) { v0 = 0; fv = 0; } else if (v0 >= sh - 1) { v0 = sh - 1; fv = 0; }
              const v1 = v0 + 1 < sh ? v0 + 1 : v0;
              const i00 = (v0 * sw + u0) * 4, i10 = (v0 * sw + u1) * 4;
              const i01 = (v1 * sw + u0) * 4, i11 = (v1 * sw + u1) * 4;
              const w00 = (1 - fu) * (1 - fv), w10 = fu * (1 - fv), w01 = (1 - fu) * fv, w11 = fu * fv;
              const a00 = sd[i00 + 3], a10 = sd[i10 + 3], a01 = sd[i01 + 3], a11 = sd[i11 + 3];
              const A = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
              if (A < 5) continue;
              const alpha = (A / 255) * alphaMul * fogK;
              if (alpha < 0.012) continue;
              const sr = (sd[i00] * a00 * w00 + sd[i10] * a10 * w10 + sd[i01] * a01 * w01 + sd[i11] * a11 * w11) / A;
              const sg = (sd[i00 + 1] * a00 * w00 + sd[i10 + 1] * a10 * w10 + sd[i01 + 1] * a01 * w01 + sd[i11 + 1] * a11 * w11) / A;
              const sb = (sd[i00 + 2] * a00 * w00 + sd[i10 + 2] * a10 * w10 + sd[i01 + 2] * a01 * w01 + sd[i11 + 2] * a11 * w11) / A;
              const shadeK = (0.35 + 0.65 * fogK) * bright;
              let cr = (sr * tintR + addR) * shadeK;
              let cg = (sg * tintG + addG) * shadeK;
              let cb = (sb * tintB + addB) * shadeK;
              if (emArr) {
                const e00 = emArr[v0 * sw + u0], e10 = emArr[v0 * sw + u1], e01 = emArr[v1 * sw + u0], e11 = emArr[v1 * sw + u1];
                const E = (e00 * w00 + e10 * w10 + e01 * w01 + e11 * w11) / 255;
                if (E > 0.02) {
                  const ek = (E > 1 ? 1 : E) * Math.min(1.2, bright);
                  const ef = (0.55 + 0.45 * fogK) * Math.min(1.25, 0.7 + 0.4 * bright);
                  const er = Math.min(255, (sr * emR + emAdd) * ef);
                  const eg = Math.min(255, (sg * emG + emAdd) * ef);
                  const eb = Math.min(255, (sb * emB + emAdd) * ef);
                  cr = cr * (1 - ek) + er * ek;
                  cg = cg * (1 - ek) + eg * ek;
                  cb = cb * (1 - ek) + eb * ek;
                }
              }
              if (cr > 255) cr = 255; if (cg > 255) cg = 255; if (cb > 255) cb = 255;
              if (spectral && alpha > 0.38) bodyPixels++;
              const d = out[idx];
              const ia = 1 - alpha;
              const r = (d & 255) * ia + cr * alpha;
              const g = ((d >> 8) & 255) * ia + cg * alpha;
              const b = ((d >> 16) & 255) * ia + cb * alpha;
              out[idx] = 0xff000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0);
            }
          }
          if (spectral && s.ghostIdx !== undefined) {
            const xScale = this.cssW/rw, yScale = this.cssH/rh;
            const swidth=wPx*xScale, sheight=effH*yScale;
            const sx=(left+wPx/2)*xScale, sy=(top+effH/2)*yScale;
            const inLens = Math.hypot(sx-this.cssW/2, sy-this.cssH*0.46) < Math.min(this.cssW,this.cssH)*0.42;
            this.scopeGhostProjections.set(s.ghostIdx, {
              visible: inLens && bodyPixels > 10, occluded: bodyPixels <= 10,
              sx, sy, width:swidth, height:sheight, bodyPixels,
            });
          }
          continue;
        }
        for (let x = x0; x <= x1; x++) {
          if (zBuf[x] < tY - 0.04) continue;
          let u = (((x + 0.5 - left) / wPx) * sw) | 0;
          if (u < 0) u = 0; else if (u >= sw) u = sw - 1;
          let idx = y0 * rw + x;
          for (let y = y0; y <= y1; y++, idx += rw) {
            if (dBuf[idx] < tY - 0.04) continue;
            let v = (((y + 0.5 - top) / hPx) * sh) | 0;
            if (v < 0) v = 0; else if (v >= sh) v = sh - 1;
            const si = (v * sw + u) * 4;
            const a = sd[si + 3];
            if (a < 5) continue;
            const alpha = (a / 255) * alphaMul * fogK;
            if (alpha < 0.012) continue;
            let cr = (sd[si] * bright * tintR + addR) * (0.35 + 0.65 * fogK);
            let cg = (sd[si + 1] * bright * tintG + addG) * (0.35 + 0.65 * fogK);
            let cb = (sd[si + 2] * bright * tintB + addB) * (0.35 + 0.65 * fogK);
            if (cr > 255) cr = 255; if (cg > 255) cg = 255; if (cb > 255) cb = 255;
            const d = out[idx];
            const ia = 1 - alpha;
            const r = (d & 255) * ia + cr * alpha;
            const g = ((d >> 8) & 255) * ia + cg * alpha;
            const b = ((d >> 16) & 255) * ia + cb * alpha;
            out[idx] = 0xff000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0);
          }
        }
      }
    }

    // ----------------------------- BLIT ---------------------------------
    this.stats = {
      minPerp, maxSpriteScale, rw, rh,
      plane: fovTan, zoom, basePlane, viewZoom, scope,
      furnDrawn: furnStats.drawn, furnPixels: furnStats.pixels, minFurnK: furnStats.minK,
      stairDrawn: furnStats.stairDrawn, stairPixels: furnStats.stairPixels,
    };
    this.lowCtx.putImageData(this.img, 0, 0);
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = '#05040a';
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    const shx = (cam.shakeX || 0), shy = (cam.shakeY || 0);
    const pad = 6;
    const glitch = scope ? clamp(cam.glitch || 0, 0, 1.5) : 0;
    if (scope) {
      // spectral lens signal: scanline rows drift & tear on glitch
      const strips = 26;
      const totalW = this.cssW + pad * 2, totalH = this.cssH + pad * 2;
      const stripH = totalH / strips;
      const t = cam.time || 0;
      for (let i = 0; i < strips; i++) {
        let dx = Math.sin(t * 5.3 + i * 1.7) * 0.3 + Math.sin(t * 19.1 + i * 4.3) * 0.16;
        if (glitch > 0.02) {
          const r1 = Math.sin(t * 91.7 + i * 12.9898) * Math.sin(t * 47.3 + i * 78.233);
          const r2 = Math.sin(t * 133.7 + i * 4.1414);
          dx += r1 * 10 * glitch;
          if (r2 > 0.9 - 0.25 * glitch) dx += (r2 > 0.95 ? -1 : 1) * (6 + 14 * Math.abs(r1)) * glitch;
        }
        const sy0 = (i * rh) / strips;
        const shSrc = rh / strips + 0.6;
        const dy = -pad + shy + i * stripH;
        ctx.drawImage(this.low, 0, sy0, rw, Math.min(rh - sy0, shSrc), -pad + shx + dx, dy, totalW, stripH + 0.7);
      }
      if (glitch > 0.05) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 3; k++) {
          const bandY = ((Math.sin(t * 37.1 + k * 2.3) * 0.5 + 0.5) * this.cssH) | 0;
          const bh = 2 + ((Math.sin(t * 71 + k) * 0.5 + 0.5) * 10 * glitch) | 0;
          ctx.fillStyle = k % 2 === 0
            ? `rgba(255,198,120,${(0.08 + 0.12 * glitch).toFixed(3)})`
            : `rgba(120,236,255,${(0.08 + 0.12 * glitch).toFixed(3)})`;
          ctx.fillRect(0, bandY, this.cssW, bh);
        }
        ctx.restore();
      }
    } else {
      ctx.drawImage(this.low, -pad + shx, -pad + shy, this.cssW + pad * 2, this.cssH + pad * 2);
      // subtle optical vignette (keeps the eye in the centre of the lamp)
      const vg = ctx.createRadialGradient(this.cssW * 0.5, this.cssH * 0.46, Math.min(this.cssW, this.cssH) * 0.34, this.cssW * 0.5, this.cssH * 0.46, Math.max(this.cssW, this.cssH) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(2,2,8,0.42)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, this.cssW, this.cssH);
    }

    // -------------------------- ATMOSPHERE ------------------------------
    this.drawAtmosphere(ctx, cam, camZone, time, scope, floorMats, grid);

    this.cam = { floor: cam.floor, x: posX, y: posY, angle: cam.angle, dirX, dirY, planeX, planeY, zoom, horizon, scope, rw, rh, planeLen: fovTan };
  }

  /* Screen-space air: dust motes (amber in kitchen, cold in bath), steam
     curling along the bathroom floor and pale moon shafts near windows. */
  drawAtmosphere(ctx, cam, camZone, t, scope, floorMats, grid) {
    const W = this.cssW, H = this.cssH;
    const minD = Math.min(W, H);
    ctx.save();
    // ---- moon shafts near windows (living / bedroom) ----
    if (!scope) {
      const wins = this.windows[cam.floor] || [];
      let bestD = 99, bestAng = 0;
      for (const w of wins) {
        const dx = w.x - cam.x, dy = w.y - cam.y;
        const d = Math.hypot(dx, dy);
        if (d < bestD) {
          bestD = d;
          let a = Math.atan2(dy, dx) - cam.angle;
          while (a > Math.PI) a -= Math.PI * 2;
          while (a < -Math.PI) a += Math.PI * 2;
          bestAng = a;
        }
      }
      if (bestD < 9 && Math.abs(bestAng) < 1.25 && bestD > 0.4) {
        const k = clamp(1.18 - bestD / 8, 0, 1) * clamp(1 - Math.abs(bestAng) / 1.25, 0, 1);
        const planeLen = cPlaneLen(cam);
        const bx = W * 0.5 + Math.tan(bestAng) * (W * 0.5 / planeLen);
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 3; i++) {
          const sway = Math.sin(t * 0.23 + i * 1.7) * W * 0.03;
          const x0 = bx + (i - 1) * minD * 0.10 + sway;
          const g = ctx.createLinearGradient(x0, H * 0.05, x0 + minD * 0.34, H * 0.92);
          const a = 0.17 * k * (0.7 + 0.3 * Math.sin(t * 0.6 + i));
          g.addColorStop(0, `rgba(150,196,255,${a.toFixed(3)})`);
          g.addColorStop(0.55, `rgba(120,170,235,${(a * 0.55).toFixed(3)})`);
          g.addColorStop(1, 'rgba(90,140,220,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(x0 - minD * 0.045, 0);
          ctx.lineTo(x0 + minD * 0.05, 0);
          ctx.lineTo(x0 + minD * 0.42, H);
          ctx.lineTo(x0 + minD * 0.20, H);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    // ---- dust motes / steam ----
    const isBath = camZone === 0;
    const isKitchen = camZone === 1;
    const count = isBath ? 78 : isKitchen ? 54 : 38;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < count; i++) {
      const r1 = h32(i * 3 + 1), r2 = h32(i * 3 + 2), r3 = h32(i * 3 + 3);
      // bath steam hugs the floor; others drift everywhere
      const band = isBath ? 0.45 + 0.55 * r1 : r1;
      const sp = 0.015 + r3 * 0.035;
      let px = ((r2 + t * sp * (isBath ? 0.35 : 1) * (0.6 + r1)) % 1) * W;
      let py = (band + 0.6 * Math.sin(t * (0.28 + r3 * 0.4) + i * 2.3) * 0.04 - t * (isBath ? 0.008 : 0.004) * (0.5 + r2)) % 1;
      if (py < 0) py += 1;
      py *= H;
      const tw = 0.45 + 0.55 * Math.sin(t * (1.2 + r3 * 2) + i * 1.7);
      const sz = (isBath ? 1.2 + r3 * 2.2 : 0.7 + r3 * 1.4) * (minD / 390);
      const a = (isBath ? 0.16 : isKitchen ? 0.20 : 0.13) * (0.35 + 0.65 * tw) * (0.5 + 0.5 * r2);
      ctx.fillStyle = isKitchen ? `rgba(255,206,120,${a.toFixed(3)})`
        : isBath ? `rgba(190,236,236,${a.toFixed(3)})`
        : `rgba(214,220,236,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, sz, 0, 6.2832);
      ctx.fill();
    }
    if (isBath && !scope) {
      // slow rolling steam banks near the tiled floor
      for (let i = 0; i < 4; i++) {
        const cx = ((h32(i * 7 + 5) + Math.sin(t * 0.11 + i) * 0.12 + 1) % 1) * W;
        const cy = H * (0.70 + 0.06 * Math.sin(t * 0.19 + i * 1.9) + i * 0.035);
        const rad = minD * (0.36 + 0.10 * Math.sin(t * 0.17 + i * 2.2));
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        const a = 0.10 + 0.04 * Math.sin(t * 0.4 + i);
        g.addColorStop(0, `rgba(170,220,220,${a.toFixed(3)})`);
        g.addColorStop(1, 'rgba(170,220,220,0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      }
    }
    ctx.restore();
  }

  ghostProjection(idx) {
    return this.scopeGhostProjections?.get(idx) || null;
  }

  /** Project a world point to CSS pixels (uses the camera of the last render). */
  project(wx, wy, z = 0.5) {
    const c = this.cam;
    if (!c) return { visible: false };
    const relX = wx - c.x, relY = wy - c.y;
    const invDet = 1 / (c.planeX * c.dirY - c.dirX * c.planeY);
    const tx = invDet * (c.dirY * relX - c.dirX * relY);
    const rawTy = invDet * (-c.planeY * relX + c.planeX * relY);
    const ty = Math.max(SPRITE_MIN_DIST, rawTy);
    if (rawTy < 0.02) return { visible: false };
    const cxN = (this.rw / 2) * (1 + tx / ty);
    const unit = (this.rh * c.zoom) / ty;
    const yPx = c.horizon + unit * (0.5 - z);
    const col = Math.max(0, Math.min(this.rw - 1, Math.floor(cxN)));
    const row = Math.max(0, Math.min(this.rh - 1, Math.floor(yPx)));
    const occluded = this.depthBuf
      ? this.depthBuf[row * this.rw + col] < rawTy - 0.05
      : this.zBuf[col] < ty - 0.05;
    return {
      visible: cxN >= 0 && cxN < this.rw,
      sx: (cxN / this.rw) * this.cssW,
      sy: (yPx / this.rh) * this.cssH,
      dist: rawTy,
      depth: rawTy,
      occluded,
      unitCss: unit * (this.cssH / this.rh),
      onScreen: cxN >= 0 && cxN < this.rw,
    };
  }

  /* ===================== TRUE 3D FURNITURE RENDERING ======================
     Axis-aligned boxes drawn face by face into the pixel buffer with the
     per-pixel depth buffer: walls/floor are already in `out`; every box face
     pixel is depth-tested against `dBuf` (wall depth or nearer box) and writes
     its depth back, so ghosts/sprites behind a furniture box are occluded too. */
  _renderFurniture(furniture, e) {
    const { rw, rh, posX, posY, dirX, dirY, planeX, planeY, fovTan, zoom, horizon, out, zBuf, dBuf } = e;
    const { coneArr, zK, camZone, palGrid, ambK, flashPow, attA, attB, fogStart, fogRange, fogMixMax, fogScale, flicker, scope, LUT, FR, FG, FB, furnStats } = e;
    const rayDirX0 = dirX - planeX, rayDirY0 = dirY - planeY;
    const rayDirX1 = dirX + planeX, rayDirY1 = dirY + planeY;
    const invRW = 1 / rw;
    const scopeF = scope ? 1 : 0;
    const camHeat = e.camHeat;

    for (let fi = 0; fi < furniture.length; fi++) {
      const f = furniture[fi];
      if (f.floor !== e.floor) continue;
      const B = f.aabb;
      if (!B) continue;
      // quick reject: distance from camera to AABB
      const nx = Math.max(B.x0, Math.min(posX, B.x1));
      const ny = Math.max(B.y0, Math.min(posY, B.y1));
      const nearD = Math.hypot(posX - nx, posY - ny);
      if (nearD > 15.5) continue;
      // is the whole piece behind the camera?
      const rx = (B.x0 + B.x1) * 0.5 - posX, ry = (B.y0 + B.y1) * 0.5 - posY;
      const fwd = rx * dirX + ry * dirY;
      if (fwd < -Math.max(B.x1 - B.x0, B.y1 - B.y0) - 0.5) continue;

      // per-frame view scale (distance-based, stable near the camera): a
      // furniture piece close to the lens is softly shrunk around its footprint
      // so a sink / bookshelf never fills the whole screen.
      // v0.8: the staircase (f.stair / noScale) is architecture — never shrunk.
      let k = 1;
      if (!f.noScale) {
        const dmin = Math.max(0.14, nearD);
        const halfDiag = Math.max(B.x1 - B.x0, B.y1 - B.y0) * 0.5 * 1.4142;
        const hFrac = (B.zTop * zoom) / dmin;
        const wFrac = halfDiag / (dmin * fovTan);
        if (hFrac > 1e-4) k = Math.min(k, MAX_FURN_SCREEN_H / hFrac);
        if (wFrac > 1e-4) k = Math.min(k, MAX_FURN_SCREEN_W / wFrac);
        k = clamp(k, FURN_MIN_SCALE, 1);
        if (camHeat) camHeat[fi] = k;
        if (k < furnStats.minK) furnStats.minK = k;
      }
      if (f.stair) furnStats.stairDrawn++;
      furnStats.drawn++;
      const pxBefore = furnStats.pixels;

      const cx = (B.x0 + B.x1) * 0.5, cy = (B.y0 + B.y1) * 0.5;
      const sx0 = cx + (B.x0 - cx) * k, sx1 = cx + (B.x1 - cx) * k;
      const sy0 = cy + (B.y0 - cy) * k, sy1 = cy + (B.y1 - cy) * k;
      const szTop = B.zTop * k;
      const pal = ZONE_PAL[camZone];
      const amb = ambK * zK[camZone];
      const fogR = pal.fog;

      for (let bi = 0; bi < f.boxes.length; bi++) {
        const bx = f.boxes[bi];
        const x0 = cx + (bx.x0 - cx) * k, x1 = cx + (bx.x1 - cx) * k;
        const y0 = cy + (bx.y0 - cy) * k, y1 = cy + (bx.y1 - cy) * k;
        const z0 = bx.z0 * k, z1 = bx.z1 * k;
        if (x1 < x0 || y1 < y0) continue;

        // ---- faces on x = const (west x0 / east x1) ----
        if (posX < x0) this._furnFaceX(x0, y0, y1, z0, z1, bx.mx, 1.0, e, pal, amb, fogR);
        if (posX > x1) this._furnFaceX(x1, y0, y1, z0, z1, bx.mx, 1.0, e, pal, amb, fogR);
        // ---- faces on y = const (north y0 / south y1) ----
        if (posY < y0) this._furnFaceY(y0, x0, x1, z0, z1, bx.my, 0.74, e, pal, amb, fogR);
        if (posY > y1) this._furnFaceY(y1, x0, x1, z0, z1, bx.my, 0.74, e, pal, amb, fogR);
        // ---- top face (only when below eye level 0.5) ----
        if (z1 < 0.5) this._furnFaceTop(z1, x0, x1, y0, y1, bx.mt, e, pal, amb, fogR);
      }
      if (f.stair) furnStats.stairPixels += furnStats.pixels - pxBefore;
    }
  }

  _furnFaceX(c, y0, y1, z0, z1, matId, shade, e, pal, amb, fogR) {
    const { rw, rh, posX, posY, dirX, dirY, planeX, planeY, fovTan, zoom, horizon, out, zBuf, dBuf, coneArr, flicker, scope, LUT, FR, FG, FB, furnStats } = e;
    if (!matId) return;
    const tex = MATS[matId] || MATS.wood;
    const meta = MAT_META[matId] || MAT_META.wood;
    const invSu = TS_ / meta.su, invSv = TS_ / meta.sv;
    // screen x range from the two horizontal extents
    let ax = (y0 - posY), bx2 = (y1 - posY);
    let zx = c - posX;
    const da = zx * dirX + ax * dirY, db = zx * dirX + bx2 * dirY;
    if (da <= 0.05 && db <= 0.05) return;
    let minSx = 1e9, maxSx = -1e9;
    for (const [yy, dd] of [[y0, da], [y1, db]]) {
      const D = Math.max(0.08, dd);
      const lat = zx * (-dirY * fovTan) + (yy - posY) * (dirX * fovTan);
      const sx = (rw / 2) * (1 + lat / fovTan / (D * fovTan));
      if (sx < minSx) minSx = sx; if (sx > maxSx) maxSx = sx;
    }
    if (da <= 0.05 || db <= 0.05) { minSx = 0; maxSx = rw - 1; }
    let xa = Math.max(0, Math.floor(minSx) - 1), xb = Math.min(rw - 1, Math.ceil(maxSx) + 1);
    if (xb < xa) return;
    const colX = c;
    for (let x = xa; x <= xb; x++) {
      const cameraX = (2 * x) / rw - 1;
      const rayDirX = dirX + planeX * cameraX;
      const rayDirY = dirY + planeY * cameraX;
      if (Math.abs(rayDirX) < 1e-7) continue;
      const perp = (colX - posX) / rayDirX;
      if (perp <= 0.04 || perp > 20) continue;
      if (perp >= zBuf[x] - 0.001) continue;
      const hitY = posY + perp * rayDirY;
      if (hitY < y0 || hitY > y1) continue;
      const unit = (rh * zoom) / perp;
      const fTop = horizon + unit * (0.5 - z1);
      const fBot = horizon + unit * (0.5 - z0);
      const yi0 = Math.max(0, Math.ceil(fTop));
      const yi1 = Math.min(rh - 1, Math.floor(fBot));
      if (yi1 < yi0) continue;
      const att = 1 / (1 + e.attA * perp + e.attB * perp * perp);
      const lit = e.flashPow * coneArr[x] * att * flicker;
      const lr = (amb * pal.amb[0] + lit * FR * shade);
      const lg = (amb * pal.amb[1] + lit * FG * shade);
      const lb = (amb * pal.amb[2] + lit * FB * shade);
      let fogOut = clamp((perp - e.fogStart) / e.fogRange, 0, 1) * e.fogMixMax; fogOut *= e.fogScale;
      const orG = fogR[0] * fogOut, ogG = fogR[1] * fogOut, obG = fogR[2] * fogOut;
      const tu = ((hitY * invSu) | 0) & 31;
      const texU = tu;
      let z = 0.5 - (yi0 + 0.5 - horizon) / unit;
      const dz = 1 / unit;
      let idx = yi0 * rw + x;
      if (scope) {
        for (let y = yi0; y <= yi1; y++, idx += rw, z -= dz) {
          if (perp >= dBuf[idx]) continue;
          const ti = ((((z * invSv) | 0) & 31) * TS_ + texU) * 3;
          let rr = tex[ti] * lr + orG, gg = tex[ti + 1] * lg + ogG, bb = tex[ti + 2] * lb + obG;
          let L = (rr * 0.26 + gg * 0.58 + bb * 0.16) * (1 / 255); if (L > 1) L = 1;
          const li = ((L * 63 + 0.5) | 0) * 3;
          out[idx] = 0xff000000 | (LUT[li + 2] << 16) | (LUT[li + 1] << 8) | LUT[li];
          dBuf[idx] = perp; furnStats.pixels++;
        }
      } else {
        for (let y = yi0; y <= yi1; y++, idx += rw, z -= dz) {
          if (perp >= dBuf[idx]) continue;
          const ti = ((((z * invSv) | 0) & 31) * TS_ + texU) * 3;
          let rr = tex[ti] * lr + orG, gg = tex[ti + 1] * lg + ogG, bb = tex[ti + 2] * lb + obG;
          if (rr > 255) rr = 255; if (gg > 255) gg = 255; if (bb > 255) bb = 255;
          out[idx] = 0xff000000 | ((bb | 0) << 16) | ((gg | 0) << 8) | (rr | 0);
          dBuf[idx] = perp; furnStats.pixels++;
        }
      }
    }
  }

  _furnFaceY(c, x0, x1, z0, z1, matId, shade, e, pal, amb, fogR) {
    const { rw, rh, posX, posY, dirX, dirY, planeX, planeY, fovTan, zoom, horizon, out, zBuf, dBuf, coneArr, flicker, scope, LUT, FR, FG, FB, furnStats } = e;
    if (!matId) return;
    const tex = MATS[matId] || MATS.wood;
    const meta = MAT_META[matId] || MAT_META.wood;
    const invSu = TS_ / meta.su, invSv = TS_ / meta.sv;
    const zy = c - posY;
    const da = (x0 - posX) * dirX + zy * dirY, db = (x1 - posX) * dirX + zy * dirY;
    if (da <= 0.05 && db <= 0.05) return;
    let minSx = 1e9, maxSx = -1e9;
    for (const [xx, dd] of [[x0, da], [x1, db]]) {
      const D = Math.max(0.08, dd);
      const lat = (xx - posX) * (-dirY * fovTan) + zy * (dirX * fovTan);
      const sx = (rw / 2) * (1 + lat / fovTan / (D * fovTan));
      if (sx < minSx) minSx = sx; if (sx > maxSx) maxSx = sx;
    }
    if (da <= 0.05 || db <= 0.05) { minSx = 0; maxSx = rw - 1; }
    const xa = Math.max(0, Math.floor(minSx) - 1), xb = Math.min(rw - 1, Math.ceil(maxSx) + 1);
    if (xb < xa) return;
    for (let x = xa; x <= xb; x++) {
      const cameraX = (2 * x) / rw - 1;
      const rayDirX = dirX + planeX * cameraX;
      const rayDirY = dirY + planeY * cameraX;
      if (Math.abs(rayDirY) < 1e-7) continue;
      const perp = (c - posY) / rayDirY;
      if (perp <= 0.04 || perp > 20) continue;
      if (perp >= zBuf[x] - 0.001) continue;
      const hitX = posX + perp * rayDirX;
      if (hitX < x0 || hitX > x1) continue;
      const unit = (rh * zoom) / perp;
      const fTop = horizon + unit * (0.5 - z1);
      const fBot = horizon + unit * (0.5 - z0);
      const yi0 = Math.max(0, Math.ceil(fTop));
      const yi1 = Math.min(rh - 1, Math.floor(fBot));
      if (yi1 < yi0) continue;
      const att = 1 / (1 + e.attA * perp + e.attB * perp * perp);
      const lit = e.flashPow * coneArr[x] * att * flicker;
      const lr = (amb * pal.amb[0] + lit * FR * shade);
      const lg = (amb * pal.amb[1] + lit * FG * shade);
      const lb = (amb * pal.amb[2] + lit * FB * shade);
      let fogOut = clamp((perp - e.fogStart) / e.fogRange, 0, 1) * e.fogMixMax; fogOut *= e.fogScale;
      const orG = fogR[0] * fogOut, ogG = fogR[1] * fogOut, obG = fogR[2] * fogOut;
      const texU = ((hitX * invSu) | 0) & 31;
      let z = 0.5 - (yi0 + 0.5 - horizon) / unit;
      const dz = 1 / unit;
      let idx = yi0 * rw + x;
      if (scope) {
        for (let y = yi0; y <= yi1; y++, idx += rw, z -= dz) {
          if (perp >= dBuf[idx]) continue;
          const ti = ((((z * invSv) | 0) & 31) * TS_ + texU) * 3;
          let rr = tex[ti] * lr + orG, gg = tex[ti + 1] * lg + ogG, bb = tex[ti + 2] * lb + obG;
          let L = (rr * 0.26 + gg * 0.58 + bb * 0.16) * (1 / 255); if (L > 1) L = 1;
          const li = ((L * 63 + 0.5) | 0) * 3;
          out[idx] = 0xff000000 | (LUT[li + 2] << 16) | (LUT[li + 1] << 8) | LUT[li];
          dBuf[idx] = perp; furnStats.pixels++;
        }
      } else {
        for (let y = yi0; y <= yi1; y++, idx += rw, z -= dz) {
          if (perp >= dBuf[idx]) continue;
          const ti = ((((z * invSv) | 0) & 31) * TS_ + texU) * 3;
          let rr = tex[ti] * lr + orG, gg = tex[ti + 1] * lg + ogG, bb = tex[ti + 2] * lb + obG;
          if (rr > 255) rr = 255; if (gg > 255) gg = 255; if (bb > 255) bb = 255;
          out[idx] = 0xff000000 | ((bb | 0) << 16) | ((gg | 0) << 8) | (rr | 0);
          dBuf[idx] = perp; furnStats.pixels++;
        }
      }
    }
  }

  _furnFaceTop(c, x0, x1, y0, y1, matId, e, pal, amb, fogR) {
    const { rw, rh, posX, posY, dirX, dirY, planeX, planeY, fovTan, zoom, horizon, out, dBuf, coneArr, flicker, scope, LUT, FR, FG, FB, furnStats } = e;
    if (!matId) return;
    const tex = MATS[matId] || MATS.wood;
    const meta = MAT_META[matId] || MAT_META.wood;
    const invSu = TS_ / meta.su, invSv = TS_ / meta.sv;
    const rayDirX0 = dirX - planeX, rayDirY0 = dirY - planeY;
    const rayDirX1 = dirX + planeX, rayDirY1 = dirY + planeY;
    // row range from the 4 corners + column range (bounding box of the top face)
    let rMin = rh, rMax = -1, cMin = rw, cMax = -1, fullW = false;
    for (let ci = 0; ci < 4; ci++) {
      const wx = ci & 1 ? x1 : x0, wy = ci & 2 ? y1 : y0;
      const dx = wx - posX, dy = wy - posY;
      const D = dx * dirX + dy * dirY;
      if (D <= 0.08) { rMin = Math.floor(horizon) + 1; rMax = rh - 1; fullW = true; break; }
      const unit = (rh * zoom) / D;
      const yy = horizon + unit * (0.5 - c);
      if (yy < rMin) rMin = yy; if (yy > rMax) rMax = yy;
      const latU = dx * (-dirY) + dy * dirX;
      const sxx = (rw / 2) * (1 + latU / (D * fovTan));
      if (sxx < cMin) cMin = sxx; if (sxx > cMax) cMax = sxx;
    }
    const ra = Math.max(Math.max(0, Math.floor(horizon) + 1), Math.floor(rMin) - 1);
    const rb = Math.min(rh - 1, Math.ceil(rMax) + 1);
    if (rb < ra) return;
    const xa = fullW ? 0 : Math.max(0, Math.floor(cMin) - 1);
    const xb = fullW ? rw - 1 : Math.min(rw - 1, Math.ceil(cMax) + 1);
    if (xb < xa) return;
    const shade = 1.12;
    for (let y = ra; y <= rb; y++) {
      const dy = y + 0.5 - horizon;
      if (dy <= 0.01) continue;
      const depth = ((0.5 - c) * rh * zoom) / dy;
      if (depth <= 0.05 || depth > 22) continue;
      const stepX = (depth * (rayDirX1 - rayDirX0)) / rw;
      const stepY = (depth * (rayDirY1 - rayDirY0)) / rw;
      let fx = posX + depth * (rayDirX0 + (xa + 0.5) * (rayDirX1 - rayDirX0) / rw);
      let fy = posY + depth * (rayDirY0 + (xa + 0.5) * (rayDirY1 - rayDirY0) / rw);
      const att = 1 / (1 + e.attA * depth + e.attB * depth * depth);
      let fogOut = clamp((depth - e.fogStart) / e.fogRange, 0, 1) * e.fogMixMax; fogOut *= e.fogScale;
      const orG = fogR[0] * fogOut, ogG = fogR[1] * fogOut, obG = fogR[2] * fogOut;
      let idx = y * rw + xa;
      for (let x = xa; x <= xb; x++, fx += stepX, fy += stepY, idx++) {
        if (fx < x0 || fx > x1 || fy < y0 || fy > y1) continue;
        if (depth >= dBuf[idx]) continue;
        const lit = e.flashPow * coneArr[x] * att * flicker;
        const lr = (amb * pal.amb[0] + lit * FR * shade);
        const lg = (amb * pal.amb[1] + lit * FG * shade);
        const lb = (amb * pal.amb[2] + lit * FB * shade);
        const texU = ((fx * invSu) | 0) & 31;
        const texV = ((fy * invSv) | 0) & 31;
        const ti = (texV * TS_ + texU) * 3;
        let rr = tex[ti] * lr + orG, gg = tex[ti + 1] * lg + ogG, bb = tex[ti + 2] * lb + obG;
        if (scope) {
          let L = (rr * 0.26 + gg * 0.58 + bb * 0.16) * (1 / 255); if (L > 1) L = 1;
          const li = ((L * 63 + 0.5) | 0) * 3;
          out[idx] = 0xff000000 | (LUT[li + 2] << 16) | (LUT[li + 1] << 8) | LUT[li];
        } else {
          if (rr > 255) rr = 255; if (gg > 255) gg = 255; if (bb > 255) bb = 255;
          out[idx] = 0xff000000 | ((bb | 0) << 16) | ((gg | 0) << 8) | (rr | 0);
        }
        dBuf[idx] = depth; furnStats.pixels++;
      }
    }
  }
}

const TS_ = 32;
function cPlaneLen(cam) {
  const l = Math.hypot(cam.planeX || 0, cam.planeY || 0);
  return l > 0.01 ? l : BASE_PLANE;
}

