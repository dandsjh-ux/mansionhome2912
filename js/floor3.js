import * as THREE from 'three';
import { plant } from './plants.js';

// Top floor: gym, roof terrace, sky lounge, top landing, games room.
// Convention for furniture functions: the front faces +Z, origin on the floor.
export function build(ctx) {
  const { kit, M, floorY, env } = ctx;
  const Y = floorY(2), CH = 3.6, PI = Math.PI;
  const at = (x, z, ry, fn) => kit.at(x, Y, z, ry, fn);
  const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
  let seed = 7; const rnd = (a = 1, b = 0) => { seed = (seed * 16807) % 2147483647; return b + (seed / 2147483647) * (a - b); };

  // ---------- shared one-off materials
  const teak = M.color('#4b3b2e', .6), stone = M.color('#3a3b3e', .45), cream = M.color('#d9d3c7', .9);
  const spine = [M.color('#6d2f2b', .7), M.color('#26404f', .7), M.color('#b59a5e', .7), M.color('#3f5143', .7), M.color('#d8d3c8', .7), M.color('#2a2a2d', .7)];
  const liquor = [M.color('#5a2c10', .08, .2), M.color('#1d3b2a', .08, .2), M.color('#a9a9a2', .06, .4)];

  const art = (w, h, kind) => M.picture(Math.round(w * 320), Math.round(h * 320), (g, W, H) => {
    g.fillStyle = kind === 1 ? '#111214' : '#ebe8e2'; g.fillRect(0, 0, W, H);
    const ink = kind === 1 ? '#e9e5dc' : '#141416';
    if (kind === 2) { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#d9d9d6'); gr.addColorStop(.62, '#6e7074'); gr.addColorStop(1, '#101113'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(12,13,15,.85)'; for (let l = 0; l < 3; l++) { g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += W / 24) g.lineTo(x, H * (.68 + l * .09) + Math.sin(x * .013 * (l + 1) + l) * H * .06); g.lineTo(W, H); g.globalAlpha = .45; g.fill(); } g.globalAlpha = 1; return; }
    const blob = (x, y, rx, ry, col, al) => { g.globalAlpha = al; g.fillStyle = col; g.beginPath();
      for (let i = 0; i <= 40; i++) { const t = i / 40 * Math.PI * 2, r = 1 + Math.sin(t * 3 + x) * .12 + rnd(.05, -.05); g.lineTo(x + Math.cos(t) * rx * r, y + Math.sin(t) * ry * r); } g.fill(); };
    blob(W * .34, H * .52, W * .2, H * .33, ink, .94); blob(W * .56, H * .62, W * .22, H * .2, '#8b8a87', .6); blob(W * .48, H * .3, W * .13, H * .14, '#b9b5ac', .55);
    g.globalAlpha = 1; g.strokeStyle = ink; g.lineWidth = Math.max(2, H * .006); g.beginPath(); g.moveTo(W * .08, H * .74); g.bezierCurveTo(W * .35, H * .66, W * .6, H * .84, W * .93, H * .2); g.stroke();
    for (let i = 0; i < 900; i++) { g.globalAlpha = rnd(.25); g.fillStyle = i % 2 ? '#fff' : '#000'; g.fillRect(rnd(W), rnd(H), 2, 2); }
    g.globalAlpha = 1; g.fillStyle = '#b08d52'; g.beginPath(); g.arc(W * .7, H * .36, H * .09, 0, 7); g.fill();
  }, { rough: .75 });
  const artWide = art(2.4, 1.1, 0), artDark = art(1.3, 1.7, 1), artMist = art(1.6, 1.0, 2);
  const framed = (mat, w, h, x, y, z, ry) => kit.at(x, y, z, ry, k => {
    k.box('blackMetal', w + .07, h + .07, .03, 0, -h / 2 - .035, .015);
    k.plane(mat, w, h, 0, 0, .034);
  });
  const uvPlane = (mat, w, h, x, y, z, u0, v0, u1, v1, o) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0)); kit.geo(mat, g, x, y, z, o); };
  const rug = (mat, x0, x1, z0, z1, y = .004) => kit.box(mat, x1 - x0, .012, z1 - z0, (x0 + x1) / 2, Y + y, (z0 + z1) / 2);
  const books = (k, x, y, z, n, o = {}) => { let h = 0; for (let i = 0; i < n; i++) { const t = rnd(.045, .025); k.box(spine[(rnd(6) | 0) % 6], rnd(.28, .2), t, rnd(.2, .15), x, y + h, z, { ry: (o.ry || 0) + rnd(.15, -.15), r: .004, seg: 1 }); h += t; } return h; };
  const vase = (k, x, y, z, s = 1, mat = 'ceramic') => k.lathe(mat, [[0, 0], [.05, 0], [.085, .05], [.09, .13], [.055, .22], [.03, .27], [.042, .3]].map(p => [p[0] * s, p[1] * s]), x, y, z, { seg: 18 });
  const cushion = (k, mat, w, x, y, z, ry = 0, rx = -.28) => k.box(mat, w, w * .82, .14, x, y, z, { r: .065, ry, rx, seg: 2 });

  // ======================================================== GYM
  kit.zone('gym');
  const beltTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#141416'; g.fillRect(0, 0, 64, 256); for (let y = 0; y < 256; y += 16) { g.fillStyle = y % 64 ? '#222326' : '#3a3c41'; g.fillRect(0, y, 64, 3); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = t.wrapS = THREE.RepeatWrapping; return t; })();
  const consoleArt = () => M.picture(256, 144, (g, W, H) => { g.fillStyle = '#06131c'; g.fillRect(0, 0, W, H); g.strokeStyle = '#4fd2ff'; g.lineWidth = 3; g.beginPath();
    for (let x = 8; x < W - 8; x += 8) g.lineTo(x, 92 - Math.sin(x * .05) * 18 - Math.sin(x * .17) * 5); g.stroke();
    g.fillStyle = '#e8f6ff'; g.font = '600 26px sans-serif'; g.fillText('12.4 km/h', 12, 34); g.font = '18px sans-serif'; g.fillText('HR 132   24:18', 12, 128); }, { glow: 1 });

  function treadmill(k, run) {
    for (const s of [-1, 1]) { k.box('blackMetal', .14, .13, 1.9, s * .35, .05, -.05, { r: .03 }); k.box('rubber', .11, .012, 1.5, s * .35, .18, -.18);
      k.box('steel', .012, .02, 1.7, s * .424, .12, -.1);
      for (const z of [-.95, .8]) k.cyl('rubber', .05, .05, .05, s * .35, 0, z, { seg: 12 }); }
    k.box('blackMetal', .56, .07, 1.7, 0, .06, -.1);
    k.box('plasticBlack', .86, .26, .42, 0, .05, .84, { r: .1 });
    k.box('chrome', .5, .012, .012, 0, .24, 1.055);
    k.cyl('chrome', .045, .045, .56, 0, .085, -.97, { rz: PI / 2, seg: 14, sy: 1 });
    for (const s of [-1, 1]) {
      k.tube('blackMetal', [[s * .36, .2, .84], [s * .38, .75, .9], [s * .37, 1.22, .82], [s * .3, 1.34, .76]], .035, { seg: 10, tseg: 14 });
      k.tube('chrome', [[s * .38, 1.0, .86], [s * .39, 1.02, .5], [s * .39, .96, .18]], .022, { seg: 10, tseg: 12 });
      k.cyl('rubber', .028, .028, .2, s * .39, .86, .3, { rx: PI / 2, seg: 10 });
    }
    k.box('plasticBlack', .72, .09, .17, 0, 1.2, .8, { r: .04 });
    k.box('lacquerBlack', .52, .32, .045, 0, 1.3, .82, { r: .015, rx: -.42 });
    const sm = consoleArt(); sm.emissiveIntensity = .15;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(.45, .25), sm); scr.rotation.set(.42, PI, 0, 'XYZ'); scr.position.set(0, 1.46, .785); k.add(scr);
    k.rod('chrome', .014, -.2, 1.25, .71, .2, 1.25, .71);
    const bg = new THREE.PlaneGeometry(.55, 1.58); bg.rotateX(-PI / 2);
    const tex = beltTex.clone(); tex.needsUpdate = true; tex.repeat.set(1, 1.6);
    const belt = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ map: tex, roughness: .9 })); belt.position.set(0, .165, -.14); belt.receiveShadow = true; k.add(belt);
    k.solid(-.45, .45, -1.05, 1.08, 1.4);
    let on = false, v = 0;
    k.interact(0, 1.2, .35, 1.7, () => on ? 'Stop treadmill' : 'Start treadmill', () => { on = !on; sm.emissiveIntensity = on ? 1.5 : .15; });
    k.update(dt => { v += ((on ? 1.6 : 0) - v) * Math.min(1, dt * 1.2); if (v > .01) tex.offset.y = (tex.offset.y - v * dt) % 1; });
  }
  at(-12.3, -6.25, PI, k => treadmill(k));
  at(-10.9, -6.25, PI, k => treadmill(k));

  // elliptical
  at(-9.3, -6.3, PI, k => {
    k.box('blackMetal', .5, .06, 1.6, 0, .02, 0, { r: .02 });
    for (const z of [-.75, .75]) k.cyl('rubber', .04, .04, .7, 0, .01, z, { rz: PI / 2, seg: 10 });
    k.cyl('plasticBlack', .3, .3, .2, 0, .12, .48, { rz: PI / 2, seg: 28 });
    for (const s of [-1, 1]) { k.cyl('chrome', .2, .2, .012, s * .106, .12 + .09, .48, { rz: PI / 2, seg: 24 }); k.cyl('blackMetal', .06, .06, .02, s * .12, .34 - .05, .48, { rz: PI / 2, seg: 12 });
      k.rod('chrome', .022, s * .17, .34 + s * .1, .42, s * .17, .2 - s * .03, -.55);
      k.box('rubber', .15, .045, .38, s * .18, .24 - s * .02, -.4, { r: .02 });
      k.tube('blackMetal', [[s * .17, .3 + s * .1, .35], [s * .27, .8, .55 + s * .05], [s * .28, 1.25, .45 + s * .14], [s * .24, 1.55, .25 + s * .2]], .022, { tseg: 14 });
      k.rod('rubber', .03, s * .265, 1.37, .39 + s * .17, s * .243, 1.53, .27 + s * .2); }
    k.tube('blackMetal', [[0, .3, .62], [0, .9, .72], [0, 1.3, .6]], .045, { tseg: 12, seg: 10 });
    k.box('lacquerBlack', .34, .22, .04, 0, 1.3, .58, { r: .02, rx: -.45 }); k.plane('glowBlue', .2, .07, 0, 1.43, .545, { ry: PI, rx: .45 });
    k.solid(-.4, .4, -.85, .85, 1.6);
  });
  // upright bike
  at(-7.85, -6.4, PI, k => {
    for (const z of [-.5, .5]) k.box('blackMetal', .55, .06, .1, 0, 0, z, { r: .028 });
    k.rod('blackMetal', .04, 0, .06, -.5, 0, .06, .5);
    k.cyl('blackMetal', .26, .26, .09, 0, .08, .24, { rz: PI / 2, seg: 30 });
    for (const s of [-1, 1]) { k.cyl('chrome', .17, .17, .01, s * .052, .17, .24, { rz: PI / 2, seg: 24 }); k.rod('steel', .014, s * .07, .34, .02, s * .1, .2, .1); k.box('rubber', .1, .03, .12, s * .15, .18, .1, { r: .012, seg: 1 }); }
    k.rod('blackMetal', .045, 0, .2, .2, 0, .8, -.32); k.rod('chrome', .028, 0, .76, -.29, 0, .96, -.33);
    k.box('leatherBlack', .16, .06, .3, 0, .95, -.34, { r: .03 });
    k.rod('blackMetal', .04, 0, .25, .3, 0, 1.08, .42);
    k.tube('chrome', [[-.24, 1.14, .24], [-.24, 1.08, .46], [0, 1.08, .48], [.24, 1.08, .46], [.24, 1.14, .24]], .018, { tseg: 24 });
    for (const s of [-1, 1]) k.rod('rubber', .025, s * .24, 1.13, .27, s * .24, 1.09, .39);
    k.box('lacquerBlack', .2, .14, .035, 0, 1.14, .46, { r: .012, rx: -.5 });
    k.solid(-.3, .3, -.6, .6, 1.2);
  });

  // power rack with barbell
  const plate = (k, x, y, z, r, t, ry = 0) => { k.cyl('rubber', r, r, t, x, y - t / 2, z, { rz: PI / 2, ry, seg: 28 }); k.cyl('chrome', .055, .055, t + .006, x, y - t / 2 - .003, z, { rz: PI / 2, ry, seg: 16 }); };
  const barbell = (k, y, z) => {
    k.rod('chrome', .0145, -.66, y, z, .66, y, z);
    for (const s of [-1, 1]) { k.rod('chrome', .025, s * .66, y, z, s * 1.08, y, z); k.rod('steel', .04, s * .65, y, z, s * .68, y, z);
      plate(k, s * .73, y, z, .225, .07); plate(k, s * .81, y, z, .225, .05); plate(k, s * .87, y, z, .17, .04); k.rod('blackMetal', .034, s * .9, y, z, s * .95, y, z); }
  };
  at(-11.4, 4.8, 0, k => {
    for (const x of [-.6, .6]) { for (const z of [-.6, .6]) k.box('blackMetal', .075, 2.3, .075, x, 0, z, { r: .012, seg: 1 });
      for (const y of [.02, 2.23]) k.box('blackMetal', .07, .07, 1.2, x, y, 0, { r: .012, seg: 1 });
      k.box('blackMetal', .05, .05, 1.3, x * .99, .62, .05); k.box('steel', .05, .07, .1, x * .93, 1.3, .66, { r: .01, seg: 1 });
      for (let i = 0; i < 9; i++) k.box('chrome', .078, .018, .006, x, .6 + i * .17, .636);
      for (const [y, r] of [[.45, .2], [.95, .16]]) { k.rod('chrome', .025, x, y, -.6, x * 1.45, y, -.6); plate(k, x * 1.25, y, -.6, r, .06); plate(k, x * 1.36, y, -.6, r, .045); } }
    k.box('blackMetal', 1.2, .07, .07, 0, 2.23, -.6); k.rod('chrome', .018, -.6, 2.28, .6, .6, 2.28, .6);
    barbell(k, 1.385, .66);
    k.box('rubber', 1.9, .014, 1.9, 0, .001, .05);
    k.solid(-.95, .95, -.65, .8, 2.3);
  });

  // adjustable bench (head at -Z)
  function bench(k) {
    for (const z of [-.5, .55]) k.box('blackMetal', .46, .05, .09, 0, 0, z, { r: .02, seg: 1 });
    k.rod('blackMetal', .032, 0, .05, -.5, 0, .05, .55); k.rod('blackMetal', .03, 0, .05, .3, 0, .4, .25); k.rod('blackMetal', .03, 0, .05, -.45, 0, .4, -.1); k.rod('blackMetal', .025, 0, .4, -.15, 0, .4, .45);
    k.box('leatherBlack', .3, .085, .42, 0, .4, .3, { r: .035 });
    k.box('leatherBlack', .29, .085, .82, 0, .615, -.29, { r: .035, rx: .55 });
    k.rod('steel', .014, 0, .2, -.34, 0, .6, -.36);
    k.solid(-.25, .25, -.65, .6, .9);
  }
  at(-7.6, 2.7, -PI / 2, bench);
  at(-7.6, 4.6, -PI / 2, bench);

  // dumbbell rack against the mirror
  at(-6.0, 3.6, -PI / 2, k => {
    for (const x of [-1.7, 0, 1.7]) { k.box('blackMetal', .07, .75, .07, x, 0, -.17); k.box('blackMetal', .07, .42, .07, x, 0, .2); k.box('blackMetal', .07, .05, .5, x, 0, 0); }
    for (const [y, z] of [[.34, .1], [.68, -.1]]) {
      k.box('blackMetal', 3.5, .035, .03, 0, y, z - .11, { r: .01, seg: 1 }); k.box('blackMetal', 3.5, .035, .03, 0, y, z + .11, { r: .01, seg: 1 });
      for (let i = 0; i < 9; i++) { const x = -1.52 + i * .38, r = .058 + i * .0055 + (y > .5 ? 0 : .008), cy = y + .035 + r * .87;
        k.rod('chrome', .015, x, cy, z - .09, x, cy, z + .09);
        for (const s of [-1, 1]) { k.cyl('rubber', r, r, .07, x, cy - .035, z + s * .12, { rx: PI / 2, seg: 6 }); k.cyl('chrome', r * .34, r * .34, .006, x, cy - .003, z + s * .159, { rx: PI / 2, seg: 10 }); } }
    }
    k.solid(-1.8, 1.8, -.25, .27, .9);
  });
  // mirror wall with slim frame
  kit.mirror(6, 2.7, -5.59, Y + 1.55, 4, -PI / 2, 'gym');
  for (const z of [.985, 7.015]) kit.box('blackMetal', .03, 2.76, .03, -5.59, Y + .17, z);
  for (const y of [.17, 2.9]) kit.box('blackMetal', .03, .03, 6.06, -5.59, Y + y, 4);

  // cable crossover on the south wall
  at(-9.6, 7.45, PI, k => {
    for (const s of [-1, 1]) {
      for (const x of [-.2, .2]) k.box('blackMetal', .07, 2.3, .07, s * 1.3 + x, 0, -.12, { r: .012, seg: 1 });
      k.box('blackMetal', .55, .05, .6, s * 1.3, 0, 0, { r: .015, seg: 1 });
      for (let i = 0; i < 12; i++) k.box(i === 4 ? 'red' : 'steel', .3, .05, .16, s * 1.3, .2 + i * .058, -.12, { r: .006, seg: 1 });
      for (const x of [-.09, .09]) k.rod('chrome', .012, s * 1.3 + x, .05, -.12, s * 1.3 + x, 2.25, -.12);
      k.box('plasticBlack', .36, 1.0, .03, s * 1.3, .12, -.235, { r: .012, seg: 1 });
      k.box('blackMetal', .07, 2.3, .07, s * 1.05, 0, .14, { r: .012, seg: 1 });
      k.cyl('plasticBlack', .06, .06, .035, s * 1.05, 2.0, .22, { rz: PI / 2, seg: 18 });
      k.rod('steel', .004, s * 1.05, 2.06, .24, s * .9, 1.15, .36); k.rod('steel', .004, s * 1.05, 2.06, .2, s * 1.3, 2.25, -.1); k.rod('steel', .004, s * 1.3, 2.25, -.12, s * 1.3, .9, -.12);
      k.tube('chrome', [[s * .9, 1.15, .36], [s * .84, 1.02, .36], [s * .9, .97, .36], [s * .96, 1.02, .36], [s * .9, 1.15, .36]], .008, { tseg: 16, seg: 6 });
      k.rod('rubber', .018, s * .84, .985, .36, s * .96, .985, .36);
    }
    k.box('blackMetal', 3.0, .09, .09, 0, 2.3, -.12, { r: .015, seg: 1 });
    k.rod('chrome', .018, -.6, 2.22, .02, .6, 2.22, .02);
    k.solid(-1.6, 1.6, -.3, .42, 2.4);
  });

  // rowing machine
  at(-12.6, .5, 0, k => {
    k.box('steel', .09, .06, 1.75, 0, .3, -.15, { r: .02 }); k.box('blackMetal', .5, .05, .09, 0, 0, -.98, { r: .02, seg: 1 }); k.rod('blackMetal', .025, 0, .02, -.98, 0, .3, -.98);
    k.box('blackMetal', .55, .05, .09, 0, 0, .95, { r: .02, seg: 1 }); k.rod('blackMetal', .04, 0, .03, .95, 0, .36, .7);
    k.cyl('plasticBlack', .28, .28, .2, 0, .17, .88, { rz: PI / 2, seg: 30, sy: 1 });
    for (const s of [-1, 1]) { k.cyl('chrome', .1, .1, .008, s * .105, .35, .88, { rz: PI / 2, seg: 20 }); k.box('rubber', .13, .04, .3, s * .15, .34, .55, { r: .015, seg: 1, rx: -.7 }); }
    k.box('leatherBlack', .28, .07, .24, 0, .38, -.45, { r: .03 });
    k.rod('rubber', .022, -.27, .55, .5, .27, .55, .5); k.rod('steel', .005, 0, .55, .5, 0, .42, .8);
    k.rod('blackMetal', .015, 0, .4, .95, 0, .85, .72); k.box('lacquerBlack', .18, .13, .03, 0, .83, .71, { r: .012, seg: 1, rx: .35 });
    k.solid(-.35, .35, -1.05, 1.15, .7);
  });

  // kettlebell rack
  at(-5.85, -6.3, -PI / 2, k => {
    for (const x of [-.8, .8]) k.box('blackMetal', .06, .5, .4, x, 0, 0, { r: .01, seg: 1 });
    for (const y of [.12, .48]) k.box('blackMetal', 1.66, .03, .4, 0, y, 0, { r: .01, seg: 1 });
    for (const y of [.15, .51]) for (let i = 0; i < 5; i++) { const r = .075 + i * .009, x = -.62 + i * .31;
      k.ball('rubber', r, x, y + r * .88, 0, { seg: 14, sy: .93 });
      k.tube('blackMetal', [[x - r * .6, y + r * 1.45, 0], [x - r * .55, y + r * 2.15, 0], [x, y + r * 2.35, 0], [x + r * .55, y + r * 2.15, 0], [x + r * .6, y + r * 1.45, 0]], .017, { tseg: 14, seg: 6 }); }
    k.solid(-.85, .85, -.22, .22, .8);
  });
  // water station and towels
  at(-5.87, -3.9, -PI / 2, k => {
    k.box('lacquerBlack', 1.5, .84, .5, 0, .06, 0, { r: .012 }); k.box('blackMetal', 1.42, .06, .42, 0, 0, 0);
    k.box('marbleWhite', 1.56, .04, .55, 0, .9, 0, { r: .008, seg: 1 });
    for (const x of [-.37, 0, .37]) k.box('blackMetal', .006, .76, .004, x, .1, .252);
    k.box('plasticBlack', .3, .42, .28, -.45, .94, -.08, { r: .06 }); k.cyl('glass', .11, .11, .3, -.45, 1.36, -.08); k.cyl('water', .1, .1, .2, -.45, 1.37, -.08);
    k.box('chrome', .03, .06, .08, -.45, 1.18, .08); k.box('glowBlue', .08, .012, .004, -.45, 1.28, .063);
    for (let i = 0; i < 4; i++) { k.cyl('glass', .032, .036, .11, -.12 + i * .085, .94, .08, { seg: 12 }); }
    for (const [x, y, z] of [[.3, 1.0, 0], [.45, 1.0, 0], [.6, 1.0, 0], [.375, 1.125, 0], [.525, 1.125, 0], [.45, 1.25, 0]]) k.cyl('linen', .068, .068, .32, x, y - .16, z, { rx: PI / 2, seg: 16 });
    framed(artMist, 1.4, .8, 0, 2.05, -.27, 0);
    k.solid(-.8, .8, -.3, .3, 1.3);
  });
  // punch bag
  at(-12.85, 6.9, 0, k => {
    k.lathe('leatherBlack', [[0, 0], [.13, .005], [.18, .06], [.185, 1.02], [.17, 1.1], [0, 1.13]], 0, .55, 0, { seg: 26 });
    for (const y of [.75, 1.45]) k.cyl('leatherWhite', .188, .188, .045, 0, y, 0, { open: true, seg: 26 });
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; k.rod('steel', .008, Math.sin(a) * .14, 1.66, Math.cos(a) * .14, 0, 2.1, 0, { seg: 6 }); }
    k.rod('steel', .012, 0, 2.08, 0, 0, CH, 0); k.cyl('blackMetal', .08, .08, .03, 0, CH - .03, 0);
    k.solid(-.22, .22, -.22, .22, 1.8);
  });
  // wall bars + pull-up beam on the solid west wall
  at(-13.82, 3.3, PI / 2, k => {
    for (const x of [-.95, 0, .95]) k.box('teak' in M ? 'teak' : teak, .07, 2.6, .09, x, 0, .05, { r: .018, seg: 1 });
    for (let i = 0; i < 15; i++) k.rod(teak, .02, -.95, .22 + i * .162, .1, .95, .22 + i * .162, .1, { seg: 8 });
    for (const x of [-.6, .6]) k.rod('blackMetal', .025, x, 2.65, 0, x, 2.75, .55);
    k.rod('chrome', .018, -.75, 2.75, .55, .75, 2.75, .55);
    k.solid(-1, 1, 0, .2, 2.6);
  });
  // yoga mats, rolls and gym ball
  [['fabricBlack', -10.8], ['fabricGrey', -9.75], ['fabricBlack', -8.7]].forEach(([m, x]) => kit.box(m, .66, .012, 1.85, x, Y + .002, -2.6, { r: .005, seg: 1 }));
  at(-7.6, -2.5, 0, k => { k.ball('fabricGrey', .33, 0, .33, 0, { seg: 26 }); k.solid(-.33, .33, -.33, .33, .66); });
  at(-7.0, 7.55, 0, k => {                       // towel bench
    for (const x of [-.55, .55]) k.box('blackMetal', .06, .42, .34, x, 0, 0, { r: .012, seg: 1 });
    k.box(teak, 1.3, .05, .4, 0, .42, 0, { r: .012, seg: 1 });
    for (const [x, y] of [[-.4, .545], [-.25, .545], [-.1, .545], [-.325, .67], [-.175, .67]]) k.cyl('linen', .072, .072, .32, x, y - .16, 0, { rx: PI / 2, seg: 18 });
    k.box('fabricCharcoal', .36, .09, .3, .34, .47, 0, { r: .03 }); k.cyl('plasticBlack', .035, .035, .2, .58, .47, .05, { seg: 12 });
    k.solid(-.66, .66, -.22, .22, .75);
  });
  at(-13.4, -7.4, 0, k => plant(k, 'fiddle', 0, 0, 0, { h: 1.35, pot: 'black', seed: 3 }));
  framed(artDark, .9, 1.2, -13.83, Y + 1.8, 5.45, PI / 2);
  // ceiling: geometric LED lines + downlights
  const frame = (x0, x1, z0, z1, I) => { const y = Y + CH - .028;
    kit.strip(x0, y, z0, x1, y, z0, I, 'glowWhite', .028); kit.strip(x0, y, z1, x1, y, z1, I, 'glowWhite', .028);
    kit.strip(x0, y, z0 + .015, x0, y, z1 - .015, I, 'glowWhite', .028); kit.strip(x1, y, z0 + .015, x1, y, z1 - .015, I, 'glowWhite', .028); };
  frame(-12.9, -6.6, -6.8, -1.6, 1.6); frame(-11.9, -7.6, -5.8, -2.6, 1.0); frame(-12.9, -6.6, .4, 6.8, 1.6);
  kit.strip(-9.75, Y + CH - .028, -1.55, -9.75, Y + CH - .028, .35, 1, 'glowWhite', .028);
  for (const [x, z] of [[-13, -.6], [-6.5, -.6], [-9.75, 1.8], [-9.75, 5.4], [-9.75, -4.2]]) kit.downlight(x, Y + CH, z, 7);

  // ======================================================== ROOF TERRACE
  kit.zone('out:roofdeck');
  function daybed(k) {                                   // head at +Z, looks toward -Z
    for (const x of [-.48, .48]) for (const z of [-.92, .92]) k.box('blackMetal', .06, .2, .06, x, 0, z);
    k.box(teak, 1.1, .1, 2.05, 0, .18, 0, { r: .02 });
    k.box('fabricWhite', 1.02, .17, 1.96, 0, .28, 0, { r: .065 });
    k.box('fabricWhite', 1.0, .16, .68, 0, .55, .68, { r: .07, rx: -.6 });
    cushion(k, 'fabricCharcoal', .45, -.24, .62, .5, .1, -.55); cushion(k, 'linen', .4, .25, .6, .46, -.15, -.6);
    k.box('knit', 1.06, .03, .42, 0, .44, -.6, { r: .012, ry: .04 });
    k.solid(-.57, .57, -1.05, 1.05, .75);
  }
  at(-16.95, 4.7, 0, daybed); at(-15.25, 4.7, 0, daybed);
  const lantern = (k, x, z, s = 1) => {
    k.box('blackMetal', .24 * s, .035, .24 * s, x, 0, z, { r: .008, seg: 1 }); k.box('blackMetal', .24 * s, .03, .24 * s, x, .42 * s, z, { r: .008, seg: 1 });
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('blackMetal', .014, .42 * s, .014, x + a * .105 * s, .02, z + b * .105 * s);
    k.cyl('cream' in M ? 'cream' : cream, .045 * s, .045 * s, .16 * s, x, .035, z, { seg: 14 }); k.ball('glowWarm', .018, x, .06 + .16 * s, z, { sy: 1.8, seg: 8 });
    k.tube('blackMetal', [[x - .06 * s, .45 * s, z], [x, .53 * s, z], [x + .06 * s, .45 * s, z]], .008, { tseg: 10, seg: 6 });
    k.lamp(x, .25 * s, z, 2.5);
  };
  at(0, 0, 0, k => { lantern(k, -16.1, 6.35); lantern(k, -17.55, 3.2, 1.3); lantern(k, -14.45, 6.3); lantern(k, -17.5, -1.9); lantern(k, -17.45, -2.3, .75); });
  at(-16.1, 3.35, 0, k => { k.cyl('blackMetal', .025, .025, .42, 0, 0, 0); k.cyl('blackMetal', .18, .18, .02, 0, 0, 0); k.cyl('marbleWhite', .3, .3, .03, 0, .42, 0, { seg: 28 });
    for (const x of [-.09, .1]) { k.cyl('glass', .035, .03, .12, x, .45, .02, { seg: 12 }); } books(k, 0, .45, -.13, 2); });
  const planter = (x, z, w, d, kind, h) => at(x, z, 0, k => {
    k.box('charcoalDark', w, .45, d, 0, 0, 0, { r: .015, seg: 1 }); k.box('soil', w - .08, .02, d - .08, 0, .44, 0);
    const n = Math.round(Math.max(w, d) / .5);
    for (let i = 0; i < n; i++) plant(k, kind, w > d ? -w / 2 + (i + .5) * w / n : 0, .45, w > d ? 0 : -d / 2 + (i + .5) * d / n, { h, pot: null, seed: i + 3 });
    k.solid(-w / 2, w / 2, -d / 2, d / 2, .9);
  });
  planter(-17.65, .2, .42, 3.2, 'grass', .55); planter(-17.65, 6.2, .42, 2.6, 'lavender', .5); planter(-15.9, 7.65, 2.6, .42, 'grass', .7); planter(-16.3, -7.65, 2.4, .42, 'lavender', .45);
  // yoga platform
  kit.box(teak, 2.7, .02, 2.5, -16.1, Y + .001, -.2);
  for (let i = 0; i < 18; i++) kit.box('blackMetal', 2.7, .004, .008, -16.1, Y + .022, -1.42 + i * .143);
  for (const x of [-16.6, -15.55]) kit.box('fabricCharcoal', .65, .012, 1.85, x, Y + .027, -.2, { r: .005, seg: 1 });
  at(-15.0, 1.35, 0, k => { k.cyl('fabricGrey', .07, .07, .6, 0, -.23, 0, { rz: PI / 2, seg: 14 }); k.box('knit', .23, .09, .16, -.7, 0, 0, { r: .02, seg: 1 }); });
  // telescope pointed at the towers
  at(-16.6, -6.5, 0, k => {
    for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3 + .5; k.rod(teak, .018, Math.sin(a) * .42, 0, Math.cos(a) * .42, 0, 1.18, 0); }
    k.cyl('brass', .05, .05, .09, 0, 1.14, 0);
    k.rod('lacquerWhite', .065, 0, 1.19, .34, 0, 1.56, -.42, { seg: 20 });
    k.rod('brass', .078, 0, 1.51, -.32, 0, 1.6, -.5, { seg: 20 }); k.rod('brass', .072, 0, 1.19, .34, 0, 1.23, .26, { seg: 20 }); k.rod('blackMetal', .025, 0, 1.15, .42, 0, 1.2, .32);
    k.rod('brass', .022, 0, 1.33, .2, 0, 1.47, -.06);
    k.solid(-.35, .35, -.45, .45, 1.6);
  });
  at(-14.55, 2.6, 0, k => { plant(k, 'olive', 0, 0, 0, { h: 1.4, pot: 'black', seed: 8 }); k.solid(-.25, .25, -.25, .25, 1.4); });

  // ======================================================== SKY LOUNGE
  kit.zone('lounge');
  const C = [-1.8, -4.7];
  const sector = (r0, r1, a0, a1, n = 18) => { const p = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push([Math.sin(a) * r1, Math.cos(a) * r1]); }
    for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; p.push([Math.sin(a) * r0, Math.cos(a) * r0]); } return p; };
  function curvedSofa(mid, span) {
    at(C[0], C[1], 0, k => {
      const a0 = mid - span / 2, a1 = mid + span / 2;
      k.extrude('blackMetal', sector(1.62, 2.34, a0 + .04, a1 - .04), .09, 0, 0, 0, { flat: true });
      k.extrude('velvetBlack', sector(1.48, 2.45, a0, a1), .22, 0, .08, 0, { flat: true, bevel: .045 });
      k.extrude('velvetBlack', sector(2.18, 2.45, a0, a1), .46, 0, .27, 0, { flat: true, bevel: .09 });
      for (let i = 0; i < 3; i++) { const b0 = a0 + span * i / 3 + .006, b1 = a0 + span * (i + 1) / 3 - .006;
        k.extrude('fabricCharcoal', sector(1.47, 2.2, b0, b1, 8), .17, 0, .29, 0, { flat: true, bevel: .06 });
        k.extrude('fabricCharcoal', sector(1.99, 2.23, b0 + .012, b1 - .012, 8), .34, 0, .45, 0, { flat: true, bevel: .09 }); }
      const piping = (r, y) => k.tube('fabricGrey', [...Array(17)].map((_, i) => { const a = a0 + .03 + (span - .06) * i / 16; return [Math.sin(a) * r, y, Math.cos(a) * r]; }), .007, { tseg: 48, seg: 5 });
      piping(2.24, .725); piping(1.5, .452);
      for (const [t, m] of [[.09, 'linen'], [.17, 'knit'], [.86, 'velvetBlack']]) { const a = a0 + span * t, r = 1.9; cushion(k, m, .44, Math.sin(a) * r, .45, Math.cos(a) * r, a + PI + rnd(.2, -.2)); }
      for (let i = 0; i < 6; i++) { const a = a0 + span * (i + .5) / 6, x = Math.sin(a) * 1.98, z = Math.cos(a) * 1.98; k.solid(x - .4, x + .4, z - .4, z + .4, .75); }
    });
  }
  curvedSofa(0, 1.36); curvedSofa(PI / 2, 1.28);
  kit.cyl('rugWhite', 2.62, 2.62, .012, C[0], Y + .004, C[1], { seg: 64 });
  kit.cyl('rugBlack', 2.2, 2.2, .002, C[0], Y + .0162, C[1], { seg: 64 });
  kit.cyl('rugWhite', 2.14, 2.14, .002, C[0], Y + .0186, C[1], { seg: 64 });
  at(C[0], C[1], 0, k => {
    k.lathe('marbleWhite', [[0, .33], [.66, .33], [.69, .345], [.69, .37], [.66, .385], [0, .385]], 0, 0, 0, { seg: 48 });
    k.cyl('blackMetal', .3, .3, .31, 0, .02, 0, { seg: 32 });
    for (let i = 0; i < 30; i++) { const a = i / 30 * PI * 2; k.cyl('lacquerBlack', .022, .022, .31, Math.sin(a) * .305, .02, Math.cos(a) * .305, { seg: 8 }); }
    const h = books(k, -.25, .385, .12, 3, { ry: .4 }); k.ball('brass', .055, -.25, .385 + h + .055, .12, { seg: 14 });
    vase(k, .22, .385, -.22, 1.05, 'ceramicBlack');
    for (let i = 0; i < 5; i++) { const a = -.6 + i * .3; k.tube('bark', [[.22, .66, -.22], [.22 + Math.sin(a) * .14, .9, -.22 + Math.cos(i * 2) * .08], [.22 + Math.sin(a) * .3, 1.05 + rnd(.12), -.22 + Math.cos(i * 2) * .14]], .004, { tseg: 8, seg: 4 }); }
    k.lathe('ceramic', [[0, 0], [.07, 0], [.15, .05], [.17, .07], [.155, .07], [.08, .025], [0, .022]], .18, .385, .25);
    k.solid(-.7, .7, -.7, .7, .45);
  });
  // sculptural armchair
  const shellChair = (k, mat) => {
    k.cyl('blackMetal', .34, .34, .02, 0, 0, 0, { seg: 32 }); k.lathe('blackMetal', [[.12, 0], [.05, .06], [.045, .18]], 0, .015, 0);
    k.lathe(mat, [[0, .18], [.3, .19], [.43, .24], [.45, .3], [.42, .34], [0, .34]], 0, 0, 0, { seg: 36 });
    const g = sector(.36, .48, PI - 1.9, PI + 1.9, 28);
    k.extrude(mat, g, .28, 0, .27, 0, { flat: true, bevel: .055 });
    k.extrude(mat, sector(.37, .47, PI - 1.15, PI + 1.15, 20), .2, 0, .49, 0, { flat: true, bevel: .048 });
    k.extrude(mat, sector(.375, .465, PI - .62, PI + .62, 12), .15, 0, .64, 0, { flat: true, bevel: .044 });
    k.lathe(mat, [[0, 0], [.32, 0], [.355, .035], [.33, .09], [0, .11]], 0, .33, .01, { seg: 30 });
    k.solid(-.5, .5, -.5, .5, .8);
  };
  at(-3.45, -6.55, face(-3.45, -6.55, C[0], C[1]), k => { shellChair(k, 'fabricWhite'); cushion(k, 'fabricBlack', .36, 0, .43, -.24, 0, -.2); });
  at(-2.5, -7.1, 0, k => { k.cyl('blackMetal', .16, .16, .015, 0, 0, 0); k.cyl('blackMetal', .02, .02, .5, 0, 0, 0); k.cyl('marbleBlack', .2, .2, .025, 0, .5, 0, { seg: 28 }); k.cyl('glass', .032, .028, .1, .03, .525, 0, { seg: 12 }); k.solid(-.2, .2, -.2, .2, .55); });

  // linear bio-ethanol fireplace on the west wall
  kit.box('marbleBlack', .04, CH - .02, 4.5, -5.405, Y + .01, -5.0);
  at(-5.385, -5.0, PI / 2, k => {
    k.box('lacquerBlack', 3.9, .34, .42, 0, .1, .21, { r: .008, seg: 1 }); k.box('blackMetal', 3.7, .1, .34, 0, 0, .19);
    k.box('marbleBlack', 4.0, .045, .46, 0, .44, .23, { r: .008, seg: 1 });
    k.box('blackMetal', 3.2, .6, .02, 0, .485, .02); k.box('blackMetal', 3.3, .05, .36, 0, 1.085, .18);
    for (const s of [-1, 1]) k.box('blackMetal', .05, .6, .36, s * 1.625, .485, .18);
    k.box('steel', 2.8, .03, .12, 0, .485, .18, { r: .008, seg: 1 });
    for (let i = 0; i < 46; i++) k.ball('charcoalDark', rnd(.03, .018), rnd(1.5, -1.5), .5, rnd(.3, .22), { seg: 6 });
    k.box('glass', 3.2, .4, .008, 0, .485, .345);
    k.box('glowWarm', 2.7, .008, .03, 0, .515, .18);
    const flame = (phase, s) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: env.time, ph: { value: phase }, s: { value: s } },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform float time, ph, s; varying vec2 v;
        float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+1.),f.x), f.y); }
        void main(){ float t = time + ph; vec2 p = vec2(v.x * s, v.y);
          float a = n(p*vec2(9.,2.4) - vec2(t*.3, t*2.6)), b = n(p*vec2(23.,5.) - vec2(-t*.5, t*4.3));
          float tongue = n(vec2(p.x*6. + sin(t*.8), t*1.4)) * .7 + .3;
          float f = clamp((a*.7 + b*.45) * tongue * 1.9 - v.y * 1.35, 0., 1.);
          f *= smoothstep(0., .08, v.x) * smoothstep(1., .92, v.x) * smoothstep(0., .1, v.y);
          vec3 c = mix(vec3(.9,.16,.01), vec3(1.,.62,.18), smoothstep(.2,.75,f)) + vec3(.6,.5,.35) * smoothstep(.7,1.,f);
          gl_FragColor = vec4(c * f * 1.7, f);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    [[0, 7, .16], [3.7, 9, .2], [8.1, 11, .25]].forEach(([ph, s, z]) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(2.8, .46), flame(ph, s)); p.position.set(0, .73, z); p.renderOrder = 3; k.add(p); });
    for (const x of [-.9, 0, .9]) k.lamp(x, .75, .45, 2.2, [1, .5, .2]);
    framed(artWide, 2.4, 1.1, 0, 2.05, .01, 0);
    vase(k, -1.75, .485, .3, 1.3, 'ceramic'); books(k, 1.77, .485, .27, 2);
    k.solid(-2.05, 2.05, 0, .48, 1.1);
  });
  kit.strip(-5.36, Y + CH - .03, -7.15, -5.36, Y + CH - .03, -2.85, .8);

  // cocktail bar
  kit.box('marbleBlack', .03, 2.5, 3.5, 3.41, Y + .6, -5.9);
  at(3.39, -5.9, -PI / 2, k => {
    k.box('lacquerBlack', 3.3, .9, .3, 0, 0, .15, { r: .01, seg: 1 }); k.box('marbleWhite', 3.34, .035, .33, 0, .9, .165);
    k.box('glowSoft', 2.9, 1.3, .012, 0, 1.15, .022);
    for (const x of [-1.47, -.49, .49, 1.47]) k.box('brass', .025, 1.4, .2, x, 1.1, .11);
    for (const y of [1.14, 1.58, 2.02, 2.46]) k.box('brass', 2.96, .022, .2, 0, y, .11);
    for (const [row, y] of [[0, 1.162], [1, 1.602], [2, 2.042]]) for (let x = -1.34; x < 1.4; x += rnd(.2, .13)) {
      if (Math.abs(Math.abs(x) - .49) < .08) continue;
      const m = liquor[(rnd(3) | 0) % 3], t = rnd(1);
      if (row === 2 && t > .6) { k.cyl('glass', .034, .024, .1, x, y, .12, { seg: 10 }); continue; }
      if (t < .5) k.lathe(m, [[0, 0], [.038, 0], [.038, .19], [.013, .25], [.013, .31], [0, .31]], x, y, .11, { seg: 10 });
      else if (t < .8) { k.box(m, .085, .18, .055, x, y, .11, { r: .018, seg: 1 }); k.cyl('brass', .016, .016, .05, x, y + .18, .11, { seg: 8 }); }
      else { k.ball(m, .06, x, y + .055, .11, { seg: 10, sy: .9 }); k.cyl(m, .012, .012, .1, x, y + .1, .11, { seg: 8 }); k.ball('chrome', .018, x, y + .215, .11, { seg: 8 }); }
    }
    k.lamp(-.9, 1.9, .4, 2.5); k.lamp(.9, 1.9, .4, 2.5);
    k.solid(-1.7, 1.7, 0, .35, 2.6);
  });
  at(2.38, -5.9, -PI / 2, k => {                 // counter, guests on +Z
    k.box('lacquerBlack', 2.9, 1.0, .34, 0, .06, -.05, { r: .012, seg: 1 }); k.box('blackMetal', 2.8, .07, .26, 0, 0, -.06);
    for (let i = 0; i < 48; i++) k.cyl(teak, .026, .026, .96, -1.41 + i * .06, .08, .125, { seg: 8 });
    k.box('marbleBlack', 3.06, .05, .56, 0, 1.06, .03, { r: .012 }); k.box('glowWarm', 2.86, .012, .012, 0, 1.045, .2);
    k.rod('brass', .018, -1.42, .2, .24, 1.42, .2, .24); for (const x of [-1.2, 0, 1.2]) k.rod('brass', .01, x, .2, .12, x, .2, .24);
    k.lathe('chrome', [[0, 0], [.035, 0], [.045, .16], [.028, .19], [.022, .23], [0, .24]], .6, 1.11, -.02, { seg: 14 });
    k.lathe('brass', [[0, 0], [.075, .005], [.095, .18], [.085, .18]], .85, 1.11, -.05, { seg: 16 });
    for (const x of [-.6, -.3]) { k.cyl('glass', .028, .028, .004, x, 1.11, .12, { seg: 12 }); k.cyl('glass', .004, .004, .08, x, 1.11, .12, { seg: 6 }); k.cyl('glass', .008, .055, .06, x, 1.19, .12, { seg: 16, open: true }); }
    k.lamp(0, .9, .4, 1.2);
    k.solid(-1.55, 1.55, -.25, .32, 1.15);
  });
  const stool = k => {
    k.cyl('blackMetal', .2, .2, .018, 0, 0, 0, { seg: 28 }); k.cyl('brass', .028, .028, .74, 0, .015, 0, { seg: 12 });
    k.tube('brass', [...Array(9)].map((_, i) => [Math.sin(i / 8 * PI * 2) * .15, .28, Math.cos(i / 8 * PI * 2) * .15]), .011, { tseg: 32, seg: 6 }); k.rod('brass', .009, -.15, .28, 0, .15, .28, 0);
    k.lathe('leatherBlack', [[0, 0], [.17, 0], [.19, .03], [.175, .075], [0, .085]], 0, .72, 0, { seg: 26 });
    k.extrude('leatherBlack', sector(.15, .195, PI - .9, PI + .9, 12), .16, 0, .84, 0, { flat: true, bevel: .02 });
    for (const s of [-1, 1]) k.rod('brass', .009, s * .1, .77, -.12, s * .1, .87, -.14);
    k.solid(-.2, .2, -.2, .2, .85);
  };
  for (const z of [-6.8, -5.9, -5.0]) at(1.72, z, PI / 2 + rnd(.25, -.25), stool);

  // arc lamp
  at(1.15, -2.3, 0, k => {
    k.lathe('marbleBlack', [[0, 0], [.24, 0], [.25, .02], [.25, .12], [.22, .14], [0, .14]], 0, 0, 0);
    k.tube('brass', [[0, .1, 0], [.02, 1.3, -.02], [-.35, 2.25, -.4], [-1.25, 2.45, -1.15], [-2.15, 2.12, -1.85]], .018, { tseg: 40, seg: 10 });
    k.lathe('blackMetal', [[.3, 0], [.28, .09], [.2, .18], [.08, .23], [0, .24]], -2.2, 1.9, -1.9, { seg: 32 });
    k.lathe('brass', [[.29, .004], [.27, .09], [.19, .175], [0, .2]], -2.2, 1.9, -1.9, { seg: 32 });
    k.ball('glowSoft', .09, -2.2, 1.97, -1.9, { sy: .7, seg: 14 });
    k.lamp(-2.2, 1.8, -1.9, 9);
    k.solid(-.26, .26, -.26, .26, 1.8);
  });
  at(-5.0, -7.45, 0, k => { plant(k, 'monstera', 0, 0, 0, { h: 1.2, pot: 'black', seed: 4 }); k.solid(-.3, .3, -.3, .3, 1.2); });
  at(3.0, -7.5, 0, k => { plant(k, 'snake', 0, 0, 0, { h: 1.0, pot: 'white', seed: 5 }); k.solid(-.25, .25, -.25, .25, 1); });
  for (const [x, z] of [[-4.6, -6.6], [-4.6, -3.4], [-1.8, -7.0], [.6, -6.9], [2.4, -5.9], [1.2, -3.9], [-3.6, -.9], [.4, -.9]]) kit.downlight(x, Y + CH, z, 5.5, 'warm');
  kit.strip(-5.3, Y + CH - .03, -7.82, 3.3, Y + CH - .03, -7.82, .7);

  // ======================================================== TOP LANDING / READING NOOK
  kit.zone('topstair');
  at(3.41, 4.2, -PI / 2, k => {                  // bookshelves along the east side
    const W = 4.6;
    k.box('blackMetal', W, 2.9, .015, 0, 0, .008);
    k.box('lacquerBlack', W, .52, .36, 0, .06, .18, { r: .01, seg: 1 }); k.box('blackMetal', W - .06, .06, .3, 0, 0, .17);
    for (let i = 1; i < 6; i++) k.box('blackMetal', .006, .48, .004, -W / 2 + i * W / 6, .08, .362);
    const ys = [.58, 1.05, 1.52, 1.99, 2.46, 2.9];
    for (const y of ys) k.box('walnut', W, .03, .32, 0, y, .17);
    for (let i = 0; i <= 4; i++) k.box('walnut', .03, 2.33, .32, -W / 2 + .015 + i * (W - .03) / 4, .59, .17);
    ys.slice(0, 5).forEach((y, row) => { for (let c = 0; c < 4; c++) {
      const x0 = -W / 2 + .06 + c * (W - .03) / 4, t = (row * 3 + c * 5) % 7, yy = y + .03;
      let x = x0; const end = x0 + (t < 4 ? .98 : .56);
      while (x < end) { const bw = rnd(.05, .022), bh = rnd(.34, .22); k.box(spine[(rnd(6) | 0) % 6], bw, bh, rnd(.22, .17), x + bw / 2, yy, .14); x += bw + .003; }
      if (t === 4) vase(k, x0 + .8, yy, .18, 1.1, 'ceramic'); if (t === 5) { const h = books(k, x0 + .8, yy, .18, 3); k.ball('brass', .06, x0 + .8, yy + h + .06, .18, { seg: 12 }); }
      if (t === 6) framed(artMist, .26, .3, x0 + .8, yy + .185, .1, 0);
    } });
    k.box('glowWarm', W - .1, .008, .012, 0, 2.885, .29); for (const x of [-1.5, 0, 1.5]) k.lamp(x, 2.7, .55, 1.6);
    k.solid(-W / 2, W / 2, 0, .38, 2.9);
  });
  rug('rugBlack', -.85, 2.35, 4.1, 7.0);
  at(.45, 5.85, face(.45, 5.85, -.3, 2.5), k => {   // lounge chair + ottoman
    shellChair(k, 'leatherTan');
    k.cyl('blackMetal', .2, .2, .015, 0, 0, .85, { seg: 24 }); k.cyl('blackMetal', .03, .03, .26, 0, 0, .85);
    k.lathe('leatherTan', [[0, 0], [.26, 0], [.29, .04], [.27, .11], [0, .13]], 0, .26, .85);
    k.solid(-.3, .3, .55, 1.15, .4);
  });
  at(1.55, 6.3, 0, k => { k.cyl('blackMetal', .17, .17, .015, 0, 0, 0); k.cyl('blackMetal', .016, .016, .52, 0, 0, 0); k.cyl('marbleWhite', .22, .22, .028, 0, .52, 0, { seg: 28 });
    books(k, -.05, .548, .03, 2); k.lathe('ceramicBlack', [[0, 0], [.035, 0], [.045, .08], [.038, .08]], .1, .548, -.07, { seg: 14 }); k.solid(-.22, .22, -.22, .22, .6); });
  at(1.9, 5.2, 0, k => {
    k.cyl('marbleBlack', .18, .18, .035, 0, 0, 0, { seg: 28 }); k.cyl('brass', .012, .012, 1.45, 0, .03, 0, { seg: 8 });
    k.tube('brass', [[0, 1.45, 0], [-.08, 1.6, .02], [-.35, 1.55, .12]], .011, { tseg: 14, seg: 8 });
    k.lathe('linen', [[.2, 0], [.13, .2]], -.38, 1.33, .13, { seg: 26 }); k.cyl('glowSoft', .14, .14, .01, -.38, 1.37, .13, { seg: 20 });
    k.lamp(-.38, 1.3, .13, 5); k.solid(-.19, .19, -.19, .19, 1.5);
  });
  at(-1.1, 7.3, 0, k => { plant(k, 'fiddle', 0, 0, 0, { h: 1.3, pot: 'black', seed: 11 }); k.solid(-.3, .3, -.3, .3, 1.3); });
  at(2.65, 7.35, 0, k => plant(k, 'palm', 0, 0, 0, { h: 1.3, pot: 'white', seed: 12 }));
  // long cascading pendant in the stair void (kept high above the flight that arrives here)
  kit.cyl('blackMetal', .62, .62, .03, -3.75, Y + CH - .03, 3.7, { seg: 40, sz: 2.2, sx: 1 });
  [[-4.6, 2.3, 1.95], [-4.1, 3.0, 1.45], [-4.5, 3.9, 1.05], [-4.05, 4.6, 1.6], [-4.55, 5.0, 2.2], [-3.2, 2.5, 2.55], [-3.0, 3.5, 2.05], [-3.4, 4.3, 1.35], [-3.15, 4.9, 1.85], [-3.55, 3.2, 2.85], [-4.2, 2.1, 2.7], [-3.65, 4.0, 2.4]].forEach(([x, z, y], i) => {
    const r = [.13, .1, .16, .11][i % 4];
    kit.rod('blackMetal', .004, x, Y + y + r, z, x, Y + CH - .02, z, { seg: 4 });
    kit.cyl('brass', .03, .022, .07, x, Y + y + r - .025, z, { seg: 12 });
    kit.ball('glowSoft', r, x, Y + y, z, { seg: 18 });
    if (i % 2 === 0) kit.lamp(x + .25, Y + y, z, 3.5);
  });
  for (const [x, z] of [[-.3, 2.6], [2.0, 2.4], [-.3, 5.8], [2.0, 6.6], [-4.6, .6], [-1.8, .6], [1.4, .6]]) kit.downlight(x, Y + CH, z, 6, 'warm');

  // ======================================================== GAMES ROOM
  kit.zone('games');

  // ---------- billiards
  const BX = 8.0, BZ = -4.6, HL = 1.27, HW = .635, R = .0286, SY = .765;
  const felt = M.color('#2b5446', .95);
  rug('rugBlack', 5.6, 10.4, -6.7, -2.5);
  at(BX, BZ, 0, k => {
    k.box(felt, HL * 2 + .1, .035, HW * 2 + .1, 0, SY - .035, 0);
    k.box('lacquerBlack', HL * 2 + .16, .12, HW * 2 + .16, 0, .61, 0, { r: .012 });
    for (const s of [-1, 1]) {
      k.box('walnut', HL * 2 + .36, .11, .13, 0, .695, s * (HW + .115), { r: .022 });
      k.box('walnut', .13, .11, HW * 2 + .12, s * (HL + .115), .695, 0, { r: .022 });
      // cushions: mitred toward the pockets
      for (const q of [-1, 1]) { const a = q * .07, b = q * (HL - .075);
        k.extrude(felt, [[a, s * HW], [b, s * HW], [b + q * .03, s * (HW + .052)], [a - q * .03, s * (HW + .052)]], .034, 0, .77, 0, { flat: true, bevel: .006 }); }
      const c = HW - .075;
      k.extrude(felt, [[s * HL, -c], [s * HL, c], [s * (HL + .052), c + .03], [s * (HL + .052), -c - .03]], .034, 0, .77, 0, { flat: true, bevel: .006 });
      for (const i of [-3, -2, -1, 1, 2, 3]) k.box('ceramic', .016, .002, .016, i * HL / 4, .805, s * (HW + .12), { ry: PI / 4 });
      for (const i of [-1, 0, 1]) k.box('ceramic', .016, .002, .016, s * (HL + .12), .805, i * HW / 2, { ry: PI / 4 });
    }
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]]) {
      const px = x * (HL + .028), pz = z * (HW + (x ? .028 : .045)), pr = x ? .068 : .058;
      k.cyl('rubber', pr, pr, .002, px, .8055, pz, { seg: 24 });
      const a = Math.atan2(x, z), sp = x ? 2.3 : 1.7;
      k.tube('leatherBlack', [...Array(11)].map((_, i) => { const t = a - sp + sp * 2 * i / 10; return [px + Math.sin(t) * (pr + .008), .808, pz + Math.cos(t) * (pr + .008)]; }), .013, { tseg: 20, seg: 8 });
      k.lathe('leatherBlack', [[0, 0], [.035, .01], [.06, .09], [.065, .14]], px, .55, pz, { seg: 14 });
    }
    for (const x of [-1.15, 1.15]) for (const z of [-.55, .55]) {
      k.lathe('lacquerBlack', [[0, 0], [.055, 0], [.06, .03], [.045, .06], [.05, .12], [.085, .3], [.095, .42], [.065, .5], [.09, .54], [.09, .62], [0, .62]], x, 0, z, { seg: 20 });
      k.cyl('brass', .062, .062, .025, x, .02, z, { seg: 18 });
    }
    k.box('blackMetal', .05, .012, .05, -.5, .807, HW + .12);
    k.box('blue', .022, .022, .022, -.5, .819, HW + .12, { ry: .5 });
    k.solid(-1.47, 1.47, -.83, .83, .85);
  });
  // cues
  const cue = (k, x0, y0, z0, x1, y1, z1) => { const p = t => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t];
    k.rod('blackMetal', .015, ...p(0), ...p(.3), { r1: .012, seg: 8 }); k.rod('brass', .0128, ...p(.3), ...p(.32), { seg: 8 });
    k.rod(M.color('#c8a36a', .4), .012, ...p(.32), ...p(.985), { r1: .0065, seg: 8 }); k.rod('ceramic', .0065, ...p(.985), ...p(.995), { seg: 8 }); k.rod('blue', .0065, ...p(.995), ...p(1), { seg: 8 }); };
  at(3.59, -4.75, PI / 2, k => {
    k.box('walnut', 1.0, 1.7, .03, 0, .25, .015, { r: .008, seg: 1 });
    k.box('lacquerBlack', .92, .08, .14, 0, .32, .09, { r: .01, seg: 1 }); k.box('lacquerBlack', .92, .05, .11, 0, 1.45, .07, { r: .01, seg: 1 });
    for (let i = 0; i < 6; i++) cue(k, -.37 + i * .148, .4, .09, -.37 + i * .148, 1.84, .09);
    k.solid(-.52, .52, 0, .18, 1.9);
  });
  at(9.62, -4.05, 0, k => cue(k, .12, 0, .1, -.13, 1.42, 0));
  // balls
  const COL = ['#f4f1e8', '#e3b21c', '#1d4ea3', '#c02a22', '#4b2a80', '#e06a1c', '#1c6b3c', '#7a1f27', '#111114'];
  const atlas = M.picture(1024, 512, (g) => { for (let n = 0; n < 16; n++) { const x = (n % 4) * 256, y = (n / 4 | 0) * 128, c = COL[n > 8 ? n - 8 : n];
    g.fillStyle = n > 8 ? COL[0] : c; g.fillRect(x, y, 256, 128); if (n > 8) { g.fillStyle = c; g.fillRect(x, y + 32, 256, 64); }
    if (n) for (const u of [64, 192]) { g.fillStyle = '#f7f4ea'; g.beginPath(); g.ellipse(x + u, y + 64, 23, 23, 0, 0, 7); g.fill(); g.fillStyle = '#111'; g.font = 'bold 27px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, x + u, y + 65); } } }, { rough: .12 });
  const balls = [];
  at(BX, BZ, 0, k => { for (let n = 0; n < 16; n++) {
    const g = new THREE.SphereGeometry(R, 18, 12), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, ((n % 4) + .004 + uv.getX(i) * .992) / 4, 1 - ((n / 4 | 0) + 1 - (.004 + uv.getY(i) * .992)) / 4);
    const m = new THREE.Mesh(g, atlas); m.castShadow = true; k.add(m); balls.push({ n, m, x: 0, z: 0, vx: 0, vz: 0, in: false });
  } });
  const q = new THREE.Quaternion(), ax = new THREE.Vector3();
  const place = b => { b.m.position.set(b.x, SY + R, b.z); b.m.visible = !b.in; };
  let racked = true;
  function rack() {
    const order = [1, 9, 2, 10, 8, 3, 11, 4, 14, 7, 6, 13, 5, 15, 12]; let i = 0;
    for (let row = 0; row < 5; row++) for (let j = 0; j <= row; j++) { const b = balls[order[i++]]; b.x = HL / 2 + row * R * 1.737; b.z = (j - row / 2) * R * 2.004; }
    balls[0].x = -HL / 2; balls[0].z = 0;
    for (const b of balls) { b.vx = b.vz = 0; b.in = false; b.m.rotation.set(0, b.n * 1.7, rnd(.8, -.8)); place(b); }
    racked = true;
  }
  rack();
  const pockets = [[-HL, -HW], [HL, -HW], [-HL, HW], [HL, HW], [0, -HW - .02], [0, HW + .02]];
  function physics(h) {
    for (const b of balls) { if (b.in) continue; const v = Math.hypot(b.vx, b.vz); if (!v) continue;
      const nv = Math.max(0, v - (.16 + v * .45) * h); b.vx *= nv / v; b.vz *= nv / v; b.x += b.vx * h; b.z += b.vz * h;
      if (nv) { ax.set(b.vz, 0, -b.vx).normalize(); b.m.quaternion.premultiply(q.setFromAxisAngle(ax, nv * h / R)); }
      for (const [px, pz] of pockets) if ((b.x - px) ** 2 + (b.z - pz) ** 2 < (px ? .082 : .068) ** 2) { b.in = true; b.vx = b.vz = 0; }
      if (b.in) continue;
      const mx = HL - R, mz = HW - R;
      if (Math.abs(b.x) > mx) { b.x = Math.sign(b.x) * mx; b.vx *= -.82; }
      if (Math.abs(b.z) > mz) { b.z = Math.sign(b.z) * mz; b.vz *= -.82; }
    }
    for (let i = 0; i < 16; i++) { const a = balls[i]; if (a.in) continue; for (let j = i + 1; j < 16; j++) { const b = balls[j]; if (b.in) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz; if (d2 >= 4 * R * R || !d2) continue;
      const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, o = (2 * R - d) / 2; a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o;
      const rv = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (rv > 0) { const imp = rv * .975; a.vx -= imp * nx; a.vz -= imp * nz; b.vx += imp * nx; b.vz += imp * nz; } } }
  }
  kit.interact(BX - .9, Y + .95, BZ, 2.0, () => racked ? 'Break!' : 'Rack them up', () => {
    if (racked) { racked = false; balls[0].vx = 5.6; balls[0].vz = (Math.random() - .5) * .2; } else rack(); });
  let acc = 0;
  kit.update(dt => { if (racked) return; acc = Math.min(.1, acc + dt); let moved = false; while (acc > 1 / 300) { acc -= 1 / 300; physics(1 / 300); moved = true; } if (moved) balls.forEach(place); });
  // triple pendant
  at(BX, BZ, 0, k => {
    k.box('brass', 2.0, .025, .025, 0, 2.02, 0); for (const x of [-.75, .75]) k.rod('blackMetal', .006, x, 2.03, 0, x, CH, 0, { seg: 6 });
    for (const x of [-.8, 0, .8]) { k.rod('brass', .008, x, 1.9, 0, x, 2.03, 0, { seg: 8 });
      k.lathe('blackMetal', [[.23, 0], [.22, .05], [.16, .12], [.06, .17], [0, .18]], x, 1.73, 0, { seg: 32 });
      k.lathe('brass', [[.222, .006], [.21, .05], [.15, .11], [0, .15]], x, 1.73, 0, { seg: 32 });
      k.cyl('glowWarm', .09, .09, .012, x, 1.77, 0, { seg: 20 }); k.lamp(x, 1.6, 0, 9, 'warm', 'down'); }
  });

  // ---------- table tennis
  const TX = 14.3, TZ = -3.75, TH = .76;
  rug('charcoalDark', 12.5, 16.1, -6.9, -.6);
  const ttTop = M.color('#15283d', .42);
  const netMat = M.picture(512, 48, (g, W, H) => { g.clearRect(0, 0, W, H); g.strokeStyle = '#2a2c30'; g.lineWidth = 2; for (let x = 0; x <= W; x += 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y <= H; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } });
  netMat.alphaTest = .4; netMat.side = THREE.DoubleSide; netMat.userData.noShadow = true;
  at(TX, TZ, PI / 2, k => {                    // local x = length
    for (const s of [-1, 1]) {
      k.box(ttTop, 1.368, .025, 1.525, s * .686, TH - .025, 0, { r: .004, seg: 1 });
      k.box('blackMetal', 1.34, .05, 1.49, s * .686, TH - .076, 0);
      k.box('line', 1.37, .001, .02, s * .685, TH, -.7525); k.box('line', 1.37, .001, .02, s * .685, TH, .7525);
      k.box('line', .02, .001, 1.485, s * 1.36, TH, 0); k.box('line', 1.35, .001, .006, s * .675, TH, 0);
      for (const z of [-.6, .6]) { k.rod('blackMetal', .025, s * 1.1, .07, z, s * 1.1, TH - .05, z); k.rod('blackMetal', .02, s * .35, .09, z, s * .35, TH - .05, z); k.rod('blackMetal', .018, s * .35, .12, z, s * 1.1, .55, z); k.rod('blackMetal', .02, s * .35, .1, z, s * 1.1, .1, z); }
      for (const z of [-.6, .6]) { k.cyl('rubber', .06, .06, .045, s * .35, .037, z + .02, { rx: PI / 2, seg: 18 }); k.cyl('chrome', .02, .02, .05, s * .35, .035, z + .02, { rx: PI / 2, seg: 10 }); k.cyl('rubber', .035, .035, .06, s * 1.1, .006, z, { seg: 12 }); }
      k.rod('blackMetal', .018, s * 1.1, .1, -.6, s * 1.1, .1, .6);
      k.rod('blackMetal', .012, 0, TH - .03, s * .72, 0, TH + .158, s * .915);
      k.box('blackMetal', .025, .165, .025, 0, TH - .005, s * .915); k.box('blackMetal', .02, .02, .19, 0, TH - .03, s * .82);
    }
    k.plane(netMat, 1.83, .14, 0, TH + .08, 0, { ry: PI / 2 });
    k.box('line', .008, .016, 1.83, 0, TH + .137, 0);
    k.solid(-1.4, 1.4, -.93, .93, .95);
  });
  const batMesh = (mat) => { const g = new THREE.Group(), head = new THREE.Mesh(new THREE.CylinderGeometry(.078, .078, .014, 26), mat); head.rotation.z = PI / 2; head.scale.set(1.06, 1, 1);
    const hd = new THREE.Mesh(new THREE.BoxGeometry(.022, .1, .028), M.color('#c8a36a', .4)); hd.position.y = -.122; head.castShadow = true; g.add(head, hd); return g; };
  const bats = [], ball = new THREE.Mesh(new THREE.SphereGeometry(.02, 14, 10), M.color('#f4f4ee', .35));
  at(TX, TZ, PI / 2, k => { bats.push(k.add(batMesh(M.color('#9c1f1f', .7))), k.add(batMesh(M.color('#141416', .7)))); k.add(ball); });
  function restTT() {
    bats[0].position.set(-.9, TH + .012, .35); bats[0].rotation.set(0, .5, PI / 2);
    bats[1].position.set(.95, TH + .012, -.3); bats[1].rotation.set(0, -2.4, PI / 2);
    ball.position.set(-.72, TH + .02, .12);
  }
  restTT();
  let rally = -1;
  kit.interact(TX, Y + 1, TZ + 1.5, 2.2, 'Rally', () => { if (rally < 0) rally = 0; });
  const zAt = i => Math.sin(i * 2.399) * .45, T1 = .36, T2 = .2, SEG = T1 + T2;
  kit.update(dt => {
    if (rally < 0) return; rally += dt; if (rally > 12) { rally = -1; return restTT(); }
    const i = Math.floor(rally / SEG), t = rally - i * SEG, d = i % 2 ? -1 : 1, z0 = zAt(i), z1 = zAt(i + 1);
    const x0 = -d * 1.5, xb = d * .72, x1 = d * 1.5, y0 = .96, yb = TH + .02;
    const arc = (a, b, T, tt) => a + ((b - a + 4.905 * T * T) / T) * tt - 4.905 * tt * tt;
    const zb = z0 + (z1 - z0) * .7;
    if (t < T1) { const u = t / T1; ball.position.set(x0 + (xb - x0) * u, arc(y0, yb, T1, t), z0 + (zb - z0) * u); }
    else { const u = (t - T1) / T2; ball.position.set(xb + (x1 - xb) * u, arc(yb, y0, T2, t - T1), zb + (z1 - zb) * u); }
    for (let s = 0; s < 2; s++) {
      const side = s ? 1 : -1, mine = (i % 2) === s;          // hits at the start of its own segments
      const nextZ = zAt(mine ? i + 2 : i + 1), fromZ = zAt(mine ? i : i - 1), u = mine ? rally / SEG - i : rally / SEG - i + 1;
      const z = fromZ + (nextZ - fromZ) * THREE.MathUtils.smoothstep(u / 2, 0, 1);
      const sinceHit = mine ? t : t + SEG, toHit = 2 * SEG - sinceHit;
      const swing = Math.max(0, 1 - sinceHit / .18) * .14 - Math.max(0, 1 - toHit / .25) * .12;
      bats[s].position.set(side * (1.54 - swing), .955 + swing * .25, z); bats[s].rotation.set(side * 0 + .9, 0, side * swing * 2);
    }
  });
  at(TX + 1.1, -.45, 0, k => { k.box('lacquerBlack', .7, .5, .3, 0, 0, 0, { r: .012, seg: 1 }); for (let i = 0; i < 6; i++) k.ball('ceramic', .02, -.2 + i * .06 + rnd(.02), .52, rnd(.08, -.08), { seg: 8 });
    for (const [x, m] of [[-.18, 'red'], [.2, 'rubber']]) { k.cyl(m, .078, .078, .014, x, .505, -.02); k.box(teak, .028, .022, .1, x, .502, .09, { r: .008, seg: 1 }); } k.solid(-.38, .38, -.18, .18, .6); });

  // ---------- video games, on the solid east wall
  const SZ = 5.0;
  const tv = M.picture(768, 432, () => {}, { glow: 1.15 }), tg = tv.userData.canvas.getContext('2d');
  let tvOn = true, gameT = 0, frameAcc = 0;
  function drawGame(t) {
    const g = tg, W = 768, H = 432, hz = 188;
    let gr = g.createLinearGradient(0, 0, 0, hz); gr.addColorStop(0, '#070616'); gr.addColorStop(1, '#3b1252'); g.fillStyle = gr; g.fillRect(0, 0, W, hz);
    g.fillStyle = '#cfd6ff'; for (let i = 0; i < 70; i++) g.fillRect((i * 137) % W, (i * 53) % (hz - 30), 2, 2);
    gr = g.createLinearGradient(0, 70, 0, hz); gr.addColorStop(0, '#ffd27a'); gr.addColorStop(1, '#ff3d8b'); g.fillStyle = gr; g.beginPath(); g.arc(W / 2, hz, 92, PI, 2 * PI); g.fill();
    g.fillStyle = '#2b0f45'; for (let i = 0; i < 6; i++) g.fillRect(W / 2 - 96, hz - 52 + i * 10, 192, 1 + i);
    g.fillStyle = '#0a0d1c'; g.fillRect(0, hz, W, H - hz);
    const curve = Math.sin(t * .45) * 170, cx = z => W / 2 + curve * (1 - z) * (1 - z), half = z => 14 + z * z * 330;
    for (let i = 0; i < 40; i++) { const z0 = i / 40, z1 = (i + 1) / 40, y0 = hz + (H - hz) * z0 * z0, y1 = hz + (H - hz) * z1 * z1 + 1, band = Math.floor(1 / (z0 + .12) * 5 + t * 9) % 2;
      const quad = (a0, a1, b0, b1, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(a0, y0); g.lineTo(a1, y0); g.lineTo(b1, y1); g.lineTo(b0, y1); g.fill(); };
      quad(cx(z0) - half(z0), cx(z0) + half(z0), cx(z1) - half(z1), cx(z1) + half(z1), band ? '#171b33' : '#1d2140');
      for (const s of [-1, 1]) quad(cx(z0) + s * half(z0), cx(z0) + s * half(z0) * 1.07, cx(z1) + s * half(z1), cx(z1) + s * half(z1) * 1.07, band ? '#2df0ff' : '#ff2fa0');
      if (band) for (const s of [-.33, .33]) quad(cx(z0) + s * half(z0) - 1, cx(z0) + s * half(z0) + 1 + z0 * 3, cx(z1) + s * half(z1) - 1, cx(z1) + s * half(z1) + 1 + z1 * 3, '#e8ecff'); }
    g.strokeStyle = 'rgba(45,240,255,.35)'; g.lineWidth = 2; for (let i = -9; i <= 9; i += 1) { if (Math.abs(i) < 3) continue; g.beginPath(); g.moveTo(W / 2 + i * 14, hz); g.lineTo(W / 2 + i * 150, H); g.stroke(); }
    const car = (x, y, s, body, lights) => { g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(-58, 14, 116, 12);
      g.fillStyle = '#050507'; g.fillRect(-58, -6, 22, 26); g.fillRect(36, -6, 22, 26);
      g.fillStyle = body; g.beginPath(); g.moveTo(-54, 10); g.lineTo(-50, -14); g.lineTo(-28, -20); g.lineTo(-18, -38); g.lineTo(18, -38); g.lineTo(28, -20); g.lineTo(50, -14); g.lineTo(54, 10); g.fill();
      g.fillStyle = '#14162a'; g.beginPath(); g.moveTo(-23, -21); g.lineTo(-15, -33); g.lineTo(15, -33); g.lineTo(23, -21); g.fill();
      g.fillStyle = lights; g.fillRect(-48, -8, 30, 7); g.fillRect(18, -8, 30, 7); g.restore(); };
    for (const [o, l] of [[0, -.66], [.37, .0], [.71, .66]]) { const z = (t * .28 + o) % 1; car(cx(z) + l * half(z), hz + (H - hz) * z * z, .08 + z * z * .9, '#7c82a8', '#ff5a48'); }
    car(W / 2 + Math.sin(t * 1.3) * 130, H - 44, 1.25, '#e9ecf5', '#ff2b4e');
    g.fillStyle = '#eef4ff'; g.font = 'italic bold 26px sans-serif'; g.textAlign = 'left'; g.fillText('NEON CAUSEWAY', 24, 38);
    g.textAlign = 'right'; g.fillText(String(10240 + (t * 87 | 0)).padStart(7, '0'), W - 24, 38); g.font = '18px sans-serif'; g.fillText((212 + Math.sin(t * 2) * 14 | 0) + ' km/h', W - 24, 64);
    g.textAlign = 'left'; g.fillStyle = '#2df0ff'; g.fillRect(24, 52, 120 + Math.sin(t * .7) * 30, 7);
    tv.userData.tex.needsUpdate = true;
  }
  drawGame(3);
  at(17.84, SZ, -PI / 2, k => {
    k.box('marbleBlack', 5.4, CH - .02, .025, 0, .01, .0125);
    k.box('lacquerBlack', 2.46, 1.41, .045, 0, 1.045, .05, { r: .008, seg: 1 });
    k.plane(tv, 2.4, 1.35, 0, 1.75, .075);
    k.box('lacquerBlack', 3.4, .3, .42, 0, .22, .23, { r: .012 }); for (const x of [-.85, 0, .85]) k.box('blackMetal', .008, .24, .004, x, .25, .442);
    k.box('glowSoft', 3.3, .008, .01, 0, .2, .4);
    k.box('fabricBlack', 1.5, .09, .12, 0, .53, .28, { r: .03 });
    k.box('lacquerWhite', .1, .34, .26, -1.3, .52, .22, { r: .04 }); k.box('glowBlue', .006, .28, .004, -1.3, .55, .353);
    k.box('plasticBlack', .34, .07, .26, 1.25, .52, .22, { r: .02 }); k.box('glowBlue', .2, .006, .004, 1.25, .552, .352);
    for (const s of [-1, 1]) { k.box('walnut', .28, 1.1, .28, s * 2.05, 0, .16, { r: .02 }); k.cyl('blackMetal', .095, .095, .012, s * 2.05, .7, .3, { rx: PI / 2, seg: 24 }); k.cyl('rubber', .07, .07, .014, s * 2.05, .7, .308, { rx: PI / 2, seg: 20 }); k.cyl('blackMetal', .045, .045, .016, s * 2.05, .94, .306, { rx: PI / 2, seg: 16 }); k.strip(s * 2.55, .05, .05, s * 2.55, CH - .1, .05, .7, 'glowWhite', .018); }
    k.lamp(0, 1.7, .6, 2.5, [.65, .6, 1]);
    k.solid(-2.3, 2.3, 0, .46, 1.2);
  });
  kit.interact(16.2, Y + 1.2, SZ, 2.6, () => tvOn ? 'Switch the game off' : 'Play Neon Causeway', () => { tvOn = !tvOn; tv.emissiveIntensity = tvOn ? 1.15 : 0; });
  kit.update((dt, t, player) => { if (!tvOn) return; gameT += dt; frameAcc += dt;
    if (frameAcc > .05 && player.pos.y > 7.4 && player.pos.x > 3) { frameAcc = 0; drawGame(3 + gameT); } });

  const controller = (k, x, y, z, ry, mat = 'plasticBlack') => k.at(x, y, z, ry, c => {
    c.box(mat, .14, .032, .072, 0, 0, 0, { r: .015, seg: 1 }); for (const s of [-1, 1]) { c.box(mat, .045, .03, .085, s * .062, 0, .028, { r: .015, seg: 1, ry: s * .3 }); c.cyl('rubber', .012, .012, .014, s * .03, .03, .008, { seg: 8 }); }
    c.box('glowBlue', .03, .003, .006, 0, .032, -.022); });
  rug('rugWhite', 12.9, 17.2, 2.4, 7.6);
  rug('rugBlack', 13.15, 16.95, 2.65, 7.35, .0062);
  function sofa(k, w) {
    k.box('blackMetal', w - .12, .07, .84, 0, 0, 0);
    k.box('fabricCharcoal', w, .24, .98, 0, .07, 0, { r: .05 });
    const n = 3, cw = (w - .4) / n;
    for (let i = 0; i < n; i++) { const x = -w / 2 + .2 + cw * (i + .5);
      k.box('fabricCharcoal', cw - .012, .16, .74, x, .29, .11, { r: .06 });
      k.box('fabricCharcoal', cw - .02, .44, .22, x, .41, -.26, { r: .09, rx: -.16 }); }
    k.box('fabricCharcoal', w, .5, .18, 0, .25, -.42, { r: .08 });
    for (const s of [-1, 1]) k.box('fabricCharcoal', .2, .36, .98, s * (w / 2 - .1), .25, 0, { r: .08 });
    cushion(k, 'fabricWhite', .46, -w / 2 + .42, .45, -.08, .25); cushion(k, 'fabricBlack', .42, w / 2 - .42, .45, -.08, -.25);
    k.box('knit', .55, .03, .9, w * .17, .45, .06, { r: .012, ry: .05 });
    k.solid(-w / 2, w / 2, -.52, .5, .85);
  }
  at(13.7, SZ, PI / 2, k => sofa(k, 2.7));
  at(15.35, SZ, PI / 2, k => {
    k.box('marbleBlack', 1.3, .05, .6, 0, .32, 0, { r: .012 }); for (const x of [-.55, .55]) k.box('blackMetal', .04, .32, .5, x, 0, 0, { r: .008, seg: 1 });
    controller(k, -.25, .37, .08, .25); controller(k, .08, .37, -.05, -.4, 'plasticWhite'); books(k, .42, .37, 0, 2);
    k.lathe('ceramic', [[0, 0], [.06, 0], [.11, .07], [.1, .075], [.05, .02], [0, .018]], -.47, .37, -.08);
    k.solid(-.67, .67, -.32, .32, .42);
  });
  const beanbag = k => {
    const g = new THREE.SphereGeometry(.52, 36, 24), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(x, z), w = 1 + .025 * Math.sin(a * 7 + y * 9) * (1 - Math.abs(y / .52));
      x *= w; z *= w; if (y < 0) { y *= .52; const f = 1 + .12 * -y / .27; x *= f; z *= f; } else y *= .72 + .55 * Math.max(0, -z / .52);
      const d = Math.exp(-((x * x) + (z - .1) ** 2) / .07); if (y > 0) y -= .17 * d;
      p.setXYZ(i, x, y, z); }
    g.computeVertexNormals();
    const nm = g.attributes.normal; for (let i = 0; i < nm.count; i++) if (Math.hypot(nm.getX(i), nm.getY(i), nm.getZ(i)) < .5) nm.setXYZ(i, 0, Math.sign(p.getY(i)) || 1, 0);   // pole vertices: a zero normal turns into NaN in the bloom pass
    k.geo('fabricGrey', g, 0, .27, 0);
    k.solid(-.5, .5, -.5, .5, .65);
  };
  at(15.55, 3.1, face(15.55, 3.1, 17.8, 4.8), beanbag);
  at(15.6, 6.5, face(15.6, 6.5, 17.8, 5.2), beanbag);

  // ---------- two-seat PC battle station against the south wall
  const desktop = M.picture(512, 200, (g, W, H) => { const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#05070d'); gr.addColorStop(.55, '#14304a'); gr.addColorStop(1, '#3a1c4e'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let l = 0; l < 4; l++) { g.fillStyle = `rgba(4,8,16,${.3 + l * .2})`; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 32) g.lineTo(x, 90 + l * 26 + rnd(34, -34)); g.lineTo(W, H); g.fill(); }
    g.fillStyle = '#cfe4ff'; g.beginPath(); g.arc(390, 52, 18, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0, H - 14, W, 14); for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(190 + i * 15, H - 11, 8, 8); } }, { glow: .9 });
  function gamingChair(k) {
    for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; k.rod('blackMetal', .022, 0, .1, 0, Math.sin(a) * .32, .07, Math.cos(a) * .32); k.cyl('rubber', .032, .032, .035, Math.sin(a) * .32, .016, Math.cos(a) * .32, { rz: PI / 2, ry: a, seg: 12 }); }
    k.cyl('chrome', .03, .03, .33, 0, .1, 0, { seg: 12 });
    k.box('leatherBlack', .52, .11, .5, 0, .42, .01, { r: .05 });
    for (const s of [-1, 1]) { k.box('leatherBlack', .09, .1, .48, s * .24, .48, .02, { r: .04, rz: -s * .3 });
      k.rod('blackMetal', .018, s * .31, .45, -.05, s * .31, .66, -.05); k.box('rubber', .075, .035, .27, s * .32, .655, 0, { r: .015, seg: 1 });
      k.box('leatherBlack', .1, .6, .1, s * .22, .6, -.29, { r: .045, rx: -.12, ry: s * .2 });
      k.box('leatherWhite', .012, .55, .012, s * .165, .63, -.228, { rx: -.12 }); }
    k.box('leatherBlack', .42, .72, .11, 0, .54, -.29, { r: .05, rx: -.12 });
    k.box('leatherBlack', .3, .17, .1, 0, 1.22, -.375, { r: .05, rx: -.12 });
    k.box('leatherWhite', .24, .11, .06, 0, .66, -.225, { r: .028 });
    k.solid(-.34, .34, -.4, .34, 1.3);
  }
  at(11.2, 7.42, PI, k => {                      // user side is +Z local (north)
    k.box('woodBlack', 3.3, .035, .8, 0, .72, 0, { r: .01, seg: 1 });
    for (const x of [-1.58, 0, 1.58]) k.box('blackMetal', .06, .72, .6, x, 0, -.05, { r: .012, seg: 1 });
    k.box('glowBlue', 3.2, .008, .008, 0, .71, -.38);
    for (const s of [-1, 1]) {
      const x = s * .8, rad = 1.1, th = .76;
      const curve = (r, h, y, mat) => { const g = new THREE.CylinderGeometry(r, r, h, 24, 1, true, -th / 2, th), uv = g.attributes.uv;
        const idx = g.index.array; for (let i = 0; i < idx.length; i += 3) { const a = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = a; } g.computeVertexNormals();
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i));
        k.geo(mat, g, x, y, -.2 + r, { ry: PI }); };
      curve(rad, .33, 1.09, desktop); curve(rad + .006, .36, 1.09, 'lacquerBlack');
      const back = new THREE.CylinderGeometry(rad + .022, rad + .022, .36, 24, 1, true, -th / 2, th); k.geo('plasticBlack', back, x, 1.09, -.2 + rad + .0, { ry: PI });
      k.box('blackMetal', .06, .2, .03, x, .755, -.24); k.box('blackMetal', .26, .012, .2, x, .755, -.2, { r: .004, seg: 1 });
      k.box('rubber', .82, .004, .34, x, .755, .16);
      k.box('plasticBlack', .4, .022, .14, x - .08, .76, .14, { r: .006, seg: 1 });
      for (let r = 0; r < 5; r++) for (let c = 0; c < 14; c++) k.box(r === 1 && c > 1 && c < 5 ? 'glowBlue' : 'charcoalDark', .022, .007, .02, x - .26 + c * .027, .782, .09 + r * .025);
      k.box('plasticBlack', .065, .035, .11, x + .26, .759, .15, { r: .017 }); k.box('glowBlue', .006, .003, .035, x + .26, .794, .13);
      k.box('lacquerBlack', .22, .46, .46, s * 1.4, .755, -.12, { r: .015, seg: 1 });
      for (const y of [.88, 1.06]) k.tube('glowBlue', [...Array(13)].map((_, i) => { const a = i / 12 * PI * 2; return [s * 1.4 + Math.sin(a) * .065, y + Math.cos(a) * .065, .112]; }), .005, { tseg: 24, seg: 4 });
    }
    k.lathe('blackMetal', [[0, 0], [.07, 0], [.012, .02], [.012, .26], [0, .27]], 0, .755, 0, { seg: 14 });
    k.tube('leatherBlack', [[-.1, .93, 0], [-.09, 1.03, 0], [0, 1.08, 0], [.09, 1.03, 0], [.1, .93, 0]], .013, { tseg: 20 });
    for (const x of [-.1, .1]) k.cyl('leatherBlack', .048, .048, .045, x, .9, 0, { rz: PI / 2, seg: 16 });
    k.lamp(0, 1.0, .3, 1.5, [.4, .6, 1]);
    k.solid(-1.67, 1.67, -.42, .42, 1.35);
  });
  at(10.4, 6.62, .08, gamingChair); at(12.0, 6.55, -.2, gamingChair);

  // ---------- arcade cabinets (backs to the west wall)
  const arcadeArt = (title, c1, c2, mode) => M.picture(512, 640, (g, W, H) => {
    g.fillStyle = '#08080f'; g.fillRect(0, 0, W, H);
    g.fillStyle = c1; g.fillRect(0, 0, W, 110); g.fillStyle = '#08080f'; g.font = 'italic bold 56px sans-serif'; g.textAlign = 'center'; g.fillText(title, W / 2, 76);
    g.save(); g.translate(0, 120);                             // screen: lower area of the atlas
    for (let i = 0; i < 90; i++) { g.fillStyle = i % 7 ? '#cdd8ff' : c2; g.fillRect((i * 97) % W, (i * 61) % 330, 3, 3); }
    if (mode) { for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) { const x = 50 + c * 58, y = 40 + r * 44; g.fillStyle = r % 2 ? c1 : c2; g.fillRect(x, y, 30, 18); g.fillRect(x + 6, y - 8, 18, 8); g.fillStyle = '#08080f'; g.fillRect(x + 7, y + 4, 5, 5); g.fillRect(x + 18, y + 4, 5, 5); } }
    else for (let i = 0; i < 6; i++) { const x = 70 + i * 76, y = 60 + (i % 3) * 56; g.strokeStyle = i % 2 ? c1 : c2; g.lineWidth = 6; g.beginPath(); g.moveTo(x, y + 24); g.lineTo(x + 26, y - 18); g.lineTo(x + 52, y + 24); g.lineTo(x + 26, y + 10); g.closePath(); g.stroke(); }
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(256, 260); g.lineTo(286, 315); g.lineTo(226, 315); g.fill(); g.fillStyle = c2; g.fillRect(253, 200, 6, 40); g.restore();
    const y0 = 460; g.fillStyle = '#0b0b12'; g.fillRect(0, y0, W, H - y0);     // side art strip
    for (let i = 0; i < 9; i++) { g.strokeStyle = i % 2 ? c1 : c2; g.lineWidth = 9 - i * .6; g.beginPath(); g.moveTo(-20, H - i * 20); g.bezierCurveTo(130, H - 180 - i * 4, 330, H + 20 - i * 30, W + 20, y0 + i * 9); g.stroke(); }
  }, { glow: .85 });
  const cabinet = (k, mat) => {
    const prof = [[-.36, 0], [.3, 0], [.3, .86], [.4, .98], [.4, 1.06], [.12, 1.14], [.02, 1.62], [.22, 1.72], [.22, 1.92], [-.36, 1.92]];
    for (const s of [-1, 1]) {
      k.extrude('lacquerBlack', prof.map(p => [-p[0], p[1]]), .03, s * .345, 0, 0, { ry: PI / 2, bevel: .006 });
      uvPlane(mat, .5, .8, s * .362, .62, -.06, 0, 0, 1, 180 / 640, { ry: s * PI / 2 });
      k.tube(s < 0 ? 'glowBlue' : 'glowRed', prof.slice(1, 9).map(p => [s * .345, p[1], p[0] + .012]), .008, { tseg: 40, seg: 4, tension: .02 });
    }
    k.box('lacquerBlack', .66, .86, .62, 0, .02, -.05); k.box('lacquerBlack', .66, 1.92, .08, 0, 0, -.32);
    k.box('blackMetal', .2, .22, .01, 0, .42, .266); for (const x of [-.05, .05]) k.box('glowRed', .018, .045, .005, x, .52, .273);
    k.box('lacquerBlack', .66, .08, .34, 0, .95, .22, { r: .012, seg: 1, rx: .22 });
    for (const [x, m] of [[-.17, 'red'], [.16, 'chrome']]) { k.cyl('chrome', .007, .007, .07, x - .08, 1.035, .23, { seg: 8 }); k.ball(m, .025, x - .08, 1.11, .23, { seg: 12 });
      for (let i = 0; i < 3; i++) k.cyl(i === 1 ? 'ceramic' : 'red', .018, .018, .016, x + i * .045, 1.02 - (i % 2) * .006, .25 - (i % 2) * .03, { seg: 12, rx: .22 }); }
    k.box('lacquerBlack', .66, .55, .03, 0, 1.09, .03, { rx: -.205 });
    uvPlane(mat, .58, .46, 0, 1.365, .09, 0, 180 / 640, 1, 530 / 640, { rx: -.205 });
    k.box('lacquerBlack', .66, .22, .5, 0, 1.7, -.06);
    uvPlane(mat, .64, .15, 0, 1.815, .222, 0, 530 / 640, 1, 1);
    k.lamp(0, 1.5, .55, 1.4, [.7, .6, 1]);
    k.solid(-.37, .37, -.37, .42, 1.92);
  };
  const arcA = arcadeArt('STAR DRIFT', '#2df0ff', '#ff2fa0', 0), arcB = arcadeArt('MOTH RAID', '#ffb02e', '#8c6bff', 1);
  at(3.96, .72, PI / 2, k => cabinet(k, arcA)); at(3.96, 1.68, PI / 2, k => cabinet(k, arcB));
  // neon sign over the cabinets
  at(3.6, 1.2, PI / 2, k => {
    const L = { G: [[[1, .82], [.75, 1], [.25, 1], [0, .75], [0, .25], [.25, 0], [.75, 0], [1, .22], [1, .46], [.55, .46]]], A: [[[0, 0], [.5, 1], [1, 0]], [[.22, .38], [.78, .38]]],
      M: [[[0, 0], [0, 1], [.5, .42], [1, 1], [1, 0]]], E: [[[1, 1], [0, 1], [0, 0], [1, 0]], [[0, .52], [.75, .52]]], O: [[[.25, 0], [0, .25], [0, .75], [.25, 1], [.75, 1], [1, .75], [1, .25], [.75, 0], [.25, 0]]], N: [[[0, 0], [0, 1], [1, 0], [1, 1]]] };
    const W = .17, H = .3, gap = .075, text = 'GAME ON';
    let x = -(text.length * (W + gap) - gap) / 2;
    k.box('blackMetal', 1.95, .012, .012, 0, 2.29, .012);
    for (const ch of text) { if (ch !== ' ') for (const line of L[ch]) for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1]; k.rod('glowWhite', .011, x + a[0] * W, 2.35 + a[1] * H, .04, x + b[0] * W, 2.35 + b[1] * H, .04, { seg: 8 }); k.ball('glowWhite', .011, x + b[0] * W, 2.35 + b[1] * H, .04, { seg: 8 }); }
      x += W + gap; }
    k.lamp(-.45, 2.5, .3, 1.6); k.lamp(.45, 2.5, .3, 1.6);
  });

  // ---------- board games: table, chairs, chess and an original game
  const GX = 6.8, GZ = 5.15;
  rug('rugWhite', 5.05, 8.65, 3.4, 6.9);
  const chessTex = M.picture(512, 512, g => { g.fillStyle = '#2a1a10'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#3a2416' : '#e4d4b0'; g.fillRect(24 + i * 58, 24 + j * 58, 58, 58); } }, { rough: .3 });
  const boardTex = M.picture(512, 512, g => { g.fillStyle = '#e8e0cc'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#1d4652'; g.fillRect(20, 20, 472, 472);
    const hex = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(x + Math.cos(i * PI / 3) * r, y + Math.sin(i * PI / 3) * r); g.fill(); };
    const cs = ['#b9925a', '#5f7d4e', '#8d5a45', '#c9c1a8', '#48667f']; let n = 0;
    for (let c = -2; c <= 2; c++) for (let r = 0; r < 5 - Math.abs(c); r++) hex(256 + c * 70, 256 + (r - (4 - Math.abs(c)) / 2) * 81, 43, cs[(n++ * 3 + c + 7) % 5]);
    g.strokeStyle = '#e8d9a8'; g.lineWidth = 4; g.setLineDash([12, 9]); g.strokeRect(42, 42, 428, 428); g.fillStyle = '#f3ead2'; g.font = 'bold 30px serif'; g.textAlign = 'center'; g.fillText('TIDEWATER ISLES', 256, 76); }, { rough: .6 });
  const ivory = M.color('#e9e0c9', .28), ebony = M.color('#17120f', .25);
  at(GX, GZ, 0, k => {
    k.lathe('walnut', [[0, .705], [.72, .705], [.78, .725], [.78, .75], [.76, .76], [0, .76]], 0, 0, 0, { seg: 56 });
    k.lathe('lacquerBlack', [[0, 0], [.36, 0], [.37, .025], [.14, .08], [.085, .2], [.1, .55], [.2, .705], [0, .705]], 0, 0, 0, { seg: 32 });
    k.solid(-.8, .8, -.8, .8, .8);
    // chess, west half of the table
    k.at(-.3, .762, .03, .06, c => {
      c.box('walnut', .48, .022, .48, 0, 0, 0, { r: .006, seg: 1 }); c.plane(chessTex, .46, .46, 0, .0235, 0, { rx: -PI / 2 });
      const s = .46 * 58 / 512, P = {
        p: [[0, 0], [.016, 0], [.017, .006], [.011, .012], [.006, .028], [.011, .032], [.005, .035], [.0095, .043], [.006, .051], [0, .052]],
        r: [[0, 0], [.019, 0], [.02, .008], [.013, .016], [.011, .042], [.016, .046], [.016, .062], [.011, .062], [.011, .056], [0, .056]],
        n: [[0, 0], [.019, 0], [.02, .008], [.013, .016], [.01, .026], [0, .028]],
        b: [[0, 0], [.019, 0], [.02, .008], [.012, .016], [.007, .044], [.012, .048], [.006, .052], [.011, .064], [.006, .075], [.002, .078], [.0045, .082], [0, .084]],
        q: [[0, 0], [.021, 0], [.022, .009], [.014, .018], [.008, .06], [.014, .065], [.007, .07], [.014, .088], [.006, .088], [.005, .097], [0, .1]],
        k: [[0, 0], [.022, 0], [.023, .009], [.015, .018], [.009, .066], [.015, .072], [.008, .077], [.013, .096], [0, .1]] };
      const put = (t, col, x, z, y = .023) => { const m = col ? ebony : ivory;
        c.lathe(m, P[t], x, y, z, { seg: 12 });
        if (t === 'n') { const ry = col ? PI / 2 : -PI / 2; c.extrude(m, [[-.012, .022], [.011, .022], [.008, .042], [.02, .05], [.017, .062], [.002, .07], [-.004, .08], [-.009, .068], [-.014, .05]], .016, x, y, z, { ry, bevel: .004 }); }
        if (t === 'k') { c.box(m, .005, .022, .005, x, y + .098, z); c.box(m, .016, .005, .005, x, y + .107, z); } };
      const sq = (f, r) => [(f - 3.5) * s, (3.5 - r) * s];
      for (const [t, col, f, r] of [['r', 0, 0, 0], ['n', 0, 1, 0], ['b', 0, 2, 0], ['q', 0, 3, 0], ['k', 0, 6, 0], ['r', 0, 5, 0], ['p', 0, 0, 1], ['p', 0, 1, 1], ['p', 0, 2, 1], ['p', 0, 3, 3], ['p', 0, 4, 3], ['n', 0, 5, 2], ['b', 0, 2, 3], ['p', 0, 5, 1], ['p', 0, 6, 1], ['p', 0, 7, 1],
        ['r', 1, 0, 7], ['b', 1, 2, 7], ['q', 1, 3, 7], ['k', 1, 4, 7], ['b', 1, 5, 7], ['n', 1, 6, 7], ['r', 1, 7, 7], ['p', 1, 0, 6], ['p', 1, 1, 6], ['p', 1, 2, 5], ['p', 1, 3, 4], ['p', 1, 5, 6], ['p', 1, 6, 6], ['p', 1, 7, 6], ['n', 1, 2, 5.999 - 2]]) put(t, col, ...sq(f, r));
      put('p', 1, -.285, .1, 0); put('n', 0, .285, -.12, 0); put('p', 0, .29, -.05, 0);
    });
    // original board game, east half
    k.at(.3, .761, -.02, -.12, c => {
      c.box('charcoalDark', .46, .008, .46, 0, 0, 0); c.plane(boardTex, .455, .455, 0, .0095, 0, { rx: -PI / 2 });
      for (let i = 0; i < 9; i++) { const x = rnd(.17, -.17), z = rnd(.17, -.14); c.lathe(spine[i % 4], [[0, 0], [.013, 0], [.008, .014], [.005, .022], [.009, .03], [0, .037]], x, .01, z, { seg: 10 }); }
    });
    for (const [x, z, a] of [[.12, .42, .4], [.19, .46, 1.1]]) { k.box('ceramic', .032, .032, .032, x, .761, z, { r: .006, seg: 1, ry: a }); for (const [dx, dz] of [[0, 0], [.008, .008], [-.008, -.008]]) k.cyl('plasticBlack', .003, .003, .001, x + dx, .793, z + dz, { seg: 8 }); }
    for (const [x, z] of [[.42, .42], [.5, .34]]) for (let i = 0; i < 5; i++) k.box(i === 4 ? spine[x > .45 ? 0 : 1] : 'paper', .063, .003, .09, x + rnd(.003, -.003), .761 + i * .003, z - .08, { ry: .3 });
    for (let i = 0; i < 5; i++) { const a = -.5 + i * .25; k.box('paper', .058, .0015, .09, .34 + Math.sin(a) * .08, .761 + i * .0016, -.5 + (1 - Math.cos(a)) * .08, { ry: -a }); k.box(spine[i % 4], .02, .0006, .02, .34 + Math.sin(a) * .08, .7627 + i * .0016, -.5 + (1 - Math.cos(a)) * .08, { ry: -a }); }
    for (let i = 0; i < 4; i++) k.cyl(i % 2 ? 'brass' : 'chrome', .016, .016, .004, .56, .761 + i * .0045, .05, { seg: 14 });
    for (const [x, z] of [[-.3, .55], [.28, -.3], [-.35, -.52]]) { k.cyl('cream' in M ? 'cream' : cream, .05, .05, .006, x, .761, z, { seg: 18 }); k.cyl('glass', .034, .03, .11, x, .767, z, { seg: 14 }); }
  });
  const dining = k => {
    for (const s of [-1, 1]) { k.rod('blackMetal', .016, s * .2, 0, .21, s * .17, .44, .16, { r1: .022 }); k.rod('blackMetal', .016, s * .22, 0, -.24, s * .18, .44, -.18, { r1: .022 }); k.rod('blackMetal', .016, s * .2, .42, -.19, s * .235, .7, -.2); }
    k.box('blackMetal', .42, .035, .4, 0, .41, 0, { r: .012, seg: 1 });
    k.box('leatherWhite', .48, .07, .46, 0, .44, .005, { r: .03 });
    k.extrude('leatherWhite', sector(.3, .345, PI - .95, PI + .95, 14), .24, 0, .62, .1, { flat: true, bevel: .02 });
    k.solid(-.25, .25, -.25, .25, .9);
  };
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + PI / 6, r = 1.08 + (i === 1 ? .12 : 0); const x = GX + Math.sin(a) * r, z = GZ + Math.cos(a) * r; at(x, z, a + PI + rnd(.14, -.14), dining); }
  at(GX, GZ, 0, k => {
    k.lathe('blackMetal', [[.46, 0], [.45, .035], [.34, .14], [.12, .2], [.03, .22], [0, .22]], 0, 1.9, 0, { seg: 40 });
    k.lathe('brass', [[.45, .006], [.44, .035], [.33, .12], [0, .17]], 0, 1.9, 0, { seg: 40 });
    k.cyl('glowSoft', .2, .2, .012, 0, 1.94, 0, { seg: 28 }); k.rod('blackMetal', .006, 0, 2.11, 0, 0, CH, 0, { seg: 6 }); k.lamp(0, 1.75, 0, 9, 'warm', 'down');
  });
  // game shelf wall
  const titles = ['HARBOUR LINES', 'ORCHARD KEEP', 'NINE LANTERNS', 'COBALT RUN', 'TIDEWATER ISLES', 'THE PAPER CROWN', 'SUMMIT & STONE', 'MONSOON MARKET', 'QUARTZ VALLEY', 'NIGHT FERRY', 'RIVER OF SALT', 'GLASSWORKS', 'SEVEN KITES', 'ORBITAL POST', 'LITTLE FOUNDRY', 'SPICE ROUTE'];
  const BOXC = ['#7c2f2a', '#233f57', '#b08a3e', '#3e5945', '#d9d2c2', '#27272b', '#6b4a68', '#2f6466'];
  const labels = M.picture(512, 1024, g => { titles.forEach((s, i) => { g.fillStyle = BOXC[i % 8]; g.fillRect(0, i * 64, 512, 64); g.fillStyle = i % 8 === 4 ? '#222' : '#f1ead8';
    g.fillRect(14, i * 64 + 8, 3, 48); g.beginPath(); g.arc(470, i * 64 + 32, 14, 0, 7); g.fill(); g.font = `bold 36px ${i % 2 ? 'serif' : 'sans-serif'}`; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(s, 246, i * 64 + 33, 400); }); }, { rough: .65 });
  const boxMat = BOXC.map(c => M.color(c, .7));
  const gameBox = (k, i, w, h, d, x, y, z) => { i %= 16;   // 16 titles in the atlas
    k.box(boxMat[i % 8], w, h, d, x, y, z, { r: .004, seg: 1 }); const v1 = 1 - i / 16, v0 = v1 - 1 / 16;
    if (w >= h) uvPlane(labels, w * .96, h * .9, x, y + h / 2, z + d / 2 + .0035, 0, v0, 1, v1);
    else uvPlane(labels, h * .94, w * .9, x, y + h / 2, z + d / 2 + .0035, 0, v0, 1, v1, { rz: PI / 2 }); };
  at(3.6, 5.2, PI / 2, k => {
    const W = 4.0, ys = [.55, 1.0, 1.45, 1.9, 2.35];
    k.box('woodBlack', W, 2.75, .015, 0, 0, .008);
    k.box('lacquerBlack', W, .5, .36, 0, .04, .18, { r: .01, seg: 1 }); for (let i = 1; i < 5; i++) k.box('brass', .006, .44, .004, -W / 2 + i * W / 5, .07, .362);
    for (const y of [...ys, 2.8]) k.box('walnut', W, .03, .34, 0, y - .03, .18);
    for (let i = 0; i <= 3; i++) k.box('walnut', .03, 2.26, .34, -W / 2 + .015 + i * (W - .03) / 3, .52, .18);
    let n = 0;
    for (const y of ys) for (let c = 0; c < 3; c++) {
      let x = -W / 2 + .07 + c * (W - .03) / 3; const end = x + 1.2;
      while (x < end - .12) { n += 7;
        if (rnd() < .5) { const w = rnd(.42, .32); if (x + w > end) break; let h = 0, m = 2 + (rnd(2.99) | 0); for (let j = 0; j < m && h < .3; j++) { const t = rnd(.1, .065); gameBox(k, n + j * 3, w - rnd(.04), t, rnd(.29, .24), x + w / 2, y + h, .18); h += t + .001; } x += w + .03; }
        else { let m = 3 + (rnd(3.9) | 0); for (let j = 0; j < m && x < end - .1; j++) { const w = rnd(.095, .06), h = rnd(.39, .3); gameBox(k, n + j, w, h, rnd(.29, .24), x + w / 2, y, .18); x += w + .004; } x += .04; }
      }
    }
    k.box('glowWarm', W - .1, .008, .012, 0, 2.755, .31); for (const x of [-1.3, 0, 1.3]) k.lamp(x, 2.6, .6, 1.8);
    k.solid(-W / 2, W / 2, 0, .38, 2.8);
  });

  // ---------- snack bar, fridge and popcorn machine on the south wall
  at(14.55, 7.55, PI, k => {
    k.box('lacquerBlack', 1.1, .82, .55, .55, .08, 0, { r: .012, seg: 1 }); k.box('blackMetal', 2.14, .08, .48, 0, 0, -.02);
    for (const x of [.28, .82]) k.box('brass', .012, .3, .012, x, .5, .285);
    k.box('marbleWhite', 2.26, .045, .62, 0, .9, .01, { r: .01, seg: 1 });
    // glass-door fridge
    k.box('blackMetal', 1.04, .82, .04, -.56, .08, -.255); for (const x of [-1.06, -.06]) k.box('blackMetal', .04, .82, .55, x, .08, 0); k.box('blackMetal', 1.04, .05, .55, -.56, .08, 0);
    k.box('glowWhite', .9, .012, .03, -.56, .86, -.15);
    for (const y of [.14, .5]) { k.box('chrome', .96, .008, .46, -.56, y, -.02); for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) {
      if (y > .3) k.cyl([spine[0], spine[1], spine[2], 'chrome'][(i + j) % 4], .033, .033, .12, -.97 + i * .103, y + .008, .1 - j * .13, { seg: 12 });
      else k.lathe(liquor[i % 2], [[0, 0], [.033, 0], [.033, .17], [.012, .22], [.012, .27], [0, .27]], -.97 + i * .103, y + .008, .1 - j * .13, { seg: 10 }); } }
    k.box('glass', .98, .76, .01, -.56, .11, .27); for (const x of [-1.05, -.07]) k.box('steel', .025, .78, .025, x, .1, .272); k.box('chrome', .02, .4, .025, -.14, .3, .3);
    k.lamp(-.56, .7, .15, .8, 'white');
    // popcorn machine
    k.at(.6, .945, -.02, 0, p => {
      p.box('lacquerBlack', .5, .14, .4, 0, 0, 0, { r: .02 }); p.box('brass', .5, .012, .4, 0, .14, 0);
      for (const x of [-.23, .23]) for (const z of [-.18, .18]) p.box('brass', .022, .44, .022, x, .15, z);
      for (const z of [-.183, .183]) p.box('glass', .44, .42, .004, 0, .155, z); for (const x of [-.233, .233]) p.box('glass', .004, .42, .34, x, .155, 0);
      p.box('lacquerBlack', .54, .09, .44, 0, .59, 0, { r: .025 }); p.lathe('brass', [[.27, 0], [.16, .07], [.03, .1], [0, .13]], 0, .68, 0, { seg: 4, ry: PI / 4, sz: .82 });
      p.lathe('chrome', [[0, 0], [.06, .005], [.085, .09], [.075, .09]], 0, .4, 0); p.rod('chrome', .006, 0, .49, 0, 0, .59, 0);
      p.box('glowWarm', .2, .008, .14, 0, .575, 0); p.lamp(0, .5, 0, 1.2);
      const g = new THREE.IcosahedronGeometry(.017, 0), mats = [], o = new THREE.Object3D();
      for (let i = 0; i < 240; i++) { const x = rnd(.2, -.2), z = rnd(.15, -.15), top = .1 - (x * x + z * z) * 2; o.position.set(x, .165 + rnd(top, 0), z); o.rotation.set(rnd(6), rnd(6), 0); o.scale.setScalar(rnd(1.2, .75)); o.updateMatrix(); mats.push(o.matrix.clone()); }
      p.instances(M.color('#efe3bd', .9), g, mats);
    });
    k.lathe('ceramicBlack', [[0, 0], [.07, 0], [.14, .1], [.128, .1], [.065, .02], [0, .018]], -.1, .945, .05);
    for (let i = 0; i < 26; i++) k.ball(M.color('#efe3bd', .9), .018, -.1 + rnd(.085, -.085), 1.02 + rnd(.04), .05 + rnd(.085, -.085), { seg: 6 });
    for (const x of [-.8, -.66, -.52]) k.cyl('glass', .034, .028, .13, x, .945, -.05, { seg: 14 });
    vase(k, -.98, .945, -.12, 1.1, 'ceramic');
    k.solid(-1.14, 1.14, -.3, .33, 1.7);
  });

  // ---------- dartboard and scoreboard
  const dart = M.picture(512, 512, g => { g.fillStyle = '#0c0c0d'; g.fillRect(0, 0, 512, 512); const N = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
    const seg = (r, a, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(256, 256); g.arc(256, 256, r, a - PI / 20, a + PI / 20); g.fill(); };
    N.forEach((n, i) => { const a = -PI / 2 + i * PI / 10, o = i % 2; for (const [r, c] of [[200, o ? '#1f6b43' : '#a3261f'], [186, o ? '#e6dabb' : '#161616'], [122, o ? '#1f6b43' : '#a3261f'], [108, o ? '#e6dabb' : '#161616']]) seg(r, a, c);
      g.fillStyle = '#e8e8e8'; g.font = '26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 256 + Math.cos(a) * 225, 256 + Math.sin(a) * 225); });
    for (const [r, c] of [[20, '#1f6b43'], [9, '#a3261f']]) { g.fillStyle = c; g.beginPath(); g.arc(256, 256, r, 0, 7); g.fill(); } }, { rough: .85 });
  at(3.59, -6.4, PI / 2, k => {
    k.cyl('walnut', .36, .36, .025, 0, 1.73 - .0125, .012, { rx: PI / 2, seg: 48 });
    k.cyl('blackMetal', .23, .23, .02, 0, 1.73 - .01, .034, { rx: PI / 2, seg: 40 });
    k.geo(dart, new THREE.CircleGeometry(.228, 48), 0, 1.73, .046);
    for (const [x, y] of [[.02, .09], [-.05, -.02], [.09, .03]]) { k.rod('steel', .003, x, 1.73 + y, .046, x * 1.05, 1.73 + y + .008, .09, { seg: 6 }); k.rod('brass', .006, x * 1.05, 1.738 + y, .09, x * 1.1, 1.746 + y, .14, { seg: 6 }); k.box('red', .036, .002, .04, x * 1.1, 1.746 + y, .155); k.box('red', .002, .036, .04, x * 1.1, 1.728 + y, .155); }
    k.cyl('blackMetal', .04, .04, .08, 0, 2.3, .06, { rx: PI / 2 + .5, seg: 12 }); k.lamp(0, 2.2, .35, 2.5);
  });
  kit.box('rubber', .05, .006, .9, 5.95, Y + .002, -6.4);
  // framed art and greenery
  framed(artDark, .72, .97, 3.59, Y + 1.75, -7.42, PI / 2);
  framed(artWide, 2.2, 1.0, 11.6, Y + 1.85, 7.84, PI);
  at(17.3, -7.35, 0, k => { plant(k, 'bird', 0, 0, 0, { h: 1.35, pot: 'black', seed: 21 }); k.solid(-.3, .3, -.3, .3, 1.35); });
  at(17.35, 1.55, 0, k => { plant(k, 'olive', 0, 0, 0, { h: 1.4, pot: 'white', seed: 22 }); k.solid(-.3, .3, -.3, .3, 1.4); });
  at(4.1, -7.45, 0, k => { plant(k, 'snake', 0, 0, 0, { h: .9, pot: 'black', seed: 23 }); k.solid(-.25, .25, -.25, .25, 1); });
  // ceiling: downlights and cove lines marking the zones
  for (const [x, z] of [[5.0, -6.8], [11.0, -6.8], [5.0, -2.2], [11.0, -2.2], [12.4, -5.6], [16.4, -5.6], [12.4, -1.9], [16.4, -1.9], [5.0, .9], [8.3, .9], [11.6, .9], [16.4, .9], [10.8, 4.2], [13.4, 3.0], [13.4, 6.9], [9.0, 5.2], [16.3, 3.0], [16.3, 7.0]]) kit.downlight(x, Y + CH, z, 7.5);
  kit.strip(3.75, Y + CH - .03, -7.78, 17.75, Y + CH - .03, -7.78, .8);
  kit.strip(3.75, Y + CH - .03, 7.7, 17.75, Y + CH - .03, 7.7, .8);
}
