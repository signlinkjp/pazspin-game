// Galopebble 3D — exaggerated original cast ("designer-vinyl mascot league").
// Every species gets one bold, readable signature silhouette feature.
// Local coordinates: hundredths of the animal's nominal size — x forward, y sideways, z up.
// v4: all animals drawn 1.22× larger (was 1.32 → now 1.61 of the silhouette length). Cursors, rings, shadows, gauge & lobby framing all derive from this one value.
globalThis.GALOPEBBLE_ANIMAL_SCALE = 1.61;
globalThis.animalModel = (() => {
  const INK='#24202b', IVORY='#fff1cc', WHITE='#fffaf0', PINK='#f3a6b4';

  // --- per-species silhouette specs ---
  const S = [
    { // 0 チーター: stretched sprinter — long low body, tiny head, whip tail
      coat:'#f6c453', dark:'#a86f27', light:'#fff1d0',
      hip:34, width:10, depth:11, len:24, neck:42, headH:47, skull:7.6, skullW:.9,
      r:2.4, flank:.62, frontX:.84, rearX:.86, stretch:3.6, headReach:2.6, kickDip:4,
      footK:1.16, footW:.95, footH:.72, ring:31 },
    { // 1 ライオン: gigantic radiant mane crown, broad chest, brush-tip tail
      coat:'#e0a94f', dark:'#8a5320', light:'#ffe9c2',
      hip:34, width:15.5, depth:15, len:21, neck:33, headH:49, skull:13.5,
      r:4.2, flank:.7, frontX:.84, rearX:.86, frontFootK:1.22, footK:1.3, footW:1.05, nT:9, neckBX:14, ring:34 },
    { // 2 トラ: broad shoulders, huge round head with cheek ruffs, striped kit
      coat:'#f08a2c', dark:'#8a4218', light:'#fff2dd',
      hip:36, width:17, depth:15.5, len:21, neck:32, headH:48, skull:14,
      r:4.8, flank:.68, frontX:.84, rearX:.86, frontFootK:1.14, footK:1.3, footW:1.05, stretch:1.2,
      legBands:INK, nT:10.5, neckBX:15, ring:32 },
    { // 3 ヒョウ: round-headed stocky cat with a giant tail curled over its back
      coat:'#f0b64e', dark:'#8f5a1f', light:'#fff0d2',
      hip:34, width:12.5, depth:13, len:19.5, neck:34, headH:47, skull:11.5,
      r:4.2, flank:.68, footK:1.34, footW:1.08, nT:9.6, neckBX:14, ring:29 },
    { // 4 オオカミ: towering pointed ears, raised howling snout, huge bushy tail
      coat:'#9aa7b8', dark:'#4e5c6d', light:'#e9eef4',
      hip:36, width:11.5, depth:13.5, len:21, neck:34, headH:55, skull:9.5,
      r:3.5, flank:.66, footK:1.3, footW:1.0, nT:8.4, neckBX:15, ring:27 },
    { // 5 キツネ: tail bigger than the body, oversized ears with black tips
      coat:'#f0802e', dark:'#8a3c1a', light:'#fffaf0',
      hip:30, width:10, depth:11, len:18.5, neck:30, headH:45, skull:9,
      r:2.4, flank:.62, footK:1.2, footW:.95, footH:.74, socks:true, nT:6.2, neckBX:13, ring:28 },
    { // 6 イヌ: giant floppy ears, big friendly muzzle, wagging tail
      coat:'#c9915c', dark:'#6f4a2c', light:'#f7e3c2',
      hip:32, width:12.5, depth:13.5, len:19.5, neck:31, headH:47, skull:11.5,
      r:4.0, flank:.68, footK:1.35, footW:1.08, lowerC:'#f7e3c2', footColor:'#f7e3c2', nT:8.8, neckBX:14, ring:28 },
    { // 7 ウマ: arched long neck, flowing mane, long tail, powerful legs
      coat:'#b06a43', dark:'#5f3524', light:'#f5dcc2', mane:'#3d2519',
      hip:38, width:14.5, depth:16, len:22, neck:36, headH:63.5, skull:9,
      r:3.5, flank:.64, frontX:.8, rearX:.84, footK:1.5, footW:1.25, footH:.85, footColor:'#3b2f29', nT:7.4, ring:30 },
    { // 8 シマウマ: bold stripes, tall spiky mohawk mane, upright posture
      coat:'#f5f1e4', dark:'#3a3a46', light:'#ffffff',
      hip:35, width:13.5, depth:14, len:20.5, neck:34, headH:58, skull:10,
      r:3.2, flank:.64, legBands:INK, footK:1.3, footW:1.1, footColor:INK, nT:6.8, ring:30 },
    { // 9 シカ: towering branching antlers, slender legs, leaf ears, white rump spots
      coat:'#c98f5e', dark:'#7a4f33', light:'#fbeeda',
      hip:38, width:10.5, depth:12, len:18.5, neck:31, headH:66, skull:8.5,
      r:2.2, flank:.6, footK:1.15, footW:.9, footH:.72, footColor:'#3b2f29', nT:4.8, ring:26 },
    { // 10 キリン: super tall, dramatically long neck, ossicones, towering silhouette
      coat:'#f0bd5f', dark:'#9a5e29', light:'#ffe9b8',
      hip:52, width:13.5, depth:15, len:19, neck:36, headH:112, skull:9.5,
      r:3.6, flank:.62, frontX:.76, rearX:.8, footK:1.35, footW:1.1, footH:.85, footColor:'#3b2f29',
      stretch:1.0, headReach:1.2, kickDip:2, nT:6.4, ring:29 },
    { // 11 ゾウ: huge chunky powerhouse, gigantic fan ears, very long curling trunk, bold tusks
      coat:'#96a3ad', dark:'#5f6b76', light:'#d8e0e6',
      hip:41, width:24, depth:23, len:25, neck:36, headH:54, skull:17, skullW:.97,
      r:7.4, flank:.62, frontX:.78, rearX:.8, footK:1.22, footW:1.08, footH:.62, footColor:'#96a3ad',
      nails:true, stretch:.6, headReach:.6, kickDip:1.5, nT:13, neckBX:15, ring:34 },
    { // 12 サイ: super chunky armored barrel, gigantic proud curved horn
      coat:'#94a0ad', dark:'#586472', light:'#d5dde5',
      hip:39, width:23, depth:21, len:23, neck:38, headH:42, skull:14, skullW:.95,
      r:6.6, flank:.63, frontX:.8, rearX:.84, footK:1.22, footW:1.1, footH:.68, footColor:'#94a0ad',
      nails:true, stretch:.5, headReach:.5, kickDip:1.5, nT:9.8, neckBX:15, ring:33 },
    { // 13 カバ: ultra-round chonky ball body, massive boxy snout, top-mounted eyes
      coat:'#b596a0', dark:'#74545f', light:'#e8cfd3',
      hip:34, width:27, depth:23, len:22, neck:30, headH:48, skull:15, skullW:.95,
      r:5.8, flank:.58, frontX:.8, rearX:.84, footK:1.36, footW:1.18, footH:.78, footColor:'#b596a0',
      nails:true, stretch:.4, headReach:.4, kickDip:1.2, nT:14, neckBX:11, ring:37 },
    { // 14 クマ: massive shaggy shoulder hump, huge broad forepaws, round ears
      coat:'#9a6b45', dark:'#5e3d28', light:'#e9c79c',
      hip:35, width:18, depth:17, len:21, neck:31, headH:47, skull:13.5,
      frontR:8.2, rearR:6.0, flank:.68, frontX:.8, rearX:.84, frontFootK:1.08, footK:1.1, footW:.92, footH:.66,
      nails:true, nailsFront:true, nT:11, neckBX:14, ring:29 },
    { // 15 ゴリラ: colossal knuckle-walking arms, barrel chest, sagittal crest
      coat:'#6a7480', dark:'#3b434c', light:'#98a3ad',
      hip:30, width:20, depth:18, len:15, neck:22, headH:52, skull:11.5,
      r:6.2, flank:.8, ring:28 },
    { // 16 カンガルー: giant upright ears, huge hopping legs, thick tripod tail, tiny arms
      coat:'#cc9762', dark:'#8a5a36', light:'#f2d9b6',
      hip:32, width:14.5, depth:17, len:15, neck:22, headH:62, skull:10,
      r:5.6, flank:.66, rearX:.66, hopFoot:13.5, footK:1.0, footW:1.02, footH:.62, footColor:'#8a5a36',
      jumpH:17, ring:27 },
    { // 17 ウサギ: giant ears (one floppy), cotton-puff tail, big hind feet
      coat:'#d3b28f', dark:'#8f6c4c', light:'#fff7ea',
      hip:25, width:13.5, depth:13, len:14, neck:19, headH:46, skull:11.5, skullW:1.04,
      r:3.4, flank:.66, frontX:.8, rearX:.76, hopFoot:11, footK:1.1, footW:1.28, footH:.88,
      frontFootK:.62, footColor:'#8f6c4c', stretch:.8, jumpH:10, nT:7, neckBX:8, ring:26 },
    { // 18 イノシシ: low charging tank, giant upward tusks, bristling dorsal mohawk, hump
      coat:'#96735a', dark:'#4f3a2c', light:'#d8b79a',
      hip:31, width:17, depth:16, len:20, neck:34, headH:33, skull:13, skullW:.95,
      r:5.2, flank:.66, frontX:.8, rearX:.84, footK:1.28, footW:1.1, footH:.72, footColor:INK,
      stretch:1.2, headReach:.8, kickDip:1.5, nT:11, neckBX:11, ring:29 },
    { // 19 カメ: huge domed shell with bold plates, stretched neck, big gentle eyes
      coat:'#8fae58', dark:'#5a7638', light:'#d7c98a',
      hip:14, width:24, depth:17, len:22, neck:34, headH:26, skull:10.5,
      r:4.6, flank:.7, frontX:.72, rearX:.78, footY:23, footK:1.22, footW:1.1, footH:.82, footColor:'#86a34e',
      nails:true, stretch:.5, headReach:.5, kickDip:1, nT:5.6, ring:36 }
  ];

  function animalModel(p, size, paint) {
    const { id, team, phase = 0 } = p;
    const sp = S[id];
    if (!sp) return;
    const pace = Math.min(1, Math.max(0, p.pace || 0));
    // v6: gentle idle breathing (and a soft tail/head sway) while an animal stands still — e.g. waiting for the kickoff tap.
    const idle = 1 - pace;
    const breath = (p.breath || 0) * 2.1 + (p.slot || 0) * .9;
    const breathe = Math.sin(breath) * .85 * idle;
    const { coat, dark, light } = sp;
    const unit = size * .01;
    const oval = (x, y, z, a, b, c, color) => paint.ball(x * unit, y * unit, z * unit, a * unit, b * unit, c * unit, color);
    const link = (x, y, z, u, v, w, t, color) => paint.bone(x * unit, y * unit, z * unit, u * unit, v * unit, w * unit, t * unit, color);
    const tip = (x, y, z, u, v, w, t, color) => paint.cone(x * unit, y * unit, z * unit, u * unit, v * unit, w * unit, t * unit, color);
    const chain = (pts, color) => {
      for (const a of pts) oval(a[0], a[1], a[2], a[3], a[3], a[3], color);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        link(a[0], a[1], a[2], b[0], b[1], b[2], (a[3] + b[3]) / 2, color);
      }
    };
    const kit = team ? '#00b8b5' : '#ff851e', piping = team ? '#073344' : '#65230f';
    const { stride, stance, gallop, hop, heavy } = gait(id, pace);
    const ape = id === 15, roo = id === 16, turtle = id === 19, hoofed = id >= 7 && id <= 10;
    const swing = Math.sin(phase) * pace + Math.sin(breath * .85) * .18 * idle, extension = gallop * Math.cos(phase - 1.4);
    const jump = hop ? footCycle(id, phase, pace, false, false).lift * pace * (sp.jumpH || 10) : 0;
    const bob = Math.cos(phase * 2) * pace * (heavy ? 1.2 : 1.8) + jump + breathe;
    const touch = Math.sin(Math.PI * Math.min(1, (p.contact || 0) / .17));
    const z = sp.hip + bob;
    const len = sp.len + extension * (sp.stretch ?? 1.5);
    const ax = sp.neck + touch * 2 + extension * (sp.headReach ?? 1.5);
    const az = sp.headH + bob + swing * (heavy ? 1 : 2) - touch * (sp.kickDip ?? 4);
    const skull = sp.skull;
    const flankY = sp.width * (sp.flank ?? .69);

    // ================= 1. TAILS =================
    if (id === 0) { // cheetah: whip-long ringed tail with big cream tuft
      const t = [[-len - 2, 0, z + 3, 2.7], [-len - 14, swing * 4, z + 8, 2.5], [-len - 30, swing * 8, z + 22, 2.3], [-len - 42, swing * 10, z + 35, 2.1]];
      chain(t, coat);
      oval(-len - 22, swing * 6, z + 15, 4.8, 3.0, 1.3, dark);
      oval(-len - 35, swing * 9, z + 28, 3.4, 3.2, 2.2, dark);
      oval(t[3][0] - 3, swing * 10, z + 40, 4.6, 4.0, 6.0, light);
      oval(t[3][0] - 6, swing * 10, z + 44, 3.2, 3.0, 4.2, light);
    } else if (id === 1) { // lion: tufted brush tail
      chain([[-len - 2, 0, z + 5, 3.2], [-len - 13, swing * 3, z + 2, 2.8], [-len - 23, swing * 6, z - 2, 2.4]], coat);
      oval(-len - 27, swing * 6, z - 2, 4.6, 4.2, 6.2, '#7a461b');
      oval(-len - 32, swing * 7, z - 7, 3.2, 3.0, 4.6, '#7a461b');
    } else if (id === 2) { // tiger: ringed tail
      chain([[-len - 1, 0, z + 4, 3.1], [-len - 10, swing * 4, z + 3, 2.8], [-len - 20, swing * 6, z - 2, 2.5]], coat);
      oval(-len - 6, swing * 2, z + 4, 3.3, 3.6, 1.4, INK);
      oval(-len - 15, swing * 5, z + 1, 3.0, 3.2, 1.3, INK);
      oval(-len - 21, swing * 6, z - 2, 3.2, 3.0, 3.2, INK);
    } else if (id === 3) { // leopard: thick tail curling high over the back
      const pts = [[-len - 1, 0, z + 3, 3.6], [-len - 11, swing * 3, z + 10, 3.6], [-len - 20, swing * 5, z + 24, 3.4], [-len - 19, swing * 5, z + 38, 3.1], [-len - 9, swing * 4, z + 45, 2.8], [-len - 1, swing * 3, z + 42, 2.4]];
      chain(pts, coat);
      oval(-len - 15, swing * 4, z + 17, 3.8, 3.0, 1.3, dark);
      oval(-len - 21, swing * 5, z + 31, 3.4, 3.0, 1.3, dark);
      oval(-len - 13, swing * 4, z + 43, 3.0, 3.0, 1.2, dark);
      oval(-len - 1, swing * 3, z + 42, 3.0, 3.0, 3.0, dark);
    } else if (id === 4) { // wolf: big bushy tail with pale tip
      chain([[-len - 1, 0, z + 5, 3.6], [-len - 10, swing * 4, z + 4, 6.2], [-len - 21, swing * 6, z, 6.8], [-len - 31, swing * 8, z - 6, 4.8]], coat);
      chain([[-len - 31, swing * 8, z - 6, 4.8], [-len - 37, swing * 9, z - 10, 2.6]], light);
    } else if (id === 5) { // fox: giant fluffy tail with white tip
      chain([[-len, 0, z + 2, 4.4], [-len - 9, swing * 4, z + 7, 7.6], [-len - 21, swing * 7, z + 8, 9.4], [-len - 31, swing * 9, z + 4, 6.4]], coat);
      chain([[-len - 31, swing * 9, z + 4, 6.4], [-len - 38, swing * 10, z, 4.4], [-len - 43, swing * 10, z - 5, 2.2]], WHITE);
    } else if (id === 6) { // dog: cheerful thick wagging tail
      chain([[-len - 1, 0, z + 5, 4.2], [-len - 8, swing * 8, z + 15, 4.0], [-len - 12, swing * 11, z + 24, 3.0]], coat);
      oval(-len - 12, swing * 11, z + 25, 3.4, 3.4, 3.4, light);
    } else if (id === 7) { // horse: long flowing tail to the ground
      chain([[-len - 1, 0, z + 7, 4.0], [-len - 9, swing * 6, z + 4, 5.6], [-len - 15, swing * 8, z - 10, 5.8], [-len - 17, swing * 8, z - 26, 4.6], [-len - 18, swing * 8, z - 34, 2.8]], sp.mane || '#3d2519');
    } else if (id === 8) { // zebra: thin tail with bold dark brush
      chain([[-len - 1, 0, z + 5, 2.8], [-len - 10, swing * 4, z + 1, 2.4], [-len - 18, swing * 5, z - 6, 2.2]], coat);
      oval(-len - 22, swing * 5, z - 9, 3.4, 3.4, 6.6, INK);
      oval(-len - 26, swing * 6, z - 15, 2.6, 2.6, 5.0, INK);
    } else if (id === 9) { // deer: perky white flip tail
      oval(-len - 2, 0, z + 6, 3.8, 3.4, 4.6, WHITE);
      oval(-len - 5, 0, z + 9, 2.4, 2.2, 2.8, WHITE);
    } else if (id === 10) { // giraffe: long thin tail with dark switch
      chain([[-len - 1, 0, z + 9, 2.2], [-len - 10, swing * 3, z + 2, 1.9], [-len - 16, swing * 4, z - 8, 1.7]], coat);
      oval(-len - 18, swing * 4, z - 14, 2.8, 2.6, 6.4, '#4a3020');
    } else if (id === 11) { // elephant: little tail with dark tuft
      chain([[-len - 3, 0, z + 4, 2.6], [-len - 14, swing * 3, z, 2.0], [-len - 20, swing * 4, z - 3, 1.4]], coat);
      oval(-len - 22, swing * 4, z - 5, 2.6, 2.4, 4.0, '#4a4f58');
    } else if (id === 12) { // rhino: small tail with brush
      chain([[-len - 2, 0, z + 5, 2.6], [-len - 11, swing * 3, z + 2, 2.0], [-len - 16, swing * 4, z - 2, 1.4]], coat);
      oval(-len - 18, swing * 4, z - 4, 2.6, 2.4, 4.0, '#4a4f58');
    } else if (id === 13) { // hippo: tiny curly tail
      chain([[-len - 1, 0, z + 6, 2.4], [-len - 8, swing * 4, z + 3, 1.8], [-len - 10, swing * 5, z - 2, 1.4]], dark);
    } else if (id === 14) { // bear: round puff tail
      oval(-len - 3, 0, z + 4, 4.2, 4.2, 4.4, dark);
    } else if (id === 15) { // gorilla: tiny tail nub
      oval(-len * .62, 0, z - 4, 3.0, 3.0, 3.4, dark);
    } else if (id === 16) { // kangaroo: long thick powerful tripod tail
      chain([[-len + 2, 0, z + 1, 8.0], [-28, 0, 21, 7.0], [-42, 0, 11, 5.6], [-54, 0, 5, 3.6], [-62, 0, 3.5, 1.8]], coat);
      tip(-62, 0, 3.5, -69, 0, 3, 1.8, coat);
    } else if (id === 17) { // rabbit: big cotton-puff tail
      oval(-len - 4, 0, z + 5, 7.2, 7.2, 7.2, WHITE);
      oval(-len - 6, 0, z + 8, 4.8, 4.8, 4.8, WHITE);
      oval(-len - 1, 0, z + 2, 5.0, 5.0, 5.0, WHITE);
    } else if (id === 18) { // boar: little curling tail with tuft
      chain([[-len - 1, 0, z + 4, 2.6], [-len - 9, swing * 4, z + 6, 2.0], [-len - 12, swing * 6, z + 2, 1.6]], dark);
    } else if (id === 19) { // turtle: tiny tail
      tip(-len - 1, 0, z + 2, -len - 9, 0, z - 1, 2.2, coat);
    }

    // ================= 2. LEGS =================
    for (const side of [-1, 1]) for (const front of [false, true]) {
      const far = side === -1;
      if (ape && front) { // gorilla: colossal knuckle-walking arms
        const sw = Math.sin(phase + (far ? Math.PI : 0)) * pace * 4 + footCycle(id, phase, pace, true, far).reach * 5 * Math.min(1, pace * 3);
        const sy = side * sp.width * .82, sx = len * .95 + sw;
        oval(sx, sy, z + 4, 8.6, 8.6, 8.6, '#5d666f');
        link(sx, sy, z + 4, sx + 7, sy * 1.04, 15, 9.6, coat);
        oval(sx + 7, sy * 1.04, 15, 8.2, 8.2, 7.8, coat);
        link(sx + 7, sy * 1.04, 15, sx + 3, sy * 1.02, 5.5, 8.6, coat);
        oval(sx + 4.6, sy * 1.02, 4.8, 8.6, 7.8, 5.6, '#3d444c');
        oval(sx + 10.6, sy * 1.02, 5.6, 2.2, 5.4, 3.0, '#6f7881');
        continue;
      }
      if (roo && front) { // kangaroo: tiny little arms
        const top = z + 10, sy = side * flankY;
        link(10, sy, top, 18, sy, top - 8, 3.2, coat);
        link(18, sy, top - 8, 23 + swing * 3, sy, top - 13, 2.4, dark);
        oval(24 + swing * 3, sy, top - 13.5, 2.8, 2.6, 2.8, dark);
        continue;
      }
      const cycle = footCycle(id, phase, pace, front, far);
      const reach = cycle.reach * stride * stance * Math.min(1, pace * 4);
      const lift = cycle.lift * (heavy ? 6 : 10 + 6 * gallop) * Math.min(1, pace * 4);
      const shoulder = front ? len * (sp.frontX ?? .86) : -len * (sp.rearX ?? .88);
      const y = side * flankY;
      const top = z;
      const thickness = front ? (sp.frontR ?? sp.r) : (sp.rearR ?? sp.r);
      const striking = side === 1 && front ? touch : 0;
      const footX = shoulder + reach + striking * (sp.strike ?? 12);
      const footZ = thickness * .73 + lift + jump + striking * 4;
      const footY = turtle ? side * sp.footY : y;
      const bend = front ? -1 : 1;
      const kneeX = shoulder + reach * .38 + bend * ((hop && !front ? 13 : 4) + lift * .37);
      const kneeZ = top * .54 + footZ * .46;
      const hockX = kneeX * .33 + footX * .67 - bend * (heavy ? 2 : 5);
      const hockZ = kneeZ * .45 + footZ * .55;
      const lowerC = sp.lowerC || (sp.socks ? dark : coat);
      link(shoulder, y, top, kneeX, y, kneeZ, thickness * (hop && !front ? 1.9 : 1.38), coat);
      link(kneeX, y, kneeZ, hockX, footY, hockZ, thickness, lowerC);
      link(hockX, footY, hockZ, footX, footY, footZ, thickness * .83, lowerC);
      const frx = (hop && !front ? (sp.hopFoot ?? 8) : thickness * (sp.footK ?? 1.34)) * (front && sp.frontFootK ? sp.frontFootK : 1);
      const fry = thickness * (sp.footW ?? 1.02), frz = thickness * (sp.footH ?? .78);
      oval(footX + (hop && !front ? 4 : 1), footY, footZ, frx, fry, frz, sp.footColor || (hoofed ? INK : dark));
      if (sp.nails && (!sp.nailsFront || front))
        for (const k of [-1, 0, 1]) oval(footX + frx * .72, footY + k * fry * .42, footZ + frz * .2, 1.35, 1.05, 1.4, IVORY);
      if (sp.legBands) {
        for (const t of [.32, .72]) {
          const bx = shoulder + (kneeX - shoulder) * t, bz = top + (kneeZ - top) * t;
          oval(bx, y, bz, thickness * 1.15, thickness * 1.15, thickness * .5, sp.legBands);
        }
        oval(kneeX + (hockX - kneeX) * .42, y, kneeZ + (hockZ - kneeZ) * .42, thickness * 1.02, thickness * 1.05, thickness * .46, sp.legBands);
      }
      if (front && !turtle) oval(shoulder, y, top, thickness * 1.55, thickness * 1.5, sp.depth * .58, kit);
    }

    // ================= 3. TORSO + KIT =================
    const jx = sp.jerseyX ?? 3, jrx = sp.jrx ?? (sp.len + 2.5), jry = sp.jry ?? (sp.width + 1.8), jrz = sp.jrz ?? (sp.depth + 1.7);
    const jerseyZ = z + (sp.jerseyUp || 0);
    const band = (x, color, extra = .5, w = 1.9) => {
      const f2 = 1 - ((x - jx) / jrx) ** 2; if (f2 <= 0) return;
      const f = Math.sqrt(f2);
      oval(x, 0, jerseyZ, w, jry * f + extra, jrz * f + extra, color);
    };
    const torsoDecal = (x, th, r, color, push = .22) => {
      const f2 = 1 - ((x - jx) / jrx) ** 2; if (f2 <= 0) return;
      const f = Math.sqrt(f2), sy = Math.sin(th), cz = Math.cos(th);
      oval(x, sy * jry * f + sy * r * push, jerseyZ + cz * jrz * f + cz * r * push, r, r * 1.02, r, color);
    };
    const kitPaint = () => {
      oval(jx, 0, jerseyZ, jrx, jry, jrz, kit);
      band(jx - jrx * .46, piping, .1, 1.35);
      band(jx - jrx * .3, WHITE, .28, .85);
      for (const sd of [-1, 1]) link(jx + jrx * .3, sd * 2, jerseyZ + jrz - 1.6, jx + jrx * .08, sd * jry * .78, jerseyZ + jrz * .48, 1.45, WHITE);
    };

    if (turtle) {
      // ---- turtle: giant domed shell with bold designer plates ----
      oval(-2, 0, 18, 24, 26, 17, dark);
      oval(-2, 0, 8.5, 25.5, 27.5, 5.6, sp.light);
      oval(-2, 0, 12.2, 25.2, 27.2, 1.1, WHITE);
      const tile = (px, py, pz, a, b, c, col, hi) => { oval(px, py, pz, a, b, c, col); oval(px, py, pz + c * .45, a * .46, b * .46, c * .5, hi); };
      const kitHi = team ? '#63f0e8' : '#ffcb7a', kitD = team ? '#0b9f9c' : '#e2700f', kitDHi = team ? '#1fb9b5' : '#f58c2a';
      tile(-15, 0, 29.9, 9.6, 10.4, 3.8, kit, kitHi);
      tile(-2, 0, 32.8, 10.0, 11.0, 3.8, kit, kitHi);
      tile(11, 0, 29.9, 9.6, 10.4, 3.8, kit, kitHi);
      for (const sd of [-1, 1]) {
        tile(-15, sd * 15, 26.8, 6.8, 8.2, 2.8, kitD, kitDHi);
        tile(-2, sd * 15.5, 30.0, 7.2, 8.8, 2.8, kitD, kitDHi);
        tile(11, sd * 15, 26.8, 6.8, 8.2, 2.8, kitD, kitDHi);
        oval(-3, sd * 23.8, 14.0, 5.6, 3.6, 4.4, dark);
        oval(-2, sd * 26.6, 8.5, 12, 2.4, 3.8, sp.light);
      }
    } else {
      // species body lobes behind the kit
      if (id === 0) { oval(-len * .84, 0, z + 1, 9, 9.2, 10, coat); oval(len * .66, 0, z - 1, 9.5, 8.6, 10.2, coat); }
      if (id === 1) { oval(-len * .78, 0, z, 11.5, 14.2, 14.4, coat); oval(len * .64, 0, z, 10.5, 14.2, 14.8, coat); }
      if (id === 2) { oval(-len * .78, 0, z, 11.5, 15.5, 15, coat); oval(8, 0, z + 5.5, 12.5, 15.2, 12.5, coat); }
      if (id === 3) { oval(-len * .8, 0, z, 10.5, 11.8, 12.2, coat); oval(len * .64, 0, z, 9.5, 11.4, 12.2, coat); }
      if (id === 4) { oval(-len * .8, 0, z + 1, 10.5, 10.8, 12.6, coat); oval(len * .6, 0, z + 2, 11, 10.6, 13.6, coat); oval(len * .5, 0, z + 8, 9, 8.2, 6.4, dark); }
      if (id === 5) { oval(-len * .8, 0, z + 1, 9.5, 9.2, 10.4, coat); oval(len * .66, 0, z - 2, 8.5, 8.4, 9.8, light); }
      if (id === 6) { oval(-len * .8, 0, z + 1, 10.5, 11.8, 12.6, coat); oval(len * .64, 0, z, 10.5, 11.4, 12.4, coat); }
      if (id === 7) { oval(-len * .76, 0, z + 2, 12, 14.0, 15, coat); oval(len * .62, 0, z + 1, 11.5, 13.8, 15.5, coat); }
      if (id === 8) { oval(-len * .8, 0, z + 1, 11, 12.6, 13, coat); oval(len * .64, 0, z + 1, 10.5, 12.4, 13, coat); }
      if (id === 9) { oval(-len * .8, 0, z + 1, 9.5, 9.8, 11.4, coat); oval(len * .64, 0, z + 1, 9.5, 9.6, 11.2, coat); }
      if (id === 10) { oval(-len * .8, 0, z - 1, 11.5, 12.4, 13.8, coat); oval(9, 0, z + 5.5, 12.5, 12.6, 11.2, coat); }
      if (id === 11) { oval(-len * .78, 0, z - 1, 14, 22.4, 21.4, coat); oval(15, 0, z + 3, 15.5, 21.8, 21.2, coat); }
      if (id === 12) { oval(-len * .76, 0, z, 12.5, 21.4, 20, coat); oval(10, 0, z + 10, 13, 19, 15, coat); }
      if (id === 13) { oval(-len * .72, 0, z + 1, 13.5, 25.4, 22.4, coat); oval(len * .5, 0, z - 1, 12, 24.2, 21.4, coat); }
      if (id === 14) { oval(-len * .78, 0, z, 12, 17, 16, coat); oval(10, 0, z + 9, 13, 16.5, 13, dark); }
      if (id === 15) { oval(4, 0, z + 11, 12, 21, 12.5, dark); oval(10, 0, z - 8, 8, 14, 8, light); }
      if (id === 16) { oval(-len * .7, 0, z - 1, 10, 13.6, 16, coat); oval(len * .5, 0, z, 10, 12.6, 16, coat); }
      if (id === 17) { oval(-len * .7, 0, z, 10, 12.4, 11.8, coat); oval(len * .55, 0, z - 1, 9, 11.6, 11.4, light); }
      if (id === 18) { oval(-len * .78, 0, z, 11.5, 15.4, 14.6, coat); oval(10, 0, z + 10, 12.5, 16.5, 12, dark); }
      kitPaint();
    }

    // kit patterns / species markings on the torso
    if (id === 0) { // cheetah: scattered spots
      for (const [x, th, r] of [[-13, .7, 1.5], [-13, -1.1, 1.4], [-7, 1.3, 1.6], [-7, -.6, 1.3], [-1, .5, 1.4], [-1, -1.35, 1.6], [5, 1.1, 1.5], [5, -.8, 1.3], [11, .4, 1.4], [11, -1.25, 1.5], [17, .9, 1.5], [17, -.5, 1.4], [22, -1.05, 1.3]]) torsoDecal(x, th, r, dark);
    } else if (id === 2) { // tiger: bold dark bars around the kit
      for (const x of [-13, -5, 3, 11, 19]) band(x, INK, .45, 2.1);
    } else if (id === 3) { // leopard: rosette pattern on the kit
      for (const [x, th, r] of [[-14, .95, 2.2], [-14, -.95, 2.2], [-7, 1.5, 2.1], [-7, -1.5, 2.1], [-1, .75, 2.1], [-1, -.75, 2.1], [5, 1.45, 2.2], [5, -1.45, 2.2], [11, .8, 2.1], [11, -.8, 2.1], [17, 1.35, 2.0], [17, -1.35, 2.0], [22, .8, 1.9], [22, -.8, 1.9], [-10, .15, 1.9], [-2, .05, 1.8], [8, .12, 1.9], [15, .1, 1.8]]) {
        torsoDecal(x, th, r, dark, .1); torsoDecal(x, th, r * .56, light, .42);
      }
      oval(-len * .82, 11, z + 3, 2.2, 1.6, 2.4, dark); oval(-len * .82, -11, z + 3, 2.2, 1.6, 2.4, dark);
    } else if (id === 5) { // fox: white chest bib
      oval(jx + jrx * .55, 0, jerseyZ - 4, 7.5, 7.8, 9.0, light);
    } else if (id === 8) { // zebra: bold black bands around the kit
      for (const x of [-16, -10, -4, 2, 8, 14, 20]) band(x, INK, .45, 2.0);
    } else if (id === 10) { // giraffe: big patches on kit + shoulders + rump
      for (const [x, th, r] of [[-13, .5, 2.4], [-13, -1.15, 2.3], [-7.5, .95, 2.5], [-7.5, -.6, 2.2], [-2, 1.25, 2.5], [-2, -1.0, 2.3], [4, .55, 2.4], [4, -1.3, 2.4], [10, 1.0, 2.5], [10, -.75, 2.3], [16, .5, 2.4], [16, -1.1, 2.4], [21, .9, 2.2], [21, -.85, 2.2], [-5, .15, 2.3], [7, .2, 2.4]]) torsoDecal(x, th, r, dark, .18);
      oval(-len * .8, 10.5, z + 2, 3.0, 2.2, 3.2, dark); oval(-len * .8, -10.5, z + 2, 3.0, 2.2, 3.2, dark);
      oval(9, 9.5, z + 9, 3.2, 2.2, 3.0, dark); oval(9, -9.5, z + 9, 3.2, 2.2, 3.0, dark);
      oval(9, 0, z + 15, 3.0, 3.4, 2.2, dark);
    } else if (id === 12) { // rhino: armored seams
      for (const x of [-9, 4, 16]) band(x, dark, .8, 1.9);
    } else if (id === 13) { // hippo: soft rosy belly blotch
      oval(6, 0, jerseyZ - jrz * .55, 13, 17, 7, '#d9bcc0');
    } else if (id === 14) { // bear: pale chest patch
      oval(jx + jrx * .5, 0, jerseyZ - 5, 8, 9.5, 9.5, light);
    } else if (id === 16) { // kangaroo: pale belly
      oval(11, 0, jerseyZ - 4, 8.5, 9.5, 12, light);
    } else if (id === 18) { // boar: lighter flank stripe
      oval(3, 0, jerseyZ + jrz * .1, 17, 17.4, 3, light);
    }

    // ================= 4. NECK =================
    if (id === 7) { // horse: long arched neck
      chain([[len * .62, 0, jerseyZ + 4, 8.6], [28, 0, 57, 7.4], [36, 0, 63.5, 6.2]], coat);
    } else if (id === 8) { // zebra: thick striped neck
      chain([[len * .62, 0, jerseyZ + 3, 7.2], [34, 0, 58, 6.4]], coat);
      for (const t of [.28, .52, .76]) oval(12.7 + 21.3 * t, 0, 53 + 5 * t, 2.2, 7.7, 7.4, INK);
    } else if (id === 9) { // deer: slim long neck
      chain([[len * .6, 0, jerseyZ + 3, 5.8], [31, 0, 66, 4.6]], coat);
    } else if (id === 10) { // giraffe: sky-high neck
      chain([[len * .65, 0, jerseyZ + 8, 6.6], [25, 0, 88, 5.6], [36, 0, 112, 4.8]], coat);
      for (const t of [.22, .45, .66, .85]) {
        const px = 12.4 + (36 - 12.4) * t, pz = 60 + (112 - 60) * t, pr = 6.6 + (4.8 - 6.6) * t;
        oval(px, pr - .4, pz, 3.2, 1.9, 4.0, dark); oval(px, -(pr - .4), pz, 3.2, 1.9, 4.0, dark);
      }
    } else if (id === 11) { // elephant: massive neck
      link(len * .58, 0, jerseyZ + 6, 36, 0, 54, 13, coat);
    } else if (id === 15) { // gorilla: thick neck
      link(5, 0, 45, 22, 0, 52, 11, coat);
    } else if (id === 16) { // kangaroo: tall neck
      chain([[10, 0, 44, 6.4], [22, 0, 62, 5.6]], coat);
    } else if (id === 19) { // turtle: stretched wrinkled neck
      chain([[len * .5, 0, 15, 5.8], [24, 0, 21, 5.0], [34, 0, 26, 4.4]], coat);
      oval(17.5, 0, 18.2, 1.7, 5.3, 5.3, dark); oval(28, 0, 23.3, 1.6, 4.8, 4.8, dark);
    } else if (id !== 1) {
      const nT = sp.nT ?? (hoofed ? 7.3 : skull * .86);
      link(sp.neckBX ?? len * .72, 0, sp.neckBZ ?? (jerseyZ + 3), ax, 0, az, nT, coat);
    } else {
      link(14, 0, jerseyZ + 4, 33, 0, 49, 8.5, coat);
    }

    // ================= 5. HEAD BASE + SIGNATURE FEATURES =================
    oval(ax, 0, az, skull, skull * (sp.skullW ?? .98), skull, coat);
    const noseX = ax + skull * 1.05, noseZ = az - skull * .28;

    if (id === 0) { // --- cheetah ---
      for (const sd of [-1, 1]) {
        oval(ax - 2.4, sd * skull * .8, az + skull * .86, 3.1, 2.4, 3.4, coat);
        oval(ax - 1.4, sd * skull * .8, az + skull * .84, 1.8, 1.6, 2.0, dark);
      }
      oval(noseX - 2.6, 0, noseZ, 5.4, 5.0, 4.4, light);
      oval(noseX + 2.6, 0, noseZ + .9, 2.0, 2.7, 2.0, INK);
      for (const sd of [-1, 1]) {
        link(ax + skull * .52, sd * skull * .42, az - .6, noseX - 1.2, sd * skull * .4, noseZ - .6, .78, INK);
        oval(ax + skull * .58, sd * skull * .62, az + skull * .22, 1.9, 1.8, 2.0, INK);
        oval(ax + skull * .58 + .8, sd * skull * .62 + sd * .25, az + skull * .22 + .9, .65, .6, .65, '#ffffff');
      }
      oval(ax, 0, az + skull * .8, 3.6, 3.2, 1.5, dark);
    } else if (id === 1) { // --- lion ---
      // giant round sunburst mane: a full crown in the side-view plane + fluffy depth
      const mx = ax - 12;
      oval(mx + 1, 0, az + 1, 18.5, 20.5, 22.5, '#8a5320');
      oval(mx + 3, 0, az + 1, 17.0, 19.5, 21.0, '#a8641f');
      const maneCols = ['#c8822e', '#b06a20', '#d99a42', '#9a5c1c'];
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
        if (dx > .5) continue;
        tip(mx + dx * 11.5, 0, az + 1 + dz * 13.5, mx + dx * 24.5, 0, az + 1 + dz * 28.5, 7.6, maneCols[k % 4]);
      }
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
        if (dx > .7) continue;
        for (const sd of [-1, 1]) {
          if (sd > 0 && dx > -.2) continue;
          tip(mx - 2 + dx * 11, sd * 8, az + 1 + dz * 13, mx - 2 + dx * 21.5, sd * 11, az + 1 + dz * 26, 5.8, maneCols[(k + (sd > 0 ? 1 : 3)) % 4]);
        }
      }
      for (let k = 0; k < 10; k++) {
        const a = k / 10 * Math.PI * 2;
        oval(mx - 3, Math.sin(a) * 18.5, az + 1 + Math.cos(a) * 20.5, 8.6, 7.8, 8.2, maneCols[k % 4]);
      }
      for (const sd of [-1, 1]) { oval(ax - 1, sd * 9.6, az + 11.6, 3.6, 2.6, 3.6, coat); oval(ax + .1, sd * 9.6, az + 11.4, 2.0, 1.5, 2.0, dark); }
      oval(ax + 5.5, 0, az - .5, 8.2, 11.2, 9.2, '#f7d9a4');
      oval(noseX - 2.6, 0, noseZ - .4, 6.8, 7.6, 5.6, '#fff0d4');
      oval(noseX + 2.4, 0, noseZ + 1.8, 2.6, 3.7, 2.3, '#3a2a25');
      oval(noseX - .5, 0, noseZ - 5.0, 4.4, 5.6, 2.6, '#fff0d4');
      link(noseX + 1.6, 0, noseZ - 1.4, noseX + 1.6, 0, noseZ - 4.2, .7, '#5b3a2a');
      for (const sd of [-1, 1]) {
        oval(ax + skull * .58, sd * skull * .62, az + skull * .2, 2.3, 2.2, 2.4, INK);
        oval(ax + skull * .58 + 1, sd * skull * .62 + sd * .25, az + skull * .2 + 1.05, .8, .72, .78, '#ffffff');
        link(ax + skull * .3, sd * 4.6, az + skull * .62, ax + skull * .56, sd * 7.4, az + skull * .7, 1.45, '#6b3d16');
      }
    } else if (id === 2) { // --- tiger ---
      for (const sd of [-1, 1]) {
        oval(ax - 2, sd * (skull + 3.4), az - 3, 6.5, 5.2, 7.6, coat);
        oval(ax - .2, sd * (skull + 3.0), az - 4, 4.6, 3.6, 5.2, light);
        tip(ax - 3, sd * (skull + 5.5), az - 5, ax - 5, sd * (skull + 12.5), az - 7, 3.0, coat);
        tip(ax - 3, sd * (skull + 8.5), az - 1, ax - 5, sd * (skull + 15.5), az + 1, 2.6, light);
        oval(ax - 4, sd * skull * .72, az + skull * .9, 4.7, 3.4, 4.9, coat);
        oval(ax - 2.8, sd * skull * .72, az + skull * .9, 2.9, 2.1, 3.1, '#3a2a2a');
      }
      oval(noseX - 3.6, 0, noseZ, 7.6, 9.4, 6.0, light);
      oval(noseX + 3, 0, noseZ + 2.2, 3.0, 4.2, 2.4, '#c96b62');
      oval(noseX - 1.6, 0, noseZ - 5.2, 5.0, 6.4, 3.4, light);
      link(noseX + 1.2, 0, noseZ - 1.2, noseX + 1.2, 0, noseZ - 2.6, .8, '#4a3230');
      for (const sd of [-1, 1]) {
        oval(ax + skull * .52, sd * skull * .5, az + skull * .4, 3.2, 2.6, 1.6, WHITE);
        oval(ax + skull * .56, sd * skull * .52, az + skull * .2, 2.3, 2.2, 2.4, INK);
        oval(ax + skull * .56 + 1, sd * skull * .52 + sd * .25, az + skull * .2 + 1.05, .8, .72, .78, '#ffffff');
        link(ax + skull * .42, sd * skull * .74, az + skull * .48, ax + skull * .72, sd * skull * .66, az + skull * .58, 1.15, INK);
        oval(ax - 1, sd * (skull * .86), az + 1.4, 2.4, 1.7, 4.4, INK);
      }
      for (const sd of [-1, 1]) link(ax - 1, sd * 1.6, az + skull * .9, ax + 3.4, sd * 4.6, az + skull * .66, 1.2, INK);
      link(ax - 1, 0, az + skull * .92, ax + 4.6, 0, az + skull * .62, 1.2, INK);
      oval(ax + 1.6, 0, az - 1.5, 4.2, 3.0, 5.4, light);
    } else if (id === 3) { // --- leopard ---
      for (const sd of [-1, 1]) {
        oval(ax - 3, sd * skull * .76, az + skull * .84, 4.8, 3.6, 4.8, coat);
        oval(ax - 1.7, sd * skull * .76, az + skull * .82, 2.9, 2.2, 3.0, '#3a2a2a');
        oval(ax - 1, sd * skull * .95, az - 3, 5.0, 4.0, 6.2, coat);
      }
      oval(noseX - 3, 0, noseZ, 6.0, 6.9, 5.2, light);
      oval(noseX + 2.8, 0, noseZ + 1.2, 2.6, 3.5, 2.2, '#b96a5f');
      oval(noseX - 1.6, 0, noseZ - 4.4, 4.4, 5.4, 3.0, light);
      for (const sd of [-1, 1]) {
        oval(ax + skull * .55, sd * skull * .56, az + skull * .44, 2.7, 2.2, 1.3, WHITE);
        oval(ax + skull * .56, sd * skull * .56, az + skull * .2, 2.3, 2.2, 2.4, INK);
        oval(ax + skull * .56 + 1, sd * skull * .56 + sd * .25, az + skull * .2 + 1.05, .8, .72, .78, '#ffffff');
        link(ax + skull * .6, sd * skull * .5, az - .8, noseX - .6, sd * skull * .36, noseZ + .6, .72, INK);
        oval(ax - 2.6, sd * (skull + 3.4), az + 2, 1.9, 1.5, 2.4, dark);
        oval(ax - 4.5, sd * (skull + 4.2), az - 3, 1.7, 1.4, 2.0, dark);
        oval(ax - 1.5, sd * (skull + 4.6), az - 6, 1.6, 1.3, 1.8, dark);
      }
      oval(ax - 2, 0, az + skull * .86, 3.4, 3.6, 1.6, dark);
      for (const sd of [-1, 1]) link(ax + 2, sd * 4, az + skull * .92, ax + 6, sd * 8, az + skull * .66, 1.1, INK);
    } else if (id === 4) { // --- wolf ---
      oval(ax + 1, 0, az + skull * .55, 4.5, 5.5, 3.6, dark);
      for (const sd of [-1, 1]) {
        tip(ax - 2.6, sd * 5.6, az + 4, ax - 4, sd * 7.4, az + 22.5, 4.8, '#5c6672');
        tip(ax - 1.4, sd * 5.6, az + 5, ax - 3.2, sd * 7.0, az + 19, 2.7, '#d9b8b0');
        oval(ax - 1, sd * skull * .95, az - 3, 4.5, 3.8, 6.0, light);
      }
      chain([[ax + skull * .35, 0, az - 1.6, 5.0], [ax + skull + 3, 0, az - .2, 4.0], [ax + skull + 9.5, 0, az + 1.2, 2.9]], light);
      chain([[ax + 3, 0, az + .2, 3.8], [ax + skull + 5, 0, az + 1.6, 2.6], [ax + skull + 10.5, 0, az + 2.4, 1.9]], coat);
      oval(ax + skull + 12.6, 0, az + 2.5, 2.6, 3.0, 2.4, INK);
      chain([[ax + 4, 0, az - 4.2, 3.2], [ax + skull + 7, 0, az - 2.8, 1.9]], coat);
      for (const sd of [-1, 1]) {
        oval(ax + skull * .5, sd * skull * .58, az + skull * .3, 2.2, 2.1, 2.3, INK);
        oval(ax + skull * .5 + 1, sd * skull * .58 + sd * .25, az + skull * .3 + 1.0, .8, .7, .78, '#ffe9a8');
        link(ax + 1.6, sd * 3.4, az + 7.2, ax + 8.2, sd * 5.6, az + 9.0, 1.3, '#3c4654');
      }
    } else if (id === 5) { // --- fox ---
      for (const sd of [-1, 1]) {
        tip(ax - 1.6, sd * 4.4, az + 6, ax - 2.1, sd * 5.4, az + 17, 3.6, coat);
        tip(ax - 2.1, sd * 5.4, az + 17, ax - 2.8, sd * 6.4, az + 26, 2.4, INK);
        tip(ax - .4, sd * 4.4, az + 7, ax - 1.4, sd * 5.0, az + 17, 1.8, '#f6c7a8');
        oval(ax + 1, sd * skull * .74, az - 2.4, 4.6, 3.6, 5.0, light);
      }
      chain([[ax + 5, 0, az - 1.4, 3.5], [ax + 13, 0, az - 2.2, 2.7], [ax + 19.5, 0, az - 3.2, 1.7]], light);
      chain([[ax + 5, 0, az + .1, 2.7], [ax + 12.5, 0, az - 1.0, 2.0], [ax + 18.6, 0, az - 2.2, 1.3]], coat);
      oval(ax + 20.8, 0, az - 3.2, 2.0, 2.3, 1.8, INK);
      for (const sd of [-1, 1]) {
        oval(ax + 6.3, sd * 5.6, az + 1.8, 2.0, 1.9, 2.1, INK);
        oval(ax + 7.2, sd * 5.6 + sd * .2, az + 2.7, .7, .62, .7, '#ffffff');
        link(ax + 2.4, sd * 4.2, az + 5.4, ax + 6.4, sd * 6.2, az + 6.4, 1.0, '#7a3a1c');
      }
    } else if (id === 6) { // --- dog ---
      for (const sd of [-1, 1]) {
        oval(ax - 2, sd * (skull + 4.2), az - 5, 5.6, 4.2, 14.5, sp.dark);
        oval(ax - .4, sd * (skull + 4.4), az - 6, 3.4, 2.6, 10, '#8a5f3b');
        oval(ax - 2, sd * (skull + 2.4), az + skull * .76, 5.2, 4.4, 5.0, coat);
      }
      oval(noseX - 2.2, 0, noseZ - .6, 8.4, 9.6, 7.2, light);
      oval(noseX + 4.2, 0, noseZ + 2.8, 3.4, 4.6, 3.0, INK);
      oval(noseX + .8, 0, noseZ - 5.6, 5.2, 6.2, 2.6, light);
      oval(noseX + 1.8, 0, noseZ - 7.0, 2.4, 2.7, 2.2, '#f08a9a');
      link(noseX + 1.6, 0, noseZ - 2.0, noseX + 1.6, 0, noseZ - 4.6, .8, '#5b3a2a');
      oval(ax + skull * .56, -skull * .56, az + skull * .24, 4.3, 3.8, 4.3, sp.dark);
      for (const sd of [-1, 1]) {
        oval(ax + skull * .58, sd * skull * .56, az + skull * .22, 2.2, 2.1, 2.3, INK);
        oval(ax + skull * .58 + 1, sd * skull * .56 + sd * .25, az + skull * .22 + 1.0, .8, .7, .78, '#ffffff');
        oval(ax + skull * .5, sd * skull * .52, az + skull * .62, 2.4, 2.0, 1.2, sd > 0 ? light : coat);
      }
      oval(ax, 0, az + skull * .84, 4.2, 4.4, 1.7, sp.dark);
    } else if (id === 7) { // --- horse ---
      // flowing mane along the crest
      for (let k = 0; k < 6; k++) {
        const t = k / 5, cx = 13.6 + (36 - 13.6) * t - 5.2, cz = 44 + (63.5 - 44) * t + 5.8;
        oval(cx + 1.2, 0, cz - 1.4, 4.2, 3.4, 4.0, sp.mane);
        tip(cx, 0, cz, cx - 8.5, 0, cz + 7.5, 3.4, k % 2 ? '#54341f' : sp.mane);
      }
      tip(ax + .5, 0, az + skull * .8, ax + 7, 0, az + skull + 3, 2.9, sp.mane);
      for (const sd of [-1, 1]) {
        oval(ax - 2.4, sd * 4.6, az + skull * .88 + 2.4, 2.7, 2.3, 5.4, coat);
        oval(ax - 1.4, sd * 4.6, az + skull * .9 + 2.2, 1.6, 1.4, 3.6, '#f0c9b0');
      }
      link(ax + 3.5, 0, az - 1.4, ax + 15, 0, az - 7.4, 5.4, coat);
      oval(ax + 17.4, 0, az - 8.4, 4.8, 5.2, 4.6, '#6b4a3a');
      oval(ax + 20, 0, az - 8.8, 2.0, 2.4, 1.8, '#2e2420');
      oval(ax + 4.6, 0, az + 1.6, 2.2, 2.2, 5.2, WHITE);
      link(ax + 8, 0, az + .4, ax + 15.4, 0, az - 5.2, 2.0, WHITE);
      for (const sd of [-1, 1]) {
        oval(ax + 5.2, sd * 7.4, az + 2.4, 2.2, 2.0, 2.2, INK);
        oval(ax + 6.1, sd * 7.4 + sd * .25, az + 3.3, .7, .62, .7, '#ffffff');
        link(ax + 4.2, sd * 8.0, az + 4.2, ax + 1.6, sd * 9.4, az + 6.0, .7, INK);
      }
    } else if (id === 8) { // --- zebra ---
      for (const sd of [-1, 1]) {
        oval(ax - 3.2, sd * 5.8, az + skull * .85 + 3.0, 3.1, 2.4, 6.6, coat);
        oval(ax - 3.6, sd * 6.4, az + skull + 7.2, 2.2, 1.8, 2.5, INK);
        oval(ax - 2.2, sd * 5.8, az + skull * .86 + 2.8, 1.8, 1.5, 4.6, '#f2b6b8');
        oval(ax + 1.6, sd * skull * .88, az - 3.0, 2.4, 1.8, 4.4, INK);
        oval(ax + 1.2, sd * skull * .8, az + 3.4, 2.4, 1.8, 3.2, INK);
      }
      oval(noseX - 3, 0, noseZ, 6.2, 6.8, 5.6, coat);
      oval(noseX + 1.6, 0, noseZ - .2, 4.6, 5.4, 4.4, '#4c434c');
      oval(noseX + 4.2, 0, noseZ + 1.2, 1.7, 2.4, 1.5, INK);
      oval(ax + 4, 0, az + 5.2, 2.1, 2.4, 3.8, WHITE);
      for (const sd of [-1, 1]) {
        oval(ax + skull * .54, sd * skull * .6, az + skull * .24, 2.1, 2.0, 2.2, INK);
        oval(ax + skull * .54 + .9, sd * skull * .6 + sd * .25, az + skull * .24 + 1.0, .75, .68, .75, '#ffffff');
        link(ax + skull * .44, sd * 6.8, az + 4.8, ax + 1.4, sd * 8.4, az + 7.0, .8, INK);
      }
      // tall spiky mohawk mane
      for (let k = 0; k < 7; k++) {
        const t = k / 6, cx = ax - 1 + (12.7 - ax + 1) * t, cz = az + skull * .95 + (53 + 7.5 - az - skull * .95) * t;
        tip(cx, 0, cz - 2, cx - 3.4, 0, cz + 10 + (k % 2 ? 1.5 : 0), 3.5, k % 2 ? WHITE : INK);
      }
    } else if (id === 9) { // --- deer ---
      for (const sd of [-1, 1]) {
        const bz = az + skull * .82;
        oval(ax - 3.4, sd * 4.0, bz + 1.5, 2.6, 2.4, 2.6, '#c8b184');
        chain([[ax - 1, sd * 3.6, bz, 2.2], [ax - 4, sd * 7.2, bz + 12, 1.75], [ax - 9, sd * 10, bz + 24, 1.4], [ax - 15, sd * 12, bz + 33, 1.05]], '#f2e3bd');
        tip(ax + 2, sd * 4.8, bz + 4, ax + 8.5, sd * 6, bz + 15, 1.55, '#f2e3bd');
        tip(ax - 4, sd * 7.0, bz + 11, ax + 3.2, sd * 8.6, bz + 23, 1.4, '#f2e3bd');
        tip(ax - 9, sd * 9.6, bz + 22, ax - 8, sd * 15, bz + 31, 1.25, '#f2e3bd');
        tip(ax - 15, sd * 12, bz + 33, ax - 20.5, sd * 13.5, bz + 41, .95, '#f2e3bd');
        oval(ax - 1, sd * (skull + 5.4), az + 3.4, 3.4, 4.4, 8.2, coat);
        oval(ax - .4, sd * (skull + 5.4), az + 3.0, 2.1, 2.8, 5.8, '#f6d9c2');
      }
      oval(noseX - 2.4, 0, noseZ, 5.3, 5.0, 4.5, coat);
      oval(noseX + 2.2, 0, noseZ + .6, 1.9, 2.5, 1.8, '#3a2a25');
      oval(noseX - 1.4, 0, noseZ - 3.6, 4.0, 4.6, 2.6, light);
      for (const sd of [-1, 1]) {
        oval(ax + skull * .56, sd * skull * .62, az + skull * .2, 3.0, 2.6, 3.0, WHITE);
        oval(ax + skull * .66, sd * skull * .6, az + skull * .2, 1.85, 1.8, 2.0, INK);
        oval(ax + skull * .66 + .8, sd * skull * .6 + sd * .25, az + skull * .2 + .95, .7, .62, .7, '#ffffff');
        link(ax + 6.4, sd * 7.2, az + 5.4, ax + 8.6, sd * 10.2, az + 8.4, .72, INK);
      }
      oval(ax - 2, 0, az + skull * .86, 3.0, 3.2, 1.4, dark);
    } else if (id === 10) { // --- giraffe ---
      for (const sd of [-1, 1]) {
        oval(ax - 1.2, sd * (skull + 4.8), az + 3.2, 3.2, 4.4, 7.4, coat);
        oval(ax - .4, sd * (skull + 5.0), az + 3.0, 1.8, 2.6, 5.0, '#d9a67a');
        link(ax - 1.5, sd * 3.4, az + skull * .86, ax - 2.4, sd * 4.0, az + skull + 10.2, 1.55, dark);
        oval(ax - 2.5, sd * 4.0, az + skull + 11.8, 3.3, 3.1, 3.3, '#6b4424');
        oval(ax - 2.5, sd * 4.0, az + skull + 13.2, 1.7, 1.6, 1.3, '#c8843f');
      }
      oval(noseX - 1.6, 0, noseZ - .4, 6.2, 6.0, 5.2, '#f7cd7c');
      oval(noseX + 3.2, 0, noseZ + .4, 1.9, 2.4, 1.7, '#6b4424');
      for (const sd of [-1, 1]) oval(noseX + 2.9, sd * 2.0, noseZ + 1.6, .95, 1.25, .9, '#5a3a22');
      for (const sd of [-1, 1]) {
        oval(ax + 5.4, sd * 5.4, az + 2.5, 3.1, 2.7, 3.1, WHITE);
        oval(ax + 6.2, sd * 5.4, az + 2.4, 1.9, 1.85, 2.1, INK);
        oval(ax + 7.0, sd * 5.4 + sd * .28, az + 3.35, .72, .64, .72, '#ffffff');
        link(ax + 5.2, sd * 6.6, az + 4.9, ax + 7.6, sd * 8.6, az + 7.7, .72, INK);
        link(ax + 4.4, sd * 7.0, az + 4.4, ax + 5.4, sd * 9.4, az + 7.2, .7, INK);
      }
      oval(ax + 3.6, 0, az + skull * .8, 3.2, 3.4, 2.0, dark);
    } else if (id === 11) { // --- elephant ---
      // giant fan ears
      for (const sd of [-1, 1]) {
        oval(ax - 5, sd * (skull + 8), az + 2, 7.5, 5.6, 20.5, dark);
        oval(ax - 3, sd * (skull + 10.4), az + 2, 5.4, 3.3, 15.5, '#e7b6b8');
        oval(ax - 5, sd * (skull + 8), az + 2, 7.9, 4.8, 20.9, coat);
        oval(ax - 3.4, sd * (skull + 10.0), az + 2, 5.0, 3.0, 14.5, '#e7b6b8');
      }
      // forehead + cheek
      oval(ax + 8, 0, az + 8, 9.5, 12, 8.5, coat);
      for (const sd of [-1, 1]) oval(ax + 8, sd * 15.5, az - 6, 3.6, 2.4, 2.8, '#e8a5a9');
      // very long curling trunk
      chain([[ax + 14, 0, az - 6, 7.6], [ax + 21, 0, az - 16, 6.9], [ax + 24, 0, az - 28, 6.0], [ax + 22, 0, az - 40, 5.1], [ax + 27, 0, az - 48, 4.4], [ax + 34, 0, az - 49, 3.7], [ax + 40, 0, az - 43, 3.1]], '#8d9aa5');
      tip(ax + 40, 0, az - 43, ax + 42, 0, az - 35, 3.1, '#8d9aa5');
      oval(ax + 24, 0, az - 24, 6.4, 6.4, 1.1, '#7e8b97');
      oval(ax + 22.6, 0, az - 36, 5.5, 5.5, 1.0, '#7e8b97');
      oval(ax + 31, 0, az - 49.4, 4.2, 4.2, 1.0, '#7e8b97');
      // bold ivory tusks
      for (const sd of [-1, 1]) {
        chain([[ax + 15, sd * 9, az - 10, 3.8], [ax + 24, sd * 11, az - 12, 3.0], [ax + 30, sd * 12.5, az - 7, 2.1]], IVORY);
        tip(ax + 30, sd * 12.5, az - 7, ax + 33, sd * 13, az, 2.1, IVORY);
      }
      // eyes + lashes + brow
      for (const sd of [-1, 1]) {
        oval(ax + 10, sd * 10.6, az + 3, 2.9, 2.5, 2.9, WHITE);
        oval(ax + 11, sd * 10.6, az + 3, 1.9, 1.9, 2.1, INK);
        oval(ax + 11.8, sd * 10.6 + sd * .28, az + 3.9, .7, .62, .7, '#ffffff');
        link(ax + 10, sd * 11.8, az + 5.4, ax + 12.4, sd * 13.8, az + 7.4, .72, INK);
        oval(ax + 10, sd * 10.6, az + 6.2, 3.4, 2.4, 1.3, dark);
      }
    } else if (id === 12) { // --- rhino ---
      oval(ax + 14, 0, az - 5, 8.6, 11.4, 8.4, '#a3aebb');
      for (const sd of [-1, 1]) oval(ax + 20.4, sd * 4.4, az - 2.4, 1.7, 2.2, 1.5, '#3a4450');
      oval(ax + 18, 0, az - 9.4, 5.4, 8.4, 2.6, '#8a96a4');
      // gigantic proud front horn
      chain([[ax + 10, 0, az + 6, 8.4], [ax + 16, 0, az + 13, 6.6], [ax + 21, 0, az + 23, 4.8], [ax + 22.6, 0, az + 34, 3.0]], IVORY);
      tip(ax + 22.6, 0, az + 34, ax + 24.4, 0, az + 47, 3.0, IVORY);
      oval(ax + 10.4, 0, az + 7, 8.8, 8.8, 2.0, '#e0cda4');
      // second smaller horn
      chain([[ax + 5, 0, az + 9, 4.5], [ax + 6, 0, az + 18, 3.0]], IVORY);
      tip(ax + 6, 0, az + 18, ax + 5.2, 0, az + 27, 3.0, IVORY);
      for (const sd of [-1, 1]) {
        oval(ax - 7, sd * 9.2, az + skull * .8, 4.5, 3.2, 7.2, coat);
        oval(ax - 6.2, sd * 8.8, az + skull * .82, 2.6, 1.9, 4.3, '#e0a8ad');
        oval(ax + 3, sd * 12.4, az - 4, 6.4, 4.2, 8.4, dark);
        oval(ax + 9.4, sd * 10.6, az + 4.2, 2.1, 2.0, 2.2, INK);
        oval(ax + 10.3, sd * 10.6 + sd * .25, az + 5.0, .75, .68, .75, '#ffe9a8');
        link(ax + 4.6, sd * 7.4, az + 8.6, ax + 12.4, sd * 10.6, az + 7.4, 1.8, dark);
      }
    } else if (id === 13) { // --- hippo ---
      for (const sd of [-1, 1]) {
        oval(ax + 3, sd * 17.5, az - 4, 9.5, 8.2, 10.2, coat);
        oval(ax - 5, sd * 13, az + 17, 3.5, 2.9, 3.9, coat);
        oval(ax - 4, sd * 13, az + 17.2, 2.0, 1.6, 2.2, dark);
      }
      // massive boxy snout
      oval(ax + 15, 0, az - 4, 15.0, 23.4, 12.4, '#c9b0b8');
      oval(ax + 12, 0, az - 11, 13.0, 21.2, 8.4, coat);
      for (const sd of [-1, 1]) {
        oval(ax + 25, sd * 11, az + 7, 5.5, 6.0, 4.7, '#a88c96');
        oval(ax + 27.2, sd * 11, az + 9.4, 2.2, 2.8, 1.6, '#4a3540');
        oval(ax + 29.5, sd * 4.6, az - 9.2, 2.2, 3.0, 3.4, IVORY);
        oval(ax + 27.5, sd * 15.5, az - 7, 5.2, 3.4, 2.0, '#a88c96');
      }
      link(ax + 27.4, -13.4, az - 7.2, ax + 27.4, 13.4, az - 7.2, .9, '#5a4048');
      // periscope eyes on top + tiny ears
      for (const sd of [-1, 1]) {
        oval(ax + 3, sd * 11.5, az + 14, 5.0, 5.0, 5.4, coat);
        oval(ax + 5.4, sd * 11.5, az + 16, 3.1, 3.0, 3.1, WHITE);
        oval(ax + 7.0, sd * 11.5, az + 16.2, 1.95, 1.95, 2.05, INK);
        oval(ax + 7.8, sd * 11.5 + sd * .28, az + 17.1, .7, .62, .7, '#ffffff');
        oval(ax + 3, sd * 11.5, az + 19.4, 3.1, 2.6, 1.1, dark);
      }
    } else if (id === 14) { // --- bear ---
      for (const sd of [-1, 1]) {
        oval(ax - 4, sd * 10.5, az + skull * .82, 5.4, 3.6, 5.4, coat);
        oval(ax - 2.6, sd * 10.5, az + skull * .84, 3.2, 2.2, 3.2, '#c9a27c');
        oval(ax + 1, sd * skull * .95, az - 3, 5.2, 4.0, 6.0, light);
      }
      oval(ax + 14, 0, az - 5, 8.6, 9.8, 7.4, light);
      oval(ax + 19.4, 0, az - 2.4, 3.6, 4.8, 3.2, INK);
      oval(ax + 12, 0, az - 11, 5.0, 5.8, 3.0, light);
      link(ax + 17, 0, az - 7.6, ax + 17, 0, az - 9.6, .85, '#6a4a3a');
      for (const sd of [-1, 1]) {
        oval(ax + skull * .6, sd * skull * .55, az + skull * .22, 2.2, 2.1, 2.3, INK);
        oval(ax + skull * .6 + 1, sd * skull * .55 + sd * .25, az + skull * .22 + 1.0, .8, .7, .78, '#ffffff');
        oval(ax + skull * .48, sd * skull * .56, az + skull * .66, 2.5, 2.0, 1.2, '#f1d5ac');
      }
      oval(ax + 1, 0, az + skull * .84, 5.6, 6.4, 1.8, '#7a5230');
      oval(ax + 10, 0, az + 7.6, 4.2, 4.8, 1.6, '#7a5230');
    } else if (id === 15) { // --- gorilla ---
      oval(ax - 2.5, 0, az + skull * .85 + 2.4, 7.6, 4.8, 5.6, '#3d444c');
      oval(ax - 2.5, 0, az + skull * .85 + 5.2, 4.4, 3.0, 2.4, '#565f68');
      for (const sd of [-1, 1]) {
        oval(ax - 3, sd * skull * 1.0, az + 1, 3.4, 2.8, 4.6, '#565f68');
        oval(ax - 1.8, sd * skull * 1.0, az + 1, 1.8, 1.5, 2.8, '#8a6a62');
        oval(ax + 2.4, sd * 8.8, az - 5, 6.6, 5.2, 7.2, coat);
      }
      oval(ax + 5.6, 0, az + 4.8, 5.4, 12.2, 3.3, '#3d444c');
      oval(ax + 9, 0, az - 6, 7.6, 10.6, 6.0, '#98a3ad');
      oval(ax + 12.6, 0, az - 2.6, 4.6, 7.4, 4.4, '#8a6a62');
      for (const sd of [-1, 1]) oval(ax + 14.4, sd * 2.7, az - 2.4, 1.4, 1.7, 1.3, '#33282a');
      link(ax + 12.2, -6.2, az - 8.4, ax + 12.2, 6.2, az - 8.4, .95, '#33282a');
      for (const sd of [-1, 1]) {
        oval(ax + 8.4, sd * 6.4, az + 1.4, 2.6, 2.4, 2.5, WHITE);
        oval(ax + 9.4, sd * 6.4, az + 1.4, 1.65, 1.65, 1.75, INK);
        oval(ax + 10.0, sd * 6.4 + sd * .25, az + 2.1, .6, .55, .6, '#ffffff');
      }
    } else if (id === 16) { // --- kangaroo ---
      // giant upright leaf ears
      for (const sd of [-1, 1]) {
        oval(ax - 2, sd * 5.6, az + skull + 10, 3.6, 3.6, 12.0, coat);
        oval(ax - .8, sd * 5.6, az + skull + 9.4, 2.0, 2.2, 9.4, '#f3c7b3');
        oval(ax - 2.6, sd * 5.6, az + skull + 21, 2.0, 2.0, 2.4, dark);
      }
      link(ax + 4.5, 0, az - 3, ax + 16, 0, az - 6, 4.6, coat);
      oval(ax + 18.4, 0, az - 6, 3.0, 3.3, 2.8, INK);
      for (const sd of [-1, 1]) {
        oval(ax + 3, sd * 5.4, az - 3, 4.1, 3.6, 4.1, light);
        oval(ax + 17, sd * 1.9, az - 10.4, 1.35, 1.35, 2.1, IVORY);
        oval(ax + 6.2, sd * 5.6, az + 2.2, 2.3, 2.2, 2.4, INK);
        oval(ax + 7.1, sd * 5.6 + sd * .25, az + 3.1, .75, .68, .75, '#ffffff');
        link(ax + 5.2, sd * 6.8, az + 4.6, ax + 7.4, sd * 8.8, az + 7.2, .72, INK);
      }
      oval(ax + 6, 0, az + skull * .84, 4.6, 4.8, 1.6, dark);
      oval(ax + 10, 0, az + 6.4, 3.2, 3.6, 1.4, dark);
    } else if (id === 17) { // --- rabbit ---
      // straight ear (far side, sd=-1)
      oval(ax - 3, -5.8, az + skull + 12, 2.7, 4.2, 15.5, coat);
      oval(ax - 2.3, -5.8, az + skull + 11, 1.5, 2.6, 12.0, '#f6b9c4');
      // floppy ear (near side, sd=+1)
      oval(ax - 3.5, 5.8, az + skull + 6, 2.8, 4.2, 10.0, coat);
      oval(ax - 2.8, 5.8, az + skull + 5.4, 1.6, 2.6, 7.4, '#f6b9c4');
      oval(ax - 9.0, 12.6, az + skull + 12.4, 7.4, 3.6, 4.2, coat);
      oval(ax - 11.0, 13.0, az + skull + 11.6, 4.9, 2.4, 2.6, '#f6b9c4');
      oval(ax - 14.0, 13.4, az + skull + 8.8, 4.2, 3.2, 3.2, coat);
      for (const sd of [-1, 1]) {
        oval(ax + 3, sd * skull * .68, az - 3, 5.6, 5.0, 5.4, light);
        oval(ax + 7, sd * 10.2, az - 3.2, 2.6, 1.6, 2.0, '#f7b7b7');
        oval(ax + 15.2, sd * 1.6, az - 5.4, 1.5, 1.4, 2.5, IVORY);
        oval(ax + 6.5, sd * 6.6, az + 2.4, 2.6, 2.5, 2.8, INK);
        oval(ax + 7.5, sd * 6.6 + sd * .28, az + 3.4, .95, .85, .95, '#ffffff');
      }
      oval(ax + 13.4, 0, az + .6, 2.2, 3.0, 2.0, '#f08fa2');
      oval(ax + 11.2, 0, noseZ + 1.4, 4.2, 5.0, 3.6, light);
      link(ax + 13.6, 0, az - 1.2, ax + 13.6, 0, az - 3.2, .75, '#8a5f58');
    } else if (id === 18) { // --- boar ---
      for (const sd of [-1, 1]) {
        oval(ax - 4, sd * 10.5, az + skull * .82, 4.4, 3.3, 6.6, dark);
        oval(ax - 3.4, sd * 10.5, az + skull * .84, 2.7, 2.0, 4.2, '#d9a5a2');
        oval(ax + 2, sd * 10, az - 5, 7.0, 5.5, 8.0, coat);
      }
      chain([[ax + 8, 0, az - 3, 7.4], [ax + 18, 0, az - 5, 6.6], [ax + 26, 0, az - 6.5, 6.0]], coat);
      oval(ax + 28, 0, az - 7, 3.2, 8.8, 7.2, '#c99c9c');
      for (const sd of [-1, 1]) oval(ax + 30, sd * 3.4, az - 6.6, 1.2, 2.0, 2.6, '#4a3236');
      // big upward tusks
      for (const sd of [-1, 1]) {
        chain([[ax + 16, sd * 7.5, az - 11, 3.4], [ax + 20, sd * 10, az - 7, 3.0], [ax + 21.4, sd * 11, az + 1, 2.4]], IVORY);
        tip(ax + 21.4, sd * 11, az + 1, ax + 18.6, sd * 11.6, az + 12.6, 2.4, IVORY);
        oval(ax + 22.4, sd * 11, az + 11.4, 5.4, 1.6, 1.3, '#e8d6ac');
      }
      for (const sd of [-1, 1]) {
        oval(ax + 9, sd * 9.0, az + 4.2, 2.1, 2.0, 2.15, INK);
        oval(ax + 9.9, sd * 9.0 + sd * .25, az + 5.0, .72, .64, .72, '#ffe9a8');
        link(ax + 4.6, sd * 6.4, az + 8.4, ax + 12.4, sd * 10.2, az + 7.4, 1.75, '#3a2a22');
      }
      // bristling dorsal mohawk
      const ridge = [[ax - 3, az + skull - 1], [ax - 9, az + skull + 2.5], [ax - 16, 51], [ax - 23, 54.5], [ax - 30, 55], [ax - 37, 54]];
      for (let k = 0; k < ridge.length; k++) {
        const [rx, rz] = ridge[k];
        tip(rx, 0, rz - 2, rx - 4.2, 0, rz + 9.2 + (k % 2 ? 1.4 : 0), 3.0, k % 2 ? '#5a4334' : '#33251f');
      }
      oval(ax + 36.4, 0, az - 11.4, 4.0, 6.6, 2.2, '#5a4040');
    } else if (id === 19) { // --- turtle ---
      oval(ax + 8, 0, az - 1.5, 6.4, 7.4, 5.8, coat);
      oval(ax + 12.4, 0, az - 3.6, 4.8, 5.8, 3.8, '#9db968');
      link(ax + 5, 0, az - 4.4, ax + 11.4, 0, az - 5.0, .9, '#3f5a34');
      link(ax + 11.4, 0, az - 5.0, ax + 16.4, 0, az - 3.4, .9, '#3f5a34');
      for (const sd of [-1, 1]) {
        oval(ax + 13.4, sd * 2.0, az + .6, 1.1, 1.3, 1.0, '#3f5a34');
        oval(ax + 5.4, sd * 6.4, az + 3.6, 3.5, 3.1, 3.6, WHITE);
        oval(ax + 7.4, sd * 7.0, az + 3.4, 2.0, 2.0, 2.2, INK);
        oval(ax + 8.1, sd * 7.4, az + 4.4, .72, .65, .72, '#ffffff');
        oval(ax + 5.2, sd * 6.4, az + 7.0, 3.0, 2.5, 1.0, dark);
      }
      oval(ax + 12.8, 0, az + 1.6, 2.6, 2.8, 1.1, dark);
    }
  }

  // measured silhouette bounds (hundredths, resting pose) — used for cursor heights, ring sizes, lobby framing & shadows
  const boxCache = new Map();
  function animalBox(id) {
    if (boxCache.has(id)) return boxCache.get(id);
    let xmin = 0, xmax = 0, half = 0, top = 0;
    const paint = {
      ball(x, y, z, a, b, c) { xmin = Math.min(xmin, x - a); xmax = Math.max(xmax, x + a); half = Math.max(half, Math.abs(y) + b); top = Math.max(top, z + c); },
      bone(x, y, z, u, v, w, t) { xmin = Math.min(xmin, x - t, u - t); xmax = Math.max(xmax, x + t, u + t); half = Math.max(half, Math.abs(y) + t, Math.abs(v) + t); top = Math.max(top, z + t, w + t); },
      cone(x, y, z, u, v, w, t) { xmin = Math.min(xmin, x - t, u); xmax = Math.max(xmax, x + t, u); half = Math.max(half, Math.abs(y) + t, Math.abs(v)); top = Math.max(top, z + t, w); }
    };
    animalModel({ id, team: 0, phase: .24 }, 100, paint);
    const box = { xmin, xmax, half, top };
    boxCache.set(id, box);
    return box;
  }
  const infoCache = new Map();
  function animalInfo(id, sizeWorld) {
    // v6: cached per species+size (same values every frame) so the per-frame render loop allocates nothing.
    const key = id * 1000 + Math.round(sizeWorld * 100) / 100;
    let info = infoCache.get(key);
    if (info) return info;
    const b = animalBox(id), u = sizeWorld / 100, sp = S[id];
    info = {
      top: b.top * u,
      ringR: sp.ring * u,
      shadowA: Math.max(-b.xmin, b.xmax) * u * .9,
      shadowB: b.half * u * 1.05,
      half: b.half * u,
      xmin: b.xmin * u,
      xmax: b.xmax * u
    };
    infoCache.set(key, info);
    return info;
  }
  globalThis.animalInfo = animalInfo;
  globalThis.animalBox = animalBox;
  globalThis.animalSpecs = S;
  return animalModel;
})();
