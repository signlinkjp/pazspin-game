// MIDNIGHT 50 — first-person viewmodel (100% procedural Canvas, zero images).
// ・An original retro-occult "ghost buster" hand-cannon held bottom-centre:
//   twin brass nozzles, glowing glass vacuum tubes, copper coils, a small
//   analog spectral scope on top, an analog needle gauge, plasma charge window.
// ・Bob/sway while walking, room-coloured reflections on the metal, tubes and
//   coil pulse cyan as a ghost approaches.
// ・Scope: the gun lifts to centre and its spectral lens opens into the DOM
//   scope overlay; inside the lens spirit dust drifts and a bearing arc points
//   at the nearest ghost.
// ・Suction: the gun rises into the lens and fires a cyan/violet plasma beam
//   with spiralling energy, lightning arcs and per-frame recoil; the ghost is
//   warped along the beam into the nozzles; capture fires a charge flash.

import { clamp } from './utils.js';

const TAU = Math.PI * 2;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// light colour each room throws onto the brass / steel
const AREA_LIGHT = {
  f1_bath: [120, 226, 224],
  f1_kitchen: [255, 188, 96],
  f1_living: [236, 128, 112],
  f1_hall: [120, 132, 236],
  f2_bed: [162, 124, 232],
  f2_study: [255, 196, 112],
  f2_attic: [206, 164, 116],
  f2_hall: [120, 132, 236],
};

function h32(n) {
  let x = (n | 0) * 374761393 + 668265263;
  x = (x ^ (x >>> 13)) * 1274126177;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967295;
}
function rr(ctx, x, y, w, h, r) {
  const rr2 = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr2, y);
  ctx.lineTo(x + w - rr2, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr2);
  ctx.lineTo(x + w, y + h - rr2);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr2, y + h);
  ctx.lineTo(x + rr2, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr2);
  ctx.lineTo(x, y + rr2);
  ctx.quadraticCurveTo(x, y, x + rr2, y);
  ctx.closePath();
}
function lin(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}
function rad(ctx, x, y, r0, r1, stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}
function rgb(c, a) { return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }
function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

/** Lens circle geometry in CSS px (matches the CSS --scopeR). */
export function lensGeometry(W, H) {
  const shortSide = Math.min(W, H);
  const landscapeSmall = W > H && H <= 480;
  const r = shortSide * (landscapeSmall ? 0.42 : 0.46);
  return { cx: W * 0.5, cy: H * 0.46, r };
}

export class ViewModel {
  constructor() {
    // seeded spirit dust motes inside the spectral lens
    this.dust = [];
    for (let i = 0; i < 96; i++) {
      this.dust.push({
        a: h32(i * 5 + 11) * TAU,
        f: Math.sqrt(h32(i * 5 + 12)) * 0.92,
        sp: (h32(i * 5 + 13) - 0.5) * 0.22,
        tw: 0.6 + h32(i * 5 + 14) * 2.6,
        sz: 0.6 + h32(i * 5 + 15) * 1.8,
        amber: h32(i * 5 + 16) > 0.86,
        ph: h32(i * 5 + 17) * TAU,
      });
    }
    this.vortex = [];
    for (let i = 0; i < 34; i++) {
      this.vortex.push({
        off: h32(i * 7 + 3),
        ang: h32(i * 7 + 4) * TAU,
        rad: 6 + h32(i * 7 + 5) * 22,
        sp: 0.75 + h32(i * 7 + 6) * 0.9,
        sz: 1.2 + h32(i * 7 + 7) * 1.8,
        purple: i % 3 === 0,
      });
    }
  }

  /** Per-frame pose of the viewmodel in CSS px (also exposes the muzzle). */
  computePose(W, H, st) {
    const baseS = clamp(Math.min(W, H) * 0.0032, 0.9, 1.9);
    const hipX = W * 0.5 - (W < H ? Math.min(W * 0.042, 17) : 0);
    const lens = lensGeometry(W, H);
    const t = st.t;
    const scopeT = clamp(st.scopeT || 0, 0, 1);
    const suctionT = clamp(st.suctionT || 0, 0, 1);
    const shot = clamp(st.shotFlash || 0, 0, 1);

    // walking bob + idle breathing
    const bobAmp = 1 + (st.moveAmt || 0) * 0.55;
    const bobX = Math.sin(st.stepPhase * TAU) * 6.5 * bobAmp * baseS * 0.78;
    const bobY = Math.abs(Math.cos(st.stepPhase * TAU)) * 5.0 * bobAmp * baseS * 0.78;
    const idleX = Math.sin(t * 1.15) * 1.6 * baseS;
    const idleY = Math.sin(t * 1.9 + 0.7) * 1.4 * baseS;

    if (st.scope && suctionT > 0.02) {
      // ---- firing stance: gun breaches into the bottom of the spectral lens ----
      const rec = suctionT * (0.7 + 0.3 * Math.sin(t * 23));
      const recX = Math.sin(t * 67) * 2.9 * rec + Math.sin(t * 41 + 1.1) * 1.1 * rec;
      const recY = Math.sin(t * 59 + 1.2) * 2.4 * rec + Math.sin(t * 29 + 0.4) * 1.3 * rec;
      const rise = (1 - suctionT) * 150 * baseS;
      const pose = {
        x: lens.cx,
        y: lens.cy + lens.r + 58 * baseS + rise,
        scale: baseS * 0.98,
        rot: Math.sin(t * 3.1) * 0.012 + Math.sin(t * 47) * 0.006 * rec,
        alpha: suctionT,
        recX, recY,
        firing: true,
        muzzleY: -150,
      };
      pose.muzzle = { x: pose.x + pose.recX, y: pose.y + pose.recY + pose.muzzleY * pose.scale };
      return pose;
    }

    if (st.scope) {
      // ---- scope raising: gun lifts to centre, grows, then the lens takes over ----
      const lift = scopeT;
      const pose = {
        x: W * 0.5 + idleX * (1 - lift * 0.5),
        y: H + 10 * baseS - lift * (H * 0.27),
        scale: baseS * (1 + 0.62 * lift),
        rot: lift * 0.02,
        alpha: 1 - sm(0.32, 0.92, scopeT),
        recX: 0, recY: 0,
        firing: false,
        muzzleY: -150,
      };
      pose.muzzle = { x: pose.x, y: pose.y + pose.muzzleY * pose.scale };
      return pose;
    }

    // ---- normal hip stance (bottom centre) ----
    const kick = shot * shot;
    const pose = {
      x: hipX + bobX + idleX + Math.sin(t * 13 + 1) * 0.8 * shot,
      y: H + 14 * baseS + bobY * 0.8 + idleY * 0.6 - kick * 13 * baseS + Math.sin(t * 17) * 1.2 * shot,
      scale: baseS * (1 - 0.04 * kick),
      rot: Math.sin(st.stepPhase * TAU) * 0.018 + (st.lean || 0) * 0.05 + kick * 0.02,
      alpha: 1,
      recX: 0, recY: 0,
      firing: false,
      muzzleY: -150,
    };
    // exit-scope: gun returns from centre
    if (scopeT > 0.01) {
      pose.y -= scopeT * (H * 0.27);
      pose.x += (W * 0.5 - pose.x) * scopeT;
      pose.scale *= 1 + 0.62 * scopeT;
    }
    pose.muzzle = { x: pose.x, y: pose.y + pose.muzzleY * pose.scale };
    return pose;
  }

  /** Draw everything the viewmodel owns: lens FX, plasma beam, then the gun. */
  draw(ctx, W, H, st) {
    const lens = lensGeometry(W, H);
    if (st.scope) this.drawLensFx(ctx, W, H, lens, st);
    const pose = this.computePose(W, H, st);
    st._pose = pose;
    if (st.scope && st.suction && st.ghostScreen && st.ghostScreen.visible) {
      this.drawBeam(ctx, pose, st);
    }
    if (pose.alpha > 0.01) this.drawGun(ctx, pose, st);
    if (st.shotFlash > 0.02) this.drawCaptureBurst(ctx, W, H, pose, st);
  }

  /* ------------------------- spectral lens FX -------------------------- */
  drawLensFx(ctx, W, H, lens, st) {
    const t = st.t;
    const near = clamp(st.near || 0, 0, 1);
    ctx.save();
    ctx.beginPath();
    ctx.arc(lens.cx, lens.cy, lens.r * 0.985, 0, TAU);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    // slow drifting spirit dust (cyan, occasional amber)
    for (let i = 0; i < this.dust.length; i++) {
      const p = this.dust[i];
      const ang = p.a + t * p.sp;
      const orbit = 0.08 + p.f * 0.9 + Math.sin(t * 0.21 + p.ph) * 0.02;
      const x = lens.cx + Math.cos(ang) * lens.r * orbit;
      const y = lens.cy + Math.sin(ang) * lens.r * orbit;
      const tw = 0.35 + 0.65 * Math.sin(t * p.tw + p.ph);
      if (tw <= 0.02) continue;
      const a = (0.20 + 0.5 * tw) * (0.35 + 0.65 * near);
      ctx.fillStyle = p.amber
        ? `rgba(255,204,126,${a.toFixed(3)})`
        : `rgba(120,240,255,${(a * 0.9).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, p.sz * (0.8 + 0.3 * Math.sin(t * p.tw * 0.7 + p.ph)), 0, TAU);
      ctx.fill();
    }
    // slow rotating scan sweep line
    const swA = t * 0.55;
    ctx.strokeStyle = 'rgba(140,240,255,0.10)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(lens.cx, lens.cy);
    ctx.lineTo(lens.cx + Math.cos(swA) * lens.r * 0.96, lens.cy + Math.sin(swA) * lens.r * 0.96);
    ctx.stroke();
    ctx.restore();

    // bearing arc on the lens rim pointing to the nearest spirit
    if (st.bearingRot !== null && st.bearingRot !== undefined && st.hasTarget) {
      const ang = -Math.PI / 2 + st.bearingRot;
      const rr2 = lens.r * 0.935;
      const span = 0.16 + 0.12 * (1 - near);
      const a = 0.30 + 0.6 * near + (st.locked ? 0.25 : 0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(255,196,110,${a.toFixed(3)})`;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(lens.cx, lens.cy, rr2, ang - span, ang + span);
      ctx.stroke();
      ctx.strokeStyle = `rgba(140,244,255,${Math.min(1, a * 1.05).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(lens.cx, lens.cy, rr2, ang - span, ang + span);
      ctx.stroke();
      // small chevron at the rim
      const px = lens.cx + Math.cos(ang) * rr2, py = lens.cy + Math.sin(ang) * rr2;
      ctx.fillStyle = `rgba(255,214,140,${Math.min(1, a + 0.15).toFixed(3)})`;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -7); ctx.lineTo(6, 5); ctx.lineTo(-6, 5); ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.restore();
    }
  }

  /* ------------------------- suction plasma beam ----------------------- */
  drawBeam(ctx, pose, st) {
    const t = st.t;
    const mx = pose.muzzle.x, my = pose.muzzle.y;
    const gx = st.ghostScreen.x, gy = st.ghostScreen.y;
    const dx = gx - mx, dy = gy - my;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const gauge = clamp(st.gauge || 1, 0, 1);
    const power = 0.72 + 0.28 * gauge + 0.12 * Math.sin(t * 31);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1) energy cone (wide at ghost -> narrow at muzzle)
    const gw = 20 + 26 * Math.min(1, len / 300);
    const gxc = gx + nx * 0, gyc = gy;
    const cg = ctx.createLinearGradient(mx, my, gx, gy);
    cg.addColorStop(0, `rgba(150,250,255,${(0.26 * power).toFixed(3)})`);
    cg.addColorStop(0.45, `rgba(150,150,255,${(0.17 * power).toFixed(3)})`);
    cg.addColorStop(1, `rgba(190,120,255,${(0.06 * power).toFixed(3)})`);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(mx + nx * 7, my + ny * 7);
    ctx.lineTo(gxc + nx * gw, gyc + ny * gw);
    ctx.lineTo(gxc - nx * gw, gyc - ny * gw);
    ctx.lineTo(mx - nx * 7, my - ny * 7);
    ctx.closePath();
    ctx.fill();

    // 2) sucker rings collapsing onto the ghost
    for (let k = 0; k < 4; k++) {
      const q = ((t * 1.25 + k / 4) % 1);
      const rx = 15 + q * 58, ry = 10 + q * 34;
      ctx.strokeStyle = `rgba(${k % 2 ? '170,130,255' : '130,244,255'},${((1 - q) * 0.62).toFixed(3)})`;
      ctx.lineWidth = 2.2 - q;
      ctx.beginPath();
      ctx.ellipse(gx, gy, rx, ry, 0.2, 0, TAU);
      ctx.stroke();
    }

    // 3) spiralling vortex particles sucked toward the muzzle
    for (let i = 0; i < this.vortex.length; i++) {
      const v = this.vortex[i];
      const q = (t * 1.5 * v.sp + v.off) % 1;          // 0 at ghost -> 1 at muzzle
      const p = 1 - q;                                  // position along beam
      const bx = mx + dx * p, by = my + dy * p;
      const bulge = Math.sin(q * Math.PI) * v.rad * 1.25;
      const ang = v.ang + t * 6.5 * v.sp + q * 7.5;
      const ox = Math.cos(ang) * bulge;
      const oy = Math.sin(ang) * bulge * 0.72;
      const a = Math.min(1, (1 - q * 0.6) * 1.05 * power);
      ctx.fillStyle = v.purple ? `rgba(196,138,255,${a.toFixed(3)})` : `rgba(140,248,255,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(bx + ox + nx * ox * 0.4, by + oy + ny * ox * 0.4, v.sz * 1.25 * (1 - q * 0.45), 0, TAU);
      ctx.fill();
    }

    // 4) jagged lightning arcs (cyan core + violet sheath)
    const arcs = 4;
    for (let a = 0; a < arcs; a++) {
      const steps = 11;
      const amp = (a === 0 ? 22 : 36) * Math.min(1, len / 160 + 0.35);
      const pts = [];
      for (let k = 0; k <= steps; k++) {
        const p = k / steps;
        const env = Math.sin(p * Math.PI);
        const j = (Math.sin(t * (29 + a * 7) + k * (2.3 + a * 0.7) + a * 3.1) + Math.sin(t * 61 + k * 5.7 + a) * 0.6) * amp * env;
        pts.push([mx + dx * p + nx * j, my + dy * p + ny * j]);
      }
      const drawPath = () => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.stroke();
      };
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = `rgba(170,120,255,${(0.42 * power).toFixed(3)})`;
      ctx.lineWidth = 4.2;
      drawPath();
      ctx.strokeStyle = `rgba(130,244,255,${(0.85 * power).toFixed(3)})`;
      ctx.lineWidth = 1.9;
      drawPath();
      ctx.strokeStyle = `rgba(240,255,255,${(0.85 * power).toFixed(3)})`;
      ctx.lineWidth = 0.8;
      drawPath();
    }

    // 5) muzzle discharge & ghost sting
    ctx.fillStyle = rad(ctx, mx, my, 0, 34, [
      [0, `rgba(220,255,255,${(0.9 * power).toFixed(3)})`],
      [0.35, `rgba(120,240,255,${(0.55 * power).toFixed(3)})`],
      [0.7, `rgba(150,110,255,${(0.25 * power).toFixed(3)})`],
      [1, 'rgba(120,90,255,0)'],
    ]);
    ctx.beginPath(); ctx.arc(mx, my, 34, 0, TAU); ctx.fill();
    for (let k = 0; k < 9; k++) {
      const ang = h32(k * 13 + ((t * 9) | 0) * 17) * TAU;
      const l = 6 + h32(k * 13 + 5 + ((t * 9) | 0) * 29) * 18;
      ctx.strokeStyle = k % 2 ? 'rgba(150,246,255,0.85)' : 'rgba(180,130,255,0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mx + Math.cos(ang) * 6, my + Math.sin(ang) * 6);
      ctx.lineTo(mx + Math.cos(ang) * (6 + l), my + Math.sin(ang) * (6 + l));
      ctx.stroke();
    }
    ctx.fillStyle = rad(ctx, gx, gy, 0, 64, [
      [0, `rgba(190,250,255,${(0.42 * power).toFixed(3)})`],
      [0.4, `rgba(140,160,255,${(0.22 * power).toFixed(3)})`],
      [1, 'rgba(150,100,255,0)'],
    ]);
    ctx.beginPath(); ctx.arc(gx, gy, 64, 0, TAU); ctx.fill();
    ctx.restore();
  }

  /* ----------------------------- the gun ------------------------------- */
  drawGun(ctx, pose, st) {
    const t = st.t;
    const light = AREA_LIGHT[st.area] || [150, 156, 230];
    const near = clamp(st.near || 0, 0, 1);
    const gauge = clamp(st.gauge || 0, 0, 1);
    const charging = st.suction ? 1 : 0;
    const shot = clamp(st.shotFlash || 0, 0, 1);
    const energy = clamp(st.energy || 0, 0, 1);
    const pulse = 0.5 + 0.5 * Math.sin(t * (3.4 + near * 7.2));

    // glow state: amber idle -> cyan when a spirit is near / being sucked
    const hot = clamp(near * 0.7 + gauge * 0.75 + charging * 0.55 + shot * 1.2 + energy * 0.18, 0, 1);
    const glowCol = mixc([255, 178, 78], [118, 246, 255], clamp(hot * 1.1, 0, 1));
    const glowA = clamp(0.30 + 0.34 * near * pulse + 0.55 * gauge + 0.45 * charging + shot * 0.9 + energy * 0.15, 0, 1.35);

    ctx.save();
    ctx.translate(pose.x + (pose.recX || 0), pose.y + (pose.recY || 0));
    ctx.rotate(pose.rot || 0);
    ctx.scale(pose.scale, pose.scale);
    ctx.globalAlpha = clamp(pose.alpha, 0, 1);

    /* --- 1. leather-wrapped grip (mostly below the frame) --- */
    rr(ctx, -31, -36, 62, 54, 13);
    ctx.fillStyle = lin(ctx, -31, -36, 31, 18, [[0, '#3a2416'], [0.5, '#22140c'], [1, '#0c0705']]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,84,48,0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-27, -26 + i * 10);
      ctx.lineTo(27, -26 + i * 10);
      ctx.stroke();
    }

    /* --- 2. main receiver body (perspective trapezoid, gunmetal) --- */
    ctx.beginPath();
    ctx.moveTo(-58, 14);
    ctx.lineTo(-52, -30);
    ctx.lineTo(-42, -94);
    ctx.lineTo(42, -94);
    ctx.lineTo(52, -30);
    ctx.lineTo(58, 14);
    ctx.closePath();
    ctx.fillStyle = lin(ctx, -58, 0, 58, 0, [
      [0, '#141318'], [0.18, '#34323b'], [0.42, '#5a5866'], [0.55, '#454351'],
      [0.78, '#27252e'], [1, '#100f14'],
    ]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // vertical brass side rails
    for (const sx of [-1, 1]) {
      rr(ctx, sx === -1 ? -53 : 43, -90, 10, 96, 3);
      ctx.fillStyle = lin(ctx, sx === -1 ? -53 : 43, 0, sx === -1 ? -43 : 53, 0, [
        [0, '#4b3613'], [0.45, '#c59d4e'], [0.62, '#f0d38a'], [1, '#6a4d1e'],
      ]);
      ctx.fill();
    }
    // panel seams & vents
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-42, -36); ctx.lineTo(42, -36); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-42, -72); ctx.lineTo(42, -72); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,200,0.12)';
    ctx.beginPath(); ctx.moveTo(-42, -35); ctx.lineTo(42, -35); ctx.stroke();
    for (let i = 0; i < 3; i++) {
      rr(ctx, -18 + i * 12, -32 + 0, 6, 26, 2.6);
      ctx.fillStyle = 'rgba(4,4,8,0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,170,150,0.14)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    // rivets
    for (const [rx, ry] of [[-46, -84], [46, -84], [-49, -16], [49, -16], [-30, -90], [30, -90], [-30, 2], [30, 2]]) {
      ctx.fillStyle = rad(ctx, rx - 0.7, ry - 0.7, 0, 3.4, [[0, '#fff0c8'], [0.4, '#b08a3e'], [1, '#3a2a10']]);
      ctx.beginPath(); ctx.arc(rx, ry, 3, 0, TAU); ctx.fill();
    }

    /* --- 3. plasma charge window (vertical glass strip) --- */
    rr(ctx, -5.5, -88, 11, 52, 4.5);
    ctx.fillStyle = 'rgba(5,9,14,0.92)';
    ctx.fill();
    ctx.strokeStyle = '#b99447';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    const chH = Math.max(2, 48 * clamp(0.06 + gauge * 0.94 + shot * 0.5 + energy * 0.12, 0, 1));
    ctx.save();
    rr(ctx, -4, -88, 8, 52, 3.5);
    ctx.clip();
    ctx.fillStyle = lin(ctx, 0, -36, 0, -88, [
      [0, rgb(glowCol, 0.95)], [0.5, rgb(mixc(glowCol, [255, 255, 255], 0.45), 0.95)], [1, 'rgba(255,255,255,0.95)'],
    ]);
    ctx.fillRect(-4, -36 - chH, 8, chH + 2);
    ctx.restore();

    /* --- 4. analog needle gauge (back plate dial) --- */
    const gx0 = 0, gy0 = -60, gr0 = 13.5;
    ctx.beginPath(); ctx.arc(gx0, gy0, gr0, 0, TAU);
    ctx.fillStyle = rad(ctx, gx0 - 3, gy0 - 4, 2, gr0 + 2, [[0, '#f2e2b6'], [0.7, '#cbb583'], [1, '#7c6636']]);
    ctx.fill();
    ctx.strokeStyle = '#d8b35e';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    // dial ticks
    ctx.strokeStyle = 'rgba(40,26,10,0.8)';
    ctx.lineWidth = 0.9;
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * (0.82 + i * 0.17);
      const r1 = gr0 - 2.2, r2 = gr0 - (i % 2 === 0 ? 5 : 3.6);
      ctx.beginPath();
      ctx.moveTo(gx0 + Math.cos(a) * r1, gy0 + Math.sin(a) * r1);
      ctx.lineTo(gx0 + Math.cos(a) * r2, gy0 + Math.sin(a) * r2);
      ctx.stroke();
    }
    // red danger arc
    ctx.strokeStyle = 'rgba(190,40,40,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(gx0, gy0, gr0 - 1.8, Math.PI * 1.72, Math.PI * 1.95);
    ctx.stroke();
    // needle
    const needleV = clamp(0.10 + near * 0.48 + gauge * 0.42 + (st.locked ? 0.12 : 0) + shot * 0.3 + Math.sin(t * 37) * 0.03 * (0.4 + near), 0, 1);
    const nAng = Math.PI * (0.82 + needleV * 0.68);
    ctx.strokeStyle = '#7a1414';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(gx0, gy0);
    ctx.lineTo(gx0 + Math.cos(nAng) * (gr0 - 3.2), gy0 + Math.sin(nAng) * (gr0 - 3.2));
    ctx.stroke();
    ctx.fillStyle = '#3a2a12';
    ctx.beginPath(); ctx.arc(gx0, gy0, 1.8, 0, TAU); ctx.fill();
    // glass glint
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(gx0, gy0, gr0 - 3.4, Math.PI * 1.05, Math.PI * 1.32); ctx.stroke();

    /* --- 5. LEDs --- */
    const leds = [
      { x: -30, y: -52, on: near > 0.18, col: [255, 190, 90], a: 0.5 + 0.5 * pulse },
      { x: 30, y: -52, on: !!st.locked, col: [120, 246, 255], a: 0.65 + 0.35 * Math.sin(t * 12) },
      { x: -30, y: -64, on: gauge > 0.02 || st.suction, col: [180, 130, 255], a: 0.5 + 0.5 * Math.sin(t * 22) },
    ];
    for (const l of leds) {
      ctx.fillStyle = l.on ? rgb(l.col, 0.95) : 'rgba(40,36,32,0.9)';
      ctx.beginPath(); ctx.arc(l.x, l.y, 2.6, 0, TAU); ctx.fill();
      if (l.on) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = rad(ctx, l.x, l.y, 0, 9, [[0, rgb(l.col, 0.55 * l.a)], [1, rgb(l.col, 0)]]);
        ctx.beginPath(); ctx.arc(l.x, l.y, 9, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }

    /* --- 6. top housing rail (brass) --- */
    ctx.beginPath();
    ctx.moveTo(-42, -94);
    ctx.lineTo(-34, -120);
    ctx.lineTo(34, -120);
    ctx.lineTo(42, -94);
    ctx.closePath();
    ctx.fillStyle = lin(ctx, 0, -120, 0, -94, [[0, '#e6c47a'], [0.35, '#b48d44'], [0.75, '#7c5c22'], [1, '#4d3712']]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,12,4,0.7)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(30,18,4,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-39, -102); ctx.lineTo(39, -102); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-37, -110); ctx.lineTo(37, -110); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,246,214,0.35)';
    ctx.beginPath(); ctx.moveTo(-39, -101); ctx.lineTo(39, -101); ctx.stroke();

    /* --- 7. small analog spectral scope (top centre) --- */
    rr(ctx, -15, -141, 30, 28, 7);
    ctx.fillStyle = lin(ctx, -15, 0, 15, 0, [[0, '#4a3614'], [0.4, '#cba253'], [0.6, '#f2d992'], [1, '#5a4218']]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16,10,4,0.75)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // objective lens facing the player
    ctx.beginPath(); ctx.ellipse(0, -135, 11.5, 4.3, 0, 0, TAU);
    ctx.fillStyle = rad(ctx, 0, -135, 0, 12, [[0, '#d9fbff'], [0.4, '#3da8bd'], [0.85, '#0c2c3a'], [1, '#071018']]);
    ctx.fill();
    ctx.strokeStyle = '#e9c87e';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.ellipse(-4, -136, 2.6, 1.1, -0.3, 0, TAU); ctx.fill();
    // eyepiece ring
    ctx.strokeStyle = 'rgba(240,210,140,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(0, -117, 12.5, 3.6, 0, 0, TAU); ctx.stroke();

    /* --- 8. twin brass nozzles + copper coils --- */
    for (const sgn of [-1, 1]) {
      const bx = sgn * 23;
      // coil windings (4 copper bands, slightly flared)
      for (let i = 0; i < 4; i++) {
        const yy = -122 - i * 4.0;
        const hw = 15.5 - i * 0.85;
        rr(ctx, bx - hw, yy - 3.6, hw * 2, 3.8, 1.8);
        ctx.fillStyle = lin(ctx, bx - hw, 0, bx + hw, 0, [
          [0, '#4b270f'], [0.3, '#c06a28'], [0.5, '#ffab5a'], [0.72, '#a8521c'], [1, '#3c1e0a'],
        ]);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,8,2,0.6)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
        // glowing seam between windings
        if (glowA > 0.05) {
          ctx.strokeStyle = rgb(glowCol, Math.min(1, glowA * 0.75).toFixed(3));
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(bx - hw + 1.5, yy + 0.2);
          ctx.lineTo(bx + hw - 1.5, yy + 0.2);
          ctx.stroke();
        }
      }
      // barrel
      ctx.beginPath();
      ctx.moveTo(bx - 11.5, -138);
      ctx.lineTo(bx - 10, -150);
      ctx.lineTo(bx + 10, -150);
      ctx.lineTo(bx + 11.5, -138);
      ctx.closePath();
      ctx.fillStyle = lin(ctx, bx - 11.5, 0, bx + 11.5, 0, [
        [0, '#3e2c10'], [0.28, '#9d7a34'], [0.5, '#ecd28c'], [0.75, '#8c6a2a'], [1, '#38240c'],
      ]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(14,8,2,0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // muzzle ring
      ctx.beginPath(); ctx.ellipse(bx, -150, 10.6, 4.3, 0, 0, TAU);
      ctx.fillStyle = lin(ctx, bx - 10, 0, bx + 10, 0, [[0, '#6a4c1a'], [0.45, '#f4dc98'], [1, '#5c4014']]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(16,10,4,0.8)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.beginPath(); ctx.ellipse(bx, -150, 7.6, 2.9, 0, 0, TAU);
      ctx.fillStyle = '#06070c';
      ctx.fill();
      // inner glow when charging / near
      if (glowA > 0.06) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = rad(ctx, bx, -150, 0, 12, [
          [0, rgb(mixc(glowCol, [255, 255, 255], 0.5), Math.min(1, glowA))],
          [0.5, rgb(glowCol, Math.min(1, glowA * 0.55))],
          [1, rgb(glowCol, 0)],
        ]);
        ctx.beginPath(); ctx.ellipse(bx, -150, 12, 7, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }

    /* --- 9. glowing glass vacuum tubes (left & right shoulders) --- */
    for (const sgn of [-1, 1]) {
      const tx = sgn * 43, ty = -100, tilt = sgn * 0.20;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(tilt);
      // glass envelope
      rr(ctx, -7.5, -17, 15, 34, 7.5);
      ctx.fillStyle = 'rgba(176,214,210,0.22)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(226,244,240,0.55)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      // filament glow
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const ga = clamp(glowA * (0.75 + 0.25 * Math.sin(t * 9 + sgn)), 0, 1.3);
      ctx.fillStyle = rad(ctx, 0, 0, 0, 16, [
        [0, rgb(mixc(glowCol, [255, 255, 255], 0.35), Math.min(1, ga))],
        [0.45, rgb(glowCol, Math.min(1, ga * 0.6))],
        [1, rgb(glowCol, 0)],
      ]);
      ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgb(mixc(glowCol, [255, 255, 255], 0.5), Math.min(1, 0.55 + ga * 0.5));
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-2.2, -8); ctx.lineTo(2.2, -3); ctx.lineTo(-2.2, 2); ctx.lineTo(2.2, 8);
      ctx.stroke();
      ctx.restore();
      // specular streak on glass
      ctx.strokeStyle = 'rgba(255,255,255,0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-4.6, -12); ctx.lineTo(-4.6, 8); ctx.stroke();
      // brass caps
      rr(ctx, -8.5, -20, 17, 5, 2); ctx.fillStyle = lin(ctx, -8, 0, 8, 0, [[0, '#5a4218'], [0.5, '#e6c67c'], [1, '#5a4218']]); ctx.fill();
      rr(ctx, -8.5, 12, 17, 5, 2); ctx.fillStyle = lin(ctx, -8, 0, 8, 0, [[0, '#4a3614'], [0.5, '#c8a052'], [1, '#4a3614']]); ctx.fill();
      ctx.restore();
    }

    /* --- 10. room light reflecting on the metal --- */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = rad(ctx, -46, -74, 0, 44, [[0, rgb(light, 0.26)], [1, rgb(light, 0)]]);
    ctx.beginPath(); ctx.arc(-46, -74, 44, 0, TAU); ctx.fill();
    ctx.fillStyle = rad(ctx, 44, -30, 0, 40, [[0, rgb(light, 0.16)], [1, rgb(light, 0)]]);
    ctx.beginPath(); ctx.arc(44, -30, 40, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgb(light, 0.34);
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-41, -92); ctx.lineTo(-34.5, -118); ctx.lineTo(34.5, -118); ctx.lineTo(41, -92); ctx.stroke();
    ctx.restore();

    /* --- 11. nozzle bloom + firing recoil glow --- */
    if (glowA > 0.08) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const bloom = 26 + 26 * clamp(gauge + (st.suction ? 0.6 : 0) + shot, 0, 1.4);
      for (const sgn of [-1, 1]) {
        ctx.fillStyle = rad(ctx, sgn * 23, -150, 0, bloom, [
          [0, rgb(glowCol, Math.min(1, glowA * 0.5))],
          [0.5, rgb(glowCol, Math.min(1, glowA * 0.18))],
          [1, rgb(glowCol, 0)],
        ]);
        ctx.beginPath(); ctx.arc(sgn * 23, -150, bloom, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  /* ------------------- capture muzzle flash & shock -------------------- */
  drawCaptureBurst(ctx, W, H, pose, st) {
    const k = clamp(st.shotFlash, 0, 1);
    const mx = pose.muzzle ? pose.muzzle.x : pose.x;
    const my = pose.muzzle ? pose.muzzle.y : pose.y - 150 * pose.scale;
    const R = Math.min(W, H) * (0.10 + 0.42 * (1 - k));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = rad(ctx, mx, my, 0, R, [
      [0, `rgba(255,255,255,${(0.9 * k).toFixed(3)})`],
      [0.25, `rgba(150,248,255,${(0.7 * k).toFixed(3)})`],
      [0.6, `rgba(150,120,255,${(0.3 * k).toFixed(3)})`],
      [1, 'rgba(120,90,255,0)'],
    ]);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(mx, my, R, 0, TAU); ctx.fill();
    // star spikes
    ctx.strokeStyle = `rgba(220,255,255,${(0.85 * k).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    const spikes = 10;
    for (let i = 0; i < spikes; i++) {
      const a = (i / spikes) * TAU + st.t * 3.1;
      const l = R * (0.55 + 0.45 * h32(i * 7 + 3)) * (0.6 + 0.4 * (1 - k));
      ctx.beginPath();
      ctx.moveTo(mx + Math.cos(a) * R * 0.12, my + Math.sin(a) * R * 0.12);
      ctx.lineTo(mx + Math.cos(a) * l, my + Math.sin(a) * l);
      ctx.stroke();
    }
    ctx.restore();
  }
}
