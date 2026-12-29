import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Procedural planting: real curved, folded blades (geometry, no alpha cards), seeded and deterministic.
//
//   plant(kit, kind, x, y, z, {h, seed, pot})
//     kinds: 'palm' 'monstera' 'fiddle' 'snake' 'fern' 'olive' 'bird' (indoor/large) ;
//            'bush' 'grass' 'lavender' 'bougainvillea' 'orchid' 'flowers' 'trailing'
//     y = the surface the plant/pot stands on. h = total height in metres INCLUDING the pot.
//     ('trailing': y = surface the pot stands on, h = how far the vines hang BELOW it.)
//     pot: 'white'|'black'|'concrete'|null  (default 'white')
//     Potted plants of h >= .7 add their own small collider.
//   tree(kit, kind, x, y, z, {h, seed})   kinds: 'royalpalm' 'fanpalm' 'frangipani' 'raintree'

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (x, y, z, k) => (Math.imul((x * 131 | 0) + 7919, 73856093) ^ Math.imul((y * 71 | 0) + 13, 19349663) ^ Math.imul((z * 191 | 0) + 101, 83492791) ^ k) >>> 0;

// ---------- blade: base at origin, runs along +Z, width along X, V-folded and bent downward by `droop`
const SHAPES = {
  lance: t => Math.sin(Math.PI * Math.min(1, t * .88 + .08)) * (1 - t * t * .35),
  oval: t => Math.pow(Math.sin(Math.PI * (t * .94 + .03)), .65),
  paddle: t => Math.pow(Math.sin(Math.PI * (t * .93 + .035)), .5),
  grass: t => (1 - t * t) * .95 + .04,
  sword: t => t < .75 ? .75 + .25 * Math.sin(t * 4) : (1 - t) * 4 * .78 + .03,
  fiddle: t => Math.max(.06, Math.sin(Math.PI * (t * .93 + .04)) ** .55 * (.72 + .34 * t - .2 * Math.exp(-(((t - .4) / .14) ** 2)))),
  monstera: t => Math.max(.05, Math.sin(Math.PI * (t * .86 + .1)) ** .5 * (1 - .25 * t)),
};
export function blade(len, wid, o = {}) {
  const n = o.segs || 5, shape = typeof o.shape === 'function' ? o.shape : SHAPES[o.shape || 'lance'];
  const two = !!o.flat, cols = two ? 2 : 3, pos = [], uv = [], idx = [];
  let y = 0, z = 0, a = o.lift || 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    let w = wid / 2 * shape(t), notch = 1;
    if (o.slits && i > 1 && i < n - 1 && i % 2 === 1) notch = .34;
    const tw = (o.twist || 0) * t, c = Math.cos(tw), s = Math.sin(tw);
    const uy = Math.cos(a), uz = -Math.sin(a), f = (o.fold ?? .25) * w, wave = (o.wave || 0) * Math.sin(t * 17) * wid;
    for (let j = 0; j < cols; j++) {
      const sx = two ? (j ? 1 : -1) : j - 1, k = notch < 1 ? notch : 1;
      const xx = sx * w * k, lift = (sx ? f * k * k + wave : 0);
      const back = o.slits && sx ? -len / n * (notch < 1 ? 1.3 : .2) : 0;
      pos.push(xx * c - lift * s * uy, y + uy * (lift * c + xx * s) + Math.sin(a) * back, z + uz * (lift * c + xx * s) + Math.cos(a) * back);
      uv.push(sx * .5 + .5, t);
    }
    if (i < n) { a -= (o.droop || 0) / n; y += Math.sin(a) * len / n; z += Math.cos(a) * len / n; }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < cols - 1; j++) {
    const p = i * cols + j; idx.push(p, p + 1, p + cols, p + 1, p + cols + 1, p + cols);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  g.userData.end = V(0, y, z);
  return g;
}
const _M = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _E = new THREE.Euler(), _P = V(0, 0, 0), _S = V(1, 1, 1);
// yaw about Y, pitch raises the tip, roll about the blade's own axis
export function xf(g, x, y, z, yaw = 0, pitch = 0, roll = 0, s = 1) {
  _E.set(-pitch, yaw, roll, 'YXZ'); _Q.setFromEuler(_E);
  g.applyMatrix4(_M.compose(_P.set(x, y, z), _Q, _S.set(s, s, s))); return g;
}
// collects blades per material so each plant costs only a few kit.geo calls
class Bag {
  constructor() { this.m = new Map(); }
  add(mat, g) { let a = this.m.get(mat); if (!a) this.m.set(mat, a = []); a.push(g); return g; }
  put(mat, g, x, y, z, yaw, pitch, roll, s) { return this.add(mat, xf(g, x, y, z, yaw, pitch, roll, s)); }
  flush(kit, x, y, z) { for (const [mat, a] of this.m) kit.geo(mat, a.length > 1 ? mergeGeometries(a, false) : a[0], x, y, z); this.m.clear(); }
}
// tapered tube through points
function limb(pts, r0, r1, seg = 6, tseg) {
  const c = new THREE.CatmullRomCurve3(pts), n = tseg || Math.max(3, (pts.length - 1) * 4), fr = c.computeFrenetFrames(n, false);
  const pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = c.getPointAt(t), r = typeof r0 === 'function' ? r0(t) : r0 + (r1 - r0) * t;
    for (let j = 0; j <= seg; j++) {
      const a = j / seg * TAU, nx = fr.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a));
      pos.push(p.x + nx.x * r, p.y + nx.y * r, p.z + nx.z * r); nor.push(nx.x, nx.y, nx.z); uv.push(j / seg, t * 3);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.userData.curve = c; return g;
}
const gem = (rx, ry, rz) => { const g = new THREE.OctahedronGeometry(1, 0); g.scale(rx, ry, rz); g.setIndex([...Array(g.attributes.position.count).keys()]); return g; };

// ---------- pinnate frond: arching rachis with paired leaflets. Base at origin, towards +Z.
function frond(bag, matLeaf, matStem, len, o, R) {
  const pts = [], n = 7; let y = 0, z = 0, a = o.lift;
  for (let i = 0; i <= n; i++) { pts.push(V(0, y, z)); y += Math.sin(a) * len / n; z += Math.cos(a) * len / n; a -= o.droop / n * (.4 + 1.2 * i / n); }
  const r = limb(pts, o.r, o.r * .2, 4, 8), c = r.userData.curve;
  const parts = [], count = o.count;
  for (let i = 0; i < count; i++) {
    const t = .16 + .83 * i / count, p = c.getPointAt(t), tg = c.getTangentAt(t), el = Math.atan2(tg.y, tg.z);
    const L = len * o.leaflet * Math.sin(Math.PI * (t * .78 + .12)) * (.85 + R() * .3);
    for (const s of [-1, 1]) {
      const g = blade(L, L * o.wide, { segs: o.segs || 2, shape: 'lance', fold: .3, droop: o.hang + R() * .3, flat: o.flat });
      // swept toward the tip, hanging off the rachis
      xf(g, 0, 0, 0, s * (o.sweep + R() * .15), o.up, s * .15);
      xf(g, p.x, p.y, p.z, 0, el);
      parts.push(g);
    }
  }
  const tip = blade(len * o.leaflet * .7, len * o.leaflet * o.wide * .7, { segs: 2, droop: .4, flat: o.flat });
  const e = c.getPointAt(1), et = c.getTangentAt(1); xf(tip, e.x, e.y, e.z, 0, Math.atan2(et.y, et.z)); parts.push(tip);
  const leaves = mergeGeometries(parts, false);
  return (yaw, x, yy, zz, roll = 0, s = 1) => {
    bag.put(matStem, r.clone(), x, yy, zz, yaw, 0, roll, s);
    bag.put(matLeaf, leaves.clone(), x, yy, zz, yaw, 0, roll, s);
  };
}

// ---------- pot: lathed vessel with rolled rim and soil. returns soil height above y
const POT = { white: 'ceramic', black: 'ceramicBlack', concrete: 'concrete' };
function pot(kit, type, x, y, z, ph, rt, R) {
  const style = R() * 3 | 0, mat = POT[type] || 'ceramic';
  const rb = rt * (style === 0 ? .68 : style === 1 ? .55 : .86);
  const belly = style === 1 ? 1.08 : style === 0 ? .9 : .97;
  kit.lathe(mat, [[0, 0], [rb * .92, 0], [rb, ph * .03], [rb + (rt * belly - rb) * .6, ph * .22], [rt * (belly * .985 + .012), ph * .4], [rt * belly, ph * .58], [rt * (belly + 1) / 2, ph * .8], [rt, ph * .95], [rt * .985, ph], [rt * .9, ph], [rt * .87, ph * .9], [rt * .84, ph * .84]], x, y, z, { seg: rt > .15 ? 18 : 14 });
  const s = new THREE.CircleGeometry(rt * .87, rt > .15 ? 20 : 12); s.rotateX(-Math.PI / 2);
  kit.geo('soil', s, x, y + ph * .9, z);
  return ph * .9;
}

export function plant(kit, kind, x, y, z, o = {}) {
  const h = o.h || 1.2, type = o.pot === undefined ? 'white' : o.pot;
  const R = rng(o.seed !== undefined ? o.seed * 9973 + 17 : hash(x, y, z, kind.length * 31 + kind.charCodeAt(0)));
  const rr = (a, b) => a + (b - a) * R(), bag = new Bag();
  let b = 0, rt = .12;
  if (type) {
    const P = { palm: [.22, .14], monstera: [.28, .2], fiddle: [.22, .15], snake: [.32, .2], fern: [.36, .28], olive: [.26, .2], bird: [.24, .17],
      bush: [.42, .36], grass: [.4, .24], lavender: [.45, .36], bougainvillea: [.25, .2], orchid: [.28, .17], flowers: [.42, .24], trailing: [0, 0] }[kind] || [.28, .2];
    let ph = Math.min(.55, h * P[0]); rt = Math.min(.34, h * P[1]);
    if (kind === 'trailing') { ph = Math.min(.2, .09 + h * .08); rt = ph * .75; }
    b = pot(kit, type, x, y, z, ph, rt, R);
    if (h >= .7 && kind !== 'trailing') kit.solid(x - rt, x + rt, z - rt, z + rt, ph + .35, y);
  }
  const H = Math.max(.08, h - b);      // foliage height above the soil
  const sy = y + b;

  if (kind === 'palm') {
    const stems = 3, fr = [frond(bag, 'leaf', 'leafDark', H * .62, { lift: 1.15, droop: 1.7, r: H * .008, count: 10, leaflet: .34, wide: .13, sweep: .85, up: .1, hang: .7, flat: true }, R),
                           frond(bag, 'leafLight', 'leafDark', H * .5, { lift: 1.3, droop: 1.3, r: H * .007, count: 9, leaflet: .34, wide: .13, sweep: .8, up: .2, hang: .5, flat: true }, R)];
    let k = 0;
    for (let s = 0; s < stems; s++) {
      const a = s * 2.2 + R(), th = H * rr(.28, .5), tx = Math.cos(a) * H * .07, tz = Math.sin(a) * H * .07;
      bag.add('leafDark', limb([V(Math.cos(a) * .02, 0, Math.sin(a) * .02), V(tx * .5, th * .6, tz * .5), V(tx, th, tz)], H * .011, H * .007, 5, 5));
      for (let i = 0; i < 3; i++, k++) fr[k % 2](a + (i - 1) * 2.1 + rr(-.4, .4), tx, th, tz, rr(-.2, .2), rr(.85, 1.05));
    }
  } else if (kind === 'monstera') {
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + rr(-.3, .3), t = i / n, out = H * rr(.16, .32) * (1 - t * .4), top = H * (.28 + .6 * t + rr(-.05, .08));
      const L = H * rr(.36, .46), ex = Math.sin(a) * out, ez = Math.cos(a) * out;
      bag.add('leafDark', limb([V(0, 0, 0), V(ex * .35, top * .75, ez * .35), V(ex, top, ez)], H * .012, H * .007, 4, 5));
      bag.put(i % 3 ? 'leafDark' : 'leaf', blade(L, L * .86, { segs: 11, shape: 'monstera', slits: i > 2, fold: .2, droop: rr(.6, 1.1) }), ex, top, ez, a, rr(.05, .45), rr(-.3, .3));
    }
  } else if (kind === 'fiddle') {
    const lean = V(rr(-.04, .04), 0, rr(-.04, .04));
    const trunk = [V(0, 0, 0), V(lean.x * H, H * .35, lean.z * H), V(-lean.x * H * .5, H * .62, lean.z * H), V(lean.x * H * .4, H * .9, 0)];
    const t = limb(trunk, H * .02, H * .007, 7, 14); bag.add('bark', t); const c = t.userData.curve;
    const n = 30;
    for (let i = 0; i < n; i++) {
      const u = .42 + .58 * i / (n - 1), p = c.getPoint(u), a = i * 2.39 + rr(-.3, .3), L = H * rr(.13, .19) * (i > n - 5 ? .7 : 1);
      const reach = .025 * H;
      bag.put(i % 4 === 0 ? 'leaf' : 'leafDark', blade(L, L * .72, { segs: 7, shape: 'fiddle', fold: .22, droop: rr(.3, 1), wave: .03 }),
        p.x + Math.sin(a) * reach, p.y, p.z + Math.cos(a) * reach, a, rr(-.05, .75) + (i > n - 5 ? .5 : 0), rr(-.35, .35));
    }
  } else if (kind === 'snake') {
    const n = 17;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, rad = rt * .6 * Math.sqrt(i / n), L = H * (i < 4 ? rr(.85, 1) : rr(.45, .9));
      bag.put(i % 3 === 0 ? 'leaf' : 'leafDark', blade(L, Math.min(.09, H * .1) * rr(.8, 1.15), { segs: 7, shape: 'sword', fold: .45, droop: rr(-.05, .14), twist: rr(-.9, .9), lift: 0 }),
        Math.sin(a) * rad, -.01, Math.cos(a) * rad, a, Math.PI / 2 - rr(.01, .16) * (.3 + i / n), 0);
    }
  } else if (kind === 'fern') {
    const fr = [0, 1, 2].map(i => frond(bag, i === 1 ? 'leafLight' : 'leaf', 'leafDark', H * rr(.85, 1.15), { lift: .65 + i * .3, droop: 1.9, r: H * .006, count: 9, leaflet: .2, wide: .32, sweep: 1.25, up: 0, hang: .35, flat: true }, R));
    for (let i = 0; i < 11; i++) fr[i % 3](i * 2.39 + rr(-.2, .2), 0, 0, 0, rr(-.25, .25), rr(.75, 1));
  } else if (kind === 'olive') {
    const fork = V(rr(-.04, .04) * H, H * .42, rr(-.04, .04) * H);
    bag.add('bark', limb([V(0, 0, 0), V(H * .03, H * .14, -H * .02), V(-H * .025, H * .29, H * .02), fork], H * .032, H * .018, 7, 10));
    const tips = [];
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5 + R(), e = V(fork.x + Math.sin(a) * H * .2, H * rr(.62, .86), fork.z + Math.cos(a) * H * .2);
      bag.add('bark', limb([fork, fork.clone().lerp(e, .5).add(V(0, H * .05, 0)), e], H * .012, H * .004, 4, 5)); tips.push(e);
    }
    tips.push(V(fork.x, H * .9, fork.z));
    const grey = 'leafLight';
    const lg = blade(1, .28, { segs: 2, flat: true, droop: .3 });
    for (let i = 0; i < 240; i++) {
      const t = tips[i % tips.length], u = V(rr(-1, 1), rr(-1, 1), rr(-1, 1)); if (u.lengthSq() > 1) u.multiplyScalar(.6);
      bag.put(i % 3 ? grey : 'leafDark', lg.clone(), t.x + u.x * H * .14, t.y + u.y * H * .1, t.z + u.z * H * .14, rr(0, TAU), rr(-.5, 1), rr(-1, 1), H * rr(.06, .085));
    }
  } else if (kind === 'bird') {
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i % 2 ? 0 : Math.PI) + rr(-.9, .9), top = H * (.3 + .36 * i / n + rr(-.04, .04)), out = H * rr(.04, .16);
      const ex = Math.sin(a) * out, ez = Math.cos(a) * out, L = H * rr(.3, .4);
      bag.add('leafDark', limb([V(ex * .1, 0, ez * .1), V(ex * .5, top * .65, ez * .5), V(ex, top, ez)], H * .014, H * .006, 5, 5));
      bag.put(i % 3 === 1 ? 'leafDark' : 'leaf', blade(L, L * .42, { segs: 9, shape: 'paddle', fold: .2, droop: rr(.25, .9), wave: .025 }), ex, top, ez, a, rr(.75, 1.25), rr(-.2, .2));
    }
  } else if (kind === 'bush') {
    const r = H * .62, lg = blade(1, .6, { segs: 2, shape: 'oval', flat: true, droop: .5 });
    for (let i = 0; i < 260; i++) {
      const a = i * 2.39, u = (i + .5) / 260, el = Math.asin(u * 1.15 - .15), k = rr(.65, 1);
      const px = Math.cos(el) * Math.sin(a) * r * k, pz = Math.cos(el) * Math.cos(a) * r * k, py = H * .14 + Math.max(0, Math.sin(el)) * H * .76 * k;
      bag.put(i % 5 === 0 ? 'leafLight' : i % 2 ? 'leaf' : 'leafDark', lg.clone(), px * .8, py, pz * .8, a + rr(-.5, .5), el * .5 + rr(-.3, .6), rr(-.6, .6), Math.min(.17, H * .23) * rr(.8, 1.2));
    }
  } else if (kind === 'grass') {
    const n = 90;
    for (let i = 0; i < n; i++) {
      const a = i * 2.39, rad = rt * .7 * Math.sqrt(R()), L = H * rr(.65, 1.12), lean = rr(.02, .5);
      bag.put(i % 4 === 0 ? 'leafLight' : 'leaf', blade(L, Math.max(.008, H * .016), { segs: 4, shape: 'grass', flat: true, droop: rr(.15, 1.3) * (.4 + lean) }),
        Math.sin(a) * rad, 0, Math.cos(a) * rad, a + rr(-.4, .4), Math.PI / 2 - lean, 0);
    }
  } else if (kind === 'lavender') {
    const lg = blade(1, .09, { segs: 2, shape: 'grass', flat: true, droop: .5 });
    for (let i = 0; i < 40; i++) { const a = i * 2.39, rad = rt * .7 * Math.sqrt(R());
      bag.put('leafLight', lg.clone(), Math.sin(a) * rad, 0, Math.cos(a) * rad, a, rr(.6, 1.4), 0, H * rr(.35, .55)); }
    const st = blade(1, .012, { segs: 2, shape: () => 1, flat: true, droop: .1 });
    for (let i = 0; i < 30; i++) {
      const a = i * 2.39, lean = rr(.03, .36), L = H * rr(.7, 1), rad = rt * .5 * Math.sqrt(R());
      const g = st.clone(), end = st.userData.end;
      const bx = Math.sin(a) * rad, bz = Math.cos(a) * rad;
      bag.put('leaf', g, bx, 0, bz, a, Math.PI / 2 - lean, rr(0, 3), L);
      const tip = end.clone().applyEuler(_E.set(-(Math.PI / 2 - lean), a, 0, 'YXZ')).multiplyScalar(L);
      for (let k = 0; k < 4; k++) bag.add('petalPurple', gem(.011 - k * .0016, .018, .011 - k * .0016).translate(bx + tip.x, tip.y - k * .024, bz + tip.z));
    }
  } else if (kind === 'bougainvillea') {
    const bract = R() < .5 ? 'petalPink' : (o.seed % 2 ? 'petalPurple' : 'petalPink');
    const tips = [];
    for (let i = 0; i < 7; i++) {
      const a = i * 2.39, top = H * rr(.55, 1), out = H * rr(.12, .34);
      const e = V(Math.sin(a) * out, top, Math.cos(a) * out);
      const pts = [V(0, 0, 0), V(e.x * .2, top * .6, e.z * .2), V(e.x * .7, top * 1.02, e.z * .7), e.clone().add(V(0, -top * .08, 0))];
      const l = limb(pts, H * .009, H * .003, 4, 8); bag.add('bark', l); tips.push(l.userData.curve);
    }
    const lg = blade(1, .75, { segs: 2, shape: 'oval', flat: true, droop: .5 });
    for (let i = 0; i < 250; i++) {
      const c = tips[i % tips.length], p = c.getPoint(rr(.35, 1)), flower = (i % 5) < 2;
      const jit = H * .07;
      bag.put(flower ? bract : i % 2 ? 'leaf' : 'leafDark', lg.clone(), p.x + rr(-jit, jit), p.y + rr(-jit, jit), p.z + rr(-jit, jit), rr(0, TAU), rr(-.4, .9), rr(-1, 1), Math.min(.11, H * .09) * rr(.6, 1.1) * (flower ? .9 : 1));
    }
  } else if (kind === 'orchid') {
    for (let i = 0; i < 5; i++) bag.put('leafDark', blade(H * rr(.28, .4), H * .11, { segs: 6, shape: 'oval', fold: .3, droop: rr(.8, 1.5) }), 0, .005, 0, i * 2.39, rr(.25, .6), 0);
    const petal = blade(1, .9, { segs: 3, shape: 'oval', fold: .15, droop: .3 });
    for (let s = 0; s < 2; s++) {
      const a = s ? 2.3 + R() : R(), d = V(Math.sin(a), 0, Math.cos(a));
      const top = H * (s ? .82 : .96);
      const l = limb([V(0, 0, 0), d.clone().multiplyScalar(H * .03).setY(top * .7), d.clone().multiplyScalar(H * .16).setY(top), d.clone().multiplyScalar(H * .34).setY(top * .82)], .0045, .0025, 4, 12);
      bag.add('leaf', l);
      for (let i = 0; i < 6; i++) {
        const p = l.userData.curve.getPoint(.56 + i * .086), face = a + rr(-.6, .6) + Math.PI / 2 * (i % 2 ? 1 : -1) * .5, sz = Math.max(.02, H * .055) * (1 - i * .05);
        for (let k = 0; k < 5; k++) { const g = petal.clone(), w = sz * (k === 1 || k === 4 ? 1.25 : .9);
          g.scale(w, w, w); g.rotateX(-Math.PI / 2); g.rotateZ(k * TAU / 5); g.rotateY(face); g.translate(p.x, p.y, p.z); bag.add('petalWhite', g); }
        bag.add('petalYellow', gem(.007, .007, .007).translate(p.x + Math.sin(face) * .01, p.y, p.z + Math.cos(face) * .01));
      }
    }
  } else if (kind === 'flowers') {
    const cols = ['petalWhite', 'petalPink', 'petalRed', 'petalYellow', 'petalPurple'];
    const c1 = cols[o.seed !== undefined ? o.seed % 5 : R() * 5 | 0], c2 = 'petalWhite';
    const petal = blade(1, .7, { segs: 2, shape: 'oval', fold: .35, droop: -.5 });
    const lg = blade(1, .42, { segs: 2, shape: 'lance', fold: .3, droop: .8 });
    for (let i = 0; i < 26; i++) bag.put(i % 2 ? 'leaf' : 'leafDark', lg.clone(), 0, H * rr(0, .3), 0, i * 2.39, rr(.1, 1.1), 0, H * rr(.3, .5));
    for (let i = 0; i < 14; i++) {
      const a = i * 2.39, out = H * .34 * Math.sqrt((i + .5) / 14), top = H * rr(.7, .96) - out * .25;
      const ex = Math.sin(a) * out, ez = Math.cos(a) * out;
      bag.add('leaf', limb([V(0, 0, 0), V(ex * .4, top * .6, ez * .4), V(ex, top, ez)], .0035, .0025, 3, 4));
      const m = i % 4 === 3 ? c2 : c1, sz = Math.max(.02, H * .085) * rr(.8, 1.15);
      for (let k = 0; k < 6; k++) bag.put(m, petal.clone(), ex, top, ez, a + k * TAU / 6, .42, 0, sz);
      bag.add('petalYellow', gem(sz * .22, sz * .18, sz * .22).translate(ex, top + sz * .1, ez));
    }
  } else if (kind === 'trailing') {
    const lg = blade(1, .82, { segs: 2, shape: 'oval', flat: true, droop: .5 });
    for (let i = 0; i < 40; i++) bag.put(i % 3 ? 'leaf' : 'leafLight', lg.clone(), rr(-rt, rt) * .7, rr(0, .06), rr(-rt, rt) * .7, rr(0, TAU), rr(-.1, .8), rr(-.6, .6), rr(.05, .075));
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = i * TAU / n + rr(-.3, .3), drop = h * rr(.35, 1), d = V(Math.sin(a), 0, Math.cos(a)), r = Math.max(rt, .05) + .025;
      const l = limb([V(0, 0, 0), d.clone().multiplyScalar(r * .95).setY(.035), d.clone().multiplyScalar(r * 1.2).setY(-b * .3), d.clone().multiplyScalar(r * 1.25).setY(-drop * .55), d.clone().multiplyScalar(r * rr(1.1, 1.45)).setY(-drop)], .003, .0018, 3, 10);
      bag.add('leafDark', l);
      const m = Math.max(5, drop / .075 | 0);
      for (let k = 1; k <= m; k++) { const p = l.userData.curve.getPoint(k / m);
        bag.put((i + k) % 4 ? 'leaf' : 'leafLight', lg.clone(), p.x, p.y, p.z, a + (k % 2 ? 1 : -1) * rr(.6, 1.6), rr(-.8, .1), rr(-.4, .4), rr(.038, .06)); }
    }
  }
  bag.flush(kit, x, sy, z);
}

// ---------------------------------------------------------------- outdoor trees
export function tree(kit, kind, x, y, z, o = {}) {
  const R = rng(o.seed !== undefined ? o.seed * 7717 + 5 : hash(x, y, z, kind.length * 97));
  const rr = (a, b) => a + (b - a) * R(), bag = new Bag();
  if (kind === 'royalpalm') {
    const h = o.h || 9, th = h * .72, trunkMat = kit.M.color('#a8a49a', .85);
    const prof = t => h * .026 * (1.15 - .35 * t + .22 * Math.exp(-(((t - .3) / .22) ** 2)) + .25 * Math.exp(-t * 18));
    const lean = V(rr(-.012, .012) * h, 0, rr(-.012, .012) * h);
    bag.add(trunkMat, limb([V(0, 0, 0), V(lean.x * .3, th * .35, lean.z * .3), V(lean.x * .7, th * .7, lean.z * .7), V(lean.x, th, lean.z)], prof, 0, 11, 16));
    for (let i = 1; i < 15; i++) { const t = i / 15, r = prof(t) * 1.012, g = new THREE.CylinderGeometry(r, r, .03, 11, 1, true); g.translate(lean.x * t, th * t, lean.z * t); bag.add(kit.M.color('#a8a49a', .85), g); }
    const cs = h * .11;
    bag.add('leaf', limb([V(lean.x, th - .05, lean.z), V(lean.x, th + cs * .5, lean.z), V(lean.x, th + cs, lean.z)], t => h * .022 * (1.05 - .5 * t), 0, 10, 8));
    const L = h * .34, top = th + cs;
    const fr = [1.0, .5, .05].map((lift, i) => frond(bag, i === 0 ? 'leafLight' : 'leaf', 'leafDark', L * (i ? 1 : .85), { lift, droop: 1.4 + i * .15, r: h * .0055, count: 22, leaflet: .25, wide: .11, sweep: .95, up: -.05, hang: .9, flat: true }, R));
    for (let i = 0; i < 12; i++) fr[i % 3](i * 2.39 + rr(-.2, .2), lean.x, top - .1 - (i % 3) * .08, lean.z, rr(-.3, .3), rr(.9, 1.08));
    bag.add('leafLight', limb([V(lean.x, top - .1, lean.z), V(lean.x + .05, top + h * .06, lean.z), V(lean.x + .1, top + h * .12, lean.z)], h * .006, .003, 5, 5));
    kit.solid(x - h * .035, x + h * .035, z - h * .035, z + h * .035, 2.5, y);
  } else if (kind === 'fanpalm') {
    const h = o.h || 5.5, th = h * .3, face = o.ry ?? rr(-.3, .3);
    bag.add('bark', limb([V(0, 0, 0), V(0, th * .5, 0), V(0, th, 0)], h * .032, h * .026, 10, 6));
    for (let i = 1; i < 7; i++) { const g = new THREE.CylinderGeometry(h * .034, h * .03, .05, 10, 1, true); g.translate(0, th * i / 7, 0); bag.add('bark', g); }
    const n = 17;
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - .5) * 2.7 + rr(-.04, .04);      // angle from vertical, in the fan's plane
      const stem = h * (.3 - .03 * Math.abs(a)) , d = V(Math.sin(a), Math.cos(a), 0);
      const base = V(Math.sin(a) * h * .03, th - .1 + (1 - Math.abs(a) / 1.4) * .12, (i % 2 - .5) * .05);
      const end = base.clone().addScaledVector(d, stem);
      const s = limb([base, base.clone().addScaledVector(d, stem * .5), end], h * .012, h * .006, 6, 4);
      s.rotateY(face); bag.add(i % 2 ? 'leafDark' : 'leaf', s);
      const L = h * rr(.31, .39), g = blade(L, L * .34, { segs: 12, shape: 'paddle', fold: .16, droop: 0, slits: false, wave: .022 });
      // stand the blade in the fan plane, tip along d, face toward the fan normal
      g.applyMatrix4(new THREE.Matrix4().makeBasis(V(Math.cos(a), -Math.sin(a), 0), V(0, 0, 1), d));
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const t = Math.max(0, (p.getX(k) * d.x + p.getY(k) * d.y) / L); p.setY(k, p.getY(k) - Math.abs(a) * t * t * L * .16); }
      g.translate(end.x, end.y, end.z + (i % 2 - .5) * .06); g.computeVertexNormals(); g.rotateY(face);
      bag.add(i % 3 ? 'leaf' : 'leafDark', g);
    }
    kit.solid(x - h * .05, x + h * .05, z - h * .05, z + h * .05, 2.5, y);
  } else if (kind === 'frangipani') {
    const h = o.h || 3.4, bark = kit.M.color('#a8a49a', .85), tips = [];
    const grow = (p, dir, len, r, depth) => {
      const e = p.clone().addScaledVector(dir, len);
      const mid = p.clone().lerp(e, .5).add(V(dir.x * len * .12, -len * .04, dir.z * len * .12));
      bag.add(bark, limb([p, mid, e], r, r * .72, 7, 5));
      if (depth <= 0) { tips.push(e); return; }
      const n = depth === 2 ? 3 : 2, a0 = R() * TAU;
      for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n + rr(-.3, .3), s = rr(.55, .85);
        grow(e, V(Math.sin(a) * s, 1, Math.cos(a) * s).normalize(), len * rr(.72, .9), r * .7, depth - 1); }
    };
    grow(V(0, 0, 0), V(rr(-.08, .08), 1, rr(-.08, .08)).normalize(), h * .34, h * .032, 2);
    const lg = blade(1, .36, { segs: 4, shape: 'paddle', fold: .25, droop: .6 }), petal = blade(1, .72, { segs: 2, shape: 'paddle', fold: .2, droop: -.35 });
    for (const t of tips) {
      for (let i = 0; i < 22; i++) bag.put(i % 3 ? 'leaf' : 'leafDark', lg.clone(), t.x, t.y - rr(0, .08), t.z, i * 2.39, rr(-.15, .9), rr(-.3, .3), h * rr(.09, .13));
      const nf = 3 + (R() * 3 | 0);
      for (let f = 0; f < nf; f++) {
        const c = t.clone().add(V(rr(-.1, .1), rr(.07, .14), rr(-.1, .1))), a0 = R() * TAU;
        for (let k = 0; k < 5; k++) bag.put('petalWhite', petal.clone(), c.x, c.y, c.z, a0 + k * TAU / 5, .35, .35, h * .019);
        bag.add('petalYellow', gem(.014, .01, .014).translate(c.x, c.y + .008, c.z));
      }
    }
    kit.solid(x - .15, x + .15, z - .15, z + .15, 2, y);
  } else if (kind === 'raintree') {
    const h = o.h || 5.5, bark = 'bark', W = h * .62, tips = [];
    const fork = V(rr(-.1, .1), h * .34, rr(-.1, .1));
    bag.add(bark, limb([V(0, 0, 0), V(.06, h * .12, -.03), V(-.04, h * .24, .04), fork], t => h * .042 * (1 - .35 * t + .4 * Math.exp(-t * 14)), 0, 10, 10));
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5 + rr(-.3, .3), e = V(Math.sin(a) * W * rr(.5, .72), h * rr(.68, .8), Math.cos(a) * W * rr(.5, .72));
      bag.add(bark, limb([fork, V(e.x * .3, h * .56, e.z * .3), V(e.x * .68, h * .7, e.z * .68), e], h * .02, h * .006, 6, 8)); tips.push(e);
      for (const s of [-1, 1]) {
        const b2 = a + s * rr(.5, .9), m = V(e.x * .55, h * .66, e.z * .55), e2 = V(Math.sin(b2) * W * .7, h * rr(.74, .86), Math.cos(b2) * W * .7);
        bag.add(bark, limb([m, m.clone().lerp(e2, .5).add(V(0, h * .04, 0)), e2], h * .008, h * .003, 4, 5)); tips.push(e2);
      }
    }
    tips.push(V(0, h * .9, 0), V(W * .25, h * .86, -W * .2), V(-W * .25, h * .85, W * .22));
    const lg = blade(1, .55, { segs: 2, shape: 'oval', flat: true, droop: .45 });
    const per = Math.floor(880 / tips.length);
    for (const t of tips) for (let i = 0; i < per; i++) {
      const u = V(rr(-1, 1), rr(-1, 1), rr(-1, 1)); if (u.lengthSq() > 1) u.multiplyScalar(.55);
      bag.put(i % 6 === 0 ? 'leafLight' : i % 2 ? 'leaf' : 'leafDark', lg.clone(), t.x + u.x * h * .15, t.y + u.y * h * .065 + h * .03, t.z + u.z * h * .15, rr(0, TAU), rr(-.4, .6), rr(-.8, .8), h * rr(.042, .062));
    }
    kit.solid(x - h * .05, x + h * .05, z - h * .05, z + h * .05, 2.2, y);
  }
  bag.flush(kit, x, y, z);
}
