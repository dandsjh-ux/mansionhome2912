import * as THREE from 'three';
import { ROOMS, WALLS, STAIR, RAILS, CEIL, FLOOR_H, floorY } from './plan.js';

// Structure: floors, ceilings, walls, curtain glazing, stairs, doors, slabs, roof.
export function build(ctx) {
  const { kit, M } = ctx, doors = [];
  const DOOR_H = 2.5;

  // ---------- floors and ceilings, room by room
  for (const [key, r] of Object.entries(ROOMS)) {
    kit.zone(key);
    const y = floorY(r.f), slabs = r.slabs || [[r.x0, r.x1, r.z0, r.z1]];
    for (const [a, b, c, d] of slabs) {
      kit.box(r.floor, b - a, .06, d - c, (a + b) / 2, y - .06, (c + d) / 2);
      kit.surfaces.push([a, b, c, d, y]);
    }
    const cm = r.ceil === undefined ? 'ceiling' : r.ceil;
    if (!cm || key === 'foyer') continue;
    const above = key === 'landing' ? ROOMS.topstair.slabs : [[r.x0, r.x1, r.z0, r.z1]];
    for (const [a, b, c, d] of above) kit.box(cm, b - a, .06, d - c, (a + b) / 2, y + CEIL, (c + d) / 2);
  }
  // entrance hall ceiling exists only under the landing slab
  kit.zone('foyer');
  for (const [a, b, c, d] of ROOMS.landing.slabs) kit.box('ceiling', b - a, .06, d - c, (a + b) / 2, CEIL, (c + d) / 2);

  // ---------- slab cores (with stair voids) and visible slab edges
  kit.zone('structure');
  const core = (a, b, c, d, y) => kit.box('charcoalDark', b - a, .27, d - c, (a + b) / 2, y - .335, (c + d) / 2);
  core(-18, -5.5, -8, 8, 4); core(3.5, 18, -8, 8, 4); core(-5.5, 3.5, -8, 0, 4); ROOMS.landing.slabs.forEach(s => core(...s, 4));
  core(-18, -5.5, -8, 8, 8); core(3.5, 18, -8, 8, 8); core(-5.5, 3.5, -8, 0, 8); ROOMS.topstair.slabs.forEach(s => core(...s, 8));
  // stairwell slab trims
  const trim = (x0, x1, z0, z1, y) => kit.box('blackMetal', x1 - x0, .4, z1 - z0, (x0 + x1) / 2, y - .4, (z0 + z1) / 2);
  trim(-5.5, -2, 1.2, 1.22, 4); trim(-2.02, -2, 1.2, 3, 4); trim(-2, 3.5, 3, 3.02, 4);
  trim(-5.5, -2, 1.2, 1.22, 8); trim(-2.02, -2, 1.2, 8, 8);
  // overhanging slab bands: [x0,x1,z0,z1] outer, minus house footprint
  const band = (o, i, y, h, soffit) => {
    const parts = [[o[0], o[1], o[2], i[2]], [o[0], o[1], i[3], o[3]], [o[0], i[0], i[2], i[3]], [i[1], o[1], i[2], i[3]]];
    for (const [a, b, c, d] of parts) if (b - a > .01 && d - c > .01) {
      kit.box('charcoal', b - a, h, d - c, (a + b) / 2, y, (c + d) / 2);
      if (soffit) kit.box('soffit', b - a - .08, .03, d - c - .08, (a + b) / 2, y - .03, (c + d) / 2);
    }
  };
  band([-18.5, 18.5, -9.3, 8.45], [-18, 18, -8, 8], 3.55, .45, true);
  band([-18.5, 18.5, -9.0, 8.45], [-18, 18, -8, 8], 7.55, .45, true);
  band([-14.6, 18.9, -9.8, 8.6], [-14, 18, -8, 8], 11.55, .6, true);
  // roof
  kit.box('charcoalDark', 32, .44, 16, 2, 11.68, 0);
  kit.box('gravel', 31, .04, 15, 2, 12.12, 0);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) kit.box('mirrorDark', 2.1, .04, 1.2, 8 + i * 2.2 - 4, 12.3, -3 + j * 1.6, { rx: .12 });
  kit.box('charcoalDark', 3, 1.1, 2, -9, 12.14, 3);
  // big frame around the second-floor bedrooms + vertical fins
  for (const x of [-18.35, 18.35]) kit.box('charcoal', .3, 3.6, 1.0, x, 4, -8.5);
  for (const x of [-11, -5.5, 0, 5.5]) kit.box('charcoal', .16, 3.6, .75, x, 4, -8.42);
  for (const [x, z] of [[17.7, 7.7], [12.6, 7.7]]) { kit.box('charcoalDark', .28, 3.6, .28, x, 0, z, { solid: true }); }
  // black slatted screens on the street side
  for (let i = 0; i < 26; i++) kit.box('blackMetal', .05, 3.55, .14, -17.9 + i * .27, 8, 8.05 * 1, { });
  for (let i = 0; i < 14; i++) kit.box('charcoalDark', .06, 3.55, .16, 11.2 + i * .5, 4, 8.24);
  // LED lines tucked under the slab edges
  kit.strip(-17.8, 3.5, -9.15, 17.8, 3.5, -9.15, 1.4); kit.strip(-17.8, 7.5, -8.85, 17.8, 7.5, -8.85, .9); kit.strip(-13.8, 11.5, -9.6, 18, 11.5, -9.6, .9);
  kit.strip(-17.8, 3.5, 8.36, 17.8, 3.5, 8.36, 1.2);
  // street-side cladding joints
  for (const y of [1.2, 2.4]) for (const [a, b] of [[-18, -17.2], [-10.8, -5.6], [3.6, 7.4]]) kit.box('charcoalDark', b - a, .015, .02, (a + b) / 2, y, 8.155);

  // ---------- walls
  const run = (w, s0, s1, y0, y1, off, th, mat, o = {}) => {       // box along the wall's run
    if (s1 - s0 < .004 || y1 - y0 < .004) return;
    const m = (s0 + s1) / 2;
    if (w.a === 'x') kit.box(mat, s1 - s0, y1 - y0, th, m, y0, w.c + off, o); else kit.box(mat, th, y1 - y0, s1 - s0, w.c + off, y0, m, o);
  };
  const block = (w, s0, s1, y0, y1, th) => { const h = th / 2;
    if (w.a === 'x') kit.colliders.push([s0, s1, y0, y1, w.c - h, w.c + h]); else kit.colliders.push([w.c - h, w.c + h, y0, y1, s0, s1]); };

  WALLS.forEach(w => {
    kit.zone('walls' + w.f);
    const Y = floorY(w.f), H = w.tall || CEIL, holes = (w.holes || []).slice().sort((a, b) => a.at - b.at);
    if (w.g) return glazing(w, Y, H, holes);
    const t = w.t;
    const solidPart = (s0, s1, y0, y1) => {
      if (s1 - s0 < .004 || y1 - y0 < .004) return;
      for (const [side, base, alt] of [[-1, w.neg, w.negAt], [1, w.pos, w.posAt]]) {
        let cuts = [[s0, s1, base]];
        for (const [a, b, m] of alt || []) cuts = cuts.flatMap(([c0, c1, cm]) => [[c0, Math.min(c1, a), cm], [Math.max(c0, a), Math.min(c1, b), m], [Math.max(c0, b), c1, cm]]).filter(c => c[1] - c[0] > .001);
        for (const [a, b, m] of cuts) run(w, a, b, y0, y1, side * t / 4, t / 2, m);
      }
      block(w, s0, s1, y0, y1, t);
    };
    let s = w.from;
    for (const h of holes) {
      const a = h.at - h.w / 2, b = h.at + h.w / 2, top = Y + (h.h || DOOR_H), sill = Y + (h.sill || 0);
      solidPart(s, a, Y, Y + CEIL); solidPart(a, b, top, Y + CEIL); if (h.sill) solidPart(a, b, Y, sill);
      const fr = .045, d = t + .03;                                   // black reveal frame
      if (h.k !== 'open' || h.h < 3.5) {
        run(w, a, a + fr, sill, top, 0, d, 'blackMetal'); run(w, b - fr, b, sill, top, 0, d, 'blackMetal'); run(w, a, b, top - fr, top, 0, d, 'blackMetal');
        if (h.sill) run(w, a, b, sill, sill + fr, 0, d, 'blackMetal');
      }
      if (h.k === 'win') { run(w, a + fr, b - fr, sill + fr, top - fr, 0, .02, h.frost ? 'glassFrost' : 'glass');
        for (let i = 1, n = Math.round(h.w / 1.3); i < n; i++) run(w, a + h.w * i / n - .02, a + h.w * i / n + .02, sill, top, 0, .07, 'blackMetal');
        block(w, a, b, sill, top, .1); }
      if (h.k === 'door') doors.push(makeDoor(w, a + fr, b - fr, Y, (h.h || DOOR_H) - fr, 'lacquerBlack'));
      if (h.k === 'garage') { for (let i = 0; i < 12; i++) run(w, a + fr, b - fr, sill + .01 + i * .221, sill + .222 + i * .221, .04 + (i % 2) * .008, .05, 'charcoalDark'); block(w, a, b, Y, top, .2); }
      s = b;
    }
    solidPart(s, w.to, Y, Y + CEIL);
    // skirting on interior faces
    const sk = (s0, s1) => { if (s1 - s0 < .05) return; const inn = (m) => m !== 'charcoal' && !/tile|marble/i.test(m);
      if (inn(w.neg)) run(w, s0, s1, Y, Y + .09, -(t / 2 + .006), .012, 'blackMetal'); if (inn(w.pos)) run(w, s0, s1, Y, Y + .09, t / 2 + .006, .012, 'blackMetal'); };
    s = w.from + .08; for (const h of holes) { if (h.sill) continue; sk(s, h.at - h.w / 2); s = h.at + h.w / 2; } sk(s, w.to - .08);
  });

  function glazing(w, Y, H, holes) {
    const fr = .05, d = .12, L = w.to - w.from;
    run(w, w.from, w.to, Y + H - .07, Y + H, 0, d, 'blackMetal');
    if (H > CEIL) run(w, w.from, w.to, Y + 3.62, Y + 3.7, 0, d, 'blackMetal');
    const segs = []; let s = w.from; for (const h of holes) { segs.push([s, h.at - h.w / 2]); s = h.at + h.w / 2; } segs.push([s, w.to]);
    for (const [a, b] of segs) {
      if (b - a < .01) continue;
      run(w, a, b, Y, Y + .05, 0, d, 'blackMetal');
      const n = Math.max(1, Math.round((b - a) / 1.85));
      for (let i = 0; i <= n; i++) { const p = a + (b - a) * i / n; run(w, p - fr / 2, p + fr / 2, Y, Y + H, 0, d, 'blackMetal'); }
      for (let i = 0; i < n; i++) run(w, a + (b - a) * i / n, a + (b - a) * (i + 1) / n, Y + .05, Y + H - .07, 0, .02, 'glass');
      block(w, a, b, Y, Y + H, .14);
    }
    for (const h of holes) {
      const a = h.at - h.w / 2, b = h.at + h.w / 2, top = Y + (h.h || CEIL - .07);
      if (h.k === 'entrance') {
        run(w, a, b, top, top + .08, 0, d, 'blackMetal'); run(w, a, b, top + .08, Y + H - .07, 0, .02, 'glass');
        doors.push(makeDoor(w, a + .02, b - .02, Y, h.h - .01, 'blackWood', true));
      } else { // parked sliding panel, tucked beside the opening
        const pw = Math.min(h.w / 2, 1.5);
        run(w, b, b + pw, Y + .03, top, -.09, .02, 'glass'); run(w, b - .02, b + .04, Y + .03, top, -.09, .05, 'blackMetal'); run(w, b + pw - .04, b + pw, Y + .03, top, -.09, .05, 'blackMetal');
        run(w, a, b, Y - .005, Y + .004, 0, .1, 'steel');
        if (H > CEIL) run(w, a, b, top, Y + H - .07, 0, .02, 'glass');
      }
    }
  }

  // ---------- doors that swing open as you come near
  function makeDoor(w, a, b, y, h, mat, big) {
    const L = b - a, g = new THREE.Group(), th = big ? .07 : .045;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(L, h, th), big ? M.woodBlack : M[mat] || M.lacquerBlack);
    leaf.position.set(L / 2, h / 2, 0); leaf.castShadow = false; g.add(leaf);
    for (const s of [-1, 1]) { const hd = new THREE.Mesh(new THREE.BoxGeometry(big ? .035 : .02, big ? 1.9 : .3, .02), big ? M.brass : M.steel);
      hd.position.set(L - (big ? .16 : .08), big ? 1.35 : 1.05, s * (th / 2 + .035)); g.add(hd); }
    if (w.a === 'x') { g.position.set(a, y, w.c); g.userData.base = 0; g.userData.dir = w.c === 8 ? 1 : -1; }
    else { g.position.set(w.c, y, b); g.userData.base = Math.PI / 2; g.userData.dir = 1; }
    g.rotation.y = g.userData.base; g.userData.mid = new THREE.Vector3(w.a === 'x' ? (a + b) / 2 : w.c, y, w.a === 'x' ? w.c : (a + b) / 2);
    g.userData.open = 0; g.userData.reach = big ? 2.6 : 1.7; kit.dynamic.add(g); return g;
  }
  kit.update((dt, t, player) => { for (const g of doors) { const u = g.userData, p = player.pos;
    const near = Math.abs(p.y - u.mid.y) < 1.5 && Math.hypot(p.x - u.mid.x, p.z - u.mid.z) < u.reach;
    u.open += ((near ? 1 : 0) - u.open) * Math.min(1, dt * 4.5); g.rotation.y = u.base + u.dir * u.open * 1.62; } });

  // ---------- stairs
  const st = STAIR, N = 12, rise = FLOOR_H / 2 / N, going = (st.z1 - st.z0) / N;
  for (const f of [0, 1]) {
    kit.zone(f ? 'landing' : 'foyer');
    const Y = floorY(f), tm = 'marbleBlack';
    const cW = (st.xW0 + st.xW1) / 2, wW = st.xW1 - st.xW0, cE = (st.xE0 + st.xE1) / 2, wE = st.xE1 - st.xE0;
    for (let i = 0; i < N; i++) {
      if (i < N - 1) kit.box(tm, wW, .06, going + .03, cW, Y + rise * (i + 1) - .06, st.z0 + going * (i + .5));
      kit.box(tm, wE, .06, going + .03, cE, Y + 2 + rise * (i + 1) - .06 - (i === N - 1 ? .002 : 0), st.z1 - going * (i + .5));
      if (i % 3 === 1) { kit.lamp(cW, Y + rise * (i + 1) + .3, st.z0 + going * i, .5); }
      kit.box('glowWarm', wW - .2, .012, .012, cW, Y + rise * (i + 1) - .075, st.z0 + going * i + .03);
      kit.box('glowWarm', wE - .2, .012, .012, cE, Y + 2 + rise * (i + 1) - .075, st.z1 - going * i - .03);
    }
    kit.box(tm, st.xE1 - st.xW0, .1, st.land - st.z1 + .02, (st.xW0 + st.xE1) / 2, Y + 1.9, (st.z1 + st.land) / 2);
    // steel spines
    const spine = (x, za, ya, zb, yb) => { const L = Math.hypot(zb - za, yb - ya); kit.box('blackMetal', .14, .2, L, x, (ya + yb) / 2 - .32, (za + zb) / 2, { rx: -Math.atan2(yb - ya, zb - za) }); };
    spine(cW, st.z0, Y + .1, st.z1 + .1, Y + 2.05); 
    kit.box('blackMetal', .14, .2, Math.hypot(st.z1 - st.z0, 2), cE, Y + 2 + 1 - .32, (st.z0 + st.z1) / 2, { rx: Math.atan2(2, st.z1 - st.z0) });
    // glass sides (sheared panels) + handrails
    const side = (x, za, ya, zb, yb) => { const p = new THREE.BufferGeometry(), a = .02, h = 1.0;
      const q = [[za, ya - a], [zb, yb - a], [zb, yb + h], [za, ya + h]];
      p.setAttribute('position', new THREE.Float32BufferAttribute(q.flatMap(v => [x, v[1], v[0]]), 3)); p.setIndex([0, 1, 2, 0, 2, 3]); p.computeVertexNormals();
      kit.geo('glass', p); kit.rod('blackMetal', .02, x, ya + h, za, x, yb + h, zb); };
    side(st.xW1 - .01, st.z0, Y + .1, st.z1, Y + 2.05); side(st.xE1 + .02, st.z1, Y + 2.05, st.z0, Y + 4.02);
    side(st.xE0 + .01, st.z1, Y + 2.05, st.z0, Y + 4.02);
    rail(st.xW0, st.land - .03, st.xE1, st.land - .03, Y + 2); rail(st.xE1, st.z1, st.xE1, st.land - .03, Y + 2);
    kit.ramps.push({ x0: st.xW0, x1: st.xW1 + .03, z0: st.z0, z1: st.z1, y0: Y, y1: Y + 2 }, { x0: st.xE0, x1: st.xE1, z0: st.z0, z1: st.z1, y0: Y + 4, y1: Y + 2 });
    kit.surfaces.push([st.xW0, st.xE1, st.z1, st.land, Y + 2]);
    // stop walking through the sides
    kit.colliders.push([st.xW1, st.xE0, Y + 1.2, Y + 4.9, st.z0 + 1.2, st.z1]);
    for (let i = 0; i < 4; i++) { const z0 = st.z0 + i * .84, z1 = z0 + .84; kit.colliders.push([st.xW1 - .01, st.xW1 + .04, Y + i * .5, Y + i * .5 + 1.4, z0, z1]);
      kit.colliders.push([st.xE1, st.xE1 + .05, Y + 4 - (i + 1) * .5 - .2, Y + 4 - i * .5 + 1, z0, z1]); }
  }
  function rail(x0, z0, x1, z1, y) {
    const L = Math.hypot(x1 - x0, z1 - z0), ax = Math.abs(x1 - x0) > Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, n = Math.max(1, Math.round(L / 1.6));
    const bx = (m, a, h, d, yy) => ax ? kit.box(m, a, h, d, cx, yy, cz) : kit.box(m, d, h, a, cx, yy, cz);
    bx('blackMetal', L, .07, .05, y); bx('glass', L, .98, .015, y + .07); bx('blackMetal', L, .035, .045, y + 1.04);
    kit.colliders.push([Math.min(x0, x1) - .03, Math.max(x0, x1) + .03, y, y + 1.1, Math.min(z0, z1) - .03, Math.max(z0, z1) + .03]);
  }
  for (const [f, ...r] of RAILS) { kit.zone(['foyer', 'landing', 'topstair'][f]); rail(...r, floorY(f)); }

  // pocket of space under the lower flight is closed off for walking
  kit.colliders.push([st.xE0 - .02, st.xE1, 0, 1.7, st.z0 + .1, st.z1], [st.xW0, st.xE1, 0, 1.85, st.z1 + .02, st.land]);
}
