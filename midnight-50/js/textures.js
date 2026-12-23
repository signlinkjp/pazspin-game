// 100% procedural, painterly textures (256x256 RGB, zero image files).
// Every room gets its own Showa-mansion material identity:
//   Bathroom  : celadon glazed tiles + mosaic band + water stains
//   Kitchen   : brushed old stainless steel + frosted-glass shelf + wood wainscot
//   Living    : cracked plaster + brass picture frame + damask panel + mahogany rail
//   Bedroom   : faded plum damask wallpaper (peeling) + wainscot
//   Study     : floor-to-ceiling bookcases with thousands of painted spines
//   Attic     : rough aged cedar boards, knots, nails, dust
//   Hall      : flocked wine-red damask + dark wood wainscot
//   Window    : Taisho wave glass, shoji lattice, moon halo, velvet curtains
// Floors: glazed bath tile + puddles / old checker / crimson-black oriental rug /
//         black-gloss parquet / plum carpet / dark study boards / attic planks.
// Ceiling: dark plaster coffered by heavy dusty wooden beams.

import { hash2, lerp, clamp, mulberry32 } from './utils.js';

const S = 256;
const TAU = Math.PI * 2;

/* ------------------------- noise / build helpers ------------------------- */

/** Periodic smooth value-noise field (S x S) from a cx x cy random lattice. */
function field(seed, cx, cy = cx) {
  const F = new Float32Array(S * S);
  const g = new Float32Array(cx * cy);
  for (let y = 0; y < cy; y++) for (let x = 0; x < cx; x++) g[y * cx + x] = hash2(x, y, seed);
  const sx = cx / S, sy = cy / S;
  for (let py = 0; py < S; py++) {
    const fy = py * sy;
    const y0 = Math.floor(fy), ty = fy - y0, wty = ty * ty * (3 - 2 * ty);
    const ya = (y0 % cy) * cx, yb = ((y0 + 1) % cy) * cx;
    for (let px = 0; px < S; px++) {
      const fx = px * sx;
      const x0 = Math.floor(fx), tx = fx - x0, wtx = tx * tx * (3 - 2 * tx);
      const xa = x0 % cx, xb = (x0 + 1) % cx;
      const a = g[ya + xa], b = g[ya + xb], c = g[yb + xa], d = g[yb + xb];
      F[py * S + px] = (a + (b - a) * wtx) * (1 - wty) + (c + (d - c) * wtx) * wty;
    }
  }
  return F;
}

/** Weighted sum of several fields into one Float32Array. */
function blendFields(fields, weights) {
  const out = new Float32Array(S * S);
  let norm = 0;
  for (const w of weights) norm += w;
  for (let i = 0; i < out.length; i++) {
    let v = 0;
    for (let j = 0; j < fields.length; j++) v += fields[j][i] * weights[j];
    out[i] = v / norm;
  }
  return out;
}

function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
function mix(a, b, t) { return a + (b - a) * t; }

function finish(d) {
  let r = 0, g = 0, b = 0;
  const n = S * S;
  for (let i = 0; i < d.length; i += 3) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  return { size: S, data: d, mean: [r / n, g / n, b / n] };
}

/* ================================ WALLS ================================== */

/* ---- Bathroom: celadon glazed tiles, mosaic band, mold, mineral drips ---- */
function texWallBath() {
  const d = new Uint8ClampedArray(S * S * 3);
  const N1 = field(11, 5, 5);
  const N2 = field(12, 28, 28);
  const Drip = field(13, 44, 4);
  const Mold = field(14, 10, 15);
  for (let py = 0; py < S; py++) {
    const v = py / S;
    for (let px = 0; px < S; px++) {
      const k = py * S + px;
      let r, g, b;
      if (py >= 88 && py < 120) {
        // ---- decorative mosaic band (2 rows of 8px tesserae) ----
        const mx = px & 7, my = py & 7;
        const ix = px >> 3, iy = (py - 88) >> 3;
        if (mx === 0 || my === 0) { r = 18; g = 32; b = 36; }
        else {
          const h = hash2(ix, iy, 77);
          const pat = (ix + iy) & 1;
          const spot = ((ix % 4) === 1 && (iy % 2) === 0);
          if (spot) { r = 196 + h * 22; g = 168 + h * 20; b = 96 + h * 14; }
          else if (pat === 0) { r = 20 + h * 10; g = 78 + h * 16; b = 88 + h * 16; }
          else { r = 130 + h * 24; g = 186 + h * 20; b = 180 + h * 16; }
          if (mx === 1 || my === 1) { r += 24; g += 24; b += 22; }
          if (mx === 7 || my === 7) { r -= 20; g -= 18; b -= 16; }
        }
      } else {
        const tx = px & 31, ty = py & 31;
        const tileX = px >> 5, tileY = py >> 5;
        if (tx < 2 || ty < 2) {
          const gn = N2[k];
          r = 22 + gn * 12; g = 38 + gn * 14; b = 42 + gn * 12;
        } else {
          const th = hash2(tileX, tileY, 31);
          const mott = N1[k];
          const base = 0.86 + 0.24 * mott + (th - 0.5) * 0.12;
          r = 126 * base; g = 192 * base; b = 188 * base;
          if (tx === 2 || ty === 2) { r += 32; g += 30; b += 28; }
          if (tx === 3 || ty === 3) { r += 12; g += 12; b += 12; }
          if (tx === 31 || ty === 31) { r -= 32; g -= 30; b -= 28; }
          // glaze specular blob
          const hl = Math.max(0, 1 - Math.hypot(tx - 10, ty - 9) / 10);
          r += hl * hl * 58; g += hl * hl * 54; b += hl * hl * 50;
          // grime creeping from the grout
          const edge = Math.min(tx - 2, ty - 2, 31 - tx, 31 - ty);
          if (edge < 4) {
            const q = ((4 - edge) / 4) * (0.4 + N2[k] * 0.6);
            r *= 1 - 0.24 * q; g *= 1 - 0.15 * q; b *= 1 - 0.15 * q;
          }
          // hairline crack on some tiles
          const ck = hash2(tileX, tileY, 53);
          if (ck > 0.70) {
            const cx0 = 6 + ((ck * 100) % 20);
            if (Math.abs(tx - (cx0 + ty * 0.25)) < 0.9) { r *= 0.48; g *= 0.56; b *= 0.56; }
          }
          const mo = Mold[k];
          if (mo > 0.62) {
            const t = Math.min(0.62, (mo - 0.62) * 3.6);
            r = mix(r, 22, t); g = mix(g, 58, t); b = mix(b, 44, t);
          }
          const dr = Drip[k];
          if (dr > 0.60) {
            const t = Math.min(0.5, (dr - 0.60) * 2.6);
            r *= 1 - 0.3 * t; g *= 1 - 0.2 * t; b *= 1 - 0.16 * t;
          }
        }
      }
      const i = k * 3;
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return finish(d);
}

/* ---- Kitchen: old stainless + frosted glass shelf + wood wainscot ---- */
function texWallKitchen() {
  const d = new Uint8ClampedArray(S * S * 3);
  const Brush = field(21, 5, 150);     // long horizontal brushing streaks
  const Mottle = field(22, 9, 9);
  const Rust = field(23, 14, 14);
  const Grain = field(24, 90, 5);      // vertical wood grain
  const Jar = field(25, 6, 6);
  for (let py = 0; py < S; py++) {
    const v = py / S;
    for (let px = 0; px < S; px++) {
      const k = py * S + px;
      const u = px / S;
      let r, g, b;
      if (v < 0.40) {
        // ---- brushed stainless panels ----
        const br = Brush[k];
        const mo = Mottle[k];
        let s = 0.80 + 0.42 * (br - 0.5) + 0.16 * (mo - 0.5);
        const sheen = Math.sin((u * 1.9 + v * 1.1) * TAU) * 0.5 + 0.5;
        s *= 0.84 + 0.26 * sheen;
        s *= 1.14 - v * 0.5;
        r = 136 * s; g = 141 * s; b = 148 * s;
        // rivets along panel seams
        const sx = px & 127, sy = py;
        const seamV = sx < 2;
        const seamH = (py % 51) < 2;
        if (seamV) { r *= 0.45; g *= 0.45; b *= 0.48; }
        if (seamH) { r *= 0.55; g *= 0.55; b *= 0.58; }
        if (seamV && px % 3 === 0) { r += 10; g += 10; b += 12; }
        const rd = Math.hypot((sx % 64) - 44, (py % 51) - 24);
        if (rd < 3.6) {
          const t = 1 - rd / 3.6;
          r = mix(r, 60, Math.min(1, t * 1.4)); g = mix(g, 58, Math.min(1, t * 1.4)); b = mix(b, 54, Math.min(1, t * 1.4));
          if (rd < 1.6) { r += 70 * t; g += 68 * t; b += 62 * t; }
        }
        // rust & grease toward the lower half
        const ru = Rust[k];
        if (ru > 0.64) {
          const t = Math.min(0.62, (ru - 0.64) * 3.2) * (0.35 + v);
          r = mix(r, 124, t); g = mix(g, 68, t); b = mix(b, 28, t);
        }
        if (v > 0.28) { const gr = (v - 0.28) * 0.9; r *= 1 - 0.10 * gr; g *= 1 - 0.14 * gr; b *= 1 - 0.2 * gr; }
      } else if (v < 0.452) {
        // ---- frosted glass shelf (pale glowing translucency, jar ghosts) ----
        const mo = Mottle[k];
        let s = 0.78 + 0.3 * mo + 0.07 * Math.sin(u * TAU * 7 + mo * 5);
        r = 176 * s; g = 190 * s; b = 174 * s;
        const jr = Jar[k];
        if (jr > 0.56) { const t = Math.min(0.55, (jr - 0.56) * 3); r *= 1 - 0.45 * t; g *= 1 - 0.38 * t; b *= 1 - 0.4 * t; }
        if (py < 104) { r += 42; g += 42; b += 34; }
        if (py > 110) { r *= 0.52; g *= 0.52; b *= 0.52; }
      } else if (v < 0.508) {
        // ---- wooden shelf lip ----
        const h = 0.78 + 0.3 * (Grain[k] - 0.5);
        r = 132 * h; g = 88 * h; b = 46 * h;
        if (py < 118) { r += 34; g += 26; b += 14; }
        if (py > 126) { r *= 0.48; g *= 0.48; b *= 0.48; }
      } else {
        // ---- wood wainscot boards ----
        const plank = px >> 5;
        const seam = (px & 31) < 2;
        const gr = Grain[k];
        const wave = Math.sin(py * 0.42 + gr * 9 + plank * 1.7);
        let s = 0.80 + 0.30 * (gr - 0.5) + 0.10 * wave;
        const th = hash2(plank, 0, 71);
        s *= 0.86 + th * 0.26;
        r = 122 * s; g = 82 * s; b = 44 * s;
        if (seam) { r *= 0.42; g *= 0.40; b *= 0.38; }
        if ((px & 31) === 2) { r += 18; g += 14; b += 8; }
        if (v < 0.535) { r += 36; g += 28; b += 16; }            // top rail highlight
        if (v > 0.962) { r *= 0.42; g *= 0.42; b *= 0.42; }       // baseboard shadow
        const gr2 = Rust[k];
        if (gr2 > 0.66) { const t = Math.min(0.4, (gr2 - 0.66) * 2.2); r = mix(r, 52, t); g = mix(g, 34, t); b = mix(b, 18, t); }
      }
      const i = k * 3;
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return finish(d);
}

/* ---- Living room: cracked plaster, brass picture frame, crimson damask ---- */
function texWallLiving() {
  const d = new Uint8ClampedArray(S * S * 3);
  const P1 = field(61, 5, 5);
  const P2 = field(62, 12, 12);
  const P3 = field(63, 30, 30);
  const Stain = field(64, 7, 9);
  const Drape = field(65, 16, 10);
  for (let py = 0; py < S; py++) {
    const v = py / S;
    for (let px = 0; px < S; px++) {
      const k = py * S + px;
      const u = px / S;
      let r, g, b;
      // brass frame rectangle
      const fx0 = 0.14, fx1 = 0.86, fy0 = 0.09, fy1 = 0.62;
      const inFrameOuter = u >= fx0 && u <= fx1 && v >= fy0 && v <= fy1;
      const fm = 0.045; // frame thickness
      const hu = Math.min(u - fx0, fx1 - u), hv = Math.min(v - fy0, fy1 - v);
      const inFrameBand = inFrameOuter && (u < fx0 + fm || u > fx1 - fm || v < fy0 + fm * 1.5 || v > fy1 - fm * 1.5);
      if (inFrameBand) {
        // beveled brass moulding
        const depth = Math.min(hu / fm, hv / (fm * 1.5));
        let t = Math.sin(clamp(depth, 0, 1) * Math.PI);            // bright ridge
        const bead = 0.5 + 0.5 * Math.sin((u + v) * 260);            // beaded moulding
        const g0 = 0.62 + 0.55 * t + 0.16 * bead;
        r = 172 * g0; g = 132 * g0; b = 58 * g0;
        if (depth < 0.16) { r *= 0.5; g *= 0.46; b *= 0.4; }         // outer shadow line
        if (depth > 0.82) { r *= 0.62; g *= 0.56; b *= 0.46; }       // inner lip
        r += (P3[k] - 0.5) * 12;
      } else if (inFrameOuter) {
        // ---- dark oil portrait ground: damask drapery in the frame ----
        const dl = 0.5 + 0.5 * Math.sin(u * 62 + Drape[k] * 9) * Math.sin(v * 46 + Drape[k] * 6);
        let s = 0.55 + 0.5 * dl + (P2[k] - 0.5) * 0.3;
        r = 92 * s; g = 14 * s; b = 22 * s;
        // vignette inside the frame
        const vx = (u - 0.5) / 0.36, vy = (v - 0.355) / 0.265;
        const vd = Math.min(1, Math.hypot(vx, vy));
        const vg = 1 - 0.72 * vd * vd;
        r *= vg; g *= vg; b *= vg;
        // gilt inner fillet
        if (hu < 0.014 || hv < 0.014) { r = 120; g = 92; b = 30; }
        // faint oval face ghost
        const fd = Math.hypot((u - 0.5) / 0.075, (v - 0.31) / 0.10);
        if (fd < 1) { const t = (1 - fd) * 0.5; r = mix(r, 168, t); g = mix(g, 142, t); b = mix(b, 112, t); }
      } else if (v > 0.76) {
        // ---- mahogany wainscot with brass inlay rail ----
        const plank = px >> 6;
        const gr = P2[k] * 0.5 + P3[k] * 0.5;
        let s = 0.8 + 0.34 * (gr - 0.5) + 0.1 * Math.sin(py * 0.5 + gr * 9 + plank);
        r = 78 * s; g = 38 * s; b = 26 * s;
        if ((px & 63) === 0) { r *= 0.45; g *= 0.45; b *= 0.45; }
        if (v > 0.76 && v < 0.795) { r = 128; g = 92; b = 44; }        // chair rail
        if (v > 0.795 && v < 0.805) { r *= 0.5; g *= 0.5; b *= 0.5; }
        if (v > 0.972) { r *= 0.4; g *= 0.4; b *= 0.4; }
        // brass inlay strip
        if (v > 0.84 && v < 0.852) { r = 196; g = 158; b = 76; if (v > 0.848) { r *= 0.6; g *= 0.6; b *= 0.6; } }
      } else {
        // ---- aged plaster with cracks & damp ----
        const mott = P1[k] * 0.55 + P2[k] * 0.3 + P3[k] * 0.15;
        let s = 0.84 + 0.3 * mott;
        r = 172 * s; g = 154 * s; b = 124 * s;
        // trowel cloudiness
        r += 6 * Math.sin(u * 23 + P2[k] * 8); g += 5 * Math.sin(u * 23 + P2[k] * 8);
        // cracks
        const ridge = Math.abs(P2[k] - 0.5) + Math.abs(P3[k] - 0.5) * 0.42;
        if (ridge < 0.020) { r *= 0.38; g *= 0.36; b *= 0.34; }
        else if (ridge < 0.030) { r += 16; g += 14; b += 10; }
        // damp stains
        const st = Stain[k];
        if (st > 0.60) {
          const t = Math.min(0.55, (st - 0.60) * 3);
          r = mix(r, 88, t); g = mix(g, 86, t); b = mix(b, 66, t);
        }
        if (v > 0.68) { const t = smooth(0.68, 0.78, v) * 0.45; r = mix(r, 70, t); g = mix(g, 62, t); b = mix(b, 46, t); }
        // shadow cast by frame
        const sx0 = fx0 - 0.025, sx1 = fx1 + 0.02, sy0 = fy0 - 0.02, sy1 = fy1 + 0.03;
        if (u > sx0 && u < sx1 && v > sy0 && v < sy1) { r *= 0.62; g *= 0.62; b *= 0.62; }
        // top cornice shadow
        if (v < 0.03) { r *= 0.6; g *= 0.6; b *= 0.6; }
      }
      const i = k * 3;
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return finish(d);
}

/* ---- Bedroom: faded plum damask wallpaper, peeling plaster, wainscot ---- */
function texWallBedroom() {
  const d = new Uint8ClampedArray(S * S * 3);
  const P1 = field(71, 5, 5);
  const P2 = field(72, 14, 14);
  const P3 = field(73, 40, 40);
  const Peel = field(74, 17, 13);
  for (let py = 0; py < S; py++) {
    const v = py / S;
    for (let px = 0; px < S; px++) {
      const k = py * S + px;
      const u = px / S;
      let r, g, b;
      if (v > 0.66) {
        // dark wainscot
        const plank = px >> 5;
        const gr = P2[k] * 0.6 + P3[k] * 0.4;
        let s = 0.82 + 0.3 * (gr - 0.5) + 0.1 * Math.sin(py * 0.45 + gr * 8 + plank);
        r = 76 * s; g = 46 * s; b = 50 * s;
        if ((px & 31) < 2) { r *= 0.45; g *= 0.45; b *= 0.45; }
        if (v > 0.66 && v < 0.692) { r = 108; g = 72; b = 76; }
        if (v > 0.692 && v < 0.70) { r *= 0.5; g *= 0.5; b *= 0.5; }
        if (v > 0.975) { r *= 0.42; g *= 0.42; b *= 0.42; }
      } else {
        // faded plum damask
        const stripe = 0.5 + 0.5 * Math.sin(u * TAU * 8);
        const cellx = (u * 4) % 1 - 0.5, celly = (v * 4) % 1 - 0.5;
        const dd = Math.abs(cellx) + Math.abs(celly);
        const motif = dd < 0.16 ? 1 : dd < 0.24 ? 0.55 : 0;
        const n = P1[k] * 0.6 + P2[k] * 0.4;
        let s = 0.82 + 0.3 * n;
        r = 96 * s; g = 68 * s; b = 104 * s;
        r += stripe * 10; g += stripe * 6; b += stripe * 12;
        r = mix(r, 142, motif * 0.42); g = mix(g, 110, motif * 0.42); b = mix(b, 150, motif * 0.42);
        if (dd < 0.045) { r = mix(r, 178, 0.45); g = mix(g, 150, 0.45); b = mix(b, 188, 0.45); }
        // peeling plaster patches
        const pe = Peel[k];
        if (pe > 0.705) {
          const t = smooth(0.705, 0.74, pe);
          const pl = 0.76 + 0.22 * P3[k];
          r = mix(r, 128 * pl, t); g = mix(g, 114 * pl, t); b = mix(b, 98 * pl, t);
          if (pe < 0.72) { r *= 0.66; g *= 0.66; b *= 0.66; }
        }
        // damp toward bottom
        if (v > 0.55) { const t = smooth(0.55, 0.66, v) * 0.4; r = mix(r, 48, t); g = mix(g, 38, t); b = mix(b, 52, t); }
        if (v < 0.025) { r *= 0.6; g *= 0.6; b *= 0.6; }
      }
      const i = k * 3;
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return finish(d);
}

/* ---- Study: floor-to-ceiling bookcases, hand-painted spines ---- */
function texWallStudy() {
  const d = new Uint8ClampedArray(S * S * 3);
  const shelfH = 64;
  const palette = [
    [118, 30, 26], [28, 64, 92], [40, 78, 48], [128, 94, 38], [88, 48, 84],
    [58, 58, 66], [150, 118, 64], [92, 34, 34], [24, 78, 78], [132, 70, 32],
  ];
  for (let s = 0; s < 4; s++) {
    const y0 = s * shelfH;
    // backboard
    for (let py = 0; py < shelfH; py++) {
      for (let px = 0; px < S; px++) {
        const i = ((y0 + py) * S + px) * 3;
        if (py < 7) {
          // shelf board (wood)
          const gr = 0.72 + 0.34 * hash2(px, py * 3 + s * 17, 401) + 0.12 * Math.sin(px * 0.22 + py);
          d[i] = 96 * gr; d[i + 1] = 62 * gr; d[i + 2] = 30 * gr;
          if (py === 0) { d[i] += 42; d[i + 1] += 30; d[i + 2] += 14; }
          if (py === 6) { d[i] *= 0.45; d[i + 1] *= 0.45; d[i + 2] *= 0.45; }
        } else {
          const sh = 14 + 6 * hash2(px, py, 409 + s);
          d[i] = sh * 1.2; d[i + 1] = sh; d[i + 2] = sh * 0.9;
        }
      }
    }
    // books
    const rng = mulberry32(900 + s * 311);
    let x = 0;
    while (x < S) {
      if (rng() < 0.07) { x += 5 + Math.floor(rng() * 14); continue; }    // gap / missing book
      const w = 5 + Math.floor(rng() * 9);
      const col = palette[Math.floor(rng() * palette.length)];
      const h = 34 + Math.floor(rng() * 17);        // book height 34..50
      const lean = rng() < 0.1 ? (rng() - 0.5) * 3 : 0;
      const band1 = rng() < 0.55 ? 8 + Math.floor(rng() * 5) : -1;
      const band2 = rng() < 0.35 ? 22 + Math.floor(rng() * 6) : -1;
      const dark = 0.72 + rng() * 0.35;
      for (let xx = x; xx < Math.min(S, x + w); xx++) {
        for (let yy = 0; yy < h; yy++) {
          const py = y0 + 7 + (shelfH - 8 - h) + yy;       // stands on shelf bottom
          if (py < 0 || py >= S) continue;
          const i = (py * S + xx) * 3;
          const edgeL = (xx - x) === 0;
          const edgeR = xx === Math.min(S, x + w) - 1;
          let k = dark * (0.92 + 0.12 * Math.sin((yy + xx * 0.7 + lean * yy) * 0.55));
          let r = col[0] * k, g = col[1] * k, b = col[2] * k;
          if (edgeL) { r = r * 1.25 + 12; g = g * 1.25 + 12; b = b * 1.25 + 12; }
          if (edgeR) { r *= 0.55; g *= 0.55; b *= 0.55; }
          if (yy === 0) { r += 24; g += 20; b += 16; }           // top page block glint
          if (yy === h - 1) { r *= 0.5; g *= 0.5; b *= 0.5; }
          if (yy === band1 || yy === band2) { r = 190 + 20 * k; g = 158; b = 82; }     // gilt bands
          if (yy === 4 && w > 6) { r = mix(r, 230, 0.5); g = mix(g, 214, 0.5); b = mix(b, 170, 0.5); } // spine title label
          // dust on top
          if (hash2(xx * 7 + s, yy, 419) > 0.94) { r = mix(r, 170, 0.25); g = mix(g, 160, 0.25); b = mix(b, 140, 0.25); }
          d[i] = r; d[i + 1] = g; d[i + 2] = b;
        }
      }
      x += w + (rng() < 0.3 ? 1 : 0);
    }
  }
  // soft grime / dust veil + shelf vertical divider shadows
  const N = field(79, 8, 8);
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      const k = py * S + px;
      const i = k * 3;
      const g = 0.86 + 0.28 * N[k];
      let f = g;
      if ((px & 127) < 3) f *= 0.55;
      d[i] *= f; d[i + 1] *= f; d[i + 2] *= f;
      if (py > 240) { d[i] *= 0.6; d[i + 1] *= 0.6; d[i + 2] *= 0.6; }
    }
  }
  return finish(d);
}

/* ---- Attic: rough aged cedar boards, knots, nails, dust ---- */
function texWallAttic() {
  const d = new Uint8ClampedArray(S * S * 3);
  const G1 = field(41, 120, 6);
  const G2 = field(42, 40, 5);
  const Dust = field(43, 8, 10);
  const Knot = field(44, 6, 6);
  for (let py = 0; py < S; py++) {
    const v = py / S;
    const row = py >> 5, ty = py & 31;
    for (let px = 0; px < S; px++) {
      const k = py * S + px;
      const gr = G1[k] * 0.6 + G2[k] * 0.4;
      const wave = Math.sin(py * 0.36 + gr * 10 + row * 2.1);
      let s = 0.74 + 0.36 * (gr - 0.5) + 0.12 * wave;
      s *= 0.82 + 0.36 * hash2(row, 3, 97);
      let r = 108 * s, g = 76 * s, b = 44 * s;
      // gaps between boards
      if (ty === 0) { r = 14; g = 10; b = 7; }
      else if (ty === 1) { r += 22; g += 16; b += 8; }
      else if (ty === 31) { r *= 0.5; g *= 0.5; b *= 0.5; }
      // knots
      const kd = Math.hypot((px % 64) - 40, ty - 16);
      const kn = Knot[k];
      if (kn > 0.66) {
        const kk = Math.max(0, 1 - kd / 7) * (kn - 0.66) * 5;
        r = mix(r, 40, Math.min(0.8, kk)); g = mix(g, 26, Math.min(0.8, kk)); b = mix(b, 14, Math.min(0.8, kk));
      }
      // nail heads
      const nx = (px % 96), ny = ty - 6;
      if (Math.hypot(nx - 14, ny) < 2.4) { r = 48; g = 44; b = 40; if (Math.hypot(nx - 13, ny + 0.5) < 1) { r += 90; g += 86; b += 80; } }
      // dust veil toward the bottom
      const du = Dust[k];
      if (du > 0.58) { const t = Math.min(0.35, (du - 0.58) * 2.2) * (0.4 + v * 0.7); r = mix(r, 150, t); g = mix(g, 132, t); b = mix(b, 100, t); }
      const i = k * 3;
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return finish(d);
}

/* ---- Hall: flocked wine-red damask + dark wainscot ---- */
function texWallHall() {
  const d = new Uint8ClampedArray(S * S * 3);
  const P1 = field(83, 6, 6);
  const P2 = field(84, 18, 18);
  const Stain = field(85, 9, 9);
  for (let py = 0; py < S; py++) {
    const v = py / S;
    for (let px = 0; px < S; px++) {
      const k = py * S + px;
      const u = px / S;
      let r, g, b;
      if (v > 0.72) {
        // dark wainscot with raised panels
        const gr = P2[k];
        const panel = px % 64;
        const frame = panel < 4 || panel > 59;
        let s = 0.82 + 0.3 * (gr - 0.5) + 0.1 * Math.sin(py * 0.42 + gr * 8 + px * 0.05);
        r = 66 * s; g = 38 * s; b = 24 * s;
        if (frame) { r *= 0.5; g *= 0.5; b *= 0.5; }
        if (panel === 5 || panel === 60) { r += 16; g += 11; b += 6; }
        if (v > 0.72 && v < 0.752) { r = 118; g = 82; b = 42; }      // rail molding
        if (v > 0.752 && v < 0.76) { r *= 0.5; g *= 0.5; b *= 0.5; }
        if (v > 0.93 && v < 0.945) { r = 150; g = 118; b = 58; }      // brass kick strip
        if (v > 0.975) { r *= 0.38; g *= 0.38; b *= 0.38; }
      } else {
        // flocked wine-red damask
        const panelDiv = (px % 128);
        const du = (u * 3) % 1 - 0.5, dv = (v * 3.2) % 1 - 0.5;
        const dd = Math.abs(du) + Math.abs(dv);
        const leaf = Math.abs(Math.sin(du * 14 + dv * 6)) * 0.5 + dd * 0.9;
        const motif = leaf < 0.28 ? 1 : leaf < 0.36 ? 0.5 : 0;
        const n = P1[k] * 0.6 + P2[k] * 0.4;
        let s = 0.82 + 0.3 * n;
        r = 92 * s; g = 20 * s; b = 28 * s;
        r = mix(r, 138, motif * 0.5); g = mix(g, 38, motif * 0.5); b = mix(b, 42, motif * 0.5);
        if (dd < 0.05) { r = mix(r, 176, 0.35); g = mix(g, 70, 0.35); b = mix(b, 70, 0.35); }
        if (panelDiv < 2) { r *= 0.45; g *= 0.45; b *= 0.45; }
        if (panelDiv === 2) { r += 10; g += 6; b += 6; }
        const st = Stain[k];
        if (st > 0.62) { const t = Math.min(0.5, (st - 0.62) * 2.6); r = mix(r, 44, t); g = mix(g, 16, t); b = mix(b, 22, t); }
        if (v < 0.04) { r *= 0.55; g *= 0.55; b *= 0.55; }
      }
      const i = k * 3;
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return finish(d);
}

/* ---- Window: Taisho wave glass, shoji lattice, moon halo, velvet curtains ---- */
function texWallWindow() {
  const d = new Uint8ClampedArray(S * S * 3);
  const Cloud = field(91, 5, 5);
  const Ripple = field(92, 26, 7);
  for (let py = 0; py < S; py++) {
    const v = py / S;
    for (let px = 0; px < S; px++) {
      const u = px / S;
      let r, g, b;
      // wavy Taisho glass distortion (horizontal ripple + slight vertical wave)
      const wave = Math.sin(v * 34 + Math.sin(u * 9) * 1.4) * 0.012 + Math.sin(u * 22 + v * 8) * 0.006;
      const uu = u + wave;
      // night sky
      const sky = 0.5 + 0.5 * Cloud[py * S + px];
      r = 8 + 14 * sky; g = 16 + 26 * sky; b = 44 + 54 * sky;
      // moon
      const mx = 0.5, my = 0.27;
      const md = Math.hypot((uu - mx) * 1.0, (v - my) * 1.08);
      if (md < 0.105) {
        const m = clamp(1 - md / 0.105, 0, 1);
        const crater = 0.88 + 0.12 * Math.sin((uu * 90 + v * 70));
        r = lerp(232, 255, m) * crater; g = lerp(230, 248, m) * crater; b = lerp(196, 224, m) * crater;
      } else if (md < 0.46) {
        const glow = Math.pow(1 - (md - 0.105) / 0.355, 2.2) * 0.9;
        r += 96 * glow; g += 128 * glow; b += 170 * glow;
      }
      // ripple refraction highlight
      const rp = Ripple[py * S + px];
      r += (rp - 0.5) * 26; g += (rp - 0.5) * 34; b += (rp - 0.5) * 42;
      // frosted bottom haze
      if (v > 0.72) { const t = (v - 0.72) * 1.2; r = mix(r, 70, t * 0.5); g = mix(g, 92, t * 0.5); b = mix(b, 122, t * 0.5); }
      // shoji wooden lattice (kumiko)
      const lat = (px % 42 === 0 || px % 42 === 1 || py % 42 === 0 || py % 42 === 1);
      const major = (Math.abs(px - 128) <= 2 || Math.abs(py - 128) <= 2);
      if (lat || major) {
        const w = Math.min(px % 42, 42 - (px % 42), py % 42, 42 - (py % 42));
        const hi = (lat && !major && ((px % 42 === 0 && py % 42 < 21) || (py % 42 === 0 && px % 42 < 21)));
        r = 46 + (hi ? 34 : 0); g = 30 + (hi ? 24 : 0); b = 16 + (hi ? 12 : 0);
        if (major) { r = 38; g = 24; b = 12; }
      }
      // wooden outer frame
      if (px < 10 || px > 245 || py < 10 || py > 245 || Math.abs(px - 128) <= 4 || Math.abs(py - 128) <= 4) {
        r = 44; g = 28; b = 15;
        if (px < 4 || py < 4 || px > 251 || py > 251) { r = 28; g = 18; b = 10; }
        if (px < 10 || py < 10) { r += 18; g += 12; b += 6; }
      }
      // velvet curtains at both sides
      if (u < 0.115 || u > 0.885) {
        const cu = u < 0.115 ? u / 0.115 : (1 - u) / 0.115;
        const fold = 0.62 + 0.42 * Math.sin(cu * 26 + v * 4) * Math.sin(cu * 9 + 0.5);
        const sh = 0.5 + 0.5 * Math.sin(cu * 30 + 1.1);
        let cr = (98 + 20 * sh) * fold, cg = 22 * fold, cb = 30 * fold;
        if (cu > 0.9) { cr *= 0.6; cg *= 0.6; cb *= 0.6; }
        r = cr; g = cg; b = cb;
      }
      const i = (py * S + px) * 3;
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return finish(d);
}

/* ================================ FLOORS ================================= */

/* ---- Bathroom floor: glossy celadon tiles, puddles, mold ---- */
function texFloorBath() {
  const d = new Uint8ClampedArray(S * S * 3);
  const N1 = field(101, 6, 6);
  const N2 = field(102, 22, 22);
  const Puddle = field(103, 4, 4);
  const Mold = field(104, 12, 12);
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      const k = py * S + px;
      const tx = px & 15, ty = py & 15;
      const tileX = px >> 4, tileY = py >> 4;
      const th = hash2(tileX, tileY, 111);
      let r, g, b;
      if (tx === 0 || ty === 0) {
        const gn = N2[k];
        r = 20 + gn * 10; g = 34 + gn * 12; b = 38 + gn * 12;
      } else {
        const mott = N1[k];
        const base = 0.80 + 0.26 * mott + (th - 0.5) * 0.16;
        r = 92 * base; g = 146 * base; b = 150 * base;
        if (tx === 1 || ty === 1) { r += 22; g += 24; b += 24; }
        if (tx === 15 || ty === 15) { r -= 20; g -= 18; b -= 18; }
        if (tx === 4 && ty < 7) { r += 26; g += 26; b += 24; }         // gloss streak
        const mo = Mold[k];
        if (mo > 0.62) { const t = Math.min(0.6, (mo - 0.62) * 3.2); r = mix(r, 20, t); g = mix(g, 44, t); b = mix(b, 34, t); }
      }
      // puddles: smooth mirror-like patches with sky highlight
      const pd = Puddle[k];
      if (pd > 0.57) {
        const t = smooth(0.57, 0.66, pd);
        const sky = 0.7 + 0.5 * Math.sin((px + py * 0.5) * 0.09 + pd * 9);
        const pr = 132 * sky, pg = 186 * sky, pb = 200 * sky;
        r = mix(r, pr, t * 0.85); g = mix(g, pg, t * 0.85); b = mix(b, pb, t * 0.85);
        if (pd > 0.64) { r += 26; g += 30; b += 32; }
      }
      const i = k * 3;
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return finish(d);
}

/* ---- Kitchen floor: worn checker tiles ---- */
function texFloorKitchen() {
  const d = new Uint8ClampedArray(S * S * 3);
  const N1 = field(111, 5, 5);
  const Dirt = field(112, 16, 16);
  const Crack = field(113, 30, 30);
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      const k = py * S + px;
      const tx = px & 31, ty = py & 31;
      const tileX = px >> 5, tileY = py >> 5;
      const checker = (tileX + tileY) & 1;
      let r, g, b;
      if (tx < 2 || ty < 2) {
        const gn = N1[k];
        r = 26 + gn * 12; g = 20 + gn * 10; b = 14 + gn * 8;
      } else {
        const mott = N1[k];
        const s = 0.82 + 0.3 * mott + (hash2(tileX, tileY, 121) - 0.5) * 0.12;
        if (checker) { r = 168 * s; g = 146 * s; b = 104 * s; }
        else { r = 72 * s; g = 52 * s; b = 36 * s; }
        if (tx === 2 || ty === 2) { r += 18; g += 16; b += 12; }
        if (tx === 31 || ty === 31) { r -= 16; g -= 14; b -= 12; }
        const cr = Crack[k];
        if (cr > 0.69) { r *= 0.62; g *= 0.6; b *= 0.58; }
        // chipped corner
        if (tx < 7 && ty < 7 && hash2(tileX, tileY, 131) > 0.68) {
          const cd = tx + ty;
          if (cd < 6) { r = 34 + N1[k] * 14; g = 26 + N1[k] * 10; b = 18 + N1[k] * 8; }
        }
      }
      const dirt = Dirt[k];
      if (dirt > 0.56) { const t = Math.min(0.55, (dirt - 0.56) * 2.6); r = mix(r, 38, t); g = mix(g, 28, t); b = mix(b, 16, t); }
      const i = k * 3;
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return finish(d);
}

/* ---- Living room floor: deep crimson x black antique oriental rug ---- */
function texFloorLiving() {
  const d = new Uint8ClampedArray(S * S * 3);
  const N1 = field(141, 4, 4);
  const N2 = field(142, 14, 14);
  const Wear = field(143, 6, 6);
  for (let py = 0; py < S; py++) {
    const v = py / S;
    for (let px = 0; px < S; px++) {
      const u = px / S;
      const k = py * S + px;
      let r, g, b;
      // notch (black) + gold + crimson palette
      const K = [17, 11, 14], G = [182, 142, 66], C = [112, 18, 28], BR = [150, 34, 38];
      let col = C;
      const bx = Math.min(u, 1 - u), by = Math.min(v, 1 - v);
      const edge = Math.min(bx, by);
      if (edge < 0.085) {
        // outer border: black ground, gold lines, crimson diamonds
        col = K;
        if (edge > 0.066 && edge < 0.078) col = G;
        if (edge > 0.012 && edge < 0.02) col = G;
        if (edge > 0.022 && edge < 0.062) {
          const along = bx < by ? v * 16 : u * 16;
          const dd = Math.abs((along % 1) - 0.5) * 2;
          const across = (edge - 0.022) / 0.04;
          const shape = dd + Math.abs(across - 0.5) * 2;
          if (shape < 0.86) col = shape < 0.42 ? BR : C;
        }
      } else {
        // field: crimson with black/gold lattice diamonds
        const gu = (u * 8) % 1 - 0.5, gv = (v * 8) % 1 - 0.5;
        const gd = Math.abs(gu) + Math.abs(gv);
        if (gd < 0.075) col = K;
        else if (gd < 0.10) col = G;
        else if (gd < 0.15) col = BR;
        // central medallion
        const dx = Math.abs(u - 0.5), dy = Math.abs(v - 0.5);
        const m = dx + dy;
        if (m < 0.055) col = m < 0.022 ? G : BR;
        else if (m < 0.10) col = K;
        else if (m < 0.115) col = G;
        else if (m < 0.20) {
          const dot = ((Math.floor(u * 40) + Math.floor(v * 40)) & 1);
          col = dot ? K : BR;
        } else if (m < 0.215) col = K;
        else if (m < 0.228) col = G;
      }
      const weave = (hash2(px, py, 201) - 0.5) * 26;
      const n = N1[k] * 0.5 + N2[k] * 0.5;
      const sh = 0.80 + 0.34 * n;
      r = col[0] * sh + weave; g = col[1] * sh + weave * 0.7; b = col[2] * sh + weave * 0.7;
      // worn threads
      const w = Wear[k];
      if (w > 0.60) {
        const t = Math.min(0.45, (w - 0.60) * 2.2);
        r = mix(r, 132, t); g = mix(g, 100, t); b = mix(b, 92, t);
      }
      // dark stains
      const st = N2[k];
      if (st < 0.30) { const t = (0.30 - st) * 1.5; r *= 1 - 0.4 * t; g *= 1 - 0.4 * t; b *= 1 - 0.4 * t; }
      const i = k * 3;
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return finish(d);
}

/* ---- shared wood-board generator ---- */
function texWoodBoards(opts) {
  const { seed, base, rows, joint, gloss, dustCol, dustAmt, seamDark = 0.42 } = opts;
  const d = new Uint8ClampedArray(S * S * 3);
  const G1 = field(seed, 100, 5);
  const G2 = field(seed + 1, 30, 5);
  const Dirt = field(seed + 2, 8, 8);
  for (let py = 0; py < S; py++) {
    const row = Math.floor(py / rows), ty = py % rows;
    const off = (row * 37) % joint;
    for (let px = 0; px < S; px++) {
      const k = py * S + px;
      const gr = G1[k] * 0.6 + G2[k] * 0.4;
      const wave = Math.sin(py * 0.8 + gr * 9 + row * 1.7);
      let s = 0.78 + 0.34 * (gr - 0.5) + 0.1 * wave;
      s *= 0.84 + 0.32 * hash2(row, 5, seed + 3);
      let r = base[0] * s, g = base[1] * s, b = base[2] * s;
      const jointHit = ((px + off) % joint) === 0 || ty === 0;
      if (jointHit) { r *= seamDark; g *= seamDark; b *= seamDark; }
      else if (ty === 1) { r += 16; g += 12; b += 7; }
      else if (ty === rows - 1) { r *= 0.62; g *= 0.62; b *= 0.62; }
      // varnish gloss streak
      if (gloss > 0) {
        const gl = Math.max(0, Math.sin((px * 0.045 + py * 0.03 + gr * 4) * 1.6));
        const sp = gl * gl * gl * gl * gloss;
        r += 90 * sp; g += 78 * sp; b += 60 * sp;
      }
      const dt = Dirt[k];
      if (dt > 0.6) {
        const t = Math.min(dustAmt, (dt - 0.6) * dustAmt * 4);
        r = mix(r, dustCol[0], t); g = mix(g, dustCol[1], t); b = mix(b, dustCol[2], t);
      }
      const i = k * 3;
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return finish(d);
}

/* ---- Hall floor: black-gloss square parquet (basket-weave slats) ---- */
function texFloorHall() {
  const d = new Uint8ClampedArray(S * S * 3);
  const G1 = field(151, 110, 6);
  const G2 = field(152, 30, 6);
  const Sheen = field(153, 4, 4);
  const Wear = field(154, 9, 9);
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      const k = py * S + px;
      const blx = px >> 6, bly = py >> 6;
      const horiz = ((blx + bly) & 1) === 0;
      const slx = px & 63, sly = py & 63;
      const across = horiz ? sly : slx;
      const along = horiz ? slx : sly;
      const slat = across >> 4;
      // grain read along the slat direction (transposed lookup for vertical slats)
      const gi = horiz ? k : px * S + py;
      const gr = G1[gi] * 0.6 + G2[gi] * 0.4;
      let s = 0.72 + 0.44 * (gr - 0.5) + 0.1 * Math.sin(along * 0.5 + gr * 8 + slat);
      s *= 0.82 + 0.36 * hash2(slat + (horiz ? 0 : 7), blx * 4 + bly, 163);
      let r = 56 * s, g = 34 * s, b = 19 * s;
      const seam = (across & 15) === 0 || slx === 0 || sly === 0;
      if (seam) { r *= 0.36; g *= 0.36; b *= 0.36; }
      else if ((across & 15) === 1) { r += 14; g += 10; b += 6; }
      // thick lacquer sheen
      const sh = Sheen[k];
      const sp = Math.max(0, sh - 0.52) * 2.2;
      r += 84 * sp; g += 70 * sp; b += 50 * sp;
      const w = Wear[k];
      if (w > 0.66) { const t = Math.min(0.3, (w - 0.66) * 1.8); r = mix(r, 96, t); g = mix(g, 70, t); b = mix(b, 46, t); }
      const i = k * 3;
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return finish(d);
}

/* ---- Bedroom carpet: faded plum with worn medallion ---- */
function texFloorCarpet() {
  const d = new Uint8ClampedArray(S * S * 3);
  const N1 = field(131, 5, 5);
  const N2 = field(132, 16, 16);
  for (let py = 0; py < S; py++) {
    const v = py / S;
    for (let px = 0; px < S; px++) {
      const u = px / S;
      const k = py * S + px;
      const weave = (hash2(px, py, 137) - 0.5) * 24;
      const n = N1[k] * 0.5 + N2[k] * 0.5;
      let s = 0.82 + 0.3 * n;
      let r = 88 * s, g = 56 * s, b = 90 * s;
      // faded lattice diamond + medallion
      const gu = (u * 4) % 1 - 0.5, gv = (v * 4) % 1 - 0.5;
      const gd = Math.abs(gu) + Math.abs(gv);
      if (gd < 0.10) { r += 16; g += 10; b += 18; }
      if (gd > 0.20 && gd < 0.24) { r -= 18; g -= 12; b -= 18; }
      const dx = Math.abs(u - 0.5), dy = Math.abs(v - 0.5);
      const m = dx + dy;
      if (m < 0.09) { r = mix(r, 152, 0.35); g = mix(g, 112, 0.35); b = mix(b, 150, 0.35); }
      else if (m > 0.13 && m < 0.16) { r *= 0.72; g *= 0.72; b *= 0.72; }
      // worn patches
      const w = N2[k];
      if (w > 0.6) { const t = Math.min(0.4, (w - 0.6) * 2); r = mix(r, 140, t); g = mix(g, 116, t); b = mix(b, 128, t); }
      const st = N1[k];
      if (st < 0.3) { const t = (0.3 - st) * 1.4; r *= 1 - 0.35 * t; g *= 1 - 0.35 * t; b *= 1 - 0.35 * t; }
      r += weave; g += weave * 0.8; b += weave * 0.8;
      const i = k * 3;
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return finish(d);
}

/* ---- Ceiling: dark plaster coffered by heavy dusty wooden beams ---- */
function texCeiling() {
  const d = new Uint8ClampedArray(S * S * 3);
  const N1 = field(163, 5, 5);
  const N2 = field(164, 14, 14);
  const Grain = field(165, 100, 5);
  const Dust = field(166, 10, 10);
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      const k = py * S + px;
      const beamV = py < 20 || py > 235;
      const beamH = px < 16 || px > 239;
      let r, g, b;
      if (beamV || beamH) {
        const gr = Grain[k];
        const wave = Math.sin(py * 0.7 + gr * 9) * 0.08;
        const s = 0.74 + 0.34 * (gr - 0.5) + wave;
        r = 76 * s; g = 50 * s; b = 28 * s;
        if (py < 3 || py > 251 || px < 3 || px > 251) { r *= 0.5; g *= 0.5; b *= 0.5; }
        if (py === 20 || py === 235 || px === 16 || px === 239) { r *= 0.45; g *= 0.45; b *= 0.45; }
      } else {
        const mott = N1[k] * 0.55 + N2[k] * 0.45;
        let s = 0.78 + 0.42 * mott;
        r = 36 * s; g = 34 * s; b = 46 * s;
        const crack = Math.abs(N2[k] - 0.5);
        if (crack < 0.014) { r *= 0.5; g *= 0.5; b *= 0.5; }
        // dust shroud
        const du = Dust[k];
        if (du > 0.58) { const t = Math.min(0.4, (du - 0.58) * 2); r = mix(r, 88, t); g = mix(g, 82, t); b = mix(b, 88, t); }
      }
      const i = k * 3;
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return finish(d);
}

/* ================================ EXPORT ================================= */

export function createTextures() {
  const t0 = (typeof performance !== 'undefined' ? performance.now() : 0);
  const tex = {
    wallBath: texWallBath(),
    wallKitchen: texWallKitchen(),
    wallLiving: texWallLiving(),
    wallBedroom: texWallBedroom(),
    wallStudy: texWallStudy(),
    wallAttic: texWallAttic(),
    wallHall: texWallHall(),
    wallWindow: texWallWindow(),
    floorBath: texFloorBath(),
    floorKitchen: texFloorKitchen(),
    floorLiving: texFloorLiving(),
    floorWood: texWoodBoards({ seed: 121, base: [92, 56, 30], rows: 8, joint: 96, gloss: 0.5, dustCol: [30, 20, 12], dustAmt: 0.35 }),
    floorHall: texFloorHall(),
    floorStudy: texWoodBoards({ seed: 127, base: [58, 36, 20], rows: 10, joint: 128, gloss: 0.35, dustCol: [28, 18, 10], dustAmt: 0.3 }),
    floorCarpet: texFloorCarpet(),
    floorAttic: texWoodBoards({ seed: 155, base: [84, 58, 34], rows: 8, joint: 110, gloss: 0, dustCol: [140, 122, 86], dustAmt: 0.5 }),
    ceiling: texCeiling(),
  };
  if (typeof performance !== 'undefined') tex._buildMs = Math.round(performance.now() - t0);
  return tex;
}
