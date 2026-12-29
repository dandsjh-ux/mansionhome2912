import { plant } from './plants.js';

// Ground floor furnishing: kitchen, two dining rooms, entrance hall, side hall,
// powder room, pantry/laundry and garage.
export function build(ctx) {
  const { THREE, kit, M } = ctx;
  const PI = Math.PI, CY = 3.6;

  const cab = M.color('#17181a', .34, .1), cabDark = M.color('#08080a', .7), oven = M.color('#0b0d10', .06, .5);
  const bottleA = M.color('#0e2216', .07, .45), bottleB = M.color('#2a0b0e', .07, .45), bottleC = M.color('#8a7a4a', .08, .5);
  const amber = M.color('#8a4a16', .08, .35), liquid = M.color('#5a1220', .1, .2);
  const lemon = M.color('#c9ad3a', .55), apple = M.color('#5f7d32', .4), plum = M.color('#5b2033', .35), bread = M.color('#a8743f', .85);
  const oakWarm = M.color('#9c744f', .5), jute = M.color('#b7a283', .95), terracotta = M.color('#8a6a55', .85);
  const paint = M.color('#9ea4aa', .2, .85), candle = M.color('#efe6d2', .7);

  const crystal = new THREE.MeshStandardMaterial({ color: '#c3d6de', roughness: .04, metalness: .55, transparent: true, opacity: .42, depthWrite: false });
  crystal.name = 'crystal';

  // ---------------------------------------------------------------- pictures
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const art = (w, h, kind) => M.picture(w, h, (c, W, H) => {
    const g = c.createLinearGradient(0, 0, W * .4, H);
    if (kind === 0) { g.addColorStop(0, '#f1eee8'); g.addColorStop(1, '#d9d4ca'); }
    else if (kind === 1) { g.addColorStop(0, '#101113'); g.addColorStop(1, '#2b2c2f'); }
    else { g.addColorStop(0, '#d8d8d6'); g.addColorStop(.55, '#8d8f90'); g.addColorStop(.56, '#2a2c2e'); g.addColorStop(1, '#0d0e0f'); }
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (kind === 2) { // misty layered ridges, photographic
      for (let l = 0; l < 5; l++) { c.fillStyle = `rgba(${30 + (4 - l) * 30},${32 + (4 - l) * 30},${36 + (4 - l) * 30},.85)`; c.beginPath(); c.moveTo(0, H);
        for (let x = 0; x <= W; x += W / 40) c.lineTo(x, H * (.45 + l * .11) + Math.sin(x * .013 * (l + 1) + l * 2) * H * .05 + rnd() * H * .012);
        c.lineTo(W, H); c.fill(); }
      return; }
    const ink = kind === 0 ? '#111214' : '#ebe7de';
    c.strokeStyle = ink; c.lineCap = 'round';
    for (let i = 0; i < 5; i++) { c.lineWidth = W * (.012 + rnd() * .07); c.globalAlpha = .55 + rnd() * .45; c.beginPath();
      c.moveTo(W * (.12 + rnd() * .3), H * (.15 + rnd() * .7));
      c.bezierCurveTo(W * rnd(), H * rnd(), W * rnd(), H * rnd(), W * (.55 + rnd() * .33), H * (.15 + rnd() * .7)); c.stroke(); }
    c.globalAlpha = 1; c.fillStyle = '#b08d4f'; c.beginPath(); c.arc(W * .68, H * .3, W * .07, 0, 7); c.fill();
    c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(W * .1, H * .82); c.lineTo(W * .9, H * .78); c.stroke();
  }, { rough: .75 });
  const artA = art(512, 640, 0), artB = art(512, 640, 1), artC = art(640, 512, 2), artD = art(512, 512, 0);

  // framed picture, facing local +Z, centre at x,y,z
  const frame = (k, mat, w, h, x, y, z, ry = 0, fm = 'blackMetal') => k.at(x, y, z, ry, k => {
    k.box(fm, w + .06, h + .06, .035, 0, -(h + .06) / 2, .018);
    k.box('paper', w + .005, h + .005, .006, 0, -(h + .005) / 2, .037);
    k.plane(mat, w - .1, h - .1, 0, 0, .044);
  });

  // ---------------------------------------------------------------- small things
  const books = (k, x, y, z, n = 3, ry = 0) => k.at(x, y, z, ry, k => {
    let h = 0; for (let i = 0; i < n; i++) { const t = .028 + (i % 2) * .012, w = .28 - i * .025;
      k.box(['lacquerBlack', 'paper', 'fabricGrey', 'linen'][(i + n) % 4], w, t, w * .72, (i % 2) * .012, h, 0);
      k.box('paper', w - .012, t - .008, .004, (i % 2) * .012, h + .004, w * .36 + .001); h += t + .001; }
  });
  const vase = (k, x, y, z, s = 1, mat = 'ceramicBlack') => k.lathe(mat, [[0, 0], [.05, 0], [.085, .05], [.09, .11], [.06, .19], [.028, .25], [.038, .29], [.03, .29]].map(p => [p[0] * s, p[1] * s]), x, y, z, { seg: 20 });
  const bowlFruit = (k, x, y, z, s = 1) => {
    k.lathe('ceramicBlack', [[0, 0], [.09, 0], [.17, .04], [.215, .095], [.2, .095], [.16, .05], [.08, .02], [0, .02]].map(p => [p[0] * s, p[1] * s]), x, y, z, { seg: 28 });
    [[-.07, .06, .03, lemon], [.06, .062, .06, apple], [.04, .06, -.07, lemon], [-.05, .058, -.06, apple], [0, .115, 0, plum], [.11, .075, -.01, plum], [-.11, .075, -.01, apple]]
      .forEach(([a, b, c, m]) => k.ball(m, .046 * s, x + a * s, y + b * s, z + c * s, { seg: 12 }));
  };
  const wineGlass = (k, x, y, z, s = 1) => k.lathe(crystal, [[0, 0], [.034, .002], [.006, .012], [.005, .085], [.03, .11], [.04, .14], [.033, .185]].map(p => [p[0] * s, p[1] * s]), x, y, z, { seg: 8 });
  const tumbler = (k, x, y, z, mat = crystal) => k.lathe(mat, [[0, 0], [.03, 0], [.037, .1]], x, y, z, { seg: 10 });
  const bottle = (k, x, y, z, mat = bottleA, o = {}) => {
    k.lathe(mat, [[0, 0], [.038, .004], [.038, .19], [.013, .24], [.012, .3]], x, y, z, { seg: 7 });
    k.cyl('brass', .0145, .0145, .035, x, y + .29, z, { seg: 6 });
  };
  const decanter = (k, x, y, z) => {
    k.lathe(amber, [[0, .004], [.075, .006], [.085, .05], [.06, .1]], x, y, z, { seg: 16 });
    k.lathe('glass', [[0, 0], [.08, 0], [.092, .05], [.065, .11], [.022, .16], [.02, .22], [.03, .24]], x, y, z, { seg: 16 });
    k.ball('glassFrost', .03, x, y + .262, z, { seg: 10 });
  };
  const candleStick = (k, x, y, z, h) => {
    k.cyl('brass', .045, .038, .012, x, y, z, { seg: 16 });
    k.cyl('brass', .008, .008, h, x, y + .012, z, { seg: 8 });
    k.cyl('brass', .022, .026, .016, x, y + h, z, { seg: 12 });
    k.cyl(candle, .013, .012, .2, x, y + h + .016, z, { seg: 10 });
    k.ball('glowWarm', .009, x, y + h + .232, z, { seg: 6, sy: 1.9 });
  };
  const flowers = (k, x, y, z, r = .12, mat = 'petalWhite', n = 14) => {
    for (let i = 0; i < n; i++) { const a = i * 2.4, q = Math.sqrt((i + .5) / n) * r;
      const px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, py = y + (1 - (q / r) ** 2) * r * .65 + (i % 3) * .012;
      k.ball(mat, .032, px, py, pz, { seg: 6, sy: .7 });
      if (i % 2) k.ball(i % 4 === 1 ? 'leafDark' : 'leaf', .045, px + .025, py - .045, pz, { seg: 6, sy: .25, ry: a }); }
  };

  // flat extrusion of an arc: curved panels (chair backs). centred on -Z, y = bottom
  const arc = (k, mat, R, t, h, a, x, y, z, o = {}) => {
    const pts = [], n = 8;
    for (let i = 0; i <= n; i++) { const p = -a + 2 * a * i / n; pts.push([Math.sin(p) * (R + t), -Math.cos(p) * (R + t)]); }
    for (let i = n; i >= 0; i--) { const p = -a + 2 * a * i / n; pts.push([Math.sin(p) * R, -Math.cos(p) * R]); }
    k.extrude(mat, pts, h, x, y, z, { flat: true, bevel: Math.min(.014, t * .4), ...o });
  };
  const roundRect = (w, d, r) => { const s = new THREE.Shape(), a = w / 2, b = d / 2;
    s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b);
    s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); return s; };
  const slab = (k, mat, w, d, r, th, x, y, z, bevel = .012) => k.extrude(mat, roundRect(w, d, r), th, x, y, z, { flat: true, bevel, seg: 3 });

  // tapered legs splayed outwards
  const legs = (k, mat, w, d, h, r = .017, splay = .035, r1 = .011) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.rod(mat, r1, sx * (w / 2 + splay), 0, sz * (d / 2 + splay), sx * w / 2, h, sz * d / 2, { r1: r, seg: 8 });
  };

  // family dining: upholstered shell chair, faces +Z
  const shellChair = k => {
    legs(k, 'woodBlack', .36, .34, .42, .022, .045, .012);
    slab(k, 'woodBlack', .46, .44, .12, .035, 0, .405, 0);
    slab(k, 'knit', .49, .47, .15, .065, 0, .435, .005, .028);
    arc(k, 'knit', .235, .048, .27, 1.3, 0, .6, .02);
    arc(k, 'woodBlack', .2835, .008, .2, 1.22, 0, .63, .02);
    for (const s of [-1, 1]) k.rod('knit', .022, s * .22, .47, -.09, s * .235, .63, -.075);
  };
  // formal dining: tall curved velvet chair with brass legs
  const grandChair = k => {
    legs(k, 'brass', .4, .4, .4, .018, .028, .009);
    slab(k, 'velvetBlack', .52, .5, .09, .1, 0, .385, .01, .032);
    k.tube('brass', [[-.24, .39, .25], [0, .39, .262], [.24, .39, .25]], .007, { tseg: 10, seg: 6 });
    arc(k, 'velvetBlack', .27, .065, .58, .98, 0, .47, .045);
    arc(k, 'velvetBlack', .275, .05, .03, .8, 0, 1.045, .045);
    arc(k, 'brass', .337, .005, .016, .96, 0, .55, .045);
  };
  // counter stool, seat .65, faces +Z
  const stool = k => {
    legs(k, 'blackMetal', .3, .3, .62, .016, .055, .013);
    k.tube('brass', [[-.19, .22, -.19], [.19, .22, -.19], [.19, .22, .19], [-.19, .22, .19]], .011, { closed: true, tension: 0, tseg: 32, seg: 6 });
    slab(k, 'leatherBlack', .42, .4, .13, .075, 0, .61, 0, .03);
    arc(k, 'leatherBlack', .2, .045, .2, 1.05, 0, .76, .02);
    for (const s of [-1, 1]) k.rod('blackMetal', .012, s * .15, .66, -.14, s * .15, .8, -.17);
  };

  // place setting at table height y, guest sits at -Z looking +Z
  const setting = (k, y, full) => {
    if (full) slab(k, 'linen', .46, .34, .02, .004, 0, y, .005, 0);
    const py = y + (full ? .005 : .001);
    k.lathe('ceramic', [[0, 0], [.1, 0], [.155, .012], [.158, .017], [.098, .008], [0, .008]], 0, py, 0, { seg: 18 });
    k.lathe(full ? 'ceramicBlack' : 'ceramic', [[0, 0], [.07, 0], [.11, .022], [.1, .022], [.065, .008], [0, .008]], 0, py + .011, 0, { seg: 16 });
    if (full) { k.box('linen', .09, .022, .16, 0, py + .025, 0, { r: .01, seg: 1 }); k.box('brass', .095, .028, .024, 0, py + .022, 0, { r: .01, seg: 1 }); }
    for (const [x, L] of [[.2, .22], [.225, .19], [-.2, .2]]) { k.box(full ? 'brass' : 'steel', .009, .005, L * .6, x, py, -.04); k.box(full ? 'brass' : 'steel', x > .21 ? .026 : .016, .004, L * .4, x, py, .07, { r: .002, seg: 1 }); }
    wineGlass(k, .15, y, .2, 1.05);
    if (full) { wineGlass(k, .235, y, .15, .85); tumbler(k, .07, y, .235); }
  };

  const curtain = (k, x, z, len, ry, mat = 'curtainSheer', h = 3.42) => k.at(x, 0, z, ry, k => {
    const n = Math.round(len * 40), pts = [], wave = t => Math.sin(t * len / .17 * 2 * PI) * .06 + Math.sin(t * 9) * .012;
    for (let i = 0; i <= n; i++) pts.push([(i / n - .5) * len, wave(i / n)]);
    for (let i = n; i >= 0; i--) pts.push([(i / n - .5) * len, wave(i / n) + .008]);
    k.extrude(mat, pts, h, 0, .03, 0, { flat: true });
    k.box('blackMetal', len + .1, .05, .12, 0, 3.53, 0);
    k.solid(-len / 2, len / 2, -.1, .1, 2);
  });

  const lights = (xs, zs, I = 7.5) => { for (const x of xs) for (const z of zs) kit.downlight(x, CY, z, I); };

  // moving / toggled meshes
  const toggled = (geos, mat) => { const g = new THREE.Group(); for (const [geo, x, y, z, rx] of geos) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (rx) m.rotation.x = rx; m.matrixAutoUpdate = true; g.add(m); } g.visible = false; return g; };

  // =============================================================== KITCHEN
  kit.zone('kitchen');
  const BZ = -.075, FZ = -.73;                     // back wall face, cabinet front

  // cabinet front panel facing -Z (the south run). y = bottom
  const door = (x0, x1, y0, y1, z = FZ, mat = cab) => kit.box(mat, x1 - x0 - .006, y1 - y0 - .006, .022, (x0 + x1) / 2, y0 + .003, z - .011, { r: .003, seg: 1 });
  const doors = (x0, x1, n, y0, y1, z, mat) => { const w = (x1 - x0) / n; for (let i = 0; i < n; i++) door(x0 + i * w, x0 + (i + 1) * w, y0, y1, z, mat); };
  const carcass = (x0, x1, y0, y1, depth = BZ - FZ) => kit.box(cabDark, x1 - x0, y1 - y0, depth, (x0 + x1) / 2, y0, BZ - depth / 2);
  // top cupboards right across, to the ceiling
  carcass(-17.8, -8.6, 2.5, 3.56); doors(-17.8, -8.6, 12, 2.5, 3.56);
  kit.box('blackMetal', 9.2, .04, BZ - FZ, -13.2, 3.56, (BZ + FZ) / 2);
  // left tall larder
  kit.box('blackMetal', 1.2, .09, .55, -17.2, 0, -.35);
  carcass(-17.8, -16.6, .09, 2.5); doors(-17.8, -16.6, 2, .09, 2.5);
  // niche run -16.6 .. -12.6 : base drawers, marble counter and lit splashback
  const baseRun = (x0, x1, n) => {
    kit.box('blackMetal', x1 - x0, .09, .55, (x0 + x1) / 2, 0, -.35); carcass(x0, x1, .09, .86);
    const w = (x1 - x0) / n; for (let i = 0; i < n; i++) { const a = x0 + i * w; door(a, a + w, .09, .47); door(a, a + w, .475, .845); kit.box('brass', w - .02, .008, .006, a + w / 2, .848, FZ - .008); }
  };
  const RX = -14.6;                                // range centre
  baseRun(-16.6, RX - .7, 2); baseRun(RX + .7, -12.6, 2);
  for (const [a, b] of [[-16.6, RX - .7], [RX + .7, -12.6]]) kit.box('marbleWhite', b - a, .04, .68, (a + b) / 2, .86, -.415, { r: .006, seg: 1 });
  kit.box('marbleWhite', 4, 1.6, .03, -14.6, .9, BZ - .016);
  // veined splashback detail: slim marble ledge and light under the top cupboards
  kit.box('marbleWhite', 1.25, .03, .14, -15.95, 1.42, BZ - .1);
  kit.box('marbleWhite', 1.25, .03, .14, -13.25, 1.42, BZ - .1);
  kit.strip(-16.5, 2.485, -.55, -15.4, 2.485, -.55, 1.6); kit.strip(-13.8, 2.485, -.55, -12.7, 2.485, -.55, 1.6);
  kit.box(cab, .05, 1.64, .62, -16.575, .86, -.39); kit.box(cab, .05, 1.64, .62, -12.625, .86, -.39);
  // things in the niche
  [[-16.2, 1.45, 'oil'], [-16.05, 1.45], [-15.9, 1.45]].forEach(([x, y], i) => bottle(kit, x, y, -.18, [bottleC, bottleA, amber][i]));
  vase(kit, -15.55, 1.45, -.18, .65, 'ceramic');
  for (let i = 0; i < 3; i++) { kit.cyl('glass', .055, .055, .17, -13.65 + i * .15, 1.45, -.18, { seg: 14 }); kit.cyl([jute, bread, cabDark][i], .048, .048, .11, -13.65 + i * .15, 1.455, -.18, { seg: 12 }); kit.cyl('woodBlack', .058, .058, .022, -13.65 + i * .15, 1.62, -.18, { seg: 14 }); }
  books(kit, -13.0, 1.45, -.17, 3);
  kit.box(oakWarm, .34, .46, .025, -16.05, .905, -.135, { r: .012, seg: 1, rx: .09 }); kit.box('woodBlack', .26, .36, .022, -15.8, .905, -.165, { r: .012, seg: 1, rx: .09 });
  // utensil crock
  kit.cyl('ceramic', .065, .07, .16, -15.55, .9, -.25, { seg: 18 });
  for (let i = 0; i < 5; i++) { const dx = (i - 2) * .028; kit.rod(oakWarm, .007, -15.55 + dx * .4, 1.02, -.25, -15.55 + dx * 2, 1.3 + (i % 2) * .03, -.25 + (i % 3 - 1) * .03); kit.ball(i % 2 ? oakWarm : 'steel', .024, -15.55 + dx * 2, 1.31 + (i % 2) * .03, -.25 + (i % 3 - 1) * .03, { seg: 8, sz: .35, sy: 1.5 }); }
  // herbs and knife block
  for (const x of [-12.95, -13.18]) plant(kit, 'bush', x, .9, -.3, { h: .28, pot: 'white' });
  kit.box(oakWarm, .12, .22, .14, -13.55, .9, -.28, { r: .015, seg: 1, rx: .2 });
  for (let i = 0; i < 4; i++) kit.box('lacquerBlack', .016, .09, .025, -13.59 + i * .028, 1.11, -.265 + (i % 2) * .025, { r: .004, seg: 1, rx: .2 });
  kit.solid(-17.85, -16.6, FZ - .03, 0, 3.6); kit.solid(-16.6, -12.6, FZ - .03, 0, .95);

  // ---- stove no. 1: professional six-burner gas range
  kit.at(RX, 0, -.075, PI, k => {                  // local +Z faces the room
    const d = .7;
    for (const sx of [-1, 1]) for (const z of [.08, d - .08]) k.cyl('steel', .03, .03, .1, sx * .62, 0, z, { seg: 10 });
    k.box('steel', 1.38, .74, d - .02, 0, .1, (d - .02) / 2, { r: .012, seg: 1 });
    for (const [x, w] of [[-.3, .74], [.385, .55]]) {
      k.box('steel', w, .48, .025, x, .14, d, { r: .008, seg: 1 });
      k.box(oven, w - .12, .26, .008, x, .24, d + .015);
      k.rod('chrome', .016, x - w / 2 + .06, .56, d + .06, x + w / 2 - .06, .56, d + .06);
      for (const s of [-1, 1]) k.rod('brass', .012, x + s * (w / 2 - .09), .56, d + .005, x + s * (w / 2 - .09), .56, d + .06);
    }
    k.box('steel', 1.4, .15, .05, 0, .68, d + .005, { r: .015, seg: 1 });
    for (let i = 0; i < 8; i++) { const x = -.56 + i * .16; k.cyl('brass', .036, .036, .012, x, .743, d + .036, { rx: PI / 2, seg: 16 }); k.cyl('blackMetal', .026, .024, .035, x, .737, d + .055, { rx: PI / 2, seg: 14 }); k.box('chrome', .006, .022, .004, x, .766, d + .074); }
    k.box('steel', 1.4, .05, d + .02, 0, .84, d / 2 + .01, { r: .008, seg: 1 });
    k.box('blackMetal', 1.32, .012, d - .1, 0, .889, d / 2 + .01);
    k.box('steel', 1.4, .1, .035, 0, .89, .025, { r: .008, seg: 1 });
    for (const x of [-.43, 0, .43]) for (const z of [.22, .52]) {
      k.cyl('steel', .075, .07, .012, x, .898, z, { seg: 18 }); k.cyl('blackMetal', .05, .045, .022, x, .908, z, { seg: 18 });
      for (let a = 0; a < 4; a++) { const an = a * PI / 2 + PI / 4; k.box('plasticBlack', .11, .016, .018, x + Math.cos(an) * .095, .93, z - Math.sin(an) * .095, { ry: an }); }
    }
    for (const x of [-.43, 0, .43]) {
      for (const z of [.085, .37, .655]) k.box('plasticBlack', .41, .018, .016, x, .928, z);
      for (const s of [-1, 1]) { k.box('plasticBlack', .016, .018, .586, x + s * .2, .928, .37); for (const z of [.09, .65]) k.box('plasticBlack', .02, .03, .02, x + s * .2, .9, z); }
    }
    // cast pot and copper pan on the burners
    k.lathe('lacquerBlack', [[0, 0], [.11, 0], [.125, .02], [.13, .12], [0, .125]], -.43, .946, .22, { seg: 24 });
    k.lathe('lacquerBlack', [[0, .03], [.06, .026], [.132, 0]], -.43, 1.07, .22, { seg: 24 }); k.ball('brass', .022, -.43, 1.11, .22, { seg: 10 });
    k.lathe('brass', [[0, 0], [.11, 0], [.14, .05], [.13, .05], [.104, .01], [0, .01]], .43, .946, .52, { seg: 24 }); k.rod('blackMetal', .012, .55, .985, .55, .78, 1.0, .66);
    // sculptural extractor hood
    const prof = new THREE.Shape(); prof.moveTo(0, 0); prof.lineTo(-.62, 0); prof.lineTo(-.62, .1); prof.bezierCurveTo(-.3, .2, -.28, .45, -.27, .86); prof.lineTo(0, .86); prof.lineTo(0, 0);
    k.extrude('lacquerBlack', prof, 1.56, 0, 1.74, 0, { ry: PI / 2, bevel: .01, seg: 20 });
    k.box('brass', 1.6, .035, .012, 0, 1.775, .622); for (const s of [-1, 1]) k.box('brass', .012, .035, .62, s * .787, 1.775, .31);
    for (const x of [-.45, 0, .45]) { k.cyl('glowWarm', .03, .03, .006, x, 1.734, .42, { seg: 12 }); }
    k.lamp(-.35, 1.6, .45, 2); k.lamp(.35, 1.6, .45, 2);
    k.solid(-.7, .7, 0, d + .06, 1);
  });
  // blue flames
  const flameGeos = [];
  const ring = new THREE.TorusGeometry(.056, .006, 6, 24), tongue = new THREE.ConeGeometry(.008, .028, 5);
  for (const x of [-.43, 0, .43]) for (const z of [.22, .52]) {
    const wx = RX - x, wz = -.075 - z;
    flameGeos.push([ring, wx, .925, wz, PI / 2]);
    for (let i = 0; i < 12; i++) flameGeos.push([tongue, wx + Math.cos(i / 12 * 2 * PI) * .064, .938, wz + Math.sin(i / 12 * 2 * PI) * .064]);
  }
  const flames = toggled(flameGeos, M.glowBlue); kit.add(flames);
  kit.interact(RX, 1.1, -.8, 1.2, () => flames.visible ? 'Turn off the gas stove' : 'Light the gas stove', () => { flames.visible = !flames.visible; });
  kit.update((dt, t) => { if (flames.visible) for (let i = 0; i < flames.children.length; i += 13) for (let j = 1; j < 13; j++) flames.children[i + j].scale.y = .85 + Math.sin(t * 23 + i + j * 2.1) * .2; });

  // ---- wall ovens, coffee station, double fridge
  kit.box('blackMetal', 4, .09, .55, -10.6, 0, -.35);
  carcass(-12.6, -11.4, .09, 2.5);
  door(-12.6, -11.4, .09, .42); door(-12.6, -11.4, 1.95, 2.5);
  for (const [y, h] of [[.43, .58], [1.02, .58], [1.61, .33]]) {
    kit.box('blackMetal', 1.18, h - .01, .02, -12, y, FZ - .01);
    kit.box(oven, 1.02, h - .15, .008, -12, y + .04, FZ - .024);
    kit.rod('chrome', .012, -12.45, y + h - .07, FZ - .055, -11.55, y + h - .07, FZ - .055);
    for (const x of [-12.4, -11.6]) kit.rod('chrome', .008, x, y + h - .07, FZ - .02, x, y + h - .07, FZ - .055);
    kit.box('glowSoft', .09, .012, .003, -12, y + h - .035, FZ - .023);
  }
  // coffee niche -11.4 .. -10.4
  carcass(-11.4, -10.4, .09, .9); door(-11.4, -10.9, .09, .9); door(-10.9, -10.4, .09, .9);
  carcass(-11.4, -10.4, 1.75, 2.5); door(-11.4, -10.9, 1.75, 2.5); door(-10.9, -10.4, 1.75, 2.5);
  kit.box('marbleWhite', 1, .035, .66, -10.9, .9, -.4); kit.box('marbleWhite', 1, .82, .02, -10.9, .93, BZ - .012);
  for (const x of [-11.385, -10.415]) kit.box(cab, .03, .85, .66, x, .9, -.4);
  kit.strip(-11.3, 1.73, -.55, -10.5, 1.73, -.55, 1);
  kit.box('steel', .42, .36, .34, -11.02, .935, -.34, { r: .025, seg: 1 }); kit.box('blackMetal', .34, .13, .04, -11.02, 1.14, -.52, { r: .008, seg: 1 });
  kit.box('blackMetal', .36, .025, .16, -11.02, .945, -.56); kit.cyl('chrome', .022, .022, .06, -11.02, 1.08, -.54, { seg: 12 });
  kit.lathe('ceramic', [[0, 0], [.025, 0], [.035, .06], [.03, .06]], -11.02, .972, -.56, { seg: 14 });
  for (let i = 0; i < 3; i++) kit.lathe('ceramicBlack', [[0, 0], [.028, 0], [.04, .075], [.035, .075]], -10.66 + (i % 2) * .09, .937, -.3 - i * .09, { seg: 14 });
  // integrated double fridge
  carcass(-10.4, -8.6, .09, 2.5);
  door(-10.4, -9.5, .09, 2.5, FZ); door(-9.5, -8.6, .09, 2.5, FZ);
  for (const x of [-9.54, -9.46]) kit.box('brass', .014, 1.3, .03, x, .75, FZ - .045, { r: .006, seg: 1 });
  kit.box('blackMetal', .2, .3, .006, -10.0, 1.15, FZ - .025); kit.box('glowSoft', .09, .012, .004, -10.0, 1.38, FZ - .03);
  kit.box(cab, .04, 3.56, .66, -8.58, 0, -.4);
  kit.solid(-12.6, -8.56, FZ - .05, 0, 3.6);

  // ---- west counter with sink (solid part of the west wall, faces +X)
  const WX = -17.85;
  // counter frame with a real basin cut-out. centre hole (cx,cz), size (hw,hd)
  const topWithSink = (x0, x1, z0, z1, y, th, cx, cz, hw, hd, basin = 'steel') => {
    const P = (a, b, c, d) => kit.box('marbleWhite', b - a, th, d - c, (a + b) / 2, y, (c + d) / 2);
    P(x0, cx - hw / 2, z0, z1); P(cx + hw / 2, x1, z0, z1); P(cx - hw / 2, cx + hw / 2, z0, cz - hd / 2); P(cx - hw / 2, cx + hw / 2, cz + hd / 2, z1);
    kit.box(basin, hw, .012, hd, cx, y - .19, cz);
    for (const s of [-1, 1]) { kit.box(basin, .012, .19, hd, cx + s * (hw / 2 + .006), y - .19, cz); kit.box(basin, hw + .024, .19, .012, cx, y - .19, cz + s * (hd / 2 + .006)); }
    kit.cyl('chrome', .03, .03, .004, cx, y - .178, cz, { seg: 14 });
  };
  // hollow cabinet (so the basin shows): back, front and ends only
  kit.box('blackMetal', .55, .09, 4.05, WX + .3, 0, -2.775);
  kit.box(cabDark, .58, .55, 4.07, WX + .31, .09, -2.765);
  for (const z of [-4.78, -.74]) kit.box(cab, .65, .77, .03, WX + .325, .09, z);
  kit.box(cabDark, .03, .22, 4.07, WX + .59, .64, -2.765);
  for (let i = 0; i < 6; i++) { const z = -4.8 + i * .678; kit.box(cab, .022, .75, .67, WX + .625, .093, z + .339, { r: .003, seg: 1 }); }
  kit.box('brass', .006, .008, 4.05, WX + .64, .848, -2.775);
  topWithSink(WX, WX + .67, -4.82, -.73, .86, .04, WX + .34, -2.8, .42, .7);
  kit.box('marbleWhite', .025, .58, 4.09, WX + .013, .9, -2.775);
  const tap = (k, x, y, z, ry) => k.at(x, y, z, ry, k => {       // spout reaches +Z
    k.cyl('blackMetal', .032, .028, .05, 0, 0, 0, { seg: 14 });
    k.tube('blackMetal', [[0, .04, 0], [0, .3, 0], [0, .38, .05], [0, .39, .13], [0, .34, .2], [0, .28, .2]], .016, { seg: 10, tseg: 28 });
    k.rod('blackMetal', .008, .025, .07, 0, .1, .12, 0);
  });
  tap(kit, WX + .08, .9, -2.8, PI / 2);
  // open shelves with glassware
  for (const y of [1.58, 2.02]) {
    kit.box('woodBlack', .3, .045, 3.7, WX + .15, y, -2.75, { r: .006, seg: 1 });
    kit.box('glowWarm', .012, .006, 3.6, WX + .06, y - .006, -2.75);
    for (const z of [-4.1, -2.75, -1.4]) kit.lamp(WX + .28, y - .1, z, .7);
  }
  for (let i = 0; i < 9; i++) { tumbler(kit, WX + .18, 1.625, -4.45 + i * .1); if (i < 6) wineGlass(kit, WX + .17, 1.625, -3.2 + i * .1); }
  for (let i = 0; i < 3; i++) { const z = -2.2 + i * .34; for (let j = 0; j < 5 - i; j++) kit.lathe(i % 2 ? 'ceramicBlack' : 'ceramic', [[0, 0], [.07, 0], [.13, .018], [.12, .018], [0, .008]], WX + .16, 1.625 + j * .016, z, { seg: 20 }); }
  vase(kit, WX + .16, 1.625, -1.1, .9, 'ceramic');
  books(kit, WX + .15, 2.065, -4.3, 3, PI / 2);
  for (let i = 0; i < 7; i++) kit.box(['lacquerBlack', 'linen', 'fabricGrey', 'paper'][i % 4], .19, .22 + (i % 3) * .02, .034 + (i % 2) * .012, WX + .14, 2.065, -3.95 + i * .05, { r: .004, seg: 1 });
  vase(kit, WX + .16, 2.065, -2.9, 1.1); for (let i = 0; i < 3; i++) kit.lathe('ceramic', [[0, 0], [.06, 0], [.1, .08], [.09, .08]], WX + .16, 2.065, -2.3 + i * .24, { seg: 18 });
  plant(kit, 'trailing', WX + .16, 2.065, -1.3, { h: .36, pot: 'black' });
  // counter: kettle, toaster, boards, soap, herbs
  kit.lathe('lacquerBlack', [[0, 0], [.085, 0], [.095, .03], [.07, .17], [.03, .21], [0, .215]], WX + .3, .9, -4.3, { seg: 22 });
  kit.tube('brass', [[WX + .3, 1.08, -4.38], [WX + .3, 1.17, -4.34], [WX + .3, 1.17, -4.25], [WX + .3, 1.08, -4.21]], .01, { seg: 8 });
  kit.rod('lacquerBlack', .014, WX + .36, 1.0, -4.3, WX + .45, 1.09, -4.3);
  kit.box('steel', .18, .19, .3, WX + .28, .9, -3.75, { r: .05 }); kit.box('blackMetal', .035, .006, .22, WX + .25, 1.09, -3.75); kit.box('blackMetal', .035, .006, .22, WX + .32, 1.09, -3.75);
  for (const [z, m] of [[-1.5, 'woodBlack'], [-1.28, oakWarm]]) kit.box(m, .025, .34, .26, WX + .07, .903, z, { r: .012, seg: 1, rz: .09 });
  for (const z of [-2.28, -2.18]) { kit.cyl('ceramicBlack', .034, .034, .15, WX + .12, .9, z, { seg: 14 }); kit.cyl('brass', .008, .008, .05, WX + .12, 1.05, z, { seg: 8 }); }
  plant(kit, 'bush', WX + .26, .9, -1.95, { h: .3, pot: 'white' });
  kit.solid(WX, WX + .68, -4.82, -.73, .95);

  // ---- marble waterfall island
  const IX = -13, IZ = -4, IW = 4.6, ID = 1.4;
  const ix0 = IX - IW / 2, ix1 = IX + IW / 2, iz0 = IZ - ID / 2, iz1 = IZ + ID / 2;
  const SX = -11.85, SZ = -3.72;
  topWithSink(ix0, ix1, iz0, iz1, .84, .06, SX, SZ, .55, .38);
  for (const x of [ix0 + .03, ix1 - .03]) kit.box('marbleWhite', .06, .84, ID, x, 0, IZ);
  // cabinet: knee space on the north side
  const cz0 = iz0 + .45, cz1 = iz1 - .04, cw = IW - .12;
  kit.box('blackMetal', cw, .08, cz1 - cz0 - .12, IX, 0, (cz0 + cz1) / 2);
  kit.box(cabDark, cw, .55, cz1 - cz0 - .03, IX, .08, (cz0 + cz1) / 2 - .012);
  kit.box(cabDark, cw, .21, .03, IX, .63, cz1 - .04); kit.box(cabDark, cw, .21, .03, IX, .63, cz0 + .015);
  for (let i = 0; i < 6; i++) { const w = cw / 6, x = ix0 + .06 + i * w + w / 2;
    for (const [y, h] of [[.085, .45], [.54, .28]]) kit.box(cab, w - .006, h, .022, x, y, cz1 - .012, { r: .003, seg: 1 }); }
  for (let i = 0; i < 48; i++) kit.cyl('woodBlack', .022, .022, .76, ix0 + .1 + i * (cw - .08) / 47, .08, cz0 - .004, { seg: 8 });
  kit.box('brass', cw, .008, .006, IX, .828, cz1);
  kit.box('glowWarm', cw - .1, .012, .012, IX, .825, cz0 - .03); kit.lamp(-14, .5, cz0 - .2, 1.2); kit.lamp(-12, .5, cz0 - .2, 1.2);
  // stove no. 2: flush induction with glowing rings, downdraft slot
  const induction = M.picture(512, 300, (c, W, H) => {
    c.fillStyle = '#030304'; c.fillRect(0, 0, W, H);
    const ringAt = (x, y, r, a) => { c.strokeStyle = `rgba(255,86,32,${a})`; c.lineWidth = 3; c.shadowColor = '#ff5a20'; c.shadowBlur = 12; for (const q of [r, r * .62]) { c.beginPath(); c.arc(x, y, q, 0, 7); c.stroke(); } c.shadowBlur = 0; };
    ringAt(120, 140, 92, .95); ringAt(392, 96, 68, .75); ringAt(392, 214, 56, .55);
    c.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 7; i++) c.fillRect(190 + i * 22, 276, 10, 3);
  }, { glow: .9 });
  const HX = -14.25, HZ = -3.78;
  kit.box('lacquerBlack', .96, .008, .57, HX, .898, HZ);
  kit.plane(induction, .92, .54, HX, .9075, HZ, { rx: -PI / 2 });
  kit.box('blackMetal', .12, .012, .5, HX + .62, .9, HZ, { r: .004, seg: 1 }); for (let i = 0; i < 9; i++) kit.box(cabDark, .09, .004, .02, HX + .62, .912, HZ - .2 + i * .05);
  kit.lathe('lacquerWhite', [[0, 0], [.1, 0], [.115, .09], [.105, .09], [.095, .012], [0, .012]], HX - .24, .908, HZ, { seg: 24 }); kit.rod('blackMetal', .011, HX - .34, .975, HZ, HX - .55, .985, HZ + .05);
  tap(kit, SX, .9, SZ - .26, 0);
  const water = toggled([[new THREE.CylinderGeometry(.008, .012, .47, 8), SX, .945, SZ - .06]], M.water);
  kit.add(water);
  const splash = new THREE.Mesh(new THREE.TorusGeometry(.04, .005, 6, 20), M.water); splash.rotation.x = PI / 2; splash.position.set(SX, .716, SZ - .06); water.add(splash);
  kit.interact(SX, 1.1, SZ, 1.3, () => water.visible ? 'Turn off the tap' : 'Run the tap', () => { water.visible = !water.visible; });
  kit.update((dt, t) => { if (water.visible) { water.children[0].scale.x = water.children[0].scale.z = 1 + Math.sin(t * 31) * .12; splash.scale.setScalar(.6 + (t * 2.4) % 1); } });
  // styling on the island
  bowlFruit(kit, -13.05, .9, -4.1, 1.15);
  slab(kit, oakWarm, .5, .3, .04, .025, -13.6, .9, -3.6, .008);
  kit.ball(bread, .09, -13.66, .975, -3.6, { sx: 1.5, sy: .65, sz: .85, seg: 14 });
  kit.box('steel', .02, .003, .22, -13.45, .926, -3.6, { ry: .3 }); kit.box('lacquerBlack', .026, .018, .1, -13.4, .926, -3.45, { ry: .3 });
  books(kit, -12.55, .9, -4.25, 3, .25); vase(kit, -12.55, .995, -4.25, .5, 'ceramic');
  vase(kit, -11.05, .9, -4.2, 1.25, 'ceramic'); flowers(kit, -11.05, 1.3, -4.2, .13, 'petalWhite', 16);
  kit.solid(ix0, ix1, iz0, iz1, .95);
  for (let i = 0; i < 4; i++) { const x = -14.35 + i * .9;
    kit.at(x, 0, iz0 - .02 - (i % 2) * .04, (i - 1.5) * .06, k => { stool(k); k.solid(-.22, .22, -.24, .22, .9); }); }
  // three pendants: black domes with brass lining
  for (const x of [-14.2, -13, -11.8]) {
    kit.cyl('blackMetal', .06, .06, .02, x, CY - .02, IZ, { seg: 16 });
    kit.rod('blackMetal', .005, x, 2.2, IZ, x, CY, IZ);
    kit.lathe('lacquerBlack', [[.21, 0], [.2, .07], [.15, .15], [.07, .2], [.025, .24], [0, .245]], x, 1.95, IZ, { seg: 32 });
    kit.lathe('brass', [[0, .2], [.07, .18], [.14, .135], [.192, .062], [.21, 0]], x, 1.949, IZ, { seg: 32 });
    kit.ball('glowWarm', .065, x, 2.04, IZ, { seg: 14, sy: .7 });
    kit.lamp(x, 1.82, IZ, 9);
  }
  lights([-16.6, -14.3, -12, -9.7, -7.4], [-6.6, -2], 7.5);
  lights([-7.4], [-4.3], 7); lights([-16.6], [-4.3], 6);
  // tall greenery beside the north glass corner
  plant(kit, 'olive', -17.2, 0, -7.2, { h: 1.7, pot: 'black', seed: 3 }); kit.solid(-17.5, -16.9, -7.5, -6.9, 1.6);

  // =============================================================== FAMILY DINING
  kit.zone('family');
  const FX = -.55, FZc = -4.55;
  slab(kit, 'rugWhite', 4.6, 3.3, .1, .012, FX, .004, FZc, .004);
  for (const [w, d] of [[4.25, 2.95]]) { for (const s of [-1, 1]) { kit.box('rugBlack', w, .003, .025, FX, .0165, FZc + s * d / 2); kit.box('rugBlack', .025, .003, d, FX + s * w / 2, .0165, FZc); } }
  slab(kit, 'woodBlack', 2.9, 1.12, .3, .055, FX, .695, FZc, .014);
  slab(kit, 'brass', 2.45, .74, .2, .012, FX, .683, FZc, 0);
  for (const s of [-1, 1]) {
    kit.at(FX + s * .85, 0, FZc, 0, k => {
      for (let i = 0; i < 14; i++) { const a = i / 14 * 2 * PI; k.cyl('woodBlack', .034, .034, .68, Math.cos(a) * .2, .01, Math.sin(a) * .2, { seg: 8 }); }
      k.cyl('woodBlack', .19, .19, .66, 0, .02, 0, { seg: 20 }); k.cyl('brass', .25, .25, .012, 0, .008, 0, { seg: 28 });
    });
  }
  kit.solid(FX - 1.45, FX + 1.45, FZc - .56, FZc + .56, .76);
  const fchair = (x, z, ry, set) => {
    const fx = Math.sin(ry), fz = Math.cos(ry);
    kit.at(x, 0, z, ry, k => { shellChair(k); k.solid(-.27, .27, -.28, .25, .9); });
    if (set) kit.at(x + fx * .48, 0, z + fz * .48, ry, k => setting(k, .752, false));
  };
  [-.85, 0, .85].forEach((dx, i) => {
    fchair(FX + dx + (i - 1) * .02, FZc - .7, i === 2 ? -.08 : 0, true);
    fchair(FX + dx, FZc + .7 + (i === 0 ? .06 : 0), PI + (i === 0 ? .12 : 0), i < 2);
  });
  fchair(FX - 1.68, FZc, PI / 2, true); fchair(FX + 1.68, FZc + .02, -PI / 2, false);
  // table styling
  slab(kit, 'linen', 1.3, .28, .02, .004, FX, .752, FZc, 0);
  vase(kit, FX - .25, .756, FZc, 1.1, 'ceramicBlack');
  for (let i = 0; i < 5; i++) { const a = i * 1.3; kit.tube('bark', [[FX - .25, 1.0, FZc], [FX - .25 + Math.cos(a) * .08, 1.2, FZc + Math.sin(a) * .06], [FX - .25 + Math.cos(a) * .18, 1.34 + (i % 2) * .09, FZc + Math.sin(a) * .1]], .004, { seg: 5, tseg: 10 });
    for (let j = 0; j < 6; j++) kit.ball('leaf', .032, FX - .25 + Math.cos(a) * (.07 + j * .022), 1.17 + j * .034 + (i % 2) * .04, FZc + Math.sin(a) * (.05 + j * .012) + (j % 2 ? .025 : -.025), { seg: 6, sy: .25, sz: .6, ry: a + j }); }
  bowlFruit(kit, FX + .35, .756, FZc, .95);
  // airy pendant: two slim interlocking brass ovals
  for (const [dx, y, a, b, tilt] of [[-.45, 2.42, .85, .34, .05], [.45, 2.62, .8, .3, -.06]]) {
    const pts = [], glow = [];
    for (let i = 0; i < 28; i++) { const t = i / 28 * 2 * PI; const p = [FX + dx + Math.cos(t) * a, y + Math.cos(t) * a * tilt, FZc + Math.sin(t) * b]; pts.push(p); glow.push([p[0], p[1] - .017, p[2]]); }
    kit.tube('brass', pts, .018, { closed: true, tseg: 72, seg: 8 }); kit.tube('glowWarm', glow, .009, { closed: true, tseg: 72, seg: 6 });
    for (const s of [-1, 1]) kit.rod('blackMetal', .0025, FX + dx + s * a * .7, y + .02, FZc, FX + dx + s * .12, CY, FZc);
    kit.lamp(FX + dx - .35, y - .2, FZc, 6); kit.lamp(FX + dx + .35, y - .2, FZc, 6);
  }
  // low sideboard on the black wall, with art above
  const EX = 4.92;
  kit.at(EX, 0, -4, -PI / 2, k => {                // local +Z faces -X
    for (const x of [-1.5, -.5, .5, 1.5]) for (const z of [.08, .4]) k.cyl('brass', .016, .022, .17, x, 0, z, { seg: 8 });
    k.box('woodBlack', 3.3, .55, .46, 0, .17, .235, { r: .012, seg: 1 });
    for (let i = 0; i < 54; i++) k.cyl('woodBlack', .019, .019, .5, -1.62 + i * .0612, .195, .465, { seg: 8 });
    k.box('marbleWhite', 3.36, .035, .5, 0, .72, .25, { r: .008, seg: 1 });
    frame(k, artA, 1.15, 1.45, -.66, 1.95, 0); frame(k, artB, 1.15, 1.45, .66, 1.95, 0);
    // table lamps
    for (const s of [-1, 1]) {
      k.lathe('ceramic', [[0, 0], [.11, 0], [.14, .09], [.1, .24], [.03, .3], [0, .31]], s * 1.45, .755, .24);
      k.cyl('brass', .012, .012, .1, s * 1.45, 1.05, .24, { seg: 8 });
      k.cyl('linen', .17, .13, .22, s * 1.45, 1.12, .24, { open: true, seg: 28 }); k.cyl('glowSoft', .155, .12, .2, s * 1.45, 1.13, .24, { open: true, seg: 20 });
      k.ball('glowWarm', .04, s * 1.45, 1.2, .24, { seg: 10 }); k.lamp(s * 1.4, 1.42, .34, 3.5);
    }
    books(k, -.5, .755, .24, 3, .1); vase(k, -.5, .85, .24, .55, 'brass');
    k.lathe('ceramicBlack', [[0, 0], [.08, 0], [.19, .06], [.17, .06], [0, .02]], .35, .755, .26);
    k.ball('brass', .1, .9, .857, .25);
    k.solid(-1.7, 1.7, 0, .52, .8);
  });
  plant(kit, 'fiddle', 4.4, 0, -1.95 - .4, { h: 1.9, pot: 'white', seed: 5 }); kit.solid(4.15, 4.65, -2.55, -2.15, 1.6);
  plant(kit, 'bird', -4.8, 0, -7.25, { h: 1.6, pot: 'concrete', seed: 8 }); kit.solid(-5.1, -4.5, -7.55, -6.95, 1.5);
  lights([-4.2, -1.9, .9, 3.6], [-6.8, -4.55, -1.4], 6.8);

  // =============================================================== FORMAL DINING
  kit.zone('formal');
  const DX = 11.6, DZ = -4.05;
  slab(kit, 'rugPattern', 6.6, 3.7, .06, .012, DX, .004, DZ, .004);
  for (const s of [-1, 1]) { kit.box('rugBlack', 6.3, .003, .04, DX, .0165, DZ + s * 1.7); kit.box('rugBlack', .04, .003, 3.4, DX + s * 3.15, .0165, DZ); }
  slab(kit, 'marbleBlack', 4.5, 1.24, .12, .05, DX, .7, DZ, .012);
  slab(kit, 'brass', 4.3, 1.04, .1, .014, DX, .686, DZ, .003);
  for (const s of [-1, 1]) kit.at(DX + s * 1.35, 0, DZ, 0, k => {
    k.lathe('brass', [[0, 0], [.34, 0], [.34, .02], [.2, .08], [.13, .3], [.16, .55], [.3, .69], [0, .69]], 0, .012, 0, { seg: 40 });
    for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * PI; k.tube('brass', [[Math.cos(a) * .27, .05, Math.sin(a) * .27], [Math.cos(a) * .15, .33, Math.sin(a) * .15], [Math.cos(a) * .26, .67, Math.sin(a) * .26]], .011, { seg: 5, tseg: 10 }); }
  });
  kit.box('blackMetal', 2.6, .05, .1, DX, .63, DZ);
  kit.solid(DX - 2.25, DX + 2.25, DZ - .62, DZ + .62, .76);
  const gchair = (x, z, ry) => {
    kit.at(x, 0, z, ry, k => { grandChair(k); k.solid(-.3, .3, -.33, .27, 1.05); });
    const off = Math.abs(Math.sin(ry)) > .9 ? .57 : .53;
    kit.at(x + Math.sin(ry) * off, 0, z + Math.cos(ry) * off, ry, k => setting(k, .75, true));
  };
  for (let i = 0; i < 5; i++) { const x = DX - 1.62 + i * .81; gchair(x, DZ - .78, 0); gchair(x, DZ + .78, PI); }
  gchair(DX - 2.46, DZ, PI / 2); gchair(DX + 2.46, DZ, -PI / 2);
  // centrepiece: runner, low flowers, candles
  slab(kit, 'velvetBlack', 3.3, .3, .02, .004, DX, .75, DZ, 0);
  for (const [dx, r, m] of [[0, .2, 'petalWhite'], [-1.0, .13, 'petalWhite'], [1.0, .13, 'petalWhite']]) {
    kit.lathe('brass', [[0, 0], [.07, 0], [.05, .02], [r * .85, .09], [r * .75, .09]], DX + dx, .754, DZ, { seg: 24 });
    flowers(kit, DX + dx, .86, DZ, r, m, r > .15 ? 24 : 12);
  }
  for (const [dx, h, dz] of [[-1.55, .2, .03], [-.6, .27, -.06], [-.42, .18, .07], [.45, .24, .05], [.62, .16, -.06], [1.55, .22, -.02]]) candleStick(kit, DX + dx, .754, DZ + dz, h);
  kit.lamp(DX - .6, 1.35, DZ, 1.5); kit.lamp(DX + .6, 1.35, DZ, 1.5);
  // linear crystal-rod chandelier
  kit.box('brass', 3.4, .03, .3, DX, CY - .03, DZ, { r: .008, seg: 1 });
  for (const s of [-1, 1]) {
    kit.box('brass', 3.6, .035, .035, DX, 2.62, DZ + s * .2, { r: .01, seg: 1 });
    for (const x of [-1.6, 0, 1.6]) kit.rod('brass', .005, DX + x, 2.64, DZ + s * .2, DX + x, CY, DZ + s * .1);
  }
  for (let i = 0; i <= 8; i++) kit.box('brass', .03, .025, .42, DX - 1.76 + i * .44, 2.625, DZ);
  for (let i = 0; i < 64; i++) {
    const x = DX - 1.76 + i * (3.52 / 63), z = DZ + [-.2, -.065, .065, .2][i % 4];
    const L = .2 + .3 * Math.abs(Math.sin(i * .19 + (i % 4))) + (i % 3) * .035, y = 2.62 - L;
    kit.cyl('glass', .017, .017, L, x, y, z, { seg: 8, open: true });
    kit.cyl('glowSoft', .004, .004, L * .8, x, y + L * .2, z, { seg: 5 });
    kit.ball('glowWarm', .014, x, y - .006, z, { seg: 6, sy: 1.5 });
  }
  for (const x of [-1.2, 0, 1.2]) kit.lamp(DX + x, 2.15, DZ, 11);
  // wine wall with credenza on the black wall (faces +X)
  kit.at(5.075, 0, -4, PI / 2, k => {
    const W = 4.1;
    k.box('blackMetal', W - .1, .08, .42, 0, 0, .23);
    k.box('woodBlack', W, .76, .5, 0, .08, .25, { r: .01, seg: 1 });
    for (let i = 0; i < 6; i++) { const x = -W / 2 + W / 12 + i * W / 6; k.box(cab, W / 6 - .008, .72, .02, x, .1, .505, { r: .003, seg: 1 }); k.box('brass', .012, .26, .018, x + (i % 2 ? -1 : 1) * (W / 12 - .06), .46, .525, { r: .004, seg: 1 }); }
    k.box('marbleBlack', W + .04, .04, .54, 0, .84, .27, { r: .008, seg: 1 });
    k.box('glowSoft', W - .12, 1.86, .012, 0, 1.3, .008);
    for (let i = 0; i <= 4; i++) k.box('blackMetal', .035, 1.98, .3, -W / 2 + .03 + i * (W - .06) / 4, 1.24, .15);
    k.box('brass', W, .035, .31, 0, 3.22, .155);
    for (let r = 0; r < 5; r++) {
      const y = 1.27 + r * .39; k.box('blackMetal', W - .05, .018, .28, 0, y, .15);
      if (r) k.box('brass', W - .05, .008, .006, 0, y + .005, .293);
      for (let i = 0; i < 32; i++) { const x = -W / 2 + .11 + i * (W - .22) / 31; if ((i + r * 3) % 11 === 10) continue;
        bottle(k, x, y + .018, .17 + ((i + r) % 3) * .012, [bottleA, bottleB, bottleA, bottleC][(i * 7 + r) % 4 < 3 ? (r + (i / 10 | 0)) % 3 : 3]); }
    }
    for (const x of [-1.4, 0, 1.4]) { k.lamp(x, 2.9, .5, 1.6); k.lamp(x, 1.7, .5, 1.2); }
    // on the counter
    slab(k, 'brass', .75, .32, .05, .015, -1.3, .88, .28, .003);
    decanter(k, -1.5, .895, .26); decanter(k, -1.25, .895, .33); tumbler(k, -1.04, .895, .24); tumbler(k, -1.04, .895, .35);
    k.lathe('steel', [[0, 0], [.08, 0], [.1, .02], [.13, .22], [.12, .22]], .1, .88, .28); bottle(k, .08, .92, .28, bottleA); bottle(k, .5, .88, .26, amber); bottle(k, .62, .88, .3, bottleC);
    books(k, 1.45, .88, .26, 3, .15); vase(k, 1.45, .975, .26, .8, 'ceramic');
    k.solid(-W / 2, W / 2, 0, .55, 3.4);
  });
  // easel with a large canvas in the south-west part
  kit.at(8.7, 0, -.85, PI - .45, k => {
    for (const s of [-1, 1]) k.rod('woodBlack', .022, s * .48, 0, .16, s * .04, 2.05, -.04);
    k.rod('woodBlack', .02, 0, 0, -.55, 0, 2.02, -.06);
    k.box('woodBlack', 1.05, .045, .1, 0, .62, .13);
    k.at(0, 1.29, .13, 0, k => { k.box('woodBlack', .98, 1.22, .04, 0, -.61, 0); k.plane(artB, .94, 1.18, 0, 0, .023); });
    k.solid(-.55, .55, -.45, .28, 2);
  });
  // sculpture on a plinth, south-east corner
  kit.at(16.7, 0, -1.35, -.6, k => {
    k.box('marbleBlack', .55, .95, .55, 0, 0, 0, { r: .012, seg: 1 });
    const knot = new THREE.TorusKnotGeometry(.24, .065, 90, 10, 2, 3);
    k.geo('brass', knot, 0, 1.34, 0, { rx: .4, sy: 1.15 });
    k.solid(-.32, .32, -.32, .32, 1.7);
  });
  kit.downlight(16.7, CY, -1.9, 7);
  curtain(kit, 17.45, -7.72, .8, 0); curtain(kit, 17.72, -7.2, .8, PI / 2);
  curtain(kit, 5.65, -7.72, .8, 0); curtain(kit, 17.45, -.28, .8, 0); curtain(kit, 17.72, -.8, .8, PI / 2);
  plant(kit, 'palm', 16.8, 0, -6.6, { h: 2.1, pot: 'black', seed: 2 }); kit.solid(16.45, 17.15, -6.95, -6.25, 1.6);
  lights([6.7, 9.4, 13.8, 16.4], [-6.7, -1.45], 6.5); lights([6.6, 16.5], [-4.05], 6);

  // =============================================================== ENTRANCE HALL
  kit.zone('foyer');
  // inlaid marble border
  const inlay = (x0, x1, z0, z1, t, mat) => { for (const z of [z0, z1]) kit.box(mat, x1 - x0 + t, .004, t, (x0 + x1) / 2, .001, z); for (const x of [x0, x1]) kit.box(mat, t, .004, z1 - z0 - t, x, .001, (z0 + z1) / 2); };
  inlay(-1.6, 2.95, 3.35, 7.55, .14, 'marbleBlack'); inlay(-1.38, 2.73, 3.57, 7.33, .025, 'brass');
  const CXf = .9, CZf = 5.35;
  kit.cyl('rugBlack', 1.22, 1.22, .012, CXf, .004, CZf, { seg: 56 });
  kit.cyl('rugWhite', 1.02, 1.02, .003, CXf, .016, CZf, { seg: 56 });
  kit.cyl('rugBlack', .94, .94, .002, CXf, .019, CZf, { seg: 56 });
  // glass globe cascade from the void ceiling
  kit.cyl('brass', .95, .95, .045, CXf, 7.615, CZf, { seg: 48 });
  for (let i = 0; i < 34; i++) {
    const a = i * .74, t = i / 33, q = .28 + .66 * Math.abs(Math.sin(i * 2.17 + .6));
    const x = CXf + Math.cos(a) * q, z = CZf + Math.sin(a) * q, y = 6.75 - t * 3.45 + Math.sin(i * 1.9) * .18, r = .1 + (i * 7 % 5) * .019;
    kit.rod('brass', .004, x, y + r, z, x, 7.62, z, { seg: 5 });
    kit.cyl('brass', .028, .016, .05, x, y + r - .012, z, { seg: 10 });
    kit.ball('glass', r, x, y, z, { seg: 14 });
    kit.ball('glowWarm', r * .34, x, y, z, { seg: 8 });
    if (i % 5 === 2) kit.lamp(x, y - r - .15, z, 9);
  }
  kit.lamp(CXf, 6.6, CZf, 14); kit.lamp(CXf, 4.6, CZf, 8);
  // console, mirror and flowers on the east wall (faces -X)
  kit.at(3.42, 0, 5.3, -PI / 2, k => {
    for (const s of [-1, 1]) { k.box('brass', .04, .8, .3, s * .8, 0, .2, { r: .008, seg: 1 }); k.box('brass', .2, .03, .34, s * .8, 0, .2); }
    k.box('marbleBlack', 1.9, .06, .4, 0, .8, .21, { r: .01, seg: 1 });
    k.box('woodBlack', 1.56, .16, .36, 0, .63, .2, { r: .008, seg: 1 });
    for (const x of [-.39, .39]) k.box('brass', .26, .012, .014, x, .71, .385, { r: .004, seg: 1 });
    k.cyl('brass', .6, .6, .03, 0, 1.82 - .015, .018, { rx: PI / 2, seg: 56 });

    k.cyl('mirrorDark', .56, .56, .012, 0, 1.82 - .006, .036, { rx: PI / 2, seg: 56 });
    vase(k, -.6, .86, .22, 1.45, 'ceramic');
    for (let i = 0; i < 7; i++) { const a = i * .9, x = -.6 + Math.cos(a) * .15, y = 1.52 + (i % 3) * .08, z = .22 + Math.sin(a) * .09;
      k.tube('leafDark', [[-.6, 1.25, .22], [(x - .6) / 2, 1.42, (z + .22) / 2], [x, y, z]], .005, { seg: 5, tseg: 8 }); flowers(k, x, y, z, .06, 'petalWhite', 6); }
    books(k, .45, .86, .22, 3, -.1);
    k.lathe('brass', [[0, 0], [.07, 0], [.13, .045], [.12, .045], [0, .014]], .45, .96, .22);
    k.lathe('ceramicBlack', [[0, 0], [.1, 0], [.11, .02], [.02, .05], [.015, .3], [0, .3]], .75, .86, .2);
    k.ball('glowWarm', .085, .75, 1.22, .2, { seg: 14 }); k.lamp(.75, 1.25, .42, 4);
    // two ottomans underneath
    for (const x of [-.32, .32]) { k.cyl('brass', .18, .18, .06, x, .0, .22); k.lathe('knit', [[0, .06], [.2, .06], [.225, .12], [.22, .33], [.18, .4], [0, .41]], x, 0, .22); }
    k.solid(-.98, .98, 0, .46, .95);
  });
  // high art on the upper walls
  frame(kit, artA, 1.5, 2.0, 3.42, 5.4, 4.6, -PI / 2); frame(kit, artB, 1.0, 1.4, 3.42, 5.1, 6.55, -PI / 2);
  kit.strip(3.28, 6.55, 4.1, 3.28, 6.55, 5.1, .8, 'glowSoft');
  frame(kit, artC, 2.5, 1.9, -5.42, 5.6, 5.2, PI / 2);
  kit.lamp(-4.7, 6.9, 5.2, 4);
  // bench beneath the half landing
  kit.at(-5.42, 0, 7.05, PI / 2, k => {
    for (const x of [-.6, .6]) { k.box('brass', .04, .32, .4, x, 0, .24, { r: .008, seg: 1 }); }
    k.box('woodBlack', 1.45, .07, .48, 0, .31, .25, { r: .012, seg: 1 });
    k.box('leatherWhite', 1.42, .1, .46, 0, .37, .25, { r: .045 });
    for (let i = 1; i < 6; i++) k.box('fabricGrey', .006, .004, .42, -.71 + i * .237, .469, .25);
    k.box('fabricCharcoal', .42, .3, .12, -.42, .47, .12, { r: .055, rx: -.15 }); k.box('knit', .36, .26, .11, -.02, .47, .11, { r: .05, rx: -.2 });
    k.solid(-.75, .75, 0, .5, .55);
  });
  frame(kit, artD, .9, .9, -5.42, 1.4, 7.05, PI / 2);
  plant(kit, 'olive', -2.7, 0, 7.15, { h: 2.0, pot: 'black', seed: 11 }); kit.solid(-3.05, -2.35, 6.8, 7.5, 1.7);
  plant(kit, 'snake', -4.95, 0, 6.02 + .2, { h: .85, pot: 'white', seed: 4 }); kit.solid(-5.2, -4.7, 6.0, 6.42, 1);
  // umbrella stand by the door
  kit.lathe('blackMetal', [[0, 0], [.13, 0], [.13, .55], [.115, .55], [.115, .03], [0, .03]], 2.55, 0, 7.6, { seg: 24 });
  kit.cyl('brass', .134, .134, .02, 2.55, .52, 7.6, { open: true, seg: 24 });
  for (const [dx, dz, m] of [[-.05, 0, 'fabricBlack'], [.05, .03, 'fabricCharcoal'], [0, -.05, 'linen']]) {
    kit.rod(m, .012, 2.55 + dx * .3, .05, 7.6 + dz * .3, 2.55 + dx * 1.7, .72, 7.6 + dz * 1.7, { r1: .032 });
    kit.rod('woodBlack', .01, 2.55 + dx * 1.7, .72, 7.6 + dz * 1.7, 2.55 + dx * 2.1, .9, 7.6 + dz * 2.1);
  }
  kit.solid(2.4, 2.7, 7.45, 7.75, .8);
  // under-landing downlights
  lights([-4.2, -1.5, 1.2], [.65], 6.5); lights([.3, 2.4], [2.2], 6.5);

  // =============================================================== SIDE HALL
  kit.zone('sidehall');
  [[artA, .46, .6, 3.98, 1.7], [artC, .62, .48, 4.66, 1.94], [artB, .46, .34, 4.58, 1.38], [artD, .4, .4, 5.2, 1.57]].forEach(([m, w, h, x, y]) => frame(kit, m, w, h, x, y, .076));
  kit.strip(3.9, 2.45, .2, 5.3, 2.45, .2, .6);
  // coat rail
  kit.box('woodBlack', 1.3, .14, .03, 4.28, 1.68, 2.905, { r: .008, seg: 1 });
  for (let i = 0; i < 5; i++) { const x = 3.75 + i * .27; kit.rod('brass', .01, x, 1.75, 2.89, x, 1.79, 2.8); kit.ball('brass', .018, x, 1.79, 2.8, { seg: 8 }); }
  const coat = (x, mat, len) => {
    const s = new THREE.Shape(); s.moveTo(-.05, 0); s.quadraticCurveTo(-.2, -.04, -.22, -.18); s.lineTo(-.25, -len); s.quadraticCurveTo(0, -len - .04, .24, -len); s.lineTo(.21, -.18); s.quadraticCurveTo(.19, -.04, .05, 0); s.lineTo(-.05, 0);
    kit.extrude(mat, s, .11, x, 1.76, 2.8, { bevel: .045 });
    kit.box('blackMetal', .006, len - .1, .004, x, 1.76 - len + .04, 2.743);
    for (const s of [-1, 1]) { kit.tube(mat, [[x + s * .16, 1.64, 2.79], [x + s * .24, 1.42, 2.76], [x + s * .25, 1.1, 2.76]], .055, { seg: 10, tseg: 14 });
      kit.rod(mat, .022, x, 1.68, 2.73, x + s * .09, 1.76, 2.75); }
  };
  coat(4.02, 'fabricCharcoal', 1.0); coat(4.56, 'linen', .85);
  kit.box('woodBlack', 1.3, .04, .3, 4.28, 2.0, 2.77, { r: .006, seg: 1 });
  for (const x of [3.9, 4.55]) kit.box(jute, .34, .2, .24, x, 2.04, 2.77, { r: .04 });
  for (let i = 0; i < 4; i++) { const x = 3.75 + i * .33; kit.box(i % 2 ? 'linen' : 'leatherBlack', .11, .09, .27, x, .0, 2.75, { r: .04 }); kit.box(i % 2 ? 'linen' : 'leatherBlack', .11, .09, .27, x + .13, .0, 2.75, { r: .04 }); }
  kit.solid(3.65, 4.9, 2.62, 2.93, 1.9);
  // sports bench with rackets and balls
  for (const x of [6.2, 7.2]) kit.box('blackMetal', .05, .4, .36, x, 0, 2.7, { r: .008, seg: 1 });
  kit.box(oakWarm, 1.25, .05, .4, 6.7, .4, 2.7, { r: .012, seg: 1 }); kit.box('leatherBlack', 1.22, .06, .38, 6.7, .45, 2.7, { r: .028 });
  const racket = (x, y, z, rz, grip) => kit.at(x, y, z, 0, k => {
    const c = Math.cos(rz), s = Math.sin(rz), P = (u, v) => [u * c - v * s, u * s + v * c, 0];
    const pts = []; for (let i = 0; i < 20; i++) { const a = i / 20 * 2 * PI; pts.push(P(Math.cos(a) * .125, .5 + Math.sin(a) * .16)); }
    k.tube('lacquerBlack', pts, .013, { closed: true, tseg: 40, seg: 6 });
    for (let i = -4; i <= 4; i++) { const u = i * .025, h = .15 * Math.sqrt(1 - (u / .122) ** 2); k.rod('paper', .0015, ...P(u, .5 - h), ...P(u, .5 + h), { seg: 3 }); }
    for (let i = -5; i <= 5; i++) { const v = i * .027, w = .118 * Math.sqrt(1 - (v / .158) ** 2); k.rod('paper', .0015, ...P(-w, .5 + v), ...P(w, .5 + v), { seg: 3 }); }
    for (const u of [-.07, .07]) k.rod('lacquerBlack', .011, ...P(u, .365), ...P(0, .24));
    k.rod(grip, .019, ...P(0, .24), ...P(0, .02));
  });
  racket(6.42, .5, 2.86, .12, 'leatherWhite'); racket(6.66, .5, 2.83, -.14, 'leatherBlack');
  // ball rack on the wall and balls under the bench
  kit.box('blackMetal', .34, .02, .26, 7.12, 1.45, 2.8); kit.ball('orange', .12, 7.12, 1.59, 2.8);
  for (const rz of [0, PI / 2]) kit.geo('plasticBlack', new THREE.TorusGeometry(.1205, .0025, 4, 36), 7.12, 1.59, 2.8, { ry: rz });
  kit.ball('lacquerWhite', .11, 6.45, .11, 2.68); for (let i = 0; i < 6; i++) { const d = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, .3, -1], [0, -.4, -.9], [.7, .5, -.5]][i], L = Math.hypot(...d); kit.ball('plasticBlack', .034, 6.45 + d[0] / L * .086, .11 + d[1] / L * .086, 2.68 + d[2] / L * .086, { seg: 8 }); }
  for (let i = 0; i < 3; i++) kit.ball(lemon, .034, 6.82 + i * .09, .034, 2.66 + (i % 2) * .08, { seg: 12 });
  kit.box('fabricCharcoal', .38, .22, .24, 7.1, .51, 2.7, { r: .09 }); kit.tube('leatherBlack', [[6.99, .72, 2.7], [7.03, .8, 2.7], [7.17, .8, 2.7], [7.21, .72, 2.7]], .012, { seg: 6 });
  kit.solid(6.05, 7.35, 2.48, 2.93, .9);
  lights([4.4, 6.4], [1.4], 7.5);

  // =============================================================== POWDER ROOM
  kit.zone('powder');
  // fluted feature wall under the frosted window
  for (let i = 0; i < 62; i++) kit.cyl(i % 6 === 3 ? 'brass' : i % 2 ? 'woodBlack' : 'lacquerBlack', i % 6 === 3 ? .012 : .03, i % 6 === 3 ? .012 : .03, 2.18, 3.62 + i * .06, .02, 7.835, { seg: 10 });
  kit.box('brass', 3.77, .025, .06, 5.46, 2.2, 7.82);
  kit.strip(3.7, 2.235, 7.77, 7.25, 2.235, 7.77, .7);
  // floating vanity on the east wall (faces -X)
  kit.at(7.35, 0, 5.0, -PI / 2, k => {
    k.box('woodBlack', 1.46, .26, .46, 0, .5, .235, { r: .008, seg: 1 });
    k.box('marbleBlack', 1.6, .09, .52, 0, .76, .26, { r: .008, seg: 1 });
    k.box('brass', 1.4, .008, .01, 0, .7, .47);
    k.strip(-.65, .46, .25, .65, .46, .25, .7);
    k.lathe('ceramic', [[0, 0], [.09, 0], [.19, .05], [.23, .14], [.215, .145], [.175, .07], [.07, .03], [0, .025]], 0, .85, .27, { seg: 40 });
    k.cyl('brass', .016, .016, .006, 0, .875, .27, { seg: 12 });
    k.cyl('brass', .045, .045, .015, 0, 1.14, .01, { rx: PI / 2, seg: 16 }); k.rod('brass', .014, 0, 1.147, 0, 0, 1.147, .24); k.rod('brass', .012, 0, 1.147, .235, 0, 1.11, .25);
    k.cyl('brass', .032, .032, .02, .16, 1.137, .012, { rx: PI / 2, seg: 14 }); k.rod('brass', .007, .16, 1.147, .02, .16, 1.147, .09);
    // round mirror with a glowing halo
    k.cyl('glowSoft', .47, .47, .012, 0, 1.75 - .006, .016, { rx: PI / 2, seg: 48 });
    k.geo('brass', new THREE.TorusGeometry(.425, .012, 8, 56), 0, 1.75, .06);
    k.cyl('blackMetal', .42, .42, .04, 0, 1.75 - .02, .037, { rx: PI / 2, seg: 48 });
    k.mirror(.585, .585, 0, 1.75, .0605, 0, 'powder');
    k.lamp(0, 1.75, .22, 3);
    // amenities
    slab(k, 'brass', .3, .2, .04, .012, -.52, .85, .27, .002);
    for (const x of [-.6, -.48]) { k.cyl('ceramicBlack', .032, .032, .14, x, .862, .27, { seg: 14 }); k.cyl('brass', .007, .007, .045, x, 1.0, .27, { seg: 8 }); k.rod('brass', .006, x, 1.043, .27, x, 1.043, .32); }
    k.cyl(amber, .03, .035, .09, .42, .85, .2, { seg: 14 }); for (let i = 0; i < 5; i++) k.rod(oakWarm, .002, .42, .91, .2, .42 + (i - 2) * .025, 1.13, .2 + (i % 2) * .03, { seg: 4 });
    for (let i = 0; i < 3; i++) k.cyl('linen', .035, .035, .16, .66 - .0, .885 + (i === 2 ? .062 : 0), .16 + (i === 2 ? .04 : i * .08), { rz: PI / 2, seg: 14 });
    k.solid(-.82, .82, 0, .54, .95);
  });
  // hand towel ring
  kit.geo('brass', new THREE.TorusGeometry(.085, .008, 6, 28), 7.32, 1.2, 6.1, { ry: PI / 2 });
  kit.box('linen', .035, .42, .2, 7.3, .72, 6.1, { r: .016, seg: 1 }); kit.box('fabricCharcoal', .037, .02, .202, 7.3, .8, 6.1);
  // wall-hung toilet with concealed cistern (faces +X)
  kit.at(3.575, 0, 5.6, PI / 2, k => {
    k.box('blackWall', 1.1, 1.14, .18, 0, 0, .09);
    k.box('marbleBlack', 1.16, .04, .22, 0, 1.14, .11, { r: .006, seg: 1 });
    k.box('brass', .24, .16, .012, 0, .9, .186, { r: .004, seg: 1 }); for (const x of [-.05, .06]) k.cyl('blackMetal', .04, .04, .008, x, .976, .194, { rx: PI / 2, seg: 16 });
    k.lathe('ceramic', [[0, .17], [.08, .18], [.15, .26], [.185, .37], [.185, .41], [0, .41]], 0, 0, .44, { sz: 1.45, seg: 36 });
    k.box('ceramic', .34, .22, .14, 0, .19, .24, { r: .06 });
    slab(k, 'ceramic', .37, .47, .17, .03, 0, .41, .46, .01);
    slab(k, 'ceramic', .35, .42, .16, .024, 0, .441, .47, .008);
    for (const x of [-.09, .09]) k.cyl('chrome', .013, .013, .012, x, .465, .26, { seg: 10 });
    // bidet spray with hose
    k.box('chrome', .05, .07, .03, .42, .72, .195, { r: .008, seg: 1 });
    k.cyl('chrome', .017, .022, .14, .42, .72, .235, { rx: .25, seg: 12 }); k.cyl('chrome', .03, .024, .035, .42, .855, .262, { rx: .5, seg: 12 });
    k.tube('steel', [[.42, .72, .23], [.43, .5, .24], [.46, .3, .25], [.5, .36, .22], [.5, .55, .19]], .007, { seg: 6, tseg: 30 });
    // paper holder
    k.rod('brass', .008, -.44, .7, .18, -.44, .7, .28); k.rod('brass', .008, -.44, .7, .27, -.32, .7, .27); k.cyl('paper', .055, .055, .11, -.38, .7 - .055, .27, { rz: PI / 2, seg: 20 });
    plant(k, 'orchid', -.3, 1.18, .11, { h: .5, pot: 'white', seed: 6 });
    k.cyl(amber, .035, .035, .08, .3, 1.18, .11, { seg: 14 }); k.ball('glowWarm', .008, .3, 1.275, .11, { seg: 6, sy: 2 });
    frame(k, artB, .55, .7, 0, 1.78, 0);
    k.solid(-.58, .58, 0, .76, 1.2);
  });
  for (const [x, z] of [[7.0, 3.95], [7.0, 6.45]]) {
    kit.rod('brass', .004, x, 2.0, z, x, CY, z); kit.cyl('brass', .05, .05, .02, x, CY - .02, z, { seg: 14 });
    kit.cyl('brass', .045, .045, .05, x, 1.95, z, { seg: 16 }); kit.cyl('glassFrost', .04, .04, .24, x, 1.71, z, { seg: 16 }); kit.cyl('glowWarm', .022, .022, .2, x, 1.73, z, { seg: 10 });
    kit.lamp(x - .2, 1.75, z, 3.5);
  }
  kit.lathe('ceramicBlack', [[0, 0], [.11, 0], [.14, .28], [.125, .28], [0, .02]], 3.9, 0, 3.5, { seg: 24 });
  kit.downlight(4.5, CY, 4.1, 8); kit.downlight(4.5, CY, 6.8, 8); kit.downlight(5.9, CY, 5.5, 7); kit.downlight(6.6, CY, 7.3, 6); kit.downlight(5.5, CY, 3.7, 6);

  // =============================================================== PANTRY + LAUNDRY
  kit.zone('pantry');
  const jar = (x, y, z, i) => { const h = .18 + (i % 3) * .05, fill = [jute, bread, cabDark, lemon, terracotta, 'paper'][i % 6];
    kit.cyl(fill, .062, .062, h * .72, x, y + .006, z, { seg: 8 }); kit.cyl('glass', .072, .072, h, x, y, z, { seg: 8, open: true }); kit.cyl('woodBlack', .075, .075, .025, x, y + h, z, { seg: 8 }); };
  const basket = (x, y, z, w) => { kit.box(jute, .32, .22, w, x, y, z, { r: .04 }); kit.box('woodBlack', .33, .018, w + .01, x, y + .2, z); };
  const shelving = (x, dir, z0, z1, off) => {       // x = wall face, dir = into the room
    const xc = x + dir * .22, n = Math.round((z1 - z0) / 1.15), w = (z1 - z0) / n;
    for (let i = 0; i <= n; i++) kit.box('blackMetal', .44, 2.95, .03, xc, 0, z0 + i * w);
    [.1, .62, 1.14, 1.66, 2.18, 2.7].forEach((y, r) => {
      kit.box('woodBlack', .44, .035, z1 - z0, xc, y, (z0 + z1) / 2);
      if (r > 0 && r < 5) { kit.box('glowWarm', .012, .006, z1 - z0 - .08, x + dir * .4, y - .006, (z0 + z1) / 2); }
      for (let i = 0; i < n; i++) { const a = z0 + i * w, kind = (r + i * 2 + off) % 4, Y = y + .035;
        if (r === 0 || r === 5) { basket(xc, Y, a + w * .27, w * .42); basket(xc, Y, a + w * .73, w * .42); }
        else if (kind === 0 || kind === 2) for (let j = 0; j < 6; j++) jar(xc, Y, a + .12 + j * (w - .24) / 5, j + i + r);
        else if (kind === 1) for (let j = 0; j < 9; j++) bottle(kit, xc + dir * (j % 2) * .06, Y, a + .09 + j * (w - .18) / 8, [bottleA, bottleC, amber, bottleB][(j + r) % 4]);
        else for (let j = 0; j < 6; j++) for (let q = 0; q < 1 + (j + r) % 2; q++) { const tz = a + .12 + j * (w - .24) / 5; kit.cyl('steel', .06, .06, .12, xc, Y + q * .123, tz, { seg: 10 }); kit.cyl(['fabricBlack', 'linen', terracotta][(j + i) % 3], .0615, .0615, .08, xc, Y + q * .123 + .02, tz, { seg: 10, open: true }); }
      }
    });
    for (const z of [z0 + (z1 - z0) * .25, z0 + (z1 - z0) * .75]) kit.lamp(x + dir * .65, 1.9, z, 1.2);
    kit.solid(Math.min(x, x + dir * .45), Math.max(x, x + dir * .45), z0, z1, 3);
  };
  shelving(-5.575, -1, .3, 5.5, 0); shelving(-9.925, 1, .3, 4.9, 1);
  // laundry end
  for (const x of [-8.45, -7.75]) kit.at(x, 0, 7.85, PI, k => {
    k.box('lacquerWhite', .66, .84, .64, 0, .01, .33, { r: .025, seg: 1 });
    k.cyl('chrome', .23, .23, .03, 0, .41 - .015, .66, { rx: PI / 2, seg: 36 });
    k.cyl(oven, .18, .18, .02, 0, .41 - .01, .68, { rx: PI / 2, seg: 32 });
    k.geo('steel', new THREE.TorusGeometry(.19, .014, 8, 36), 0, .41, .685);
    k.box('blackMetal', .58, .1, .012, 0, .72, .652); k.cyl('chrome', .028, .028, .025, .17, .77 - .0125, .668, { rx: PI / 2, seg: 14 }); k.box('glowSoft', .1, .03, .004, -.1, .755, .661);
  });
  kit.box('marbleWhite', 2.2, .04, .7, -7.9, .87, 7.5, { r: .008, seg: 1 });
  kit.box(cab, .6, .87, .64, -7.1, 0, 7.53, { r: .006, seg: 1 }); kit.box('brass', .4, .012, .012, -7.1, .76, 7.2);
  for (let i = 0; i < 5; i++) kit.box(['linen', 'fabricGrey', 'linen', 'fabricCharcoal', 'linen'][i], .42, .045, .32, -8.45, .91 + i * .046, 7.48, { r: .02, seg: 1 });
  for (let i = 0; i < 2; i++) { kit.cyl('lacquerWhite', .055, .055, .22, -7.35 + i * .16, .91, 7.55, { seg: 14 }); kit.cyl('blackMetal', .025, .025, .05, -7.35 + i * .16, 1.13, 7.55, { seg: 10 }); }
  plant(kit, 'trailing', -7.0, .91, 7.5, { h: .35, pot: 'white', seed: 9 });
  kit.box('woodBlack', 1.7, .04, .3, -7.95, 1.6, 7.7);
  for (let i = 0; i < 4; i++) kit.box(jute, .3, .22, .24, -8.55 + i * .42, 1.645, 7.7, { r: .04 });
  kit.solid(-8.95, -6.8, 7.15, 7.85, .95);
  kit.lathe(jute, [[0, 0], [.2, 0], [.25, .55], [.23, .55], [.19, .04], [0, .04]], -6.1, 0, 7.35, { seg: 24 });
  kit.ball('linen', .19, -6.1, .5, 7.35, { sy: .5, seg: 14 }); kit.solid(-6.35, -5.85, 7.1, 7.6, .7);
  // step stool in the aisle corner
  kit.box('woodBlack', .42, .035, .3, -6.35, .42, 6.1, { r: .008, seg: 1 }); for (const s of [-1, 1]) kit.box('woodBlack', .035, .42, .28, -6.35 + s * .18, 0, 6.1);
  kit.solid(-6.56, -6.14, 5.95, 6.25, .46);
  lights([-8.6, -6.9], [1.5, 4, 6.4], 6.5);

  // =============================================================== GARAGE
  kit.zone('garage');
  // peg board tool wall on the north side
  kit.box('blackMetal', 3.8, 1.5, .03, -15.7, 1.05, .092);
  for (let i = 0; i < 19; i++) for (let j = 0; j < 7; j++) kit.box('mirrorDark', .02, .02, .004, -17.5 + i * .2, 1.15 + j * .2, .11);
  for (let i = 0; i < 8; i++) { const x = -17.35 + i * .16, L = .22 + i * .025; kit.rod('chrome', .012, x, 2.3 - L, .14, x, 2.3, .14); kit.geo('chrome', new THREE.TorusGeometry(.028, .009, 6, 14, 4.8), x, 2.33, .14); }
  for (let i = 0; i < 6; i++) { const x = -15.75 + i * .15; kit.rod('steel', .006, x, 1.72, .14, x, 1.95, .14); kit.cyl(i % 2 ? 'orange' : 'plasticBlack', .02, .018, .11, x, 1.95, .14, { seg: 10 }); }
  for (const x of [-14.6, -14.3]) { kit.rod(oakWarm, .014, x, 1.4, .14, x, 1.85, .14); kit.box('steel', .16, .055, .05, x, 1.85, .14, { r: .01, seg: 1 }); }
  kit.geo('rubber', new THREE.TorusGeometry(.2, .03, 8, 30), -14.0, 1.65, .16);
  // workbench and cabinets
  kit.box(oakWarm, 3.9, .06, .65, -15.7, .88, .41, { r: .01, seg: 1 });
  for (let i = 0; i < 5; i++) { const x = -17.3 + i * .8; kit.box(cab, .78, .76, .58, x, .1, .38, { r: .006, seg: 1 }); for (let j = 0; j < 3; j++) kit.box('steel', .5, .018, .018, x, .28 + j * .24, .685); kit.box('blackMetal', .7, .1, .5, x, 0, .38); }
  for (let i = 0; i < 4; i++) { const x = -13.2 + i * .75; kit.box(cab, .73, 2.6, .6, x, .08, .39, { r: .006, seg: 1 }); kit.box('steel', .018, .8, .025, x + (i % 2 ? -.3 : .3), .95, .71, { r: .006, seg: 1 }); kit.box('blackMetal', .7, .08, .52, x, 0, .38); }
  kit.strip(-17.4, 2.62, .25, -14, 2.62, .25, 1.6, 'glowWhite');
  kit.box('red', .5, .24, .28, -16.6, .94, .35, { r: .025, seg: 1 }); kit.tube('steel', [[-16.75, 1.17, .35], [-16.72, 1.24, .35], [-16.48, 1.24, .35], [-16.45, 1.17, .35]], .012, { seg: 6 });
  kit.box('blackMetal', .28, .08, .2, -15.4, .94, .4, { r: .012, seg: 1 }); kit.cyl('steel', .04, .04, .18, -15.4, 1.0, .4, { seg: 12 });
  kit.solid(-17.75, -10.5, .075, .75, 2.6);
  // bicycles parked along the west wall
  const wheelT = new THREE.TorusGeometry(.32, .022, 8, 40), rimT = new THREE.TorusGeometry(.295, .008, 5, 40);
  const bike = (z, mat) => kit.at(-17.5, 0, z, PI / 2, k => {      // bike runs along local X
    for (const x of [-.52, .52]) {
      k.geo('rubber', wheelT, x, .345, 0); k.geo('chrome', rimT, x, .345, 0);
      for (let i = 0; i < 8; i++) { const a = i * PI / 8; k.rod('steel', .0025, x - Math.cos(a) * .29, .345 - Math.sin(a) * .29, 0, x + Math.cos(a) * .29, .345 + Math.sin(a) * .29, 0, { seg: 3 }); }
      k.cyl('chrome', .022, .022, .08, x, .305, 0, { rx: PI / 2, seg: 10 });
    }
    const T = (a, b, r = .018, m = mat) => k.rod(m, r, a[0], a[1], 0, b[0], b[1], 0);
    const bb = [-.06, .3], st = [-.18, .78], hd = [.34, .76], ht = [.38, .62];
    T(bb, st); T(st, hd); T(bb, ht, .022); T([-.52, .345], bb, .012); T([-.52, .345], st, .012); T(ht, hd, .024); T([.52, .345], ht, .016);
    T(st, [-.2, .88], .012, 'chrome'); k.box('leatherBlack', .24, .045, .09, -.21, .87, 0, { r: .02, seg: 1 });
    T(hd, [.33, .9], .014, 'chrome'); k.rod('blackMetal', .013, .33, .9, -.22, .33, .9, .22); for (const s of [-1, 1]) k.rod('rubber', .019, .33, .9, s * .14, .33, .9, s * .23);
    k.geo('blackMetal', new THREE.TorusGeometry(.09, .009, 5, 24), -.06, .3, .045);
    for (const s of [-1, 1]) { k.rod('steel', .009, -.06, .3, s * .06, -.06 + s * .11, .3 - s * .1, s * .06); k.box('rubber', .08, .022, .06, -.06 + s * .11, .29 - s * .1, s * .1); }
    k.box('blackMetal', 1.4, .035, .14, 0, 0, 0);
    k.solid(-.88, .88, -.24, .24, 1);
  });
  bike(2.0, 'lacquerWhite'); bike(4.15, 'lacquerBlack');
  // shelves with helmets above the bikes
  for (const z of [2.0, 4.15]) { kit.box('woodBlack', .3, .04, 1.1, -17.7, 1.75, z); for (const [dz, m] of [[-.25, 'lacquerWhite'], [.2, 'lacquerBlack']]) kit.ball(m, .13, -17.69, 1.84, z + dz, { sy: .72, sx: .85, seg: 18 }); }
  // EV charger
  kit.box('lacquerWhite', .13, .48, .3, -17.79, 1.05, 6.1, { r: .06 });
  kit.box('glowBlue', .008, .2, .012, -17.72, 1.2, 6.1);
  kit.tube('rubber', [[-17.76, 1.06, 6.05], [-17.66, .55, 6.0], [-17.65, .09, 5.75], [-17.45, .04, 5.5], [-17.0, .04, 5.6], [-16.3, .05, 5.9], [-15.8, .06, 4.6], [-15.3, .1, 3.5], [-15.06, .55, 3.3], [-14.93, .72, 3.25]], .019, { seg: 8, tseg: 70 });
  // tyre stack
  for (let i = 0; i < 4; i++) { kit.geo('rubber', new THREE.TorusGeometry(.24, .1, 10, 32), -10.55, .11 + i * .2, 1.4, { rx: PI / 2 }); }
  kit.solid(-10.9, -10.15, 1.05, 1.75, .9);
  // ---- the car: a low sports coupe, nose toward the garage door (+Z)
  const loft = (mat, st, ring, o = {}) => {        // st: [z, halfWidth, yBottom, yTop]
    const pos = [], idx = [], N = 26;
    for (const [z, w, yb, yt] of st) for (let i = 0; i < N; i++) { const a = i / N * 2 * PI, c = Math.cos(a), s = Math.sin(a), e = s > 0 ? ring[0] : ring[1];
      const px = Math.sign(c) * Math.pow(Math.abs(c), e) * w * (s > 0 ? 1 - ring[2] * s * s : 1); let py = (yb + yt) / 2 + Math.sign(s) * Math.pow(Math.abs(s), e) * (yt - yb) / 2;
      if (o.arch && Math.abs(px) > .55) py = Math.max(py, Math.min(o.arch(z), yt - .07));
      pos.push(px, py, z); }
    for (let j = 0; j < st.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N, c = a + N, d = b + N; idx.push(a, b, d, a, d, c); }
    for (const [j, flip] of [[0, true], [st.length - 1, false]]) { const base = pos.length / 3, s = st[j]; for (let i = 0; i < N; i++) pos.push(pos[(j * N + i) * 3], pos[(j * N + i) * 3 + 1], pos[(j * N + i) * 3 + 2]);
      pos.push(0, (s[2] + s[3]) / 2, s[0]); for (let i = 0; i < N; i++) { const a = base + i, b = base + (i + 1) % N, c = base + N; flip ? idx.push(b, a, c) : idx.push(a, b, c); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    kit.geo(mat, g, 0, 0, 0, o);
  };
  kit.at(-14, 0, 4.25, 0, k => {
    const arch = z => { let y = 0; for (const c of [-1.38, 1.4]) { const d = Math.abs(z - c); if (d < .47) y = Math.max(y, .34 + Math.sqrt(.47 * .47 - d * d) * .86); } return y; };
    const lerp = (tab, z) => { for (let i = 1; i < tab.length; i++) if (z <= tab[i][0]) { const [a, va] = tab[i - 1], [b, vb] = tab[i]; return va + (vb - va) * (z - a) / (b - a); } return tab[tab.length - 1][1]; };
    const wT = [[-2.25, .62], [-2.15, .85], [-1.8, .97], [-1.3, .99], [-.5, .92], [.4, .92], [1.35, .97], [1.9, .9], [2.15, .74], [2.27, .45]];
    const tT = [[-2.25, .72], [-2.1, .9], [-1.7, .95], [-1.0, .93], [0, .86], [.7, .82], [1.4, .76], [1.9, .63], [2.15, .52], [2.27, .4]];
    const zs = [-2.25, -2.2, -2.1, -1.95]; for (let z = -1.85; z <= 1.87; z += .093) zs.push(z); zs.push(1.95, 2.05, 2.15, 2.22, 2.27);
    loft(paint, zs.map(z => [z, lerp(wT, z), .17 + (z > 2.0 ? (z - 2.0) * .45 : 0) + (z < -2.0 ? (-2.0 - z) * .5 : 0), lerp(tT, z)]), [.55, .3, .12], { arch });
    // glasshouse and roof
    loft(oven, [[-1.35, .5, .86, .94], [-1.0, .68, .85, 1.07], [-.55, .74, .82, 1.19], [-.1, .74, .8, 1.22], [.3, .73, .78, 1.17], [.7, .72, .77, 1.0], [1.02, .66, .76, .83]], [.75, .5, .3]);
    loft(paint, [[-.8, .3, 1.1, 1.16], [-.55, .48, 1.17, 1.2], [-.1, .5, 1.2, 1.235], [.2, .45, 1.17, 1.2], [.34, .3, 1.15, 1.165]], [.7, .7, 0]);
    // wheels
    for (const x of [-1, 1]) for (const z of [-1.38, 1.4]) { const pts = []; for (let i = 0; i <= 12; i++) { const a = .12 + i / 12 * (PI - .24); pts.push([x * (lerp(wT, z + Math.cos(a) * .44) - .012), .34 + Math.sin(a) * .415, z + Math.cos(a) * .44]); } k.tube('blackMetal', pts, .022, { seg: 6, tseg: 24 }); }
    for (const x of [-1, 1]) for (const z of [-1.38, 1.4]) {
      k.geo('rubber', new THREE.TorusGeometry(.265, .085, 10, 36), x * .84, .35, z, { ry: PI / 2, sz: 1.35 });
      k.cyl('blackMetal', .24, .24, .2, x * .83, .25, z, { rz: PI / 2, seg: 28 });
      k.geo('chrome', new THREE.TorusGeometry(.215, .014, 6, 36), x * .945, .35, z, { ry: PI / 2 });
      for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI + .3; for (const d of [-.09, .09]) k.rod('chrome', .012, x * .945, .35, z, x * .94, .35 + Math.sin(a + d) * .21, z + Math.cos(a + d) * .21, { seg: 6 }); }
      k.cyl('blackMetal', .045, .045, .03, x * .95, .35 - .015, z, { rz: PI / 2, seg: 14 });
      k.box('red', .03, .13, .07, x * .9, .42, z - .1, { r: .012, seg: 1 });
    }
    for (const s of [-1, 1]) {
      // headlights, tail lights, mirrors, sills
      k.box('glowWhite', .3, .022, .05, s * .48, .53, 2.165, { ry: s * .45, r: .008 });
      k.box('blackMetal', .34, .06, .04, s * .48, .495, 2.15, { ry: s * .45, r: .012 });
      k.box('glowRed', .46, .022, .03, s * .36, .76, -2.242, { ry: -s * .12 });
      k.rod('blackMetal', .015, s * .82, .87, .72, s * 1.0, .93, .66); k.box(paint, .17, .09, .2, s * 1.03, .9, .65, { r: .04 });
      k.box('blackMetal', .07, .1, 1.8, s * .9, .18, .01, { r: .025, seg: 1 });
      k.box('blackMetal', .012, .006, .2, s * .925, .68, -.3);
      k.cyl('chrome', .055, .055, .08, s * .45, .3 - .04, -2.2, { rx: PI / 2, seg: 16 });
    }
    k.box('blackMetal', 1.3, .08, .25, 0, .18, 2.05, { r: .03 }); k.box('blackMetal', 1.5, .12, .2, 0, .2, -2.12, { r: .03 });
    k.box('lacquerWhite', .42, .1, .012, 0, .48, -2.262);
    k.solid(-1.08, 1.08, -2.3, 2.3, 1.25);
  });
  // ceiling: hexagon LED grid over the car
  const R = .52, hexes = [];
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { const x = -15.35 + c * R * 1.5, z = 2.3 + r * R * 1.732 + (c % 2) * R * .866; if ((c === 0 || c === 3) && r === 3) continue; hexes.push([x, z]); }
  const seen = new Set();
  for (const [x, z] of hexes) for (let i = 0; i < 6; i++) {
    const a = i * PI / 3, b = a + PI / 3, p = [x + Math.cos(a) * R, z + Math.sin(a) * R], q = [x + Math.cos(b) * R, z + Math.sin(b) * R];
    const key = [(p[0] + q[0]).toFixed(1), (p[1] + q[1]).toFixed(1)].join(); if (seen.has(key)) continue; seen.add(key);
    kit.rod('glowWhite', .013, p[0], CY - .02, p[1], q[0], CY - .02, q[1], { seg: 6 });
  }
  for (const x of [-15.1, -13.2]) for (const z of [2.6, 4.2, 5.8]) kit.lamp(x, CY - .3, z, 7, 'white');
  lights([-17, -11], [1.6, 4.2, 6.8], 6);
}
