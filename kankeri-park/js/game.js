// KANKERI PARK!! — simulation (players, AI, can physics, vision/lock, anti-camping) + 3D sync
import * as THREE from '../vendor/three.module.min.js?v=3';
import {
  PARK, PRISON, PRISON_SEATS, FREED_SPOTS, BUSH_ZONES, HIDE_SPOTS, ONI_PATROL, ONI_FLUSH,
  TUNE, HIDER_NAMES, KID_LOOKS, ONI_SKINS, computeRules, insideBush, dist, clamp, lerpAngle, angleDiff,
} from './config.js?v=3';
import { createKid, createOni, animateChar } from './characters.js?v=3';
import { createSector, createCanMesh, createRipplePool, createConfettiPool, createCanWarnRing, createGroundRing, createShockwavePool, createSparkPool } from './fx.js?v=3';

const TAU = Math.PI * 2;

export class Game {
  constructor(scene, world, audio) {
    this.scene = scene;
    this.world = world;
    this.audio = audio;
    this.handlers = {};
    this.settings = { role: 'hider', count: 5, oniCount: 1, oniSkin: 'tactical', tod: 'sunset', camera: 'overhead' };
    this.rules = computeRules(this.settings);
    this.phase = 'lobby';
    this.players = [];
    this.hiders = [];
    this.onis = [];
    this.human = null;
    this.time = 0;
    this.timeLeft = 0;
    this.hideTimer = 0;
    this.elapsed = 0;
    this.camp = { t: 0, active: false };
    this.camYaw = 0;
    this.input = { mx: 0, my: 0, sprint: false };
    this.stats = { kicks: 0, captures: 0, rescues: 0, campWarns: 0 };
    this.preview = null;
    this._seatCursor = 0;
    this.aiEnabled = true;
    this.autoplay = false;   // headless simulation: every player is AI-driven (no human)
    this.silent = false;     // headless simulation: no UI events / sound
    this.simTrace = null;
    this.lastWinner = null;

    // can
    this.can = { state: 'home', x: 0, y: 0.16, z: 0, vx: 0, vy: 0, vz: 0, carrier: null, rot: new THREE.Euler(), spinAxis: new THREE.Vector3(1, 0, 0), restT: 0, bounces: 0 };
    this.canMesh = createCanMesh();
    scene.add(this.canMesh);
    this.canRot = new THREE.Quaternion();

    // fx
    this.ripples = createRipplePool(scene, 30);
    this.confetti = createConfettiPool(scene, 104);
    this.shockwaves = createShockwavePool(scene, 8);
    this.sparks = createSparkPool(scene, 72);
    this.warnRing = createCanWarnRing(scene);
    this.ownRing = createGroundRing(scene, 0xff5566, 0.5, 0.64);
    this.canArrowRing = createGroundRing(scene, 0xffd23f, 1.0, 1.35);
    this.canArrowRing.position.set(0, 0.07, 0);
    this.canArrowRing.visible = false;
    this.sectorPool = {};
    this.endFreeze = 0;
  }

  on(name, fn) { this.handlers[name] = fn; }
  emit(name, data) { if (this.silent) return; const f = this.handlers[name]; if (f) f(data); }

  // ================================================ LOBBY PREVIEW
  buildPreview() {
    this.clearPreview();
    const g = new THREE.Group(); this.scene.add(g);
    const s = this.settings;
    const kids = [];
    const kidDefs = [
      { look: 3, x: 3.1, z: 2.9, ox: 0.9, oz: 1.0, crouch: true },
      { look: 0, x: 4.6, z: 1.5, ox: 0.9, oz: 1.0, crouch: true },
      { look: 4, x: 1.9, z: 3.9, ox: 0.9, oz: 1.0, crouch: false },
      { look: 1, x: 5.0, z: 3.8, ox: 0.9, oz: 1.0, crouch: true },
    ];
    const nKids = clamp(s.count - s.oniCount, 1, 4);
    for (let i = 0; i < nKids; i++) {
      const d = kidDefs[i];
      const k = createKid(KID_LOOKS[d.look % KID_LOOKS.length]);
      k.position.set(d.x, 0, d.z);
      k.rotation.y = Math.atan2(d.ox - d.x, d.oz - d.z);
      g.add(k); kids.push({ root: k, crouch: d.crouch, phase: i * 1.3 });
    }
    const onis = [];
    const oniDefs = [
      { x: 0.9, z: 1.0, tx: 2.7, tz: 6.2 },
      { x: -0.35, z: 2.1, tx: 1.9, tz: 7.2 },
    ];
    for (let i = 0; i < s.oniCount; i++) {
      const d = oniDefs[i];
      const o = createOni(s.oniSkin);
      o.position.set(d.x, 0, d.z);
      o.rotation.y = Math.atan2(d.tx - d.x, d.tz - d.z);
      g.add(o); onis.push(o);
    }
    this.preview = { group: g, kids, onis };
  }

  clearPreview() {
    if (!this.preview) return;
    this.scene.remove(this.preview.group);
    this.preview = null;
  }

  // ================================================ MATCH SETUP
  clearPlayers() {
    for (const p of this.players) {
      if (p.mesh) { this.scene.remove(p.mesh); disposeTree(p.mesh); }
      if (p.sector) this.scene.remove(p.sector.group);
    }
    this.players = []; this.hiders = []; this.onis = []; this.human = null;
  }

  startMatch(partial = {}) {
    this.settings = { ...this.settings, ...partial };
    this.clearPreview();
    this.clearPlayers();
    const s = this.settings;
    this.rules = computeRules(s);
    this.phase = 'hiding';
    this.hideTimer = TUNE.hideTime;
    this.timeLeft = this.rules.timeLimit;
    this.elapsed = 0;
    this.time = 0;
    this.camp = { t: 0, active: false };
    this.stats = { kicks: 0, captures: 0, rescues: 0, campWarns: 0 };
    this._seatCursor = 0;
    this._rescue = null;
    this.endFreeze = 0;
    this.lastWinner = null;
    this.ripples.clear(); this.confetti.clear(); this.shockwaves.clear(); this.sparks.clear();
    this.resetCan();
    this.camYaw = 0;

    // spot assignment for CPU hiders (spread across landmarks)
    const spotOrder = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15];
    if (this._rng) { for (let q = spotOrder.length - 1; q > 0; q--) { const j = Math.floor(this._rng() * (q + 1)); const tt = spotOrder[q]; spotOrder[q] = spotOrder[j]; spotOrder[j] = tt; } }
    const hiderTotal = s.count - s.oniCount;
    let kidIdx = 0;
    let cpuSpotI = 0;

    // ---- Oni
    for (let i = 0; i < s.oniCount; i++) {
      const isHuman = !this.autoplay && s.role === 'oni' && i === 0;
      const mesh = createOni(s.oniSkin);
      this.scene.add(mesh);
      const p = {
        id: `oni${i}`, team: 'oni', isHuman, name: isHuman ? 'あなた（鬼）' : (i === 0 ? 'ガチ鬼A' : 'ガチ鬼B'), skin: s.oniSkin,
        x: i === 0 ? 0 : -2.6, z: -4.6 - i * 1.6, yaw: 0, vx: 0, vz: 0, speed: 0,
        crouch: false, sprint: false, boost: 0, grace: 0, captured: false, called: false, calledTimer: 0, calledBy: null,
        lock: 0, lockById: null, kickT: 0, searchT: 0, searchCd: 0, concealed: false, inBush: null,
        rippleT: 0, stepT: 0, mesh, sector: null, radius: TUNE.oni.radius, oniIndex: i,
        ai: { mode: 'patrol', wp: 0, pause: 0, scanBase: 0, scanDir: 1, think: 0, stuckT: 0, sideT: 0, sideDir: 1, lockTarget: null, lastSeen: null, lastSeenT: 0, searchT: 0, order: [], target: null, heard: null, sense: null, guardA: null, guarding: false, guardOrder: [] },
      };
      // searchlight sector
      const color = ONI_SKINS[s.oniSkin].glow;
      const sector = createSector(color);
      this.scene.add(sector.group);
      p.sector = sector;
      // v3 patrol order: inspect every hiding place from ~6m (radar search flushes concealed hiders from a fair distance)
      // with a patrol ring post every 4 spots; offset per oni so two Onis cover different spots
      const snoops = this.buildSnoopPoints();
      const order = [];
      for (let k = 0; k < 16; k++) {
        if (k % 4 === 0) order.push(ONI_PATROL[(k / 4 + i * 4) % 8]);
        order.push(snoops[(k + i * 8) % 16]);
      }
      if (this._rng) { const ro = Math.floor(this._rng() * order.length); for (let q = 0; q < ro; q++) order.push(order.shift()); }
      p.ai.order = order;
      // v3 guard route: alternate a guard post on the ring around the can (outside the 6m anti-camp zone) with a flush point out in the park
      const guardOrder = [];
      for (let k = 0; k < 16; k++) {
        if (k % 4 === 0) {
          const ang = (k / 4) * Math.PI / 4 + (i % 2 ? Math.PI / 8 : 0);
          guardOrder.push({ x: Math.sin(ang) * TUNE.ai.guardRing, z: Math.cos(ang) * TUNE.ai.guardRing, guard: true });
        }
        guardOrder.push(snoops[(k + i * 8) % 16]);
      }
      if (this._rng) { const ro = Math.floor(this._rng() * guardOrder.length); for (let q = 0; q < ro; q++) guardOrder.push(guardOrder.shift()); }
      p.ai.guardOrder = guardOrder;
      this.players.push(p); this.onis.push(p);
      if (isHuman) this.human = p;
    }

    // ---- Hiders
    for (let i = 0; i < hiderTotal; i++) {
      const isHuman = !this.autoplay && s.role === 'hider' && i === 0;
      const lookIdx = (kidIdx++ + (s.role === 'hider' ? 1 : 0)) % KID_LOOKS.length;
      const mesh = createKid(KID_LOOKS[lookIdx]);
      this.scene.add(mesh);
      const name = isHuman ? 'あなた' : HIDER_NAMES[(i + (s.role === 'hider' ? 0 : 0) - (s.role === 'hider' ? 1 : 0) + HIDER_NAMES.length) % HIDER_NAMES.length];
      let spot = null;
      if (!isHuman) { spot = HIDE_SPOTS[spotOrder[cpuSpotI % spotOrder.length]]; cpuSpotI++; }
      const p = {
        id: `hider${i}`, team: 'hider', isHuman, name, lookIdx,
        x: 0, z: 0, yaw: Math.PI, vx: 0, vz: 0, speed: 0,
        crouch: false, sprint: false, boost: 0, grace: 0, captured: false, called: false, calledTimer: 0, calledBy: null,
        lock: 0, lockById: null, kickT: 0, concealed: false, inBush: null, seat: null,
        rippleT: 0, stepT: 0, rustleT: 0, mesh, sector: null, radius: TUNE.hider.radius, height: 1.4,
        ai: { spot, fleeSpot: null, mode: 'hide', think: 0, stuckT: 0, sideT: 0, sideDir: 1, cooldown: 0, lastSafe: 0 },
      };
      // spawn
      if (isHuman) { p.x = 0; p.z = 5.3; p.yaw = Math.PI; }
      else {
        const sp = spot;
        const len = Math.hypot(sp.x, sp.z) || 1;
        const r0 = Math.min(5.4, len * 0.75);
        p.x = (sp.x / len) * r0; p.z = (sp.z / len) * r0;
        p.yaw = Math.atan2(sp.x - p.x, sp.z - p.z);
      }
      this.players.push(p); this.hiders.push(p);
      if (isHuman) this.human = p;
    }
    this.camYaw = Math.PI;
    this.emit('start', { settings: s, rules: this.rules });
    return this;
  }

  resetCan() {
    const c = this.can;
    c.state = 'home'; c.x = 0; c.y = 0.16; c.z = 0; c.vx = c.vy = c.vz = 0; c.carrier = null; c.restT = 0; c.bounces = 0; c.kickedBy = null;
    this.canRot.identity();
  }

  stopToLobby() {
    this.phase = 'lobby';
    this.clearPlayers();
    this.resetCan();
    this.ripples.clear(); this.confetti.clear(); this.shockwaves.clear(); this.sparks.clear();
    this.warnRing.set(false, 0);
    this.ownRing.visible = false;
    this.buildPreview();
  }

  // v3: "snoop" points — a fair 5.8m stand-off spot with clear sight of each hiding place (used by the CPU Oni patrol)
  buildSnoopPoints() {
    if (this._snoops) return this._snoops;
    const out = [];
    const D = TUNE.ai.snoopDist || 5.8;
    for (const s of HIDE_SPOTS) {
      let bx = s.x, bz = s.z;
      const base = Math.atan2(-s.x, -s.z); // toward the park center
      for (const off of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.5, -1.5, 1.8, -1.8, 2.2, -2.2, 2.6, -2.6]) {
        const a = base + off;
        let px = s.x + Math.sin(a) * D, pz = s.z + Math.cos(a) * D;
        if (Math.abs(px) > PARK.halfW - 0.8 || Math.abs(pz) > PARK.halfD - 0.8) continue;
        const r = this.resolveCircle(px, pz, 0.5); px = r.x; pz = r.z;
        const dd = Math.hypot(px - s.x, pz - s.z);
        if (dd < 4.0 || dd > D + 1.8) continue;
        if (this.rayBlocked(px, pz, s.x, s.z)) continue;
        bx = px; bz = pz; break;
      }
      out.push({ x: bx, z: bz, sx: s.x, sz: s.z, spot: s.id });
    }
    this._snoops = out;
    return out;
  }

  // ================================================ PHYSICS HELPERS
  // resolve a circle against the world; returns total push magnitude
  resolveCircle(px, pz, r) {
    let pushed = 0;
    const cols = this.world.colliders;
    for (let pass = 0; pass < 3; pass++) {
      let any = false;
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (c.kind === 'box') {
          const cx = clamp(px, c.x1, c.x2), cz = clamp(pz, c.z1, c.z2);
          let dx = px - cx, dz = pz - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 < r * r) {
            if (d2 > 1e-9) {
              const d = Math.sqrt(d2), push = r - d;
              px += (dx / d) * push; pz += (dz / d) * push; pushed += push;
            } else {
              // center inside box: push to nearest face
              const dl = px - c.x1, dr = c.x2 - px, dn = pz - c.z1, df = c.z2 - pz;
              const m = Math.min(dl, dr, dn, df);
              if (m === dl) px = c.x1 - r; else if (m === dr) px = c.x2 + r; else if (m === dn) pz = c.z1 - r; else pz = c.z2 + r;
              pushed += m + r;
            }
            any = true;
          }
        } else {
          let dx = px - c.x, dz = pz - c.z;
          const rr = r + c.r, d2 = dx * dx + dz * dz;
          if (d2 < rr * rr) {
            let d = Math.sqrt(d2);
            if (d < 1e-6) { dx = 1; dz = 0; d = 1; }
            const push = rr - d;
            px += (dx / d) * push; pz += (dz / d) * push; pushed += push; any = true;
          }
        }
      }
      const lx = PARK.halfW - r, lz = PARK.halfD - r;
      if (px < -lx) { pushed += -lx - px; px = -lx; any = true; } else if (px > lx) { pushed += px - lx; px = lx; any = true; }
      if (pz < -lz) { pushed += -lz - pz; pz = -lz; any = true; } else if (pz > lz) { pushed += pz - lz; pz = lz; any = true; }
      if (!any) break;
    }
    return { x: px, z: pz, pushed };
  }

  // 2D segment vs sight-blocking colliders
  rayBlocked(sx, sz, tx, tz) {
    const dx = tx - sx, dz = tz - sz;
    const len2 = dx * dx + dz * dz;
    if (len2 < 1e-6) return false;
    const cols = this.world.colliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (!c.sight) continue;
      if (c.kind === 'box') {
        // slab test
        let tmin = 0, tmax = 1;
        if (Math.abs(dx) < 1e-9) { if (sx < c.x1 || sx > c.x2) continue; }
        else {
          let t1 = (c.x1 - sx) / dx, t2 = (c.x2 - sx) / dx;
          if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
          tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
          if (tmin > tmax) continue;
        }
        if (Math.abs(dz) < 1e-9) { if (sz < c.z1 || sz > c.z2) continue; }
        else {
          let t1 = (c.z1 - sz) / dz, t2 = (c.z2 - sz) / dz;
          if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
          tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
          if (tmin > tmax) continue;
        }
        if (tmax >= 0.02 && tmin <= 0.985) return true;
      } else {
        const t = clamp(((c.x - sx) * dx + (c.z - sz) * dz) / len2, 0, 1);
        const qx = sx + dx * t, qz = sz + dz * t;
        const ddx = c.x - qx, ddz = c.z - qz;
        if (ddx * ddx + ddz * ddz < c.r * c.r) return true;
      }
    }
    return false;
  }

  // ================================================ INPUT ACTIONS
  pressAction() {
    if (this.phase !== 'hunt' || !this.human) return false;
    const h = this.human;
    if (h.team === 'hider') {
      if (h.captured) return false;
      const a = this.peerCheck = { hider: h, can: this.can, distToCan: dist(h.x, h.z, this.can.x, this.can.z) };
      if (this.can.state === 'home' && dist(h.x, h.z, 0, 0) <= TUNE.kick.dist) { this.kickCan(h); return true; }
      return false;
    }
    // Oni
    const c = this.can;
    if (c.state === 'loose' && dist(h.x, h.z, c.x, c.z) <= TUNE.can.pickupDist + 0.4) { this.pickUpCan(h); return true; }
    if (c.state === 'carried' && c.carrier === h.id) {
      if (dist(h.x, h.z, 0, 0) <= 4.4) { this.returnCan(); return true; }
      return false;
    }
    if (c.state === 'home') {
      const tgt = this.secureTargetFor(h);
      if (tgt) { this.secure(h, tgt); return true; }
    }
    return false;
  }

  pressCrouch() {
    if (this.phase !== 'hunt' && this.phase !== 'hiding') return;
    const h = this.human;
    if (h && h.team === 'hider' && !h.captured) h.crouch = !h.crouch;
  }

  pressSearch() {
    if (this.phase !== 'hunt') return;
    const h = this.human;
    if (h && h.team === 'oni' && h.searchCd <= 0) { this.startSearch(h); }
  }

  // sound ripples are rendered only within earshot of the human player (fairness: same radius as the sound)
  soundRipple(x, z, opts) {
    if (this.phase !== 'hunt') return;
    const h = this.human;
    if (!h) return;
    if (dist(h.x, h.z, x, z) > TUNE.rippleRadius) return;
    this.ripples.spawn(x, z, opts);
  }

  startSearch(oni) {
    oni.searchT = TUNE.vision.searchDur; oni.searchCd = TUNE.vision.searchCd;
    this.audio.radar();
    this.soundRipple(oni.x, oni.z, { r0: 0.4, r1: 7.0, dur: 0.8, color: ONI_SKINS[oni.skin].glow, opacity: 0.38 });
    this.emit('search', { oni });
  }

  // returns called hider that `oni` can secure right now (human Oni uses this for button state)
  secureTargetFor(oni, forAI = false) {
    if (this.can.state !== 'home' || this.phase !== 'hunt') return null;
    let best = null, bd = 1e9;
    const maxR = forAI ? TUNE.call.cpuSecureR : TUNE.call.secureR;
    for (const p of this.hiders) {
      if (!p.called || p.captured) continue;
      if (p.grace > 0) continue;
      if (forAI && p.calledTimer > TUNE.call.dur - TUNE.call.cpuReact) continue;
      const d = dist(oni.x, oni.z, p.x, p.z);
      if (d > maxR) continue;
      if (p.concealed && d > TUNE.vision.concealSenseR) continue;
      if (this.rayBlocked(oni.x, oni.z, p.x, p.z)) continue;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  // ================================================ ACTIONS
  kickCan(hider) {
    const c = this.can;
    if (c.state !== 'home') return;
    let dx = Math.sin(hider.yaw), dz = Math.cos(hider.yaw);
    // slight assist toward away-from-player-to-can direction if player is very close to can center
    const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
    c.state = 'loose';
    c.x += dx * 0.3; c.z += dz * 0.3; c.y = 0.3;
    c.vx = dx * TUNE.can.kickSpeed; c.vz = dz * TUNE.can.kickSpeed; c.vy = TUNE.can.kickUp;
    c.restT = 0; c.bounces = 0; c.kickedBy = hider.id; c.carrier = null;
    hider.kickT = 0.34;
    this.stats.kicks++;
    this.audio.kick();
    this.soundRipple(0, 0, { r0: 0.3, r1: 2.8, dur: 0.65, color: 0xfff2b0, opacity: 0.7 });
    this.shockwaves.spawn(0, 0, { r1: 3.6, dur: 0.52, color: 0xffe27a, opacity: 0.95 });
    this.sparks.burst(0, 0.45, 0, 20, { power: 5.4, up: 4.6, color: 0xffd35a });
    this.confetti.burst(0, 0.7, 0, 12, 4.2);
    // free everyone!
    let freed = 0;
    for (const p of this.hiders) {
      if (p.captured) {
        p.captured = false; p.called = false; p.lock = 0; p.lockById = null; p.seat = null; p.calledAt = null; p.calledDist = null;
        const spot = FREED_SPOTS[freed % FREED_SPOTS.length];
        p.x = spot.x; p.z = spot.z; p.vx = 0; p.vz = 0;
        p.yaw = Math.atan2(-p.x, -p.z);
        p.grace = TUNE.kick.grace; p.boost = this.rules.boostTime;
        p.crouch = false;
        this.confetti.burst(p.x, 1.0, p.z, 16, 4.0);
        this.shockwaves.spawn(p.x, p.z, { r1: 2.2, dur: 0.5, color: 0x9be36b, opacity: 0.85 });
        this.soundRipple(p.x, p.z, { r0: 0.3, r1: 2.2, dur: 0.6, color: 0x9be36b, opacity: 0.75 });
        freed++;
      } else if (p.called) {
        p.called = false; p.lock = 0; p.lockById = null;
      }
    }
    // every free hider gets the dash boost window after the can is kicked
    for (const p of this.hiders) {
      if (!p.captured) p.boost = Math.max(p.boost, this.rules.boostTime);
    }
    if (freed > 0) {
      this.stats.rescues += freed;
      this.audio.freed();
      this.confetti.burst(-5.6, 1.3, 0, 38, 5.4);
      this.shockwaves.spawn(-5.6, 0, { r1: 4.0, dur: 0.62, color: 0xfff2a8, opacity: 0.9 });
    } else {
      this.soundRipple(0, 0, { r0: 0.5, r1: 2.6, dur: 0.75, color: 0x9be36b, opacity: 0.6 });
    }
    this.emit('kick', { hider, freed });
  }

  pickUpCan(oni) {
    const c = this.can;
    if (c.state !== 'loose') return;
    if (dist(oni.x, oni.z, c.x, c.z) > TUNE.can.pickupDist + 0.5) return;
    c.state = 'carried'; c.carrier = oni.id; c.vx = c.vy = c.vz = 0;
    this.audio.canBounce(0.35);
    this.emit('pickup', { oni });
  }

  returnCan() {
    const c = this.can;
    if (c.state !== 'carried') return;
    c.state = 'home'; c.x = 0; c.y = 0.16; c.z = 0; c.vx = c.vy = c.vz = 0; c.carrier = null; c.restT = 0; c.bounces = 0;
    this.canRot.identity();
    this.audio.canReturn();
    this.soundRipple(0, 0, { r0: 0.4, r1: 2.8, dur: 0.8, color: 0x4fe9ff, opacity: 0.5 });
    this.shockwaves.spawn(0, 0, { r1: 3.0, dur: 0.55, color: 0x4fe9ff, opacity: 0.85 });
    this.emit('returned', {});
  }

  callHider(oni, hider) {
    hider.called = true; hider.calledTimer = TUNE.call.dur; hider.calledBy = oni.id; hider.lock = 0; hider.lockById = null;
    hider.calledAt = this.elapsed; hider.calledDist = dist(oni.x, oni.z, hider.x, hider.z);
    // v3: a hider reacts the instant they are spotted — jumps up from the bush and bolts (no crouch-stumble reaction delay)
    hider.crouch = false; if (hider.ai) hider.ai.think = 0;
    const _T = this.simTrace; if (_T) { _T.calls++; _T.callDist.push(hider.calledDist); _T.callT.push(this.elapsed); const md = hider.ai ? (hider.ai.mode || '?') : 'human'; _T.callModes[md] = (_T.callModes[md] || 0) + 1; if (_T.records) { hider._rec = { d0: +hider.calledDist.toFixed(2), t: +this.elapsed.toFixed(1), id: hider.id, mode: md, outcome: 'open' }; _T.records.push(hider._rec); } }
    this.audio.called();
    this.emit('called', { oni, hider });
  }

  secure(oni, hider) {
    if (hider.captured || !hider.called || this.can.state !== 'home' || this.phase !== 'hunt') return false;
    hider.captured = true; hider.called = false; hider.lock = 0; hider.lockById = null; hider.boost = 0; hider.grace = 0; hider.crouch = false;
    { const _T = this.simTrace; if (_T) { _T.captures++; _T.capDelay.push(hider.calledAt != null ? this.elapsed - hider.calledAt : null); if (hider._rec && hider._rec.outcome === 'open') { hider._rec.outcome = 'captured'; hider._rec.dt = +(this.elapsed - (hider.calledAt || 0)).toFixed(2); hider._rec.dEnd = +dist(oni.x, oni.z, hider.x, hider.z).toFixed(2); } } }
    const seat = PRISON_SEATS[Math.min(this._seatCursor, PRISON_SEATS.length - 1)];
    this._seatCursor++;
    hider.seat = seat;
    hider.x = seat.x; hider.z = seat.z; hider.vx = 0; hider.vz = 0; hider.yaw = Math.PI / 2; // face east toward the can
    this.stats.captures++;
    this.audio.stamp(oni.skin);
    this.confetti.burst(seat.x, 1.0, seat.z, 12, 3.4);
    this.shockwaves.spawn(seat.x, seat.z, { r1: 2.8, dur: 0.55, color: ONI_SKINS[oni.skin].glow, opacity: 0.95 });
    this.sparks.burst(seat.x, 1.1, seat.z, 16, { power: 4.4, up: 4.2, color: ONI_SKINS[oni.skin].glow });
    this.soundRipple(seat.x, seat.z, { r0: 0.4, r1: 2.4, dur: 0.7, color: ONI_SKINS[oni.skin].glow, opacity: 0.65 });
    this.emit('capture', { oni, hider });
    // win check
    if (this.hiders.every(p => p.captured)) {
      this.endMatch('oni');
    }
    return true;
  }

  endMatch(winner) {
    if (this.phase === 'over') return;
    this.phase = 'over';
    this.lastWinner = winner;
    const alive = this.hiders.filter(p => !p.captured).length;
    this.audio.whistle(false);
    this.emit('end', { winner, alive, stats: { ...this.stats }, timeLeft: Math.max(0, this.timeLeft) });
    if (winner === 'hiders') {
      this.confetti.burst(0, 1.5, 0, 30, 5.2);
      setTimeout(() => { if (this.phase === 'over') this.audio.fanfare(true); }, 350);
    } else {
      setTimeout(() => { if (this.phase === 'over') this.audio.fanfare(false); }, 350);
    }
  }

  // ================================================ MAIN UPDATE (simulation)
  update(dt) {
    if (this.phase !== 'hiding' && this.phase !== 'hunt') return;
    this.time += dt;

    if (this.phase === 'hiding') {
      this.hideTimer -= dt;
      if (this.hideTimer <= 0) {
        this.phase = 'hunt';
        this.audio.whistle(true);
        this.emit('huntStart', {});
      }
    } else {
      this.timeLeft -= dt;
      this.elapsed += dt;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.endMatch('hiders');
        return;
      }
    }

    // --- AI decisions
    for (const p of this.players) {
      if (p.captured) continue;
      if (p.isHuman && !this.autoplay) this.updateHumanControl(p);
      else if (!this.aiEnabled) { p.aiMove = null; }
      else if (p.team === 'hider') this.aiHider(p, dt);
      else this.aiOni(p, dt);
    }

    // --- movement & timers
    for (const p of this.players) {
      if (p.captured) { p.vx = 0; p.vz = 0; p.speed = 0; continue; }
      this.movePlayer(p, dt);
    }
    // soft separation
    for (let i = 0; i < this.players.length; i++) {
      const a = this.players[i]; if (a.captured) continue;
      for (let j = i + 1; j < this.players.length; j++) {
        const b = this.players[j]; if (b.captured) continue;
        const dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz);
        const minD = a.radius + b.radius + 0.08;
        if (d > 1e-4 && d < minD) {
          const push = (minD - d) * 0.5;
          const nx = dx / d, nz = dz / d;
          const ra = this.resolveCircle(a.x - nx * push, a.z - nz * push, a.radius);
          a.x = ra.x; a.z = ra.z;
          const rb = this.resolveCircle(b.x + nx * push, b.z + nz * push, b.radius);
          b.x = rb.x; b.z = rb.z;
        }
      }
    }

    // --- timers on players
    for (const p of this.players) {
      if (p.kickT > 0) p.kickT -= dt;
      if (p.searchT > 0) p.searchT -= dt;
      if (p.searchCd > 0) p.searchCd -= dt;
      if (p.boost > 0) p.boost = Math.max(0, p.boost - dt);
      if (p.grace > 0) p.grace = Math.max(0, p.grace - dt);
      if (p.called) {
        p.calledTimer -= dt;
        if (p.calledTimer <= 0) {
          p.called = false; p.lock = 0; p.lockById = null;
          { const _T = this.simTrace; if (_T) { _T.escapes++; _T.escDelay.push(p.calledAt != null ? this.elapsed - p.calledAt : null); if (p._rec && p._rec.outcome === 'open') { p._rec.outcome = 'escaped'; p._rec.dt = +(this.elapsed - (p.calledAt || 0)).toFixed(2); let nd = 99; for (const o of this.onis) nd = Math.min(nd, dist(o.x, o.z, p.x, p.z)); p._rec.dEnd = +nd.toFixed(2); p._rec.escX = +p.x.toFixed(1); p._rec.escZ = +p.z.toFixed(1); } } }
          this.emit('lost', { hider: p });
        }
      }
      p.inBush = insideBush(p.x, p.z);
      p.concealed = p.team === 'hider' && !p.captured && p.crouch && !!p.inBush;
      // visual sound ripples (sprint) & bush rustle
      if (p.team === 'hider' && !p.captured) {
        if (p.speed > 4.6) {
          p.rippleT -= dt;
          if (p.rippleT <= 0) {
            p.rippleT = 0.42;
            this.soundRipple(p.x, p.z, { r0: 0.3, r1: 1.9, dur: 0.7, color: 0xffffff, opacity: 0.5 });
          }
        } else p.rippleT = 0;
        if (p.inBush && p.speed > 0.35) {
          p.rustleT -= dt;
          if (p.rustleT <= 0) {
            p.rustleT = 0.5;
            this.soundRipple(p.x, p.z, { r0: 0.25, r1: 1.35, dur: 0.6, color: 0xb6f08a, opacity: 0.85 });
            if (this.phase === 'hunt') this.audio.rustle();
          }
        } else p.rustleT = 0;
      }
    }

    // --- can physics
    this.updateCan(dt);

    // --- vision & locks (only during hunt)
    this.updateVision(dt);

    // --- v3: sprint footsteps are heard by the Oni
    this.updateHearing(dt);

    // --- anti-camping
    this.updateCamp(dt);

    // --- sounds tied to human proximity
    this.updateTensionAudio(dt);
  }

  updateHumanControl(p) {
    const inp = this.input;
    let mx = inp.mx, my = inp.my;
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }
    if (p.team === 'oni' && this.phase === 'hiding') { p.aiMove = null; return; }
    if (mag < 0.12) { p.aiMove = null; return; }
    // camera-relative: forward F = (sin a, cos a); right R = (-cos a, sin a)
    const a = this.camYaw;
    const fx = Math.sin(a), fz = Math.cos(a);
    const rx = -Math.cos(a), rz = Math.sin(a);
    let dx = fx * (-my) + rx * mx;
    let dz = fz * (-my) + rz * mx;
    const dl = Math.hypot(dx, dz) || 1;
    p.aiMove = { dx: dx / dl, dz: dz / dl, mag: Math.min(1, mag), sprint: !!inp.sprint };
    p.desiredSprint = !!inp.sprint && mag > 0.5;
  }

  movePlayer(p, dt) {
    const mv = p.aiMove;
    let dirX = 0, dirZ = 0, sprint = false, moving = false;
    if (mv && (mv.dx || mv.dz)) {
      dirX = mv.dx; dirZ = mv.dz; sprint = !!mv.sprint; moving = true;
    }
    let maxSp;
    if (p.team === 'hider') {
      if (p.crouch) maxSp = TUNE.hider.crouch;
      else if (p.boost > 0) maxSp = TUNE.hider.sprint * TUNE.hider.boostMul;
      else maxSp = sprint ? TUNE.hider.sprint : TUNE.hider.walk;
      if (p.called) maxSp *= TUNE.call.calledSlow;
    } else {
      maxSp = (sprint ? TUNE.oni.sprint : TUNE.oni.walk) * this.rules.oniSpeedMul;
      if (p.searchT > 0) maxSp *= 0.72;
      if (p.calledAction) maxSp *= 0.9;
    }
    const tvx = moving ? dirX * maxSp : 0, tvz = moving ? dirZ * maxSp : 0;
    const k = Math.min(1, dt * (p.isHuman ? 13 : 9));
    p.vx += (tvx - p.vx) * k; p.vz += (tvz - p.vz) * k;
    const stepX = p.vx * dt, stepZ = p.vz * dt;
    const ox = p.x, oz = p.z;
    // substeps for high speed
    const steps = (Math.hypot(stepX, stepZ) > p.radius * 0.7) ? 2 : 1;
    for (let s = 0; s < steps; s++) {
      let nx = p.x + stepX / steps, nz = p.z + stepZ / steps;
      if (!p.ghost) {
        const r = this.resolveCircle(nx, nz, p.radius);
        nx = r.x; nz = r.z;
      }
      p.x = nx; p.z = nz;
    }
    const actual = Math.hypot(p.x - ox, p.z - oz);
    const intended = Math.hypot(stepX, stepZ);
    p.moveActual = actual; p.moveIntended = intended;
    p.speed = dt > 0 ? actual / dt : 0;
    p.sprinting = sprint && p.speed > 4.4;
    // AI stuck detection
    if (!p.isHuman && intended > 0.01) {
      if (actual < intended * 0.4) p.ai.stuckT += dt; else p.ai.stuckT = Math.max(0, p.ai.stuckT - dt * 1.5);
      if (p.ai.stuckT > 0.3 && p.ai.sideT <= 0) {
        p.ai.sideT = 0.7; p.ai.stuckT = 0;
        p.ai.sideDir = (p.ai.sideDir || 1) * -1;
      }
    }
    if (p.ai.sideT > 0) p.ai.sideT -= dt;
    // facing follows the intended movement direction (not collision push-outs, which would spin a standing player)
    if (moving && intended > 0.005 && actual > intended * 0.12) {
      const targetYaw = Math.atan2(dirX, dirZ);
      const rate = p.team === 'oni' ? 9 : 14;
      p.yaw = lerpAngle(p.yaw, targetYaw, Math.min(1, dt * rate));
    }
    // footsteps
    if (p.team === 'hider' && !p.crouch && p.speed > 1.2) {
      p.stepT -= dt;
      if (p.stepT <= 0) {
        p.stepT = p.speed > 4.4 ? 0.24 : 0.36;
        if (p.isHuman) this.audio.step(p.speed > 4.4);
      }
    }
    // crouch toggle movement feedback
    if (p.team === 'oni' && p.isHuman && p.aiMove && p.aiMove.sprint && p.speed > 4.2) {
      p.stepT -= dt; if (p.stepT <= 0) { p.stepT = 0.3; this.audio.step(true); }
    }
  }

  // ================================================ CAN
  updateCan(dt) {
    const c = this.can;
    if (c.state === 'carried') {
      const carrier = this.players.find(p => p.id === c.carrier);
      if (!carrier) { this.resetCan(); return; }
      // auto return when carrier reaches the center circle (or presses the button)
      if (this.phase === 'hunt' && dist(carrier.x, carrier.z, 0, 0) <= TUNE.can.returnR) {
        this.returnCan();
      }
      return;
    }
    if (c.state !== 'loose') return;
    c.vy -= TUNE.can.gravity * dt;
    c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt;
    const r = TUNE.can.radius;
    if (c.y <= r) {
      c.y = r;
      if (c.vy < -1.2) {
        c.vy = -c.vy * TUNE.can.restitution;
        c.vx *= 0.84; c.vz *= 0.84;
        c.bounces++;
        const inten = Math.min(1, -c.vy / 6 + 0.25);
        this.audio.canBounce(inten);
        this.soundRipple(c.x, c.z, { r0: 0.15, r1: 0.8 + inten * 0.8, dur: 0.42, color: 0xffffff, opacity: 0.4 });
      } else {
        c.vy = 0;
        // rolling friction
        const sp = Math.hypot(c.vx, c.vz);
        if (sp > 0) {
          const dec = TUNE.can.rollFriction * dt;
          const ns = Math.max(0, sp - dec);
          c.vx *= ns / sp; c.vz *= ns / sp;
        }
      }
    }
    // collide with solids → bounce
    const cols = this.world.colliders;
    for (let i = 0; i < cols.length; i++) {
      const cc = cols[i];
      let nx = 0, nz = 0, pen = 0;
      if (cc.kind === 'box') {
        const cx = clamp(c.x, cc.x1, cc.x2), cz = clamp(c.z, cc.z1, cc.z2);
        let dx = c.x - cx, dz = c.z - cz; const d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 1e-9) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; pen = r - d; }
          else {
            const dl = c.x - cc.x1, dr = cc.x2 - c.x, dn = c.z - cc.z1, df = cc.z2 - c.z;
            const m = Math.min(dl, dr, dn, df);
            if (m === dl) { nx = -1; nz = 0; } else if (m === dr) { nx = 1; nz = 0; } else if (m === dn) { nx = 0; nz = -1; } else { nx = 0; nz = 1; }
            pen = m + r;
          }
        }
      } else {
        let dx = c.x - cc.x, dz = c.z - cc.z; const rr = r + cc.r, d2 = dx * dx + dz * dz;
        if (d2 < rr * rr) { const d = Math.sqrt(Math.max(d2, 1e-9)); nx = dx / d; nz = dz / d; pen = rr - d; }
      }
      if (pen > 0) {
        c.x += nx * pen; c.z += nz * pen;
        const vn = c.vx * nx + c.vz * nz;
        if (vn < 0) {
          c.vx -= (1 + TUNE.can.restitution) * vn * nx; c.vz -= (1 + TUNE.can.restitution) * vn * nz;
          c.vx *= 0.93; c.vz *= 0.93;
          if (-vn > 0.8) { this.audio.canBounce(Math.min(1, -vn / 9)); this.soundRipple(c.x, c.z, { r0: 0.15, r1: 0.9, dur: 0.42, color: 0xffffff, opacity: 0.4 }); }
        }
      }
    }
    // fence bounce (can stays in the park)
    const lx = PARK.halfW - 0.35, lz = PARK.halfD - 0.35;
    if (c.x < -lx) { c.x = -lx; if (c.vx < 0) { c.vx = -c.vx * 0.36; c.vz *= 0.8; this.audio.canBounce(0.4); } }
    if (c.x > lx) { c.x = lx; if (c.vx > 0) { c.vx = -c.vx * 0.36; c.vz *= 0.8; this.audio.canBounce(0.4); } }
    if (c.z < -lz) { c.z = -lz; if (c.vz < 0) { c.vz = -c.vz * 0.36; c.vx *= 0.8; this.audio.canBounce(0.4); } }
    if (c.z > lz) { c.z = lz; if (c.vz > 0) { c.vz = -c.vz * 0.36; c.vx *= 0.8; this.audio.canBounce(0.4); } }

    // spin (rolling / tumbling)
    const sp = Math.hypot(c.vx, c.vz);
    if (sp > 0.05 || Math.abs(c.vy) > 0.05) {
      const axis = _v1.set(c.vz, 0, -c.vx);
      if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
      axis.normalize();
      _q1.setFromAxisAngle(axis, (sp * dt) / r * 0.9);
      this.canRot.premultiply(_q1);
    }
    if (c.y <= r + 0.001 && sp < 0.28) { c.restT += dt; if (c.restT > 0.25) { c.vx = 0; c.vz = 0; } }

    // pickup by Oni (auto when stepping near)
    if (this.phase === 'hunt' && c.y < 0.9) {
      for (const o of this.onis) {
        if (dist(o.x, o.z, c.x, c.z) <= TUNE.can.pickupDist) { this.pickUpCan(o); break; }
      }
    }
  }

  // ================================================ VISION / LOCK-ON
  updateVision(dt) {
    if (this.phase !== 'hunt') return;
    const v = TUNE.vision;
    const canHome = this.can.state === 'home';

    // decay locks whose oni didn't progress this frame
    for (const h of this.hiders) {
      h._lockAdvanced = false;
    }
    if (canHome) {
      for (const o of this.onis) {
        o.ai.lockTarget = null;
        const half = o.searchT > 0 ? v.halfAngleSearch : v.halfAngle;
        const cosHalf = Math.cos(half);
        const range = this.rules.range * (this.camp.active ? v.campRangeMul : 1);
        const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw);
        let best = null, bd = 1e9;
        for (const h of this.hiders) {
          if (h.captured || h.grace > 0 || h.called) continue;
          const dx = h.x - o.x, dz = h.z - o.z;
          const d = Math.hypot(dx, dz);
          if (d > range) continue;
          if (h.concealed && d > v.concealSenseR && !(o.searchT > 0 && d <= v.searchRevealR)) continue;
          if (d > 0.55) {
            const dot = (dx * fx + dz * fz) / d;
            if (dot < cosHalf) continue;
          }
          if (this.rayBlocked(o.x, o.z, h.x, h.z)) continue;
          if (d < bd) { bd = d; best = h; }
        }
        if (best) {
          const rate = o.searchT > 0 ? v.searchMul : 1;
          best.lock += dt * rate / this.rules.lockTime;
          best.lockById = o.id;
          best._lockAdvanced = true;
          o.ai.lockTarget = best;
          o.ai.lastSeen = { x: best.x, z: best.z }; o.ai.lastSeenT = this.time;
          if (best.lock >= 1) {
            this.callHider(o, best);
          } else if (o.isHuman) {
            this.audio.lockTick(best.lock);
          } else if (best.isHuman) {
            this.audio.lockTick(best.lock);
          }
        }
        // CPU Oni secures a called target in range
        if (!o.isHuman) {
          const tgt = this.secureTargetFor(o, true);
          if (tgt) this.secure(o, tgt);
        }
      }
    } else {
      for (const o of this.onis) o.ai.lockTarget = null;
    }
    // decay
    for (const h of this.hiders) {
      if (!h._lockAdvanced) {
        h.lock = Math.max(0, h.lock - dt * v.lockDecay);
        if (h.lock <= 0) { h.lock = 0; h.lockById = null; }
      }
    }
  }

  // ================================================ HEARING (v3)
  // Sprint footsteps (the white sound ripples) are audible to the Oni: a CPU Oni within hearing.oniSprintR
  // turns toward the sound and investigates. Crouching / walking is silent. Equal information for a human Oni (HUD 👂 hint in main.js).
  updateHearing(dt) {
    if (this.phase !== 'hunt') return;
    const r = TUNE.hearing.oniSprintR;
    if (!r) return;
    for (const o of this.onis) {
      if (o.isHuman) continue;
      if (o.ai.lockTarget) continue;         // already looking right at someone
      if (o.ai.mode === 'chase') continue;   // busy chasing
      let best = null, bd = 1e9;
      for (const h of this.hiders) {
        if (h.captured || h.called || h.concealed) continue;
        if (h.speed < 4.4) continue;         // only sprinting footsteps make noise
        const d = dist(o.x, o.z, h.x, h.z);
        if (d > r || d >= bd) continue;
        bd = d; best = h;
      }
      if (best) o.ai.heard = { x: best.x, z: best.z, t: this.time, id: best.id };
      else if (o.ai.heard && this.time - o.ai.heard.t > TUNE.hearing.dur) o.ai.heard = null;
      // v3 radar sense: while searching, a concealed hider inside the reveal bubble is pinged → the Oni turns its light toward it
      if (o.searchT > 0) {
        let sn = null, sd = 1e9;
        for (const h of this.hiders) {
          if (h.captured || !h.concealed) continue;
          const d = dist(o.x, o.z, h.x, h.z);
          if (d > TUNE.vision.searchRevealR || d >= sd) continue;
          sd = d; sn = h;
        }
        if (sn) o.ai.sense = { x: sn.x, z: sn.z, t: this.time, id: sn.id };
      }
    }
  }

  // ================================================ ANTI-CAMPING
  updateCamp(dt) {
    if (this.phase !== 'hunt') { this.camp.active = false; return; }
    const c = TUNE.camp;
    // "camping the can" only counts while the can is at home and no hider is in a called (secure) chase.
    // Returning the can or sprinting to secure a called hider is never punished (fair to both sides).
    const guardingPhase = this.can.state === 'home' && !this.hiders.some(p => p.called && !p.captured);
    let anyNear = false, allNear8 = this.onis.length === 2;
    for (const o of this.onis) {
      const d = dist(o.x, o.z, 0, 0);
      if (d < c.nearR && guardingPhase) anyNear = true;
      if (d >= c.bothR) allNear8 = false;
    }
    if (anyNear) {
      const mult = (this.onis.length === 2 && allNear8) ? 2 : 1;
      this.camp.t = Math.min(c.cap, this.camp.t + dt * mult);
    } else {
      this.camp.t = Math.max(0, this.camp.t - c.decay * dt);
    }
    if (!this.camp.active && this.camp.t >= c.limit) {
      this.camp.active = true;
      this.stats.campWarns++;
      this.audio.warning();
      this.emit('campWarn', {});
    } else if (this.camp.active && this.camp.t < c.releaseAt) {
      this.camp.active = false;
      this.emit('campClear', {});
    }
  }

  updateTensionAudio(dt) {
    if (this.phase !== 'hunt' || !this.human) return;
    const h = this.human, c = this.can;
    if (h.team === 'hider') {
      // heartbeat when an Oni is near
      let nd = 1e9;
      for (const o of this.onis) nd = Math.min(nd, dist(h.x, h.z, o.x, o.z));
      if (nd < 10.5 && !h.captured) this.audio.heartbeat();
    } else if (c.state === 'home' && this.camp.t > 4.5) {
      this.audio.radio();
    }
  }

  // ================================================ AI: HIDERS
  aiHider(p, dt) {
    const ai = p.ai;
    ai.think -= dt; ai.cooldown = Math.max(0, ai.cooldown - dt);
    const onis = this.onis;
    let nearestOni = null, nearestD = 1e9;
    for (const o of onis) { const d = dist(p.x, p.z, o.x, o.z); if (d < nearestD) { nearestD = d; nearestOni = o; } }
    const canHome = this.can.state === 'home';
    const distCan = dist(p.x, p.z, 0, 0);
    const oniToCenter = nearestOni ? dist(nearestOni.x, nearestOni.z, 0, 0) : 99;

    if (this.phase === 'hiding') {
      // run to the assigned spot
      if (ai.spot) {
        if (dist(p.x, p.z, ai.spot.x, ai.spot.z) < 0.35) { p.aiMove = null; p.crouch = true; }
        else this.steerHider(p, ai.spot.x, ai.spot.z, true, dt);
      }
      return;
    }

    if (ai.think <= 0) {
      ai.think = 0.3;
      const los = nearestOni ? !this.rayBlocked(nearestOni.x, nearestOni.z, p.x, p.z) : false;
      const threatened = p.called || (p.concealed ? nearestD < 2.6 : (nearestD < 6.8 && los) || nearestD < 3.2);
      const capturedCount = this.hiders.filter(q => q.captured).length;

      if (ai.mode === 'rescue') {
        if (!canHome) ai.mode = 'hide';
      } else if (p.called || threatened) {
        // flee to a far spot (prefer bush)
        ai.mode = 'flee';
        ai.fleeSpot = this.pickSafeSpot(p, onis, ai.spot);
      } else if (capturedCount > 0 && canHome && oniToCenter > TUNE.ai.rescueOniDist && ai.cooldown <= 0 && nearestD > TUNE.ai.rescueNearest && this.rescueRaceOk(p, distCan, oniToCenter) && !this.rescueBusy(p)) {
        // hero run: kick the can to free teammates! (v3: one rescuer at a time, only when the guard is far enough)
        ai.mode = 'rescue'; this._rescue = { id: p.id, t: this.time }; if (this.simTrace) this.simTrace.rescueRuns++;
      } else if (ai.cooldown <= 0 && canHome && !p.called && this.elapsed > 14 && nearestD > 6.5 && oniToCenter > 9 && capturedCount === 0 && Math.random() < 0.012) {
        // occasional sneaky kick attempt late in the round
        ai.mode = 'rescue'; this._rescue = { id: p.id, t: this.time }; if (this.simTrace) this.simTrace.rescueRuns++;
      } else if (ai.mode !== 'hide' && ai.mode !== 'arrive') {
        ai.mode = 'hide';
      }
    }

    if (ai.mode === 'rescue' && this.phase === 'hunt') {
      p.crouch = false;
      if (distCan <= TUNE.kick.dist - 0.15) {
        // face toward the center & kick
        p.yaw = Math.atan2(this.can.x - p.x, this.can.z - p.z + 0.001);
        this.kickCan(p);
        ai.cooldown = 4.0;
        ai.mode = 'flee';
        ai.fleeSpot = this.pickSafeSpot(p, onis, ai.spot);
        return;
      }
      this.steerHider(p, 0, 0, true, dt, 1.1);
      return;
    }
    if (ai.mode === 'flee') {
      p.crouch = false;
      // v3: when actually spotted (or the Oni is right behind), run STRAIGHT AWAY from the Oni first.
      // v2 ran to a "safe" hiding spot that was often sideways/toward the Oni, so the Oni closed in before the 3.6s call ran out.
      if ((p.called || nearestD < 8.5) && nearestOni) {
        const away = this.pickEscapeTarget(p, nearestOni);
        this.steerHider(p, away.x, away.z, true, dt, 0.3);
        return;
      }
      const tgt = ai.fleeSpot || ai.spot;
      if (!tgt) { p.aiMove = null; return; }
      const d = dist(p.x, p.z, tgt.x, tgt.z);
      if (d < 0.4) {
        if (nearestD > 7.5) { p.crouch = true; p.aiMove = null; ai.mode = 'hide'; ai.spot = tgt; ai.fleeSpot = null; }
        else { ai.fleeSpot = this.pickSafeSpot(p, onis, tgt); this.steerHider(p, ai.fleeSpot.x, ai.fleeSpot.z, true, dt, 1.0); }
      } else this.steerHider(p, tgt.x, tgt.z, true, dt, 1.0);
      return;
    }
    // hide mode: go to spot and crouch
    const spot = ai.spot;
    if (!spot) { p.aiMove = null; return; }
    const d = dist(p.x, p.z, spot.x, spot.z);
    if (d < 0.35) {
      p.aiMove = null;
      p.crouch = true;
      // face toward the center (peeking)
      const ty = Math.atan2(-p.x, -p.z);
      if (d < 0.15) p.yaw = lerpAngle(p.yaw, ty, Math.min(1, dt * 3));
    } else {
      p.crouch = false;
      this.steerHider(p, spot.x, spot.z, this.phase === 'hiding' || d > 4, dt);
    }
  }

  // v3: direct escape vector — try headings around "straight away from the Oni" (15° steps) and pick the one
  // that keeps the largest separation after a short look-ahead (runs along the fence instead of into it, avoids walls)
  pickEscapeTarget(p, oni) {
    const LIMX = PARK.halfW - 0.9, LIMZ = PARK.halfD - 0.9;
    const T = 1.6;
    const sp = TUNE.hider.sprint * TUNE.call.calledSlow * T;
    const baseAng = Math.atan2(p.x - oni.x, p.z - oni.z);
    let best = null, bestScore = -1e9;
    for (let k = -7; k <= 7; k++) {
      const ang = baseAng + k * (Math.PI / 12);
      const dx = Math.sin(ang), dz = Math.cos(ang);
      let reach = 0;
      for (let st = sp; st >= 1.0; st -= 0.6) {
        const ex = clamp(p.x + dx * st, -LIMX, LIMX), ez = clamp(p.z + dz * st, -LIMZ, LIMZ);
        if (Math.hypot(ex - p.x, ez - p.z) < st - 0.8) continue;          // would leave the park
        if (this.rayBlocked(p.x, p.z, ex, ez)) continue;                   // prop / building in the way
        reach = st; break;
      }
      const ex = clamp(p.x + dx * reach, -LIMX, LIMX), ez = clamp(p.z + dz * reach, -LIMZ, LIMZ);
      const od = Math.hypot(ex - oni.x, ez - oni.z) || 1;
      const move = Math.min(od * 0.6, TUNE.oni.sprint * T);
      const ox = oni.x + (ex - oni.x) / od * move, oz = oni.z + (ez - oni.z) / od * move;
      const sep = Math.hypot(ex - ox, ez - oz) - Math.abs(k) * 0.1;
      if (sep > bestScore) { bestScore = sep; best = { x: p.x + dx * Math.max(reach, 3.5), z: p.z + dz * Math.max(reach, 3.5) }; }
    }
    return best || { x: p.x, z: p.z };
  }

  // v3: a CPU hider only dashes for the can when it can actually beat the Oni there (otherwise it keeps hiding —
  // a human rescuer would make the same read: don't sprint into the guard's searchlight for nothing)
  rescueRaceOk(p, distCan, oniToCenter) {
    const lead = TUNE.ai.rescueLead;
    if (!lead) return true;
    const etaH = Math.max(0, distCan - TUNE.kick.dist + 0.15) / TUNE.hider.sprint;
    const etaO = Math.max(0, oniToCenter - 1.0) / (TUNE.oni.sprint * this.rules.oniSpeedMul);
    return (etaO - etaH) > lead;
  }

  // v3: only one CPU hider runs for the can at a time (others keep hiding instead of piling into the Oni's cone)
  rescueBusy(p) {
    if (!TUNE.ai.rescueOne) return false;
    const r = this._rescue;
    if (!r || r.id === p.id) return false;
    if (this.time - r.t > TUNE.ai.rescueClaimT) return false;
    const q = this.hiders.find(h => h.id === r.id);
    if (!q || q.captured || q.ai.mode !== 'rescue') return false;
    return true;
  }

  pickSafeSpot(p, onis, exclude) {
    let best = null, bestScore = -1e9;
    for (const s of HIDE_SPOTS) {
      if (exclude && s === exclude) continue;
      let minD = 1e9;
      for (const o of onis) minD = Math.min(minD, dist(s.x, s.z, o.x, o.z));
      // score: far from onis, prefer bushes, closer to the hider (can reach it)
      const dSelf = dist(p.x, p.z, s.x, s.z);
      // avoid spots near the center (oni camping)
      const dCenter = dist(s.x, s.z, 0, 0);
      const score = minD * 1.2 - dSelf * 0.55 + (s.bush ? 3 : 0) + Math.min(6, dCenter) * 0.2;
      if (score > bestScore) { bestScore = score; best = s; }
    }
    return best || HIDE_SPOTS[0];
  }

  steerHider(p, tx, tz, sprint, dt, stopDist = 0.05) {
    let dx = tx - p.x, dz = tz - p.z;
    let d = Math.hypot(dx, dz);
    if (d < stopDist) { p.aiMove = null; return; }
    dx /= d; dz /= d;
    if (p.ai.sideT > 0) {
      // side-step around an obstacle
      const px = -dz * p.ai.sideDir, pz = dx * p.ai.sideDir;
      dx = px * 0.85 + dx * 0.35; dz = pz * 0.85 + dz * 0.35;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    }
    p.aiMove = { dx, dz, sprint };
  }

  // ================================================ AI: ONI
  aiOni(p, dt) {
    const ai = p.ai;
    const c = this.can;
    ai.think -= dt;
    const fc = { x: 0, z: 0 };

    // choose target
    let tx = 0, tz = 0, sprint = false, shouldMove = true, stop = false;

    if (c.state === 'loose') {
      ai.mode = 'fetch'; tx = c.x; tz = c.z; sprint = true;
      if (dist(p.x, p.z, c.x, c.z) < 0.6) { shouldMove = false; }
    } else if (c.state === 'carried') {
      ai.mode = 'return'; tx = 0; tz = 0; sprint = true;
    } else {
      // find called hider (chase to secure)
      let calledTgt = null, cd = 1e9;
      for (const h of this.hiders) {
        if (h.called && !h.captured) { const d = dist(p.x, p.z, h.x, h.z); if (d < cd) { cd = d; calledTgt = h; } }
      }
      if (calledTgt) {
        ai.mode = 'chase'; tx = calledTgt.x; tz = calledTgt.z; sprint = true;
        if (cd < TUNE.call.cpuSecureR - 0.9) { /* keep pressing in */ }
      } else if (ai.lockTarget && !ai.lockTarget.captured) {
        ai.mode = 'chase'; tx = ai.lockTarget.x; tz = ai.lockTarget.z; sprint = ai.lockTarget.lock > 0.15;
      } else if (ai.lastSeen && this.time - ai.lastSeenT < 1.1) {
        ai.mode = 'chase'; tx = ai.lastSeen.x; tz = ai.lastSeen.z; sprint = true;
      } else if (ai.heard && this.time - ai.heard.t < TUNE.hearing.dur && dist(p.x, p.z, ai.heard.x, ai.heard.z) > 0.8) {
        // v3: heard sprint footsteps → walk toward the sound and sweep the light there
        ai.mode = 'investigate'; tx = ai.heard.x; tz = ai.heard.z; sprint = false;
        ai.pause = 0; ai.guarding = false;
      } else {
        // patrol / flush route
        if (ai.mode !== 'patrol') { ai.mode = 'patrol'; ai.pause = 0; }
        // v3: while prisoners wait in the chalk box, guard the can — circle at guardRing radius (outside the 6m anti-camp zone)
        const guarding = TUNE.ai.guardRing > 0 && this.can.state === 'home' && this.hiders.some(h => h.captured) && this.camp.t < TUNE.camp.limit - 1.5 && (!TUNE.ai.guardOni0Only || p.oniIndex === 0);
        let wp;
        if (guarding) {
          // v3 guard route: guard post on the ring around the can ⇄ flush point out in the park (scan + radar pulse at each stop)
          wp = ai.guardOrder[ai.wp % ai.guardOrder.length];
          ai.guarding = true;
        } else {
          ai.guarding = false;
          wp = ai.order[ai.wp % ai.order.length];
        }
        tx = wp.x; tz = wp.z;
        const d = dist(p.x, p.z, tx, tz);
        if (ai.pause > 0) {
          ai.pause -= dt; shouldMove = false;
          // sweeping scan while paused — v3: at a snoop point face the hiding place and sweep the light across it ("覗き込み")
          if (ai.scanBase === null || ai.scanBase === undefined) {
            if (wp && wp.sx !== undefined) { ai.scanBase = Math.atan2(wp.sx - p.x, wp.sz - p.z); ai.scanAmp = 0.5; }
            else {
              let ns = null, nd = 9.5;
              for (const s of HIDE_SPOTS) { const dd = dist(p.x, p.z, s.x, s.z); if (dd < nd) { nd = dd; ns = s; } }
              ai.scanBase = ns ? Math.atan2(ns.x - p.x, ns.z - p.z) : p.yaw;
              ai.scanAmp = ns ? 0.5 : 0.95;
            }
          }
          let targetYaw = ai.scanBase + Math.sin((1.6 - ai.pause) * 3.2) * (ai.scanAmp || 0.95);
          // v3: radar ping → turn the searchlight onto the sensed shape in the bush
          if (ai.sense && this.time - ai.sense.t < 0.3) targetYaw = Math.atan2(ai.sense.x - p.x, ai.sense.z - p.z);
          p.yaw = lerpAngle(p.yaw, targetYaw, Math.min(1, dt * (ai.sense && this.time - ai.sense.t < 0.3 ? 9 : 5)));
          if (ai.pause <= 0) { ai.wp++; ai.scanBase = null; }
          // occasional radar pulse
          if (ai.pause > 0.25 && ai.pause < 0.35 && p.searchCd <= 0) this.startSearch(p);
          p.aiMove = null;
          return;
        }
        if (d < 0.7) {
          ai.pause = 1.25; ai.scanBase = null; p.aiMove = null;
          return;
        }
        // never camp the center
        if (!ai.guarding && this.camp.t > 3.2 && dist(p.x, p.z, 0, 0) < 8.6) {
          let ni = 0, nd = 1e9;
          for (let i = 0; i < ONI_PATROL.length; i++) { const q = ONI_PATROL[i]; const dd = dist(p.x, p.z, q.x, q.z); if (dd < nd) { nd = dd; ni = i; } }
          tx = ONI_PATROL[ni].x; tz = ONI_PATROL[ni].z; sprint = true;
        }
      }
    }

    if (!shouldMove) { p.aiMove = null; return; }

    let dx = tx - p.x, dz = tz - p.z;
    let d = Math.hypot(dx, dz);
    if (d < 0.05) { p.aiMove = null; return; }
    dx /= d; dz /= d;
    // avoid crossing the center when close (leave tangentially) unless fetching/returning
    const dc = dist(p.x, p.z, 0, 0);
    if (ai.mode === 'patrol' && dc < 7.2) {
      const rx = p.x / (dc || 1), rz = p.z / (dc || 1);
      const cross = rx * dz - rz * dx;
      const sgn = cross >= 0 ? 1 : -1;
      dx = -rz * sgn * 0.9 + rx * 0.45; dz = rx * sgn * 0.9 + rz * 0.45;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    }
    if (ai.sideT > 0) {
      const px = -dz * ai.sideDir, pz = dx * ai.sideDir;
      dx = px * 0.85 + dx * 0.35; dz = pz * 0.85 + dz * 0.35;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    }
    p.aiMove = { dx, dz, sprint };
    // sweep head/cone a little while walking
    p.yaw = lerpAngle(p.yaw, Math.atan2(dx, dz), Math.min(1, dt * 4.2)) + Math.sin(this.time * 2.1 + p.oniIndex * 2) * 0.004;
  }

  // ================================================ HEADLESS SIMULATION (AI vs AI, no rendering / no audio / no UI events)
  // Runs one complete match synchronously at 60 Hz and returns the outcome + chase trace.
  simulate(settings = {}, opts = {}) {
    const dt = 1 / 60;
    const maxT = opts.maxTime || 420;
    const prevAudio = this.audio, prevSilent = this.silent, prevAuto = this.autoplay, prevRng = this._rng;
    this._rng = mulberry32((opts.seed != null ? opts.seed : Math.floor(Math.random() * 1e9)) + 1);
    this.audio = SILENT_AUDIO; this.silent = true; this.autoplay = true;
    this.simTrace = { calls: 0, escapes: 0, captures: 0, callDist: [], capDelay: [], escDelay: [], callT: [], callModes: {}, rescueRuns: 0, kicksFreeing: 0, records: opts.records ? [] : null };
    this.startMatch({ role: 'hider', ...settings });
    this.human = null;
    let steps = 0;
    const maxSteps = Math.round(maxT / dt);
    while ((this.phase === 'hiding' || this.phase === 'hunt') && steps < maxSteps) { this.update(dt); steps++; }
    if (this.phase !== 'over') { this.endMatch('hiders'); }
    const T = this.simTrace;
    const avg = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0; };
    const out = {
      winner: this.lastWinner, elapsed: +(this.elapsed).toFixed(2), hiding: TUNE.hideTime,
      timeLeft: +Math.max(0, this.timeLeft).toFixed(2),
      captures: this.stats.captures, rescues: this.stats.rescues, kicks: this.stats.kicks, campWarns: this.stats.campWarns,
      alive: this.hiders.filter(p => !p.captured).length, hiders: this.hiders.length, onis: this.onis.length,
      aliveInfo: this.hiders.filter(p => !p.captured).map(p => { let bi = -1, bd = 99; HIDE_SPOTS.forEach((h, i) => { const d = dist(p.x, p.z, h.x, h.z); if (d < bd) { bd = d; bi = i; } }); return { id: p.id, spot: HIDE_SPOTS[bi].id, d: +bd.toFixed(1), x: +p.x.toFixed(1), z: +p.z.toFixed(1), mode: p.ai.mode, crouch: !!p.crouch, conceal: !!p.concealed }; }),
      calls: T.calls, callCaptures: T.captures, callEscapes: T.escapes,
      avgCallDist: +avg(T.callDist).toFixed(2), avgCapDelay: +avg(T.capDelay).toFixed(2), avgEscDelay: +avg(T.escDelay).toFixed(2),
      callDist: T.callDist.map(v => +v.toFixed(2)), callT: T.callT.map(v => +v.toFixed(1)), callModes: T.callModes, rescueRuns: T.rescueRuns, records: T.records || undefined,
    };
    this.simTrace = null; this.audio = prevAudio; this.silent = prevSilent; this.autoplay = prevAuto; this.lastWinner = null; this._rng = prevRng;
    this.clearPlayers(); this.resetCan(); this.phase = 'lobby'; this.buildPreview();
    return out;
  }

  // ================================================ ACTION STATE (for HUD buttons)
  getActionState() {
    const h = this.human;
    if (!h) return { id: 'none', label: '', enabled: false };
    if (this.phase === 'hiding') {
      return { id: h.team === 'hider' ? 'kick' : 'wait', label: h.team === 'hider' ? '缶を蹴る!' : '見ないふり…', enabled: false };
    }
    if (this.phase !== 'hunt') return { id: 'none', label: '', enabled: false };
    if (h.team === 'hider') {
      if (h.captured) return { id: 'kick', label: '捕虜…', enabled: false };
      const near = this.can.state === 'home' && dist(h.x, h.z, 0, 0) <= TUNE.kick.dist;
      return { id: 'kick', label: '缶を蹴る!', enabled: near };
    }
    const c = this.can;
    if (c.state === 'loose') {
      const near = dist(h.x, h.z, c.x, c.z) <= TUNE.can.pickupDist + 0.4;
      return { id: 'pickup', label: '缶を拾う', enabled: near };
    }
    if (c.state === 'carried') {
      const near = dist(h.x, h.z, 0, 0) <= 4.4;
      return { id: 'return', label: '缶を戻す', enabled: near };
    }
    // can at home
    const tgt = this.secureTargetFor(h);
    const anyCalled = this.hiders.some(p => p.called && !p.captured);
    return { id: 'secure', label: '確保!', enabled: !!tgt, highlight: anyCalled };
  }

  // ================================================ VISUAL SYNC (called every frame)
  sync(dt, t) {
    // lobby preview
    if (this.phase === 'lobby') {
      if (this.preview) {
        for (const k of this.preview.kids) {
          animateChar(k.root, dt, { speed: 0, crouch: k.crouch, time: t });
        }
        for (const o of this.preview.onis) {
          animateChar(o, dt, { speed: 0, time: t });
        }
      }
      this.syncCan(dt, t);
      this.ripples.update(dt); this.confetti.update(dt); this.shockwaves.update(dt); this.sparks.update(dt);
      this.world.update(dt, t);
      return;
    }

    // players
    for (const p of this.players) {
      p.mesh.position.set(p.x, 0, p.z);
      p.mesh.rotation.y = p.yaw;
      animateChar(p.mesh, dt, {
        speed: p.speed, sprint: p.sprinting, crouch: p.crouch, sitting: p.captured,
        called: p.called && !p.captured, kickT: p.kickT, time: t, searchT: p.searchT,
      });
      // fog of war / fairness visibility
      p.mesh.visible = this.isVisibleToHuman(p);
      // searchlight sector
      if (p.team === 'oni') {
        const s = p.sector;
        const half = p.searchT > 0 ? TUNE.vision.halfAngleSearch : TUNE.vision.halfAngle;
        const range = this.rules.range * (this.camp.active ? TUNE.vision.campRangeMul : 1);
        s.group.position.set(p.x, 0.065, p.z);
        s.group.rotation.y = p.yaw;
        const opacity = this.phase === 'hiding' ? 0.15 : (p.sectorVis === false ? 0.15 : 1);
        s.update(half, range, opacity);
        // hidden when the oni is not visible to a hider player (fairness)
        s.group.visible = p.isHuman || this.isVisibleToHuman(p) || this.phase === 'over';
      }
    }

    // can
    this.syncCan(dt, t);

    // ground rings / overlays
    const h = this.human;
    if (h) {
      // own lock / called ring
      const warn = (h.lock > 0.03 && !h.captured) || (h.called && !h.captured);
      this.ownRing.visible = warn && this.phase === 'hunt';
      if (this.ownRing.visible) {
        this.ownRing.position.set(h.x, 0.085, h.z);
        this.ownRing.material.opacity = h.called ? (0.65 + 0.35 * Math.sin(t * 14)) : 0.55;
        this.ownRing.material.color.setHex(h.called ? 0xff3b4d : 0xffb347);
      }
      // hider gets a highlighted arrow ring at the can when camp warning is active
      const showCanRing = h.team === 'hider' && this.camp.active && this.phase === 'hunt' && this.can.state === 'home';
      this.canArrowRing.visible = showCanRing;
      if (showCanRing) {
        this.canArrowRing.material.opacity = 0.5 + 0.35 * Math.sin(t * 5);
        const s = 1 + 0.12 * Math.sin(t * 5);
        this.canArrowRing.scale.set(s, s, 1);
      }
    } else this.ownRing.visible = false;

    // occlusion (tree canopy / trellis) is handled by the camera in main.js


    this.ripples.update(dt); this.confetti.update(dt); this.shockwaves.update(dt); this.sparks.update(dt);
    this.warnRing.set(this.camp.active && this.phase === 'hunt', t);
    this.world.update(dt, t);
  }

  syncCan(dt, t) {
    const c = this.can, m = this.canMesh;
    if (c.state === 'home') {
      m.position.set(0, 0.165 + Math.sin(t * 2.2) * 0.006, 0);
      m.rotation.set(0, t * 0.45, 0);
      m.userData.halo.material.opacity = 0.34 + 0.14 * Math.sin(t * 3.2);
    } else if (c.state === 'loose') {
      m.position.set(c.x, c.y, c.z);
      m.quaternion.copy(this.canRot);
      m.userData.halo.material.opacity = 0.35;
    } else if (c.state === 'carried') {
      const o = this.players.find(p => p.id === c.carrier);
      if (o) {
        const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw);
        m.position.set(o.x + fx * 0.62 + Math.cos(o.yaw) * 0.25, 1.08, o.z + fz * 0.62 - Math.sin(o.yaw) * 0.25);
        m.rotation.set(0.1, o.yaw, 0.1);
      }
      m.userData.halo.material.opacity = 0.15;
    }
    // halo is on the ground: keep its world y at ground level (y offset compensates model y)
    m.userData.halo.position.y = -(m.position.y) + 0.09;
    m.userData.halo.rotation.set(-Math.PI / 2, 0, 0);
    // in lobby preview the can is visible
    m.visible = true;
  }

  // fairness: who is drawn for the human player (identical rules in both cameras)
  isVisibleToHuman(p) {
    const h = this.human;
    if (!h) return true;
    if (p === h) return true;
    if (p.captured) return true;
    if (p.team === h.team) return true;
    const d = dist(h.x, h.z, p.x, p.z);
    if (h.team === 'oni') {
      // Oni sees hiders only inside the searchlight cone, within range, with clear line-of-sight
      // v3: an active radar search (サーチ) also reveals concealed hiders inside searchRevealR
      if (p.concealed && d > TUNE.vision.concealSenseR && !(h.searchT > 0 && d <= TUNE.vision.searchRevealR)) return false;
      const half = h.searchT > 0 ? TUNE.vision.halfAngleSearch : TUNE.vision.halfAngle;
      const range = this.rules.range * (this.camp.active ? TUNE.vision.campRangeMul : 1);
      if (p.called) {
        if (d > 19) return false;
        if (this.rayBlocked(h.x, h.z, p.x, p.z) && d > 3) return false;
        return true;
      }
      if (d > range * 1.06) return false;
      const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
      if (d > 0.6) {
        const dot = ((p.x - h.x) * fx + (p.z - h.z) * fz) / d;
        if (dot < Math.cos(half + 0.03)) return false;
      }
      if (this.rayBlocked(h.x, h.z, p.x, p.z)) return false;
      return true;
    }
    // Hider sees Oni within eye range and with clear line-of-sight
    if (d > TUNE.hiderEyeRange) return false;
    if (this.rayBlocked(h.x, h.z, p.x, p.z)) return false;
    return true;
  }
}

const SILENT_AUDIO = new Proxy({}, { get: () => () => {} });
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const _v1 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();

function disposeTree(obj) {
  obj.traverse(o => {
    if (o.geometry) o.geometry.dispose();
  });
}
