// KANKERI PARK!! v2 — world-space effects: volumetric searchlight, can, shockwaves, sparks, ripples, confetti
import * as THREE from '../vendor/three.module.min.js?v=3';

// ---------- searchlight: ground fan (vertex-alpha) + volumetric light cone from the Oni's visor
export function createSector(colorHex) {
  const group = new THREE.Group();
  const color = new THREE.Color(colorHex);
  const fanMat = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
    blending: THREE.NormalBlending, side: THREE.DoubleSide, toneMapped: false,
  });
  const fan = new THREE.Mesh(new THREE.BufferGeometry(), fanMat);
  fan.frustumCulled = false; fan.renderOrder = 4;
  group.add(fan);

  // soft volumetric cone (apex near the visor → ground arc)
  const coneMat = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  });
  const cone = new THREE.Mesh(new THREE.BufferGeometry(), coneMat);
  cone.frustumCulled = false; cone.renderOrder = 6;
  group.add(cone);

  const edgeMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
  const edge = new THREE.Line(new THREE.BufferGeometry(), edgeMat);
  edge.frustumCulled = false; edge.renderOrder = 5;
  group.add(edge);

  const arcMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false });
  const arcs = new THREE.LineSegments(new THREE.BufferGeometry(), arcMat);
  arcs.frustumCulled = false; arcs.renderOrder = 5;
  group.add(arcs);

  const centerMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false });
  const center = new THREE.Line(new THREE.BufferGeometry(), centerMat);
  center.frustumCulled = false; center.renderOrder = 5;
  group.add(center);

  const SEG = 34;
  let curHalf = -1, curRange = -1;
  function rebuild(half, range) {
    curHalf = half; curRange = range;
    // ----- flat ground fan with radial alpha falloff
    const rings = [0.0, 0.3, 0.62, 1.0];
    const alphas = [0.3, 0.2, 0.095, 0.0];
    const pos = [], col = [], idx = [];
    for (let ri = 0; ri < rings.length; ri++) {
      const r = rings[ri] * range;
      for (let i = 0; i <= SEG; i++) {
        const a = -half + (2 * half) * (i / SEG);
        const edgeFade = 0.72 + 0.28 * Math.cos((a / half) * Math.PI * 0.5);
        pos.push(Math.sin(a) * r, 0.002, Math.cos(a) * r);
        col.push(color.r * edgeFade, color.g * edgeFade, color.b * edgeFade, alphas[ri]);
      }
    }
    for (let ri = 0; ri < rings.length - 1; ri++) {
      for (let i = 0; i < SEG; i++) {
        const a0 = ri * (SEG + 1) + i, a1 = a0 + 1, b0 = a0 + SEG + 1, b1 = b0 + 1;
        idx.push(a0, b0, a1, a1, b0, b1);
      }
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    fg.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    fg.setIndex(idx);
    fan.geometry.dispose(); fan.geometry = fg;

    // ----- volumetric cone sheet: apex → mid ring → ground ring
    const apexY = 1.56, apexZ = 0.3, groundY = -0.035;
    const cpos = [], ccol = [], cidx = [];
    const layers = [
      { t: 0.02, y: apexY, r: 0.015, a: 0.0 },
      { t: 0.35, y: apexY + (groundY - apexY) * 0.42, r: range * 0.42, a: 0.115 },
      { t: 0.68, y: apexY + (groundY - apexY) * 0.72, r: range * 0.72, a: 0.06 },
      { t: 1.0, y: groundY, r: range, a: 0.0 },
    ];
    for (let li = 0; li < layers.length; li++) {
      const L = layers[li];
      for (let i = 0; i <= SEG; i++) {
        const a = -half + (2 * half) * (i / SEG);
        const r = L.t === 1.0 ? range : L.r;
        cpos.push(Math.sin(a) * r, L.y, Math.cos(a) * r + (L.t === 1.0 ? 0 : apexZ * (1 - L.t)));
        const edgeFade = 0.68 + 0.32 * Math.cos((a / half) * Math.PI * 0.5);
        ccol.push(color.r * edgeFade, color.g * edgeFade, color.b * edgeFade, L.a);
      }
    }
    for (let li = 0; li < layers.length - 1; li++) {
      for (let i = 0; i < SEG; i++) {
        const a0 = li * (SEG + 1) + i, a1 = a0 + 1, b0 = a0 + SEG + 1, b1 = b0 + 1;
        cidx.push(a0, b0, a1, a1, b0, b1);
      }
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cpos, 3));
    cg.setAttribute('color', new THREE.Float32BufferAttribute(ccol, 4));
    cg.setIndex(cidx);
    cone.geometry.dispose(); cone.geometry = cg;

    // rim + side rays
    const ep = [];
    for (let i = 0; i <= SEG; i++) {
      const a = -half + (2 * half) * (i / SEG);
      ep.push(Math.sin(a) * range, 0.006, Math.cos(a) * range);
    }
    ep.push(Math.sin(half) * range, 0.006, Math.cos(half) * range, 0, 0.006, 0.05);
    ep.push(-Math.sin(half) * range, 0.006, -Math.cos(half) * range, 0, 0.006, 0.05);
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3));
    edge.geometry.dispose(); edge.geometry = eg;

    // range arcs at 1/3, 2/3 (dashed-looking segments)
    const ap = [];
    for (const frac of [0.34, 0.67]) {
      const r = range * frac;
      for (let i = 0; i < SEG; i += 2) {
        const a0 = -half + (2 * half) * (i / SEG), a1 = -half + (2 * half) * ((i + 1) / SEG);
        ap.push(Math.sin(a0) * r, 0.005, Math.cos(a0) * r, Math.sin(a1) * r, 0.005, Math.cos(a1) * r);
      }
    }
    const ag = new THREE.BufferGeometry();
    ag.setAttribute('position', new THREE.Float32BufferAttribute(ap, 3));
    arcs.geometry.dispose(); arcs.geometry = ag;

    const ceng = new THREE.BufferGeometry();
    ceng.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.005, 0.05, 0, 0.005, range], 3));
    center.geometry.dispose(); center.geometry = ceng;
  }

  return {
    group, mesh: fan, cone, edge, mat: fanMat, coneMat, edgeMat, arcMat, centerMat,
    update(half, range, opacity = 1) {
      if (Math.abs(half - curHalf) > 1e-4 || Math.abs(range - curRange) > 1e-4) rebuild(half, range);
      fanMat.opacity = opacity;
      coneMat.opacity = opacity * 0.9;
      edgeMat.opacity = 0.8 * opacity; centerMat.opacity = 0.4 * opacity; arcMat.opacity = 0.24 * opacity;
      cone.visible = opacity > 0.2;
    },
  };
}

// ---------- aluminum can (v2: richer label + metallic lid)
let canTexCache = null;
function canLabelTexture() {
  if (canTexCache) return canTexCache;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#eef2f6'); g.addColorStop(0.22, '#d4dbe2'); g.addColorStop(0.5, '#f7fafc'); g.addColorStop(0.78, '#cfd6de'); g.addColorStop(1, '#e8edf2');
  x.fillStyle = g; x.fillRect(0, 0, 512, 256);
  x.fillStyle = '#c0342b'; x.fillRect(0, 66, 512, 108);
  x.fillStyle = '#8e1f19'; x.fillRect(0, 66, 512, 10); x.fillRect(0, 164, 512, 10);
  x.fillStyle = '#ffffff'; x.font = '900 62px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('KANKERI', 256, 124);
  x.fillStyle = '#ffe27a'; x.font = '900 24px sans-serif';
  x.fillText('★ けんけんぱ サイダー ★', 256, 214);
  x.fillStyle = 'rgba(255,255,255,0.55)'; x.fillRect(44, 0, 22, 256);
  x.fillStyle = 'rgba(90,100,115,0.2)'; x.fillRect(300, 0, 10, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  canTexCache = t;
  return t;
}

export function createCanMesh() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe4e9ee, metalness: 0.78, roughness: 0.24, map: canLabelTexture(), emissive: 0x222222, emissiveIntensity: 0.18 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fa, metalness: 0.9, roughness: 0.16 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.27, 24, 1, true), bodyMat);
  body.castShadow = true;
  g.add(body);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.135, 0.026, 24), rimMat); top.position.y = 0.136; top.castShadow = true; g.add(top);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.006, 20), new THREE.MeshStandardMaterial({ color: 0xcfd6dd, metalness: 0.85, roughness: 0.3 }));
  lid.position.y = 0.151; g.add(lid);
  const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.112, 0.028, 24), rimMat); bot.position.y = -0.136; g.add(bot);
  const tab = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.01, 6, 12), rimMat); tab.rotation.x = Math.PI / 2; tab.position.set(0.02, 0.157, 0); g.add(tab);
  const tabRing = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.006, 10), rimMat); tabRing.position.set(-0.025, 0.156, 0); g.add(tabRing);
  // golden glow halo so the can reads from anywhere
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 28),
    new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
  );
  halo.rotation.x = -Math.PI / 2; halo.position.y = -0.13; g.add(halo);
  g.userData = { halo, bodyMat };
  return g;
}

// ---------- ripple rings (visualized sound)
export function createRipplePool(scene, max = 28) {
  const geo = new THREE.RingGeometry(0.93, 1.0, 40);
  const items = [];
  for (let i = 0; i < max; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 3;
    scene.add(m);
    items.push({ mesh: m, life: 0, max: 1, r0: 0.2, r1: 3, active: false, peak: 0.8 });
  }
  let cursor = 0;
  return {
    spawn(x, z, { r1 = 3.4, dur = 0.85, color = 0xffffff, opacity = 0.85, r0 = 0.2 } = {}) {
      const it = items[cursor]; cursor = (cursor + 1) % max;
      it.active = true; it.life = 0; it.max = dur; it.r0 = r0; it.r1 = r1; it.peak = opacity;
      it.mesh.material.color.setHex(color);
      it.mesh.position.set(x, 0.07, z);
      it.mesh.visible = true;
    },
    update(dt) {
      for (const it of items) {
        if (!it.active) continue;
        it.life += dt;
        const k = it.life / it.max;
        if (k >= 1) { it.active = false; it.mesh.visible = false; continue; }
        const s = it.r0 + (it.r1 - it.r0) * (1 - Math.pow(1 - k, 2));
        it.mesh.scale.setScalar(s);
        it.mesh.material.opacity = it.peak * Math.pow(1 - k, 1.25);
      }
    },
    activeCount() { let n = 0; for (const it of items) if (it.active) n++; return n; },
    clear() { for (const it of items) { it.active = false; it.mesh.visible = false; } },
  };
}

// ---------- shockwave rings (kick / capture / can return) — thick, fast, additive
export function createShockwavePool(scene, max = 8) {
  const geo = new THREE.RingGeometry(0.8, 1.0, 48);
  const items = [];
  for (let i = 0; i < max; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 4;
    scene.add(m);
    items.push({ mesh: m, life: 0, max: 0.5, r1: 3.2, peak: 0.9, active: false });
  }
  let cursor = 0;
  return {
    spawn(x, z, { r1 = 3.2, dur = 0.5, color = 0xffe27a, opacity = 0.9, y = 0.085 } = {}) {
      const it = items[cursor]; cursor = (cursor + 1) % max;
      it.active = true; it.life = 0; it.max = dur; it.r1 = r1; it.peak = opacity;
      it.mesh.material.color.setHex(color);
      it.mesh.position.set(x, y, z);
      it.mesh.scale.setScalar(0.15);
      it.mesh.visible = true;
    },
    update(dt) {
      for (const it of items) {
        if (!it.active) continue;
        it.life += dt;
        const k = it.life / it.max;
        if (k >= 1) { it.active = false; it.mesh.visible = false; continue; }
        const s = 0.15 + it.r1 * (1 - Math.pow(1 - k, 2.4));
        it.mesh.scale.set(s, s, 1);
        it.mesh.material.opacity = it.peak * Math.pow(1 - k, 1.1);
      }
    },
    activeCount() { let n = 0; for (const it of items) if (it.active) n++; return n; },
    clear() { for (const it of items) { it.active = false; it.mesh.visible = false; } },
  };
}

// ---------- spark bursts (single Points cloud: 1 draw call)
export function createSparkPool(scene, max = 72) {
  const positions = new Float32Array(max * 3);
  const colors = new Float32Array(max * 3);
  for (let i = 0; i < max; i++) { positions[i * 3 + 1] = -100; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const c = document.createElement('canvas'); c.width = 32; c.height = 32;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(16, 16, 1, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.PointsMaterial({ size: 0.22, map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false; pts.renderOrder = 6;
  scene.add(pts);
  const items = [];
  for (let i = 0; i < max; i++) items.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 0.6, r: 1, g: 1, b: 1 });
  let cursor = 0;
  return {
    burst(x, y, z, count = 14, { power = 4.2, up = 3.4, color = 0xffd35a } = {}) {
      const col = new THREE.Color(color);
      for (let n = 0; n < count; n++) {
        const it = items[cursor]; cursor = (cursor + 1) % max;
        it.active = true; it.life = 0; it.max = 0.35 + Math.random() * 0.45;
        const a = Math.random() * Math.PI * 2, sp = power * (0.35 + Math.random() * 0.85);
        it.x = x + (Math.random() - 0.5) * 0.2; it.y = y + Math.random() * 0.2; it.z = z + (Math.random() - 0.5) * 0.2;
        it.vx = Math.cos(a) * sp; it.vz = Math.sin(a) * sp; it.vy = up * (0.5 + Math.random() * 0.9);
        it.r = Math.min(1, col.r + 0.15); it.g = Math.min(1, col.g + 0.15); it.b = Math.min(1, col.b + 0.15);
      }
    },
    update(dt) {
      let any = false;
      for (let i = 0; i < max; i++) {
        const it = items[i];
        if (!it.active) { if (positions[i * 3 + 1] > -50) { positions[i * 3 + 1] = -100; colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0; any = true; } continue; }
        any = true;
        it.life += dt;
        if (it.life >= it.max) { it.active = false; positions[i * 3 + 1] = -100; colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0; continue; }
        it.vy -= 8.5 * dt;
        it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt;
        if (it.y < 0.04) { it.y = 0.04; it.vy *= -0.35; it.vx *= 0.6; it.vz *= 0.6; }
        const k = 1 - it.life / it.max;
        positions[i * 3] = it.x; positions[i * 3 + 1] = it.y; positions[i * 3 + 2] = it.z;
        colors[i * 3] = it.r * k; colors[i * 3 + 1] = it.g * k; colors[i * 3 + 2] = it.b * k;
      }
      if (any) { geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; }
    },
    activeCount() { let n = 0; for (const it of items) if (it.active) n++; return n; },
    clear() {
      for (const it of items) it.active = false;
      for (let i = 0; i < max; i++) { positions[i * 3 + 1] = -100; colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0; }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    },
  };
}

// ---------- confetti burst pool (v2: flutter + varied size + bright paper colours)
export function createConfettiPool(scene, max = 104) {
  const geos = [new THREE.PlaneGeometry(0.13, 0.19), new THREE.PlaneGeometry(0.085, 0.085), new THREE.PlaneGeometry(0.06, 0.24)];
  const colors = [0xff4f6d, 0xffd23f, 0x4fe9ff, 0x7ee36b, 0xff8fd0, 0xfff2b0, 0xb388ff, 0xff8a3c, 0x64f0c8];
  const items = [];
  for (let i = 0; i < max; i++) {
    const m = new THREE.Mesh(geos[i % geos.length], new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0, toneMapped: false }));
    m.visible = false;
    scene.add(m);
    items.push({ mesh: m, vx: 0, vy: 0, vz: 0, spin: 0, spin2: 0, life: 0, max: 1.6, active: false, flut: 0, ph: 0 });
  }
  let cursor = 0;
  return {
    burst(x, y, z, count = 26, power = 4.6) {
      for (let n = 0; n < count; n++) {
        const it = items[cursor]; cursor = (cursor + 1) % max;
        it.active = true; it.life = 0; it.max = 1.3 + Math.random() * 0.8;
        const a = Math.random() * Math.PI * 2, sp = power * (0.45 + Math.random() * 0.8);
        it.vx = Math.cos(a) * sp; it.vz = Math.sin(a) * sp; it.vy = 3.4 + Math.random() * 4.6;
        it.spin = (Math.random() - 0.5) * 14; it.spin2 = (Math.random() - 0.5) * 9;
        it.flut = 1.6 + Math.random() * 2.4; it.ph = Math.random() * 6.28;
        it.mesh.material.color.setHex(colors[(Math.random() * colors.length) | 0]);
        it.mesh.position.set(x + (Math.random() - 0.5) * 0.6, y + Math.random() * 0.5, z + (Math.random() - 0.5) * 0.6);
        it.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        const sc = 0.8 + Math.random() * 0.7; it.mesh.scale.setScalar(sc);
        it.mesh.material.opacity = 1; it.mesh.visible = true;
      }
    },
    update(dt) {
      for (const it of items) {
        if (!it.active) continue;
        it.life += dt;
        if (it.life >= it.max) { it.active = false; it.mesh.visible = false; continue; }
        it.vy -= 8.6 * dt;
        // air drag + paper flutter
        const drag = Math.max(0, 1 - 1.5 * dt);
        it.vx *= drag; it.vz *= drag;
        const fl = Math.sin(it.life * it.flut * 3.2 + it.ph) * it.flut * 0.35;
        it.mesh.position.x += (it.vx + fl) * dt;
        it.mesh.position.y += it.vy * dt;
        it.mesh.position.z += (it.vz + Math.cos(it.life * it.flut * 2.6 + it.ph) * it.flut * 0.3) * dt;
        if (it.mesh.position.y < 0.06) { it.mesh.position.y = 0.06; it.vy *= -0.28; it.vx *= 0.55; it.vz *= 0.55; }
        it.mesh.rotation.x += it.spin * dt; it.mesh.rotation.y += it.spin * 0.7 * dt; it.mesh.rotation.z += it.spin2 * dt;
        it.mesh.material.opacity = Math.min(1, (it.max - it.life) * 2.4);
      }
    },
    activeCount() { let n = 0; for (const it of items) if (it.active) n++; return n; },
    clear() { for (const it of items) { it.active = false; it.mesh.visible = false; } },
  };
}

// ---------- pulsing warning ring around the can (anti-camping)
export function createCanWarnRing(scene) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.85, 3.25, 48),
    new THREE.MeshBasicMaterial({ color: 0xff3b4d, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
  );
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.075;
  g.add(ring);
  scene.add(g);
  return {
    set(active, t) {
      const o = active ? 0.35 + 0.3 * Math.abs(Math.sin(t * 4.5)) : 0;
      ring.material.opacity = o;
      const s = 1 + (active ? 0.06 * Math.sin(t * 4.5) : 0);
      ring.scale.set(s, s, 1);
      g.visible = active;
    },
  };
}

// ---------- lock-on progress ring around player's own feet (visual feedback)
export function createGroundRing(scene, colorHex, r0 = 0.55, r1 = 0.68) {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(r0, r1, 32),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending })
  );
  m.rotation.x = -Math.PI / 2; m.position.y = 0.08; m.visible = false;
  scene.add(m);
  return m;
}
