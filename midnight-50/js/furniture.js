// ============================================================================
//  MIDNIGHT 50 — Showa-era mansion furniture (100% procedural Canvas, 0 images)
//  - Static data (kind / room / tile position / collision radius / hideable /
//    ghostable) shared with maps.js (collision) and game.js (interaction).
//  - Each kind has a procedural painterly billboard sprite, cached once as an
//    RGBA pixel buffer for the raycasting renderer.
// ============================================================================

import { clamp } from './utils.js';
import { initFurniture3D } from './furn3d.js';

/* ------------------------------- DATA ---------------------------------- */
// x,y = world tile coords (center of the furniture footprint).
// r   = collision circle radius (tiles) — player radius is added on top.
// height = billboard height in wall units (1.0 = full wall height).
const D = (kind, nameJa, nameEn, floor, area, x, y, r, height, hide, ghostable) => ({
  kind, nameJa, nameEn, floor, area, x, y, r, height, hide, ghostable,
});

export const FURNITURE_DEFS = [
  /* ---------------- 1F 浴室 (x1..9, y1..7) ---------------- */
  D('bathtub', 'バスタブ', 'Bathtub', 1, 'f1_bath', 2.75, 1.62, 0.62, 0.60, true, true),
  D('sinkMirror', '洗面台・鏡', 'Sink & Mirror', 1, 'f1_bath', 6.6, 1.42, 0.36, 1.18, false, true),
  D('bathShelf', 'シャンプー棚', 'Shampoo Shelf', 1, 'f1_bath', 1.38, 4.5, 0.32, 1.0, false, true),
  D('laundryBasket', '洗濯カゴ', 'Laundry Basket', 1, 'f1_bath', 8.52, 6.38, 0.33, 0.52, true, true),
  /* ---- v0.8: cluttered bathroom ---- */
  D('brokenFrame', '割れた額縁', 'Broken Frame', 1, 'f1_bath', 5.0, 1.2, 0.22, 0.58, false, false),
  D('towelPile', 'タオルの山', 'Towel Pile', 1, 'f1_bath', 4.95, 6.75, 0.24, 0.32, false, false),
  D('mopBucket', 'バケツとモップ', 'Bucket & Mop', 1, 'f1_bath', 3.1, 6.7, 0.26, 0.42, false, false),
  D('trashBag', 'ゴミ袋', 'Trash Bags', 1, 'f1_bath', 7.5, 6.85, 0.30, 0.44, false, false),
  /* ---------------- 1F キッチン (x19..28, y1..8) ---------------- */
  D('fridge', '冷蔵庫', 'Refrigerator', 1, 'f1_kitchen', 19.62, 1.68, 0.44, 1.16, false, true),
  D('stoveCounter', 'ガスコンロ・調理台', 'Gas Stove & Counter', 1, 'f1_kitchen', 23.7, 1.5, 0.52, 0.80, false, false),
  D('chinaCabinet', '食器棚', 'China Cabinet', 1, 'f1_kitchen', 28.32, 2.2, 0.42, 1.22, false, true),
  D('diningTable', 'ダイニングテーブル', 'Dining Table', 1, 'f1_kitchen', 24.1, 5.55, 0.58, 0.60, false, false),
  D('diningChair', 'ダイニング椅子', 'Dining Chair', 1, 'f1_kitchen', 22.6, 6.55, 0.24, 0.64, false, false),
  D('diningChair', 'ダイニング椅子', 'Dining Chair', 1, 'f1_kitchen', 25.4, 6.65, 0.24, 0.64, false, false),
  /* ---- v0.8: cluttered kitchen ---- */
  D('fallenChair', '倒れた椅子', 'Fallen Chair', 1, 'f1_kitchen', 21.6, 5.0, 0.28, 0.46, false, false),
  D('boxStack', 'ダンボールの山', 'Box Pile', 1, 'f1_kitchen', 27.6, 7.4, 0.34, 0.88, false, false),
  D('trashBag', 'ゴミ袋', 'Trash Bags', 1, 'f1_kitchen', 20.1, 7.5, 0.30, 0.44, false, false),
  D('paintCans', '塗料缶と新聞', 'Paint Cans & Papers', 1, 'f1_kitchen', 21.2, 1.6, 0.26, 0.20, false, false),
  D('tableProps', '食卓の小道具', 'Table Clutter', 1, 'f1_kitchen', 24.1, 5.55, 0.50, 0.62, false, false),
  /* ---------------- 1F リビング (x1..9, y11..17) ---------------- */
  D('fireplace', '暖炉', 'Fireplace', 1, 'f1_living', 5.15, 11.42, 0.52, 1.05, false, true),
  D('bookshelf', '本棚', 'Bookshelf', 1, 'f1_living', 1.42, 12.85, 0.44, 1.22, false, true),
  D('grandClock', 'グランド時計', 'Grandfather Clock', 1, 'f1_living', 8.55, 11.55, 0.34, 1.50, false, false),
  D('sofa', 'ソファ', 'Sofa', 1, 'f1_living', 2.75, 16.3, 0.62, 0.68, true, false),
  D('lowTable', 'ローテーブル', 'Coffee Table', 1, 'f1_living', 5.3, 14.55, 0.40, 0.34, false, false),
  /* ---- v0.8: cluttered living room ---- */
  D('oldTV', '古いテレビ', 'Old TV Set', 1, 'f1_living', 8.4, 14.2, 0.30, 0.46, false, false),
  D('magazinePile', '雑誌の山', 'Magazine Pile', 1, 'f1_living', 4.2, 15.6, 0.22, 0.20, false, false),
  D('bookPile', '本の山', 'Book Pile', 1, 'f1_living', 2.2, 13.8, 0.22, 0.28, false, false),
  D('boxStack', 'ダンボールの山', 'Box Pile', 1, 'f1_living', 8.5, 16.8, 0.34, 0.88, false, false),
  D('lowTableProps', 'ローテーブルの小道具', 'Table Clutter', 1, 'f1_living', 5.3, 14.55, 0.34, 0.40, false, false),
  /* ---------------- 1F ホール・廊下 (v0.8 clutter) ---------------- */
  D('cardboardBox', 'ダンボール箱', 'Cardboard Box', 1, 'f1_hall', 11.6, 16.6, 0.30, 0.44, false, false),
  D('trashBag', 'ゴミ袋', 'Trash Bags', 1, 'f1_hall', 17.45, 7.2, 0.28, 0.44, false, false),
  D('boxStack', 'ダンボールの山', 'Box Pile', 1, 'f1_hall', 26.8, 10.8, 0.34, 0.88, false, false),
  D('clutterPile', 'ガラクタの山', 'Clutter Pile', 1, 'f1_hall', 22.5, 16.6, 0.28, 0.36, false, false),
  /* ---------------- 2F 寝室 (x1..9, y1..8) ---------------- */
  D('bed', 'ベッド', 'Bed', 2, 'f2_bed', 2.75, 1.78, 0.66, 0.58, true, true),
  D('wardrobe', '和洋タンス', 'Wardrobe', 2, 'f2_bed', 1.38, 5.05, 0.44, 1.26, true, true),
  D('vanityMirror', '鏡台', 'Vanity Mirror', 2, 'f2_bed', 8.5, 1.62, 0.36, 0.98, false, true),
  D('chestOfDrawers', 'チェスト', 'Chest of Drawers', 2, 'f2_bed', 8.55, 6.55, 0.40, 0.82, false, true),
  D('clothingCase', '衣装ケース', 'Clothing Case', 2, 'f2_bed', 4.95, 7.55, 0.40, 0.50, true, true),
  D('nightstand', 'ナイトテーブル', 'Nightstand', 2, 'f2_bed', 4.85, 1.5, 0.28, 0.46, false, false),
  /* ---- v0.8: cluttered bedroom ---- */
  D('bookPile', '本の山', 'Book Pile', 2, 'f2_bed', 6.3, 1.35, 0.22, 0.28, false, false),
  D('fallenChair', '倒れた椅子', 'Fallen Chair', 2, 'f2_bed', 6.4, 4.4, 0.28, 0.46, false, false),
  D('boxStack', 'ダンボールの山', 'Box Pile', 2, 'f2_bed', 1.75, 7.55, 0.32, 0.88, false, false),
  D('suitcase', '古いスーツケース', 'Old Suitcase', 2, 'f2_bed', 8.5, 4.2, 0.28, 0.58, false, false),
  /* ---------------- 2F 書斎 (x19..28, y1..8) ---------------- */
  D('studyDesk', '書斎デスク', 'Study Desk', 2, 'f2_study', 23.2, 1.58, 0.56, 0.64, true, true),
  D('studyChair', '書斎椅子', 'Study Chair', 2, 'f2_study', 23.2, 3.3, 0.25, 0.66, false, false),
  D('bookshelf', '本棚', 'Bookshelf', 2, 'f2_study', 19.45, 1.68, 0.44, 1.25, false, true),
  D('bookshelf2', '書斎本棚', 'Study Bookshelf', 2, 'f2_study', 28.3, 2.45, 0.42, 1.25, false, true),
  D('globe', '地球儀', 'Globe', 2, 'f2_study', 21.35, 4.3, 0.28, 0.58, false, false),
  D('safe', '金庫', 'Safe', 2, 'f2_study', 27.62, 7.45, 0.40, 0.62, false, true),
  D('woodenCrate', '木箱', 'Wooden Crate', 2, 'f2_study', 19.58, 7.45, 0.38, 0.48, true, true),
  /* ---- v0.8: cluttered study ---- */
  D('bookPile', '本の山', 'Book Pile', 2, 'f2_study', 21.3, 1.45, 0.22, 0.28, false, false),
  D('magazinePile', '雑誌の山', 'Magazine Pile', 2, 'f2_study', 26.0, 6.9, 0.22, 0.20, false, false),
  D('clutterPile', 'ガラクタの山', 'Clutter Pile', 2, 'f2_study', 25.7, 4.5, 0.28, 0.36, false, false),
  D('deskProps', '書斎机の小道具', 'Desk Clutter', 2, 'f2_study', 23.2, 1.58, 0.50, 0.72, false, false),
  D('boxStack', 'ダンボールの山', 'Box Pile', 2, 'f2_study', 28.0, 5.3, 0.30, 0.88, false, false),
  /* ---------------- 2F 子ども部屋・物置 (x1..9, y11..17) ---------------- */
  D('crib', 'ベビーベッド', 'Crib', 2, 'f2_attic', 4.95, 11.55, 0.54, 0.58, true, true),
  D('rockingHorse', '木馬', 'Rocking Horse', 2, 'f2_attic', 7.5, 12.05, 0.34, 0.64, false, false),
  D('atticShelf', '収納棚', 'Storage Shelf', 2, 'f2_attic', 1.38, 13.1, 0.40, 1.05, false, true),
  D('toyBox', 'おもちゃ箱', 'Toy Box', 2, 'f2_attic', 2.05, 16.35, 0.44, 0.48, true, true),
  D('oldTrunk', '古いトランク', 'Old Trunk', 2, 'f2_attic', 8.15, 16.35, 0.42, 0.46, true, true),
  D('costumeCase', '衣装ケース', 'Costume Case', 2, 'f2_attic', 5.45, 15.75, 0.42, 0.52, true, true),
  /* ---- v0.8: cluttered attic / storeroom ---- */
  D('boxStack', 'ダンボールの山', 'Box Pile', 2, 'f2_attic', 1.75, 12.4, 0.32, 0.88, false, false),
  D('storageRack', '物置の棚', 'Storeroom Rack', 2, 'f2_attic', 7.4, 14.6, 0.36, 1.08, false, false),
  D('trashBag', 'ゴミ袋', 'Trash Bags', 2, 'f2_attic', 1.8, 15.2, 0.28, 0.44, false, false),
  D('brokenFrame', '割れた額縁', 'Broken Frame', 2, 'f2_attic', 2.7, 12.0, 0.22, 0.58, false, false),
  D('magazinePile', '雑誌の山', 'Magazine Pile', 2, 'f2_attic', 8.6, 13.7, 0.22, 0.20, false, false),
  /* ---------------- 2F ホール・廊下 (v0.8 clutter) ---------------- */
  D('boxStack', 'ダンボールの山', 'Box Pile', 2, 'f2_hall', 11.6, 7.4, 0.30, 0.88, false, false),
  D('boxStack', 'ダンボールの山', 'Box Pile', 2, 'f2_hall', 24.5, 10.8, 0.32, 0.88, false, false),
  D('trashBag', 'ゴミ袋', 'Trash Bags', 2, 'f2_hall', 21.0, 16.5, 0.28, 0.44, false, false),
];

/** Live furniture instances (indices are stable across the run). */
export const FURNITURE = FURNITURE_DEFS.map((d, i) => ({
  ...d,
  idx: i,
  id: `furn_${String(i + 1).padStart(2, '0')}`,
  investigated: false,
  ghostId: null,
  sprite: null,
}));

export function furnName(lang, f) {
  return lang === 'ja' ? f.nameJa : f.nameEn;
}

/* --------------------------- CANVAS HELPERS ----------------------------- */
const TAU = Math.PI * 2;
function rr(ctx, x, y, w, h, r) {
  const q = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + q, y);
  ctx.lineTo(x + w - q, y); ctx.quadraticCurveTo(x + w, y, x + w, y + q);
  ctx.lineTo(x + w, y + h - q); ctx.quadraticCurveTo(x + w, y + h, x + w - q, y + h);
  ctx.lineTo(x + q, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - q);
  ctx.lineTo(x, y + q); ctx.quadraticCurveTo(x, y, x + q, y);
  ctx.closePath();
}
function lg(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}
function rg(ctx, x, y, r0, r1, stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}
function outline(ctx, w = 1.6, col = 'rgba(6,4,3,0.72)') {
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
}
function fillOutline(ctx, fill, w = 1.6) { ctx.fillStyle = fill; ctx.fill(); outline(ctx, w); }

const W = {
  wood: ['#2a1c12', '#4f3621', '#7b5a37', '#a98455'],
  darkWood: ['#1b120c', '#33251a', '#523b27', '#71543a'],
  mahogany: ['#2c1310', '#54251d', '#7d3a2c', '#a55b45'],
  cream: ['#6d6451', '#a89a7b', '#cfc2a1', '#ece2c6'],
  porcelain: ['#7d8b8c', '#bcc9c6', '#e2ece9', '#f8fffd'],
  brass: ['#5d4318', '#a97b2e', '#d9a94e', '#ffe6a0'],
  iron: ['#171c21', '#343f49', '#5b6a77', '#9fb0bd'],
  crimson: ['#350d13', '#6f2029', '#9c3a44', '#cf747c'],
  teal: ['#123638', '#2a5d5f', '#478887', '#86cbc3'],
  green: ['#16301c', '#2c5632', '#447c4c', '#79b282'],
  linen: ['#585045', '#8c8371', '#b8af9a', '#dcd5c2'],
  gold: ['#4c3a12', '#8a6a22', '#c0983a', '#f0d27c'],
  black: ['#0c0b0c', '#1d1c1f', '#323137', '#55545d'],
};

function plankFace(ctx, x, y, w, h, pal, vertical = true) {
  ctx.fillStyle = lg(ctx, x, y, x + w, y + h, [[0, pal[2]], [0.35, pal[1]], [1, pal[0]]]);
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(10,6,4,0.5)'; ctx.lineWidth = 1;
  const n = Math.max(2, Math.round((vertical ? w : h) / 20));
  for (let i = 1; i < n; i++) {
    ctx.beginPath();
    if (vertical) { const px = x + (w * i) / n; ctx.moveTo(px, y); ctx.lineTo(px, y + h); }
    else { const py = y + (h * i) / n; ctx.moveTo(x, py); ctx.lineTo(x + w, py); }
    ctx.stroke();
  }
  // top-left rim light + bottom shade
  ctx.fillStyle = 'rgba(255,235,200,0.10)'; ctx.fillRect(x, y, w, Math.max(2, h * 0.05));
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x, y + h - Math.max(3, h * 0.07), w, Math.max(3, h * 0.07));
}

function brassKnob(ctx, x, y, r = 4) {
  ctx.fillStyle = rg(ctx, x - r * 0.3, y - r * 0.3, 0, r * 1.6, [[0, W.brass[3]], [0.5, W.brass[2]], [1, W.brass[0]]]);
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(40,24,6,0.7)'; ctx.lineWidth = 1; ctx.stroke();
}

function addGrain(ctx, w, h, seed = 1) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  let s = (seed * 9301 + 49297) % 233280;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const n = Math.round((w * h) / 90);
  for (let i = 0; i < n; i++) {
    const x = (rnd() * w) | 0, y = (rnd() * h) | 0;
    ctx.fillStyle = rnd() < 0.62 ? `rgba(0,0,0,${0.06 + rnd() * 0.16})` : `rgba(230,220,200,${0.03 + rnd() * 0.08})`;
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.restore();
}

/* --------------------------- SPRITE ART --------------------------------- */
// Each builder draws at pixel size (w,h) with transparent background.
const BUILDERS = {
  /* 1F Bath: clawfoot bathtub with water & steam */
  bathtub: { w: 300, h: 150, draw(ctx, w, h) {
    // steam
    for (let i = 0; i < 5; i++) {
      const sx = 70 + i * 42, sy = 18 + (i % 2) * 10;
      ctx.fillStyle = rg(ctx, sx, sy, 2, 34, [[0, 'rgba(205,240,240,0.38)'], [1, 'rgba(205,240,240,0)']]);
      ctx.beginPath(); ctx.ellipse(sx, sy, 30, 22, 0, 0, TAU); ctx.fill();
    }
    // outer shell
    ctx.beginPath();
    ctx.moveTo(20, 58); ctx.lineTo(280, 58);
    ctx.quadraticCurveTo(292, 60, 288, 86);
    ctx.quadraticCurveTo(276, 128, 232, 130); ctx.lineTo(68, 130);
    ctx.quadraticCurveTo(24, 128, 12, 86);
    ctx.quadraticCurveTo(8, 60, 20, 58); ctx.closePath();
    fillOutline(ctx, lg(ctx, 0, 55, 0, 132, [[0, W.porcelain[3]], [0.4, W.porcelain[2]], [0.8, W.porcelain[1]], [1, W.porcelain[0]]]), 2.4);
    // rim
    ctx.beginPath(); ctx.ellipse(150, 58, 130, 16, 0, 0, TAU);
    fillOutline(ctx, lg(ctx, 0, 42, 0, 74, [[0, W.porcelain[3]], [1, W.porcelain[1]]]), 2);
    // water
    ctx.save(); ctx.beginPath(); ctx.ellipse(150, 58, 118, 12, 0, 0, TAU); ctx.clip();
    ctx.fillStyle = lg(ctx, 40, 46, 260, 72, [[0, '#1d5a66'], [0.5, '#2f8b93'], [1, '#123b47']]);
    ctx.fillRect(0, 40, w, 40);
    ctx.strokeStyle = 'rgba(180,246,246,0.5)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(92 + i * 26, 56 + (i % 2) * 4, 16, 3.4, 0, 0, TAU); ctx.stroke(); }
    ctx.restore();
    // faucet
    ctx.strokeStyle = W.brass[2]; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(252, 50); ctx.lineTo(252, 26); ctx.quadraticCurveTo(252, 14, 238, 16); ctx.stroke();
    ctx.strokeStyle = W.brass[3]; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(252, 48); ctx.lineTo(252, 26); ctx.quadraticCurveTo(252, 16, 240, 17); ctx.stroke();
    brassKnob(ctx, 266, 48, 5);
    // claw feet
    for (const fx of [56, 244]) {
      ctx.beginPath(); ctx.moveTo(fx - 12, 128); ctx.quadraticCurveTo(fx - 16, 146, fx - 24, 148);
      ctx.quadraticCurveTo(fx, 140, fx + 12, 128); ctx.closePath();
      fillOutline(ctx, W.brass[1], 1.6);
    }
    // rust streak
    ctx.fillStyle = 'rgba(96,58,30,0.25)';
    ctx.beginPath(); ctx.ellipse(60, 108, 18, 8, 0.4, 0, TAU); ctx.fill();
    addGrain(ctx, w, h, 11);
  } },

  /* 1F Bath: pedestal sink + oval mirror */
  sinkMirror: { w: 130, h: 250, draw(ctx, w, h) {
    // mirror
    ctx.beginPath(); ctx.ellipse(65, 62, 46, 58, 0, 0, TAU);
    fillOutline(ctx, lg(ctx, 30, 10, 100, 120, [[0, '#3c5a62'], [0.45, '#6d99a0'], [1, '#1c3038']]), 3);
    ctx.strokeStyle = W.brass[2]; ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = 'rgba(220,250,250,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(38, 44); ctx.lineTo(62, 22); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(46, 62); ctx.lineTo(56, 52); ctx.stroke();
    // pedestal
    ctx.beginPath(); ctx.moveTo(52, 150); ctx.lineTo(78, 150); ctx.lineTo(84, 240); ctx.lineTo(46, 240); ctx.closePath();
    fillOutline(ctx, lg(ctx, 46, 150, 84, 240, [[0, W.porcelain[2]], [0.6, W.porcelain[1]], [1, W.porcelain[0]]]), 2);
    // basin
    ctx.beginPath(); ctx.moveTo(22, 126); ctx.lineTo(108, 126);
    ctx.quadraticCurveTo(100, 158, 66, 158); ctx.quadraticCurveTo(32, 158, 22, 126); ctx.closePath();
    fillOutline(ctx, lg(ctx, 0, 124, 0, 160, [[0, W.porcelain[3]], [0.5, W.porcelain[2]], [1, W.porcelain[0]]]), 2.2);
    ctx.beginPath(); ctx.ellipse(65, 128, 42, 7, 0, 0, TAU); ctx.fillStyle = '#284d55'; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1; ctx.stroke();
    // faucet
    ctx.strokeStyle = W.brass[2]; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(65, 124); ctx.lineTo(65, 104); ctx.quadraticCurveTo(65, 96, 76, 98); ctx.stroke();
    brassKnob(ctx, 46, 118, 4); brassKnob(ctx, 84, 118, 4);
    // towel
    ctx.fillStyle = 'rgba(140,190,190,0.75)';
    ctx.beginPath(); ctx.moveTo(92, 160); ctx.lineTo(116, 162); ctx.lineTo(112, 212); ctx.lineTo(96, 206); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(200,240,240,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    addGrain(ctx, w, h, 12);
  } },

  /* 1F Bath: wooden shampoo shelf with bottles */
  bathShelf: { w: 110, h: 200, draw(ctx, w, h) {
    plankFace(ctx, 16, 14, 78, 176, W.wood);
    outline(ctx, 2);
    // shelves
    for (let i = 0; i < 3; i++) {
      const sy = 42 + i * 54;
      ctx.fillStyle = W.darkWood[1]; ctx.fillRect(10, sy, 90, 7);
      ctx.fillStyle = 'rgba(255,230,190,0.14)'; ctx.fillRect(10, sy, 90, 2);
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(10, sy, 90, 7);
    }
    const bottle = (x, y, bw, bh, c) => {
      rr(ctx, x, y - bh, bw, bh, 3); fillOutline(ctx, lg(ctx, x, y - bh, x + bw, y, [[0, c[3]], [0.5, c[2]], [1, c[0]]]), 1.2);
      ctx.fillStyle = W.brass[2]; ctx.fillRect(x + bw / 2 - 2, y - bh - 5, 4, 5);
    };
    bottle(22, 96, 12, 30, W.teal); bottle(38, 96, 10, 22, W.crimson); bottle(54, 96, 14, 34, W.cream); bottle(74, 96, 10, 26, W.green);
    bottle(24, 150, 13, 28, W.cream); bottle(44, 150, 11, 36, W.teal); bottle(62, 150, 14, 24, W.gold); bottle(82, 150, 8, 20, W.linen);
    bottle(30, 42, 10, 18, W.crimson); bottle(46, 42, 12, 24, W.teal); bottle(64, 42, 10, 16, W.cream);
    addGrain(ctx, w, h, 13);
  } },

  /* 1F Bath: wicker laundry basket with cloth */
  laundryBasket: { w: 120, h: 120, draw(ctx, w, h) {
    // cloth
    ctx.beginPath(); ctx.moveTo(26, 44); ctx.quadraticCurveTo(38, 14, 62, 24);
    ctx.quadraticCurveTo(84, 8, 98, 42); ctx.closePath();
    fillOutline(ctx, lg(ctx, 0, 10, 0, 50, [[0, W.linen[3]], [1, W.linen[1]]]), 1.8);
    ctx.beginPath(); ctx.moveTo(42, 44); ctx.quadraticCurveTo(66, 30, 86, 46); ctx.strokeStyle = 'rgba(120,110,96,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
    // basket body
    ctx.beginPath(); ctx.moveTo(14, 44); ctx.lineTo(106, 44); ctx.lineTo(96, 112); ctx.lineTo(24, 112); ctx.closePath();
    fillOutline(ctx, lg(ctx, 14, 44, 106, 112, [[0, '#a7864f'], [0.5, '#7a5c31'], [1, '#3f2d15']]), 2.2);
    ctx.strokeStyle = 'rgba(50,32,14,0.6)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) { const yy = 54 + i * 8; ctx.beginPath(); ctx.moveTo(18 + i * 0.9, yy); ctx.lineTo(102 - i * 0.9, yy); ctx.stroke(); }
    for (let i = 0; i < 9; i++) { const xx = 22 + i * 9.5; ctx.beginPath(); ctx.moveTo(xx, 46); ctx.lineTo(xx - 1.5 + i * 0.3, 110); ctx.stroke(); }
    ctx.beginPath(); ctx.ellipse(60, 44, 46, 8, 0, 0, TAU); ctx.fillStyle = '#b5956a'; ctx.fill(); outline(ctx, 1.8);
    addGrain(ctx, w, h, 14);
  } },

  /* 1F Kitchen: retro cream refrigerator */
  fridge: { w: 150, h: 260, draw(ctx, w, h) {
    rr(ctx, 14, 10, 122, 240, 18);
    fillOutline(ctx, lg(ctx, 14, 10, 136, 250, [[0, W.cream[3]], [0.4, W.cream[2]], [0.8, W.cream[1]], [1, W.cream[0]]]), 2.6);
    // door split
    ctx.strokeStyle = 'rgba(40,36,28,0.72)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(16, 104); ctx.lineTo(134, 104); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(16, 198); ctx.lineTo(134, 198); ctx.stroke();
    // chrome handles
    for (const [hy, hh] of [[60, 34], [126, 60], [208, 28]]) {
      rr(ctx, 116, hy, 8, hh, 4); fillOutline(ctx, lg(ctx, 116, hy, 124, hy + hh, [[0, W.iron[3]], [1, W.iron[1]]]), 1.2);
    }
    // brand badge & ru& highlight
    rr(ctx, 34, 26, 44, 12, 4); ctx.fillStyle = W.brass[2]; ctx.fill(); outline(ctx, 1);
    ctx.fillStyle = 'rgba(255,255,240,0.28)';
    ctx.beginPath(); ctx.moveTo(22, 24); ctx.lineTo(40, 16); ctx.lineTo(48, 16); ctx.lineTo(26, 96); ctx.lineTo(20, 96); ctx.closePath(); ctx.fill();
    // rust
    ctx.fillStyle = 'rgba(110,64,26,0.34)';
    ctx.beginPath(); ctx.ellipse(46, 232, 22, 10, 0.2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(124, 150, 8, 16, 0, 0, TAU); ctx.fill();
    // feet
    ctx.fillStyle = W.black[1]; ctx.fillRect(24, 248, 18, 10); ctx.fillRect(108, 248, 18, 10);
    addGrain(ctx, w, h, 21);
  } },

  /* 1F Kitchen: gas stove + counter */
  stoveCounter: { w: 300, h: 170, draw(ctx, w, h) {
    // base cabinet
    plankFace(ctx, 8, 66, 284, 94, W.wood, false);
    outline(ctx, 2.4);
    // doors + drawers
    for (const dx of [20, 108, 196]) {
      rr(ctx, dx, 80, 80, 68, 4); ctx.fillStyle = 'rgba(30,20,12,0.35)'; ctx.fill(); outline(ctx, 1.4);
      brassKnob(ctx, dx + 72, 116, 4);
    }
    // counter top
    rr(ctx, 2, 52, 296, 20, 6); fillOutline(ctx, lg(ctx, 0, 52, 0, 72, [[0, W.cream[3]], [1, W.cream[1]]]), 2.2);
    // stove body
    rr(ctx, 116, 26, 132, 30, 6); fillOutline(ctx, lg(ctx, 0, 26, 0, 56, [[0, W.iron[3]], [1, W.iron[1]]]), 2.2);
    // burners
    for (const bx of [152, 212]) {
      ctx.beginPath(); ctx.ellipse(bx, 32, 26, 8, 0, 0, TAU); ctx.fillStyle = W.black[1]; ctx.fill();
      ctx.strokeStyle = W.iron[3]; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = rg(ctx, bx, 32, 0, 14, [[0, 'rgba(150,220,255,0.85)'], [0.6, 'rgba(70,150,255,0.5)'], [1, 'rgba(40,90,200,0)']]);
      ctx.beginPath(); ctx.arc(bx, 32, 12, 0, TAU); ctx.fill();
    }
    // pot on left burner
    rr(ctx, 128, 2, 46, 26, 5); fillOutline(ctx, lg(ctx, 128, 2, 174, 28, [[0, W.iron[2]], [1, W.iron[0]]]), 2);
    ctx.fillStyle = W.iron[3]; ctx.fillRect(122, 10, 8, 5); ctx.fillRect(172, 10, 8, 5);
    // range hood
    ctx.beginPath(); ctx.moveTo(104, 0); ctx.lineTo(264, 0); ctx.lineTo(250, 14); ctx.lineTo(118, 14); ctx.closePath();
    fillOutline(ctx, lg(ctx, 0, 0, 0, 14, [[0, W.iron[3]], [1, W.iron[1]]]), 1.8);
    // knobs
    for (let i = 0; i < 4; i++) brassKnob(ctx, 126 + i * 30, 64, 4);
    addGrain(ctx, w, h, 22);
  } },

  /* 1F Kitchen: china cabinet with glass doors */
  chinaCabinet: { w: 140, h: 270, draw(ctx, w, h) {
    plankFace(ctx, 14, 10, 112, 250, W.darkWood);
    outline(ctx, 2.4);
    // crown
    rr(ctx, 6, 4, 128, 14, 4); fillOutline(ctx, W.wood[1], 2);
    // glass upper
    rr(ctx, 24, 30, 92, 120, 4); fillOutline(ctx, lg(ctx, 24, 30, 116, 150, [[0, '#365258'], [0.5, '#1c3339'], [1, '#0f1e24']]), 2.4);
    // plates
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const px = 42 + c * 28, py = 50 + r * 34;
      ctx.beginPath(); ctx.arc(px, py, 11, 0, TAU); ctx.fillStyle = r === 1 && c === 1 ? W.brass[2] : W.cream[2]; ctx.fill();
      ctx.strokeStyle = 'rgba(40,30,20,0.5)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, 5, 0, TAU); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(200,240,240,0.16)';
    ctx.beginPath(); ctx.moveTo(30, 34); ctx.lineTo(52, 34); ctx.lineTo(34, 148); ctx.lineTo(26, 148); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(40,30,20,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(70, 30); ctx.lineTo(70, 150); ctx.stroke();
    // lower drawers
    for (const [dy, dh] of [[158, 44], [206, 46]]) {
      rr(ctx, 24, dy, 92, dh, 4); fillOutline(ctx, lg(ctx, 24, dy, 116, dy + dh, [[0, W.wood[2]], [1, W.wood[0]]]), 1.6);
      brassKnob(ctx, 70, dy + dh / 2, 5);
    }
    ctx.fillStyle = W.black[1]; ctx.fillRect(22, 258, 14, 10); ctx.fillRect(104, 258, 14, 10);
    addGrain(ctx, w, h, 23);
  } },

  /* 1F Kitchen: dark dining table with runner & candle */
  diningTable: { w: 280, h: 130, draw(ctx, w, h) {
    // legs
    ctx.fillStyle = W.wood[0];
    ctx.fillRect(24, 62, 16, 62); ctx.fillRect(240, 62, 16, 62);
    // top
    rr(ctx, 4, 40, 272, 28, 8); fillOutline(ctx, lg(ctx, 0, 40, 0, 68, [[0, W.wood[3]], [0.4, W.wood[2]], [1, W.wood[0]]]), 2.4);
    // runner cloth
    ctx.fillStyle = 'rgba(190,180,150,0.9)'; ctx.fillRect(104, 40, 70, 30);
    ctx.fillStyle = 'rgba(140,40,50,0.65)'; ctx.fillRect(112, 40, 8, 30); ctx.fillRect(158, 40, 8, 30);
    // plate + candle
    ctx.beginPath(); ctx.ellipse(60, 44, 22, 6, 0, 0, TAU); ctx.fillStyle = W.cream[3]; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = W.cream[2]; ctx.fillRect(206, 18, 7, 26);
    ctx.fillStyle = 'rgba(255,190,90,0.9)'; ctx.beginPath(); ctx.ellipse(209.5, 12, 4, 8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = rg(ctx, 209.5, 12, 0, 22, [[0, 'rgba(255,190,90,0.55)'], [1, 'rgba(255,190,90,0)']]); ctx.beginPath(); ctx.arc(209.5, 12, 22, 0, TAU); ctx.fill();
    // teacup
    rr(ctx, 130, 30, 16, 12, 3); fillOutline(ctx, W.porcelain[2], 1.2);
    addGrain(ctx, w, h, 24);
  } },

  /* dining chair */
  diningChair: { w: 100, h: 150, draw(ctx, w, h) {
    // backrest
    rr(ctx, 22, 8, 56, 62, 10); fillOutline(ctx, lg(ctx, 22, 8, 78, 70, [[0, W.wood[3]], [1, W.wood[1]]]), 2);
    rr(ctx, 34, 20, 32, 36, 6); ctx.fillStyle = 'rgba(60,38,22,0.55)'; ctx.fill(); outline(ctx, 1.2);
    // seat
    rr(ctx, 14, 66, 72, 14, 6); fillOutline(ctx, W.wood[2], 2);
    ctx.fillStyle = 'rgba(120,40,48,0.7)'; rr(ctx, 20, 62, 60, 8, 4); ctx.fill();
    // legs
    ctx.fillStyle = W.wood[0];
    ctx.fillRect(22, 80, 10, 62); ctx.fillRect(68, 80, 10, 62);
    ctx.fillStyle = W.wood[1]; ctx.fillRect(34, 88, 4, 8); ctx.fillRect(62, 88, 4, 8);
    addGrain(ctx, w, h, 25);
  } },

  /* 1F Living: brick fireplace with embers & portrait */
  fireplace: { w: 240, h: 230, draw(ctx, w, h) {
    // brick surround
    rr(ctx, 10, 70, 220, 150, 6);
    fillOutline(ctx, lg(ctx, 0, 70, 0, 220, [[0, '#5a4034'], [0.5, '#3f2b24'], [1, '#231713']]), 2.6);
    ctx.strokeStyle = 'rgba(20,12,10,0.5)'; ctx.lineWidth = 1.2;
    for (let r = 0; r < 9; r++) {
      const yy = 80 + r * 16; ctx.beginPath(); ctx.moveTo(12, yy); ctx.lineTo(228, yy); ctx.stroke();
      for (let c = 0; c < 6; c++) { const xx = 12 + c * 36 + (r % 2) * 18; ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + 16); ctx.stroke(); }
    }
    // firebox
    ctx.beginPath(); ctx.moveTo(66, 220); ctx.lineTo(66, 140); ctx.quadraticCurveTo(120, 100, 174, 140); ctx.lineTo(174, 220); ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, 110, 0, 220, [[0, '#0a0605'], [0.6, '#1a0d08'], [1, '#351609']]); ctx.fill(); outline(ctx, 3);
    // embers
    ctx.fillStyle = rg(ctx, 120, 210, 0, 56, [[0, 'rgba(255,150,60,0.85)'], [0.5, 'rgba(200,70,20,0.4)'], [1, 'rgba(120,30,0,0)']]);
    ctx.beginPath(); ctx.ellipse(120, 206, 46, 20, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,210,120,0.9)';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(96 + i * 12, 204 + (i % 2) * 5, 2.5, 0, TAU); ctx.fill(); }
    // logs
    ctx.strokeStyle = '#2a1710'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(86, 214); ctx.lineTo(156, 204); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(92, 202); ctx.lineTo(150, 216); ctx.stroke();
    // mantel
    rr(ctx, 2, 58, 236, 20, 4); fillOutline(ctx, lg(ctx, 0, 58, 0, 78, [[0, W.wood[3]], [1, W.wood[1]]]), 2.2);
    // portrait
    rr(ctx, 78, 4, 84, 54, 4); fillOutline(ctx, W.brass[1], 3);
    rr(ctx, 86, 12, 68, 38, 2); fillOutline(ctx, lg(ctx, 86, 12, 154, 50, [[0, '#3c4a42'], [1, '#141e1c']]), 1.2);
    ctx.fillStyle = 'rgba(190,180,160,0.42)';
    ctx.beginPath(); ctx.ellipse(120, 26, 9, 11, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(120, 48, 18, 12, 0, 0, TAU); ctx.fill();
    // candles
    for (const cx of [28, 212]) { ctx.fillStyle = W.cream[2]; ctx.fillRect(cx - 3, 40, 6, 20); ctx.fillStyle = 'rgba(255,200,100,0.9)'; ctx.beginPath(); ctx.ellipse(cx, 34, 3, 7, 0, 0, TAU); ctx.fill(); }
    addGrain(ctx, w, h, 31);
  } },

  /* bookshelf filled with books */
  bookshelf: { w: 140, h: 270, draw(ctx, w, h) {
    plankFace(ctx, 12, 8, 116, 254, W.darkWood);
    outline(ctx, 2.6);
    rr(ctx, 6, 2, 128, 14, 4); fillOutline(ctx, W.wood[1], 2);
    const cols = ['#6d2a2f', '#2d5a5f', '#7a6024', '#3e4b6e', '#5c3d6b', '#4e6a3c', '#8a6a3a', '#5a2f22', '#274046'];
    let seed = 77;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let s = 0; s < 4; s++) {
      const sy = 26 + s * 58;
      ctx.fillStyle = W.wood[0]; ctx.fillRect(16, sy + 48, 108, 7);
      ctx.fillStyle = 'rgba(255,230,190,0.12)'; ctx.fillRect(16, sy + 48, 108, 2);
      let x = 18;
      while (x < 120) {
        const bw = 5 + Math.floor(rnd() * 7);
        const bh = 30 + Math.floor(rnd() * 16);
        if (x + bw > 122) break;
        const c = cols[Math.floor(rnd() * cols.length)];
        ctx.fillStyle = lg(ctx, x, sy + 48 - bh, x + bw, sy + 48, [[0, c], [0.4, 'rgba(255,255,255,0.16)'], [1, 'rgba(0,0,0,0.35)']]);
        ctx.fillRect(x, sy + 48 - bh, bw, bh);
        ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.8; ctx.strokeRect(x, sy + 48 - bh, bw, bh);
        if (rnd() < 0.2) { ctx.fillStyle = W.brass[2]; ctx.fillRect(x + 1, sy + 48 - bh + 6, bw - 2, 3); }
        x += bw + 1;
      }
    }
    // base
    rr(ctx, 8, 254, 124, 14, 3); fillOutline(ctx, W.wood[0], 1.8);
    addGrain(ctx, w, h, 32);
  } },

  /* 2F Study: study bookshelf (lighter leather-bound tomes) */
  bookshelf2: { w: 140, h: 270, draw(ctx, w, h) {
    plankFace(ctx, 12, 8, 116, 254, W.mahogany);
    outline(ctx, 2.6);
    rr(ctx, 6, 2, 128, 14, 4); fillOutline(ctx, W.mahogany[1], 2);
    // ladder on side
    ctx.strokeStyle = 'rgba(40,26,16,0.85)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(122, 20); ctx.lineTo(134, 260); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(102, 20); ctx.lineTo(114, 260); ctx.stroke();
    for (let i = 0; i < 6; i++) { const yy = 50 + i * 38; ctx.beginPath(); ctx.moveTo(120 - (260 - yy) * 0.04, yy); ctx.lineTo(132 - (260 - yy) * 0.012, yy); ctx.stroke(); }
    const cols = ['#4b2a1e', '#2d3e54', '#6a5124', '#3c2a3e', '#35523c', '#6b2b2b', '#57432a'];
    let seed = 191;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let s = 0; s < 4; s++) {
      const sy = 26 + s * 58;
      ctx.fillStyle = W.darkWood[0]; ctx.fillRect(16, sy + 48, 108, 7);
      let x = 18;
      while (x < 118) {
        const bw = 7 + Math.floor(rnd() * 9);
        const bh = 34 + Math.floor(rnd() * 12);
        if (x + bw > 122) break;
        const c = cols[Math.floor(rnd() * cols.length)];
        ctx.fillStyle = lg(ctx, x, sy + 48 - bh, x + bw, sy + 48, [[0, c], [0.45, 'rgba(255,240,210,0.18)'], [1, 'rgba(0,0,0,0.4)']]);
        ctx.fillRect(x, sy + 48 - bh, bw, bh);
        ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.8; ctx.strokeRect(x, sy + 48 - bh, bw, bh);
        ctx.fillStyle = 'rgba(220,180,90,0.5)'; ctx.fillRect(x + 1, sy + 48 - bh + 8, bw - 2, 1.4);
        x += bw + 1;
      }
    }
    addGrain(ctx, w, h, 33);
  } },

  /* 1F Living: grandfather clock */
  grandClock: { w: 130, h: 320, draw(ctx, w, h) {
    // hood / crown
    ctx.beginPath(); ctx.moveTo(65, 2); ctx.lineTo(122, 42); ctx.lineTo(122, 60); ctx.lineTo(8, 60); ctx.lineTo(8, 42); ctx.closePath();
    fillOutline(ctx, lg(ctx, 8, 2, 122, 60, [[0, W.mahogany[2]], [1, W.mahogany[0]]]), 2.4);
    rr(ctx, 6, 58, 118, 14, 3); fillOutline(ctx, W.mahogany[2], 1.8);
    // body
    rr(ctx, 16, 72, 98, 230, 6); fillOutline(ctx, lg(ctx, 16, 72, 114, 302, [[0, W.mahogany[2]], [0.5, W.mahogany[1]], [1, W.mahogany[0]]]), 2.4);
    // face
    ctx.beginPath(); ctx.arc(65, 98, 34, 0, TAU); fillOutline(ctx, lg(ctx, 30, 64, 100, 132, [[0, '#f0e6c8'], [1, '#a89a7a']]), 3.4);
    ctx.strokeStyle = W.brass[1]; ctx.lineWidth = 3; ctx.stroke();
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; ctx.beginPath(); ctx.moveTo(65 + Math.cos(a) * 26, 98 + Math.sin(a) * 26); ctx.lineTo(65 + Math.cos(a) * 30, 98 + Math.sin(a) * 30); ctx.strokeStyle = '#2a1e12'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.strokeStyle = '#1a1208'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(65, 98); ctx.lineTo(65 + Math.cos(-2.4) * 16, 98 + Math.sin(-2.4) * 16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(65, 98); ctx.lineTo(65 + Math.cos(0.7) * 24, 98 + Math.sin(0.7) * 24); ctx.stroke();
    // pendulum window
    rr(ctx, 36, 150, 58, 128, 6); fillOutline(ctx, lg(ctx, 36, 150, 94, 278, [[0, '#2a3a40'], [1, '#0e1a1e']]), 2);
    ctx.strokeStyle = W.brass[2]; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(65, 156); ctx.lineTo(65 + 12, 236); ctx.stroke();
    ctx.beginPath(); ctx.arc(65 + 12, 244, 14, 0, TAU); ctx.fillStyle = W.brass[2]; ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(200,240,240,0.14)';
    ctx.beginPath(); ctx.moveTo(40, 154); ctx.lineTo(52, 154); ctx.lineTo(40, 250); ctx.lineTo(38, 250); ctx.closePath(); ctx.fill();
    // base
    rr(ctx, 8, 298, 114, 16, 4); fillOutline(ctx, W.mahogany[1], 2);
    addGrain(ctx, w, h, 34);
  } },

  /* 1F Living: crimson velvet sofa */
  sofa: { w: 290, h: 150, draw(ctx, w, h) {
    // backrest
    rr(ctx, 18, 10, 254, 74, 26); fillOutline(ctx, lg(ctx, 0, 10, 0, 84, [[0, W.crimson[3]], [0.4, W.crimson[2]], [1, W.crimson[0]]]), 2.6);
    // cushions
    for (const cx of [38, 108, 178]) { rr(ctx, cx, 24, 66, 50, 12); ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fill(); outline(ctx, 1.6, 'rgba(20,4,8,0.55)'); }
    // seat
    rr(ctx, 10, 78, 270, 44, 16); fillOutline(ctx, lg(ctx, 0, 78, 0, 122, [[0, W.crimson[2]], [1, W.crimson[0]]]), 2.4);
    ctx.strokeStyle = 'rgba(20,4,8,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(102, 82); ctx.lineTo(102, 118); ctx.moveTo(188, 82); ctx.lineTo(188, 118); ctx.stroke();
    // rolled arms
    for (const ax of [4, 248]) { rr(ctx, ax, 48, 38, 78, 18); fillOutline(ctx, lg(ctx, ax, 48, ax + 38, 126, [[0, W.crimson[3]], [1, W.crimson[0]]]), 2.4); }
    // feet
    ctx.fillStyle = W.wood[0]; ctx.fillRect(22, 126, 12, 18); ctx.fillRect(256, 126, 12, 18);
    // doily on arm
    ctx.fillStyle = 'rgba(230,224,206,0.75)'; ctx.beginPath(); ctx.ellipse(262, 54, 17, 6, 0, 0, TAU); ctx.fill();
    // stitching highlight
    ctx.strokeStyle = 'rgba(255,200,200,0.16)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(40, 20); ctx.lineTo(250, 20); ctx.stroke();
    addGrain(ctx, w, h, 35);
  } },

  /* 1F Living: low coffee table */
  lowTable: { w: 210, h: 100, draw(ctx, w, h) {
    // legs
    ctx.fillStyle = W.wood[0]; ctx.fillRect(16, 50, 12, 44); ctx.fillRect(182, 50, 12, 44);
    // top
    rr(ctx, 4, 28, 202, 26, 8); fillOutline(ctx, lg(ctx, 0, 28, 0, 54, [[0, W.wood[3]], [0.5, W.wood[2]], [1, W.wood[0]]]), 2.4);
    // doily
    ctx.fillStyle = 'rgba(230,224,206,0.82)';
    ctx.beginPath(); ctx.ellipse(106, 32, 46, 8, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(140,130,110,0.6)'; ctx.lineWidth = 1; ctx.stroke();
    // teacup + book
    rr(ctx, 84, 14, 20, 14, 3); fillOutline(ctx, W.porcelain[2], 1.2);
    rr(ctx, 120, 20, 40, 8, 2); fillOutline(ctx, W.crimson[1], 1.2);
    // shadow line
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(12, 88, 186, 6);
    addGrain(ctx, w, h, 36);
  } },

  /* 2F Bedroom: wooden bed with patchwork quilt */
  bed: { w: 280, h: 130, draw(ctx, w, h) {
    // headboard
    rr(ctx, 6, 8, 26, 104, 8); fillOutline(ctx, lg(ctx, 6, 8, 32, 112, [[0, W.wood[3]], [1, W.wood[0]]]), 2.2);
    rr(ctx, 10, 18, 18, 40, 5); ctx.fillStyle = 'rgba(50,32,20,0.5)'; ctx.fill();
    // footboard
    rr(ctx, 252, 46, 18, 72, 6); fillOutline(ctx, W.wood[1], 2);
    // mattress
    rr(ctx, 30, 52, 224, 42, 10); fillOutline(ctx, lg(ctx, 0, 52, 0, 94, [[0, W.linen[3]], [1, W.linen[1]]]), 2.2);
    // pillow
    rr(ctx, 40, 32, 62, 30, 12); fillOutline(ctx, lg(ctx, 40, 32, 102, 62, [[0, '#efeadc'], [1, '#b3ab97']]), 2);
    // quilt
    const qcols = ['#3e5a62', '#6d3a44', '#7a6a3a', '#3e4a6a', '#5c4a3a'];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 7; c++) {
      const qx = 96 + c * 22, qy = 50 + r * 22;
      ctx.fillStyle = qcols[(r * 3 + c) % qcols.length];
      ctx.fillRect(qx, qy, 22, 22);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(qx, qy, 22, 22);
    }
    ctx.strokeStyle = 'rgba(240,220,190,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(96, 50); ctx.lineTo(250, 50); ctx.moveTo(96, 72); ctx.lineTo(250, 72); ctx.moveTo(96, 94); ctx.lineTo(250, 94); ctx.stroke();
    // legs
    ctx.fillStyle = W.wood[0]; ctx.fillRect(14, 110, 14, 16); ctx.fillRect(252, 110, 14, 16);
    addGrain(ctx, w, h, 41);
  } },

  /* 2F Bedroom: 和洋タンス wardrobe */
  wardrobe: { w: 150, h: 280, draw(ctx, w, h) {
    plankFace(ctx, 14, 12, 122, 252, W.wood);
    outline(ctx, 2.6);
    rr(ctx, 6, 4, 138, 16, 5); fillOutline(ctx, lg(ctx, 6, 4, 144, 20, [[0, W.wood[3]], [1, W.wood[1]]]), 2.2);
    // upper sliding doors
    for (const dx of [22, 74]) {
      rr(ctx, dx, 28, 50, 128, 3); fillOutline(ctx, lg(ctx, dx, 28, dx + 50, 156, [[0, W.wood[2]], [1, W.wood[0]]]), 1.8);
      ctx.strokeStyle = 'rgba(30,20,12,0.5)'; ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(dx + i * 12.5, 32); ctx.lineTo(dx + i * 12.5, 152); ctx.stroke(); }
      brassKnob(ctx, dx + (dx === 22 ? 42 : 8), 92, 4);
    }
    // mirror panel inset in right door? brass strip
    ctx.fillStyle = W.brass[2]; ctx.fillRect(70, 24, 8, 136);
    // lower drawers
    for (const [dy, dh] of [[164, 44], [212, 46]]) {
      rr(ctx, 22, dy, 106, dh, 4); fillOutline(ctx, lg(ctx, 22, dy, 128, dy + dh, [[0, W.wood[2]], [1, W.wood[0]]]), 1.6);
      brassKnob(ctx, 52, dy + dh / 2, 4.5); brassKnob(ctx, 98, dy + dh / 2, 4.5);
    }
    ctx.fillStyle = W.black[1]; ctx.fillRect(20, 262, 16, 12); ctx.fillRect(114, 262, 16, 12);
    addGrain(ctx, w, h, 42);
  } },

  /* 2F Bedroom: vanity mirror table */
  vanityMirror: { w: 140, h: 220, draw(ctx, w, h) {
    // mirror oval
    ctx.beginPath(); ctx.ellipse(70, 54, 44, 52, 0, 0, TAU);
    fillOutline(ctx, lg(ctx, 30, 6, 110, 106, [[0, '#4a5a70'], [0.5, '#7f94a8'], [1, '#222c40']]), 3);
    ctx.strokeStyle = W.brass[2]; ctx.lineWidth = 4.4; ctx.stroke();
    ctx.strokeStyle = 'rgba(230,246,255,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(44, 40); ctx.lineTo(64, 20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(50, 58); ctx.lineTo(58, 50); ctx.stroke();
    // little drawers
    rr(ctx, 24, 112, 92, 34, 4); fillOutline(ctx, lg(ctx, 24, 112, 116, 146, [[0, W.wood[2]], [1, W.wood[0]]]), 2);
    brassKnob(ctx, 48, 129, 4); brassKnob(ctx, 92, 129, 4);
    // table top & legs
    rr(ctx, 14, 142, 112, 12, 4); fillOutline(ctx, W.wood[2], 2);
    ctx.fillStyle = W.wood[0]; ctx.fillRect(24, 154, 10, 58); ctx.fillRect(106, 154, 10, 58);
    rr(ctx, 26, 168, 30, 6, 3); ctx.fillStyle = W.wood[1]; ctx.fill();
    // perfume bottle
    rr(ctx, 100, 120, 12, 18, 3); fillOutline(ctx, 'rgba(140,220,220,0.8)', 1.2);
    brassKnob(ctx, 106, 116, 3);
    addGrain(ctx, w, h, 43);
  } },

  /* 2F Bedroom: chest of drawers */
  chestOfDrawers: { w: 170, h: 190, draw(ctx, w, h) {
    plankFace(ctx, 12, 22, 146, 152, W.mahogany);
    outline(ctx, 2.4);
    rr(ctx, 6, 14, 158, 14, 4); fillOutline(ctx, W.mahogany[2], 2);
    for (let i = 0; i < 3; i++) {
      const dy = 36 + i * 44;
      rr(ctx, 22, dy, 126, 36, 4); fillOutline(ctx, lg(ctx, 22, dy, 148, dy + 36, [[0, W.mahogany[2]], [1, W.mahogany[0]]]), 1.6);
      brassKnob(ctx, 56, dy + 18, 4.5); brassKnob(ctx, 114, dy + 18, 4.5);
    }
    // doily + vase on top
    ctx.fillStyle = 'rgba(230,224,206,0.7)'; ctx.beginPath(); ctx.ellipse(60, 16, 24, 4, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(118, 12, 8, 12, 0, 0, TAU); fillOutline(ctx, W.teal[2], 1.4);
    ctx.fillStyle = W.black[1]; ctx.fillRect(20, 174, 14, 14); ctx.fillRect(136, 174, 14, 14);
    addGrain(ctx, w, h, 44);
  } },

  /* 2F Bedroom / Attic: stacked clothing cases */
  clothingCase: { w: 180, h: 120, draw(ctx, w, h) {
    rr(ctx, 10, 48, 160, 62, 8); fillOutline(ctx, lg(ctx, 10, 48, 170, 110, [[0, W.teal[2]], [1, W.teal[0]]]), 2.2);
    rr(ctx, 22, 12, 132, 42, 8); fillOutline(ctx, lg(ctx, 22, 12, 154, 54, [[0, '#a8a08a'], [1, '#5a5344']]), 2.2);
    // lids
    rr(ctx, 8, 44, 164, 10, 4); fillOutline(ctx, W.teal[3], 1.4);
    rr(ctx, 20, 8, 136, 8, 4); fillOutline(ctx, W.linen[3], 1.4);
    // handles & latches
    for (const hx of [30, 138]) { rr(ctx, hx, 70, 12, 5, 2); ctx.fillStyle = W.black[2]; ctx.fill(); }
    ctx.fillStyle = W.brass[2]; ctx.fillRect(58, 50, 12, 8); ctx.fillRect(110, 50, 12, 8);
    addGrain(ctx, w, h, 45);
  } },

  /* nightstand */
  nightstand: { w: 100, h: 130, draw(ctx, w, h) {
    plankFace(ctx, 10, 18, 80, 94, W.wood);
    outline(ctx, 2.2);
    rr(ctx, 4, 12, 92, 12, 4); fillOutline(ctx, W.wood[2], 2);
    rr(ctx, 18, 38, 64, 30, 4); fillOutline(ctx, W.wood[1], 1.5); brassKnob(ctx, 50, 53, 4);
    rr(ctx, 18, 76, 64, 30, 4); fillOutline(ctx, W.wood[1], 1.5); brassKnob(ctx, 50, 91, 4);
    ctx.fillStyle = W.black[1]; ctx.fillRect(16, 112, 10, 14); ctx.fillRect(74, 112, 10, 14);
    // small lamp glow
    ctx.fillStyle = 'rgba(255,200,120,0.22)'; ctx.beginPath(); ctx.ellipse(50, 6, 24, 14, 0, 0, TAU); ctx.fill();
    addGrain(ctx, w, h, 46);
  } },

  /* 2F Study: desk with lamp & papers */
  studyDesk: { w: 280, h: 150, draw(ctx, w, h) {
    // pedestals
    plankFace(ctx, 14, 56, 44, 86, W.darkWood);
    plankFace(ctx, 222, 56, 44, 86, W.darkWood);
    outline(ctx, 2);
    for (const [dx, dy] of [[220, 70], [220, 98], [22, 70], [22, 98]]) { rr(ctx, dx, dy, 40, 22, 3); ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fill(); outline(ctx, 1.2); brassKnob(ctx, dx + 20, dy + 11, 3); }
    // top
    rr(ctx, 4, 34, 272, 26, 8); fillOutline(ctx, lg(ctx, 0, 34, 0, 60, [[0, W.mahogany[3]], [0.5, W.mahogany[2]], [1, W.mahogany[0]]]), 2.4);
    // green banker's lamp
    ctx.fillStyle = W.brass[1]; ctx.fillRect(58, 22, 6, 14);
    ctx.beginPath(); ctx.moveTo(40, 24); ctx.quadraticCurveTo(61, 0, 82, 24); ctx.closePath();
    fillOutline(ctx, lg(ctx, 40, 0, 82, 24, [[0, W.green[3]], [1, W.green[0]]]), 1.8);
    ctx.fillStyle = 'rgba(255,230,150,0.35)'; ctx.beginPath(); ctx.ellipse(61, 26, 20, 5, 0, 0, TAU); ctx.fill();
    // papers
    for (let i = 0; i < 4; i++) {
      ctx.save(); ctx.translate(120 + i * 9, 42 + (i % 2) * 2); ctx.rotate((i - 1.5) * 0.05);
      ctx.fillStyle = 'rgba(228,220,198,0.92)'; ctx.fillRect(0, 0, 34, 12); ctx.strokeStyle = 'rgba(60,50,30,0.4)'; ctx.lineWidth = 1; ctx.strokeRect(0, 0, 34, 12);
      ctx.restore();
    }
    // inkwell & quill
    rr(ctx, 208, 30, 12, 14, 3); fillOutline(ctx, W.black[2], 1.2);
    ctx.strokeStyle = W.cream[3]; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(214, 30); ctx.lineTo(230, 8); ctx.stroke();
    // open book
    ctx.fillStyle = W.cream[1]; ctx.beginPath(); ctx.moveTo(150, 44); ctx.lineTo(182, 40); ctx.lineTo(182, 56); ctx.lineTo(150, 58); ctx.closePath(); ctx.fill(); outline(ctx, 1.2);
    addGrain(ctx, w, h, 51);
  } },

  studyChair: { w: 95, h: 150, draw(ctx, w, h) {
    rr(ctx, 16, 8, 62, 66, 12); fillOutline(ctx, lg(ctx, 16, 8, 78, 74, [[0, W.green[2]], [1, W.green[0]]]), 2.2);
    for (let i = 0; i < 3; i++) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(32 + i * 16, 40, 3, 0, TAU); ctx.fill(); }
    rr(ctx, 10, 70, 74, 16, 7); fillOutline(ctx, W.mahogany[2], 2);
    ctx.fillStyle = W.mahogany[0]; ctx.fillRect(18, 86, 10, 56); ctx.fillRect(68, 86, 10, 56);
    ctx.fillStyle = W.mahogany[1]; ctx.fillRect(18, 136, 60, 5);
    addGrain(ctx, w, h, 52);
  } },

  /* 2F Study: globe on stand */
  globe: { w: 120, h: 140, draw(ctx, w, h) {
    // stand
    ctx.strokeStyle = W.wood[1]; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(60, 82); ctx.lineTo(60, 112); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(60, 112); ctx.lineTo(24, 136); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(60, 112); ctx.lineTo(96, 136); ctx.stroke();
    // arc
    ctx.strokeStyle = W.brass[2]; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(60, 52, 42, -0.4, Math.PI + 0.4); ctx.stroke();
    // sphere
    ctx.beginPath(); ctx.arc(60, 52, 36, 0, TAU);
    fillOutline(ctx, lg(ctx, 24, 16, 96, 88, [[0, '#4f7f8e'], [0.5, '#2a5768'], [1, '#132c3a']]), 2.2);
    ctx.fillStyle = 'rgba(170,190,120,0.6)';
    ctx.beginPath(); ctx.ellipse(46, 42, 12, 8, 0.4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(74, 60, 9, 12, -0.3, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(58, 74, 8, 5, 0.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(220,240,240,0.35)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(60, 52, 36, 12, 0.3, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.beginPath(); ctx.arc(46, 34, 8, 0, TAU); ctx.fill();
    addGrain(ctx, w, h, 53);
  } },

  /* 2F Study: iron safe */
  safe: { w: 150, h: 150, draw(ctx, w, h) {
    rr(ctx, 10, 20, 130, 124, 8); fillOutline(ctx, lg(ctx, 10, 20, 140, 144, [[0, W.iron[3]], [0.4, W.iron[2]], [1, W.iron[0]]]), 2.6);
    rr(ctx, 22, 32, 106, 100, 5); fillOutline(ctx, lg(ctx, 22, 32, 128, 132, [[0, W.iron[2]], [1, W.iron[0]]]), 2);
    // dial
    ctx.beginPath(); ctx.arc(88, 80, 22, 0, TAU); fillOutline(ctx, lg(ctx, 66, 58, 110, 102, [[0, W.brass[3]], [1, W.brass[0]]]), 2.4);
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8; ctx.beginPath(); ctx.moveTo(88 + Math.cos(a) * 15, 80 + Math.sin(a) * 15); ctx.lineTo(88 + Math.cos(a) * 20, 80 + Math.sin(a) * 20); ctx.strokeStyle = '#2a1e08'; ctx.lineWidth = 1.6; ctx.stroke(); }
    ctx.fillStyle = '#1a1208'; ctx.beginPath(); ctx.moveTo(88, 80); ctx.lineTo(96, 68); ctx.lineTo(92, 82); ctx.closePath(); ctx.fill();
    // handle
    ctx.strokeStyle = W.iron[3]; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(40, 70); ctx.lineTo(40, 92); ctx.stroke();
    // hinges
    ctx.fillStyle = W.iron[3]; ctx.fillRect(16, 44, 6, 16); ctx.fillRect(16, 96, 6, 16);
    // rust & rivets
    ctx.fillStyle = 'rgba(120,70,30,0.3)'; ctx.beginPath(); ctx.ellipse(120, 130, 22, 10, 0.2, 0, TAU); ctx.fill();
    for (const [rx, ry] of [[116, 36], [22, 36], [116, 128], [22, 128]]) { ctx.fillStyle = W.iron[3]; ctx.beginPath(); ctx.arc(rx, ry, 3, 0, TAU); ctx.fill(); }
    addGrain(ctx, w, h, 54);
  } },

  /* 2F Study: wooden crate */
  woodenCrate: { w: 160, h: 120, draw(ctx, w, h) {
    plankFace(ctx, 8, 22, 144, 90, W.wood, false);
    outline(ctx, 2.4);
    // diagonal slats
    ctx.strokeStyle = W.darkWood[1]; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(14, 104); ctx.lineTo(146, 30); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,160,110,0.25)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(18, 100); ctx.lineTo(140, 30); ctx.stroke();
    // frame
    ctx.strokeStyle = W.wood[3]; ctx.lineWidth = 7; ctx.strokeRect(10, 24, 140, 86);
    ctx.strokeStyle = 'rgba(20,12,6,0.5)'; ctx.lineWidth = 1.4; ctx.strokeRect(10, 24, 140, 86);
    // nails
    for (const [nx, ny] of [[16, 30], [144, 30], [16, 104], [144, 104]]) { ctx.fillStyle = W.iron[3]; ctx.beginPath(); ctx.arc(nx, ny, 2.6, 0, TAU); ctx.fill(); }
    addGrain(ctx, w, h, 55);
  } },

  /* 2F Attic: wooden crib with mobile */
  crib: { w: 230, h: 140, draw(ctx, w, h) {
    // bars
    ctx.strokeStyle = W.wood[2]; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let i = 0; i < 11; i++) { const x = 22 + i * 18.5; ctx.beginPath(); ctx.moveTo(x, 46); ctx.lineTo(x, 118); ctx.stroke(); }
    // top rails
    ctx.strokeStyle = W.wood[3]; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(14, 44); ctx.lineTo(216, 44); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, 74); ctx.lineTo(216, 74); ctx.stroke();
    // base
    rr(ctx, 12, 106, 206, 22, 6); fillOutline(ctx, lg(ctx, 0, 106, 0, 128, [[0, W.wood[2]], [1, W.wood[0]]]), 2.2);
    ctx.fillStyle = 'rgba(210,200,180,0.7)'; rr(ctx, 30, 100, 170, 10, 4); ctx.fill();
    // legs
    ctx.fillStyle = W.wood[0]; ctx.fillRect(14, 124, 12, 14); ctx.fillRect(204, 124, 12, 14);
    // mobile
    ctx.strokeStyle = W.brass[2]; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(115, 0); ctx.lineTo(115, 26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(72, 28); ctx.lineTo(158, 28); ctx.stroke();
    for (const [mx, mc] of [[78, W.cream[3]], [100, W.gold[2]], [126, W.teal[2]], [150, W.crimson[2]]]) {
      ctx.strokeStyle = 'rgba(200,180,140,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(mx, 28); ctx.lineTo(mx, 38); ctx.stroke();
      ctx.beginPath(); ctx.arc(mx, 42, 5, 0, TAU); ctx.fillStyle = mc; ctx.fill();
    }
    addGrain(ctx, w, h, 61);
  } },

  /* 2F Attic: rocking horse */
  rockingHorse: { w: 150, h: 150, draw(ctx, w, h) {
    // rockers
    ctx.strokeStyle = W.wood[1]; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(14, 124); ctx.quadraticCurveTo(75, 148, 136, 124); ctx.stroke();
    // legs
    ctx.strokeStyle = W.wood[2]; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(46, 70); ctx.lineTo(36, 128); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(58, 70); ctx.lineTo(62, 132); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(102, 72); ctx.lineTo(98, 130); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(114, 72); ctx.lineTo(124, 126); ctx.stroke();
    // body
    rr(ctx, 38, 54, 82, 34, 15); fillOutline(ctx, lg(ctx, 38, 54, 120, 88, [[0, W.wood[3]], [1, W.wood[1]]]), 2.2);
    // neck & head
    ctx.beginPath(); ctx.moveTo(104, 64); ctx.lineTo(126, 26); ctx.lineTo(142, 34); ctx.lineTo(122, 80); ctx.closePath();
    fillOutline(ctx, W.wood[2], 2.2);
    ctx.beginPath(); ctx.moveTo(132, 28); ctx.lineTo(146, 16); ctx.lineTo(140, 36); ctx.closePath(); fillOutline(ctx, W.wood[1], 1.6);
    // mane & eye
    ctx.strokeStyle = '#2a1a0e'; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(116 + i * 4, 30 + i * 7); ctx.lineTo(106 + i * 4, 40 + i * 7); ctx.stroke(); }
    ctx.fillStyle = '#120c06'; ctx.beginPath(); ctx.arc(128, 38, 2.2, 0, TAU); ctx.fill();
    // saddle
    rr(ctx, 62, 46, 34, 16, 6); fillOutline(ctx, W.crimson[2], 1.8);
    // tail
    ctx.strokeStyle = '#2a1a0e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(40, 62); ctx.quadraticCurveTo(20, 74, 26, 96); ctx.stroke();
    addGrain(ctx, w, h, 62);
  } },

  /* 2F Attic: storage shelf with boxes & jars */
  atticShelf: { w: 150, h: 240, draw(ctx, w, h) {
    plankFace(ctx, 14, 10, 122, 220, W.darkWood);
    outline(ctx, 2.4);
    for (let s = 0; s < 3; s++) {
      const sy = 40 + s * 68;
      ctx.fillStyle = W.wood[0]; ctx.fillRect(16, sy + 44, 118, 8);
      ctx.fillStyle = 'rgba(255,230,190,0.12)'; ctx.fillRect(16, sy + 44, 118, 2);
    }
    // box row 1
    rr(ctx, 26, 18, 44, 42, 3); fillOutline(ctx, '#8a7a5c', 1.6);
    rr(ctx, 78, 24, 42, 36, 3); fillOutline(ctx, '#6d5a44', 1.6);
    ctx.fillStyle = 'rgba(210,200,170,0.5)'; ctx.fillRect(26, 18, 44, 7); ctx.fillRect(78, 24, 42, 6);
    // jars row 2
    for (let i = 0; i < 4; i++) {
      const jx = 26 + i * 25;
      rr(ctx, jx, 96, 18, 30, 5); fillOutline(ctx, i % 2 ? W.teal[2] : W.cream[2], 1.4);
      ctx.fillStyle = W.brass[2]; ctx.fillRect(jx + 3, 90, 12, 7);
    }
    // trunk box + bottles row 3
    rr(ctx, 24, 166, 50, 36, 4); fillOutline(ctx, W.wood[1], 1.8);
    rr(ctx, 24, 166, 50, 8, 3); ctx.fillStyle = W.wood[3]; ctx.fill();
    for (let i = 0; i < 3; i++) { rr(ctx, 84 + i * 15, 166, 10, 34, 3); fillOutline(ctx, i === 1 ? W.crimson[2] : W.green[2], 1.2); }
    // cobweb
    ctx.strokeStyle = 'rgba(210,220,220,0.28)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(18, 14); ctx.lineTo(58, 44); ctx.moveTo(34, 12); ctx.lineTo(18, 34); ctx.stroke();
    addGrain(ctx, w, h, 63);
  } },

  /* 2F Attic: painted toy box with toys poking out */
  toyBox: { w: 180, h: 130, draw(ctx, w, h) {
    // toys poking out
    ctx.beginPath(); ctx.arc(48, 26, 16, 0, TAU); fillOutline(ctx, W.wood[3], 1.8); // ball
    ctx.strokeStyle = W.crimson[2]; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(48, 26, 12, 0.4, 2.6); ctx.stroke();
    ctx.beginPath(); ctx.arc(112, 20, 12, 0, TAU); fillOutline(ctx, W.linen[2], 1.6); // bear head
    ctx.beginPath(); ctx.arc(102, 12, 5, 0, TAU); ctx.arc(122, 12, 5, 0, TAU); ctx.fillStyle = W.linen[1]; ctx.fill();
    rr(ctx, 134, 12, 20, 20, 3); fillOutline(ctx, W.gold[2], 1.4); // block
    // box
    rr(ctx, 8, 38, 164, 84, 6); fillOutline(ctx, lg(ctx, 8, 38, 172, 122, [[0, W.teal[2]], [0.5, W.crimson[2]], [1, W.crimson[0]]]), 2.4);
    rr(ctx, 8, 38, 164, 16, 6); fillOutline(ctx, W.gold[1], 1.8);
    // star & decorations
    ctx.fillStyle = W.gold[3];
    ctx.beginPath(); ctx.moveTo(90, 62); ctx.lineTo(97, 78); ctx.lineTo(114, 80); ctx.lineTo(101, 91); ctx.lineTo(105, 108); ctx.lineTo(90, 99); ctx.lineTo(75, 108); ctx.lineTo(79, 91); ctx.lineTo(66, 80); ctx.lineTo(83, 78); ctx.closePath(); ctx.fill();
    brassKnob(ctx, 90, 46, 4);
    addGrain(ctx, w, h, 64);
  } },

  /* 2F Attic: old leather trunk */
  oldTrunk: { w: 200, h: 130, draw(ctx, w, h) {
    rr(ctx, 8, 38, 184, 82, 10); fillOutline(ctx, lg(ctx, 8, 38, 192, 120, [[0, '#6a4a2e'], [0.5, '#4a3220'], [1, '#251810']]), 2.6);
    rr(ctx, 8, 30, 184, 28, 14); fillOutline(ctx, lg(ctx, 8, 30, 192, 58, [[0, '#7d5a3a'], [1, '#3a2718']]), 2.4);
    // straps
    for (const sx of [42, 158]) { ctx.fillStyle = '#241710'; ctx.fillRect(sx - 7, 28, 14, 94); ctx.fillStyle = W.brass[2]; ctx.fillRect(sx - 9, 58, 18, 12); }
    // corner brackets
    for (const [cx, cy] of [[10, 96], [176, 96]]) { rr(ctx, cx, cy, 14, 20, 3); fillOutline(ctx, W.brass[1], 1.4); }
    // clasp
    brassKnob(ctx, 100, 62, 5);
    // scratches
    ctx.strokeStyle = 'rgba(210,180,140,0.22)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(70, 84); ctx.lineTo(104, 92); ctx.moveTo(108, 100); ctx.lineTo(130, 108); ctx.stroke();
    addGrain(ctx, w, h, 65);
  } },

  /* 2F Attic: costume case (different palette from clothingCase) */
  costumeCase: { w: 180, h: 120, draw(ctx, w, h) {
    rr(ctx, 10, 50, 160, 60, 8); fillOutline(ctx, lg(ctx, 10, 50, 170, 110, [[0, W.mahogany[2]], [1, W.mahogany[0]]]), 2.2);
    rr(ctx, 26, 12, 128, 44, 8); fillOutline(ctx, lg(ctx, 26, 12, 154, 56, [[0, '#8a6a8a'], [1, '#3f2c46']]), 2.2);
    rr(ctx, 8, 46, 164, 10, 4); fillOutline(ctx, W.mahogany[3], 1.4);
    rr(ctx, 24, 8, 132, 8, 4); fillOutline(ctx, '#b08ab0', 1.4);
    for (const hx of [30, 138]) { rr(ctx, hx, 70, 12, 5, 2); ctx.fillStyle = W.black[2]; ctx.fill(); }
    ctx.fillStyle = W.brass[2]; ctx.fillRect(56, 52, 12, 8); ctx.fillRect(112, 52, 12, 8);
    addGrain(ctx, w, h, 66);
  } },
};

/** Build the cached pixel sprites for all furniture kinds (call once). */
export function initFurnitureSprites() {
  for (const f of FURNITURE) {
    if (f.sprite) continue;
    const b = BUILDERS[f.kind];
    if (!b) continue;
    const cv = document.createElement('canvas');
    cv.width = b.w; cv.height = b.h;
    const ctx = cv.getContext('2d');
    b.draw(ctx, b.w, b.h);
    const img = ctx.getImageData(0, 0, b.w, b.h);
    f.sprite = { w: b.w, h: b.h, data: img.data, smooth: true };
  }
  // v0.3: real 3D boxes for every furniture piece (rendered by raycaster.js)
  initFurniture3D(FURNITURE);
  return FURNITURE;
}

/** Reset per-run state of furniture. */
export function resetFurnitureState() {
  for (const f of FURNITURE) { f.investigated = false; f.ghostId = null; }
}
