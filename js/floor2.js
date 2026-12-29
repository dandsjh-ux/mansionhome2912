import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxUV } from './kit.js';
import { plant } from './plants.js';

// Second floor: five bedrooms, dressing room, four bathrooms, gallery, living room, garden balcony.
export function build(ctx) {
  const { kit, M, floorY } = ctx, Y = floorY(1), PI = Math.PI, H = PI / 2;
  const at = (x, z, ry, fn) => kit.at(x, Y, z, ry, fn);
  const rng = seed => () => (seed = (seed * 16807 + 11) % 2147483647) / 2147483647;

  // lighter cylinders and rods while this floor is built (restored at the end)
  const cyl0 = kit.cyl, rod0 = kit.rod;
  kit.cyl = (m, r0, r1, h, x, y, z, o = {}) => { const R = Math.max(r0, r1); return cyl0.call(kit, m, r0, r1, h, x, y, z, { ...o, seg: Math.min(o.seg || 24, R < .045 ? 8 : R < .12 ? 14 : R < .3 ? 20 : 32) }); };
  kit.rod = (m, r, ax, ay, az, bx, by, bz, o = {}) => rod0.call(kit, m, r, ax, ay, az, bx, by, bz, { seg: r < .015 ? 6 : 8, ...o });

  // ------------------------------------------------------------------ soft shapes
  const cache = new Map();
  // Upholstered box with rounded edges and a gently puffed top/front
  function puff(w, h, d, r, bulge = 0) {
    const key = [w, h, d, r, bulge].join(); let g = cache.get(key); if (g) return g;
    r = Math.min(r, w / 2 - .002, h / 2 - .002, d / 2 - .002);
    const samples = (len, m) => { const a = len / 2, s = [], k = 2;
      for (let i = 0; i < k; i++) s.push(-a + r * (1 - Math.cos(i / k * H)));
      for (let i = 0; i <= m; i++) s.push(-a + r + (len - 2 * r) * i / m);
      for (let i = k - 1; i >= 0; i--) s.push(a - r * (1 - Math.cos(i / k * H)));
      return s; };
    const sx = samples(w, w > .5 ? 4 : 1), sy = samples(h, h > .4 ? 2 : 1), sz = samples(d, d > .5 ? 4 : 1);
    g = new THREE.BoxGeometry(2, 2, 2, sx.length - 1, sy.length - 1, sz.length - 1);
    const p = g.attributes.position, pick = (s, v) => s[Math.round((v + 1) / 2 * (s.length - 1))];
    for (let i = 0; i < p.count; i++) {
      const v = [pick(sx, p.getX(i)), pick(sy, p.getY(i)), pick(sz, p.getZ(i))], half = [w / 2, h / 2, d / 2];
      const q = v.map((c, j) => Math.max(-half[j] + r, Math.min(half[j] - r, c)));
      const dv = v.map((c, j) => c - q[j]), L = Math.hypot(...dv) || 1;
      const o = q.map((c, j) => c + dv[j] / L * r);
      const fx = Math.max(0, 1 - (o[0] / half[0]) ** 2), fy = Math.max(0, 1 - (o[1] / half[1]) ** 2), fz = Math.max(0, 1 - (o[2] / half[2]) ** 2);
      o[1] += Math.sign(o[1]) * bulge * fx * fz; o[2] += Math.sign(o[2]) * bulge * .5 * fx * fy; o[0] += Math.sign(o[0]) * bulge * .35 * fy * fz;
      p.setXYZ(i, ...o);
    }
    g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-4); g.computeVertexNormals(); boxUV(g);
    cache.set(key, g); return g;
  }
  // y = bottom of the cushion
  const soft = (k, mat, w, h, d, x, y, z, o = {}) => k.geo(mat, puff(w, h, d, o.r ?? .05, o.b ?? .012), x, y + h / 2, z, o);
  // Scatter pillow / bed pillow lying in XZ, centred; rx≈1.25 stands it up leaning back
  function pillowGeo(w, d, t) {
    const key = 'p' + [w, d, t].join(); let g = cache.get(key); if (g) return g;
    const n = 8, pos = [], idx = [];
    for (const s of [1, -1]) {
      const base = pos.length / 3;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const u = Math.sin((i / n - .5) * PI), v = Math.sin((j / n - .5) * PI);
        const body = Math.pow(Math.max(0, (1 - u * u) * (1 - v * v)), .38);
        pos.push(u * w / 2 * (1 - .07 * (1 - v * v) * u * u), s * t / 2 * body * (1 + .08 * Math.sin(u * 4 + v * 3)), v * d / 2 * (1 - .07 * (1 - u * u) * v * v));
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i, b = a + 1, c = a + n + 1, e = c + 1;
        if (s > 0) idx.push(a, c, b, b, c, e); else idx.push(a, b, c, b, e, c); }
    }
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    g = mergeVertices(g, 1e-5); g.computeVertexNormals(); boxUV(g); cache.set(key, g); return g;
  }
  const pillow = (k, mat, w, d, t, x, y, z, o = {}) => k.geo(mat, pillowGeo(w, d, t), x, y, z, o);

  // Draped cloth over a mattress: u across, v from head (0) to foot (L)
  function cloth(k, mat, hw, L, top, v0, v1, drop, footDrop, lift, seed) {
    const nu = 34, nv = Math.max(7, Math.round((v1 + footDrop - v0) * 15)), pos = [], uv = [], idx = [], R = .07;
    const fold = e => e <= 0 ? [0, 0] : e < R * H ? [R * Math.sin(e / R), R * (1 - Math.cos(e / R))] : [R + (e - R * H) * .08, R + (e - R * H)];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = (i / nu - .5) * 2 * (hw + drop), v = v0 + (v1 + footDrop - v0) * j / nv;
      const s = Math.sign(u), [ox, dx] = fold(Math.abs(u) - hw), [oz, dz] = fold(v - L);
      let x = Math.abs(u) > hw ? s * (hw + ox) : u, z = v > L ? L + oz : v;
      const flat = Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(u) / hw), 6));
      let y = top + lift + .03 * flat + .011 * Math.sin(u * 5.3 + v * 3.1 + seed) * Math.sin(v * 4.2 - u * 2.3 + seed * 2) + .006 * Math.sin(v * 12 + u * 8 + seed) * flat;
      if (dx > .02) x += s * (.016 + .016 * Math.sin(v * 13 + seed)) * Math.min(1, dx * 5);
      if (dz > .02) z += (.016 + .016 * Math.sin(u * 13 + seed)) * Math.min(1, dz * 5);
      y = Math.max(.1, y - Math.max(dx, dz));
      pos.push(x, y, z); uv.push(u, v);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, e = c + 1; idx.push(a, c, b, b, c, e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    k.geo(mat, g);
  }

  // Curtain: a pleated sheet, x centred, hanging from 3.45. Faces along Z.
  function curtainSheet(k, mat, w, x, z, amp, seed) {
    const waves = Math.max(3, Math.round(w / .13)), nu = waves * 8, nv = 8, pos = [], uv = [], idx = [], H0 = 3.45;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const t = i / nu, h = j / nv, a = t * waves * 2 * PI;
      const flare = 1 + .3 * (1 - h);
      pos.push(x + (t - .5) * w * (1 + .06 * (1 - h)), .02 + h * H0, z + amp * flare * (Math.sin(a) + .25 * Math.sin(a * .37 + seed)) + .008 * Math.sin(h * 3 + a * .2));
      uv.push(t * w * 2, h * H0);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, e = c + 1; idx.push(a, b, c, b, e, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    k.geo(mat, g);
  }
  // Curtains stacked at both sides of a north glass wall spanning x0..x1 (world)
  function northCurtains(x0, x1) {
    at(0, -7.9, 0, k => {
      k.box('blackMetal', x1 - x0 - .1, .09, .28, (x0 + x1) / 2, 3.5, .1);
      for (const [edge, s] of [[x0 + .12, 1], [x1 - .12, -1]]) {
        curtainSheet(k, 'curtainBlack', .42, edge + s * .21, .2, .045, edge);
        curtainSheet(k, 'curtainSheer', .5, edge + s * .6, .08, .03, edge + 2);
      }
    });
  }

  // ------------------------------------------------------------------ art and small things
  const artDraw = seed => (g, w, h) => {
    const R = rng(seed * 977 + 13);
    g.fillStyle = seed % 3 === 2 ? '#141416' : '#eeebe5'; g.fillRect(0, 0, w, h);
    const ink = seed % 3 === 2 ? '232,228,220' : '18,18,20';
    if (seed % 3 === 0) { // ink wash mountains
      for (let l = 0; l < 4; l++) { g.fillStyle = `rgba(${ink},${.18 + l * .2})`; g.beginPath(); g.moveTo(0, h);
        for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (.4 + l * .14) + Math.sin(x * .012 + l * 2 + seed) * h * .09 + R() * 7);
        g.lineTo(w, h); g.fill(); }
      g.fillStyle = `rgba(${ink},.9)`; g.beginPath(); g.arc(w * .68, h * .22, h * .07, 0, 7); g.fill();
    } else { // broad brush arcs
      for (let i = 0; i < 7; i++) { g.strokeStyle = `rgba(${ink},${.25 + R() * .7})`; g.lineWidth = 3 + R() * R() * w * .12; g.lineCap = 'round'; g.beginPath();
        const cx = w * (.2 + R() * .6), cy = h * (.2 + R() * .6), a = R() * 6; g.arc(cx, cy, w * (.1 + R() * .28), a, a + 1 + R() * 2.6); g.stroke(); }
      g.fillStyle = '#b39559'; g.fillRect(w * (.25 + R() * .4), h * (.3 + R() * .4), w * .22, h * .008);
    }
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${ink},${R() * .12})`; g.fillRect(R() * w, R() * h, 1.6, 1.6); }
  };
  const ARTS = [0, 1, 2, 3, 4, 5].map(i => M.picture(384, 480, artDraw(i + 1), { rough: .8 }));
  // framed art, front +Z, centre x,y,z
  function art(k, i, w, h, x, y, z, o = {}) {
    const f = o.frame || 'blackMetal', t = .03;
    k.box(f, w + .05, t, .045, x, y + h / 2, z + .022).box(f, w + .05, t, .045, x, y - h / 2 - t, z + .022);
    k.box(f, t, h, .045, x - w / 2 - .01, y - h / 2, z + .022).box(f, t, h, .045, x + w / 2 + .01, y - h / 2, z + .022);
    k.plane('paper', w, h, x, y, z + .012);
    k.plane(ARTS[i % 6], w * .84, h * .86, x, y, z + .016);
  }
  function books(k, x, y, z, n, seed, o = {}) { // upright row, starting at x
    const R = rng(seed * 31 + 7); let px = x;
    for (let i = 0; i < n; i++) { const t = .025 + R() * .03, h = .18 + R() * .09;
      k.box(['paper', 'lacquerBlack', 'fabricGrey', 'linen', 'woodBlack'][R() * 5 | 0], t, h, .15 + R() * .03, px + t / 2, y, z); px += t + .003; }
  }
  function stack(k, x, y, z, n, seed) { const R = rng(seed * 53 + 3); let h = 0;
    for (let i = 0; i < n; i++) { const t = .022 + R() * .02; k.box(['lacquerBlack', 'paper', 'fabricGrey'][i % 3], .26 - i * .02, t, .19, x, y + h, z, { ry: R() * .4 - .2 }); h += t + .002; } return h; }
  const vase = (k, mat, x, y, z, s = 1) => k.lathe(mat, [[.001, 0], [.055, 0], [.09, .07], [.075, .17], [.03, .23], [.038, .27], [.03, .27]].map(p => [p[0] * s, p[1] * s]), x, y, z, { seg: 12 });
  const bowl = (k, mat, x, y, z, r = .14) => k.lathe(mat, [[.001, 0], [r * .5, 0], [r, r * .45], [r - .012, r * .45], [r * .45, .02], [.001, .02]], x, y, z, { seg: 14 });
  const candle = (k, x, y, z, h = .1) => { k.cyl('paper', .035, .035, h, x, y, z, { seg: 12 }); k.ball('glowWarm', .009, x, y + h + .016, z, { sy: 1.8, seg: 8 }); };
  function sprig(k, x, y, z, seed, s = 1) { // vase with a few stems
    vase(k, 'ceramicBlack', x, y, z, s); const R = rng(seed * 19 + 1);
    for (let i = 0; i < 6; i++) { const a = R() * 7, r = (.06 + R() * .1) * s, h = (.4 + R() * .2) * s;
      k.tube('bark', [[x, y + .2 * s, z], [x + Math.cos(a) * r * .4, y + h * .8, z + Math.sin(a) * r * .4], [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r]], .003, { seg: 3, tseg: 5 });
      k.ball('petalWhite', .022 * s, x + Math.cos(a) * r, y + h, z + Math.sin(a) * r, { sy: .6, seg: 6 }); }
  }
  function tray(k, x, y, z, w = .4, d = .28, mat = 'lacquerBlack') {
    k.box(mat, w, .012, d, x, y, z);
    for (const s of [-1, 1]) { k.box(mat, w, .035, .012, x, y, z + s * (d / 2 - .006)); k.box(mat, .012, .035, d - .024, x + s * (w / 2 - .006), y, z); }
  }
  const cup = (k, x, y, z, m = 'ceramic') => { k.lathe(m, [[.001, 0], [.028, 0], [.038, .07], [.034, .07], [.026, .012], [.001, .012]], x, y, z, { seg: 16 }); };
  function rug(k, w, d, x, z, mat = 'rugWhite', border = 'rugBlack') {
    const rr = (a, b) => { const r = .06, x0 = -a / 2, y0 = -b / 2, s = new THREE.Shape();
      s.moveTo(x0 + r, y0); s.lineTo(-x0 - r, y0); s.quadraticCurveTo(-x0, y0, -x0, y0 + r); s.lineTo(-x0, -y0 - r); s.quadraticCurveTo(-x0, -y0, -x0 - r, -y0);
      s.lineTo(x0 + r, -y0); s.quadraticCurveTo(x0, -y0, x0, -y0 - r); s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0); return s; };
    k.extrude(border, rr(w, d), .009, x, .004, z, { flat: true, seg: 4 });
    k.extrude(mat, rr(w - .12, d - .12), .008, x, .009, z, { flat: true, seg: 4 });
  }
  const lights = (xs, zs, I = 8) => { for (const x of xs) for (const z of zs) kit.downlight(x, Y + 3.6, z, I); };

  // ------------------------------------------------------------------ lamps
  function tableLamp(k, x, y, z, I = 4.5) {
    k.lathe('ceramicBlack', [[.001, 0], [.08, 0], [.1, .09], [.06, .18], [.015, .22], [.001, .22]], x, y, z, { seg: 14 });
    k.cyl('brass', .007, .007, .12, x, y + .21, z, { seg: 8 });
    k.cyl('glowSoft', .14, .1, .18, x, y + .29, z, { seg: 24, open: true });
    k.cyl('brass', .102, .102, .006, x, y + .47, z, { seg: 24, open: true });
    k.lamp(x, y + .42, z, I);
  }
  function floorLamp(k, x, z, dx = .5, dz = 0, I = 5.5) { // arc lamp, shade offset dx,dz
    k.cyl('marbleBlack', .17, .17, .045, x, 0, z, { seg: 24 });
    k.tube('brass', [[x, .04, z], [x, 1.2, z], [x + dx * .12, 1.7, z + dz * .12], [x + dx * .55, 1.92, z + dz * .55], [x + dx, 1.78, z + dz]], .011, { seg: 6, tseg: 16 });
    k.lathe('blackMetal', [[.17, 0], [.13, .09], [.05, .13], [.001, .14]], x + dx, 1.64, z + dz, { seg: 24 });
    k.cyl('glowSoft', .12, .12, .008, x + dx, 1.645, z + dz, { seg: 20 });
    k.lamp(x + dx, 1.5, z + dz, I); k.solid(x - .17, x + .17, z - .17, z + .17, 1.6);
  }
  function pendant(k, x, z, y = 1.05, I = 7, style = 0) {
    k.cyl('blackMetal', .05, .05, .02, x, 3.58, z, { seg: 14 }); k.rod('blackMetal', .004, x, y + .24, z, x, 3.6, z, { seg: 6 });
    if (style === 0) { k.cyl('brass', .022, .022, .07, x, y + .19, z, { seg: 14 }); k.ball('glowSoft', .095, x, y + .1, z, { seg: 20 }); }
    else if (style === 1) { k.cyl('blackMetal', .045, .045, .28, x, y, z, { seg: 20 }); k.cyl('glowWarm', .036, .036, .006, x, y - .006, z, { seg: 16 }); }
    else { k.lathe('glowSoft', [[.13, 0], [.11, .1], [.05, .18], [.02, .24]], x, y, z, { seg: 24 }); }
    k.lamp(x, y - .05, z, I);
  }
  function sconce(k, x, y, z) { // wall at z, facing +Z
    k.box('brass', .09, .2, .025, x, y - .1, z + .013); k.cyl('blackMetal', .045, .045, .2, x, y - .1, z + .075, { seg: 16 });
    k.cyl('glowWarm', .036, .036, .006, x, y + .1, z + .075).cyl('glowWarm', .036, .036, .006, x, y - .106, z + .075);
    k.lamp(x, y + .22, z + .14, 1.6); k.lamp(x, y - .22, z + .14, 1.6);
  }

  // ------------------------------------------------------------------ furniture
  // chair, sitter faces +Z
  function chair(k, seat = 'fabricWhite', leg = 'blackMetal') {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.rod(leg, .016, sx * .23, 0, sz * .22, sx * .2, .43, sz * .18, { r1: .011 });
    soft(k, seat, .5, .09, .48, 0, .4, 0, { r: .035, seg: 1 });
    soft(k, seat, .5, .34, .08, 0, .57, -.24, { r: .035, seg: 1, rx: -.12 });
    for (const sx of [-1, 1]) k.tube(leg, [[sx * .2, .43, -.18], [sx * .21, .62, -.26], [sx * .19, .84, -.29]], .012);
    k.solid(-.27, .27, -.31, .27, .9);
  }
  // lounge armchair, sitter faces +Z
  function armchair(k, mat = 'fabricWhite', cush = 'fabricBlack') {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.rod('blackMetal', .022, sx * .36, 0, sz * .33, sx * .31, .17, sz * .28, { r1: .016 });
    soft(k, mat, .82, .17, .8, 0, .15, 0, { r: .07, seg: 1 });
    soft(k, mat, .56, .14, .62, 0, .3, .07, { r: .06, b: .025 });
    for (const sx of [-1, 1]) soft(k, mat, .15, .36, .76, sx * .345, .24, -.01, { r: .07, seg: 1 });
    soft(k, mat, .78, .56, .18, 0, .3, -.34, { r: .085, seg: 1, rx: -.14, b: .02 });
    pillow(k, cush, .42, .38, .13, 0, .62, -.19, { rx: 1.32 });
    k.solid(-.43, .43, -.43, .4, .85);
  }
  function ottoman(k, mat) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.rod('blackMetal', .016, sx * .25, 0, sz * .18, sx * .22, .2, sz * .15);
    soft(k, mat, .6, .2, .46, 0, .18, 0, { r: .07, b: .03 }); k.solid(-.3, .3, -.23, .23, .4); }
  function bench(k, w, mat = 'leatherBlack') {
    for (const sx of [-1, 1]) { const x = sx * (w / 2 - .09); k.tube('brass', [[x, .36, -.18], [x, .01, -.19], [x, .01, .19], [x, .36, .18]], .012, { tension: 0 }); }
    soft(k, mat, w, .13, .46, 0, .34, 0, { r: .05, b: .016 });
    for (let i = 1; i < 6; i++) k.box('blackMetal', .006, .004, .4, -w / 2 + i * w / 6, .483, 0);
    k.solid(-w / 2, w / 2, -.23, .23, .5);
  }
  // floating bedside table, back at z=0
  function bedside(k, x, o = {}) {
    const m = o.mat || 'woodBlack';
    k.box(m, .56, .2, .42, x, .32, .215, { r: .008, seg: 1 });
    k.box(o.top || 'marbleWhite', .58, .025, .44, x, .525, .225, { r: .006, seg: 1 });
    k.box('brass', .22, .012, .012, x, .44, .432);
    k.box('blackMetal', .5, .004, .002, x, .42, .427);
    k.strip(x - .2, .29, .12, x + .2, .29, .12, .5);
    k.solid(x - .29, x + .29, 0, .45, .55);
  }
  // Bed: origin = head wall face at floor, +Z towards the foot
  function bed(k, o) {
    const w = o.w, hw = w / 2, L = 2.14, z0 = .12, top = .5;
    const frame = o.frame || 'fabricCharcoal';
    k.box('blackMetal', w - .2, .1, L - .25, 0, 0, z0 + L / 2);
    soft(k, frame, w + .1, .24, L + .02, 0, .09, z0 + L / 2 + .01, { r: .05, b: .004 });
    soft(k, 'linen', w - .02, .22, L - .08, 0, .28, z0 + L / 2 - .02, { r: .07, b: .006 });
    k.at(0, 0, z0, 0, k2 => {
      cloth(k2, o.duvet || 'linen', hw, L - .06, top, .58, L - .06, .28, .28, 0, o.seed);
      soft(k2, o.duvet || 'linen', w + .09, .085, .26, 0, top - .005, .7, { r: .04, b: .016 });
      cloth(k2, o.throw || 'knit', hw + .012, L - .048, top, L - .66, L - .16, .36, 0, .022, o.seed);
    });
    const pw = w > 1.7 ? w / 2 - .06 : w > 1.3 ? w / 2 - .04 : w - .2, xs = w > 1.3 ? [-w / 4, w / 4] : [0];
    for (const x of xs) {
      pillow(k, o.back || 'linen', Math.min(pw, .8), .6, .2, x, .77, z0 + .11, { rx: 1.38 });
      pillow(k, 'linen', Math.min(pw, .74), .46, .19, x * .98, .7, z0 + .3, { rx: 1.1, ry: x * .08 });
      pillow(k, o.accent || 'fabricBlack', .46, .42, .15, x * .86, .71, z0 + .48, { rx: 1.14, ry: -x * .12 });
    }
    if (w > 1.3) pillow(k, o.lumbar || 'fabricGrey', .66, .27, .13, .03, .66, z0 + .64, { rx: 1.05 });
    k.solid(-hw - .07, hw + .07, 0, z0 + L + .06, .62);
  }
  // vertical channel-tufted headboard, centred, back at z=0
  function channels(k, mat, w, h, y0 = .1, n) {
    n = n || Math.round(w / .24); const cw = w / n;
    for (let i = 0; i < n; i++) soft(k, mat, cw - .006, h, .11, -w / 2 + cw * (i + .5), y0, .055, { r: .045, b: .008 });
  }
  // closed wardrobe, back at z=0, front +Z
  function wardrobe(k, w, mat = 'lacquerWhite', h = 2.7) {
    const n = Math.round(w / .5), dw = w / n;
    k.box('blackMetal', w - .04, .07, .52, 0, 0, .27);
    k.box('blackMetal', w, h - .09, .555, 0, .07, .28);
    for (let i = 0; i < n; i++) { const x = -w / 2 + dw * (i + .5);
      k.box(mat, dw - .008, h - .11, .022, x, .08, .57, { r: .004, seg: 1 });
      k.box('brass', .012, .5, .022, x + (i % 2 ? -1 : 1) * (dw / 2 - .05), .9, .592); }
    k.box(mat, w + .02, .025, .59, 0, h - .02, .295);
    k.strip(-w / 2 + .1, h + .03, .3, w / 2 - .1, h + .03, .3, .7);
    k.solid(-w / 2, w / 2, 0, .6, h);
  }
  // writing desk, back edge at z=0, sitter on +Z side
  function desk(k, w, top = 'walnut', d = .62) {
    k.box(top, w, .035, d, 0, .715, d / 2, { r: .008, seg: 1 });
    for (const sx of [-1, 1]) { const x = sx * (w / 2 - .06); k.tube('blackMetal', [[x, .72, .08], [x, .01, .06], [x, .01, d - .06], [x, .72, d - .08]], .016, { tension: 0, tseg: 24 }); }
    k.box('blackMetal', w - .12, .05, .02, 0, .66, .09);
    k.solid(-w / 2, w / 2, 0, d, .75);
  }
  function laptop(k, x, y, z, ry = 0) {
    k.at(x, y, z, ry, c => { c.box('steel', .34, .012, .24, 0, 0, 0, { r: .004, seg: 1 }).box('plasticBlack', .29, .002, .12, 0, .012, -.02);
      c.box('steel', .34, .23, .008, 0, .008, -.15, { rx: -.22 }); c.plane(screenArt, .31, .2, 0, .122, -.1385, { rx: -.22 }); });
  }
  const screenArt = M.picture(256, 160, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#0d1220'); gr.addColorStop(.6, '#2c3e66'); gr.addColorStop(1, '#c9b9a0'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 6; i++) g.fillRect(22, 24 + i * 14, 60 + (i * 37) % 80, 4); }, { glow: .7 });
  // open shelving unit, back at z=0
  function shelves(k, w, h, seed, mat = 'blackMetal', board = 'walnut') {
    const R = rng(seed * 71 + 5);
    for (const sx of [-1, 1]) for (const z of [.02, .3]) k.box(mat, .025, h, .025, sx * (w / 2 - .0125), 0, z);
    for (let y = .12, row = 0; y < h; y += .42, row++) { k.box(board, w, .028, .32, 0, y, .165);
      if (y + .3 > h) continue; const top = y + .028;
      for (let i = 0, n = Math.round(w / .42); i < n; i++) { const x = -w / 2 + .1 + i * (w - .2) / Math.max(1, n - 1) * .98, c = R();
        if (c < .4) books(k, x - .08, top, .17, 3 + R() * 3 | 0, seed + row * 7 + i);
        else if (c < .58) stack(k, x, top, .17, 3, seed + i);
        else if (c < .72) vase(k, R() < .5 ? 'ceramic' : 'ceramicBlack', x, top, .16, .8 + R() * .3);
        else if (c < .82) k.ball('brass', .06, x, top + .06, .16, { seg: 14 });
        else if (c < .9) bowl(k, 'ceramic', x, top, .16, .1); } }
    k.solid(-w / 2, w / 2, 0, .33, h);
  }
  // wall-hung toilet, wall face at z=0
  function toilet(k) {
    k.box('marbleBlack', .9, 1.15, .14, 0, 0, .07).box('marbleWhite', .94, .025, .17, 0, 1.15, .08);
    k.box('chrome', .22, .15, .012, 0, .92, .146, { r: .004, seg: 1 }).box('steel', .09, .11, .004, -.05, .94, .154).box('steel', .09, .11, .004, .05, .94, .154);
    k.lathe('ceramic', [[.001, 0], [.09, 0], [.15, .08], [.185, .2], [.19, .22], [.155, .22], [.12, .12], [.001, .1]], 0, .2, .4, { sz: 1.4, seg: 28 });
    k.box('ceramic', .34, .22, .16, 0, .2, .21, { r: .06, seg: 1 });
    k.lathe('ceramic', [[.001, 0], [.192, 0], [.195, .02], [.16, .038], [.001, .042]], 0, .422, .4, { sz: 1.4, seg: 28 });
    k.rod('brass', .009, .55, .72, .12, .55, .72, .2).cyl('paper', .055, .055, .11, .55, .65, .2, { seg: 16, rz: 0 });
    k.solid(-.45, .45, 0, .68, 1.1);
  }
  // vanity: wall face at z=0, front +Z
  function vanity(k, o) {
    const w = o.w, n = o.basins || 1, cab = o.cab || 'woodBlack', top = o.top || 'marbleWhite';
    k.box(cab, w, .42, .5, 0, .4, .26, { r: .008, seg: 1 });
    for (let i = 0, m = Math.max(2, Math.round(w / .7)); i < m; i++) { const x = -w / 2 + w / m * (i + .5); k.box('blackMetal', .004, .4, .003, x + w / m / 2, .41, .512); k.box('brass', w / m * .6, .012, .016, x, .73, .517); }
    k.box(top, w + .04, .045, .55, 0, .82, .275, { r: .006, seg: 1 });
    k.box(top, w + .04, .14, .025, 0, .865, .013);
    k.strip(-w / 2 + .1, .37, .3, w / 2 - .1, .37, .3, 1);
    for (let i = 0; i < n; i++) { const x = n === 1 ? 0 : (i - .5) * w * .48;
      k.lathe(o.basin || 'ceramic', [[.001, 0], [.13, 0], [.215, .05], [.235, .135], [.218, .135], [.195, .055], [.12, .022], [.001, .02]], x, .865, .3, { sz: .82, seg: 32 });
      k.cyl('chrome', .02, .02, .006, x, .888, .3, { seg: 12 });
      k.tube(o.tap || 'blackMetal', [[x, .86, .07], [x, 1.16, .07], [x, 1.2, .12], [x, 1.19, .2], [x, 1.14, .22]], .014, { seg: 6, tseg: 18 });
      k.cyl(o.tap || 'blackMetal', .014, .014, .09, x + .11, .865, .07, { seg: 10 });
      const mw = o.mw || .8;
      k.box('blackMetal', mw + .05, 1.15, .03, x, 1.23, .016);
      k.mirror(mw, 1.1, x, 1.805, .034, 0, o.room);
      k.strip(x - mw / 2, 2.41, .04, x + mw / 2, 2.41, .04, 1.2);
      for (const s of [-1, 1]) if (n === 1) { k.box('glowSoft', .03, .8, .03, x + s * (mw / 2 + .11), 1.4, .03); k.lamp(x + s * (mw / 2 + .11), 1.8, .2, 1.5); }
    }
    // counter styling
    const sx = n === 2 ? 0 : -w / 2 + .18;
    tray(k, sx, .866, .24, .26, .18, 'marbleBlack');
    for (const [dx, h] of [[-.06, .16], [.04, .11]]) { k.cyl('glassSmoke', .03, .03, h, sx + dx, .878, .24, { seg: 14 }); k.cyl('brass', .012, .012, .035, sx + dx, .878 + h, .24, { seg: 10 }); }
    sprig(k, w / 2 - .14, .865, .18, 5, .55);
    k.solid(-w / 2 - .02, w / 2 + .02, 0, .55, .9);
  }
  function towelStack(k, x, y, z, n = 3, mat = 'linen') { for (let i = 0; i < n; i++) soft(k, mat, .36, .065, .24, x, y + i * .064, z, { r: .03, b: .006 }); }
  function rolled(k, x, y, z, mat = 'linen') { k.cyl(mat, .065, .065, .32, x, y - .095, z, { rx: H, seg: 16 }); k.cyl('fabricGrey', .03, .03, .325, x, y - .097, z, { rx: H, seg: 10 }); }
  // towel rail on a wall at z=0 with a hanging towel
  function towelRail(k, x, y, w = .6, mat = 'linen') {
    for (const s of [-1, 1]) k.rod('blackMetal', .012, x + s * w / 2, y, 0, x + s * w / 2, y, .08);
    k.rod('blackMetal', .012, x - w / 2 - .02, y, .08, x + w / 2 + .02, y, .08);
    soft(k, mat, w * .78, .62, .03, x, y - .6, .1, { r: .014, b: .004 }); soft(k, mat, w * .78, .42, .025, x, y - .41, .062, { r: .011, seg: 1 });
    k.box('fabricBlack', w * .78 + .004, .03, .004, x, y - .5, .118);
  }
  // shower fittings on a wall at z=0: ceiling-arm rain head, mixer, shelf
  function showerSet(k, x, out = .55) {
    k.rod('blackMetal', .014, x, 2.45, 0, x, 2.45, out);
    k.rod('blackMetal', .012, x, 2.45, out, x, 2.36, out);
    k.cyl('blackMetal', .19, .19, .022, x, 2.34, out, { seg: 28 }); k.cyl('steel', .16, .16, .004, x, 2.337, out, { seg: 28 });
    k.cyl('blackMetal', .06, .06, .015, x + .35, 1.12, .008, { rx: H, seg: 20 }); k.rod('blackMetal', .012, x + .35, 1.12, .02, x + .35, 1.07, .07);
    k.rod('blackMetal', .011, x - .42, .95, .04, x - .42, 1.75, .04).rod('blackMetal', .022, x - .42, 1.6, .06, x - .42, 1.72, .1);
    k.tube('chrome', [[x - .42, 1.62, .07], [x - .46, 1.1, .1], [x - .34, .9, .08], [x - .25, 1.05, .02]], .007);
    k.box('marbleBlack', .5, .025, .12, x + .02, 1.25, .06);
    for (const [dx, h] of [[-.1, .2], [-.01, .16], [.11, .13]]) { k.cyl(dx > 0 ? 'ceramic' : 'ceramicBlack', .032, .032, h, x + dx, 1.275, .06, { seg: 14 }); k.cyl('brass', .01, .01, .03, x + dx, 1.275 + h, .06, { seg: 8 }); }
  }
  // fixed glass panel, along x (a='x') or z
  function screen(k, x0, z0, x1, z1, h = 2.3, mat = 'glass') {
    const ax = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = ax ? Math.abs(x1 - x0) : Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const b = (m, a, hh, t, x, y, z) => ax ? k.box(m, a, hh, t, x, y, z) : k.box(m, t, hh, a, x, y, z);
    b(mat, L, h, .012, cx, .02, cz); b('blackMetal', L, .025, .03, cx, .02 + h, cz); b('blackMetal', L, .02, .03, cx, .002, cz);
    for (const s of [-1, 1]) b('blackMetal', .022, h, .03, cx + (ax ? s * (L / 2 - .011) : 0), .02, cz + (ax ? 0 : s * (L / 2 - .011)));
    k.solid(Math.min(x0, x1) - .02, Math.max(x0, x1) + .02, Math.min(z0, z1) - .02, Math.max(z0, z1) + .02, h);
  }
  const bathMat = (k, x, z, w, d, ry = 0) => k.box('rugWhite', w, .016, d, x, .002, z, { r: .006, ry });

  // ================================================================== MASTER  x -18..-11, z -8..0
  kit.zone('master');
  lights([-16.9, -15.2, -13.4, -11.9], [-6.4, -4], 8); lights([-15.9, -12.3], [-1.7], 6);
  at(-14, -.075, PI, k => {
    // upholstered headboard wall
    k.box('woodBlack', 4.1, 2.75, .045, 0, 0, .023);
    k.at(0, 0, .045, 0, k2 => channels(k2, 'velvetBlack', 3.9, 1.6, .12, 18));
    k.box('brass', 3.92, .02, .02, 0, 1.75, .06);
    k.box('woodBlack', 4.2, .07, .26, 0, 2.76, .13); k.strip(-1.95, 2.735, .17, 1.95, 2.735, .17, 1.3);
    art(k, 0, .7, .55, -.45, 2.25, .045, { frame: 'brass' }); art(k, 3, .45, .55, .5, 2.25, .045, { frame: 'brass' });
    k.at(0, 0, .1, 0, k2 => bed(k2, { w: 2.0, frame: 'velvetBlack', seed: 1, accent: 'velvetBlack', lumbar: 'leatherTan' }));
    for (const s of [-1, 1]) { const x = s * 1.45; k.at(0, 0, .16, 0, k2 => bedside(k2, x)); pendant(k, x + s * .06, .34, 1.12, 8, 0);
      stack(k, x - s * .1, .55, .47, 2, 3 + s); }
    sprig(k, -1.62, .55, .36, 2, .7); cup(k, 1.3, .55, .42, 'ceramicBlack'); k.box('plasticBlack', .09, .008, .17, 1.55, .552, .46, { ry: .2 });
    k.at(0, 0, 2.85, 0, k2 => { bench(k2, 1.5); soft(k2, 'knit', .45, .05, .5, .4, .475, 0, { r: .02, seg: 1 }); });
    rug(k, 3.6, 3.1, 0, 2.35, 'rugWhite', 'fabricGrey');
  });
  at(-16.4, -5.9, H - .75, k => { armchair(k, 'fabricWhite', 'fabricBlack'); k.at(0, 0, .82, 0, k2 => ottoman(k2, 'fabricWhite')); });
  at(-17.35, -6.75, 0, k => floorLamp(k, 0, 0, .55, .55));
  at(-15.55, -6.65, 0, k => { k.cyl('marbleBlack', .25, .25, .025, 0, .5, 0, { seg: 28 }).cyl('brass', .025, .025, .5, 0, 0, 0).cyl('brass', .16, .16, .012, 0, 0, 0);
    const h = stack(k, -.05, .525, 0, 3, 8); cup(k, .12, .525, .05); k.solid(-.25, .25, -.25, .25, .55); });
  at(-12.3, -5.7, -.45, k => rug(k, 1.6, 1.6, 0, 0, 'rugBlack', 'fabricGrey'));
  at(-17.45, -2.2, H, k => { k.box('woodBlack', 1.5, .06, .42, 0, .7, .0, { r: .008, seg: 1 }).box('woodBlack', 1.4, .55, .38, 0, .15, -.01, { r: .006, seg: 1 });
    for (const x of [-.6, .6]) k.rod('brass', .015, x, 0, 0, x, .16, 0);
    for (let i = 0; i < 27; i++) k.box('walnut', .022, .52, .012, -.66 + i * .0508, .165, .186);
    sprig(k, -.5, .76, 0, 9, .9); stack(k, .15, .76, .02, 3, 4); bowl(k, 'ceramicBlack', .52, .76, 0, .13);
    art(k, 2, 1.0, 1.2, 0, 1.85, -.4); k.solid(-.75, .75, -.25, .22, .8); });
  at(-11.55, -6.9, 0, k => { plant(k, 'fiddle', 0, 0, 0, { h: 1.7, seed: 3, pot: 'black' }); k.solid(-.3, .3, -.3, .3, 1); });
  at(-11.15, -4.2, -H, k => art(k, 1, 1.1, 1.4, 0, 1.6, 0));
  at(-11.27, -3.0, -H, k => sideboard(k));
  function sideboard(k) { // low black sideboard under the art
    k.box('lacquerBlack', 1.6, .5, .36, -1.2, .22, 0, { r: .01, seg: 1 }); for (const x of [-1.9, -.5]) k.rod('brass', .014, x, 0, 0, x, .22, 0);
    k.box('brass', 1.5, .008, .006, -1.2, .48, .184); vase(k, 'ceramic', -1.7, .72, 0, 1.3); stack(k, -.9, .72, 0, 3, 11); candle(k, -.6, .72, .02, .14);
    k.solid(-2.0, -.4, -.2, .2, .75);
  }
  northCurtains(-18 + .1, -11 - .05);

  // ================================================================== BEDROOMS 2-4 and GUEST
  // bed head on the south wall, centred 2.1 m from the west wall
  const roomLights = x0 => { lights([x0 + 1.1, x0 + 2.75, x0 + 4.4], [-6.5, -3.4], 8); };
  const headAt = (x0, fn) => at(x0 + 2.12, -2.075, PI, fn);
  // wardrobe on the east wall
  const eastRobe = (x0, mat) => at(x0 + 5.425, -4.15, -H, k => wardrobe(k, 1.9, mat));

  // ---- bed two: calm white, desk and bookshelf
  kit.zone('bed2'); { const x0 = -11; roomLights(x0);
    headAt(x0, k => {
      k.box('woodWhite', 3.3, 1.35, .04, 0, 0, .02);
      k.at(0, 0, .04, 0, k2 => channels(k2, 'leatherWhite', 1.9, .95, .25, 9));
      k.box('woodWhite', 3.34, .03, .09, 0, 1.35, .045); k.strip(-1.6, 1.32, .065, 1.6, 1.32, .065, 1);
      art(k, 3, .5, .65, -.42, 2.0, .005, { frame: 'brass' }); art(k, 0, .5, .65, .42, 2.0, .005, { frame: 'brass' });
      k.at(0, 0, .06, 0, k2 => bed(k2, { w: 1.65, frame: 'leatherWhite', seed: 2, accent: 'fabricGrey', lumbar: 'linen', throw: 'knit' }));
      for (const s of [-1, 1]) { const x = s * 1.22; bedside(k, x, { mat: 'woodWhite', top: 'marbleWhite' }); tableLamp(k, x + s * .08, .55, .2); }
      sprig(k, -1.02, .55, .28, 12, .55); stack(k, 1.1, .55, .3, 2, 2);
      k.at(0, 0, 2.68, 0, k2 => bench(k2, 1.1, 'leatherWhite'));
      rug(k, 2.9, 2.5, 0, 1.75, 'rugWhite', 'knit');
    });
    eastRobe(x0, 'lacquerWhite');
    at(x0 + .09, -5.9, H, k => {
      desk(k, 1.5, 'woodWhite'); laptop(k, .12, .752, .3); tableLamp(k, -.52, .75, .25, 3.5); cup(k, .5, .75, .3); stack(k, .48, .75, .15, 2, 6);
      k.at(0, 0, .86, PI, k2 => chair(k2, 'fabricWhite', 'brass'));
      art(k, 1, .9, .7, 0, 1.65, 0);
    });
    at(x0 + .08, -4.35, H, k => shelves(k, .95, 2.1, 4, 'brass', 'woodWhite'));
    at(x0 + 4.75, -7.0, 0, k => { plant(k, 'olive', 0, 0, 0, { h: 1.5, seed: 5, pot: 'white' }); k.solid(-.3, .3, -.3, .3, 1); });
    at(x0 + 3.5, -6.55, -.7, k => { armchair(k, 'fabricWhite', 'knit'); });
    northCurtains(x0 + .05, x0 + 5.45); }

  // ---- bed three: graphic black, study / gaming desk
  kit.zone('bed3'); { const x0 = -5.5; roomLights(x0);
    headAt(x0, k => {
      k.box('blackWall', 3.9, 3.55, .025, .2, 0, .013);
      for (let i = 0; i < 40; i++) { const x = -1.72 + i * .098; if (Math.abs(x - .2) < 1.93) k.box('woodBlack', .045, 2.7, .03, x, 0, .04); }
      k.at(0, 0, .055, 0, k2 => channels(k2, 'leatherBlack', 2.0, .85, .25, 6));
      k.strip(-.95, 1.16, .075, .95, 1.16, .075, 1.2);
      k.at(0, 0, .07, 0, k2 => bed(k2, { w: 1.65, frame: 'leatherBlack', seed: 3, duvet: 'fabricCharcoal', throw: 'linen', accent: 'linen', lumbar: 'leatherBlack', back: 'fabricBlack' }));
      for (const s of [-1, 1]) { const x = s * 1.22; k.at(0, 0, .055, 0, k2 => bedside(k2, x, { mat: 'lacquerBlack', top: 'marbleBlack' })); pendant(k, x, .28, 1.05, 7, 1); }
      vase(k, 'ceramic', -1.32, .55, .3, .9); stack(k, 1.3, .55, .3, 3, 9);
      art(k, 2, .9, 1.1, 0, 2.05, .055, { frame: 'brass' });
      rug(k, 2.9, 2.5, 0, 1.75, 'rugBlack', 'fabricGrey');
    });
    eastRobe(x0, 'lacquerBlack');
    at(x0 + .09, -5.8, H, k => {
      desk(k, 1.8, 'lacquerBlack', .72);
      for (const [x, ry] of [[-.32, .18], [.32, -.18]]) k.at(x, .75, .2, ry, c => { c.cyl('blackMetal', .09, .09, .01, 0, 0, 0).rod('blackMetal', .014, 0, 0, -.03, 0, .17, -.02);
        c.box('plasticBlack', .62, .36, .022, 0, .13, 0, { r: .006, seg: 1 }); c.plane(screenArt, .6, .34, 0, .31, .013); });
      k.box('plasticBlack', .44, .022, .14, 0, .752, .5, { r: .006, seg: 1 }); for (let i = 0; i < 4; i++) k.box('fabricCharcoal', .4, .006, .022, 0, .774, .455 + i * .03);
      k.box('plasticBlack', .065, .03, .11, .36, .752, .5, { r: .02, seg: 1 }); k.box('rubber', .32, .004, .26, .36, .751, .5);
      k.box('plasticBlack', .2, .44, .44, .76, .12, .3, { r: .012, seg: 1 }); k.box('glowBlue', .006, .34, .006, .66, .17, .5);
      k.tube('blackMetal', [[-.72, .75, .2], [-.72, 1.15, .2], [-.6, 1.25, .25]], .009, { seg: 6, tseg: 16 }); k.cyl('blackMetal', .05, .035, .08, -.58, 1.19, .26); k.lamp(-.55, 1.15, .32, 2.5);
      k.strip(-.85, .69, .05, .85, .69, .05, 1.2, 'glowBlue');
      // gaming chair
      k.at(.05, 0, 1.0, PI + .2, c => {
        for (let i = 0; i < 5; i++) { const a = i * 2 * PI / 5; c.rod('blackMetal', .022, 0, .1, 0, Math.cos(a) * .3, .06, Math.sin(a) * .3); c.ball('rubber', .035, Math.cos(a) * .31, .035, Math.sin(a) * .31, { seg: 10 }); }
        c.cyl('chrome', .03, .03, .34, 0, .09, 0); soft(c, 'leatherBlack', .5, .11, .5, 0, .41, 0, { r: .045, seg: 1 });
        soft(c, 'leatherBlack', .5, .74, .11, 0, .55, -.25, { r: .05, seg: 1, rx: -.08 });
        for (const s of [-1, 1]) { soft(c, 'leatherWhite', .06, .5, .07, s * .2, .66, -.21, { r: .028, seg: 1, rx: -.08 }); c.box('blackMetal', .06, .04, .28, s * .3, .66, -.02, { r: .015, seg: 1 }).rod('blackMetal', .016, s * .28, .48, -.02, s * .3, .66, -.02); }
        c.solid(-.33, .33, -.34, .3, 1.2);
      });
      for (let i = 0; i < 2; i++) { k.box('woodBlack', .7, .03, .22, -.45 + i * .9, 1.55 + i * .25, .11); books(k, -.72 + i * .9, 1.58 + i * .25, .11, 6, 20 + i); vase(k, 'ceramic', -.22 + i * .9, 1.58 + i * .25, .11, .6); }
    });
    at(x0 + 4.7, -7.0, 0, k => { plant(k, 'snake', 0, 0, 0, { h: 1.1, seed: 7, pot: 'black' }); k.solid(-.25, .25, -.25, .25, 1); });
    at(x0 + 3.3, -6.6, -.6, k => { armchair(k, 'leatherBlack', 'linen'); });
    at(x0 + 4.15, -6.2, 0, k => floorLamp(k, .35, -.3, -.45, -.1, 4));
    northCurtains(x0 + .05, x0 + 5.45); }

  // ---- bed four: black metal canopy bed and a reading corner
  kit.zone('bed4'); { const x0 = 0; roomLights(x0);
    headAt(x0, k => {
      // wall moulding
      for (const x of [-1.2, 0, 1.2]) { for (const y of [.95, 2.75]) k.box('woodWhite', 1.05, .03, .02, x, y, .01);
        for (const s of [-.51, .51]) k.box('woodWhite', .03, 1.8, .02, x + s, .97, .01); }
      k.at(0, 0, .02, 0, k2 => { channels(k2, 'linen', 1.75, .9, .25, 1); });
      k.at(0, 0, .03, 0, k2 => bed(k2, { w: 1.65, frame: 'linen', seed: 4, accent: 'knit', lumbar: 'velvetBlack', throw: 'fabricCharcoal' }));
      // canopy frame
      const px = .93, z1 = .08, z2 = 2.36, h = 2.35;
      for (const s of [-1, 1]) { for (const z of [z1, z2]) k.box('blackMetal', .035, h, .035, s * px, 0, z); k.box('blackMetal', .035, .035, z2 - z1, s * px, h, (z1 + z2) / 2); }
      for (const z of [z1, z2]) k.box('blackMetal', px * 2 + .035, .035, .035, 0, h, z);
      for (const s of [-1, 1]) k.at(s * px, 0, z1 + .14, 0, k2 => curtainSheet(k2, 'curtainSheer', .2, 0, 0, .03, s));
      for (const s of [-1, 1]) { const x = s * 1.27; bedside(k, x, { mat: 'walnut', top: 'marbleWhite' }); tableLamp(k, x + s * .08, .55, .2); }
      sprig(k, 1.1, .55, .3, 31, .5);
      art(k, 4, .7, .55, 0, 1.85, .025);
      rug(k, 3.0, 2.6, 0, 1.8, 'rugWhite', 'rugBlack');
    });
    eastRobe(x0, 'woodWhite');
    // reading corner
    at(x0 + 1.1, -6.55, .85, k => { armchair(k, 'fabricCharcoal', 'linen'); soft(k, 'knit', .2, .04, .55, .35, .6, 0, { r: .018, seg: 1 }); });
    at(x0 + 2.15, -6.85, 0, k => { k.cyl('marbleWhite', .22, .22, .025, 0, .52, 0).cyl('blackMetal', .018, .018, .52, 0, 0, 0).cyl('blackMetal', .15, .15, .012, 0, 0, 0);
      stack(k, -.03, .545, 0, 2, 41); cup(k, .12, .545, .04, 'ceramicBlack'); k.solid(-.22, .22, -.22, .22, .55); });
    at(x0 + .09, -5.4, H, k => { shelves(k, 1.3, 1.7, 14, 'blackMetal', 'woodWhite'); art(k, 5, .7, .5, 0, 2.2, 0); });
    at(x0 + .55, -7.25, 0, k => floorLamp(k, 0, 0, .45, .35, 5));
    at(x0 + 4.75, -7.0, 0, k => { plant(k, 'monstera', 0, 0, 0, { h: 1.2, seed: 9, pot: 'white' }); k.solid(-.3, .3, -.3, .3, 1); });
    at(x0 + .1, -3.55, H, k => { k.box('woodWhite', .85, .04, .36, 0, .76, .18, { r: .008, seg: 1 }); for (const s of [-1, 1]) k.rod('blackMetal', .012, s * .38, 0, .18, s * .38, .76, .18);
      k.cyl('blackMetal', .2, .2, .02, 0, 1.45, .012, { rx: H, seg: 32 }); k.cyl('mirrorDark', .18, .18, .004, 0, 1.448, .026, { rx: H, seg: 32 });
      tray(k, -.15, .8, .18, .3, .2, 'marbleWhite'); vase(k, 'ceramicBlack', .28, .8, .16, .8); k.solid(-.43, .43, 0, .37, .8); });
    northCurtains(x0 + .05, x0 + 5.45); }

  // ---- guest: boutique hotel
  kit.zone('guest'); { const x0 = 5.5; roomLights(x0);
    headAt(x0, k => {
      k.box('walnut', 3.7, 2.5, .04, .1, 0, .02);
      for (let i = 1; i < 6; i++) k.box('blackMetal', .006, 2.5, .003, -1.75 + i * .616, 0, .041);
      k.at(0, 0, .04, 0, k2 => channels(k2, 'fabricWhite', 2.0, 1.0, .25, 3));
      k.strip(-1.7, 2.52, .05, 1.85, 2.52, .05, 1.2);
      k.at(0, 0, .06, 0, k2 => bed(k2, { w: 1.65, frame: 'fabricCharcoal', seed: 5, accent: 'velvetBlack', lumbar: 'linen', throw: 'fabricBlack' }));
      for (const s of [-1, 1]) { const x = s * 1.23; k.at(0, 0, .04, 0, k2 => bedside(k2, x, { mat: 'lacquerBlack' })); sconce(k, x, 1.3, .04);
        cup(k, x - s * .12, .55, .3, 'glassSmoke'); }
      tableLamp(k, -1.35, .55, .2, 3); stack(k, 1.3, .55, .25, 2, 51);
      // turndown card and folded towels
      towelStack(k, .3, .545, 1.95, 2); k.box('paper', .14, .004, .1, -.3, .58, 1.6, { ry: .3 });
      rug(k, 2.9, 2.5, 0, 1.75, 'rugWhite', 'fabricCharcoal');
      // luggage rack with suitcase
      k.at(0, 0, 2.74, 0, r => {
        for (const x of [-.34, .34]) r.rod('brass', .014, x, 0, -.18, x, .45, .18).rod('brass', .014, x, 0, .18, x, .45, -.18);
        for (const z of [-.14, 0, .14]) r.box('leatherBlack', .76, .012, .08, 0, .45, z);
        r.box('leatherTan', .68, .24, .42, 0, .464, 0, { r: .05, seg: 1 }); r.box('leatherBlack', .03, .246, .426, -.2, .462, 0, { r: .008, seg: 1 }).box('leatherBlack', .03, .246, .426, .2, .462, 0, { r: .008, seg: 1 });
        r.tube('leatherBlack', [[-.07, .7, 0], [-.05, .75, 0], [.05, .75, 0], [.07, .7, 0]], .012);
        r.solid(-.4, .4, -.22, .22, .72);
      });
    });
    eastRobe(x0, 'lacquerBlack');
    at(x0 + .09, -5.6, H, k => {
      desk(k, 1.25, 'walnut', .55); tableLamp(k, -.42, .75, .2, 3.5);
      tray(k, .2, .752, .28, .45, .3, 'lacquerBlack'); // welcome tray
      k.lathe('ceramicBlack', [[.001, 0], [.07, 0], [.085, .1], [.05, .18], [.02, .19], [.001, .2]], .1, .765, .24); k.tube('ceramicBlack', [[.17, .83, .24], [.22, .9, .24], [.15, .93, .24]], .009);
      cup(k, .27, .765, .33); cup(k, .34, .765, .22); bowl(k, 'ceramic', -.08, .752, .3, .09); for (let i = 0; i < 3; i++) k.ball('orange', .033, -.11 + i * .03, .8, .29 + (i % 2) * .035, { seg: 12 });
      k.at(0, 0, .82, PI, k2 => chair(k2, 'velvetBlack', 'brass'));
      k.cyl('brass', .32, .32, .025, 0, 1.65, .015, { rx: H, seg: 36 }); k.cyl('mirrorDark', .3, .3, .004, 0, 1.648, .03, { rx: H, seg: 36 });
    });
    at(x0 + .08, -4.1, H, k => { // robes on hooks
      k.box('walnut', 1.0, .14, .03, 0, 1.78, .015);
      for (const x of [-.25, .25]) { k.rod('brass', .012, x, 1.84, .02, x, 1.86, .12);
        k.at(x, .66, .11, 0, r => { robe(r); }); }
      k.box('leatherBlack', .11, .04, .24, -.24, .0, .2, { r: .018, seg: 1 }).box('leatherBlack', .11, .04, .24, -.1, 0, .2, { r: .018, seg: 1 });
    });
    at(x0 + 1.1, -6.6, .8, k => armchair(k, 'velvetBlack', 'linen'));
    at(x0 + 2.1, -6.9, 0, k => { k.cyl('marbleBlack', .23, .23, .025, 0, .5, 0).cyl('brass', .02, .02, .5, 0, 0, 0).cyl('brass', .15, .15, .012, 0, 0, 0); sprig(k, 0, .525, 0, 61, .6); k.solid(-.23, .23, -.23, .23, .55); });
    at(x0 + 4.75, -7.0, 0, k => { plant(k, 'bird', 0, 0, 0, { h: 1.4, seed: 11, pot: 'black' }); k.solid(-.3, .3, -.3, .3, 1); });
    northCurtains(x0 + .05, x0 + 5.42); }
  function robe(k) {
    const s = new THREE.Shape(); [[-.2, 0], [.2, 0], [.16, .7], [.2, .95], [.17, 1.08], [.05, 1.18], [-.05, 1.18], [-.17, 1.08], [-.2, .95], [-.16, .7]].forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p));
    k.extrude('linen', s, .09, 0, 0, 0, { bevel: .03 });
    k.box('fabricWhite', .34, .05, .11, 0, .66, 0, { r: .02, seg: 1 }); soft(k, 'fabricWhite', .05, .3, .03, .03, .4, .055, { r: .012, seg: 1 });
    k.tube('fabricWhite', [[-.07, 1.16, .05], [0, .86, .055], [.07, 1.16, .05]], .022, { seg: 6 });
  }

  // ================================================================== DRESSING  x -18..-11, z 0..3.5
  kit.zone('dressing');
  lights([-16.8, -14.6, -12.4], [1.15, 2.45], 7);
  // open fitted wardrobe: back at z=0, front +Z
  function openRobe(k, w, seed) {
    const R = rng(seed * 41 + 9), bays = Math.max(1, Math.round(w / .85)), bw = w / bays;
    k.box('woodBlack', w, 2.75, .02, 0, 0, .01).box('woodBlack', w, .1, .56, 0, 0, .28).box('woodBlack', w, .04, .58, 0, 2.72, .29);
    for (let i = 0; i <= bays; i++) k.box('woodBlack', .03, 2.62, .56, -w / 2 + i * bw + (i === 0 ? .015 : i === bays ? -.015 : 0), .1, .28);
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + bw * (i + .5), type = (i + seed) % 3;
      k.box('woodBlack', bw - .03, .028, .54, x, 2.22, .28);
      k.strip(x - bw / 2 + .06, 2.2, .5, x + bw / 2 - .06, 2.2, .5, 1);
      soft(k, i % 2 ? 'leatherWhite' : 'linen', bw * .4, .2, .34, x - bw * .2, 2.248, .28, { r: .03, seg: 1 }); k.box('lacquerWhite', bw * .36, .24, .36, x + bw * .22, 2.248, .28, { r: .012, seg: 1 });
      const rails = type === 0 ? [[1.98, 1.25]] : type === 1 ? [[2.02, .82], [1.06, .78]] : [[1.98, .9]];
      for (const [ry, len] of rails) {
        k.rod('brass', .012, x - bw / 2 + .02, ry, .28, x + bw / 2 - .02, ry, .28);
        for (let px = -bw / 2 + .09; px < bw / 2 - .07; px += .075 + R() * .02) garment(k, x + px, ry - .02, .28, len * (.85 + R() * .2), ['fabricBlack', 'fabricWhite', 'fabricCharcoal', 'linen', 'fabricGrey', 'knit', 'velvetBlack'][R() * 7 | 0]);
      }
      if (type === 2) for (let d = 0; d < 3; d++) { k.box('lacquerWhite', bw - .06, .22, .52, x, .11 + d * .235, .29, { r: .005, seg: 1 }); k.box('brass', .2, .012, .014, x, .26 + d * .235, .556); }
      if (type === 0) for (let s = 0; s < 2; s++) { k.box('woodBlack', bw - .03, .02, .5, x, .14 + s * .22, .27); for (let j = -1; j <= 1; j++) shoes(k, x + j * bw * .27, .16 + s * .22, .28, ['leatherBlack', 'leatherWhite', 'leatherTan'][(j + s + 4) % 3]); }
    }
    k.solid(-w / 2, w / 2, 0, .59, 2.75);
  }
  function garment(k, x, y, z, len, mat) { // hanging sideways on a rail running along X
    k.rod('brass', .003, x, y, z, x, y + .045, z, { seg: 4 });
    const s = new THREE.Shape(); [[-.035, 0], [.035, 0], [.22, -.09], [.2, -.3], [.18, -len], [-.18, -len], [-.2, -.3], [-.22, -.09]].forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p));
    k.extrude(mat, s, .042, x, y, z, { ry: H });
  }
  function shoes(k, x, y, z, mat) { for (const s of [-.055, .055]) { k.box('rubber', .085, .018, .25, x + s, y, z); k.box(mat, .082, .05, .15, x + s, y + .016, z - .045); k.box(mat, .08, .034, .12, x + s, y + .016, z + .06); } }
  function bag(k, x, y, z, mat, s = 1) { soft(k, mat, .3 * s, .2 * s, .12 * s, x, y, z, { r: .025, b: .012 }); k.tube(mat, [[x - .08 * s, y + .19 * s, z], [x - .06 * s, y + .28 * s, z], [x + .06 * s, y + .28 * s, z], [x + .08 * s, y + .19 * s, z]], .009);
    k.box('brass', .05 * s, .03 * s, .008, x, y + .1 * s, z + .065 * s); }
  at(-11.075, 1.75, -H, k => openRobe(k, 3.34, 1));
  at(-13.82, .075, 0, k => openRobe(k, 4.2, 2));
  at(-12.6, 3.425, PI, k => { // bag display
    k.box('woodBlack', 1.7, 2.4, .02, 0, 0, .01);
    for (let r = 0; r < 4; r++) { const y = .35 + r * .55; k.box('woodBlack', 1.7, .03, .25, 0, y, .135); k.strip(-.8, y - .012, .2, .8, y - .012, .2, .6);
      for (let j = 0; j < 3; j++) bag(k, -.52 + j * .52, y + .03, .13, ['leatherBlack', 'leatherWhite', 'leatherTan', 'velvetBlack'][(r + j) % 4], .9 + ((r + j) % 3) * .08); }
    k.solid(-.85, .85, 0, .26, 2.4);
  });
  at(-17.85, 2.0, H, k => { // tall mirror + stool
    k.box('brass', .9, 2.3, .035, 0, .05, .018); k.box('mirrorDark', .84, 2.24, .006, 0, .08, .04);
    k.at(0, 0, .55, 0, k2 => { k2.cyl('velvetBlack', .2, .21, .14, 0, .32, 0, { seg: 24 }); for (let i = 0; i < 4; i++) { const a = i * H + .7; k2.rod('brass', .012, Math.cos(a) * .17, 0, Math.sin(a) * .17, Math.cos(a) * .14, .33, Math.sin(a) * .14); } k2.solid(-.2, .2, -.2, .2, .48); });
  });
  at(-13.35, 1.95, 0, k => { // island
    k.box('blackMetal', 1.55, .08, .5, 0, 0, 0); k.box('lacquerWhite', 1.65, .78, .6, 0, .08, 0, { r: .008, seg: 1 });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { k.box('brass', .16, .01, .012, -.55 + i * .55, .27 + j * .25, s * .307); k.box('blackMetal', .53, .004, .002, -.55 + i * .55, .34 + j * .25, s * .301); }
    k.box('marbleBlack', 1.72, .035, .66, 0, .86, 0, { r: .006, seg: 1 });
    tray(k, -.45, .896, .02, .5, .34, 'leatherWhite');
    for (let i = 0; i < 4; i++) { k.cyl('leatherBlack', .03, .03, .012, -.6 + i * .1, .908, -.04); k.cyl(i % 2 ? 'chrome' : 'brass', .022, .022, .008, -.6 + i * .1, .92, -.04); }
    for (const x of [-.55, -.4]) k.box('glassSmoke', .1, .04, .04, x, .91, .11);
    sprig(k, .55, .895, 0, 71, .75); stack(k, .1, .895, .05, 2, 72);
    k.solid(-.86, .86, -.33, .33, .9);
  });
  at(-13.35, 1.95, 0, k => { k.box('brass', 1.1, .03, .08, 0, 2.55, 0); k.box('glowSoft', 1.06, .012, .05, 0, 2.538, 0); for (const x of [-.45, .45]) k.rod('blackMetal', .004, x, 2.58, 0, x, 3.6, 0); k.lamp(0, 2.3, 0, 6); });

  // ================================================================== MASTER BATHROOM  x -18..-11, z 3.5..8
  kit.zone('ensuite');
  lights([-16.9, -15.2, -13.2, -11.8], [4.6, 6.6], 7);
  // sculpted freestanding tub in front of the window
  at(-14.5, 6.85, 0, k => {
    const prof = [[.001, .09], [.25, .09], [.33, .16], [.405, .4], [.45, .57], [.452, .6], [.425, .605], [.4, .57], [.34, .32], [.26, .2], [.001, .18]];
    k.lathe('ceramic', prof, 0, 0, 0, { sx: 1.95, seg: 48 });
    k.lathe('water', [[.001, .44], [.36, .44]], 0, 0, 0, { sx: 1.92, seg: 40 });
    k.cyl('ceramicBlack', .3, .34, .09, 0, 0, 0, { sx: 1.8, seg: 36 });
    // floor-standing filler
    k.cyl('brass', .05, .05, .02, 1.02, 0, -.25); k.tube('brass', [[1.02, 0, -.25], [1.02, .82, -.25], [.97, .9, -.23], [.82, .88, -.16], [.78, .82, -.14]], .02, { seg: 6, tseg: 16 });
    k.rod('brass', .01, 1.02, .66, -.25, 1.1, .66, -.2);
    // bath board
    k.box('walnut', .24, .025, .96, -.35, .608, 0, { r: .008, seg: 1 }); candle(k, -.35, .633, -.2, .08); stack(k, -.35, .633, .08, 1, 80); cup(k, -.35, .633, .27, 'glassSmoke');
    soft(k, 'linen', .1, .36, .26, .83, .28, .2, { r: .03, seg: 1 });
    k.solid(-.92, .92, -.48, .48, .65);
  });
  at(-15.68, 7.42, 0, k => { k.cyl('walnut', .2, .2, .05, 0, .42, 0); for (let i = 0; i < 3; i++) { const a = i * 2.1; k.rod('walnut', .025, Math.cos(a) * .16, 0, Math.sin(a) * .16, Math.cos(a) * .1, .43, Math.sin(a) * .1); }
    towelStack(k, 0, .47, 0, 2); candle(k, .1, .6, .05, .06); k.solid(-.2, .2, -.2, .2, .6); });
  at(-12.85, 7.3, 0, k => { plant(k, 'bird', 0, 0, 0, { h: 1.3, seed: 13, pot: 'black' }); k.solid(-.3, .3, -.3, .3, 1); });
  for (const [x, h] of [[-13.36, .3], [-13.2, .2]]) at(x, 7.68, 0, k => { k.cyl('blackMetal', .06, .08, .015, 0, 0, 0); k.cyl('glassSmoke', .06, .06, h, 0, .015, 0, { open: true }); candle(k, 0, .015, 0, h * .5); });
  at(-11.075, 5.7, -H, k => { vanity(k, { w: 2.6, basins: 2, mw: .9, room: 'ensuite', tap: 'brass' }); });
  // walk-in rain shower, south-west corner
  at(-16.95, 7.85, PI, k => { k.box('marbleBlack', 1.85, 2.9, .02, -.02, 0, .01); showerSet(k, -.05, .8);
    k.box('marbleBlackFloor', 1.85, .012, 1.9, -.02, .002, .95); k.box('steel', 1.2, .004, .07, -.02, .0145, .1);
    k.box('marbleWhite', .4, .44, 1.2, .72, 0, .7, { r: .01, seg: 1 }); towelStack(k, .72, .44, .9, 1); k.solid(.5, .95, .1, 1.3, .5);
    k.strip(-.85, 2.92, .05, .85, 2.92, .05, 1.2); });
  at(0, 0, 0, k => screen(k, -15.98, 6.45, -15.98, 7.83));
  at(-17.85, 4.5, H, k => { toilet(k); art(k, 0, .45, .55, 0, 1.65, 0); });
  at(-16.9, 5.35, 0, k => { k.box('marbleBlack', 1.9, 1.3, .12, 0, 0, 0); k.box('marbleWhite', 1.94, .025, .16, 0, 1.3, 0); sprig(k, -.6, 1.325, 0, 90, .55); k.solid(-.95, .95, -.08, .08, 1.35); });
  at(-12.3, 3.575, 0, k => { towelRail(k, 0, 1.5, .8); towelRail(k, -1, 1.5, .55, 'fabricCharcoal'); });
  at(-16.4, 3.575, 0, k => art(k, 1, .8, 1.0, 0, 1.65, 0));
  at(-14.5, 5.6, 0, k => { rug(k, 1.8, 1.0, 0, 0, 'rugWhite', 'knit'); });
  at(-12.0, 5.7, 0, k => bathMat(k, 0, 0, .55, 2.0));

  // ================================================================== FAMILY BATHROOM  x -11..-5.5, z 0..8
  kit.zone('famBath');
  lights([-9.7, -6.8], [1.2, 3.2, 5.2, 7], 7);
  at(-10.925, 2.5, H, k => vanity(k, { w: 2.4, basins: 2, mw: .8, room: 'famBath', cab: 'lacquerWhite', top: 'marbleBlack' }));
  at(-9.9, 2.5, 0, k => bathMat(k, 0, 0, .55, 1.8));
  // built-in bath under the window
  at(-8.25, 7.85, PI, k => {
    const w = 2.4, d = 1.15;
    k.box('tileBlack', w, .56, .1, 0, 0, d - .05).box('tileBlack', .14, .56, d - .1, -w / 2 + .07, 0, (d - .1) / 2).box('tileBlack', .14, .56, d - .1, w / 2 - .07, 0, (d - .1) / 2);
    k.box('marbleWhite', w + .02, .03, .2, 0, .56, d - .09).box('marbleWhite', w + .02, .03, .2, 0, .56, .1).box('marbleWhite', .2, .03, d - .39, -w / 2 + .09, .56, d / 2).box('marbleWhite', .2, .03, d - .39, w / 2 - .09, .56, d / 2);
    k.box('ceramic', w - .28, .03, d - .3, 0, .14, d / 2);
    for (const z of [.22, d - .22]) soft(k, 'ceramic', w - .34, .4, .07, 0, .17, z, { r: .03, b: 0 });
    for (const x of [-w / 2 + .21, w / 2 - .21]) soft(k, 'ceramic', .07, .4, d - .4, x, .17, d / 2, { r: .03, b: 0 });
    k.box('water', w - .42, .004, d - .48, 0, .43, d / 2);
    k.tube('blackMetal', [[-.6, .59, .09], [-.6, .74, .09], [-.6, .76, .18], [-.6, .72, .27]], .018, { seg: 6, tseg: 16 }); k.cyl('blackMetal', .02, .02, .07, -.42, .59, .09);
    for (const [x, c] of [[.5, 'ceramicBlack'], [.66, 'ceramic']]) { k.cyl(c, .035, .035, .17, x, .59, .1); k.cyl('brass', .012, .012, .03, x, .76, .1); }
    rolled(k, .98, .66, .42); candle(k, -.98, .59, .12, .12); candle(k, -.86, .59, .08, .07);
    k.strip(-1.1, .03, d + .015, 1.1, .03, d + .015, .7);
    k.solid(-w / 2, w / 2, 0, d, .6);
  });
  at(-8.25, 6.2, 0, k => bathMat(k, 0, 0, 1.2, .55));
  // walk-in shower against the east wall
  at(-5.575, 4.8, -H, k => { k.box('tileBlack', 2.2, 2.9, .015, 0, 0, .008); showerSet(k, 0, .65); k.box('marbleBlackFloor', 2.2, .012, 1.4, 0, .002, .7); k.box('steel', 1.6, .004, .06, 0, .0145, .1); });
  at(0, 0, 0, k => { screen(k, -7.0, 3.7, -5.58, 3.7); screen(k, -7.0, 4.9, -7.0, 5.9); });
  // toilet behind a half wall
  at(-10.925, 5.0, H, k => { toilet(k); });
  at(-10.4, 4.3, 0, k => { k.box('tileWhite', 1.04, 1.25, .12, 0, 0, 0); k.box('marbleBlack', 1.08, .025, .16, 0, 1.25, 0); k.solid(-.52, .52, -.07, .07, 1.28); sprig(k, .3, 1.275, 0, 91, .55); });
  at(-5.575, 2.0, -H, k => { // linen tower + bench
    k.box('woodWhite', .9, 2.4, .4, -.65, 0, .2, { r: .008, seg: 1 }); k.box('blackMetal', .004, 2.3, .002, -.65, .05, .402); for (const s of [-1, 1]) k.box('brass', .012, .5, .02, -.65 + s * .05, 1.0, .41);
    k.box('walnut', .95, .06, .36, .5, .42, .2, { r: .012, seg: 1 }); for (const x of [.1, .9]) k.box('blackMetal', .05, .42, .3, x, 0, .2);
    for (let i = 0; i < 3; i++) rolled(k, .28 + i * .15, .575, .2, i === 1 ? 'fabricCharcoal' : 'linen'); bowl(k, 'ceramicBlack', .8, .48, .2, .11);
    towelRail(k, .5, 1.55, .7);
    k.solid(-1.1, -.2, 0, .42, 2.4); k.solid(0, 1.0, 0, .38, .5);
  });
  at(-5.575, 6.55, -H, k => art(k, 3, .7, .9, 0, 1.6, 0));
  at(-10.35, 7.35, 0, k => { plant(k, 'monstera', 0, 0, 0, { h: 1.1, seed: 15, pot: 'white' }); k.solid(-.3, .3, -.3, .3, 1); });
  at(-6.15, .6, 0, k => { k.lathe('ceramicBlack', [[.001, 0], [.17, 0], [.21, .55], [.19, .57], [.001, .57]], 0, 0, 0); soft(k, 'linen', .3, .06, .28, .02, .56, 0, { r: .028, seg: 1 }); k.solid(-.21, .21, -.21, .21, .6); });

  // ================================================================== SHOWER ROOM  x 3.5..7, z 0..8
  kit.zone('bath2');
  lights([4.4, 6.1], [1.1, 3, 4.9, 6.8], 7);
  at(6.925, 2.1, -H, k => vanity(k, { w: 1.6, basins: 1, mw: 1.0, room: 'bath2', basin: 'ceramicBlack', top: 'marbleWhite', cab: 'walnut' }));
  at(6.05, 2.1, 0, k => bathMat(k, 0, 0, .55, 1.2));
  at(6.925, 4.3, -H, k => { toilet(k); art(k, 2, .5, .65, 0, 1.75, 0); });
  at(5.25, 7.85, PI, k => { // full-width shower
    k.box('marbleBlackFloor', 3.34, .012, 2.25, 0, .002, 1.125); k.box('steel', 2.4, .004, .07, 0, .0145, .12);
    k.box('marbleBlack', .62, 2.9, .02, -1.36, 0, .01); k.box('marbleBlack', .62, 2.9, .02, 1.36, 0, .01);
  });
  at(3.575, 6.7, H, k => { k.box('marbleBlack', 2.2, 2.9, .015, 0, 0, .008); showerSet(k, -.1, .75); k.strip(-1.0, 2.93, .06, 1.0, 2.93, .06, 1.2); });
  at(6.925, 6.75, -H, k => { k.box('tileBlack', 2.0, 2.9, .015, 0, 0, .008); k.box('marbleWhite', 1.6, .08, .42, 0, .4, .21, { r: .01, seg: 1 }); towelStack(k, -.55, .48, .2, 1);
    for (const [x, h] of [[.35, .2], [.48, .15]]) k.cyl('ceramic', .035, .035, h, x, .48, .2); k.strip(-.75, .385, .22, .75, .385, .22, .8); k.solid(-.8, .8, 0, .43, .5); });
  at(0, 0, 0, k => { screen(k, 3.58, 5.55, 5.3, 5.55); });
  at(5.0, 5.15, 0, k => bathMat(k, .9, 0, .9, .5));
  at(3.575, 3.2, H, k => { // ladder towel radiator + bench
    for (const s of [-.3, .3]) k.rod('blackMetal', .018, s, .5, .07, s, 1.85, .07);
    for (let i = 0; i < 9; i++) k.rod('blackMetal', .012, -.3, .6 + i * .15, .07, .3, .6 + i * .15, .07);
    soft(k, 'linen', .5, .55, .05, 0, 1.08, .1, { r: .022, seg: 1 });
  });
  at(3.575, 1.75, H, k => { k.box('woodBlack', 1.0, .05, .34, 0, .45, .18, { r: .01, seg: 1 }); for (const s of [-1, 1]) k.box('blackMetal', .04, .45, .28, s * .44, 0, .18);
    towelStack(k, -.22, .5, .18, 3); vase(k, 'ceramic', .25, .5, .18, 1.1); k.box('fabricGrey', .55, .24, .28, 0, .04, .18, { r: .06, seg: 1 });
    k.solid(-.5, .5, 0, .36, .55); art(k, 4, .9, .7, 0, 1.55, 0); });
  at(6.5, 5.05, 0, k => { plant(k, 'fern', 0, 0, 0, { h: .8, seed: 17, pot: 'white' }); k.solid(-.22, .22, -.22, .22, .7); });

  // ================================================================== GUEST BATHROOM  x 7..11, z 0..8
  kit.zone('guestBath');
  lights([8, 10], [1.1, 3, 4.9, 6.8], 7);
  at(7.075, 2.3, H, k => vanity(k, { w: 1.4, basins: 1, mw: .9, room: 'guestBath', cab: 'lacquerWhite', top: 'marbleBlack', tap: 'brass' }));
  at(8.0, 2.3, 0, k => bathMat(k, 0, 0, .55, 1.1));
  at(7.075, 4.3, H, k => { toilet(k); art(k, 5, .5, .65, 0, 1.75, 0); });
  at(9.7, 7.85, PI, k => { // shower in the south-west half
    k.box('marbleBlackFloor', 2.4, .012, 2.0, 0, .002, 1.0); k.box('steel', 1.6, .004, .07, 0, .0145, .12);
  });
  at(10.925, 6.85, -H, k => { k.box('marbleBlack', 1.95, 2.9, .015, 0, 0, .008); showerSet(k, 0, .7); k.strip(-.9, 2.93, .06, .9, 2.93, .06, 1.2); });
  at(0, 0, 0, k => { screen(k, 8.5, 5.85, 10.0, 5.85, 2.3, 'glassSmoke'); });
  at(9.7, 5.45, 0, k => bathMat(k, .55, 0, .8, .5));
  at(7.075, 6.9, H, k => { // towel ladder + basket
    for (const s of [-.28, .28]) k.rod('walnut', .025, s, 0, .5, s, 2.0, .06);
    for (let i = 1; i < 5; i++) k.rod('walnut', .018, -.28, i * .4, .5 - i * .088, .28, i * .4, .5 - i * .088);
    soft(k, 'linen', .46, .5, .05, 0, .98, .3, { r: .022, seg: 1, rx: -.22 }); soft(k, 'fabricCharcoal', .46, .34, .05, 0, .66, .37, { r: .022, seg: 1, rx: -.22 });
    k.solid(-.3, .3, 0, .55, 1.5);
  });
  at(10.925, 2.3, -H, k => { k.box('walnut', 1.3, .06, .4, 0, .43, .22, { r: .012, seg: 1 }); for (const x of [-.55, .55]) k.box('blackMetal', .05, .43, .34, x, 0, .22);
    towelStack(k, -.35, .49, .22, 3); tray(k, .28, .49, .22, .36, .24); for (const x of [.2, .28, .36]) k.cyl('glassSmoke', .025, .025, .09, x, .51, .22);
    art(k, 1, 1.0, 1.2, 0, 1.65, 0); k.solid(-.65, .65, 0, .42, .55); });
  at(10.45, .55, 0, k => { plant(k, 'snake', 0, 0, 0, { h: .9, seed: 19, pot: 'black' }); k.solid(-.22, .22, -.22, .22, .8); });
  at(7.55, 5.3, 0, k => { k.cyl('walnut', .18, .2, .45, 0, 0, 0); rolled(k, 0, .515, 0); k.solid(-.2, .2, -.2, .2, .55); });

  // ================================================================== GALLERY + LANDING
  kit.zone('corridor');
  for (const x of [-9.6, -7.3, -4.4, -2.2, 0, 2.4, 6, 8.2]) kit.downlight(x, Y + 3.6, -1.35, 5);
  kit.strip(-10.7, Y + 3.585, -.55, 10.7, Y + 3.585, -.55, 1.1);
  at(0, -1.05, 0, k => { for (const [x, w] of [[-7.4, 5.6], [.2, 8.2], [7.7, 4.6]]) { rug(k, w, .95, x, 0, 'rugPattern', 'rugBlack'); } });
  // art with picture lights
  function picture(x, z, ry, i, w, h) { at(x, z, ry, k => { art(k, i, w, h, 0, 1.65, 0); k.rod('brass', .008, 0, 1.65 + h / 2 + .1, 0, 0, 1.65 + h / 2 + .14, .11);
    k.rod('brass', .022, -w * .32, 1.65 + h / 2 + .14, .12, w * .32, 1.65 + h / 2 + .14, .12); k.box('glowWarm', w * .6, .006, .018, 0, 1.65 + h / 2 + .112, .12); k.lamp(0, 1.65 + h / 2 + .02, .25, 1.6); }); }
  picture(-9.9, -.075, PI, 0, .8, 1.0); picture(7.15, -.075, PI, 2, 1.0, 1.2);
  picture(-8.7, -1.925, 0, 1, .7, .9); picture(-3.4, -1.925, 0, 3, 1.4, 1.0); picture(2.2, -1.925, 0, 4, 1.4, 1.0); picture(7.5, -1.925, 0, 5, 1.0, 1.2);
  at(-6.65, -.075, PI, k => { // slim console
    k.box('marbleBlack', 1.3, .035, .28, 0, .82, .15, { r: .006, seg: 1 }); for (const s of [-1, 1]) k.tube('brass', [[s * .58, .82, .05], [s * .58, .01, .05], [s * .58, .01, .25], [s * .58, .82, .25]], .012, { tension: 0 });
    sprig(k, -.4, .855, .15, 95, .8); stack(k, .1, .855, .15, 3, 96); bowl(k, 'ceramic', .45, .855, .15, .1); art(k, 4, .9, .7, 0, 1.6, 0);
    k.solid(-.65, .65, 0, .3, .88); });
  for (const x of [-8.95, -7.55, 4.55, 5.95, 10.6]) at(x, -.075, PI, k => sconce(k, 0, 1.9, 0));
  // landing
  kit.zone('landing');
  lights([-4.6, -2.8], [.65], 6); lights([-.8, 1, 2.6], [.9, 2.3], 6);
  at(3.425, 1.6, -H, k => {
    k.box('lacquerBlack', 1.7, .42, .42, 0, .3, .22, { r: .01, seg: 1 }); for (const s of [-1, 1]) k.rod('brass', .016, s * .75, 0, .22, s * .75, .3, .22);
    for (let i = 0; i < 30; i++) k.box('woodBlack', .026, .38, .014, -.8 + i * .055, .32, .437);
    k.box('marbleWhite', 1.74, .025, .45, 0, .72, .23);
    tableLamp(k, -.62, .745, .22, 4.5); sprig(k, .55, .745, .22, 97, 1.1); stack(k, 0, .745, .24, 3, 98);
    art(k, 2, 1.2, 1.4, 0, 1.8, 0); k.solid(-.87, .87, 0, .46, .75);
  });
  at(2.95, .4, 0, k => { plant(k, 'fiddle', 0, 0, 0, { h: 1.6, seed: 21, pot: 'black' }); k.solid(-.25, .25, -.25, .25, 1); });
  at(.3, 2.55, PI, k => bench(k, 1.5, 'fabricWhite'));
  at(.5, 1.35, 0, k => rug(k, 2.8, 1.5, 0, 0, 'rugWhite', 'rugBlack'));

  // ================================================================== LIVING ROOM  x 11..18, z -4.5..8
  kit.zone('living');
  lights([12.3, 14.5, 16.8], [-2.9, -.4], 7); lights([12.3, 16.8], [2.2, 4.2, 6.4], 7); lights([14.5], [1.6, 6.6], 7);
  // media wall
  at(11.075, 4, H, k => { // local x runs toward world -z
    k.box('marbleBlack', 4.0, 3.55, .06, 0, 0, .03);
    for (const x of [-1.33, 0, 1.33]) k.box('blackMetal', .004, 3.55, .002, x + .66, 0, .061);
    for (const s of [-1, 1]) { k.box('blackWall', .9, 3.55, .02, s * 2.47, 0, .01); for (let i = 0; i < 12; i++) k.box('walnut', .04, 3.55, .05, s * (2.06 + i * .074), 0, .042);
      k.strip(s * 2.01, .05, .05, s * 2.01, 3.5, .05, .7); }
    // floating media unit
    k.box('lacquerWhite', 3.8, .34, .45, 0, .26, .29, { r: .012, seg: 1 });
    for (let i = 0; i < 4; i++) k.box('blackMetal', .006, .3, .003, -.95 + i * .633, .28, .516);
    k.box('marbleBlack', 3.84, .02, .47, 0, .6, .3);
    k.strip(-1.8, .235, .32, 1.8, .235, .32, 1.6);
    // giant TV, 3.0 x 1.69 (about 135 inch)
    k.box('plasticBlack', 3.04, 1.73, .045, 0, .755, .095, { r: .008, seg: 1 });
    k.strip(-1.3, .84, .065, 1.3, .84, .065, .5, 'glowSoft'); k.strip(-1.3, 2.4, .065, 1.3, 2.4, .065, .7, 'glowSoft');
    // soundbar and styling
    k.box('fabricBlack', 1.3, .08, .11, 0, .62, .43, { r: .035, seg: 1 }); k.box('plasticBlack', .09, .005, .006, 0, .65, .487);
    sprig(k, 1.6, .62, .3, 101, 1.1); stack(k, -1.45, .62, .32, 3, 102); k.ball('brass', .075, -1.45, .77, .32, { seg: 18 }); vase(k, 'ceramic', 1.18, .62, .28, 1.0);
    k.box('plasticBlack', .2, .06, .2, -1.0, .62, .26, { r: .02, seg: 1 });
    k.solid(-2.0, 2.0, 0, .53, .65);
  });
  // TV screen
  const tvMat = M.picture(640, 360, g => { g.fillStyle = '#030304'; g.fillRect(0, 0, 640, 360); }, { glow: .85 });
  at(11.198, 4, H, k => k.plane(tvMat, 3.0, 1.6875, 0, 1.62, 0));
  {
    const c = tvMat.userData.canvas, g = c.getContext('2d'), W = 640, Hh = 360;
    let on = true, ch = 0, acc = 1, tt = 0;
    const grad = (y0, y1, stops) => { const gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => gr.addColorStop(i / (stops.length - 1), s)); return gr; };
    const channel = [
      t => { // tropical beach at sunset
        g.fillStyle = grad(0, 210, ['#1d2458', '#7a3b79', '#e7715a', '#ffc468']); g.fillRect(0, 0, W, 215);
        g.fillStyle = '#fff0b8'; g.beginPath(); g.arc(400, 188, 36, 0, 7); g.fill();
        g.fillStyle = grad(210, 310, ['#8c4a68', '#2a3a66']); g.fillRect(0, 210, W, 100);
        for (let i = 0; i < 70; i++) { const y = 214 + (i * 37 % 90), x = (i * 97 + t * (8 + y * .06)) % 700 - 30; g.fillStyle = `rgba(255,205,130,${Math.abs(x - 400) < 60 ? .8 : .18})`; g.fillRect(x, y, 14 + i % 22, 2); }
        g.fillStyle = '#b98460'; g.beginPath(); g.moveTo(0, 300 + Math.sin(t) * 5); g.quadraticCurveTo(280, 270 + Math.sin(t * 1.3) * 7, W, 330 + Math.sin(t) * 5); g.lineTo(W, Hh); g.lineTo(0, Hh); g.fill();
        g.strokeStyle = '#120d18'; g.fillStyle = '#120d18';
        for (const [x, y, s] of [[90, 100, 1], [180, 150, .7]]) { g.lineWidth = 13 * s; g.beginPath(); g.moveTo(x - 45 * s, 330); g.quadraticCurveTo(x - 30 * s, 220, x, y); g.stroke();
          for (let i = 0; i < 7; i++) { const a = -2.9 + i * .47 + Math.sin(t * .9 + i) * .05; g.lineWidth = 7 * s; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 55 * s, y + Math.sin(a) * 55 * s - 16, x + Math.cos(a) * 100 * s, y + Math.sin(a) * 60 * s + 28 * s); g.stroke(); } } },
      t => { // reef
        g.fillStyle = grad(0, Hh, ['#1fa6c4', '#0c5d86', '#052a48']); g.fillRect(0, 0, W, Hh);
        for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(190,240,255,.08)'; const x = i * 110 + Math.sin(t * .5 + i) * 30; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 40, 0); g.lineTo(x + 130, Hh); g.lineTo(x + 50, Hh); g.fill(); }
        g.lineCap = 'round';
        for (let i = 0; i < 44; i++) { const x = i * 15 + (i * 31 % 13), h = 24 + i * 53 % 66; g.strokeStyle = ['#d2607a', '#e59a55', '#8d5bb0', '#3f9c78'][i % 4]; g.lineWidth = 5 + i % 5; g.beginPath(); g.moveTo(x, Hh); g.quadraticCurveTo(x - 6, Hh - h * .6, x + Math.sin(t * 1.4 + i) * 12, Hh - h); g.stroke(); }
        for (let i = 0; i < 22; i++) { const d = i % 2 ? 1 : -1, sp = 18 + i % 5 * 8, x = ((i * 173 + d * t * sp) % 760 + 760) % 760 - 60, y = 40 + i * 47 % 220 + Math.sin(t * 2 + i) * 6, s = 6 + i % 4 * 3;
          g.fillStyle = ['#ffb22e', '#f4f1e8', '#ff6f4a', '#ffe04a'][i % 4]; g.beginPath(); g.ellipse(x, y, s * 1.7, s, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - d * s * 1.4, y); g.lineTo(x - d * s * 2.8, y - s * .9); g.lineTo(x - d * s * 2.8, y + s * .9); g.fill();
          g.fillStyle = '#10202a'; g.beginPath(); g.arc(x + d * s, y - 2, 1.8, 0, 7); g.fill(); }
        for (let i = 0; i < 24; i++) { g.strokeStyle = 'rgba(220,245,255,.5)'; g.lineWidth = 1.3; g.beginPath(); g.arc(i * 71 % W + Math.sin(t + i) * 5, Hh - ((t * (22 + i % 7 * 6) + i * 61) % Hh), 2 + i % 4, 0, 7); g.stroke(); } },
      t => { // football from above
        for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#2f7d38' : '#378c41'; g.fillRect(i * W / 12, 0, W / 12 + 1, Hh); }
        g.strokeStyle = '#eef3ee'; g.lineWidth = 2.5; g.strokeRect(30, 22, 580, 316); g.beginPath(); g.moveTo(320, 22); g.lineTo(320, 338); g.stroke(); g.beginPath(); g.arc(320, 180, 48, 0, 7); g.stroke();
        for (const [x, w] of [[30, 90], [610, -90]]) { g.strokeRect(x, 90, w, 180); g.strokeRect(x, 140, w / 2.6, 80); }
        const bx = 320 + Math.sin(t * .7) * 230 + Math.sin(t * 2.1) * 25, by = 180 + Math.sin(t * 1.15) * 110;
        for (let i = 0; i < 22; i++) { const team = i % 2, x = 80 + (i >> 1) * 48 + team * 22 + (bx - 320) * .35 + Math.sin(t * .9 + i * 2) * 14, y = 55 + i * 89 % 250 + (by - 180) * .3 + Math.cos(t + i) * 12;
          g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x + 3, y + 5, 7, 4, 0, 0, 7); g.fill(); g.fillStyle = team ? '#f2f2f2' : '#1b1d24'; g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fill(); }
        g.fillStyle = '#ffd92e'; g.beginPath(); g.arc(bx, by, 4.5, 0, 7); g.fill();
        g.fillStyle = 'rgba(8,10,16,.8)'; g.fillRect(40, 30, 150, 28); g.fillStyle = '#fff'; g.font = 'bold 17px sans-serif'; g.fillText('HOME 2 - 1 AWAY', 46, 50); }
    ];
    const paint = () => { if (on) channel[ch](tt); else { g.fillStyle = grad(0, Hh, ['#08090b', '#030304']); g.fillRect(0, 0, W, Hh); } tvMat.userData.tex.needsUpdate = true; };
    paint();
    kit.update((dt, t, player) => { if (!on) return; tt += dt; acc += dt; if (acc < .125) return; const p = player.pos;
      if (Math.abs(p.y - Y) > 2 || Math.hypot(p.x - 11.2, p.z - 4) > 12) return; acc = 0; paint(); });
    at(14.0, 4.0, 0, k => {
      k.interact(0, .6, -.2, 2.2, () => on ? 'Change the channel' : 'Turn on the TV', () => { if (!on) on = true; else ch = (ch + 1) % 3; paint(); });
      k.interact(-2.7, 1.3, 0, 1.8, () => on ? 'Turn off the TV' : 'Turn on the TV', () => { on = !on; paint(); });
    });
  }
  // sectional sofa: front +Z, centred, back at z=-.52
  at(15.95, 3.95, -H, k => { // local +x = world +z (south)
    const W = 3.7;
    k.box('blackMetal', W - .2, .06, .9, 0, 0, 0); k.box('blackMetal', .8, .06, .8, 1.35, 0, .85);
    soft(k, 'fabricWhite', W, .24, 1.08, 0, .05, 0, { r: .07, b: .006 });
    soft(k, 'fabricWhite', 1.06, .24, .84, 1.32, .05, .95, { r: .07, b: .006 });
    soft(k, 'fabricWhite', W, .5, .24, 0, .27, -.46, { r: .1, seg: 1 });
    soft(k, 'fabricWhite', .26, .34, 1.1, -W / 2 + .13, .26, .01, { r: .11, seg: 1 });
    soft(k, 'fabricWhite', .26, .34, 1.1, W / 2 - .13, .26, .01, { r: .11, seg: 1 });
    const sw = (W - .52 - 1.06 + .26) / 2;
    for (let i = 0; i < 2; i++) soft(k, 'fabricWhite', sw - .012, .17, .8, -W / 2 + .26 + sw * (i + .5), .27, .13, { r: .075, b: .028 });
    soft(k, 'fabricWhite', .785, .17, 1.68, W / 2 - .26 - .4, .27, .53, { r: .075, b: .02 });
    for (let i = 0; i < 3; i++) soft(k, 'fabricWhite', 1.04, .46, .26, -1.07 + i * 1.07, .42, -.24, { r: .12, b: .045, rx: -.16 });
    const P = [['fabricBlack', -1.42, .5, .5, 1.25], ['linen', -1.0, .44, .46, -.1], ['leatherTan', -.45, .5, .3, .05], ['fabricGrey', .5, .5, .48, -.15], ['fabricBlack', 1.05, .46, .44, .2], ['knit', 1.42, .52, .5, -1.2]];
    for (const [m, x, w, d, ry] of P) pillow(k, m, w, d, .17, x, .44 + d / 2, -.02 - Math.abs(ry) * .02, { rx: 1.3, ry: ry * .25 });
    // chunky knitted throw over the chaise
    for (let i = 0; i < 9; i++) k.tube('fabricGrey', [[W / 2 + .02, .12 + (i % 2) * .03, .55 + i * .062], [W / 2 + .02, .5, .56 + i * .062], [W / 2 - .1, .63, .56 + i * .061], [W / 2 - .36, .48, .57 + i * .063], [W / 2 - .7, .47, .6 + i * .064], [W / 2 - .98, .465, .62 + i * .06]], .034, { seg: 6, tseg: 24 });
    k.solid(-W / 2, W / 2, -.6, .56, .85); k.solid(.78, W / 2, .5, 1.38, .5);
  });
  at(13.9, 3.6, 0, k => { // nesting coffee tables
    rug(k, 3.7, 4.3, .35, .35, 'rugWhite', 'knit');
    k.cyl('marbleBlack', .52, .52, .045, 0, .37, 0, { seg: 40 }); k.cyl('blackMetal', .34, .3, .37, 0, 0, 0, { seg: 32, open: true }); k.cyl('blackMetal', .36, .36, .012, 0, .36, 0, { seg: 32 });
    k.cyl('marbleWhite', .34, .34, .035, -.05, .285, .72, { seg: 36 }); for (let i = 0; i < 3; i++) { const a = i * 2.1; k.rod('brass', .016, -.05 + Math.cos(a) * .25, 0, .72 + Math.sin(a) * .25, -.05 + Math.cos(a) * .2, .29, .72 + Math.sin(a) * .2); }
    const h = stack(k, -.14, .415, -.14, 3, 111); vase(k, 'ceramic', -.14, .415 + h, -.14, .65); sprig(k, .22, .415, -.12, 112, .55);
    tray(k, .04, .415, .2, .46, .3, 'woodBlack'); bowl(k, 'ceramic', -.08, .428, .2, .09); bowl(k, 'ceramicBlack', .12, .428, .2, .075);
    for (let i = 0; i < 14; i++) k.ball(i % 3 ? 'yellow' : 'walnut', .016, -.11 + (i % 4) * .022, .47 + (i % 3) * .008, .17 + (i * 7 % 5) * .014, { seg: 7 });
    k.box('plasticBlack', .05, .018, .17, -.05, .32, .7, { r: .008, seg: 1, ry: .5 }); cup(k, .1, .32, .8, 'ceramicBlack');
    k.solid(-.52, .52, -.52, .52, .42); k.solid(-.4, .3, .4, 1.06, .32);
  });
  at(16.3, 1.55, 0, k => { k.cyl('marbleBlack', .27, .27, .025, 0, .55, 0); k.cyl('brass', .018, .018, .55, 0, 0, 0).cyl('brass', .18, .18, .012, 0, 0, 0);
    stack(k, .05, .575, .06, 3, 121); tableLamp(k, -.05, .575, -.08, 4); k.solid(-.27, .27, -.27, .27, .6); });
  at(17.2, 6.6, 0, k => floorLamp(k, 0, 0, -.8, -.45, 6));
  at(12.0, 7.2, 0, k => { plant(k, 'palm', 0, 0, 0, { h: 2.1, seed: 23, pot: 'black' }); k.solid(-.35, .35, -.35, .35, 1.2); });
  at(17.35, -3.9, 0, k => { plant(k, 'olive', 0, 0, 0, { h: 1.8, seed: 25, pot: 'white' }); k.solid(-.3, .3, -.3, .3, 1); });
  at(16.6, 7.35, PI, k => { // window-side pouf + basket of throws
    k.lathe('walnut', [[.001, 0], [.19, 0], [.25, .34], [.23, .36], [.001, .36]], 0, 0, 0); for (let i = 0; i < 3; i++) k.cyl(i % 2 ? 'knit' : 'fabricCharcoal', .07, .07, .38, -.1 + i * .1, .25, 0, { rx: .25, rz: (i - 1) * .2 }); k.solid(-.26, .26, -.26, .26, .6); });
  at(13.6, 7.5, PI, k => bench(k, 1.7, 'leatherTan'));
  // reading nook in the north end
  at(11.085, -3.15, H, k => { shelves(k, 2.4, 2.5, 30, 'brass', 'woodBlack'); });
  at(16.55, -2.2, -H - .35, k => armchair(k, 'fabricWhite', 'leatherTan'));
  at(16.55, -.4, -H + .35, k => armchair(k, 'fabricWhite', 'fabricBlack'));
  at(15.75, -1.3, 0, k => { rug(k, 2.7, 2.7, .35, 0, 'rugBlack', 'fabricGrey'); k.cyl('marbleWhite', .32, .32, .03, 0, .45, 0, { seg: 32 }); k.cyl('blackMetal', .03, .03, .45, 0, 0, 0).cyl('blackMetal', .2, .2, .012, 0, .017, 0);
    stack(k, -.08, .48, -.05, 2, 131); cup(k, .12, .48, .1); vase(k, 'ceramicBlack', .06, .48, -.14, .8); k.solid(-.32, .32, -.32, .32, .5); });
  at(17.45, -1.3, 0, k => floorLamp(k, 0, 0, -.55, 0, 4));
  // living curtains at the east glass
  at(17.8, 0, -H, k => { // local x = world z
    k.box('blackMetal', 10.4, .09, .2, .75, 3.5, .02);
    for (const [x, s] of [[-4.2, 1], [5.55, 1]]) { curtainSheet(k, 'curtainBlack', .45, x, 0, .04, x); curtainSheet(k, 'curtainSheer', .5, x + (x < 0 ? .5 : -.5), .03, .03, x + 1); }
  });

  // ================================================================== BALCONY  x 11..18, z -8..-4.5
  kit.zone('out:balcony');
  const planter = (k, w, h = .34) => { k.box('charcoalDark', w, h, .36, 0, 0, 0, { r: .015, seg: 1 }); k.box('soil', w - .05, .01, .31, 0, h - .005, 0); k.box('blackMetal', w + .01, .02, .37, 0, h - .03, 0); k.solid(-w / 2, w / 2, -.18, .18, h); };
  const bloom = (x, z, ry, w, kinds, seed) => at(x, z, ry, k => { planter(k, w);
    const n = Math.round(w / .34); for (let i = 0; i < n; i++) { const kind = kinds[i % kinds.length], tall = kind === 'bougainvillea' || kind === 'orchid';
      plant(k, kind, -w / 2 + w / n * (i + .5), .33, (i % 2 ? .04 : -.04), { h: tall ? .62 : .36 + (i % 3) * .05, seed: seed + i, pot: null }); } });
  bloom(12.55, -7.68, 0, 2.2, ['flowers', 'lavender', 'orchid', 'flowers', 'fern'], 100);
  bloom(14.95, -7.68, 0, 2.2, ['bougainvillea', 'flowers', 'lavender', 'flowers'], 120);
  bloom(16.85, -7.68, 0, 1.3, ['orchid', 'flowers', 'lavender'], 140);
  bloom(17.66, -6.25, -H, 2.2, ['flowers', 'fern', 'bougainvillea', 'flowers', 'lavender'], 160);
  for (let i = 0; i < 8; i++) at(11.9 + i * .78, -7.87, 0, k => plant(k, 'trailing', 0, .34, 0, { h: .3, seed: 200 + i, pot: null }));
  // green wall
  at(11.15, -6.3, H, k => { // local x = world -z
    k.box('charcoalDark', 2.9, 2.6, .05, 0, .2, .025);
    for (const y of [.18, 2.8]) k.box('walnut', 3.0, .05, .14, 0, y, .07); for (const x of [-1.47, 1.47]) k.box('walnut', .05, 2.62, .14, x, .2, .07);
    const s = new THREE.Shape(); s.moveTo(0, -.09); s.quadraticCurveTo(.065, -.02, 0, .1); s.quadraticCurveTo(-.065, -.02, 0, -.09);
    const leaf = new THREE.ShapeGeometry(s, 3), petal = new THREE.CircleGeometry(.024, 8), R = rng(5551);
    for (let i = 0; i < 1150; i++) { const x = -1.4 + R() * 2.8, y = .28 + R() * 2.45, patch = Math.sin(x * 3.1 + y * 1.7) + Math.sin(y * 4.3 - x * 2);
      const s2 = .75 + R() * .85;
      k.geo(patch > .5 ? 'leafLight' : patch < -.6 ? 'leafDark' : 'leaf', leaf, x, y, .07 + R() * .1, { rx: (R() - .3) * .9, ry: (R() - .5) * 1.1, rz: PI + (R() - .5) * 2.4, sx: s2, sy: s2 }); }
    for (let i = 0; i < 60; i++) { const x = -1.3 + R() * 2.6, y = .5 + R() * 2.0; if (Math.sin(x * 2.4 - y * 2.1) < .35) continue;
      for (let j = 0; j < 5; j++) k.geo(Math.sin(x * 2) > 0 ? 'petalWhite' : 'petalPink', petal, x + Math.cos(j * 1.26) * .027, y + Math.sin(j * 1.26) * .027, .18 + j * .001);
      k.geo('petalYellow', petal, x, y, .19, { sx: .5, sy: .5 }); }
    k.strip(-1.35, 2.92, .25, 1.35, 2.92, .25, 1.3); k.solid(-1.5, 1.5, 0, .2, 2.8);
  });
  at(12.0, -5.15, 0, k => { k.box('walnut', .6, .04, .35, 0, .42, 0); for (const s of [-1, 1]) k.box('blackMetal', .03, .42, .3, s * .26, 0, 0);
    plant(k, 'orchid', -.12, .46, 0, { h: .5, seed: 33, pot: 'white' }); k.solid(-.3, .3, -.18, .18, .5); });
  // bistro set
  at(16.2, -6.3, 0, k => {
    k.cyl('marbleWhite', .36, .36, .03, 0, .72, 0, { seg: 36 }); k.cyl('blackMetal', .025, .025, .72, 0, 0, 0); k.cyl('blackMetal', .24, .26, .02, 0, 0, 0);
    cup(k, -.16, .75, .02); cup(k, .17, .75, -.04); sprig(k, .02, .75, .08, 141, .5); bowl(k, 'ceramicBlack', 0, .75, -.15, .09);
    k.solid(-.36, .36, -.36, .36, .75);
    for (const s of [-1, 1]) k.at(s * .68, 0, 0, -s * H, c => {
      for (const x of [-1, 1]) for (const z of [-1, 1]) c.rod('blackMetal', .012, x * .21, 0, z * .2, x * .18, .45, z * .17);
      c.cyl('blackMetal', .22, .22, .02, 0, .44, 0, { seg: 28 }); soft(c, 'fabricWhite', .38, .06, .38, 0, .455, 0, { r: .028, seg: 1 });
      c.tube('blackMetal', [[-.18, .45, -.16], [-.2, .72, -.22], [-.13, .87, -.25], [.13, .87, -.25], [.2, .72, -.22], [.18, .45, -.16]], .012, { tseg: 40 });
      for (const x of [-.07, 0, .07]) c.rod('blackMetal', .006, x, .45, -.19, x, .86, -.25);
      c.solid(-.23, .23, -.25, .23, .85);
    });
  });
  for (const [x, z, seed] of [[17.5, -7.45, 301], [11.55, -7.45, 302]]) at(x, z, 0, k => { plant(k, 'bougainvillea', 0, 0, 0, { h: 1.15, seed, pot: 'black' }); k.solid(-.25, .25, -.25, .25, 1); });
  // lanterns
  for (const [x, z, s] of [[11.6, -6.95, 1], [11.62, -4.95, .75], [17.55, -4.95, 1.1], [17.3, -7.3, .7]]) at(x, z, .3, k => {
    k.box('blackMetal', .2 * s, .03, .2 * s, 0, 0, 0);
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('blackMetal', .012, .34 * s, .012, a * .09 * s, .03, b * .09 * s);
    k.box('blackMetal', .22 * s, .025, .22 * s, 0, .03 + .34 * s, 0); k.tube('blackMetal', [[-.06 * s, .39 * s, 0], [0, .47 * s, 0], [.06 * s, .39 * s, 0]], .006, { seg: 6, tseg: 16 });
    candle(k, 0, .03, 0, .14 * s); k.lamp(0, .3 * s, 0, 1.2);
  });
  // string lights
  at(0, 0, 0, k => {
    for (const [a, b] of [[[11.3, 3.3, -7.8], [17.8, 3.2, -4.75]], [[11.3, 3.25, -4.75], [17.8, 3.3, -7.8]]]) {
      const P = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - .55 * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
      k.tube('blackMetal', Array.from({ length: 13 }, (_, i) => P(i / 12)), .005, { seg: 4, tseg: 40 });
      for (let i = 1; i < 16; i++) { const [x, y, z] = P(i / 16); k.cyl('blackMetal', .014, .014, .035, x, y - .037, z, { seg: 8 }); k.ball('glowWarm', .024, x, y - .058, z, { seg: 8 }); if (i % 3 === 1) k.lamp(x, y - .1, z, 1); }
    }
  });
  // watering can + water the flowers
  {
    const can = new THREE.Group(), cm = M.brass, mk = (g, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(g, cm); m.position.set(x, y, z); m.castShadow = true; can.add(m); return m; };
    mk(new THREE.CylinderGeometry(.095, .11, .2, 20), 0, .1, 0);
    const tb = (pts, r) => mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 20, r, 8));
    tb([[0, .05, -.09], [0, .13, -.19], [0, .23, -.29]], .016); tb([[0, .2, .05], [0, .29, .03], [0, .28, .09], [0, .12, .14], [0, .05, .09]], .011);
    const rose = mk(new THREE.CylinderGeometry(.045, .018, .05, 14), 0, .245, -.31); rose.rotation.x = -.85;
    const rest = new THREE.Vector3(12.55, Y, -5.25);
    can.position.set(rest.x, Y + .002, rest.z); can.rotation.y = .7;
    kit.add(can);
    const N = 70, drops = new THREE.InstancedMesh(new THREE.SphereGeometry(.013, 5, 4), M.color('#cdeeff', .1), N); drops.frustumCulled = false; drops.visible = false; kit.add(drops);
    const R = rng(77), seeds = Array.from({ length: N }, () => [R(), R(), R()]), dm = new THREE.Matrix4(), T = 6;
    let time = -1;
    kit.update(dt => {
      if (time < 0) return; time += dt;
      if (time > T) { time = -1; drops.visible = false; can.position.set(rest.x, Y + .002, rest.z); can.rotation.set(0, .7, 0); return; }
      const move = Math.min(1, time / 1, (T - time) / 1), x = 12.3 + Math.min(1, Math.max(0, (time - 1) / 4)) * 4.3;
      can.position.set(rest.x + (x - rest.x) * move, Y + (.9) * move, rest.z + (-7.28 - rest.z) * move);
      can.rotation.set(0, .7 * (1 - move), 0, 'YXZ'); can.rotation.x = -.5 * Math.max(0, move * 2 - 1);
      drops.visible = time > 1 && time < T - 1;
      seeds.forEach(([a, b, c], i) => { const u = (time * 1.6 + a) % 1;
        dm.makeScale(1, 2, 1).setPosition(can.position.x + (b - .5) * .18 * u, Y + 1.06 - u * u * .66, can.position.z - .3 - u * .14 + (c - .5) * .12 * u); drops.setMatrixAt(i, dm); });
      drops.instanceMatrix.needsUpdate = true;
    });
    at(14.5, -6.9, 0, k => k.interact(0, .7, 0, 2.4, 'Water the flowers', () => { if (time < 0) time = 0; }));
  }
  kit.cyl = cyl0; kit.rod = rod0;
}
