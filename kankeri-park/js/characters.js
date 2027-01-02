// KANKERI PARK!! v2 — procedural characters: cute everyday kids vs absurdly serious Oni
// v2: hips/pelvis are fully connected (no floating legs in any pose), grounded soles + contact shadows,
//     Oni models rebuilt with heavy detail (tactical operator / sengoku warlord), richer animation.
import * as THREE from '../vendor/three.module.min.js?v=3';

const matCache = new Map();
function mat(color, opts = {}) {
  const key = `${color}|${JSON.stringify(opts)}`;
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({
    color, roughness: opts.rough ?? 0.78, metalness: opts.metal ?? 0.04,
    emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.ei ?? 1,
    flatShading: !!opts.flat, side: opts.side ?? THREE.FrontSide,
    transparent: !!opts.transparent, opacity: opts.opacity ?? 1,
  });
  matCache.set(key, m);
  return m;
}
/** per-instance (non-cached) emissive material so each Oni can pulse independently */
function glowMat(color, ei, base = 0x081018, rough = 0.25) {
  return new THREE.MeshStandardMaterial({ color: base, emissive: color, emissiveIntensity: ei, roughness: rough, metalness: 0.15 });
}

function add(parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  m.castShadow = true; m.receiveShadow = false;
  parent.add(m);
  return m;
}
/** small detail: no shadow casting (keeps the shadow pass light on phones) */
function det(parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = add(parent, geo, material, x, y, z, rx, ry, rz, sx, sy, sz);
  m.castShadow = false;
  return m;
}

const G = {
  sph: r => new THREE.SphereGeometry(r, 16, 12),
  sphLo: r => new THREE.SphereGeometry(r, 10, 8),
  hemi: (r, ts = 0, tl = Math.PI / 2) => new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, ts, tl),
  cap: (r, len) => new THREE.CapsuleGeometry(r, len, 4, 10),
  box: (w, h, d) => new THREE.BoxGeometry(w, h, d),
  cyl: (rt, rb, h, s = 14) => new THREE.CylinderGeometry(rt, rb, h, s),
  cone: (r, h, s = 12) => new THREE.ConeGeometry(r, h, s),
  torus: (r, t, rs = 8, ts = 20, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc),
  // open curved armor band (shikoro / helmet brim / neck guard)
  band: (rt, rb, h, ts, tl, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, true, ts, tl),
};

// ---------------------------------------------------------------- shared textures
let _glowTex = null;
function glowTex() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 1, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  _glowTex = new THREE.CanvasTexture(c); _glowTex.colorSpace = THREE.SRGBColorSpace;
  return _glowTex;
}
let _contactTex = null;
function contactTex() {
  if (_contactTex) return _contactTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.62)'); g.addColorStop(0.45, 'rgba(0,0,0,0.36)');
  g.addColorStop(0.78, 'rgba(0,0,0,0.1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  _contactTex = new THREE.CanvasTexture(c);
  return _contactTex;
}
/** soft ground contact shadow blob attached to the character root (not squashed by visual scale) */
function addContactShadow(root, radius, opacity = 0.62) {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 22),
    new THREE.MeshBasicMaterial({ map: contactTex(), color: 0x0b0a12, transparent: true, opacity, depthWrite: false, toneMapped: true })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.031;
  m.renderOrder = 2;
  root.add(m);
  return m;
}
function addSpriteGlow(parent, color, size, opacity, x = 0, y = 0, z = 0) {
  const sm = new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const s = new THREE.Sprite(sm);
  s.position.set(x, y, z); s.scale.setScalar(size);
  parent.add(s);
  return s;
}

// ---------------------------------------------------------------- cute kid (v2: connected hips + grounded shoes)
export function createKid(look) {
  const root = new THREE.Group();
  const visual = new THREE.Group();
  root.add(visual);
  const body = new THREE.Group();
  visual.add(body);

  const skin = mat(look.skin, { rough: 0.72 });
  const shirt = mat(look.shirt, { rough: 0.85 });
  const pants = mat(look.pants, { rough: 0.88 });
  // slightly darker pants tone for the waistband / short cuffs so the hip reads as one piece
  const pantsD = mat(new THREE.Color(look.pants).multiplyScalar(0.82).getHex(), { rough: 0.9 });
  const sneaker = mat(look.sneaker ?? 0xffffff, { rough: 0.7 });
  const hair = mat(look.hair, { rough: 0.9 });
  const dark = mat(0x2a2220, { rough: 0.7 });

  const HP = 0.53; // hip pivot height (soles rest exactly on y = 0)
  // ---- legs (pivot at hip). Thigh top overlaps the pelvis, hip balls hide the joint at any angle.
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.098, HP, 0); legR.position.set(0.098, HP, 0);
  body.add(legL, legR);
  for (const leg of [legL, legR]) {
    // thigh
    add(leg, G.cap(0.074, 0.26), pants, 0, -0.175, 0);
    // short cuff right below the hip ball (pants tone)
    det(leg, G.cyl(0.086, 0.09, 0.085, 12), pantsD, 0, -0.07, 0);
    // sock
    add(leg, G.cyl(0.064, 0.068, 0.075, 10), mat(0xffffff, { rough: 0.8 }), 0, -0.375, 0);
    det(leg, G.cyl(0.069, 0.071, 0.022, 10), mat(0xe9ecf0, { rough: 0.8 }), 0, -0.337, 0); // sock cuff
    // sneaker upper (world y 0.030 .. 0.118)
    add(leg, G.box(0.135, 0.088, 0.25), sneaker, 0, -(HP - 0.074), 0.052);
    // toe cap + heel accent
    det(leg, G.sph(0.068), sneaker, 0, -(HP - 0.086), 0.168, 0, 0, 0, 0.98, 0.72, 0.72);
    det(leg, G.box(0.10, 0.026, 0.012), mat(0xf3f3f3, { rough: 0.6 }), 0, -(HP - 0.095), 0.15); // laces
    // sole (world y 0 .. 0.032) — bottom flush with the ground
    add(leg, G.box(0.146, 0.032, 0.268), mat(0x4a4f58, { rough: 0.85 }), 0, -(HP - 0.016), 0.052);
    det(leg, G.box(0.148, 0.012, 0.27), mat(0xf7f7f7, { rough: 0.7 }), 0, -(HP - 0.028), 0.052); // white midsole stripe
  }

  // ---- pelvis: shorts block + hip balls + waistband (all attached to body → never separates)
  const pelvis = new THREE.Group(); pelvis.name = 'pelvis'; body.add(pelvis);
  add(pelvis, G.sph(0.17), pants, 0, 0.548, 0.004, 0, 0, 0, 1.1, 0.64, 0.84);
  add(pelvis, G.sph(0.094), pants, -0.098, HP, 0);
  add(pelvis, G.sph(0.094), pants, 0.098, HP, 0);
  add(pelvis, G.cyl(0.178, 0.186, 0.055, 16), pantsD, 0, 0.607, 0, 0, 0, 0, 1, 1, 0.84);
  // little pocket seams
  det(pelvis, G.box(0.05, 0.012, 0.012), pantsD, -0.13, 0.575, 0.128);
  det(pelvis, G.box(0.05, 0.012, 0.012), pantsD, 0.13, 0.575, 0.128);

  // ---- torso (t-shirt) + hem overlapping the pelvis
  add(body, G.cap(0.172, 0.22), shirt, 0, 0.86, 0, 0, 0, 0, 1, 1, 0.86);
  add(body, G.cyl(0.178, 0.192, 0.135, 16), shirt, 0, 0.64, 0, 0, 0, 0, 1, 1, 0.84);
  det(body, G.cyl(0.194, 0.196, 0.02, 16), mat(new THREE.Color(look.shirt).multiplyScalar(0.86).getHex(), { rough: 0.88 }), 0, 0.577, 0, 0, 0, 0, 1, 1, 0.84); // hem stitch
  det(body, G.torus(0.078, 0.02, 8, 16), mat(new THREE.Color(look.shirt).multiplyScalar(0.9).getHex(), { rough: 0.85 }), 0, 1.118, 0.004, Math.PI / 2, 0, 0); // collar
  // cute chest print
  det(body, G.cyl(0.055, 0.055, 0.012, 14), mat(0xffffff, { rough: 0.6 }), 0, 0.9, 0.152, Math.PI / 2, 0, 0);
  det(body, G.cyl(0.03, 0.03, 0.016, 12), mat(look.shirt === 0xf5f1e6 ? 0xff6b6b : 0xffe066), 0, 0.9, 0.156, Math.PI / 2, 0, 0);

  // ---- arms (shoulder caps so the sleeve joins the torso cleanly)
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.212, 0.995, 0); armR.position.set(0.212, 0.995, 0);
  armL.rotation.z = -0.14; armR.rotation.z = 0.14;
  body.add(armL, armR);
  for (const arm of [armL, armR]) {
    add(arm, G.sph(0.072), shirt, 0, 0.0, 0);
    add(arm, G.cap(0.052, 0.19), shirt, 0, -0.135, 0);
    det(arm, G.cyl(0.055, 0.056, 0.022, 10), mat(new THREE.Color(look.shirt).multiplyScalar(0.86).getHex(), { rough: 0.85 }), 0, -0.235, 0); // cuff
    add(arm, G.sph(0.062), skin, 0, -0.295, 0);
  }

  // ---- head
  const head = new THREE.Group();
  head.position.set(0, 1.305, 0);
  body.add(head);
  add(body, G.cyl(0.072, 0.085, 0.12, 12), skin, 0, 1.165, 0); // neck
  add(head, G.sph(0.215), skin, 0, 0, 0, 0, 0, 0, 1, 1.02, 0.98);
  // ears
  det(head, G.sphLo(0.05), skin, -0.212, 0.0, 0, 0, 0, 0, 0.6, 1, 1);
  det(head, G.sphLo(0.05), skin, 0.212, 0.0, 0, 0, 0, 0, 0.6, 1, 1);
  // hair cap + back hair
  add(head, G.hemi(0.228, 0.0, Math.PI / 2.15), hair, 0, 0.012, -0.012, -0.08, 0, 0, 1, 1.02, 1.02);
  add(head, G.sph(0.2), hair, 0, -0.03, -0.075, 0, 0, 0, 1.04, 0.95, 0.8);
  // bangs
  add(head, G.sph(0.1), hair, -0.09, 0.115, 0.155, 0, 0, 0, 1, 0.55, 0.7);
  add(head, G.sph(0.1), hair, 0.085, 0.12, 0.16, 0, 0, 0, 1, 0.5, 0.65);
  // eyes
  for (const sx of [-1, 1]) {
    det(head, G.sph(0.033), dark, sx * 0.078, 0.025, 0.198, 0, 0, 0, 0.9, 1.15, 0.6);
    det(head, G.sph(0.011), mat(0xffffff), sx * 0.07, 0.045, 0.222, 0, 0, 0, 1, 1, 0.6);
    // blush
    det(head, G.sph(0.038), mat(0xff9d9d, { rough: 0.9 }), sx * 0.128, -0.035, 0.165, 0, 0, 0, 1, 0.6, 0.35);
  }
  // mouth (smile)
  det(head, new THREE.TorusGeometry(0.032, 0.009, 6, 12, Math.PI), dark, 0, -0.062, 0.2, 0, 0, Math.PI);

  // accessories
  if (look.cap != null) {
    const capM = mat(look.cap, { rough: 0.8 });
    add(head, G.hemi(0.236, 0.0, Math.PI / 2.1), capM, 0, 0.03, -0.01, -0.1, 0, 0, 1, 0.95, 1.02);
    add(head, G.cyl(0.15, 0.17, 0.03, 16), capM, 0, 0.075, 0.2, 0.22, 0, 0, 1, 1, 0.85);
    det(head, G.sph(0.03), mat(0xffffff), 0, 0.275, 0, 0, 0, 0, 1, 0.6, 1);
  }
  if (look.pigtail) {
    add(head, G.sph(0.095), hair, -0.235, 0.02, -0.03, 0, 0, 0, 0.9, 1.25, 0.9);
    add(head, G.sph(0.095), hair, 0.235, 0.02, -0.03, 0, 0, 0, 0.9, 1.25, 0.9);
    det(head, G.cyl(0.03, 0.03, 0.03, 8), mat(0xff5f8a), -0.19, 0.075, -0.01, 0, 0, Math.PI / 2);
    det(head, G.cyl(0.03, 0.03, 0.03, 8), mat(0xff5f8a), 0.19, 0.075, -0.01, 0, 0, Math.PI / 2);
  }
  if (look.bag != null) {
    const bagM = mat(look.bag, { rough: 0.62 });
    add(body, G.box(0.33, 0.37, 0.15), bagM, 0, 0.86, -0.225);
    add(body, G.box(0.34, 0.12, 0.16), mat(0xffffff, { rough: 0.6 }), 0, 0.99, -0.22);
    det(body, G.box(0.05, 0.05, 0.03), mat(0xd9d9d9, { rough: 0.4, metal: 0.6 }), 0, 0.935, -0.305);
    // straps
    det(body, G.box(0.045, 0.44, 0.03), bagM, -0.125, 0.93, 0.118, -0.085, 0, 0);
    det(body, G.box(0.045, 0.44, 0.03), bagM, 0.125, 0.93, 0.118, -0.085, 0, 0);
    det(body, G.box(0.05, 0.045, 0.03), bagM, -0.125, 0.7, 0.152);
    det(body, G.box(0.05, 0.045, 0.03), bagM, 0.125, 0.7, 0.152);
  }

  const contact = addContactShadow(root, 0.36, 0.62);
  root.userData = {
    kind: 'kid', isOni: false,
    rig: { visual, body, head, armL, armR, legL, legR, pelvis },
    height: 1.55, headY: 1.72, contact,
  };
  return root;
}

// ---------------------------------------------------------------- Oni: tactical special forces (v2 heavy detail)
export function createOniTactical() {
  const root = new THREE.Group();
  const visual = new THREE.Group(); root.add(visual);
  const body = new THREE.Group(); visual.add(body);
  const GLOW = 0x4fe9ff, NVG = 0x8dffc0, RED = 0xff3344;
  const armor = mat(0x33455f, { rough: 0.46, metal: 0.45 });
  const armor2 = mat(0x4c6688, { rough: 0.4, metal: 0.52 });
  const dark = mat(0x202a38, { rough: 0.7 });
  const cloth = mat(0x39455a, { rough: 0.88, metal: 0.03 });
  const metal = mat(0xb9c6d4, { rough: 0.26, metal: 0.85 });
  const glowM = glowMat(0x20d4ff, 1.25);
  const glowSoft = glowMat(0x20d4ff, 0.82, 0x07161d, 0.4);
  const nvgM = glowMat(0x5cffac, 1.3, 0x06140c, 0.2);
  const redM = glowMat(0xff2a3c, 1.6, 0x1a0508, 0.3);

  const glowMats = [glowM, glowSoft], redMats = [redM], nvgMats = [nvgM];

  // ======================= legs (pivot 0.68; boots flush with ground)
  const HP = 0.68;
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.128, HP, 0); legR.position.set(0.128, HP, 0);
  body.add(legL, legR);
  for (const [leg, side] of [[legL, -1], [legR, 1]]) {
    // thigh (top rises 3.5cm above the hip pivot → always tucked into the pelvis)
    add(leg, G.cap(0.096, 0.3), cloth, 0, -0.21, 0);
    det(leg, G.box(0.05, 0.2, 0.15), armor, side * 0.082, -0.18, 0);                  // outer thigh plate
    det(leg, G.box(0.052, 0.02, 0.155), armor2, side * 0.084, -0.11, 0);              // plate trim
    det(leg, G.cyl(0.102, 0.102, 0.035, 12), dark, 0, -0.115, 0);                     // thigh strap
    if (side > 0) {                                                                     // drop-leg holster (right)
      add(leg, G.box(0.075, 0.17, 0.11), dark, 0.105, -0.2, 0.03);
      det(leg, G.box(0.03, 0.05, 0.03), cloth, 0.146, -0.14, 0.03);                    // grip
      det(leg, G.box(0.08, 0.02, 0.115), armor2, 0.105, -0.27, 0.03);
    } else {                                                                            // utility pouch (left)
      add(leg, G.box(0.07, 0.12, 0.1), armor2, -0.105, -0.21, 0.02);
      det(leg, G.box(0.075, 0.03, 0.105), dark, -0.105, -0.16, 0.02);
    }
    // knee assembly
    add(leg, G.sph(0.088), armor2, 0, -0.36, 0.045, 0, 0, 0, 1.02, 1.05, 1.0);
    add(leg, G.box(0.145, 0.115, 0.055), armor, 0, -0.36, 0.105, -0.12, 0, 0);         // knee cap plate
    det(leg, G.box(0.15, 0.02, 0.06), glowSoft, 0, -0.335, 0.115, -0.12, 0, 0);       // knee light strip
    det(leg, G.box(0.035, 0.035, 0.02), metal, -0.055, -0.41, 0.13);
    det(leg, G.box(0.035, 0.035, 0.02), metal, 0.055, -0.41, 0.13);
    // shin
    add(leg, G.box(0.152, 0.23, 0.155), armor, 0, -0.485, 0.0);
    add(leg, G.box(0.132, 0.21, 0.045), armor2, 0, -0.49, 0.09, -0.04, 0, 0);          // shin plate
    det(leg, G.box(0.14, 0.025, 0.05), dark, 0, -0.43, 0.092);
    det(leg, G.box(0.14, 0.025, 0.05), dark, 0, -0.55, 0.088);
    // boot: sole (world 0..0.036) + upper + toe cap
    add(leg, G.box(0.176, 0.125, 0.255), dark, 0, -(HP - 0.1), 0.045);
    add(leg, G.box(0.17, 0.075, 0.17), armor2, 0, -(HP - 0.175), 0.0);                 // ankle guard
    det(leg, G.box(0.176, 0.02, 0.18), armor2, 0, -(HP - 0.14), 0.045);                // boot strap
    add(leg, G.box(0.182, 0.07, 0.085), armor2, 0, -(HP - 0.104), 0.152);              // toe cap
    add(leg, G.box(0.188, 0.036, 0.315), mat(0x0c0f14, { rough: 0.9 }), 0, -(HP - 0.018), 0.052); // sole
    det(leg, G.box(0.19, 0.014, 0.318), mat(0x39414d, { rough: 0.7 }), 0, -(HP - 0.036), 0.052); // welt
  }

  // ======================= pelvis (hip balls, groin plate, tactical belt, pouches)
  const pelvis = new THREE.Group(); pelvis.name = 'pelvis'; body.add(pelvis);
  add(pelvis, G.sph(0.118), cloth, -0.128, HP, 0);
  add(pelvis, G.sph(0.118), cloth, 0.128, HP, 0);
  add(pelvis, G.box(0.42, 0.2, 0.275), dark, 0, 0.805, 0);
  add(pelvis, G.box(0.44, 0.09, 0.285), armor, 0, 0.775, 0);
  add(pelvis, G.box(0.2, 0.17, 0.075), armor2, 0, 0.77, 0.145, 0.14, 0, 0);            // groin protector
  det(pelvis, G.box(0.15, 0.03, 0.02), glowSoft, 0, 0.795, 0.19, 0.14, 0, 0);
  for (const side of [-1, 1]) {
    add(pelvis, G.box(0.07, 0.21, 0.23), armor2, side * 0.235, 0.775, 0.0, 0, 0, side * 0.14); // hip tasset
    det(pelvis, G.box(0.075, 0.025, 0.235), armor, side * 0.245, 0.86, 0.0, 0, 0, side * 0.14);
  }
  // tactical belt + buckle + pouch + carbiner
  add(pelvis, G.box(0.485, 0.078, 0.315), dark, 0, 0.905, 0);
  add(pelvis, G.box(0.1, 0.07, 0.04), metal, 0, 0.905, 0.17);
  det(pelvis, G.box(0.055, 0.045, 0.045), dark, 0, 0.905, 0.178);
  add(pelvis, G.box(0.13, 0.12, 0.085), armor2, -0.165, 0.885, 0.135, 0, 0.28, 0);       // dump pouch (front-left)
  det(pelvis, G.box(0.135, 0.03, 0.09), dark, -0.165, 0.935, 0.135, 0, 0.28, 0);
  add(pelvis, G.box(0.11, 0.13, 0.09), dark, 0.185, 0.88, -0.125, 0, -0.45, 0);           // rear pouch
  det(pelvis, G.torus(0.035, 0.011, 6, 10), metal, 0.235, 0.865, 0.1);
  for (let i = 0; i < 3; i++) det(pelvis, G.box(0.085, 0.055, 0.05), cloth, -0.095 + i * 0.095, 0.905, -0.152); // belt webbing back

  // ======================= torso (plate carrier, mag pouches, radio, glow strips)
  add(body, G.box(0.46, 0.55, 0.305), armor, 0, 1.215, 0);
  for (let i = 0; i < 3; i++) det(body, G.box(0.425, 0.035, 0.315), armor2, 0, 0.985 + i * 0.05, 0); // abdominal ribs
  add(body, G.box(0.41, 0.35, 0.085), armor2, 0, 1.285, 0.18);                          // plate carrier front
  // MOLLE webbing
  for (let r = 0; r < 3; r++) det(body, G.box(0.365, 0.018, 0.02), dark, 0, 1.16 + r * 0.042, 0.228);
  for (let c = -2; c <= 2; c++) det(body, G.box(0.014, 0.13, 0.018), dark, c * 0.075, 1.2, 0.229);
  // triple mag pouches
  for (let i = -1; i <= 1; i++) {
    add(body, G.box(0.105, 0.155, 0.08), dark, i * 0.128, 1.11, 0.245);
    det(body, G.box(0.11, 0.04, 0.085), armor2, i * 0.128, 1.175, 0.247);
    det(body, G.box(0.062, 0.05, 0.035), armor, i * 0.128, 1.208, 0.242);              // magazine top
    det(body, G.box(0.012, 0.09, 0.012), glowSoft, i * 0.128, 1.095, 0.287);           // pouch marker
  }
  // admin pouch + chest LEDs + patch
  add(body, G.box(0.24, 0.095, 0.05), dark, 0.045, 1.395, 0.23);
  det(body, G.box(0.2, 0.022, 0.02), glowM, 0.045, 1.41, 0.258);
  det(body, G.box(0.035, 0.035, 0.02), redM, -0.12, 1.415, 0.235);
  det(body, G.box(0.07, 0.035, 0.02), glowSoft, 0.13, 1.36, 0.262);
  // shoulder radio mic + coiled cable to helmet
  add(body, G.box(0.075, 0.115, 0.05), dark, -0.175, 1.375, 0.228, 0, 0.12, 0);
  det(body, G.box(0.05, 0.025, 0.012), glowSoft, -0.175, 1.418, 0.256);
  add(body, G.cyl(0.012, 0.012, 0.11, 6), dark, -0.235, 1.3, 0.21, 0.2, 0, 0.35);
  add(body, G.cyl(0.012, 0.012, 0.12, 6), dark, -0.255, 1.22, 0.17, 0.2, 0, 0.2);
  // side plates + shoulder straps + collar
  for (const side of [-1, 1]) {
    add(body, G.box(0.045, 0.3, 0.22), armor2, side * 0.247, 1.28, 0);
    add(body, G.box(0.1, 0.055, 0.34), dark, side * 0.15, 1.505, 0.0);
    det(body, G.box(0.085, 0.03, 0.05), armor2, side * 0.15, 1.535, 0.135);
    det(body, G.box(0.085, 0.03, 0.05), armor2, side * 0.15, 1.535, -0.135);
  }
  add(body, G.box(0.3, 0.075, 0.27), armor2, 0, 1.51, 0);
  // backpack, radio unit, hydration tube, antennas
  add(body, G.box(0.38, 0.44, 0.175), dark, 0, 1.255, -0.24);
  add(body, G.box(0.34, 0.1, 0.17), armor, 0, 1.495, -0.235);
  add(body, G.box(0.15, 0.21, 0.06), armor2, -0.1, 1.3, -0.345);
  det(body, G.box(0.06, 0.03, 0.02), glowM, -0.1, 1.37, -0.378);
  det(body, G.box(0.05, 0.05, 0.02), redM, -0.1, 1.32, -0.378);
  for (let i = 0; i < 3; i++) det(body, G.box(0.32, 0.022, 0.02), armor2, 0, 1.12 + i * 0.075, -0.33);
  // antennas: long whip + stub
  add(body, G.cyl(0.012, 0.016, 0.52, 6), dark, 0.15, 1.8, -0.27);
  det(body, G.sph(0.022), redM, 0.15, 2.07, -0.27);
  add(body, G.cyl(0.016, 0.016, 0.16, 6), dark, -0.15, 1.67, -0.28);
  // hydration tube over right shoulder
  add(body, G.cyl(0.017, 0.017, 0.26, 8), mat(0x3a5468, { rough: 0.55 }), 0.187, 1.56, -0.16, 0.95, 0, 0);
  add(body, G.cyl(0.017, 0.017, 0.2, 8), mat(0x3a5468, { rough: 0.55 }), 0.196, 1.62, 0.03, 0.15, 0, 0.08);
  add(body, G.cyl(0.017, 0.017, 0.16, 8), mat(0x3a5468, { rough: 0.55 }), 0.19, 1.53, 0.14, -0.55, 0, 0);
  det(body, G.box(0.03, 0.035, 0.035), metal, 0.185, 1.45, 0.18);

  // ======================= arms (pauldrons, elbow pads, forearm bracers, scanner)
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.345, 1.395, 0); armR.position.set(0.345, 1.395, 0);
  armL.rotation.z = -0.15; armR.rotation.z = 0.14;
  body.add(armL, armR);
  const foreL = new THREE.Group(), foreR = new THREE.Group();
  foreL.position.set(0, -0.36, 0); foreR.position.set(0, -0.36, 0);
  armL.add(foreL); armR.add(foreR);

  for (const [arm, fore, side] of [[armL, foreL, -1], [armR, foreR, 1]]) {
    // heavy pauldron
    add(arm, G.sph(0.158), armor2, side * 0.025, 0.02, 0, 0, 0, side * -0.28, 1.16, 0.82, 1.08);
    add(arm, G.box(0.24, 0.04, 0.215), armor, side * 0.05, 0.095, 0, 0, 0, side * -0.28);
    det(arm, G.box(0.23, 0.02, 0.2), glowM, side * 0.052, 0.118, 0, 0, 0, side * -0.28);
    det(arm, G.box(0.03, 0.035, 0.17), metal, side * 0.17, 0.05, 0);
    // upper arm
    add(arm, G.cap(0.078, 0.24), cloth, 0, -0.19, 0);
    det(arm, G.box(0.05, 0.16, 0.14), armor, side * 0.07, -0.19, 0);
    // elbow pad (moves with forearm)
    add(fore, G.sph(0.085), armor2, 0, 0.0, -0.02, 0, 0, 0, 1.0, 1.05, 1.0);
    add(fore, G.box(0.14, 0.11, 0.07), armor, 0, 0.0, -0.09, 0.15, 0, 0);
    det(fore, G.box(0.145, 0.02, 0.075), glowSoft, 0, 0.005, -0.125, 0.15, 0, 0);
    // forearm + bracer
    add(fore, G.cap(0.07, 0.2), cloth, 0, -0.16, 0);
    add(fore, G.box(0.135, 0.17, 0.15), armor2, 0, -0.165, 0);
    det(fore, G.box(0.14, 0.025, 0.155), armor, 0, -0.09, 0);
    det(fore, G.box(0.14, 0.025, 0.155), armor, 0, -0.24, 0);
    det(fore, G.box(0.02, 0.1, 0.06), glowSoft, side * 0.07, -0.165, 0);
    // wrist console (left arm)
    if (side < 0) {
      det(fore, G.box(0.05, 0.06, 0.09), dark, -0.085, -0.235, 0.02);
      det(fore, G.box(0.012, 0.045, 0.07), glowM, -0.112, -0.235, 0.02);
    }
    // glove + fingers
    add(fore, G.sph(0.082), dark, 0, -0.31, 0, 0, 0, 0, 1.0, 1.0, 1.05);
    add(fore, G.box(0.11, 0.085, 0.115), dark, 0, -0.355, 0.015);
    det(fore, G.box(0.118, 0.02, 0.07), armor, 0, -0.325, -0.035);                    // knuckle guard
    det(fore, G.box(0.114, 0.055, 0.022), armor2, 0, -0.375, 0.075);
  }

  // handheld scanner (right hand): body, screen, emitter lens, antenna, grip
  const scanner = new THREE.Group();
  scanner.position.set(0.0, -0.37, 0.155); scanner.rotation.x = -0.12;
  foreR.add(scanner);
  add(scanner, G.box(0.17, 0.055, 0.24), armor2, 0, 0, 0);
  det(scanner, G.box(0.135, 0.018, 0.185), glowM, 0, 0.035, 0.012);                   // glowing screen
  det(scanner, G.box(0.11, 0.006, 0.14), mat(0x0a2230, { emissive: 0x2bb8dd, ei: 0.55, rough: 0.2 }), 0, 0.046, 0.012);
  det(scanner, G.box(0.18, 0.02, 0.02), glowSoft, 0, 0.0, 0.122);                     // front light bar
  add(scanner, G.cyl(0.032, 0.036, 0.075, 10), dark, 0, 0.0, 0.15, Math.PI / 2, 0, 0); // emitter head
  det(scanner, G.cyl(0.026, 0.026, 0.012, 10), glowM, 0, 0.0, 0.19, Math.PI / 2, 0, 0);
  add(scanner, G.box(0.045, 0.055, 0.1), dark, 0, -0.05, -0.03, 0, 0, 0);             // grip
  add(scanner, G.cyl(0.007, 0.007, 0.14, 6), dark, 0.075, 0.065, -0.09, 0.2, 0, -0.15); // short antenna
  const scannerGlow = addSpriteGlow(scanner, GLOW, 0.34, 0.4, 0, 0.04, 0.2);

  // ======================= head / helmet
  const head = new THREE.Group(); head.position.set(0, 1.64, 0); body.add(head);
  add(head, G.cyl(0.095, 0.115, 0.14, 12), dark, 0, -0.1, 0);                          // neck gaiter
  det(head, G.torus(0.1, 0.018, 6, 12), cloth, 0, -0.05, 0, Math.PI / 2, 0, 0);
  // helmet shell (layered dome + rear counterweight + rim)
  add(head, G.sph(0.228), armor, 0, 0.075, -0.01, 0, 0, 0, 1.0, 1.06, 1.06);
  add(head, G.sph(0.2), armor2, 0, 0.02, -0.06, 0, 0, 0, 1.03, 0.96, 0.9);
  add(head, G.cyl(0.205, 0.235, 0.065, 18), armor2, 0, 0.0, -0.01);                    // helmet rim band
  det(head, G.box(0.33, 0.035, 0.21), armor2, 0, 0.295, -0.015);                       // top rail
  det(head, G.box(0.2, 0.02, 0.03), glowSoft, 0, 0.318, -0.015);
  for (const side of [-1, 1]) {
    det(head, G.box(0.045, 0.045, 0.27), armor2, side * 0.224, 0.115, -0.005);         // side rail
    det(head, G.box(0.02, 0.03, 0.2), glowSoft, side * 0.247, 0.115, -0.005);
    add(head, G.box(0.085, 0.135, 0.135), armor2, side * 0.222, 0.015, 0.02);          // ear comm cup
    det(head, G.cyl(0.062, 0.062, 0.045, 12), dark, side * 0.268, 0.015, 0.02, 0, 0, Math.PI / 2);
    det(head, G.cyl(0.02, 0.02, 0.03, 8), glowSoft, side * 0.293, 0.015, 0.02, 0, 0, Math.PI / 2);
    det(head, G.box(0.09, 0.03, 0.1), armor, side * 0.22, 0.09, 0.02);
    // helmet bolts
    det(head, G.sph(0.014), metal, side * 0.205, 0.2, 0.06);
    det(head, G.sph(0.014), metal, side * 0.19, 0.24, -0.1);
  }
  // NVG shroud + quad-tube night vision goggles flipped down over the visor
  add(head, G.box(0.105, 0.095, 0.07), armor2, 0, 0.205, 0.205);
  det(head, G.box(0.06, 0.04, 0.03), metal, 0, 0.21, 0.245);
  const nvg = new THREE.Group(); nvg.position.set(0, 0.175, 0.235); head.add(nvg);
  add(nvg, G.box(0.3, 0.055, 0.06), dark, 0, 0.0, 0.02);
  for (const [tx, ty, tz, ry] of [[-0.112, 0.0, 0.1, -0.16], [-0.038, 0.008, 0.115, -0.05], [0.038, 0.008, 0.115, 0.05], [0.112, 0.0, 0.1, 0.16]]) {
    add(nvg, G.cyl(0.043, 0.048, 0.16, 12), dark, tx, ty, tz, 0.12, ry, 0);
    det(nvg, G.cyl(0.049, 0.049, 0.022, 12), armor2, tx, ty + 0.012, tz + 0.07, 0.12, ry, 0);
    det(nvg, G.cyl(0.036, 0.036, 0.012, 12), nvgM, tx * 1.06, ty + 0.02, tz + 0.086, 0.12, ry, 0); // glowing lens
  }
  const nvgGlowL = addSpriteGlow(nvg, NVG, 0.2, 0.34, -0.11, 0.03, 0.19);
  const nvgGlowR = addSpriteGlow(nvg, NVG, 0.2, 0.34, 0.11, 0.03, 0.19);
  // glowing cyan visor (wide wrap-around band)
  add(head, G.box(0.335, 0.105, 0.075), dark, 0, 0.05, 0.155);                          // visor housing
  add(head, G.box(0.285, 0.062, 0.05), glowM, 0, 0.052, 0.196);                         // main visor glow
  det(head, G.box(0.05, 0.055, 0.11), glowSoft, -0.168, 0.052, 0.148, 0, -0.72, 0);     // wrap-around sides
  det(head, G.box(0.05, 0.055, 0.11), glowSoft, 0.168, 0.052, 0.148, 0, 0.72, 0);
  det(head, G.box(0.2, 0.012, 0.02), mat(0xd6fbff, { emissive: 0x35d8ff, ei: 1.0, rough: 0.2 }), 0, 0.082, 0.203);
  const visorGlow = addSpriteGlow(head, GLOW, 0.36, 0.28, 0, 0.055, 0.235);
  // respirator / jaw guard
  add(head, G.box(0.21, 0.115, 0.135), armor2, 0, -0.055, 0.125);
  det(head, G.box(0.16, 0.03, 0.03), armor, 0, -0.02, 0.19);
  for (const vx of [-0.055, 0, 0.055]) {
    det(head, G.cyl(0.024, 0.028, 0.05, 8), dark, vx, -0.07, 0.185, Math.PI / 2, 0, 0);
    det(head, G.cyl(0.016, 0.016, 0.012, 8), armor, vx, -0.07, 0.213, Math.PI / 2, 0, 0);
  }
  add(head, G.cyl(0.05, 0.055, 0.07, 10), dark, -0.105, -0.075, 0.13, 0, 0, 0.45);      // side filter canister
  // boom mic from right ear cup to the respirator
  add(head, G.cyl(0.01, 0.01, 0.13, 6), dark, 0.185, -0.02, 0.115, 0.3, 0.5, 0.6);
  add(head, G.cyl(0.01, 0.01, 0.08, 6), dark, 0.13, -0.065, 0.17, 0.4, 0.9, 0);
  det(head, G.sph(0.024), dark, 0.1, -0.075, 0.195);
  // helmet strobe + rear battery pack
  add(head, G.box(0.12, 0.09, 0.05), dark, 0, 0.11, -0.225);
  det(head, G.sph(0.024), redM, 0.155, 0.265, -0.06);
  det(head, G.box(0.02, 0.03, 0.03), metal, -0.155, 0.265, -0.06);
  // forehead IR marker
  det(head, G.box(0.05, 0.022, 0.02), glowM, 0, 0.26, 0.16);

  const contact = addContactShadow(root, 0.52, 0.7);
  root.userData = {
    kind: 'oni', isOni: true, skin: 'tactical',
    rig: {
      visual, body, head, armL, armR, legL, legR, foreL, foreR, pelvis,
      glowMats, redMats, nvgMats, scannerGlow, visorGlow, nvgGlowL, nvgGlowR, scanner,
    },
    height: 2.05, headY: 2.0, contact,
  };
  return root;
}

// ---------------------------------------------------------------- Oni: sengoku warrior / ninja (v2 heavy detail)
let crestTexCache = null;
function crestTexture() {
  if (crestTexCache) return crestTexCache;
  const c = document.createElement('canvas'); c.width = 512; c.height = 640;
  const x = c.getContext('2d');
  // war-banner cloth: deep crimson field, gold frame, white roundel with 缶
  const g = x.createLinearGradient(0, 0, 0, 640);
  g.addColorStop(0, '#a8262c'); g.addColorStop(0.5, '#8c1b24'); g.addColorStop(1, '#6f141e');
  x.fillStyle = g; x.fillRect(0, 0, 512, 640);
  // weave streaks
  x.globalAlpha = 0.08; x.fillStyle = '#ffffff';
  for (let i = 0; i < 640; i += 6) x.fillRect(0, i, 512, 2);
  x.globalAlpha = 1;
  x.strokeStyle = '#e8c15a'; x.lineWidth = 22; x.strokeRect(18, 18, 476, 604);
  x.strokeStyle = '#7a5a16'; x.lineWidth = 4; x.strokeRect(32, 32, 448, 576);
  // top bar
  x.fillStyle = '#e8c15a'; x.fillRect(32, 32, 448, 46);
  x.fillStyle = '#6f141e'; x.font = '900 34px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('缶蹴衆', 256, 57);
  // roundel
  x.fillStyle = '#f6efd8'; x.beginPath(); x.arc(256, 300, 150, 0, Math.PI * 2); x.fill();
  x.strokeStyle = '#e8c15a'; x.lineWidth = 14; x.beginPath(); x.arc(256, 300, 142, 0, Math.PI * 2); x.stroke();
  x.fillStyle = '#8c1b24'; x.font = '900 190px sans-serif'; x.textBaseline = 'alphabetic';
  x.fillText('缶', 256, 368);
  // bottom kanji
  x.fillStyle = '#f6efd8'; x.font = '900 56px sans-serif'; x.textBaseline = 'middle';
  x.fillText('鬼 御 用', 256, 548);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  crestTexCache = t;
  return t;
}
let monTexCache = null;
function goldMonTexture() {
  if (monTexCache) return monTexCache;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 256, 256);
  x.strokeStyle = '#f2c14e'; x.lineWidth = 16; x.beginPath(); x.arc(128, 128, 108, 0, Math.PI * 2); x.stroke();
  x.fillStyle = '#f2c14e'; x.font = '900 128px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('缶', 128, 136);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  monTexCache = t;
  return t;
}

export function createOniSengoku() {
  const root = new THREE.Group();
  const visual = new THREE.Group(); root.add(visual);
  const body = new THREE.Group(); visual.add(body);
  // black lacquer × gold trim palette
  const lacq = mat(0x161a26, { rough: 0.28, metal: 0.55 });
  const lacq2 = mat(0x232a3e, { rough: 0.34, metal: 0.45 });
  const indigo = mat(0x232b52, { rough: 0.72, metal: 0.06 });
  const indigo2 = mat(0x2f3a6e, { rough: 0.62, metal: 0.1 });
  const crimson = mat(0x8e2026, { rough: 0.78, metal: 0.04 });
  const crimson2 = mat(0xb03038, { rough: 0.7 });
  const gold = mat(0xf0bd4a, { rough: 0.3, metal: 0.82 });
  const goldD = mat(0xb8862a, { rough: 0.4, metal: 0.7 });
  const skin = mat(0xdfb083, { rough: 0.78 });
  const dark = mat(0x101320, { rough: 0.82 });
  const cream = mat(0xf1ead6, { rough: 0.85 });
  const goldDS = mat(0xf0bd4a, { rough: 0.3, metal: 0.82, side: THREE.DoubleSide });
  const crimsonDS = mat(0x8e2026, { rough: 0.78, metal: 0.04, side: THREE.DoubleSide });
  const lacqDS = mat(0x161a26, { rough: 0.28, metal: 0.55, side: THREE.DoubleSide });
  const eyeM = glowMat(0xff9a2e, 1.5, 0x2a1400, 0.3);

  // ======================= hakama legs (pivot 0.70; waraji soles on the ground)
  const HP = 0.70;
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.132, HP, 0); legR.position.set(0.132, HP, 0);
  body.add(legL, legR);
  for (const [leg, side] of [[legL, -1], [legR, 1]]) {
    // baggy hakama thigh: top extends above the hip pivot with a wide radius
    add(leg, G.cyl(0.146, 0.188, 0.54, 14), indigo, 0, -0.235, 0);
    det(leg, G.box(0.02, 0.42, 0.02), indigo2, side * 0.05, -0.3, 0.176);              // pleat line
    det(leg, G.box(0.02, 0.42, 0.02), indigo2, -side * 0.06, -0.3, 0.172);
    // hakama hem band
    det(leg, G.cyl(0.158, 0.168, 0.05, 14), indigo2, 0, -0.47, 0);
    // knee guard (tateage) + gold ties
    add(leg, G.box(0.135, 0.115, 0.05), lacq2, 0, -0.44, 0.125, -0.1, 0, 0);
    det(leg, G.box(0.14, 0.022, 0.055), gold, 0, -0.4, 0.128, -0.1, 0, 0);
    det(leg, G.box(0.14, 0.022, 0.055), gold, 0, -0.48, 0.12, -0.1, 0, 0);
    // suneate (shin guard) with gold lacing
    add(leg, G.box(0.13, 0.22, 0.05), lacq, 0, -0.575, 0.115);
    for (let i = 0; i < 3; i++) det(leg, G.box(0.135, 0.018, 0.055), gold, 0, -0.52 - i * 0.055, 0.117);
    // ankle tabi + waraji sandal (sole world 0..0.036)
    add(leg, G.cyl(0.078, 0.085, 0.13, 10), cream, 0, -(HP - 0.155), 0.005);
    add(leg, G.box(0.13, 0.085, 0.225), cream, 0, -(HP - 0.078), 0.05);
    det(leg, G.sph(0.062), cream, 0, -(HP - 0.072), 0.152, 0, 0, 0, 1.0, 0.72, 0.78);
    add(leg, G.box(0.156, 0.036, 0.28), dark, 0, -(HP - 0.018), 0.055);               // waraji sole
    det(leg, G.box(0.16, 0.012, 0.284), mat(0x6a4a26, { rough: 0.9 }), 0, -(HP - 0.036), 0.055); // straw edge
    det(leg, G.box(0.136, 0.02, 0.03), crimson2, 0, -(HP - 0.105), 0.158);             // toe strap
    det(leg, G.torus(0.085, 0.012, 6, 12), crimson2, 0, -(HP - 0.125), 0.0, Math.PI / 2, 0, 0);
  }

  // ======================= pelvis: hakama waist, obi, kusazuri skirt armor, katana
  const pelvis = new THREE.Group(); pelvis.name = 'pelvis'; body.add(pelvis);
  add(pelvis, G.sph(0.17), indigo, -0.132, HP, 0);
  add(pelvis, G.sph(0.17), indigo, 0.132, HP, 0);
  add(pelvis, G.cyl(0.288, 0.322, 0.28, 16), indigo, 0, 0.83, 0, 0, 0, 0, 1, 1, 0.86);
  // crimson obi sash + knot + hanging ends
  add(pelvis, G.cyl(0.305, 0.32, 0.12, 16), crimson, 0, 0.965, 0, 0, 0, 0, 1, 1, 0.86);
  det(pelvis, G.torus(0.307, 0.018, 6, 20), crimson2, 0, 1.02, 0, Math.PI / 2, 0, 0, 1, 0.86, 1);
  add(pelvis, G.box(0.17, 0.115, 0.085), crimson2, 0, 0.96, 0.25);
  add(pelvis, G.box(0.075, 0.27, 0.035), crimson, -0.07, 0.81, 0.275, 0.08, 0, 0.1);
  add(pelvis, G.box(0.075, 0.24, 0.035), crimson, 0.07, 0.825, 0.275, 0.08, 0, -0.1);
  det(pelvis, G.box(0.08, 0.02, 0.04), gold, -0.07, 0.685, 0.285);
  det(pelvis, G.box(0.08, 0.02, 0.04), gold, 0.07, 0.71, 0.285);
  // kusazuri (tasset skirt): 6 laced panels around the hips — covers the torso/leg junction
  const panelDefs = [[-34, 0.3, 3], [34, 0.3, 3], [-90, 0.31, 3], [90, 0.31, 3], [-146, 0.3, 3], [146, 0.3, 3]];
  for (const [deg, rad, rows] of panelDefs) {
    const a = deg * Math.PI / 180;
    const pg = new THREE.Group();
    pg.position.set(Math.sin(a) * rad, 0.925, Math.cos(a) * rad * 0.88);
    pg.rotation.y = a;
    pelvis.add(pg);
    for (let r = 0; r < rows; r++) {
      const y = -0.035 - r * 0.092;
      const out = 0.035 + r * 0.022;
      // lacquered plate with crimson lacing and gold trim
      add(pg, G.box(0.255, 0.082, 0.036), lacq2, 0, y, out, 0.2, 0, 0);
      det(pg, G.box(0.262, 0.02, 0.042), gold, 0, y + 0.038, out + 0.002, 0.2, 0, 0);
      for (let k = -2; k <= 2; k++) det(pg, G.box(0.018, 0.058, 0.045), crimson2, k * 0.05, y, out + 0.003, 0.2, 0, 0);
    }
  }
  // katana in scabbard on the left hip (sheathed, decorative)
  const sword = new THREE.Group();
  sword.position.set(-0.3, 0.955, 0.0);
  sword.rotation.set(1.24, -0.22, 0.06);
  pelvis.add(sword);
  add(sword, G.cyl(0.032, 0.038, 0.72, 10), lacq, 0, -0.38, 0);                        // saya
  det(sword, G.cyl(0.04, 0.04, 0.035, 10), gold, 0, -0.03, 0);                         // koiguchi
  det(sword, G.cyl(0.04, 0.035, 0.03, 10), gold, 0, -0.735, 0);                        // kojiri
  det(sword, G.box(0.02, 0.02, 0.07), gold, 0, -0.3, 0.035);                           // cord
  det(sword, G.torus(0.068, 0.016, 6, 12), gold, 0, 0.012, 0);                         // tsuba
  add(sword, G.cyl(0.028, 0.032, 0.24, 10), dark, 0, 0.135, 0);                        // tsuka
  for (let i = 0; i < 4; i++) det(sword, G.torus(0.031, 0.008, 5, 8), goldD, 0, 0.045 + i * 0.055, 0, Math.PI / 2, 0, 0);
  det(sword, G.sph(0.036), gold, 0, 0.262, 0);

  // ======================= do (cuirass) + jinbaori + mon
  add(body, G.cyl(0.272, 0.31, 0.5, 16), lacq, 0, 1.235, 0, 0, 0, 0, 1, 1, 0.82);
  // lamellar lacing rows around the cuirass
  for (let i = 0; i < 5; i++) {
    det(body, G.box(0.33, 0.032, 0.03), crimson2, 0, 1.06 + i * 0.083, 0.238 + (i - 2) * -0.003);
    det(body, G.box(0.34, 0.014, 0.036), gold, 0, 1.095 + i * 0.083, 0.238);
  }
  // chest gold mon (缶 crest) — plane with transparent gold texture
  const monMat = new THREE.MeshBasicMaterial({ map: goldMonTexture(), transparent: true, alphaTest: 0.35, toneMapped: false, side: THREE.DoubleSide });
  const mon = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), monMat);
  mon.position.set(0, 1.34, 0.247); mon.rotation.x = -0.06; body.add(mon);
  det(body, G.torus(0.04, 0.012, 6, 12), crimson2, 0, 1.2, 0.252, 0, 0, 0);            // agemaki knot
  det(body, G.box(0.02, 0.16, 0.02), crimson2, -0.03, 1.13, 0.252, 0, 0, 0.35);
  det(body, G.box(0.02, 0.16, 0.02), crimson2, 0.03, 1.13, 0.252, 0, 0, -0.35);
  // collar
  add(body, G.cyl(0.17, 0.215, 0.085, 14), lacq2, 0, 1.505, 0, 0, 0, 0, 1, 1, 0.86);
  det(body, G.torus(0.175, 0.016, 6, 16), gold, 0, 1.545, 0, Math.PI / 2, 0, 0, 1, 0.86, 1);
  // jinbaori (sleeveless surcoat) — back panel + front lapels, crimson with gold crest
  add(body, G.box(0.56, 0.68, 0.055), crimson, 0, 1.19, -0.268, 0.07, 0, 0);
  add(body, G.box(0.6, 0.1, 0.07), gold, 0, 0.865, -0.3);
  add(body, G.box(0.5, 0.07, 0.075), gold, 0, 1.515, -0.272);
  const backMonMat = new THREE.MeshBasicMaterial({ map: goldMonTexture(), transparent: true, alphaTest: 0.35, toneMapped: false, side: THREE.DoubleSide });
  const bmon = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), backMonMat);
  bmon.position.set(0, 1.25, -0.303); bmon.rotation.y = Math.PI; body.add(bmon);
  for (const side of [-1, 1]) {
    add(body, G.box(0.1, 0.55, 0.05), crimson, side * 0.185, 1.24, 0.228, 0.02, 0, side * -0.06);
    det(body, G.box(0.03, 0.55, 0.055), gold, side * 0.148, 1.24, 0.232, 0.02, 0, side * -0.06);
    add(body, G.box(0.24, 0.06, 0.34), crimson, side * 0.33, 1.485, 0, 0, 0, side * -0.28);
    det(body, G.box(0.25, 0.025, 0.35), gold, side * 0.345, 1.512, 0, 0, 0, side * -0.28);
    // shoulder straps (watagami)
    add(body, G.box(0.09, 0.055, 0.3), lacq, side * 0.19, 1.5, 0.02);
    det(body, G.box(0.095, 0.02, 0.31), gold, side * 0.19, 1.53, 0.02);
  }
  // sashimono (back banner) pole + bracket
  add(body, G.cyl(0.024, 0.026, 1.46, 8), lacq, 0.34, 1.78, -0.3);
  add(body, G.cyl(0.02, 0.02, 0.16, 8), gold, 0.34, 2.52, -0.3);
  add(body, G.box(0.12, 0.07, 0.09), dark, 0.34, 1.18, -0.29);
  add(body, G.box(0.5, 0.035, 0.035), lacq, 0.58, 2.42, -0.3);                          // banner crossbar
  // banner cloth: 4 stacked strips, each pivoting at the pole so it flutters
  const banner = new THREE.Group(); banner.position.set(0.36, 2.4, -0.3);
  body.add(banner);
  const crestBase = crestTexture();
  const strips = [];
  let cur = banner;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group();
    if (i > 0) seg.position.y = -0.154;
    const tex = crestBase.clone(); tex.needsUpdate = true;
    tex.repeat.set(1, 0.25); tex.offset.set(0, 0.75 - i * 0.25);
    const m = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.88 });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.156), m);
    pl.position.set(0.235, -0.078, 0); pl.castShadow = true;
    seg.add(pl);
    const pl2 = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.156), m);
    pl2.position.set(0.235, -0.078, -0.004); pl2.rotation.y = Math.PI;
    seg.add(pl2); cur.add(seg); strips.push(seg); cur = seg;
  }

  // ======================= arms (sode shoulder armor, kote gauntlets)
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.355, 1.4, 0); armR.position.set(0.355, 1.4, 0);
  armL.rotation.z = -0.17; armR.rotation.z = 0.16;
  body.add(armL, armR);
  const foreL = new THREE.Group(), foreR = new THREE.Group();
  foreL.position.set(0, -0.32, 0); foreR.position.set(0, -0.32, 0);
  armL.add(foreL); armR.add(foreR);
  for (const [arm, fore, side] of [[armL, foreL, -1], [armR, foreR, 1]]) {
    // sode (big layered shoulder guard) — moves with the arm
    for (let r = 0; r < 3; r++) {
      add(arm, G.box(0.25, 0.086, 0.33), lacq, side * (0.015 + r * 0.014), 0.055 - r * 0.082, 0, 0, 0, side * -0.22);
      det(arm, G.box(0.258, 0.022, 0.338), gold, side * (0.015 + r * 0.014), 0.09 - r * 0.082, 0, 0, 0, side * -0.22);
      for (let k = -2; k <= 2; k++) det(arm, G.box(0.024, 0.058, 0.34), crimson2, side * (0.015 + r * 0.014) + k * 0.046, 0.055 - r * 0.082, 0, 0, 0, side * -0.22);
    }
    // upper arm (cloth sleeve)
    add(arm, G.cap(0.078, 0.2), indigo, 0, -0.15, 0);
    // forearm: kote (armor sleeve) with gold splint plates
    add(fore, G.cyl(0.076, 0.088, 0.2, 12), lacq2, 0, -0.115, 0);
    for (let i = 0; i < 3; i++) det(fore, G.box(0.11, 0.02, 0.1), gold, 0, -0.045 - i * 0.062, -0.02, Math.PI / 2, 0, 0);
    det(fore, G.box(0.17, 0.03, 0.17), goldD, 0, -0.025, 0, 0, 0, 0, 1, 1, 1);
    add(fore, G.sph(0.062), skin, 0, -0.265, 0);
    add(fore, G.box(0.072, 0.07, 0.09), skin, 0, -0.3, 0.012);
    det(fore, G.box(0.074, 0.02, 0.042), skin, 0, -0.278, 0.058);
  }

  // ======================= head: fierce face + glowing eyes + kabuto (黒漆×金縁, 三日月前立, layered shikoro)
  const head = new THREE.Group(); head.position.set(0, 1.665, 0); body.add(head);
  add(head, G.cyl(0.085, 0.1, 0.12, 12), dark, 0, -0.095, 0);                          // neck guard
  add(head, G.sph(0.188), skin, 0, 0.0, 0.035, 0, 0, 0, 1, 1.03, 0.96);                // face (pushed forward under the brim)
  // nose + cheek shading
  det(head, G.sph(0.028), skin, 0, -0.012, 0.218, 0, 0, 0, 0.9, 1.1, 0.9);
  // glowing amber eyes + fierce brows + eye glow sprites
  const eyeGlows = [];
  for (const sx of [-1, 1]) {
    add(head, G.sph(0.042), eyeM, sx * 0.072, 0.022, 0.196, 0, 0, sx * -0.24, 1.22, 0.68, 0.45);
    det(head, G.box(0.105, 0.03, 0.035), dark, sx * 0.074, 0.09, 0.196, 0, 0, sx * -0.42);
    det(head, G.box(0.045, 0.012, 0.02), mat(0xfff2c8, { emissive: 0xffe0a0, ei: 1.8, rough: 0.2 }), sx * 0.066, 0.03, 0.224, 0, 0, sx * -0.24);
    const eg = addSpriteGlow(head, 0xff9a2e, 0.15, 0.32, sx * 0.075, 0.025, 0.225);
    eyeGlows.push(eg);
  }
  // mouth (fierce grimace)
  det(head, G.box(0.11, 0.03, 0.03), mat(0x2a1214), 0, -0.078, 0.203);
  det(head, G.box(0.085, 0.012, 0.02), mat(0xf6efe2, { rough: 0.5 }), 0, -0.066, 0.21);
  det(head, G.box(0.16, 0.03, 0.03), skin, 0, -0.105, 0.19);                           // jaw
  add(head, G.box(0.185, 0.05, 0.05), dark, 0, -0.125, 0.155);                         // chin cord
  // ---- kabuto (raised 5cm so brows + glowing eyes read clearly under the brim)
  const kab = new THREE.Group(); kab.position.y = 0.055; head.add(kab);
  // bowl (black lacquer) raised so the face stays clearly visible
  add(kab, G.hemi(0.232, 0.0, Math.PI / 2), lacq, 0, 0.135, -0.01, -0.05, 0, 0, 1, 1.06, 1.06);
  add(kab, G.sph(0.225), lacq, 0, 0.105, -0.012, 0, 0, 0, 1.02, 0.62, 1.04);          // lower bowl fill
  // radial ribs (suji) on the bowl
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + 0.2;
    const rib = det(kab, G.box(0.012, 0.26, 0.018), goldD, Math.sin(a) * 0.155, 0.235, Math.cos(a) * 0.155 - 0.01);
    rib.rotation.set(Math.cos(a) * 0.62, a, -Math.sin(a) * 0.62);
  }
  // brim (mabizashi) + gold edge
  add(kab, G.cyl(0.236, 0.305, 0.065, 20), lacq, 0, 0.135, 0.0, -0.1, 0, 0, 1, 1, 1.04);
  add(kab, G.torus(0.292, 0.024, 8, 24), gold, 0, 0.12, 0.012, Math.PI / 2 - 0.1, 0, 0, 1, 1.04, 1);
  // fukigaeshi (turn-back ear flaps) with gold trim
  for (const side of [-1, 1]) {
    add(kab, G.box(0.032, 0.15, 0.15), lacq2, side * 0.27, 0.14, 0.03, 0, side * 0.55, 0);
    det(kab, G.box(0.036, 0.155, 0.03), gold, side * 0.288, 0.14, 0.105, 0, side * 0.55, 0);
    det(kab, G.sph(0.028), gold, side * 0.275, 0.19, 0.075);
  }
  // shikoro (layered neck guard) — 4 flared laced bands, open at the front so the face + eyes read clearly
  const shikoro = [
    { rt: 0.232, rb: 0.3, h: 0.085, y: 0.075, m: crimsonDS, trim: 0.3, ty: 0.075 },
    { rt: 0.272, rb: 0.35, h: 0.09, y: 0.0, m: lacqDS, trim: 0.35, ty: 0.0 },
    { rt: 0.315, rb: 0.4, h: 0.09, y: -0.078, m: crimsonDS, trim: 0.4, ty: -0.078 },
    { rt: 0.36, rb: 0.45, h: 0.085, y: -0.155, m: lacqDS, trim: 0.45, ty: -0.155 },
  ];
  const SH_START = Math.PI * 0.6, SH_LEN = Math.PI * 0.8;
  for (const s of shikoro) {
    add(kab, G.band(s.rt, s.rb, s.h, SH_START, SH_LEN, 22), s.m, 0, s.y, -0.02, -0.12, 0, 0);
    det(kab, G.band(s.rt + 0.004, s.rt + 0.008, 0.018, SH_START, SH_LEN, 22), goldD, 0, s.y + s.h * 0.5, -0.02, -0.12, 0, 0);
  }
  // gold lacing dots around the middle shikoro band
  for (let i = 0; i <= 14; i++) {
    const a = SH_START + SH_LEN * (i / 14);
    det(kab, G.box(0.022, 0.06, 0.022), crimson2, Math.sin(a) * 0.335, -0.035, Math.cos(a) * 0.335 - 0.02, Math.cos(a) * 0.1, a, 0);
  }
  // golden crescent crest (三日月前立) + holder
  add(kab, G.torus(0.185, 0.032, 8, 26, Math.PI * 1.12), gold, 0, 0.33, 0.195, 0, 0, -Math.PI * 0.06);
  det(kab, G.torus(0.185, 0.032, 8, 26, Math.PI * 1.12), goldD, 0, 0.33, 0.18, 0, 0, -Math.PI * 0.06);
  det(kab, G.sph(0.055), gold, 0, 0.205, 0.205, 0, 0, 0, 1.35, 1.0, 0.5);
  det(kab, G.box(0.11, 0.05, 0.04), goldD, 0, 0.185, 0.225);
  // helmet top knob
  det(kab, G.cyl(0.04, 0.06, 0.045, 10), gold, 0, 0.385, -0.01);

  const contact = addContactShadow(root, 0.56, 0.7);
  root.userData = {
    kind: 'oni', isOni: true, skin: 'sengoku',
    rig: {
      visual, body, head, armL, armR, legL, legR, foreL, foreR, pelvis,
      eyeM, eyeGlows, bannerStrips: strips,
    },
    height: 2.15, headY: 2.15, contact,
  };
  return root;
}

export function createOni(skin) {
  return skin === 'sengoku' ? createOniSengoku() : createOniTactical();
}

// ---------------------------------------------------------------- animation
export function animateChar(root, dt, st) {
  // st: { speed, sprint, crouch, sitting, called, kickT, time, moving, searchT }
  const u = root.userData, r = u.rig;
  if (!u.anim) u.anim = { phase: 0, t: Math.random() * 5, crouch: 0, sit: 0, lean: 0, breath: Math.random() * 6 };
  const a = u.anim;
  a.t += dt;
  const isOni = !!u.isOni;
  const sp = st.speed || 0;
  const moving = sp > 0.25 && !st.sitting;
  if (moving) a.phase += dt * (isOni ? (sp > 5.2 ? 11.2 : sp > 3.4 ? 8.6 : 6.2) : (sp > 4.6 ? 14.5 : sp > 2.8 ? 10.5 : 7.5));
  const ampBase = sp > (isOni ? 5.2 : 4.6) ? (isOni ? 0.58 : 0.84) : sp > (isOni ? 3.4 : 2.8) ? (isOni ? 0.44 : 0.58) : 0.34;
  const amp = moving ? ampBase * (isOni ? 1 : 1) : 0;
  const ph = a.phase;

  // smooth crouch / sit
  const crouchT = st.crouch && !st.sitting ? 1 : 0;
  const sitT = st.sitting ? 1 : 0;
  a.crouch += (crouchT - a.crouch) * Math.min(1, dt * 14);
  a.sit += (sitT - a.sit) * Math.min(1, dt * 10);

  let legL = Math.sin(ph) * amp, legR = -Math.sin(ph) * amp;
  let armL = -Math.sin(ph) * amp * 0.9, armR = Math.sin(ph) * amp * 0.9;
  let foreL = 0, foreR = 0;
  let bob = moving ? Math.abs(Math.sin(ph)) * (isOni ? 0.055 : 0.05) * (sp > (isOni ? 5.2 : 4.6) ? 1.55 : 1.1) : Math.sin(a.t * (isOni ? 1.1 : 2.2)) * (isOni ? 0.012 : 0.008);
  let lean = st.sprint && moving ? (isOni ? 0.2 : 0.16) : 0;
  let armLz = isOni ? -0.22 : -0.14, armRz = isOni ? 0.18 : 0.14;
  let bodyRoll = moving ? Math.sin(ph) * 0.045 * (sp > 4.6 ? 1.2 : 0.6) : Math.sin(a.t * 1.3) * 0.01;
  let headYaw = 0, headPitch = 0, headRoll = 0;
  let scaleY = 1 + 0.05 * a.crouch + 0.05 * a.sit, scaleXZ = 1 + 0.06 * a.crouch + 0.05 * a.sit;

  if (a.crouch > 0.01) {
    lean += 0.24 * a.crouch;
    legL += -0.5 * a.crouch; legR += 0.5 * a.crouch;
    armL += 0.35 * a.crouch; armR += 0.35 * a.crouch;
  }
  if (a.sit > 0.01) {
    // sitting in prison, waving for rescue
    legL = -1.45 * a.sit; legR = -1.45 * a.sit;
    armL = -0.5 * a.sit;
    armR = 0;
    armRz = (isOni ? 0.1 : 0.25) + a.sit * (2.35 + Math.sin(a.t * 7.5) * 0.32);
    bob = -0.2 * a.sit;
    lean = 0.05 * a.sit;
  }
  if (st.kickT > 0) {
    const k = Math.sin(Math.min(1, st.kickT / 0.34) * Math.PI);
    legR = -1.5 * k; armL = 0.8 * k; armR = -0.7 * k; lean = -0.12 * k;
    foreR = 0;
  }
  if (st.called) {
    headRoll = Math.sin(a.t * 42) * 0.06; // caught-off-guard tremble
  }

  if (isOni) {
    // heavy breathing chest + weight shift
    const breath = Math.sin(a.t * (moving && sp > 5.2 ? 3.6 : 1.7) + a.breath);
    bob += (breath * 0.5 + 0.5) * 0.008;   // breathing rises only → soles never sink below the ground
    scaleY += breath * 0.006;
    bodyRoll += moving ? 0 : Math.sin(a.t * 0.9) * 0.012;
    // scanner arm carried across the body, elbow bent
    foreR = -0.95 - Math.sin(ph * 1) * 0.12 * (moving ? 1 : 0);
    foreL = -0.35;
    armR = armR * 0.45 - 0.28;
    armL = armL * 0.6;
    armLz = -0.24; armRz = 0.2;
    // guard stance: legs slightly bent outward — keep simple rotation
    if (!moving && !st.sitting && a.crouch < 0.01) {
      legL = 0.022 + Math.sin(a.t * 0.9) * 0.006; legR = -0.022 - Math.sin(a.t * 0.9) * 0.006;
    }
    // head scanning (alert sweep when idle; faster sweep while searching)
    headYaw = moving ? Math.sin(a.t * 1.5) * 0.2 : Math.sin(a.t * 1.25) * 0.55;
    if (st.searchT > 0) {
      armR = -1.05 + Math.sin(a.t * 18) * 0.045;   // raise scanner
      foreR = -1.35 + Math.sin(a.t * 15) * 0.04;
      headYaw = Math.sin(a.t * 7) * 0.36;
      lean += 0.08;
    }
    // pulsing emissive (cyan visor / scanner / red LED) and green NVG lenses
    const pulse = 0.5 + 0.5 * Math.sin(a.t * 2.6);
    if (r.glowMats) for (let i = 0; i < r.glowMats.length; i++) r.glowMats[i].emissiveIntensity = (i === 0 ? 1.25 : 0.82) + pulse * 0.3 + (st.searchT > 0 ? 0.75 + 0.3 * Math.sin(a.t * 16) : 0);
    if (r.redMats) for (const m of r.redMats) m.emissiveIntensity = (Math.sin(a.t * 5) > 0.55 ? 2.0 : 0.35);
    if (r.nvgMats) for (const m of r.nvgMats) m.emissiveIntensity = 1.3 + 0.2 * Math.sin(a.t * 3.2);
    if (r.scannerGlow) r.scannerGlow.material.opacity = 0.2 + 0.08 * Math.sin(a.t * 4) + (st.searchT > 0 ? 0.18 : 0);
    if (r.visorGlow) r.visorGlow.material.opacity = 0.13 + 0.05 * pulse;
    // sengoku extras: glowing eyes + fluttering sashimono banner
    if (r.eyeM) {
      r.eyeM.emissiveIntensity = 1.5 + 0.32 * Math.sin(a.t * 3.1) + (st.searchT > 0 ? 0.7 : 0);
      if (r.eyeGlows) for (const g of r.eyeGlows) g.material.opacity = 0.28 + 0.1 * Math.sin(a.t * 3.1);
    }
    if (r.bannerStrips) {
      const wind = 1 + (st.sprint && moving ? 0.5 : 0);
      for (let i = 0; i < r.bannerStrips.length; i++) {
        const s = r.bannerStrips[i];
        s.rotation.y = Math.sin(a.t * 3.4 - i * 0.85) * 0.22 * wind * (0.4 + i * 0.25);
        s.rotation.x = Math.sin(a.t * 2.2 - i * 0.6) * 0.05 * wind;
      }
    }
    if (r.bannerStrips) { r.body.position.z = 0; }
  } else {
    // kids: gentle arm/shoulder naturalness
    foreL = -0.12 - (moving ? Math.abs(Math.sin(ph)) * 0.18 : 0);
    foreR = -0.12 - (moving ? Math.abs(Math.sin(ph)) * 0.18 : 0);
    headYaw = 0;
  }

  r.legL.rotation.x = legL; r.legR.rotation.x = legR;
  r.armL.rotation.x = armL; r.armR.rotation.x = armR;
  r.armL.rotation.z = armLz; r.armR.rotation.z = armRz;
  if (r.foreL) r.foreL.rotation.x = foreL;
  if (r.foreR) r.foreR.rotation.x = foreR;
  r.body.rotation.x = lean;
  r.body.rotation.z = bodyRoll;
  r.body.position.y = bob;
  r.head.rotation.y += (headYaw - r.head.rotation.y) * Math.min(1, dt * 10);
  r.head.rotation.x = headPitch;
  r.head.rotation.z = headRoll;
  // squash (feet stay on the ground; Oni are drawn larger and heavier)
  const base = isOni ? 1.1 : 1;
  const sq = scaleY - 0.27 * a.crouch - 0.06 * a.sit;
  r.visual.scale.set(base * scaleXZ, base * sq, base * scaleXZ);
  if (u.contact) {
    // contact shadow widens slightly when airborne/leaning, stays under the root
    const c = isOni ? 0.62 : 0.6;
    u.contact.material.opacity = c * (1 - 0.18 * a.sit);
  }
}
