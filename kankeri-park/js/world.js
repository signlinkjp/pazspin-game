// KANKERI PARK!! v2 — the dedicated Japanese neighborhood park (52m x 40m)
// Procedural Three.js world: 8 landmarks, chalk circle & prison, fence, houses, trees, sky.
// v2 upgrades: richer ground (textures, curb stones, tufts, leaves, pebbles, worn chalk),
// deeper backdrop (hills, skyline, utility poles), detailed props, lamp pools & beams, cinematic time-of-day.
import * as THREE from '../vendor/three.module.min.js?v=2';
import { PARK, PRISON, BUSH_ZONES, BUSH_BY_ID, TUNE } from './config.js?v=2';

const FONT = "'Hiragino Kaku Gothic ProN','Hiragino Sans','Noto Sans CJK JP','Noto Sans JP','IPAGothic','Yu Gothic',sans-serif";

function makeTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  draw(x, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  t.anisotropy = opts.aniso ?? 4;
  return t;
}

function roundRect(x, a, b, w, h, r) {
  x.beginPath();
  x.moveTo(a + r, b); x.lineTo(a + w - r, b); x.quadraticCurveTo(a + w, b, a + w, b + r);
  x.lineTo(a + w, b + h - r); x.quadraticCurveTo(a + w, b + h, a + w - r, b + h);
  x.lineTo(a + r, b + h); x.quadraticCurveTo(a, b + h, a, b + h - r);
  x.lineTo(a, b + r); x.quadraticCurveTo(a, b, a + r, b); x.closePath();
}

export const TOD_CFG = {
  day: {
    skyTop: '#2477d8', skyMid: '#5eb3f0', skyHorizon: '#c6eaff', skyGlow: '#fff7e0', skyBot: '#e9f7ff',
    fog: '#d2eafc', fogNear: 60, fogFar: 175,
    hemiSky: '#f2faff', hemiGround: '#8fc46b', hemiInt: 1.2,
    sunColor: '#fff1cf', sunInt: 2.6, sunPos: [26, 40, 20],
    fillColor: '#cfe6ff', fillInt: 0.5, exposure: 1.05,
    cloudLit: '#ffffff', cloudShade: '#b6d4ee', lamp: 0.04, window: 0.1, vending: 1.0,
    stars: 0, fireflies: 0, skyline: '#b9d5ea', hill: '#8fc0d4',
    sunDisc: { x: 46, y: 62, z: -72, size: 17, color: '#fff7cf', opacity: 0.95 }, moonDisc: 0,
  },
  sunset: {
    skyTop: '#2b2e7e', skyMid: '#b9508c', skyHorizon: '#ff8850', skyGlow: '#ffd27a', skyBot: '#ffd9a4',
    fog: '#efa07e', fogNear: 48, fogFar: 155,
    hemiSky: '#ffd0b4', hemiGround: '#80708e', hemiInt: 1.08,
    sunColor: '#ffb066', sunInt: 2.45, sunPos: [-36, 13, 14],
    fillColor: '#8f86e8', fillInt: 0.56, exposure: 1.1,
    cloudLit: '#ffc4aa', cloudShade: '#a25b84', lamp: 0.8, window: 0.85, vending: 1.7,
    stars: 0.15, fireflies: 0.35, skyline: '#e8b29c', hill: '#9c80a2',
    sunDisc: { x: -76, y: 17, z: -44, size: 24, color: '#ffb066', opacity: 1.0 }, moonDisc: 0,
  },
  twilight: {
    skyTop: '#050a28', skyMid: '#132058', skyHorizon: '#384d9c', skyGlow: '#5e74c6', skyBot: '#6278c2',
    fog: '#25326a', fogNear: 50, fogFar: 160,
    hemiSky: '#95aaf6', hemiGround: '#455a92', hemiInt: 1.32,
    sunColor: '#bccdff', sunInt: 1.55, sunPos: [18, 38, -10],
    fillColor: '#8ea4ee', fillInt: 0.64, exposure: 1.3,
    cloudLit: '#4d5e9e', cloudShade: '#222e66', lamp: 1.0, window: 1.0, vending: 1.9,
    stars: 1.0, fireflies: 1.0, skyline: '#28376e', hill: '#19255a',
    sunDisc: { x: -48, y: 56, z: -58, size: 12, color: '#e2eaff', opacity: 0.95 }, moonDisc: 1,
  },
};

export function createWorld(scene) {
  const colliders = [];
  const occluders = [];
  const glow = {
    lampMats: [], lampHalos: [], lampPools: [], lampBeams: [], windowMats: [], vendingMats: [], vendingHalos: [],
    poolMats: [], vendPoolMat: null, wcLampMat: null, wcHalo: null, wcPoolMat: null,
  };
  const anim = { swings: [], wisteria: [], clouds: [], birds: [], fireflies: null };

  const boxC = (x1, z1, x2, z2, sight = true, tag = '') => colliders.push({ kind: 'box', x1: Math.min(x1, x2), x2: Math.max(x1, x2), z1: Math.min(z1, z2), z2: Math.max(z1, z2), sight, tag });
  const circC = (x, z, r, sight = false, tag = '') => colliders.push({ kind: 'circle', x, z, r, sight, tag });

  // deterministic rng for scatter
  let _seed = 20270103;
  const rnd = () => { _seed = (_seed * 1664525 + 1013904223) >>> 0; return _seed / 4294967296; };

  // ------------------------------------------------ material helpers
  const matCache = new Map();
  function M(color, o = {}) {
    const key = color + '|' + (o.rough ?? 0.85) + '|' + (o.metal ?? 0.02) + '|' + (o.emissive ?? 0) + '|' + (o.ei ?? 1) + '|' + (o.opacity ?? 1) + '|' + (o.map ? 'm' : '') + (o.flat ? 'f' : '') + (o.side ?? '') + (o.decal ? 'd' : '');
    if (matCache.has(key)) return matCache.get(key);
    const m = new THREE.MeshStandardMaterial({
      color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0.02,
      emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 1,
      transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1,
      map: o.map || null, side: o.side ?? THREE.FrontSide,
      flatShading: !!o.flat,
    });
    if (o.decal) { m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    matCache.set(key, m);
    return m;
  }
  function mesh(parent, geo, material, x = 0, y = 0, z = 0, opt = {}) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    if (opt.rx) m.rotation.x = opt.rx;
    if (opt.ry) m.rotation.y = opt.ry;
    if (opt.rz) m.rotation.z = opt.rz;
    if (opt.sx || opt.sy || opt.sz) m.scale.set(opt.sx ?? 1, opt.sy ?? 1, opt.sz ?? 1);
    m.castShadow = opt.cast !== false;
    m.receiveShadow = opt.receive !== false;
    parent.add(m);
    return m;
  }
  const B = (p, w, h, d, material, x, y, z, opt) => mesh(p, new THREE.BoxGeometry(w, h, d), material, x, y, z, opt);
  const CY = (p, rt, rb, h, material, x, y, z, opt) => mesh(p, new THREE.CylinderGeometry(rt, rb, h, opt?.seg ?? 14), material, x, y, z, opt);
  const SP = (p, r, material, x, y, z, opt) => mesh(p, new THREE.SphereGeometry(r, opt?.ws ?? 14, opt?.hs ?? 10), material, x, y, z, opt);
  // small un-shadowed detail
  const D = (p, geo, material, x, y, z, opt) => mesh(p, geo, material, x, y, z, { ...opt, cast: false });

  const world = new THREE.Group();
  scene.add(world);

  // ================================================ SKY & LIGHTS
  const skyCanvas = document.createElement('canvas'); skyCanvas.width = 128; skyCanvas.height = 512;
  const skyTex = new THREE.CanvasTexture(skyCanvas); skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(175, 32, 20), skyMat);
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  // stars
  const starGeo = new THREE.BufferGeometry();
  {
    const arr = [];
    for (let i = 0; i < 420; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.random() * Math.PI * 0.44;
      arr.push(Math.cos(th) * Math.cos(ph) * 166, Math.sin(ph) * 166 + 6, Math.sin(th) * Math.cos(ph) * 166);
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  }
  const starMat = new THREE.PointsMaterial({ color: 0xf4f7ff, size: 2.0, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false, toneMapped: false });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  const glowTex = makeTex(128, 128, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.28, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  const sunSpriteMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const sunDisc = new THREE.Sprite(sunSpriteMat); sunDisc.scale.setScalar(30); scene.add(sunDisc);
  const sunCore = new THREE.Mesh(new THREE.CircleGeometry(0.5, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false, transparent: true }));
  scene.add(sunCore);
  // wide horizon glow on the sun side (sunset / sunrise band)
  const horGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffb066, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const horGlow = new THREE.Sprite(horGlowMat); horGlow.position.set(0, 10, -150); horGlow.scale.set(220, 70, 1); scene.add(horGlow);
  glow.horGlowMat = horGlowMat;

  // clouds: layered lit top + shaded underside (soft, fluffy, drifting)
  const cloudLitMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false });
  const cloudShadeMat = new THREE.MeshBasicMaterial({ color: 0xb6d4ee, fog: false, toneMapped: false });
  glow.cloudLitMat = cloudLitMat; glow.cloudShadeMat = cloudShadeMat;
  const cloudGroup = new THREE.Group(); scene.add(cloudGroup);
  {
    const spots = [[-78, 50, -105, 1.6], [-28, 58, -118, 2.0], [36, 48, -108, 1.5], [92, 55, -64, 1.8], [-106, 46, -44, 1.5],
      [6, 68, -130, 2.3], [116, 58, 22, 1.5], [-92, 62, 58, 1.7], [70, 54, 84, 1.6], [-46, 60, 96, 1.8], [-128, 54, 4, 1.7], [136, 64, -6, 1.9]];
    const sph = new THREE.SphereGeometry(1, 10, 7);
    for (const [x, y, z, s] of spots) {
      const g = new THREE.Group();
      const litParts = [[0, 0.4, 0, 9, 4.2, 5], [-8, -0.4, 0, 6.5, 3.2, 4.2], [8, -0.2, 0.4, 7, 3.4, 4.4], [3, 1.9, -0.6, 6.2, 3.6, 4], [-3, 2.6, 0.8, 4.6, 2.8, 3.4]];
      const shadeParts = [[-7, -1.3, 0.2, 5.8, 2.0, 3.8], [7.4, -1.1, 0.6, 6.2, 2.1, 4.0], [0, -1.5, 0.6, 7.6, 2.1, 4.2]];
      for (const [px, py, pz, sx, sy, sz] of litParts) { const m = new THREE.Mesh(sph, cloudLitMat); m.position.set(px, py, pz); m.scale.set(sx, sy, sz); g.add(m); }
      for (const [px, py, pz, sx, sy, sz] of shadeParts) { const m = new THREE.Mesh(sph, cloudShadeMat); m.position.set(px, py, pz); m.scale.set(sx, sy, sz); g.add(m); }
      g.position.set(x, y, z); g.scale.setScalar(s);
      cloudGroup.add(g);
      anim.clouds.push({ g, baseX: x, speed: 0.45 + Math.random() * 0.4 });
    }
  }

  const hemi = new THREE.HemisphereLight(0xffffff, 0x88aa66, 1.1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -33; sun.shadow.camera.right = 33; sun.shadow.camera.top = 29; sun.shadow.camera.bottom = -29;
  sun.shadow.camera.near = 4; sun.shadow.camera.far = 125;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.028; sun.shadow.radius = 2.4;
  scene.add(sun); scene.add(sun.target);
  const fill = new THREE.DirectionalLight(0xcfe6ff, 0.45); scene.add(fill);

  scene.fog = new THREE.Fog(0xd8efff, 52, 150);

  // ================================================ GROUND
  // ---- grass (higher-res blades + subtle mowing bands)
  const grassTex = makeTex(512, 512, (x, w, h) => {
    x.fillStyle = '#78c058'; x.fillRect(0, 0, w, h);
    // soft large mottling
    for (let i = 0; i < 26; i++) {
      const cx = Math.random() * w, cy = Math.random() * h, r = 40 + Math.random() * 90;
      const g = x.createRadialGradient(cx, cy, 2, cx, cy, r);
      const c = ['#6db650', '#86cb64', '#71bb55', '#8fd06c'][(Math.random() * 4) | 0];
      g.addColorStop(0, c); g.addColorStop(1, 'rgba(120,192,88,0)');
      x.globalAlpha = 0.4; x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    x.globalAlpha = 1;
    // mowing bands
    for (let i = 0; i < 8; i++) {
      x.fillStyle = i % 2 ? 'rgba(255,255,255,0.045)' : 'rgba(20,70,20,0.045)';
      x.fillRect(0, i * 64, w, 64);
    }
    // blades
    for (let i = 0; i < 9000; i++) {
      const gx = Math.random() * w, gy = Math.random() * h;
      x.fillStyle = ['#66ab49', '#74b853', '#8ad066', '#94d86f', '#5fa344', '#a1de7c', '#4f9640'][(Math.random() * 7) | 0];
      x.globalAlpha = 0.28 + Math.random() * 0.35;
      const len = 2 + Math.random() * 5;
      x.fillRect(gx, gy, 1.6, len);
      if (Math.random() < 0.25) x.fillRect(gx + 1.5, gy + 1, 1.4, len * 0.7);
    }
    // tiny clover dots
    x.globalAlpha = 0.3;
    for (let i = 0; i < 160; i++) { x.fillStyle = '#4b9440'; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 1.2 + Math.random() * 1.8, 0, 6.3); x.fill(); }
    x.globalAlpha = 1;
  }, { repeat: [44, 44], aniso: 8 });
  const grass = mesh(world, new THREE.PlaneGeometry(260, 260), M(0xffffff, { map: grassTex, rough: 1 }), 0, 0, 0, { rx: -Math.PI / 2, cast: false });
  grass.receiveShadow = true;

  // ---- large soft lawn variation patches (break up the repeat)
  {
    const blotchTex = makeTex(128, 128, (x, w, h) => {
      const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.6, 'rgba(255,255,255,0.2)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
    const tint = [0x9ad36b, 0x67a94a, 0xa9d97a, 0x5d9c45];
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2 + 0.4, r = 12.5 + (i % 3) * 3.2;
      const px = Math.cos(a) * r * 1.25, pz = Math.sin(a) * r * 0.92;
      const s = 12 + (i % 4) * 4;
      mesh(world, new THREE.PlaneGeometry(s, s * 0.8), new THREE.MeshBasicMaterial({ map: blotchTex, color: tint[i % 4], transparent: true, opacity: 0.42, depthWrite: false }), px, 0.006, pz, { rx: -Math.PI / 2, cast: false, receive: false });
    }
  }

  // ---- plaza sand + chalk art (2048: richer grains, scuffs, worn chalk)
  const chalkTex = makeTex(2048, 2048, (x, w, h) => {
    const S = 2048 / (PARK.plazaR * 2);
    const px = wx => 1024 + wx * S, py = wz => 1024 + wz * S;
    // sand base
    const g = x.createRadialGradient(1024, 1024, 120, 1024, 1024, 1024);
    g.addColorStop(0, '#f8e9c0'); g.addColorStop(0.68, '#f1dcab'); g.addColorStop(1, '#e6cd97');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    // sand grain
    for (let i = 0; i < 16000; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 1010;
      x.fillStyle = ['#e3c98f', '#fcf1d2', '#d9bd84', '#f9edc6', '#d0b379', '#fff6dd'][(Math.random() * 6) | 0];
      x.globalAlpha = 0.26 + Math.random() * 0.22;
      x.beginPath(); x.arc(1024 + Math.cos(a) * r, 1024 + Math.sin(a) * r, 0.8 + Math.random() * 2.6, 0, Math.PI * 2); x.fill();
    }
    x.globalAlpha = 1;
    // raked scuff arcs & faint footprints around the circle
    for (let i = 0; i < 46; i++) {
      const a0 = Math.random() * Math.PI * 2, r = 130 + Math.random() * 720;
      x.strokeStyle = Math.random() < 0.5 ? 'rgba(160,130,85,0.14)' : 'rgba(255,248,225,0.2)';
      x.lineWidth = 3 + Math.random() * 5;
      x.beginPath(); x.arc(1024, 1024, r, a0, a0 + 0.25 + Math.random() * 0.5); x.stroke();
    }
    for (let i = 0; i < 70; i++) {
      const fx = 1024 + (Math.random() - 0.5) * 1500, fy = 1024 + (Math.random() - 0.5) * 1500, r = 160 + Math.random() * 760;
      if (Math.hypot(fx - 1024, fy - 1024) < 300) continue;
      x.save(); x.translate(fx, fy); x.rotate(Math.random() * 6.28);
      x.fillStyle = 'rgba(150,118,74,0.12)'; x.beginPath(); x.ellipse(0, 0, r > 0 ? 9 : 9, 18, 0, 0, 6.3); x.fill();
      x.fillStyle = 'rgba(255,246,220,0.12)'; x.beginPath(); x.ellipse(0, 10, 8, 9, 0, 0, 6.3); x.fill();
      x.restore();
    }
    // ---- chalk: center circle (r = 2.8m) with worn, layered strokes
    const cx = px(0), cy = py(0), cr = 2.8 * S;
    x.lineCap = 'round';
    x.strokeStyle = 'rgba(120, 96, 60, 0.2)'; x.lineWidth = 26;
    x.beginPath(); x.arc(cx, cy, cr + 2, 0, Math.PI * 2); x.stroke();
    for (let k = 0; k < 5; k++) {
      x.strokeStyle = `rgba(255,255,255,${0.4 + k * 0.12})`;
      x.lineWidth = 10 + k * 4;
      x.setLineDash([200 + k * 60, 12 + k * 6]);
      x.lineDashOffset = k * 77;
      x.beginPath(); x.arc(cx, cy, cr + (k - 2) * 6.4, 0.15 * k, Math.PI * 2 + 0.15 * k); x.stroke();
    }
    x.setLineDash([]); x.lineDashOffset = 0;
    // inner ring
    x.strokeStyle = 'rgba(255,255,255,0.86)'; x.lineWidth = 10;
    x.beginPath(); x.arc(cx, cy, 0.85 * S, 0, Math.PI * 2); x.stroke();
    // sun-burst tick marks inside circle
    x.strokeStyle = 'rgba(255,255,255,0.82)'; x.lineWidth = 10;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      x.beginPath();
      x.moveTo(cx + Math.cos(a) * 1.05 * S, cy + Math.sin(a) * 1.05 * S);
      x.lineTo(cx + Math.cos(a) * 1.45 * S, cy + Math.sin(a) * 1.45 * S);
      x.stroke();
    }
    // 4 chalk arrows pointing at the can
    x.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 4; i++) {
      x.save(); x.translate(cx, cy); x.rotate(i * Math.PI / 2 + Math.PI / 4);
      x.beginPath(); x.moveTo(0, -2.15 * S); x.lineTo(-28, -1.85 * S); x.lineTo(-8, -1.83 * S); x.lineTo(-8, -1.58 * S); x.lineTo(8, -1.58 * S); x.lineTo(8, -1.83 * S); x.lineTo(28, -1.85 * S); x.closePath(); x.fill();
      x.restore();
    }
    // ---- chalk: prison box (west of circle)
    const bx1 = px(PRISON.x1), bx2 = px(PRISON.x2), bz1 = py(PRISON.z1), bz2 = py(PRISON.z2);
    x.fillStyle = 'rgba(214,60,60,0.13)'; x.fillRect(bx1, bz1, bx2 - bx1, bz2 - bz1);
    x.strokeStyle = 'rgba(255,235,150,0.92)'; x.lineWidth = 22;
    x.setLineDash([84, 24]); x.strokeRect(bx1, bz1, bx2 - bx1, bz2 - bz1);
    x.setLineDash([]);
    x.strokeStyle = 'rgba(255,120,110,0.9)'; x.lineWidth = 10; x.strokeRect(bx1 + 26, bz1 + 26, bx2 - bx1 - 52, bz2 - bz1 - 52);
    // hatch
    x.save(); x.beginPath(); x.rect(bx1 + 28, bz1 + 28, bx2 - bx1 - 56, bz2 - bz1 - 56); x.clip();
    x.strokeStyle = 'rgba(220,70,70,0.22)'; x.lineWidth = 10;
    for (let k = -600; k < 900; k += 34) { x.beginPath(); x.moveTo(bx1 + k, bz1); x.lineTo(bx1 + k + 320, bz2); x.stroke(); }
    x.restore();
    // chalk text 捕虜
    x.fillStyle = 'rgba(225,60,60,0.92)';
    x.font = `900 ${Math.round(1.05 * S)}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('捕', (bx1 + bx2) / 2, (bz1 + bz2) / 2 - 0.78 * S);
    x.fillText('虜', (bx1 + bx2) / 2, (bz1 + bz2) / 2 + 0.42 * S);
    x.font = `900 ${Math.round(0.42 * S)}px ${FONT}`;
    x.fillStyle = 'rgba(225,60,60,0.85)';
    x.fillText('SOS', (bx1 + bx2) / 2, bz2 - 0.42 * S);
    // chalk labels
    x.fillStyle = 'rgba(255,255,255,0.85)';
    x.font = `800 ${Math.round(0.36 * S)}px ${FONT}`;
    x.fillText('けんけんぱ', px(4.6), py(6.3));
    // hopscotch squares
    x.strokeStyle = 'rgba(255,255,255,0.8)'; x.lineWidth = 10;
    const hs = 0.5 * S; const hx = px(4.15), hy = py(5.0);
    for (let i = 0; i < 4; i++) {
      x.strokeRect(hx + (i === 1 ? -hs : (i === 3 ? hs * 0.5 : 0)), hy - i * hs * 0.98 + (i === 3 ? -hs * 0.5 : 0), hs, hs);
    }
    x.fillStyle = 'rgba(255,255,255,0.85)';
    x.font = `900 ${Math.round(0.34 * S)}px ${FONT}`;
    x.fillText('1', px(4.4), py(5.28)); x.fillText('2', px(4.4), py(4.78)); x.fillText('3', px(4.4), py(4.25)); x.fillText('4', px(4.4), py(3.75));
    // chalk sun doodle (NE)
    x.strokeStyle = 'rgba(255,235,120,0.85)'; x.lineWidth = 10;
    x.beginPath(); x.arc(px(4.8), py(-5.4), 0.36 * S, 0, Math.PI * 2); x.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      x.beginPath();
      x.moveTo(px(4.8) + Math.cos(a) * 0.5 * S, py(-5.4) + Math.sin(a) * 0.5 * S);
      x.lineTo(px(4.8) + Math.cos(a) * 0.72 * S, py(-5.4) + Math.sin(a) * 0.72 * S); x.stroke();
    }
    // small chalk stars
    for (const [sx, sz, sc] of [[-3.2, -5.0, 0.3], [3.4, -6.4, 0.24], [-6.6, 5.2, 0.26], [6.2, 2.4, 0.22]]) {
      x.strokeStyle = 'rgba(255,255,255,0.7)'; x.lineWidth = 8;
      x.beginPath();
      for (let i = 0; i < 5; i++) {
        const a1 = -Math.PI / 2 + i * Math.PI * 2 / 5, a2 = a1 + Math.PI / 5;
        const p1 = [px(sx) + Math.cos(a1) * sc * S, py(sz) + Math.sin(a1) * sc * S];
        const p2 = [px(sx) + Math.cos(a2) * sc * S * 0.45, py(sz) + Math.sin(a2) * sc * S * 0.45];
        if (i === 0) x.moveTo(p1[0], p1[1]); else x.lineTo(p1[0], p1[1]);
        x.lineTo(p2[0], p2[1]);
      }
      x.closePath(); x.stroke();
    }
    // ---- chalk wear: erode with sand-coloured speckles & smudges so lines look scuffed in
    for (let i = 0; i < 9000; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 1010;
      x.fillStyle = ['rgba(245,228,190,0.5)', 'rgba(236,214,170,0.45)', 'rgba(250,238,208,0.4)'][(Math.random() * 3) | 0];
      x.globalAlpha = 0.25 + Math.random() * 0.4;
      x.beginPath(); x.arc(1024 + Math.cos(a) * r, 1024 + Math.sin(a) * r, 1 + Math.random() * 3.4, 0, Math.PI * 2); x.fill();
    }
    x.globalAlpha = 1;
    // outer rim soft dirt
    const rg = x.createRadialGradient(1024, 1024, 880, 1024, 1024, 1024);
    rg.addColorStop(0, 'rgba(150,112,62,0)'); rg.addColorStop(1, 'rgba(140,104,56,0.28)');
    x.fillStyle = rg; x.fillRect(0, 0, w, h);
  }, { aniso: 8 });
  const plazaMat = new THREE.MeshStandardMaterial({ map: chalkTex, roughness: 0.93, metalness: 0 });
  const plaza = mesh(world, new THREE.CircleGeometry(PARK.plazaR, 80), plazaMat, 0, 0.025, 0, { rx: -Math.PI / 2, cast: false });
  plaza.receiveShadow = true;

  // sand dust ring that softens the grass/plaza boundary
  {
    const dustTex = makeTex(512, 512, (x, w, h) => {
      const g = x.createRadialGradient(256, 256, 180, 256, 256, 252);
      g.addColorStop(0.0, 'rgba(241,222,168,0)');
      g.addColorStop(0.42, 'rgba(243,226,178,0.62)');
      g.addColorStop(0.55, 'rgba(238,220,170,0.34)');
      g.addColorStop(0.78, 'rgba(236,218,168,0.12)');
      g.addColorStop(1.0, 'rgba(236,218,168,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      // sandy grit around the edge
      for (let i = 0; i < 900; i++) {
        const a = Math.random() * Math.PI * 2, r = 150 + Math.random() * 90;
        x.fillStyle = 'rgba(244,228,182,0.5)'; x.globalAlpha = 0.35;
        x.beginPath(); x.arc(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, 1 + Math.random() * 2.2, 0, 6.3); x.fill();
      }
    });
    const dustTex2 = dustTex;
    // full circle plane with the radial alpha texture (soft sand fade onto the grass)
    mesh(world, new THREE.PlaneGeometry(10.9 * 2, 10.9 * 2), new THREE.MeshBasicMaterial({ map: dustTex2, transparent: true, depthWrite: false, toneMapped: true }), 0, 0.017, 0, { rx: -Math.PI / 2, cast: false, receive: false });
  }

  // ---- stone curb ring around the plaza (instanced, slight variation)
  {
    const N = 46, R = PARK.plazaR + 0.52;
    const curbGeo = new THREE.BoxGeometry(1.04, 0.11, 0.5);
    const curbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0 });
    const inst = new THREE.InstancedMesh(curbGeo, curbMat, N);
    const d = new THREE.Object3D(); const col = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      d.position.set(Math.sin(a) * R, 0.045 + rnd() * 0.008, Math.cos(a) * R);
      d.rotation.set(0, a, 0);
      d.scale.set(1, 0.9 + rnd() * 0.25, 1);
      d.updateMatrix(); inst.setMatrixAt(i, d.matrix);
      const t = 0.78 + rnd() * 0.16; col.setRGB(t, t * 0.985, t * 0.93); inst.setColorAt(i, col);
    }
    inst.receiveShadow = true; inst.castShadow = false;
    inst.instanceMatrix.needsUpdate = true;
    world.add(inst);
  }

  // ================================================ BUSHES (visual puffs)
  const leafMats = [M(0x4fae4a, { rough: 0.92 }), M(0x63bd55, { rough: 0.92 }), M(0x3f9a45, { rough: 0.92 }), M(0x7acb63, { rough: 0.92 })];
  function bushPuffs(zone, seed = 1) {
    const g = new THREE.Group();
    const cx = (zone.x1 + zone.x2) / 2, cz = (zone.z1 + zone.z2) / 2;
    const rx = (zone.x2 - zone.x1) / 2, rz = (zone.z2 - zone.z1) / 2;
    let s = seed * 9301 + 49297;
    const rndb = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    const n = Math.max(7, Math.round(rx * rz * 6.4));
    for (let i = 0; i < n; i++) {
      const a = rndb() * Math.PI * 2, r = Math.sqrt(rndb()) * 0.82;
      const px = cx + Math.cos(a) * r * rx, pz = cz + Math.sin(a) * r * rz;
      const rad = 0.34 + rndb() * 0.28;
      const m = SP(g, rad, leafMats[(rndb() * leafMats.length) | 0], px, 0.3 + rndb() * 0.46, pz, { ws: 9, hs: 7, sy: 0.86 });
      m.receiveShadow = false;
      // darker underside leaf clump for depth
      if (rndb() < 0.5) SP(g, rad * 0.8, M(0x2f7d38, { rough: 0.96 }), px + (rndb() - 0.5) * 0.2, 0.16 + rndb() * 0.14, pz + (rndb() - 0.5) * 0.2, { ws: 8, hs: 6, sy: 0.8, cast: false });
    }
    // tiny blossoms
    for (let i = 0; i < 5; i++) {
      const bx = cx + (rndb() - 0.5) * rx * 1.3, bz = cz + (rndb() - 0.5) * rz * 1.3;
      SP(g, 0.062, M([0xfff2a8, 0xffa8c8, 0xffffff, 0xffd1e0][i % 4], { rough: 0.7 }), bx, 0.98 + rndb() * 0.12, bz, { ws: 6, hs: 5, cast: false });
    }
    world.add(g);
    return g;
  }
  for (let i = 0; i < BUSH_ZONES.length; i++) {
    const z = BUSH_ZONES[i];
    if (z.id === 'trellis') continue; // wisteria trellis handled by landmark
    bushPuffs(z, i + 3);
  }

  // ================================================ LAMP POSTS (v2: lantern housings, halos, pools, soft beams)
  const lampBulbMat = new THREE.MeshStandardMaterial({ color: 0xfff3c8, emissive: 0xffd98a, emissiveIntensity: 0.2, roughness: 0.4 });
  const lampHaloMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffd485, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
  const poolTex = makeTex(256, 256, (x, w, h) => {
    const g = x.createRadialGradient(128, 128, 4, 128, 128, 126);
    g.addColorStop(0, 'rgba(255,230,160,0.92)'); g.addColorStop(0.28, 'rgba(255,216,128,0.62)');
    g.addColorStop(0.58, 'rgba(255,205,112,0.26)'); g.addColorStop(0.82, 'rgba(255,200,100,0.08)'); g.addColorStop(1, 'rgba(255,200,100,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  glow.lampBulbMat = lampBulbMat;
  const lampAngles = [0.0, Math.PI / 3, 2 * Math.PI / 3, Math.PI, 4 * Math.PI / 3, 5 * Math.PI / 3];
  for (const a of lampAngles) {
    const lx = Math.sin(a) * 9.9, lz = -Math.cos(a) * 9.9;
    const g = new THREE.Group(); g.position.set(lx, 0, lz); world.add(g);
    const postMat = M(0x35594a, { rough: 0.5, metal: 0.42 });
    const postD = M(0x254136, { rough: 0.5, metal: 0.45 });
    CY(g, 0.07, 0.105, 3.5, postMat, 0, 1.75, 0, { seg: 12 });
    CY(g, 0.2, 0.25, 0.16, postMat, 0, 0.08, 0, { seg: 12 });
    D(g, new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), postD, 0, 0.24, 0);
    D(g, new THREE.CylinderGeometry(0.095, 0.095, 0.05, 12), postD, 0, 1.2, 0);
    D(g, new THREE.CylinderGeometry(0.085, 0.085, 0.05, 12), postD, 0, 2.5, 0);
    // curved arm (two segments) + brace
    B(g, 0.42, 0.06, 0.06, postMat, 0.17, 3.5, 0);
    B(g, 0.2, 0.055, 0.055, postMat, 0.38, 3.44, 0, { rz: -0.35 });
    B(g, 0.05, 0.05, 0.05, postD, 0.16, 3.3, 0, { rz: 0.8 });
    // lantern cap + glass + bottom ring
    const bulb = mesh(g, new THREE.SphereGeometry(0.19, 16, 12), lampBulbMat, 0.45, 3.33, 0, { cast: false });
    CY(g, 0.11, 0.25, 0.13, postMat, 0.45, 3.55, 0, { seg: 12 });
    CY(g, 0.235, 0.235, 0.03, postD, 0.45, 3.46, 0, { seg: 12 });
    CY(g, 0.12, 0.16, 0.05, postD, 0.45, 3.17, 0, { seg: 12 });
    const halo = new THREE.Sprite(lampHaloMat.clone()); halo.position.set(0.45, 3.33, 0); halo.scale.setScalar(3.1); g.add(halo);
    glow.lampHalos.push(halo);
    const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const pool = mesh(g, new THREE.CircleGeometry(4.3, 32), poolMat, 0.45, 0.04, 0, { rx: -Math.PI / 2, cast: false, receive: false });
    glow.lampPools.push(pool);
    glow.poolMats.push(poolMat);
    // soft downward light cone
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, toneMapped: false });
    const beam = mesh(g, new THREE.ConeGeometry(1, 1, 18, 1, true), beamMat, 0.45, 3.3 - 1.62, 0, { sx: 1.75, sy: 3.24, sz: 1.75, cast: false, receive: false });
    beam.renderOrder = 3;
    glow.lampBeams.push(beamMat);
    circC(lx, lz, 0.14, false, 'lamp');
    glow.lampMats.push(bulb);
  }

  // ================================================ FENCE + BACKDROP
  const fenceTexBase = makeTex(128, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.strokeStyle = 'rgba(228,236,240,0.95)'; x.lineWidth = 3.4;
    for (let i = -h; i < w + h; i += 32) {
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke();
      x.beginPath(); x.moveTo(i, h); x.lineTo(i + h, 0); x.stroke();
    }
  });
  fenceTexBase.wrapS = fenceTexBase.wrapT = THREE.RepeatWrapping;
  const fencePostMat = M(0x3f6b55, { rough: 0.55, metal: 0.4 });
  const railMat = M(0x4b7a62, { rough: 0.5, metal: 0.45 });
  function fenceRun(x1, z1, x2, z2) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.round(len / 4.2);
    const dx = (x2 - x1) / len, dz = (z2 - z1) / len;
    const ang = Math.atan2(dx, dz);
    for (let i = 0; i <= n; i++) {
      const px = x1 + dx * (len * i / n), pz = z1 + dz * (len * i / n);
      CY(world, 0.05, 0.065, 2.25, fencePostMat, px, 1.125, pz, { seg: 8 });
      SP(world, 0.07, fencePostMat, px, 2.27, pz, { ws: 8, hs: 6 });
    }
    for (let i = 0; i < n; i++) {
      const segLen = len / n;
      const mx = x1 + dx * (len * (i + 0.5) / n), mz = z1 + dz * (len * (i + 0.5) / n);
      const tex = fenceTexBase.clone(); tex.needsUpdate = true; tex.repeat.set(segLen / 0.5, 2.0 / 0.5);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.28, side: THREE.DoubleSide, color: 0xcfdbe0, toneMapped: true, fog: true });
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(segLen, 2.0), mat);
      panel.position.set(mx, 1.12, mz); panel.rotation.y = ang + Math.PI / 2; panel.renderOrder = 1;
      world.add(panel);
    }
    const rail = B(world, 0.07, 0.07, len, railMat, (x1 + x2) / 2, 2.18, (z1 + z2) / 2, { cast: false });
    rail.rotation.y = ang;
    const rail2 = B(world, 0.06, 0.06, len, railMat, (x1 + x2) / 2, 0.16, (z1 + z2) / 2, { cast: false });
    rail2.rotation.y = ang;
  }
  const FX = PARK.fenceX, FZ = PARK.fenceZ;
  fenceRun(-FX, -FZ, FX, -FZ); fenceRun(FX, -FZ, FX, FZ); fenceRun(FX, FZ, -FX, FZ); fenceRun(-FX, FZ, -FX, -FZ);

  // park entrance sign (inside, near south gate)
  {
    const signTex = makeTex(512, 192, (x, w, h) => {
      x.fillStyle = '#f3e6c8'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#8a5a2b'; x.lineWidth = 12; x.strokeRect(6, 6, w - 12, h - 12);
      x.fillStyle = '#5a3a1c'; x.font = `900 76px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('こもれび公園', w / 2, 78);
      x.font = `700 30px ${FONT}`; x.fillStyle = '#8a6a44';
      x.fillText('K O M O R E B I   P A R K', w / 2, 150);
    });
    const g = new THREE.Group(); g.position.set(8.3, 0, 18.55); world.add(g);
    const wood = M(0x8a5a2b, { rough: 0.8 });
    CY(g, 0.07, 0.08, 1.85, wood, -0.95, 0.925, 0, { seg: 8 });
    CY(g, 0.07, 0.08, 1.85, wood, 0.95, 0.925, 0, { seg: 8 });
    B(g, 2.15, 0.82, 0.09, wood, 0, 1.52, 0);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.72), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.85 }));
    face.position.set(0, 1.52, -0.052); face.rotation.y = Math.PI; g.add(face);
    boxC(8.3 - 1.1, 18.42, 8.3 + 1.1, 18.7, true, 'sign');
  }

  // trash bin
  {
    const g = new THREE.Group(); g.position.set(5.6, 0, 13.6); world.add(g);
    CY(g, 0.3, 0.26, 0.78, M(0x4f8f6a, { rough: 0.6 }), 0, 0.39, 0, { seg: 14 });
    CY(g, 0.34, 0.34, 0.08, M(0x3d7253, { rough: 0.55 }), 0, 0.82, 0, { seg: 14 });
    B(g, 0.34, 0.05, 0.06, M(0x2e5a41), 0, 0.88, 0);
    D(g, new THREE.CylinderGeometry(0.33, 0.33, 0.02, 14), M(0x5fa67f, { rough: 0.6 }), 0, 0.42, 0);
    circC(5.6, 13.6, 0.34, false, 'bin');
  }

  // ================================================ LANDMARK 1: SLIDE & SANDBOX (North)
  {
    const g = new THREE.Group(); world.add(g);
    const towerX = -1.2, towerZ = -16.2;
    const wood = M(0xc98f52, { rough: 0.8 }), woodD = M(0x8f5c2e, { rough: 0.8 });
    const red = M(0xe0524b, { rough: 0.6 }), yellow = M(0xffd23f, { rough: 0.55 }), blue = M(0x4a8fe8, { rough: 0.55 }), green = M(0x58b368, { rough: 0.6 });
    const orange = M(0xf08a3c, { rough: 0.55 });
    // corridor walls (hide tunnel under the tower)
    B(g, 2.2, 1.1, 0.14, M(0xf0b84a, { rough: 0.7 }), towerX, 0.55, towerZ - 0.78);
    B(g, 2.2, 1.1, 0.14, M(0xf0b84a, { rough: 0.7 }), towerX, 0.55, towerZ + 0.72);
    B(g, 2.2, 0.08, 0.18, woodD, towerX, 1.13, towerZ - 0.78);
    B(g, 2.2, 0.08, 0.18, woodD, towerX, 1.13, towerZ + 0.72);
    // panel accents on the tunnel walls
    for (const dz of [-0.78, 0.72]) {
      D(g, new THREE.BoxGeometry(0.5, 0.5, 0.02), M(0xffd98a, { rough: 0.7 }), towerX - 0.6, 0.6, towerZ + dz + (dz < 0 ? -0.075 : 0.075));
      D(g, new THREE.BoxGeometry(0.5, 0.5, 0.02), M(0xffd98a, { rough: 0.7 }), towerX + 0.6, 0.6, towerZ + dz + (dz < 0 ? -0.075 : 0.075));
      D(g, new THREE.CylinderGeometry(0.16, 0.16, 0.02, 12), M(0x4a8fe8, { rough: 0.55 }), towerX, 0.65, towerZ + dz + (dz < 0 ? -0.08 : 0.08), { rx: Math.PI / 2 });
    }
    boxC(towerX - 1.1, towerZ - 0.86, towerX + 1.1, towerZ - 0.7, true, 'slide');
    boxC(towerX - 1.1, towerZ + 0.64, towerX + 1.1, towerZ + 0.8, true, 'slide');
    // 4 posts + platform + guard rails + roof
    for (const [sx, sz] of [[-1.02, -0.72], [1.02, -0.72], [-1.02, 0.72], [1.02, 0.72]]) {
      CY(g, 0.07, 0.075, 2.0, wood, towerX + sx, 1.0, towerZ + sz, { seg: 8 });
      D(g, new THREE.SphereGeometry(0.085, 8, 6), woodD, towerX + sx, 2.02, towerZ + sz);
    }
    B(g, 2.24, 0.13, 1.72, green, towerX, 1.96, towerZ);
    D(g, new THREE.BoxGeometry(2.3, 0.05, 1.78), M(0x469a58, { rough: 0.6 }), towerX, 1.89, towerZ);
    // guard rails around the platform (open east for the slide)
    B(g, 2.24, 0.07, 0.07, yellow, towerX, 2.42, towerZ - 0.8);
    B(g, 2.24, 0.07, 0.07, yellow, towerX, 2.42, towerZ + 0.8);
    B(g, 0.07, 0.07, 1.6, yellow, towerX - 1.08, 2.42, towerZ);
    for (const sx of [-1.08, 0]) { B(g, 0.06, 0.42, 0.06, blue, towerX + sx, 2.22, towerZ - 0.8); B(g, 0.06, 0.42, 0.06, blue, towerX + sx, 2.22, towerZ + 0.8); }
    B(g, 0.06, 0.42, 0.06, blue, towerX - 1.08, 2.22, towerZ - 0.5);
    B(g, 0.06, 0.42, 0.06, blue, towerX - 1.08, 2.22, towerZ + 0.5);
    // pyramid roof (two-tone + gold ridge + flag)
    const roof = mesh(g, new THREE.ConeGeometry(1.8, 1.05, 4), red, towerX, 3.08, towerZ, { ry: Math.PI / 4, sz: 0.8 });
    mesh(g, new THREE.ConeGeometry(1.62, 0.9, 4), orange, towerX, 3.03, towerZ, { ry: Math.PI / 4, sz: 0.8, cast: false });
    D(g, new THREE.SphereGeometry(0.11, 10, 8), yellow, towerX, 3.63, towerZ);
    D(g, new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), woodD, towerX, 3.92, towerZ);
    D(g, new THREE.BoxGeometry(0.34, 0.22, 0.02), blue, towerX + 0.18, 4.08, towerZ);
    // stairs (west side, decorative)
    for (let i = 0; i < 5; i++) B(g, 0.3, 0.36, 1.02, i % 2 ? yellow : wood, towerX - 1.62 - i * 0.27, 1.82 - i * 0.37, towerZ);
    B(g, 0.06, 1.4, 0.06, blue, towerX - 1.72, 1.1, towerZ - 0.5, { rz: 0.55 });
    B(g, 0.06, 1.4, 0.06, blue, towerX - 1.72, 1.1, towerZ + 0.5, { rz: 0.55 });
    // slide chute east with side rails & landing
    B(g, 3.0, 0.09, 0.74, yellow, towerX + 1.5, 1.13, towerZ, { rz: -0.54 });
    B(g, 3.06, 0.15, 0.07, blue, towerX + 1.5, 1.13 + 0.11, towerZ - 0.38, { rz: -0.54 });
    B(g, 3.06, 0.15, 0.07, blue, towerX + 1.5, 1.13 + 0.11, towerZ + 0.38, { rz: -0.54 });
    D(g, new THREE.BoxGeometry(0.7, 0.1, 0.8), blue, towerX + 3.05, 0.12, towerZ);
    boxC(towerX + 2.3, towerZ - 0.5, towerX + 3.1, towerZ + 0.5, false, 'slide');
    // sandbox
    const sbx = 2.05, sbz = -16.0;
    B(g, 2.7, 0.14, 0.1, wood, sbx, 0.07, sbz - 1.35); B(g, 2.7, 0.14, 0.1, wood, sbx, 0.07, sbz + 1.35);
    B(g, 0.1, 0.14, 2.8, wood, sbx - 1.35, 0.07, sbz); B(g, 0.1, 0.14, 2.8, wood, sbx + 1.35, 0.07, sbz);
    for (const [cx, cz] of [[-1.36, -1.36], [1.36, -1.36], [-1.36, 1.36], [1.36, 1.36]]) B(g, 0.15, 0.19, 0.15, woodD, sbx + cx, 0.095, sbz + cz);
    mesh(g, new THREE.PlaneGeometry(2.6, 2.6), M(0xf8e7b8, { rough: 1 }), sbx, 0.04, sbz, { rx: -Math.PI / 2, cast: false });
    // sand texture ripples
    for (let i = 0; i < 7; i++) D(g, new THREE.TorusGeometry(0.16 + i * 0.02, 0.012, 4, 10, Math.PI), M(0xe6cf98, { rough: 1 }), sbx - 0.5 + (i % 3) * 0.5, 0.043, sbz + 0.5 - i * 0.18, { rx: Math.PI / 2, cast: false });
    // sand toys: bucket + shovel + sand castle + watering can
    CY(g, 0.13, 0.1, 0.22, red, sbx - 0.6, 0.15, sbz + 0.5, { seg: 10 });
    D(g, new THREE.TorusGeometry(0.12, 0.012, 5, 12, Math.PI), red, sbx - 0.6, 0.26, sbz + 0.5, { rz: 0 });
    B(g, 0.05, 0.05, 0.42, blue, sbx + 0.6, 0.1, sbz - 0.3, { ry: 0.5, rz: 0.1 });
    CY(g, 0.0, 0.22, 0.34, M(0xe9cf8a, { rough: 1 }), sbx + 0.15, 0.21, sbz + 0.1, { seg: 4 });
    CY(g, 0.0, 0.14, 0.22, M(0xe9cf8a, { rough: 1 }), sbx + 0.45, 0.15, sbz + 0.35, { seg: 4 });
    CY(g, 0.07, 0.09, 0.16, M(0x4aa36a, { rough: 0.6 }), sbx - 0.9, 0.12, sbz - 0.7, { seg: 10 });
    // spring rocker (small playground horse) near the sandbox
    {
      const rg = new THREE.Group(); rg.position.set(-4.4, 0, -13.2); rg.rotation.y = 0.7; g.add(rg);
      const coil = D(rg, new THREE.CylinderGeometry(0.07, 0.09, 0.34, 10), M(0xb8c2c8, { rough: 0.35, metal: 0.7 }), 0, 0.19, 0);
      D(rg, new THREE.CylinderGeometry(0.22, 0.24, 0.05, 14), M(0x4a8fe8, { rough: 0.6 }), 0, 0.025, 0);
      B(rg, 0.34, 0.1, 0.72, M(0xffd23f, { rough: 0.55 }), 0, 0.46, 0);
      B(rg, 0.16, 0.34, 0.16, M(0xffd23f, { rough: 0.55 }), 0, 0.62, 0.34, { rx: 0.35 });
      B(rg, 0.12, 0.12, 0.3, M(0xffd23f, { rough: 0.55 }), 0, 0.76, 0.5, { rx: -0.15 });
      D(rg, new THREE.BoxGeometry(0.16, 0.03, 0.06), red, 0, 0.82, 0.5);
      D(rg, new THREE.BoxGeometry(0.05, 0.06, 0.05), M(0x2a2d33), 0, 0.56, 0.5);
      B(rg, 0.36, 0.05, 0.06, blue, 0, 0.5, 0.1, { rx: 0 });
      B(rg, 0.06, 0.3, 0.06, M(0x9aa4ad, { rough: 0.4, metal: 0.6 }), 0, 0.66, -0.12);
      D(rg, new THREE.BoxGeometry(0.3, 0.035, 0.05), blue, 0, 0.8, -0.12);
      circC(-4.4, -13.2, 0.36, false, 'rocker');
    }
  }

  // ================================================ LANDMARK 2: RESTROOM & DRINKING FOUNTAIN (NE)
  {
    const g = new THREE.Group(); world.add(g);
    const tileTex = makeTex(128, 128, (x, w, h) => {
      x.fillStyle = '#f3ebda'; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(160,150,130,0.32)'; x.lineWidth = 2;
      for (let i = 0; i <= w; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
      for (let i = 0; i < 90; i++) { x.fillStyle = 'rgba(180,170,150,0.12)'; x.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
    });
    const wallM = new THREE.MeshStandardMaterial({ map: tileTex, color: 0xffffff, roughness: 0.85 });
    const bandM = M(0x5fb8a2, { rough: 0.75 }), roofM = M(0x5f7f76, { rough: 0.65 }), floorM = M(0xd0d4ce, { rough: 0.95 });
    const roofD = M(0x48625c, { rough: 0.6 });
    const cx = 17.0, cz = -14.2, H = 2.5, t = 0.24;
    mesh(g, new THREE.BoxGeometry(4.56, 0.1, 3.56), floorM, cx, 0.05, cz, { cast: false });
    // roof: slab + overhang trim + ridge + vents + gutter
    B(g, 5.0, 0.2, 4.0, roofM, cx, H + 0.1, cz);
    B(g, 5.16, 0.08, 4.16, roofD, cx, H + 0.02, cz);
    B(g, 4.2, 0.1, 0.5, roofD, cx, H + 0.24, cz);
    B(g, 2.0, 0.06, 0.3, M(0x8fa8a0, { rough: 0.5, metal: 0.3 }), cx, H + 0.31, cz);
    D(g, new THREE.CylinderGeometry(0.16, 0.18, 0.3, 10), M(0x8a9aa0, { rough: 0.5, metal: 0.4 }), cx - 1.5, H + 0.35, cz - 0.6);
    D(g, new THREE.CylinderGeometry(0.2, 0.2, 0.06, 10), roofD, cx - 1.5, H + 0.52, cz - 0.6);
    D(g, new THREE.CylinderGeometry(0.05, 0.05, 2.45, 8), M(0xa8b8bc, { rough: 0.45, metal: 0.5 }), cx + 2.42, 1.25, cz + 1.86); // downpipe
    D(g, new THREE.BoxGeometry(0.12, 0.12, 0.12), roofD, cx + 2.42, 0.08, cz + 1.86);
    // walls (with door gaps: south at x 15.7..16.8, west at z -15.1..-14.0)
    const addWall = (x1, z1, x2, z2) => {
      const w = Math.abs(x2 - x1), d = Math.abs(z2 - z1);
      B(g, w, H, d, wallM, (x1 + x2) / 2, H / 2, (z1 + z2) / 2);
      B(g, w + 0.02, 0.6, d + 0.02, bandM, (x1 + x2) / 2, 0.42, (z1 + z2) / 2);
      D(g, new THREE.BoxGeometry(w + 0.04, 0.06, d + 0.04), M(0x4a9c88, { rough: 0.75 }), (x1 + x2) / 2, 0.75, (z1 + z2) / 2);
      boxC(Math.min(x1, x2), Math.min(z1, z2), Math.max(x1, x2), Math.max(z1, z2), true, 'restroom');
    };
    addWall(14.78, -15.92, 19.22, -15.68);
    addWall(18.98, -15.8, 19.22, -12.6);
    addWall(14.78, -12.72, 15.7, -12.48);
    addWall(16.8, -12.72, 19.22, -12.48);
    B(g, 1.14, 0.62, 0.24, wallM, 16.25, H - 0.31, -12.6);
    B(g, 1.14, 0.1, 0.28, bandM, 16.25, H - 0.62, -12.6);
    addWall(14.78, -15.8, 15.02, -15.1);
    addWall(14.78, -14.0, 15.02, -12.6);
    B(g, 0.24, 0.62, 1.14, wallM, 14.9, H - 0.31, -14.55);
    B(g, 0.28, 0.1, 1.14, bandM, 14.9, H - 0.62, -14.55);
    // door frames
    for (const [fx1, fy1, fx2, fy2] of [[15.7, -12.48, 15.7, -12.72], [16.8, -12.48, 16.8, -12.72]]) {
      B(g, 0.07, 1.95, 0.28, M(0x4a9c88, { rough: 0.7 }), fx1, 0.975, (fy1 + fy2) / 2);
    }
    B(g, 1.18, 0.07, 0.28, M(0x4a9c88, { rough: 0.7 }), 16.25, 1.9, -12.6);
    // frosted window on east wall
    D(g, new THREE.PlaneGeometry(0.9, 0.55), M(0xbfe6f5, { rough: 0.2, emissive: 0x335566, ei: 0.3 }), 19.225, 1.6, -14.2, { ry: Math.PI / 2 });
    D(g, new THREE.BoxGeometry(0.04, 0.63, 0.98), M(0x4a9c88, { rough: 0.7 }), 19.22, 1.6, -14.2);
    // wall lamp above the south door (glows at dusk)
    const wcLampMat = new THREE.MeshStandardMaterial({ color: 0xfff3c8, emissive: 0xffd98a, emissiveIntensity: 0.2, roughness: 0.4 });
    glow.wcLampMat = wcLampMat;
    D(g, new THREE.BoxGeometry(0.34, 0.05, 0.12), roofD, 16.25, H - 0.02, -12.38);
    mesh(g, new THREE.SphereGeometry(0.1, 12, 8), wcLampMat, 16.25, H - 0.1, -12.34, { cast: false });
    D(g, new THREE.CylinderGeometry(0.14, 0.06, 0.08, 12), roofD, 16.25, H - 0.03, -12.34);
    const wcHalo = new THREE.Sprite(lampHaloMat.clone()); wcHalo.position.set(16.25, H - 0.1, -12.28); wcHalo.scale.setScalar(1.5); g.add(wcHalo);
    glow.wcHalo = wcHalo;
    const wcPoolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const wcPool = mesh(g, new THREE.CircleGeometry(1.9, 24), wcPoolMat, 16.25, 0.045, -11.6, { rx: -Math.PI / 2, cast: false, receive: false });
    glow.wcPoolMat = wcPoolMat;
    // interior: toilet + sink + mirror + pipe + ceiling light
    const white = M(0xf7f7f4, { rough: 0.45 });
    B(g, 0.5, 0.62, 0.62, white, 16.0, 0.34, -15.25);
    B(g, 0.5, 0.38, 0.16, white, 16.0, 0.72, -15.48);
    CY(g, 0.2, 0.17, 0.08, white, 16.0, 0.68, -15.24, { seg: 12 });
    D(g, new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8), M(0xc9d0d6, { rough: 0.4, metal: 0.6 }), 15.2, 1.9, -15.4);
    B(g, 0.07, 1.3, 1.2, M(0xdfe6e4, { rough: 0.6 }), 18.55, 1.3, -14.9);
    B(g, 0.62, 0.16, 0.48, M(0xe8eef0, { rough: 0.5 }), 18.55, 0.86, -13.4);
    CY(g, 0.2, 0.17, 0.1, white, 18.55, 0.98, -13.4, { seg: 12 });
    B(g, 0.05, 0.16, 0.05, M(0xbfc7cc, { rough: 0.3, metal: 0.7 }), 18.55, 1.1, -13.22);
    B(g, 0.04, 0.62, 0.62, M(0xbfe6f5, { rough: 0.2, emissive: 0x335566, ei: 0.25 }), 18.84, 1.5, -13.4);
    D(g, new THREE.BoxGeometry(0.5, 0.05, 0.5), wcLampMat, 17.0, H - 0.05, -14.2);
    // sign over south door
    const wcTex = makeTex(256, 96, (x, w, h) => {
      x.fillStyle = '#2f7fb8'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#ffffff'; x.lineWidth = 4; x.strokeRect(5, 5, w - 10, h - 10);
      x.fillStyle = '#ffffff'; x.font = `900 54px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('トイレ', w / 2, h / 2 + 4);
    });
    const wcSign = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.36), new THREE.MeshStandardMaterial({ map: wcTex, roughness: 0.6, emissive: 0x113355, emissiveIntensity: 0.3 }));
    wcSign.position.set(16.25, H - 0.26, -12.46); g.add(wcSign);
    // step mat + flower pots beside the door (decorative, no collider)
    D(g, new THREE.BoxGeometry(1.2, 0.03, 0.7), M(0x5a8f7f, { rough: 0.9 }), 16.25, 0.045, -12.12);
    for (const [px, pz, col] of [[19.05, -12.05, 0xff8fb1], [14.6, -12.1, 0xffd23f], [19.1, -16.1, 0xb388ff]]) {
      CY(g, 0.16, 0.12, 0.26, M(0xb5653a, { rough: 0.8 }), px, 0.13, pz, { seg: 10 });
      SP(g, 0.19, M(0x4fae4a, { rough: 0.95 }), px, 0.33, pz, { ws: 8, hs: 6, sy: 0.8 });
      SP(g, 0.05, M(col, { rough: 0.7 }), px + 0.06, 0.46, pz + 0.05, { ws: 6, hs: 5 });
      SP(g, 0.05, M(col, { rough: 0.7 }), px - 0.07, 0.42, pz - 0.04, { ws: 6, hs: 5 });
    }
    // drinking fountain
    const fx = 13.6, fz = -12.2;
    CY(g, 0.27, 0.32, 0.72, M(0xc9d0d4, { rough: 0.8 }), fx, 0.36, fz, { seg: 14 });
    CY(g, 0.36, 0.28, 0.14, M(0xdfe7ea, { rough: 0.5 }), fx, 0.8, fz, { seg: 16 });
    mesh(g, new THREE.CircleGeometry(0.28, 18), M(0x64d4ff, { rough: 0.15, emissive: 0x2a9bd6, ei: 0.55 }), fx, 0.88, fz, { rx: -Math.PI / 2, cast: false });
    CY(g, 0.045, 0.045, 0.36, M(0xb8c2c8, { rough: 0.3, metal: 0.7 }), fx + 0.24, 0.98, fz, { seg: 8 });
    B(g, 0.2, 0.05, 0.05, M(0xb8c2c8, { rough: 0.3, metal: 0.7 }), fx + 0.16, 1.16, fz);
    D(g, new THREE.CylinderGeometry(0.3, 0.36, 0.04, 14), M(0x9aa4ad, { rough: 0.6, metal: 0.3 }), fx, 0.03, fz);
    circC(fx, fz, 0.34, false, 'fountain');
  }

  // ================================================ LANDMARK 3: JUNGLE GYM & HORIZONTAL BARS (East)
  {
    const g = new THREE.Group(); world.add(g);
    const metalB = M(0x3f86e0, { rough: 0.45, metal: 0.45 });
    const metalY = M(0xffc93c, { rough: 0.45, metal: 0.4 });
    const metalR = M(0xe85550, { rough: 0.45, metal: 0.4 });
    const metalG = M(0x4fbf7a, { rough: 0.45, metal: 0.4 });
    const gx = 20.8, gz = 0.2, span = 1.4, H = 2.05;
    const xs = [gx - span, gx, gx + span], zs = [gz - span, gz, gz + span];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      CY(g, 0.055, 0.055, H, (i + j) % 2 ? metalB : metalY, xs[i], H / 2, zs[j], { seg: 8 });
      D(g, new THREE.SphereGeometry(0.075, 8, 6), (i + j) % 2 ? metalR : metalG, xs[i], H + 0.03, zs[j]);
      circC(xs[i], zs[j], 0.075, false, 'gym');
    }
    for (const y of [0.68, 1.36, H]) {
      for (let j = 0; j < 3; j++) {
        const bar = CY(g, 0.042, 0.042, span * 2 + 0.06, metalR, gx, y, zs[j], { seg: 8 }); bar.rotation.z = Math.PI / 2;
      }
      for (let i = 0; i < 3; i++) {
        const bar = CY(g, 0.042, 0.042, span * 2 + 0.06, metalR, xs[i], y, gz, { seg: 8 }); bar.rotation.x = Math.PI / 2;
      }
    }
    // little bell + flags on top
    SP(g, 0.09, metalY, gx, H + 0.1, gz, { ws: 8, hs: 6 });
    D(g, new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), metalB, gx - span, H + 0.25, gz - span);
    D(g, new THREE.BoxGeometry(0.3, 0.18, 0.02), metalR, gx - span + 0.16, H + 0.42, gz - span);
    D(g, new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), metalB, gx + span, H + 0.25, gz + span);
    D(g, new THREE.BoxGeometry(0.3, 0.18, 0.02), metalY, gx + span + 0.16, H + 0.42, gz + span);
    // horizontal bars (鉄棒) at z = 4.6
    const bx = 20.8, bz = 4.6;
    for (const dx of [-1.25, 0, 1.25]) {
      CY(g, 0.055, 0.065, 2.35, dx === 0 ? metalB : metalG, bx + dx, 1.175, bz, { seg: 10 });
      SP(g, 0.075, metalY, bx + dx, 2.36, bz, { ws: 8, hs: 6 });
      circC(bx + dx, bz, 0.085, false, 'bars');
    }
    const topBar = CY(g, 0.045, 0.045, 2.65, metalR, bx, 2.22, bz, { seg: 10 }); topBar.rotation.z = Math.PI / 2;
    const lowBar = CY(g, 0.042, 0.042, 1.15, metalY, bx + 0.62, 1.4, bz, { seg: 10 }); lowBar.rotation.z = Math.PI / 2;
    const midBar = CY(g, 0.042, 0.042, 1.6, metalB, bx - 0.45, 1.6, bz, { seg: 10 }); midBar.rotation.z = Math.PI / 2;
  }

  // ================================================ LANDMARK 4: BIKES & VENDING MACHINE (SE)
  {
    const g = new THREE.Group(); world.add(g);
    const vendTex = makeTex(256, 400, (x, w, h) => {
      x.fillStyle = '#f4f7fb'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#d93a35'; x.fillRect(0, 0, w, 46);
      x.fillStyle = '#ffffff'; x.font = `900 28px ${FONT}`; x.textAlign = 'center'; x.fillText('つめた〜い', w / 2, 33);
      x.fillStyle = '#e9f4ff'; x.fillRect(14, 56, w - 28, 226);
      x.strokeStyle = 'rgba(70,100,130,0.35)'; x.lineWidth = 3; x.strokeRect(14, 56, w - 28, 226);
      const cols = ['#e53935', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa', '#fdd835', '#00acc1', '#f06292'];
      let n = 0;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
        x.fillStyle = cols[n % cols.length];
        roundRect(x, 24 + c * 54, 66 + r * 70, 42, 58, 8); x.fill();
        x.fillStyle = 'rgba(255,255,255,0.55)'; x.fillRect(30 + c * 54, 72 + r * 70, 8, 44);
        x.fillStyle = '#37474f'; x.fillRect(24 + c * 54, 128 + r * 70, 42, 7);
        n++;
      }
      x.fillStyle = '#37474f'; x.fillRect(180, 296, 56, 44); x.fillStyle = '#90a4ae'; x.fillRect(190, 304, 14, 28);
      x.fillStyle = '#263238'; x.fillRect(28, 346, 130, 38);
      x.fillStyle = '#ffca28'; x.font = `800 20px ${FONT}`; x.textAlign = 'left'; x.fillText('100円', 190, 330);
    });
    const vendMat = new THREE.MeshStandardMaterial({ map: vendTex, emissiveMap: vendTex, emissive: 0xffffff, emissiveIntensity: 1.0, roughness: 0.4 });
    const machine = (vx, vz, bodyCol, topCol, signText) => {
      const bodyM = M(bodyCol, { rough: 0.42, metal: 0.25 });
      B(g, 0.8, 1.86, 1.4, bodyM, vx, 0.95, vz);
      B(g, 0.84, 0.16, 1.44, M(topCol, { rough: 0.45, metal: 0.2 }), vx, 1.92, vz);
      B(g, 0.84, 0.1, 1.44, M(0x3f444b, { rough: 0.6 }), vx, 0.055, vz);
      D(g, new THREE.BoxGeometry(0.02, 1.5, 0.12), M(topCol, { rough: 0.5 }), vx - 0.405, 0.98, vz - 0.62);
      D(g, new THREE.BoxGeometry(0.02, 1.5, 0.12), M(topCol, { rough: 0.5 }), vx - 0.405, 0.98, vz + 0.62);
      D(g, new THREE.BoxGeometry(0.82, 0.05, 1.42), M(topCol, { rough: 0.5 }), vx, 0.16, vz);
      const front = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 1.7), vendMat);
      front.position.set(vx - 0.406, 1.0, vz); front.rotation.y = -Math.PI / 2; g.add(front);
      // glowing top lightbox
      const lbTex = makeTex(256, 48, (x, w, h) => {
        x.fillStyle = '#fff8e1'; x.fillRect(0, 0, w, h);
        x.fillStyle = topCol === 0xb8352f ? '#c0392b' : '#1e6fa8'; x.fillRect(0, 0, w, h);
        x.fillStyle = '#ffffff'; x.font = `900 30px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(signText, w / 2, h / 2 + 2);
      });
      const lbMat = new THREE.MeshStandardMaterial({ map: lbTex, emissiveMap: lbTex, emissive: 0xffffff, emissiveIntensity: 0.8, roughness: 0.4 });
      const lb = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.22), lbMat); lb.position.set(vx - 0.414, 1.92, vz); lb.rotation.y = -Math.PI / 2; g.add(lb);
      glow.vendingMats.push(lbMat);
      return { bodyM };
    };
    const vx = 20.95, vz = 14.6;
    machine(vx, vz, 0xe0443f, 0xb8352f, 'つめた〜い');
    glow.vendingMats.push(vendMat);
    boxC(vx - 0.4, vz - 0.7, vx + 0.4, vz + 0.7, true, 'vending');
    // second machine (cool blue) next to it
    machine(vx, 16.12, 0x3f86c8, 0x2c669c, 'あったか〜い');
    boxC(vx - 0.4, 16.12 - 0.7, vx + 0.4, 16.12 + 0.7, true, 'vending');
    // recycle bin beside machines
    CY(g, 0.2, 0.18, 0.62, M(0xf2f2ee, { rough: 0.6 }), 20.3, 0.31, 13.55, { seg: 12 });
    D(g, new THREE.CylinderGeometry(0.21, 0.21, 0.06, 12), M(0x2f7fb8, { rough: 0.5 }), 20.3, 0.64, 13.55);
    D(g, new THREE.CylinderGeometry(0.09, 0.09, 0.02, 10), M(0x1e252c, { rough: 0.8 }), 20.3, 0.675, 13.55);
    circC(20.3, 13.55, 0.22, false, 'bin2');
    // glow sprite + ground pool in front of the machines
    const vGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xbfe8ff, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
    const vGlow = new THREE.Sprite(vGlowMat); vGlow.position.set(vx - 0.75, 1.15, 15.35); vGlow.scale.set(3.6, 3.8, 1); g.add(vGlow);
    glow.vendingHalos.push(vGlowMat);
    const vendPoolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: 0xbfe8ff, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    mesh(g, new THREE.PlaneGeometry(6.2, 6.8), vendPoolMat, vx - 1.9, 0.043, 15.35, { rx: -Math.PI / 2, cast: false, receive: false });
    glow.vendPoolMat = vendPoolMat;

    // bike rack + 4 cute bikes (row along x)
    const rackMat = M(0xb9c2c8, { rough: 0.35, metal: 0.7 });
    const rackBar = CY(g, 0.03, 0.03, 4.4, rackMat, 15.0, 0.5, 15.65, { seg: 8 }); rackBar.rotation.z = Math.PI / 2;
    const rackBar2 = CY(g, 0.03, 0.03, 4.4, rackMat, 15.0, 0.28, 15.65, { seg: 8 }); rackBar2.rotation.z = Math.PI / 2;
    for (const px of [12.8, 15.0, 17.2]) CY(g, 0.04, 0.04, 0.6, rackMat, px, 0.3, 15.65, { seg: 8 });
    const bikeCols = [0x5bc8b5, 0x4a9fe8, 0xffd23f, 0xff8fb1];
    const bikeXs = [13.2, 14.3, 15.4, 16.5];
    for (let i = 0; i < 4; i++) {
      const bg = new THREE.Group(); bg.position.set(bikeXs[i], 0, 15.55); bg.rotation.y = 0.06 * (i % 2 ? 1 : -1); g.add(bg);
      const col = M(bikeCols[i], { rough: 0.5, metal: 0.2 });
      const tire = M(0x2a2d33, { rough: 0.85 });
      for (const wz of [-0.42, 0.42]) {
        mesh(bg, new THREE.TorusGeometry(0.28, 0.04, 8, 18), tire, 0, 0.32, wz, { ry: Math.PI / 2 });
        mesh(bg, new THREE.TorusGeometry(0.2, 0.012, 6, 14), M(0xc9d0d6, { rough: 0.3, metal: 0.7 }), 0, 0.32, wz, { ry: Math.PI / 2 });
        for (let sp = 0; sp < 3; sp++) D(bg, new THREE.CylinderGeometry(0.006, 0.006, 0.4, 4), M(0xc9d0d6, { rough: 0.3, metal: 0.7 }), 0, 0.32, wz, { ry: Math.PI / 2, rx: sp * Math.PI / 3, cast: false });
      }
      const f1 = CY(bg, 0.03, 0.03, 0.72, col, 0, 0.5, 0, { seg: 8 }); f1.rotation.x = Math.PI / 2 - 0.25;
      const f2 = CY(bg, 0.028, 0.028, 0.62, col, 0, 0.6, -0.12, { seg: 8 }); f2.rotation.x = -0.55;
      const f3 = CY(bg, 0.028, 0.028, 0.5, col, 0, 0.55, 0.24, { seg: 8 }); f3.rotation.x = 0.5;
      CY(bg, 0.02, 0.02, 0.42, M(0x9aa4ad, { metal: 0.7, rough: 0.3 }), 0, 0.94, -0.36, { seg: 8, rz: Math.PI / 2 });
      B(bg, 0.18, 0.06, 0.24, M(0x3a3d44, { rough: 0.8 }), 0, 0.84, 0.1);
      B(bg, 0.3, 0.2, 0.24, M(0xf0e6c8, { rough: 0.8 }), 0, 0.76, -0.52);
      D(bg, new THREE.BoxGeometry(0.04, 0.04, 0.04), M(0xffe066, { rough: 0.4, emissive: 0x554400, ei: 0.3 }), 0, 0.74, -0.28);
      boxC(bikeXs[i] - 0.24, 15.55 - 0.68, bikeXs[i] + 0.24, 15.55 + 0.68, false, 'bike');
    }
  }

  // ================================================ LANDMARK 5: SOUTH — BENCHES, NOTICE BOARD, WISTERIA TRELLIS
  {
    const g = new THREE.Group(); world.add(g);
    const wood = M(0xc98f52, { rough: 0.8 }), woodD = M(0x7d5228, { rough: 0.8 }), greenM = M(0x3f8a5a, { rough: 0.7 });
    // --- wisteria trellis (x -2.2..2.2, z 15.1..16.95)
    const tx = [-2.1, -0.7, 0.7, 2.1], tz = [15.1, 16.95], topY = 2.36;
    for (const x of tx) for (const z of tz) {
      CY(g, 0.065, 0.078, 2.3, woodD, x, 1.15, z, { seg: 10 });
      D(g, new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10), wood, x, 0.07, z);
      circC(x, z, 0.09, false, 'trellis');
    }
    for (const z of [15.1, 16.02, 16.95]) { B(g, 4.86, 0.075, 0.09, wood, 0, topY, z); }
    for (const x of tx) { B(g, 0.09, 0.07, 2.15, wood, x, topY + 0.08, 16.02); }
    for (const x of [-1.4, 0, 1.4]) { B(g, 0.06, 0.06, 2.0, woodD, x, topY + 0.13, 16.02); }
    // wisteria canopy group (sways; hidden in overhead when player is under it)
    const wisteria = new THREE.Group(); g.add(wisteria);
    const leafM = M(0x5fb85a, { rough: 0.9 });
    const leafM2 = M(0x4a9e4c, { rough: 0.92 });
    const purple1 = M(0xa77be0, { rough: 0.85 }), purple2 = M(0xc49df0, { rough: 0.85 }), purple3 = M(0x8a5fd0, { rough: 0.85 });
    const pMats = [purple1, purple2, purple3];
    let ws = 7;
    const wrnd = () => { ws = (ws * 16807) % 2147483647; return ws / 2147483647; };
    for (let i = 0; i < 34; i++) {
      const px = -2.4 + wrnd() * 4.8, pz = 14.85 + wrnd() * 2.35;
      if (Math.abs(px) < 0.55 && pz > 15.3 && pz < 16.8) continue;
      SP(wisteria, 0.32 + wrnd() * 0.22, wrnd() > 0.42 ? (wrnd() > 0.5 ? leafM : leafM2) : pMats[(wrnd() * 3) | 0], px, topY + 0.17 + wrnd() * 0.1, pz, { ws: 8, hs: 6, sy: 0.45 });
    }
    const hangSpots = [];
    for (const x of [-2.05, -1.4, -0.72, 0.72, 1.4, 2.05]) for (const z of [15.25, 16.0, 16.8]) hangSpots.push([x, z]);
    hangSpots.push([-0.3, 15.2], [0.32, 15.22], [-0.25, 16.82], [0.3, 16.82]);
    anim.wisteria = [];
    for (let i = 0; i < hangSpots.length; i++) {
      const [hx, hz] = hangSpots[i];
      const pivot = new THREE.Group(); pivot.position.set(hx, topY - 0.02, hz); wisteria.add(pivot);
      const mat = pMats[i % 3];
      for (let k = 0; k < 4; k++) {
        SP(pivot, 0.115 - k * 0.016, mat, (k % 2 ? 0.05 : -0.04), -0.15 - k * 0.15, 0, { ws: 7, hs: 5, sy: 1.25, cast: false });
      }
      anim.wisteria.push({ pivot, phase: i * 0.7 });
    }
    occluders.push({ objs: [wisteria], mode: 'overhead', test: (x, z) => x > -2.8 && x < 2.8 && z > 14.6 && z < 17.4 });
    // --- notice board (x -5.2, z 17.7, faces north toward center)
    {
      const gx = -5.2, gz = 17.72;
      CY(g, 0.07, 0.08, 1.95, woodD, gx - 0.95, 0.975, gz, { seg: 8 });
      CY(g, 0.07, 0.08, 1.95, woodD, gx + 0.95, 0.975, gz, { seg: 8 });
      B(g, 2.1, 1.4, 0.12, greenM, gx, 1.45, gz);
      B(g, 2.3, 0.09, 0.42, M(0x8f4a3a, { rough: 0.6 }), gx, 2.2, gz, { rx: 0.12 });
      B(g, 2.2, 0.06, 0.16, woodD, gx, 0.73, gz);
      const posterTex = makeTex(512, 320, (x, w, h) => {
        x.fillStyle = '#7a5230'; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 200; i++) { x.fillStyle = 'rgba(0,0,0,0.08)'; x.fillRect(Math.random() * w, Math.random() * h, 14, 2); }
        const papers = [[26, 24, 148, 188, '#fffdf2', '町内清掃', '#2f7fbf', '日曜 8:00〜'], [192, 34, 140, 126, '#fff3c8', '夏祭り', '#e0602a', '盆踊り大会'], [348, 22, 140, 190, '#ecf8ee', '迷いネコ', '#3a8a4a', 'さがしています'], [196, 178, 128, 112, '#ffe9ef', 'ラジオ体操', '#c84a7a', '毎朝 6:30']];
        for (const [px, py, pw, ph, bg, title, tc, sub] of papers) {
          x.fillStyle = bg; x.fillRect(px, py, pw, ph);
          x.strokeStyle = 'rgba(0,0,0,0.12)'; x.lineWidth = 2; x.strokeRect(px, py, pw, ph);
          x.fillStyle = tc; x.font = `900 26px ${FONT}`; x.textAlign = 'center'; x.fillText(title, px + pw / 2, py + 40);
          x.fillStyle = '#555'; x.font = `700 17px ${FONT}`; x.fillText(sub, px + pw / 2, py + 70);
          x.strokeStyle = tc; x.lineWidth = 3;
          for (let l = 0; l < 3; l++) { x.beginPath(); x.moveTo(px + 16, py + 94 + l * 18); x.lineTo(px + pw - 16, py + 94 + l * 18); x.stroke(); }
        }
        for (const [px, py] of [[96, 34], [258, 44], [416, 32], [258, 190]]) { x.fillStyle = '#e04a4a'; x.beginPath(); x.arc(px, py, 6, 0, 6.3); x.fill(); }
      });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.22), new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.85 }));
      face.position.set(gx, 1.45, gz - 0.065); face.rotation.y = Math.PI; g.add(face);
      boxC(gx - 1.05, gz - 0.1, gx + 1.05, gz + 0.12, true, 'notice');
    }
    // --- benches (with slats + arm rests)
    const benchAt = (bx, bz, ry) => {
      const bg = new THREE.Group(); bg.position.set(bx, 0, bz); bg.rotation.y = ry; g.add(bg);
      B(bg, 1.55, 0.08, 0.44, wood, 0, 0.45, 0);
      for (let i = 0; i < 3; i++) B(bg, 1.56, 0.075, 0.12, wood, 0, 0.72 + i * 0.1, 0.27 + i * 0.022, { rx: -0.12 });
      for (const sx of [-0.62, 0.62]) {
        B(bg, 0.09, 0.45, 0.42, M(0x4a4f57, { rough: 0.5, metal: 0.4 }), sx, 0.22, 0);
        B(bg, 0.09, 0.42, 0.07, M(0x4a4f57, { rough: 0.5, metal: 0.4 }), sx, 0.72, 0.27);
        D(bg, new THREE.BoxGeometry(0.09, 0.05, 0.48), M(0x4a4f57, { rough: 0.5, metal: 0.4 }), sx, 0.66, 0.02);
      }
      boxC(bx - 0.8, bz - 0.3, bx + 0.8, bz + 0.3, false, 'bench');
    };
    benchAt(-3.5, 13.35, 0);
    benchAt(3.5, 13.35, 0);
    benchAt(-7.4, 15.4, -Math.PI / 2);
    colliders.pop();
    boxC(-7.7, 15.4 - 0.8, -7.1, 15.4 + 0.8, false, 'bench');
  }

  // ================================================ LANDMARK 6: L-SHAPED HEDGES (SW)
  {
    const g = new THREE.Group(); world.add(g);
    const hedgeTex = makeTex(256, 256, (x, w, h) => {
      x.fillStyle = '#3d9744'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        x.fillStyle = ['#4fae4a', '#63bd55', '#358a3d', '#7acb63', '#2e7d37', '#8fd676'][(Math.random() * 6) | 0];
        x.globalAlpha = 0.75;
        const r = 2 + Math.random() * 5;
        x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, r, r * 0.6, Math.random() * 3, 0, 6.3); x.fill();
      }
      x.globalAlpha = 1;
      // little light leaf highlights
      for (let i = 0; i < 120; i++) { x.fillStyle = 'rgba(190,240,150,0.5)'; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 0, 6.3); x.fill(); }
    }, { repeat: [2, 1], aniso: 4 });
    const hedgeM = new THREE.MeshStandardMaterial({ map: hedgeTex, roughness: 0.95 });
    const hedgeMat2 = new THREE.MeshStandardMaterial({ map: hedgeTex.clone(), roughness: 0.95 });
    hedgeMat2.map.repeat.set(1, 2); hedgeMat2.map.needsUpdate = true;
    const addHedge = (x1, z1, x2, z2, horizontal) => {
      const w = x2 - x1, d = z2 - z1, h = 1.32;
      B(g, w, h, d, horizontal ? hedgeM : hedgeMat2, (x1 + x2) / 2, h / 2, (z1 + z2) / 2);
      D(g, new THREE.BoxGeometry(w + 0.04, 0.16, d + 0.04), M(0x2f7a37, { rough: 0.95 }), (x1 + x2) / 2, 0.1, (z1 + z2) / 2);
      const n = Math.round((horizontal ? w : d) / 0.5);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const px = horizontal ? x1 + w * t : (x1 + x2) / 2;
        const pz = horizontal ? (z1 + z2) / 2 : z1 + d * t;
        SP(g, 0.4, leafMats[(i % 4)], px, h - 0.05, pz, { ws: 8, hs: 6, sy: 0.55 });
        if (i % 2 === 0) SP(g, 0.3, M(0x7acb63, { rough: 0.9 }), px + (horizontal ? 0.1 : 0), h + 0.06, pz + (horizontal ? 0 : 0.1), { ws: 7, hs: 5, sy: 0.6, cast: false });
      }
      // tiny white flowers tucked in the hedge
      for (let i = 0; i < 3; i++) {
        const t = (i + 0.5) / 3;
        const fx = horizontal ? x1 + w * t : x1 + 0.1, fz = horizontal ? z1 + 0.1 : z1 + d * t;
        SP(g, 0.045, M(0xfff6d8, { rough: 0.7 }), fx, 0.75 + (i % 2) * 0.2, fz, { ws: 5, hs: 4, cast: false });
      }
      boxC(x1, z1, x2, z2, true, 'hedge');
    };
    addHedge(-20.5, 14.2, -16.9, 14.95, true);
    addHedge(-20.5, 11.3, -19.75, 14.2, false);
    addHedge(-16.3, 10.75, -12.7, 11.5, true);
    addHedge(-13.45, 11.5, -12.7, 14.5, false);
    addHedge(-11.2, 14.7, -8.2, 15.4, true);
  }

  // ================================================ LANDMARK 7: STORAGE SHED & TIRE JUMPS (West)
  {
    const g = new THREE.Group(); world.add(g);
    const corrTex = makeTex(256, 256, (x, w, h) => {
      x.fillStyle = '#a8bcc6'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < w; i += 16) {
        x.fillStyle = 'rgba(255,255,255,0.24)'; x.fillRect(i, 0, 3, h);
        x.fillStyle = 'rgba(40,60,70,0.24)'; x.fillRect(i + 8, 0, 3, h);
      }
      for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(150,90,60,0.18)'; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 3 + Math.random() * 8, 0, 6.3); x.fill(); }
      x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(0, 0, w, 8);
    }, { repeat: [1, 2] });
    const corrM = new THREE.MeshStandardMaterial({ map: corrTex, roughness: 0.6, metalness: 0.25 });
    const wood = M(0x9a6a3a, { rough: 0.85 }), woodD = M(0x6f4a26, { rough: 0.85 });
    const sx1 = -22.4, sx2 = -19.8, sz1 = -1.6, sz2 = 2.4, H = 2.3;
    B(g, 0.24, H, 4.0, corrM, sx1 + 0.12, H / 2, (sz1 + sz2) / 2);
    B(g, 0.24, H, 4.0, corrM, sx2 - 0.12, H / 2, (sz1 + sz2) / 2);
    // vertical batten strips on corrugated walls
    for (let i = 0; i < 5; i++) {
      D(g, new THREE.BoxGeometry(0.04, H, 0.07), woodD, sx1 - 0.0, H / 2, sz1 + 0.4 + i * 0.8);
      D(g, new THREE.BoxGeometry(0.04, H, 0.07), woodD, sx2 + 0.0, H / 2, sz1 + 0.4 + i * 0.8);
    }
    boxC(sx1, sz1, sx1 + 0.24, sz2, true, 'shed');
    boxC(sx2 - 0.24, sz1, sx2, sz2, true, 'shed');
    const beamM = woodD;
    B(g, 2.6, 0.16, 0.14, beamM, (sx1 + sx2) / 2, H - 0.05, sz1 + 0.05);
    B(g, 2.6, 0.16, 0.14, beamM, (sx1 + sx2) / 2, H - 0.05, sz2 - 0.05);
    // gable roof (two tilted corrugated slabs + ridge + rafters)
    const roofM = M(0x5f86a3, { rough: 0.6, metal: 0.25 });
    const roofD = M(0x486b86, { rough: 0.6, metal: 0.25 });
    B(g, 1.78, 0.08, 4.56, roofM, -21.55, 2.87, 0.4, { rz: 0.52 });
    B(g, 1.78, 0.08, 4.56, roofM, -20.65, 2.87, 0.4, { rz: -0.52 });
    B(g, 0.14, 0.14, 4.62, beamM, -21.1, 3.35, 0.4);
    for (let i = 0; i < 5; i++) {
      B(g, 0.06, 0.05, 0.24, roofD, -21.55, 2.83 + (i - 2) * 0.005, sz1 + i * 0.95, { rz: 0.52 });
    }
    mesh(g, new THREE.PlaneGeometry(2.6, 4.0), M(0xb5b0a4, { rough: 1 }), (sx1 + sx2) / 2, 0.03, 0.4, { rx: -Math.PI / 2, cast: false });
    // shelf with clutter
    const shelfX = sx1 + 0.5;
    B(g, 0.46, 1.55, 1.2, wood, shelfX, 0.775, 0.4);
    for (const y of [0.42, 0.92, 1.42]) B(g, 0.5, 0.05, 1.25, woodD, shelfX, y, 0.4);
    boxC(sx1 + 0.24, 0.4 - 0.62, shelfX + 0.25, 0.4 + 0.62, false, 'shelf');
    CY(g, 0.14, 0.11, 0.24, M(0x4a8fe8, { rough: 0.5 }), shelfX, 0.58, 0.0, { seg: 10 });
    CY(g, 0.1, 0.13, 0.2, M(0xe0524b, { rough: 0.5 }), shelfX, 0.58, 0.5, { seg: 10 });
    SP(g, 0.13, M(0xffd23f, { rough: 0.55 }), shelfX + 0.02, 1.08, 0.15, { ws: 10, hs: 8 });
    B(g, 0.3, 0.26, 0.34, woodD, shelfX, 1.08, 0.66);
    B(g, 0.34, 0.24, 0.3, M(0x4aa36a, { rough: 0.7 }), shelfX, 1.58, 0.3);
    CY(g, 0.07, 0.09, 0.22, M(0x9aa7b3, { rough: 0.4, metal: 0.6 }), shelfX, 1.6, 0.72, { seg: 10 });
    D(g, new THREE.BoxGeometry(0.2, 0.2, 0.05), M(0xe8dfc8, { rough: 0.85 }), shelfX + 0.02, 1.06, 0.4, { ry: Math.PI / 2 });
    // hanging lamp under beam (emissive, warm at dusk)
    mesh(g, new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshStandardMaterial({ color: 0xfff3c8, emissive: 0xffd98a, emissiveIntensity: 0.5, roughness: 0.4 }), -21.1, 2.12, 0.4, { cast: false });
    D(g, new THREE.CylinderGeometry(0.012, 0.012, 0.2, 5), woodD, -21.1, 2.24, 0.4);
    // tires
    const tireM = M(0x2f3438, { rough: 0.9 }), tireP = [M(0xe0524b), M(0xffd23f), M(0x4a8fe8)];
    const tireStack = (tx, tz, count) => {
      for (let i = 0; i < count; i++) {
        mesh(g, new THREE.TorusGeometry(0.4, 0.15, 10, 20), tireM, tx, 0.16 + i * 0.27, tz, { rx: Math.PI / 2 });
        mesh(g, new THREE.TorusGeometry(0.4, 0.154, 8, 20), tireP[i % 3], tx, 0.16 + i * 0.27, tz, { rx: Math.PI / 2 });
      }
      circC(tx, tz, 0.56, false, 'tire');
    };
    tireStack(-18.0, 3.4, 3);
    tireStack(-17.0, 5.6, 2);
    for (let i = 0; i < 4; i++) {
      const tx = -18.3 + i * 0.72, tz = 6.9 + Math.sin(i * 1.4) * 0.25;
      mesh(g, new THREE.TorusGeometry(0.36, 0.14, 10, 18), tireM, tx, 0.04, tz, { rx: Math.PI / 2 });
      mesh(g, new THREE.TorusGeometry(0.36, 0.144, 8, 18), tireP[(i + 1) % 3], tx, 0.042, tz, { rx: Math.PI / 2 });
    }
  }

  // ================================================ LANDMARK 8: GIANT ZELKOVA & SWINGS (NW)
  {
    const g = new THREE.Group(); world.add(g);
    const woodB = M(0x7d5a3a, { rough: 0.95 }), woodD = M(0x624528, { rough: 0.95 });
    const tx = -18.0, tz = -15.2;
    CY(g, 0.62, 1.0, 4.4, woodB, tx, 2.2, tz, { seg: 16 });
    CY(g, 0.5, 0.62, 2.4, woodB, tx - 0.1, 5.4, tz + 0.05, { seg: 14 });
    // bark ridges
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      D(g, new THREE.CylinderGeometry(0.05, 0.08, 3.6, 5), woodD, tx + Math.cos(a) * 0.86, 1.9, tz + Math.sin(a) * 0.86, { rz: -Math.cos(a) * 0.12, rx: Math.sin(a) * 0.12 });
    }
    for (const [a, len] of [[0.3, 1.3], [1.7, 1.2], [2.9, 1.35], [4.3, 1.2], [5.5, 1.3]]) {
      const r = CY(g, 0.05, 0.24, len, woodB, tx + Math.cos(a) * 0.85, 0.18, tz + Math.sin(a) * 0.85, { seg: 8 });
      r.rotation.z = Math.cos(a) * 1.25; r.rotation.x = -Math.sin(a) * 1.25;
    }
    const branchDefs = [[0.4, 3.2, 2.4], [2.2, 3.0, 2.2], [3.9, 3.3, 2.5], [5.3, 2.9, 2.2], [1.3, 2.6, 1.8]];
    for (const [a, len] of branchDefs) {
      const br = CY(g, 0.1, 0.22, len, woodB, tx + Math.cos(a) * len * 0.36, 6.4 + 0.55, tz + Math.sin(a) * len * 0.36, { seg: 8 });
      br.rotation.z = -Math.cos(a) * 0.95; br.rotation.x = Math.sin(a) * 0.95;
    }
    const canopy = new THREE.Group(); g.add(canopy);
    const canopyMats = [M(0x4f9e44, { rough: 0.95 }), M(0x63b552, { rough: 0.95 }), M(0x3f8c3f, { rough: 0.95 }), M(0x7bc75e, { rough: 0.95 }), M(0x8fd46c, { rough: 0.9 })];
    const blobs = [[0, 8.6, 0, 2.9], [-2.6, 8.0, 0.6, 2.2], [2.5, 8.2, -0.4, 2.3], [0.4, 9.6, 1.2, 2.3], [-1.3, 9.2, -1.8, 2.1],
      [1.6, 9.0, 1.9, 2.0], [-2.2, 8.8, -1.6, 1.9], [2.8, 8.6, 1.4, 1.8], [0.0, 10.6, -0.6, 1.9], [-1.2, 8.0, 2.0, 1.8],
      [2.9, 9.8, -1.6, 1.5], [-2.9, 9.9, 1.2, 1.5]];
    for (let i = 0; i < blobs.length; i++) {
      const [bx, by, bz, br] = blobs[i];
      SP(canopy, br, canopyMats[i % 5], tx + bx, by, tz + bz, { ws: 11, hs: 8, sy: 0.82 });
    }
    occluders.push({ objs: [canopy], mode: 'overhead', test: (x, z) => (x - tx) * (x - tx) + (z - tz) * (z - tz) < 5.2 * 5.2 });
    circC(tx, tz, 1.02, true, 'tree');

    // --- swings (x -15.0..-11.8, z -15.4)
    const sxA = -15.0, sxB = -11.8, sz = -15.4, barY = 2.36;
    const pipe = M(0x4a7fd6, { rough: 0.45, metal: 0.45 });
    const pipeD = M(0x3562ad, { rough: 0.45, metal: 0.45 });
    const topBar = CY(g, 0.058, 0.058, 3.5, pipe, (sxA + sxB) / 2, barY, sz, { seg: 10 }); topBar.rotation.z = Math.PI / 2;
    for (const px of [sxA, sxB]) {
      for (const pz of [sz - 0.85, sz + 0.85]) {
        const leg = CY(g, 0.05, 0.06, 2.72, pipe, px, 1.15, (sz + pz) / 2, { seg: 8 });
        leg.rotation.x = pz < sz ? 0.68 : -0.68;
        SP(g, 0.07, pipeD, px, 0.04, pz, { ws: 8, hs: 6 });
        circC(px, pz, 0.09, false, 'swing');
      }
      SP(g, 0.08, M(0xffd23f, { rough: 0.5 }), px, barY + 0.02, sz, { ws: 8, hs: 6 });
    }
    const seatCols = [0xe0524b, 0xffd23f];
    for (let i = 0; i < 2; i++) {
      const px = -14.35 + i * 1.55;
      const pivot = new THREE.Group(); pivot.position.set(px, barY, sz); g.add(pivot);
      const chainM = M(0xc9d0d6, { rough: 0.35, metal: 0.7 });
      for (const dx of [-0.2, 0.2]) { const ch = CY(pivot, 0.016, 0.016, 1.68, chainM, dx, -0.86, 0, { seg: 6 }); ch.castShadow = false; }
      B(pivot, 0.52, 0.06, 0.24, M(seatCols[i], { rough: 0.5, metal: 0.15 }), 0, -1.72, 0);
      D(pivot, new THREE.BoxGeometry(0.54, 0.025, 0.26), M(0x2a2d33, { rough: 0.8 }), 0, -1.755, 0);
      anim.swings.push({ pivot, phase: i * 1.4 });
    }
  }

  // ================================================ OUTSIDE BACKDROP: trees, houses, hills, skyline, utility poles
  const treeHit = [];
  function makeTree(x, z, s = 1, leafColor = null) {
    const g = new THREE.Group(); g.position.set(x, 0, z); world.add(g);
    const trunkM = M(0x765235, { rough: 0.95 });
    CY(g, 0.22 * s, 0.36 * s, 3.4 * s, trunkM, 0, 1.7 * s, 0, { seg: 8 });
    const mats = leafColor ? [M(leafColor, { rough: 0.95 }), M(leafColor, { rough: 0.95 })] : [M(0x4c9c45, { rough: 0.95 }), M(0x5fb350, { rough: 0.95 }), M(0x3f8a3e, { rough: 0.95 }), M(0x7bc75e, { rough: 0.95 })];
    const blobs = [[0, 4.4, 0, 2.2], [-1.3, 3.7, 0.4, 1.6], [1.3, 3.8, -0.3, 1.7], [0.3, 5.3, 0.5, 1.6], [-0.4, 4.0, -1.3, 1.5], [0.5, 4.1, 1.4, 1.5], [1.0, 5.0, -1.0, 1.3]];
    for (let i = 0; i < blobs.length; i++) {
      const [bx, by, bz, br] = blobs[i];
      SP(g, br * s, mats[i % mats.length], bx * s, by * s, bz * s, { ws: 9, hs: 7, sy: 0.86 });
    }
    treeHit.push({ x, z });
    return g;
  }
  const outerTrees = [[-30, -25, 1.2], [-14, -27, 1.05], [2, -26, 1.15], [14, -27.5, 1.0], [30, -24, 1.2], [32, -8, 1.05], [33, 6, 1.15], [31, 22, 1.1],
    [16, 26.5, 1.1], [2, 27, 1.05], [-11, 26.5, 1.2], [-27, 25, 1.05], [-32, 12, 1.15], [-33, -4, 1.05], [-31, -17, 1.1], [26, 27, 0.95], [-22, -27, 0.95], [38, -18, 1.25],
    [40, 10, 1.1], [-40, 24, 1.2], [20, -34, 1.15], [-20, -35, 1.1]];
  for (let i = 0; i < outerTrees.length; i++) {
    const [x, z, s] = outerTrees[i];
    makeTree(x, z, s, i % 3 === 0 ? (i % 2 ? 0x6db95a : 0x55a84a) : null);
  }

  // hills on the horizon (fogged soft silhouettes) + distant town skyline
  const hillMat = new THREE.MeshBasicMaterial({ color: 0x8fc0d4, fog: true });
  const skylineMat = new THREE.MeshBasicMaterial({ color: 0xb9d5ea, fog: true });
  glow.hillMat = hillMat; glow.skylineMat = skylineMat;
  {
    const hillDefs = [[0, -150, 60, 16, 24], [-70, -125, 46, 13, 22], [72, -128, 52, 15, 22], [128, -40, 44, 12, 20], [-132, -30, 48, 14, 22],
      [118, 70, 50, 12, 22], [-120, 78, 46, 13, 20], [-10, 150, 56, 11, 22], [60, 140, 44, 13, 20]];
    for (const [x, z, w, h, d] of hillDefs) {
      const m = mesh(world, new THREE.SphereGeometry(1, 16, 10), hillMat, x, -2.5, z, { sx: w, sy: h, sz: d, cast: false, receive: false });
    }
  }
  // distant town: instanced boxes on a ring + window points
  {
    const N = 64;
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const inst = new THREE.InstancedMesh(bGeo, skylineMat, N);
    const d = new THREE.Object3D();
    const winPts = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + 0.05;
      const r = 86 + (i % 5) * 10 + rnd() * 8;
      const w = 5 + rnd() * 5, dp = 5 + rnd() * 4.5;
      const h = 4.2 + ((i * 5) % 6) + rnd() * 3.2;
      d.position.set(Math.cos(a) * r, h / 2 - 0.5, Math.sin(a) * r);
      d.rotation.set(0, -a + Math.PI / 2, 0);
      d.scale.set(w, h, dp);
      d.updateMatrix(); inst.setMatrixAt(i, d.matrix);
      // scatter window points on the face toward the park
      for (let k = 0; k < 3; k++) {
        const fx = Math.cos(a) * (r - dp * 0.52), fz = Math.sin(a) * (r - dp * 0.52);
        const off = (rnd() - 0.5) * w * 0.7, yy = 1.2 + rnd() * Math.max(1, h - 2.5);
        winPts.push(fx - Math.sin(a) * off, yy, fz + Math.cos(a) * off);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = false; inst.receiveShadow = false;
    world.add(inst);
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(winPts, 3));
    const wm = new THREE.PointsMaterial({ color: 0xffe4a0, size: 1.5, sizeAttenuation: true, transparent: true, opacity: 0.2, depthWrite: false, fog: true, toneMapped: false });
    const wp = new THREE.Points(wg, wm); wp.frustumCulled = false;
    world.add(wp);
    glow.skylineWinMat = wm;
  }
  // utility poles + sagging wires along the road outside the south fence (very Japanese neighbourhood depth)
  {
    const poleM = M(0x5a544c, { rough: 0.85 }), armM = M(0x4a453e, { rough: 0.8 });
    const xs = [-42, -28, -14, 0, 14, 28, 42];
    const topPts = [];
    for (const x of xs) {
      CY(world, 0.13, 0.17, 7.0, poleM, x, 3.5, 22.4, { seg: 8, cast: false });
      B(world, 1.9, 0.09, 0.09, armM, x, 6.35, 22.4, { cast: false });
      B(world, 1.5, 0.08, 0.08, armM, x, 5.75, 22.4, { cast: false });
      for (const ox of [-0.8, -0.3, 0.3, 0.8]) D(world, new THREE.CylinderGeometry(0.035, 0.045, 0.16, 6), M(0xe6e2d6, { rough: 0.4 }), x + ox, 6.47, 22.4);
      // transformer drum on every other pole
      if (Math.abs(x) % 28 === 0) D(world, new THREE.CylinderGeometry(0.24, 0.24, 0.62, 10), armM, x + 0.42, 5.15, 22.4);
      topPts.push([x, 6.5, 22.4]);
    }
    // wires: deep-sag curves between consecutive poles (3 heights)
    const wp = [];
    for (let i = 0; i < xs.length - 1; i++) {
      for (const [yy, off] of [[6.52, -0.8], [6.52, 0.8], [5.92, 0.3]]) {
        const x0 = xs[i] + off, x1 = xs[i + 1] + off, seg = 8;
        for (let k = 0; k < seg; k++) {
          const t0 = k / seg, t1 = (k + 1) / seg;
          const sag = (t) => yy + off * 0.3 - Math.sin(t * Math.PI) * 0.55;
          wp.push(x0 + (x1 - x0) * t0, sag(t0), 22.4, x0 + (x1 - x0) * t1, sag(t1), 22.4);
        }
      }
    }
    const wgeo = new THREE.BufferGeometry(); wgeo.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
    const wline = new THREE.LineSegments(wgeo, new THREE.LineBasicMaterial({ color: 0x24262c, transparent: true, opacity: 0.72 }));
    world.add(wline);
  }

  // houses
  glow.windowMat = new THREE.MeshStandardMaterial({ color: 0xfff2c8, emissive: 0xffd27a, emissiveIntensity: 0.15, roughness: 0.5 });
  const houseDefs = [
    [-19, -31, 8.5, 4.5, 5.5, 0xf2e7d2, 0xc85548, 0],
    [-5, -32, 7.5, 4.2, 5.5, 0xe8eef2, 0x5b79b8, 0],
    [9, -31.5, 8.5, 4.8, 5.5, 0xf6ecd8, 0xb85848, 0],
    [24, -31, 7.5, 4.2, 5.5, 0xefe6da, 0x6a8c6f, 0],
    [35, -12, 9, 4.6, 6, 0xf3ead7, 0xa85048, Math.PI / 2],
    [36, 8, 8.5, 4.4, 6, 0xe9eef0, 0x5b79b8, Math.PI / 2],
    [24, 30, 8.5, 4.6, 5.5, 0xf5ead6, 0xc0603f, Math.PI],
    [8, 31, 8, 4.2, 5.5, 0xf0e8dc, 0x5e7fa8, Math.PI],
    [-8, 31, 8.5, 4.6, 5.5, 0xf4e8d2, 0x9a5a4a, Math.PI],
    [-24, 30, 8, 4.4, 5.5, 0xe8eef2, 0x67876e, Math.PI],
    [-36, 14, 8.5, 4.4, 6, 0xf2e7d2, 0xb85848, -Math.PI / 2],
    [-36, -10, 8.5, 4.6, 6, 0xefe7db, 0x5b79b8, -Math.PI / 2],
  ];
  for (const [hx, hz, w, h, d, wallCol, roofCol, ry] of houseDefs) {
    const hg = new THREE.Group(); hg.position.set(hx, 0, hz); hg.rotation.y = ry; world.add(hg);
    const wall = M(wallCol, { rough: 0.9 }), roofM = M(roofCol, { rough: 0.8 });
    B(hg, w, h, d, wall, 0, h / 2, 0, { cast: false });
    // foundation + eave shadow line
    B(hg, w + 0.15, 0.35, d + 0.15, M(0x9aa0a4, { rough: 0.9 }), 0, 0.175, 0, { cast: false });
    B(hg, w + 0.5, 0.25, d + 0.5, M(0x88929c, { rough: 0.8 }), 0, h + 0.1, 0, { cast: false });
    const roof = mesh(hg, new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.6, 4), roofM, 0, h + 1.45, 0, { ry: Math.PI / 4, sx: w / Math.max(w, d) * 1.06, sz: d / Math.max(w, d) * 1.06, cast: false });
    D(hg, new THREE.ConeGeometry(Math.max(w, d) * 0.6, 2.2, 4), M(roofCol, { rough: 0.75 }), 0, h + 1.5, 0, { ry: Math.PI / 4, sx: w / Math.max(w, d) * 1.07, sz: d / Math.max(w, d) * 1.07, cast: false });
    const winW = 1.3, winH = 1.15;
    for (const side of [-1, 1]) {
      for (let k = -1; k <= 1; k++) {
        if (k === 0 && side === 1) continue;
        mesh(hg, new THREE.PlaneGeometry(winW, winH), glow.windowMat, k * (w * 0.3), h * 0.58, side * (d / 2 + 0.02), { ry: side === 1 ? 0 : Math.PI, cast: false, receive: false });
        B(hg, winW + 0.16, 0.09, 0.06, M(0x6b5a48, { rough: 0.8 }), k * (w * 0.3), h * 0.58, side * (d / 2 + 0.04), { cast: false });
        D(hg, new THREE.BoxGeometry(0.05, winH, 0.05), M(0x6b5a48, { rough: 0.8 }), k * (w * 0.3), h * 0.58, side * (d / 2 + 0.035), { cast: false });
      }
    }
  }
  // simple road outside south fence with centre dashes + crosswalk stripes near the entrance
  mesh(world, new THREE.PlaneGeometry(140, 5.4), M(0x8d949c, { rough: 1 }), 0, 0.005, 24.9, { rx: -Math.PI / 2, cast: false });
  mesh(world, new THREE.PlaneGeometry(140, 0.5), M(0x7b828a, { rough: 1 }), 0, 0.008, 22.4, { rx: -Math.PI / 2, cast: false });
  for (let i = -60; i < 62; i += 7) mesh(world, new THREE.PlaneGeometry(2.6, 0.22), M(0xf4f4ee, { rough: 1 }), i, 0.012, 24.9, { rx: -Math.PI / 2, cast: false });
  for (let i = 0; i < 5; i++) mesh(world, new THREE.PlaneGeometry(3.2, 0.5), M(0xf4f4ee, { rough: 1 }), 8.3, 0.014, 22.8 + i * 1.0, { rx: -Math.PI / 2, cast: false });

  // little flowers & pigeons near the plaza edge
  {
    const fcols = [0xff6b8a, 0xffd23f, 0xffffff, 0xb388ff, 0xff9a3c];
    const clusters = [[9.2, 3.2], [-9.3, 3.4], [3.2, 9.4], [-3.3, 9.5], [3.6, -9.4], [-3.7, -9.4], [11.8, -6.6], [-8.6, -8.0], [10.5, 10.2], [-11.5, -3.0], [6.0, -11.2], [-6.2, 11.0]];
    let fi = 0;
    for (const [cx, cz] of clusters) {
      for (let k = 0; k < 6; k++) {
        const fx = cx + Math.cos(k * 1.3) * 0.3, fz = cz + Math.sin(k * 1.7) * 0.3;
        D(world, new THREE.CylinderGeometry(0.012, 0.012, 0.14, 5), M(0x3f8a45), fx, 0.07, fz);
        D(world, new THREE.SphereGeometry(0.06, 6, 5), M(fcols[(fi++) % 5], { rough: 0.6 }), fx, 0.16, fz);
      }
      D(world, new THREE.SphereGeometry(0.17, 7, 4), M(0x4fae4a, { rough: 0.95 }), cx, 0.04, cz, { sy: 0.35 });
    }
    for (const [px, pz, ry] of [[2.9, 9.0, 0.7], [-2.3, 9.2, -1.9], [6.4, -4.2, 2.3]]) {
      const pg = new THREE.Group(); pg.position.set(px, 0, pz); pg.rotation.y = ry; world.add(pg);
      SP(pg, 0.085, M(0x9aa5b1, { rough: 0.8 }), 0, 0.14, 0, { ws: 8, hs: 6, sx: 0.8, sy: 0.85, sz: 1.25, cast: false });
      SP(pg, 0.05, M(0x7f8b98, { rough: 0.8 }), 0, 0.235, 0.08, { ws: 8, hs: 6, cast: false });
      D(pg, new THREE.ConeGeometry(0.02, 0.07, 6), M(0xffa53c), 0, 0.23, 0.14, { rx: Math.PI / 2 });
      SP(pg, 0.055, M(0x6f7b88, { rough: 0.8 }), 0, 0.15, -0.1, { ws: 6, hs: 5, sy: 0.5, cast: false });
    }
  }

  // ================================================ SCATTERED DETAIL (instanced): grass tufts, fallen leaves, pebbles, AO blobs
  function insideCollider(x, z, pad = 0.2) {
    for (const c of colliders) {
      if (c.kind === 'box') { if (x > c.x1 - pad && x < c.x2 + pad && z > c.z1 - pad && z < c.z2 + pad) return true; }
      else if ((x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) < (c.r + pad) * (c.r + pad)) return true;
    }
    return false;
  }
  {
    const dummy = new THREE.Object3D(); const col = new THREE.Color();
    // ---- grass tufts
    const tuftGeo = new THREE.ConeGeometry(0.06, 0.2, 4);
    const tuftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    const tufts = [];
    for (let i = 0; i < 1400 && tufts.length < 340; i++) {
      const x = (rnd() - 0.5) * 49, z = (rnd() - 0.5) * 37;
      if (Math.hypot(x, z) < 9.7) continue;
      if (insideCollider(x, z, 0.1)) continue;
      tufts.push([x, z]);
    }
    const ti = new THREE.InstancedMesh(tuftGeo, tuftMat, tufts.length);
    for (let i = 0; i < tufts.length; i++) {
      const [x, z] = tufts[i];
      dummy.position.set(x, 0.085, z);
      dummy.rotation.set((rnd() - 0.5) * 0.2, rnd() * 6.28, (rnd() - 0.5) * 0.2);
      const s = 0.7 + rnd() * 0.9; dummy.scale.set(s, s * (0.8 + rnd() * 0.5), s);
      dummy.updateMatrix(); ti.setMatrixAt(i, dummy.matrix);
      const gcol = [0x4f9a42, 0x63b452, 0x7ac65c, 0x3f8a3c, 0x8ed26c][(rnd() * 5) | 0];
      col.setHex(gcol); ti.setColorAt(i, col);
    }
    ti.castShadow = false; ti.receiveShadow = true;
    world.add(ti);

    // ---- fallen leaves: clustered under the big zelkova + scattered
    const leafGeo = new THREE.PlaneGeometry(0.115, 0.072);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide });
    const leaves = [];
    for (let i = 0; i < 46; i++) {
      const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 6.4;
      const x = -18 + Math.cos(a) * r, z = -15.2 + Math.sin(a) * r;
      if (!insideCollider(x, z, 0.05)) leaves.push([x, z]);
    }
    for (let i = 0; i < 900 && leaves.length < 130; i++) {
      const x = (rnd() - 0.5) * 48.5, z = (rnd() - 0.5) * 36.5;
      if (Math.hypot(x, z) < 9.2) continue;
      if (insideCollider(x, z, 0.05)) continue;
      leaves.push([x, z]);
    }
    const li = new THREE.InstancedMesh(leafGeo, leafMat, leaves.length);
    for (let i = 0; i < leaves.length; i++) {
      const [x, z] = leaves[i];
      dummy.position.set(x, 0.016 + rnd() * 0.012, z);
      dummy.rotation.set(-Math.PI / 2, 0, rnd() * 6.28);
      dummy.scale.setScalar(0.7 + rnd() * 0.8);
      dummy.updateMatrix(); li.setMatrixAt(i, dummy.matrix);
      col.setHex([0xd98b3a, 0xc65a2e, 0xe0b040, 0xb87a2e, 0x9a8a3a, 0xe8a04a][(rnd() * 6) | 0]);
      li.setColorAt(i, col);
    }
    li.castShadow = false; li.receiveShadow = true;
    world.add(li);

    // ---- pebbles around the plaza rim and sandbox
    const pebGeo = new THREE.DodecahedronGeometry(0.05, 0);
    const pebMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
    const pebs = [];
    for (let i = 0; i < 34; i++) { const a = rnd() * 6.28, r = 8.15 + rnd() * 0.5; pebs.push([Math.cos(a) * r, Math.sin(a) * r]); }
    for (let i = 0; i < 10; i++) pebs.push([2.05 + (rnd() - 0.5) * 2.3, -16.0 + (rnd() - 0.5) * 2.3]);
    const pi = new THREE.InstancedMesh(pebGeo, pebMat, pebs.length);
    for (let i = 0; i < pebs.length; i++) {
      const [x, z] = pebs[i];
      dummy.position.set(x, 0.028, z);
      dummy.rotation.set(rnd() * 3, rnd() * 6, rnd() * 3);
      const s = 0.5 + rnd() * 1.0; dummy.scale.set(s, s * 0.6, s);
      dummy.updateMatrix(); pi.setMatrixAt(i, dummy.matrix);
      const t = 0.55 + rnd() * 0.3; col.setRGB(t, t * 0.97, t * 0.9); pi.setColorAt(i, col);
    }
    pi.castShadow = false; pi.receiveShadow = true;
    world.add(pi);

    // ---- soft AO decals under big props
    const aoTex = makeTex(128, 128, (x, w, h) => {
      const g = x.createRadialGradient(64, 64, 3, 64, 64, 64);
      g.addColorStop(0, 'rgba(0,0,0,0.58)'); g.addColorStop(0.55, 'rgba(0,0,0,0.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
    const aoMat = new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false, opacity: 0.55 });
    for (const [ax, az, ar, ao] of [[-18, -15.2, 7.2, 0.5], [17, -14.2, 3.9, 0.5], [-21.1, 0.4, 3.3, 0.55], [0, 16.0, 3.4, 0.4], [-1.2, -16.2, 2.7, 0.4],
      [20.8, 0.2, 2.7, 0.3], [21.0, 15.35, 2.2, 0.45], [-13.4, -15.4, 2.3, 0.3], [-18, 4.8, 2.3, 0.3], [5.6, 13.6, 0.8, 0.4]]) {
      const m = aoMat.clone(); m.opacity = ao;
      mesh(world, new THREE.PlaneGeometry(ar * 2, ar * 2), m, ax, 0.019, az, { rx: -Math.PI / 2, cast: false, receive: false });
    }
  }

  // ================================================ FIREFLIES (twilight / dusk)
  {
    const N = 26;
    const pos = new Float32Array(N * 3);
    const base = [];
    for (let i = 0; i < N; i++) {
      const a = rnd() * 6.28, r = 6 + rnd() * 16;
      const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.85, y = 0.5 + rnd() * 1.3;
      base.push({ x, y, z, ph: rnd() * 6.28, sp: 0.4 + rnd() * 0.7 });
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const fm = new THREE.PointsMaterial({ color: 0xfff2a0, size: 0.16, sizeAttenuation: true, map: glowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    const fp = new THREE.Points(fg, fm); fp.frustumCulled = false;
    world.add(fp);
    anim.fireflies = { points: fp, mat: fm, base, pos, geo: fg };
  }

  // ================================================ TIME OF DAY
  function drawSky(cfg) {
    const x = skyCanvas.getContext('2d'); const w = 128, h = 512;
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, cfg.skyTop); g.addColorStop(0.28, cfg.skyMid); g.addColorStop(0.43, cfg.skyHorizon);
    g.addColorStop(0.5, cfg.skyGlow); g.addColorStop(0.56, cfg.skyBot); g.addColorStop(1, cfg.skyBot);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    // subtle horizontal haze band near the horizon
    const hz = x.createLinearGradient(0, h * 0.36, 0, h * 0.58);
    hz.addColorStop(0, 'rgba(255,255,255,0)'); hz.addColorStop(0.5, 'rgba(255,255,255,0.12)'); hz.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = hz; x.fillRect(0, h * 0.36, w, h * 0.22);
    skyTex.needsUpdate = true;
  }

  let currentTod = null;
  function setTOD(tod) {
    currentTod = tod;
    const cfg = TOD_CFG[tod] || TOD_CFG.sunset;
    drawSky(cfg);
    scene.fog.color.set(cfg.fog); scene.fog.near = cfg.fogNear; scene.fog.far = cfg.fogFar;
    hemi.color.set(cfg.hemiSky); hemi.groundColor.set(cfg.hemiGround); hemi.intensity = cfg.hemiInt;
    sun.color.set(cfg.sunColor); sun.intensity = cfg.sunInt;
    sun.position.set(cfg.sunPos[0], cfg.sunPos[1], cfg.sunPos[2]);
    sun.target.position.set(0, 0, 0);
    fill.color.set(cfg.fillColor); fill.intensity = cfg.fillInt;
    fill.position.set(-cfg.sunPos[0] * 0.5, 22, -cfg.sunPos[2] * 0.5 + 8);
    cloudLitMat.color.set(cfg.cloudLit); cloudShadeMat.color.set(cfg.cloudShade);
    hillMat.color.set(cfg.hill); skylineMat.color.set(cfg.skyline);
    if (glow.skylineWinMat) glow.skylineWinMat.opacity = 0.1 + cfg.window * 0.85;
    starMat.opacity = cfg.stars;
    // sun / moon disc + horizon glow
    const sd = cfg.sunDisc;
    sunSpriteMat.color.set(sd.color); sunSpriteMat.opacity = sd.opacity * (cfg.moonDisc ? 0.55 : 0.9);
    sunDisc.position.set(sd.x, sd.y, sd.z); sunDisc.scale.setScalar(sd.size * (cfg.moonDisc ? 1.1 : 1.9));
    sunCore.position.set(sd.x, sd.y, sd.z); sunCore.scale.setScalar(sd.size * (cfg.moonDisc ? 0.62 : 0.8));
    sunCore.material.color.set(sd.color); sunCore.material.opacity = cfg.moonDisc ? 0.95 : 0.9;
    sunCore.lookAt(0, 2, 0);
    horGlowMat.color.set(cfg.skyGlow);
    horGlowMat.opacity = tod === 'sunset' ? 0.55 : tod === 'twilight' ? 0.16 : 0.2;
    horGlow.position.set(tod === 'sunset' ? -60 : 0, 8, tod === 'sunset' ? -120 : -155);
    // lamps (day has lamps off so their halos never wash out the sunny scene)
    const lampAmt = Math.max(0, (cfg.lamp - 0.25) / 0.75);
    lampBulbMat.emissiveIntensity = 0.1 + cfg.lamp * 2.1;
    for (const h of glow.lampHalos) h.material.opacity = lampAmt * 0.6;
    for (const p of glow.lampPools) p.material.opacity = lampAmt * 0.46;
    for (const b of glow.lampBeams) b.opacity = lampAmt * 0.1;
    if (glow.wcLampMat) glow.wcLampMat.emissiveIntensity = 0.15 + cfg.lamp * 2.0;
    if (glow.wcHalo) glow.wcHalo.material.opacity = lampAmt * 0.45;
    if (glow.wcPoolMat) glow.wcPoolMat.opacity = lampAmt * 0.36;
    glow.windowMat.emissiveIntensity = 0.15 + cfg.window * 2.0;
    for (const m of glow.vendingMats) m.emissiveIntensity = 0.55 + cfg.vending * 1.15;
    for (const m of glow.vendingHalos) m.opacity = cfg.vending * 0.3;
    if (glow.vendPoolMat) glow.vendPoolMat.opacity = Math.max(0, cfg.vending - 0.8) * 0.24;
    if (anim.fireflies) anim.fireflies.mat.opacity = cfg.fireflies * 0.9;
    scene.userData.tod = tod;
    return cfg;
  }
  const initialCfg = setTOD('sunset');

  // ================================================ UPDATE
  function update(dt, t) {
    for (const s of anim.swings) s.pivot.rotation.x = Math.sin(t * 1.5 + s.phase) * 0.3;
    for (const w of anim.wisteria) { w.pivot.rotation.z = Math.sin(t * 1.25 + w.phase) * 0.08; w.pivot.rotation.x = Math.cos(t * 0.9 + w.phase) * 0.05; }
    for (const c of anim.clouds) {
      c.g.position.x = c.baseX + ((t * c.speed) % 270) - 135 + 135;
    }
    // fireflies drift (only when visible)
    if (anim.fireflies && anim.fireflies.mat.opacity > 0.02) {
      const f = anim.fireflies;
      for (let i = 0; i < f.base.length; i++) {
        const b = f.base[i];
        f.pos[i * 3] = b.x + Math.sin(t * b.sp + b.ph) * 0.9;
        f.pos[i * 3 + 1] = b.y + Math.sin(t * b.sp * 0.8 + b.ph * 1.7) * 0.28;
        f.pos[i * 3 + 2] = b.z + Math.cos(t * b.sp * 0.9 + b.ph) * 0.9;
      }
      f.geo.attributes.position.needsUpdate = true;
      f.mat.size = 0.14 + 0.05 * Math.sin(t * 3.1);
    }
    // gentle lamp flicker at dusk / night
    const amt = glow.lampHalos.length ? glow.lampHalos[0].material.opacity : 0;
    if (amt > 0.01) {
      const fl = 1 + Math.sin(t * 9.3) * 0.015 + Math.sin(t * 23.1) * 0.01;
      for (const p of glow.lampPools) p.material.opacity = amt * 0.46 / 0.6 * fl;
    }
  }

  function setOccluders(mode, px, pz, cx, cz) {
    for (const o of occluders) {
      let hide = false;
      if (mode === o.mode) hide = o.test(px, pz);
      else if (mode === 'chase' && o.mode === 'overhead') hide = o.test(cx, cz);
      for (const ob of o.objs) ob.visible = !hide;
    }
  }

  return {
    group: world, colliders, glow, occluders,
    setTOD, update, setOccluders,
    cameraBlockedSpot(x, z) { return x > -3.15 && x < 3.15 && z > 14.25 && z < 17.55; },
    todCfg: TOD_CFG,
    get tod() { return currentTod; },
    sun, hemi, fill, skyDome,
    initialCfg,
  };
}
