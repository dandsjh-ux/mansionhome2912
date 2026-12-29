import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { plant, tree, blade, xf } from './plants.js';

// Everything outside the house. Lot x -34..46, z -34..34; towers to the north (-Z).
const PAVE = -.03, LAWN = -.05, TAU = Math.PI * 2;
const POOL = { x0: -13, x1: 9, z0: -21, z1: -13.5, d: 1.5 };

let _seed = 12345;
const R = () => { _seed = (Math.imul(_seed, 1664525) + 1013904223) >>> 0; return _seed / 4294967296; };
const rr = (a, b) => a + (b - a) * R();
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ================================================================ helpers
function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / repeat, 1 / repeat); }
  return t;
}
function meshMat(name, color, rough, metal, lines, cell, lw) {       // see-through woven mesh, UVs in metres
  const map = tex(128, 128, g => { g.clearRect(0, 0, 128, 128); g.strokeStyle = '#fff'; g.lineWidth = lw;
    for (let i = 0; i <= lines; i++) { const p = i * 128 / lines; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 128); g.moveTo(0, p); g.lineTo(128, p); g.stroke(); } }, cell);
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, map, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  m.name = name; m.userData.noShadow = true; return m;
}
// rectangle minus holes -> list of rectangles [x0,x1,z0,z1]
function carve(rect, holes) {
  let out = [rect];
  for (const [a, b, c, d] of holes) out = out.flatMap(([x0, x1, z0, z1]) => {
    if (b <= x0 || a >= x1 || d <= z0 || c >= z1) return [[x0, x1, z0, z1]];
    const r = [];
    if (c > z0) r.push([x0, x1, z0, c]);
    if (d < z1) r.push([x0, x1, d, z1]);
    const za = Math.max(z0, c), zb = Math.min(z1, d);
    if (a > x0) r.push([x0, a, za, zb]);
    if (b < x1) r.push([b, x1, za, zb]);
    return r;
  });
  return out;
}
function ground(kit, mat, x0, x1, z0, z1, top, walk = true) {
  kit.box(mat, x1 - x0, .12, z1 - z0, (x0 + x1) / 2, top - .12, (z0 + z1) / 2);
  if (walk) kit.floor(x0, x1, z0, z1, top);
}

// ---------------- night light: additive pools on the ground / cones up into foliage (no runtime lamps out here)
function makeGlows(env) {
  const flat = [], cone = [];
  const WARM = [1, .68, .38], COOL = [.75, .85, 1], AQUA = [.2, .75, .9];
  const mk = (list, g, color, k) => {
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set([color[0] * k, color[1] * k, color[2] * k], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); list.push(g);
  };
  return {
    WARM, COOL, AQUA,
    disc(x, y, z, rx, rz, color = WARM, k = .3) { const g = new THREE.PlaneGeometry(rx * 2, rz * 2); g.rotateX(-Math.PI / 2); g.translate(x, y + .012, z); mk(flat, g, color, k); },
    cone(x, y, z, r0, r1, h, color = WARM, k = .16) { const g = new THREE.CylinderGeometry(r1, r0, h, 20, 1, true); g.translate(x, y + h / 2, z); mk(cone, g, color, k); },
    finish(kit) {
      const mat = isCone => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexColors: true,
        uniforms: { night: env.night },
        vertexShader: `varying vec2 vUv; varying vec3 vC, vN, vP;
          void main(){ vUv = uv; vC = color; vec4 p = modelMatrix * vec4(position,1.); vP = p.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }`,
        fragmentShader: `uniform float night; varying vec2 vUv; varying vec3 vC, vN, vP;
          void main(){ float a;
            ${isCone ? 'vec3 v = normalize(cameraPosition - vP); a = pow(abs(dot(normalize(vN), v)), 2.) * pow(max(0., 1. - vUv.y), 1.6) * smoothstep(0., .12, vUv.y);'
                     : 'float r = length(vUv - .5) * 2.; a = pow(max(0., 1. - r * r), 2.);'}
            gl_FragColor = vec4(vC * a * night * night, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }` });
      for (const [list, isCone] of [[flat, false], [cone, true]]) if (list.length) {
        const m = new THREE.Mesh(mergeGeometries(list, false), mat(isCone)); m.renderOrder = 4; m.material.userData.noShadow = true; kit.add(m);
      }
    }
  };
}

// ---------------- water: sky + towers cube map, ripples, Fresnel, depth tint, underwater light at night
function waterMat(env, depth, glow, lights = [], house = 0) {
  const L = lights.slice(0, 8); while (L.length < 8) L.push(new THREE.Vector2(999, 999));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { sky: env.skyCube, time: env.time, night: env.night, depth: { value: depth }, glow: { value: glow }, house: { value: house }, lp: { value: L } },
    vertexShader: `varying vec3 wp; void main(){ vec4 p = modelMatrix * vec4(position,1.); wp = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `uniform samplerCube sky; uniform float time, night, depth, glow, house; uniform vec2 lp[8]; varying vec3 wp;
      vec2 slope(vec2 p, float t){
        vec2 s = vec2(0.);
        vec4 w[6]; // dir.xy, wavenumber, slope
        w[0] = vec4( .25, .97, 2.1, .0060); w[1] = vec4(-.55, .83, 3.4, .0050); w[2] = vec4( .90, .43, 5.3, .0034);
        w[3] = vec4(-.97,-.22, 8.1, .0024); w[4] = vec4( .10,-.99,12.7, .0016); w[5] = vec4( .70,-.71,19.0, .0010);
        for (int i = 0; i < 6; i++) { vec2 d = w[i].xy; float k = w[i].z;
          float ph = dot(d, p) * k + t * sqrt(k) * 1.5 + 1.7 * sin(dot(vec2(-d.y, d.x), p) * k * .31 + float(i) * 2.);
          s += d * cos(ph) * w[i].w; }
        return s;
      }
      void main(){
        vec3 v = wp - cameraPosition; float dist = length(v); v /= dist;
        float calm = 1. / (1. + dist * .02);
        vec2 s = slope(wp.xz, time) * calm * 1.15;
        vec3 n = normalize(vec3(-s.x, 1., -s.y));
        vec3 r = reflect(v, n); r.y = abs(r.y);
        float c = clamp(dot(-v, n), 0., 1.);
        float f = clamp(.07 + 1.1 * pow(1. - c, 3.), 0., .96);
        vec3 refl = min(textureLod(sky, vec3(-r.x, r.y, r.z), 0.).rgb, vec3(8.));
        if (house > .5 && r.z > .02) {                 // the facade, traced analytically (the sky cube has no house in it)
          vec3 h = wp + r * ((-8. - wp.z) / r.z);
          if (abs(h.x) < 18.4 && h.y < 12.1) {
            float slab = max(max(step(3.5, h.y) * step(h.y, 4.), step(7.5, h.y) * step(h.y, 8.)), step(11.4, h.y));
            float mull = step(abs(fract(h.x / 1.83) - .5), .47);
            float bay = fract(sin(floor((h.x + 18.) / 5.5) * 12.9 + floor(h.y / 4.) * 7.7) * 43758.5);
            vec3 glass = refl * .3 + vec3(.36, .22, .11) * night * (.25 + .75 * bay) * smoothstep(0., 3.4, mod(h.y, 4.));
            refl = mix(glass, vec3(.028, .03, .033) * (1. - .75 * night), max(slab, 1. - mull));
          }
        }
        float path = depth / max(-v.y, .12);
        float ab = clamp(1. - exp(-path * .34), 0., .93);
        float day = 1. - night;
        vec3 deep = vec3(.004, .045, .055) * (.25 + 1.2 * day);
        float g = 0.;
        for (int i = 0; i < 8; i++) { vec2 d = wp.xz - lp[i]; g += exp(-dot(d, d) * .28); }
        vec3 lit = vec3(.02, .36, .46) * (min(g, 1.4) * .75 + .1) * night * night * glow;
        vec3 col = refl * f + (deep * ab + lit) * (1. - f);
        float a = 1. - (1. - f) * (1. - ab);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  m.name = 'poolwater'; m.userData.noShadow = true; m.userData.order = 3; return m;
}
function sheet(kit, mat, x0, x1, z0, z1, y) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2);
  kit.geo(mat, g, (x0 + x1) / 2, y, (z0 + z1) / 2);
}

// ================================================================ the car (generic modern electric saloon-coupe)
function loft(rings) {
  const n = rings[0].length, pos = [], idx = [];
  for (const r of rings) for (const p of r) pos.push(p[0], p[1], p[2]);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; idx.push(a, b, c, b, d, c);
  }
  for (const [i, flip] of [[0, true], [rings.length - 1, false]]) {
    const base = pos.length / 3, r = rings[i]; let cx = 0, cy = 0, cz = 0;
    for (const p of r) { cx += p[0] / n; cy += p[1] / n; cz += p[2] / n; pos.push(...p); } pos.push(cx, cy, cz);
    for (let j = 0; j < n; j++) { const a = base + j, b = base + (j + 1) % n; flip ? idx.push(base + n, b, a) : idx.push(base + n, a, b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// piecewise smooth interpolation of a [[z, v], ...] table
function curve(tab, z) {
  if (z <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) if (z <= tab[i][0]) {
    const p0 = tab[Math.max(0, i - 2)][1], p1 = tab[i - 1][1], p2 = tab[i][1], p3 = tab[Math.min(tab.length - 1, i + 1)][1];
    const t = (z - tab[i - 1][0]) / (tab[i][0] - tab[i - 1][0]);
    return .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  }
  return tab[tab.length - 1][1];
}
export function car(kit, x, y, z, ry = 0, o = {}) {
  const M = kit.M;
  const paint = M.color(o.color || '#b9bdc2', .2, .85), gloss = M.color('#07090c', .04, .9), trim = M.plasticBlack;
  const ZW = 1.47, RW = .355;
  const W = [[-2.42, .74], [-2.3, .88], [-1.95, .97], [-1.2, .985], [0, .955], [.9, .97], [1.6, .975], [2.05, .93], [2.3, .84], [2.44, .66]];
  const T = [[-2.42, .86], [-2.3, 1.0], [-1.95, 1.04], [-1.2, 1.01], [-.3, .945], [.7, .93], [1.15, .91], [1.7, .82], [2.15, .73], [2.33, .65], [2.44, .54]];
  const bottom = zz => {
    let b = .2 + Math.max(0, Math.abs(zz) - 2.1) * .5;
    for (const c of [-ZW, ZW]) { const d = Math.abs(zz - c); if (d < .45) b = Math.max(b, RW + Math.sqrt(.45 * .45 - d * d)); }
    return b;
  };
  const zs = []; for (let i = 0; i <= 44; i++) zs.push(-2.42 + 4.86 * i / 44);
  for (const c of [-ZW, ZW]) for (const d of [-.452, -.445, -.42, -.36, .36, .42, .445, .452]) zs.push(c + d);
  zs.sort((a, b) => a - b);
  const rings = zs.map(zz => {
    const w = curve(W, zz), top = curve(T, zz), b = Math.min(bottom(zz), top - .1), sh = top - .085, mid = b + (sh - b) * .55;
    const half = [[0, b], [w * .8, b], [w * .95, b + .035], [w, mid], [w * .985, sh - .07], [w * .93, sh], [w * .74, top - .018], [w * .4, top + .004], [0, top + .012]];
    const ring = half.map(p => [p[0], p[1], zz]);
    for (let i = half.length - 2; i >= 1; i--) ring.push([-half[i][0], half[i][1], zz]);
    return ring;
  });
  // greenhouse: one glass bubble with a painted roof spine
  const GT = [[-1.78, 1.02], [-1.35, 1.25], [-.8, 1.41], [-.2, 1.455], [.3, 1.415], [.75, 1.22], [1.18, .92]];
  const cab = [];
  for (let i = 0; i <= 28; i++) {
    const zz = -1.78 + 2.96 * i / 28, base = curve(T, zz) - .06, top = Math.max(base + .012, curve(GT, zz)), h = top - base, w = curve(W, zz) * .86;
    const half = [[w, base], [w * .97, base + h * .24], [w * .87, base + h * .62], [w * .73, base + h * .9], [w * .48, base + h * .99], [0, top + .01]];
    const ring = half.map(p => [p[0], p[1], zz]);
    for (let k = half.length - 2; k >= 0; k--) ring.push([-half[k][0], half[k][1], zz]);
    cab.push(ring);
  }
  kit.at(x, y, z, ry, k => {
    k.geo(paint, loft(rings)); k.geo(gloss, loft(cab));
    for (const s of [-1, 1]) {
      // window surround, pillar, roof rail
      const rail = []; for (let i = 0; i <= 12; i++) { const zz = -1.55 + 2.55 * i / 12, base = curve(T, zz) - .06, h = curve(GT, zz) - base; rail.push([s * (curve(W, zz) * .86 * .76 + .006), base + h * .9, zz]); }
      k.tube(paint, rail, .022, { seg: 5, tseg: 20 });
      const belt = []; for (let i = 0; i <= 10; i++) { const zz = -1.65 + 2.75 * i / 10; belt.push([s * (curve(W, zz) * .86 + .005), curve(T, zz) - .055, zz]); }
      k.tube(M.chrome, belt, .009, { seg: 4, tseg: 20 });
      k.rod(trim, .026, s * .86, .93, -.28, s * .665, 1.405, -.33, { seg: 6 });
      // door shut lines, handles, sill
      for (const dz of [.62, -.3, -1.12]) k.box(trim, .006, .5, .006, s * (curve(W, dz) + .001), .34, dz);
      for (const dz of [.02, -.82]) k.box(M.chrome, .014, .022, .17, s * (curve(W, dz) - .006), .775, dz, { r: .005 });
      k.box(trim, .09, .11, 2.02, s * .91, .18, 0, { r: .03 });
      // mirrors
      k.rod(trim, .018, s * .86, .93, .86, s * 1.02, .98, .82);
      k.box(paint, .2, .11, .12, s * 1.07, .945, .8, { r: .045, seg: 3 }); k.box(gloss, .17, .085, .012, s * 1.07, .958, .737);
      for (const zz of [-ZW, ZW]) {
        k.at(s * .835, RW, zz, 0, w => {
          // tyre, rim, spokes, hub
          w.lathe(M.rubber, [[.245, -.13], [.3, -.135], [.34, -.115], [.355, -.07], [.357, .07], [.34, .115], [.3, .135], [.245, .13]], 0, 0, 0, { rz: -s * Math.PI / 2, seg: 30 });
          w.cyl(M.blackMetal, .25, .25, .04, 0, -.02, 0, { rz: Math.PI / 2, seg: 24 });
          const ring = new THREE.TorusGeometry(.238, .018, 6, 30); ring.rotateY(Math.PI / 2); w.geo(M.chrome, ring, s * .115, 0, 0);
          for (let i = 0; i < 5; i++) for (const off of [-.11, .11]) {
            const a = i * TAU / 5 + off;
            w.rod(M.steel, .016, s * .105, Math.cos(i * TAU / 5) * .05, Math.sin(i * TAU / 5) * .05, s * .112, Math.cos(a) * .228, Math.sin(a) * .228, { seg: 6 });
          }
          w.ball(M.chrome, .062, s * .1, 0, 0, { sx: .45, seg: 12 });
        });
        k.box(trim, .06, .5, .86, s * .6, .26, zz);           // wheel well
      }
    }
    // lights, grille-less nose, plates
    k.tube(M.glowWhite, [[-.68, .6, 2.362], [-.45, .606, 2.43], [0, .61, 2.455], [.45, .606, 2.43], [.68, .6, 2.362]], .012, { seg: 5, tseg: 20 });
    for (const s of [-1, 1]) k.box(M.glowWhite, .2, .035, .03, s * .6, .545, 2.375, { ry: s * .42 });
    k.tube(M.glowRed, [[-.83, .84, -2.37], [-.55, .855, -2.43], [0, .86, -2.445], [.55, .855, -2.43], [.83, .84, -2.37]], .014, { seg: 5, tseg: 20 });
    k.box(trim, 1.3, .13, .08, 0, .3, 2.37, { r: .03 }); k.box(trim, 1.4, .16, .08, 0, .34, -2.38, { r: .03 });
    k.box(M.plasticWhite, .42, .11, .01, 0, .63, -2.437);
    k.solid(-1.05, 1.05, -2.5, 2.5, 1.45);
  });
}

// ================================================================ outdoor furniture
function lounger(k, towel = true) {
  const frame = k.M.blackMetal;
  for (const sx of [-.32, .32]) {
    k.tube(frame, [[sx, .02, -.85], [sx, .26, -.78], [sx, .27, .2], [sx, .26, .9], [sx, .02, .96]], .022, { tension: .15, seg: 8, tseg: 24 });
    k.rod(frame, .018, sx, .27, .2, sx, .02, .34);
  }
  k.box(k.M.woodBlack, .68, .05, 1.35, 0, .25, .28, { r: .015 });
  k.box(k.M.fabricWhite, .64, .09, 1.3, 0, .3, .28, { r: .04, seg: 3 });
  k.box(k.M.woodBlack, .68, .04, .72, 0, .49, -.66, { r: .012, rx: .68 });
  k.box(k.M.fabricWhite, .64, .09, .7, 0, .535, -.645, { r: .04, seg: 3, rx: .68 });
  k.box(k.M.linen, .46, .1, .2, 0, .72, -.84, { r: .048, seg: 3, rx: .68 });
  if (towel) { k.cyl(k.M.linen, .075, .075, .46, 0, .345, .62, { rz: Math.PI / 2, seg: 16 }); k.cyl(k.M.fabricCharcoal, .077, .077, .05, .1, .345 + .2, .62, { rz: Math.PI / 2, seg: 16 }); }
  k.solid(-.36, .36, -1, 1, .7);
}
function sideTable(k, x, z) {
  k.cyl(k.M.marbleBlack, .24, .24, .03, x, .42, z); k.cyl(k.M.blackMetal, .025, .025, .42, x, 0, z, { seg: 10 }); k.cyl(k.M.blackMetal, .16, .16, .015, x, 0, z);
  k.cyl(k.M.glass, .032, .038, .14, x + .07, .45, z - .03, { seg: 14 }); k.cyl(k.M.plasticWhite, .05, .05, .06, x - .08, .45, z + .05, { seg: 16 });
}
function parasol(k, ry) {             // square cantilever parasol, mast at local origin, canopy reaching +Z
  k.at(0, 0, 0, ry, p => {
    p.box(p.M.blackMetal, .7, .07, .7, 0, 0, 0, { r: .02 });
    p.cyl(p.M.blackMetal, .045, .045, 2.75, 0, 0, 0, { seg: 12 });
    p.tube(p.M.blackMetal, [[0, 2.7, 0], [0, 2.95, .55], [0, 2.98, 1.5]], .035, { seg: 8 });
    p.rod(p.M.blackMetal, .02, 0, 1.9, 0, 0, 2.92, .9);
    const g = new THREE.ConeGeometry(1.84, .34, 4, 1, true); g.rotateY(Math.PI / 4);
    p.geo(p.M.fabricCharcoal, g, 0, 2.72, 1.5);
    const inner = g.clone(); inner.scale(.99, .94, .99); inner.setIndex([...inner.index.array].reverse()); inner.computeVertexNormals();
    p.geo(p.M.linen, inner, 0, 2.705, 1.5);
    for (const [a, b] of [[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]]) p.rod(p.M.blackMetal, .009, 0, 2.86, 1.5, a, 2.55, 1.5 + b, { seg: 5 });
    for (const [a, b, c, d] of [[-1.3, -1.3, 1.3, -1.3], [1.3, -1.3, 1.3, 1.3], [1.3, 1.3, -1.3, 1.3], [-1.3, 1.3, -1.3, -1.3]]) p.rod(p.M.fabricCharcoal, .022, a, 2.53, 1.5 + b, c, 2.53, 1.5 + d, { seg: 6 });
    p.solid(-.2, .2, -.2, .2, 2.7);
  });
}
// deep outdoor sofa run: width w along X, back toward -Z
function sofa(k, w, o = {}) {
  const d = .92, n = Math.max(1, Math.round(w / .8)), cw = (w - (o.arms === false ? 0 : .2)) / n;
  for (const sx of [-w / 2 + .06, w / 2 - .06]) for (const sz of [-.38, .38]) k.cyl(k.M.blackMetal, .022, .022, .12, sx, 0, sz, { seg: 8 });
  k.box(k.M.woodBlack, w, .14, d, 0, .12, 0, { r: .02 });
  k.box(k.M.woodBlack, w, .42, .08, 0, .24, -d / 2 + .04, { r: .03 });
  for (let i = 0; i < n; i++) {
    const x = -cw * n / 2 + cw * (i + .5);
    k.box(k.M.fabricGrey, cw - .012, .17, d - .1, x, .26, .05, { r: .065, seg: 3 });
    k.box(k.M.fabricGrey, cw - .02, .42, .2, x, .42, -.28, { r: .09, seg: 3, rx: -.16 });
  }
  if (o.arms !== false) for (const s of [-1, 1]) k.box(k.M.woodBlack, .1, .34, d, s * (w / 2 - .05), .24, 0, { r: .035 });
  for (let i = 0; i < n; i += 2) k.box(i % 4 ? k.M.linen : k.M.fabricBlack, .42, .38, .13, -cw * n / 2 + cw * (i + .5) + rr(-.08, .08), .45, -.12, { r: .062, seg: 3, rx: -.28, ry: rr(-.2, .2) });
  k.solid(-w / 2, w / 2, -d / 2, d / 2, .75);
}
function bollard(k, G, x, z, y = PAVE) {
  k.cyl(k.M.blackMetal, .05, .05, .5, x, y, z, { seg: 10 }); k.cyl(k.M.glowWarm, .044, .044, .07, x, y + .5, z, { seg: 10 }); k.cyl(k.M.blackMetal, .058, .058, .02, x, y + .57, z, { seg: 10 });
  G.disc(x, y, z, .9, .9, G.WARM, .36);
}
function uplitTree(k, G, kind, x, z, o) {
  tree(k, kind, x, LAWN, z, o);
  const h = o.h;
  k.cyl(k.M.blackMetal, .09, .09, .05, x + .42, LAWN, z + .3, { seg: 10 }); k.cyl(k.M.glowWarm, .06, .06, .008, x + .42, LAWN + .05, z + .3, { seg: 10 });
  G.disc(x, LAWN, z, 1.6, 1.6, G.WARM, .34);
  if (kind === 'royalpalm') { G.cone(x, LAWN, z, h * .045, h * .1, h * .75, G.WARM, .2); G.cone(x, LAWN + h * .66, z, h * .06, h * .3, h * .34, G.WARM, .1); }
  else G.cone(x, LAWN, z, .22, h * .46, h * .95, G.WARM, .22);
}

// ---------------- instanced planting clumps
function clumpGeo(kind) {
  const parts = [], put = (g, x, y, z, yaw, pitch, roll) => parts.push(xf(g, x, y, z, yaw, pitch, roll, 1));
  if (kind === 'grass') for (let i = 0; i < 20; i++) { const a = i * 2.39, rad = .14 * Math.sqrt(R()), lean = rr(.08, .7);
    put(blade(rr(.45, .75), .036, { segs: 2, shape: 'grass', flat: true, droop: rr(.3, 1.4) }), Math.sin(a) * rad, 0, Math.cos(a) * rad, a, Math.PI / 2 - lean, 0); }
  else if (kind === 'broad') for (let i = 0; i < 11; i++) { const a = i * 2.39;
    put(blade(rr(.46, .66), rr(.22, .3), { segs: 3, shape: 'paddle', fold: .22, droop: rr(.6, 1.3) }), Math.sin(a) * .08, rr(.04, .3), Math.cos(a) * .08, a, rr(.15, 1.1), rr(-.3, .3)); }
  else {                                  // 'shrub' and the cheaper 'far' used on the slope
    const n = kind === 'far' ? 22 : 40, L = kind === 'far' ? .34 : .25;
    for (let i = 0; i < n; i++) { const a = i * 2.39, el = Math.asin((i + .5) / n), k = rr(.65, 1);
      put(blade(L, L * .65, { segs: 2, shape: 'oval', flat: true, droop: .5 }), Math.cos(el) * Math.sin(a) * .36 * k, .05 + Math.sin(el) * .44 * k, Math.cos(el) * Math.cos(a) * .36 * k, a + rr(-.5, .5), el * .4 + rr(-.2, .6), rr(-.6, .6)); } }
  return mergeGeometries(parts, false);
}
function planting(kit) {
  const geo = { grass: clumpGeo('grass'), broad: clumpGeo('broad'), shrub: clumpGeo('shrub'), far: clumpGeo('far') }, lists = new Map();
  const add = (kind, mat, x, y, z, s) => {
    const key = kind + '|' + mat; let l = lists.get(key); if (!l) lists.set(key, l = []);
    l.push(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), rr(0, TAU)), V3(s, s * rr(.8, 1.2), s)));
  };
  return {
    add,
    bed(x0, x1, z0, z1, n, y = LAWN, s = 1) {          // layered mixed bed
      for (let i = 0; i < n * .75; i++) { const t = R(), x = rr(x0, x1), z = rr(z0, z1);
        if (t < .34) add('grass', t < .17 ? 'leafLight' : 'leaf', x, y, z, s * rr(.7, 1.1));
        else if (t < .62) add('broad', t < .5 ? 'leaf' : 'leafDark', x, y, z, s * rr(.7, 1.15));
        else add('shrub', t < .82 ? 'leafDark' : 'leaf', x, y, z, s * rr(.6, 1.1)); }
    },
    finish() { for (const [key, l] of lists) { const [kind, mat] = key.split('|'); const im = kit.instances(mat, geo[kind], l); im.castShadow = false; } lists.clear(); }
  };
}

// ================================================================ pool and terrace
function buildPool(ctx, G) {
  const { kit, M, env } = ctx, { x0, x1, z0, z1, d } = POOL, W = x1 - x0, L = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const WY = -.04, floorY = WY - d;
  kit.zone('out:site');
  const tile = 'poolTile';
  kit.box(tile, W + .4, .1, L + .4, cx, floorY - .1, cz);
  kit.box(tile, .2, d, L, x0 - .1, floorY, cz); kit.box(tile, .2, d, L, x1 + .1, floorY, cz);
  kit.box(tile, W, d, .2, cx, floorY, z1 + .1);
  // vanishing edge: thin wall just under the water, wet black stone face into the catch channel
  kit.box('marbleBlack', W + .4, d + .02, .14, cx, floorY - .075, z0 - .07);
  kit.box(tile, W + .4, .1, .9, cx, -.95, z0 - .59);
  kit.box('marbleBlack', W + .4, .93, .14, cx, -.95, z0 - 1.11);
  for (const s of [-1, 1]) kit.box('marbleBlack', .2, .93, 1.04, cx + s * (W / 2 + .1), -.95, z0 - .62);
  // coping on three sides
  for (const [a, b, c, e] of [[x0 - .36, x0 - .005, z0, z1 + .36], [x1 + .005, x1 + .36, z0, z1 + .36], [x0 - .005, x1 + .005, z1 + .005, z1 + .36]]) kit.box('marbleWhite', b - a, .04, e - c, (a + b) / 2, PAVE - .03, (c + e) / 2);
  // steps at the west end, ledge with loungers at the east end
  for (let i = 0; i < 5; i++) { const h = d - .25 * (i + 1); kit.box(tile, .34, h, L, x0 + .17 + i * .34, floorY, cz); kit.box('marbleWhite', .05, .012, L, x0 + .34 * (i + 1) - .025, floorY + h, cz); }
  const ledge = x1 - 3.1;
  kit.box(tile, 3.1, d - .34, L, ledge + 1.55, floorY, cz); kit.box('marbleWhite', .06, .012, L, ledge + .03, floorY + d - .34, cz);
  for (const z of [cz - 1.4, cz + .2]) kit.at(x1 - 1.55, floorY + d - .34 - .02, z, -Math.PI / 2, k => {
    k.tube('plasticWhite', [[0, .05, -.95], [0, .1, -.5], [0, .09, .1], [0, .19, .45], [0, .09, .95]], .045, { seg: 8, tseg: 20 });
    for (const [zz, len, rx, yy] of [[-.62, .62, .62, .25], [.05, .8, 0, .09], [.5, .42, -.3, .16], [.86, .42, .22, .13]]) k.box('plasticWhite', .66, .07, len, 0, yy, zz, { r: .03, rx });
  });
  // underwater fittings
  const lights = [];
  for (let i = 0; i < 6; i++) { const x = x0 + 2.6 + i * 3.45; lights.push(new THREE.Vector2(x, z1 - .5));
    kit.cyl('steel', .11, .11, .02, x, floorY + .5, z1 - .012, { rx: Math.PI / 2, seg: 18 }); kit.cyl('glowBlue', .085, .085, .012, x, floorY + .5, z1 - .026, { rx: Math.PI / 2, seg: 18 }); }
  lights.push(new THREE.Vector2(x0 + 2, cz), new THREE.Vector2(x1 - 1.5, cz));
  const water = waterMat(env, 1.35, 1, lights, 1);
  sheet(kit, water, x0, x1, z0 - .139, z1, WY);
  sheet(kit, water, x0, x1, z0 - 1.04, z0 - .141, -.46);
  // chrome handrail into the steps
  for (const z of [z1 - .5, z1 - 1.5]) kit.tube('chrome', [[x0 - .5, PAVE, z], [x0 - .42, .72, z], [x0 - .05, .86, z], [x0 + .9, .1, z], [x0 + 1.5, -.55, z]], .022, { seg: 10, tseg: 30, tension: .3 });
  kit.solid(x0 - .05, x1 + .05, z0 - 1.2, z1 + .02, 1.1);
  G.disc(cx, PAVE, z1 + .7, 12.5, 1.3, G.AQUA, .12);

  // ---- loungers and parasols on the side decks (view axis stays clear)
  const spots = [[-17.0, -17.2], [-15.7, -17.2], [-14.4, -17.2], [10.5, -17.2], [11.85, -17.2], [13.2, -17.2]];
  spots.forEach(([x, z], i) => kit.at(x, PAVE, z, Math.PI + rr(-.03, .03), k => lounger(k, i % 3 !== 1)));
  kit.at(0, PAVE, 0, 0, k => { sideTable(k, -16.35, -16.3); sideTable(k, 11.18, -16.3); sideTable(k, 14.0, -16.3); });
  kit.at(-17.45, PAVE, -19.8, 0, k => parasol(k, Math.PI / 2 - .25));
  kit.at(14.95, PAVE, -19.8, 0, k => parasol(k, -Math.PI / 2 + .25));
  kit.at(17.35, PAVE, -16, 0, k => parasol(k, -Math.PI / 2 - .1));
  // outdoor shower
  kit.at(16.6, PAVE, -10.6, 0, k => {
    k.box('marbleBlack', 1.3, .03, 1.3, 0, 0, 0, { r: .01 });
    for (let i = 0; i < 9; i++) k.box('deck', .11, .025, 1.1, -.52 + i * .13, .03, 0, { r: .006 });
    k.box('charcoal', .18, 2.5, 1.0, .75, 0, 0, { r: .02 });
    k.tube('chrome', [[.66, 1.1, 0], [.62, 2.1, 0], [.5, 2.34, 0], [.1, 2.36, 0]], .022, { seg: 8 });
    k.cyl('chrome', .19, .19, .025, .06, 2.32, 0, { seg: 24 });
    k.cyl('chrome', .05, .05, .05, .65, 1.1, .2, { rz: Math.PI / 2 });
    k.cyl('linen', .06, .06, .3, .6, 1.5, -.32, { rx: Math.PI / 2, seg: 12 });
    k.solid(.65, .85, -.55, .55, 2.5);
  });
  // towel stand
  kit.at(17.2, PAVE, -12.6, 0, k => { for (const y of [.15, .55, .95]) { k.box('woodBlack', .55, .03, .8, 0, y, 0, { r: .008 }); for (let i = 0; i < 4; i++) k.cyl('linen', .07, .07, .45, .22, y + .1, -.27 + i * .18, { rz: Math.PI / 2, seg: 12 }); }
    for (const x of [-.26, .26]) for (const z of [-.38, .38]) k.box('blackMetal', .025, 1.05, .025, x, 0, z); k.solid(-.3, .3, -.42, .42, 1.1); });
}

function buildFire(ctx, G) {
  const { kit, M, env } = ctx, cx = -24.5, cz = -17.5;
  kit.zone('out:site');
  kit.cyl('paver', 5.2, 5.2, .06, cx, LAWN - .03, cz, { seg: 56 }); kit.floor(cx - 3.7, cx + 3.7, cz - 3.7, cz + 3.7, LAWN + .03);
  const Y = LAWN + .03;
  // curved bench: three arcs, open toward the north (the towers)
  const seg = (a0, a1) => {
    const n = Math.round((a1 - a0) / .13);
    for (let i = 0; i < n; i++) {
      const a = a0 + (a1 - a0) * (i + .5) / n, w = (a1 - a0) / n * 3.1 + .02;
      kit.at(cx + Math.sin(a) * 3.1, Y, cz + Math.cos(a) * 3.1, a, k => {
        k.box('charcoal', w * .96, .36, .72, 0, 0, 0);
        k.box('fabricGrey', w - .005, .14, .66, 0, .36, -.06, { r: .04 });
        k.box('charcoal', w * 1.08, .72, .2, 0, 0, .45);
        k.box('fabricGrey', w * .99, .36, .15, 0, .46, .27, { r: .065, rx: .1 });
        k.solid(-w / 2, w / 2, -.36, .55, .8);
      });
    }
    for (let a = a0 + .3; a < a1 - .1; a += .62) kit.at(cx + Math.sin(a) * 3.1, Y, cz + Math.cos(a) * 3.1, a, k => k.box(R() > .5 ? 'linen' : 'fabricBlack', .42, .36, .13, 0, .49, .13, { r: .06, seg: 3, rx: .22, ry: rr(-.25, .25) }));
  };
  seg(-2.15, -.45); seg(.45, 2.15);
  kit.lathe('concrete', [[0, 0], [.55, 0], [.62, .06], [.86, .34], [.86, .4], [.74, .4], [.62, .24], [0, .22]], cx, Y, cz, { seg: 36 });
  kit.cyl('gravel', .66, .66, .05, cx, Y + .24, cz, { seg: 30 });
  for (let i = 0; i < 16; i++) { const a = i * 2.39, r = .42 * Math.sqrt(R()); kit.ball(i % 3 ? 'charcoalDark' : 'glowWarm', rr(.045, .085), cx + Math.sin(a) * r, Y + .31, cz + Math.cos(a) * r, { sy: .6, seg: 8 }); }
  kit.solid(cx - .9, cx + .9, cz - .9, cz + .9, .6);
  const flames = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: env.time, night: env.night },
    vertexShader: `uniform float time; varying vec2 vUv;
      void main(){ vUv = uv; vec3 p = position; float h = uv.y; p.x += sin(time * 7. + p.z * 21. + h * 7.) * .06 * h; p.z += cos(time * 8.3 + p.x * 17. + h * 6.) * .05 * h;
        p.y *= .85 + .25 * sin(time * 9. + position.x * 31. + position.z * 23.); gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.); }`,
    fragmentShader: `uniform float night; varying vec2 vUv;
      void main(){ float a = pow(max(0., 1. - vUv.y), 1.3); vec3 c = mix(vec3(1.,.22,.03), vec3(1.,.72,.3), a * a);
        gl_FragColor = vec4(c * a * (.35 + .65 * night), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const fl = [];
  for (let i = 0; i < 13; i++) { const a = i * 2.39, r = .38 * Math.sqrt((i + .5) / 13), h = .5 - r * .6; const g = new THREE.ConeGeometry(.085, h, 7, 4, true); g.translate(Math.sin(a) * r, h / 2, Math.cos(a) * r); fl.push(g); }
  const fm = new THREE.Mesh(mergeGeometries(fl, false), flames); fm.position.set(cx, Y + .3, cz); kit.add(fm);
  G.disc(cx, Y, cz, 4.6, 4.6, [1, .5, .18], .5);
}

// ================================================================ multi-sport court
const COURT = { x: 32, x0: 21, x1: 43, z0: -19, z1: 19 };
function drawCourt(g, W, H, active) {
  const sx = W / 22, sz = H / 38, X = x => (x + 11) * sx, Z = z => (z + 19) * sz;    // metres from court centre
  g.fillStyle = '#2f6a4c'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#20537f'; g.fillRect(X(-9), Z(-17), 18 * sx, 34 * sz);
  let s = 3; for (let i = 0; i < 26000; i++) { s = (s * 16807) % 2147483647; const a = s % W; s = (s * 16807) % 2147483647; g.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.07)'; g.fillRect(a, s % H, 3, 3); }
  const line = (pts) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.stroke(); };
  const rect = (x0, z0, x1, z1) => line([[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]]);
  const arc = (x, z, r, a0, a1) => { const p = []; for (let i = 0; i <= 48; i++) { const a = a0 + (a1 - a0) * i / 48; p.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); } line(p); };
  const spot = (x, z, r = .11) => { g.beginPath(); g.ellipse(X(x), Z(z), r * sx, r * sz, 0, 0, 7); g.fill(); };
  const sports = {
    futsal() {                                         // 28 x 15
      rect(-7.5, -14, 7.5, 14); line([[-7.5, 0], [7.5, 0]]); arc(0, 0, 3, 0, TAU); spot(0, 0);
      for (const s of [-1, 1]) {
        arc(-1.5, s * 14, 6, s < 0 ? Math.PI / 2 : -Math.PI, s < 0 ? Math.PI : -Math.PI / 2);
        arc(1.5, s * 14, 6, s < 0 ? 0 : -Math.PI / 2, s < 0 ? Math.PI / 2 : 0);
        line([[-1.5, s * 8], [1.5, s * 8]]); spot(0, s * 8); spot(0, s * 4);
      }
    },
    tennis() {                                         // 23.77 x 10.97
      const L = 11.885, D = 5.485, S = 4.115, V = 6.4;
      rect(-D, -L, D, L); for (const x of [-S, S]) line([[x, -L], [x, L]]);
      for (const z of [-V, V]) line([[-S, z], [S, z]]); line([[0, -V], [0, V]]);
      for (const s of [-1, 1]) line([[0, s * L], [0, s * (L - .2)]]);
    },
    basketball() {                                     // 28 x 15
      rect(-7.5, -14, 7.5, 14); line([[-7.5, 0], [7.5, 0]]); arc(0, 0, 1.8, 0, TAU);
      for (const s of [-1, 1]) {
        const base = s * 14, hoop = s * 12.425;
        rect(-2.45, Math.min(base, base - s * 5.8), 2.45, Math.max(base, base - s * 5.8));
        arc(0, base - s * 5.8, 1.8, s < 0 ? 0 : Math.PI, s < 0 ? Math.PI : TAU);
        const a = Math.acos(6.6 / 6.75), zc = hoop - s * Math.sin(a) * 6.75;
        line([[-6.6, base], [-6.6, zc]]); line([[6.6, base], [6.6, zc]]);
        arc(0, hoop, 6.75, s < 0 ? a : Math.PI + a, s < 0 ? Math.PI - a : TAU - a);
        arc(0, hoop, 1.25, s < 0 ? 0 : Math.PI, s < 0 ? Math.PI : TAU);
      }
    },
  };
  const style = { basketball: ['#f6f6f2', 'rgba(246,246,242,.42)'], tennis: ['#f4e04d', 'rgba(244,224,77,.4)'], futsal: ['#ff8a2a', 'rgba(255,138,42,.45)'] };
  if (active === 'basketball') { g.fillStyle = 'rgba(8,20,36,.28)'; for (const s of [-1, 1]) g.fillRect(X(-2.45), Z(s < 0 ? -14 : 8.2), 4.9 * sx, 5.8 * sz); }
  const order = ['futsal', 'tennis', 'basketball'].filter(k => k !== active).concat(active);
  for (const k of order) { const on = k === active; g.strokeStyle = g.fillStyle = style[k][on ? 0 : 1]; g.lineWidth = (on ? .075 : .045) * sx; g.lineJoin = 'miter'; sports[k](); }
}

// merge the child meshes of a moving group by material (the object itself keeps its own mesh)
function mergeGroup(g, shadows) {
  const by = new Map(), kids = g.children.filter(o => o.isMesh);
  for (const o of kids) { o.updateMatrix(); const q = o.geometry.clone().applyMatrix4(o.matrix);
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
    if (!q.index) q.setIndex([...Array(q.attributes.position.count).keys()]); q.clearGroups();
    if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(q); g.remove(o); }
  for (const [mat, list] of by) { const m = new THREE.Mesh(mergeGeometries(list, false), mat); m.castShadow = shadows && !mat.transparent; g.add(m); }
}
function ballGeo(r) { return new THREE.SphereGeometry(r, 20, 14); }

function buildCourt(ctx, G) {
  const { kit, M, env } = ctx, cx = COURT.x;
  kit.zone('out:site');
  // slab + painted surface
  kit.box('courtGreen', 22, .1, 38, cx, -.135, 0); kit.floor(COURT.x0, COURT.x1, COURT.z0, COURT.z1, -.03);
  const t = tex(2048, 4096, (g, w, h) => drawCourt(g, w, h, 'basketball'));
  const surf = new THREE.MeshStandardMaterial({ map: t, roughness: .72 }); surf.name = 'court';
  sheet(kit, surf, COURT.x0, COURT.x1, COURT.z0, COURT.z1, -.028);
  // floodlit look after dark: add the surface's own colour back, strongest under the masts
  const flood = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: t }, night: env.night },
    vertexShader: `varying vec2 vUv; varying vec3 wp; void main(){ vUv = uv; vec4 p = modelMatrix * vec4(position,1.); wp = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `uniform sampler2D map; uniform float night; varying vec2 vUv; varying vec3 wp;
      void main(){ float l = 0.; for (int i = 0; i < 4; i++) { vec2 p = vec2(i < 2 ? 23.5 : 40.5, (i == 0 || i == 2) ? -10.5 : 10.5); vec2 d = wp.xz - p; l += 1. / (1. + dot(d, d) * .016); }
        vec3 c = texture2D(map, vUv).rgb;
        gl_FragColor = vec4((c * 1.15 + .004) * l * night * night * .75, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  flood.userData.noShadow = true; flood.userData.order = 3;
  sheet(kit, flood, COURT.x0, COURT.x1, COURT.z0, COURT.z1, -.022);

  // ---- basketball hoops
  const net = meshMat('courtmesh', '#1a1c1f', .5, .5, 4, .2, 7);
  const rimZ = 12.425, rimY = 3.05;
  for (const s of [-1, 1]) kit.at(cx, -.028, 0, s < 0 ? 0 : Math.PI, k => {
    const bz = -16.25;                                    // local: basket at the -Z end
    k.box('blackMetal', .7, .06, .7, 0, 0, bz, { r: .02 });
    k.tube('blackMetal', [[0, 0, bz], [0, 2.2, bz], [0, 3.2, bz + .25], [0, 3.55, bz + 1.1], [0, 3.45, -13.05]], .1, { seg: 12, tseg: 30, tension: .35 });
    k.cyl('fabricBlack', .17, .17, 1.9, 0, .06, bz, { seg: 18 });
    k.rod('blackMetal', .04, 0, 2.3, bz, 0, 3.2, -12.95);
    k.box('glass', 1.8, 1.05, .03, 0, 2.9, -12.8);
    for (const [w, h, x, y] of [[1.86, .04, 0, 2.87], [1.86, .04, 0, 3.94], [.04, 1.05, -.91, 2.9], [.04, 1.05, .91, 2.9]]) k.box('plasticWhite', w, h, .045, x, y, -12.8);
    for (const [w, h, x, y] of [[.61, .035, 0, 3.02], [.61, .035, 0, 3.47], [.035, .45, -.29, 3.04], [.035, .45, .29, 3.04]]) k.box('plasticWhite', w, h, .012, x, y, -12.775);
    k.box('fabricBlack', 1.86, .09, .1, 0, 2.79, -12.8, { r: .035 });
    k.box('blackMetal', .24, .2, .24, 0, 3.02, -12.92);
    const rim = new THREE.TorusGeometry(.23, .014, 8, 36); rim.rotateX(Math.PI / 2); k.geo('orange', rim, 0, rimY, -rimZ);
    k.box('orange', .14, .05, .15, 0, rimY - .045, -12.73);
    for (let i = 0; i < 12; i++) {
      const pts = d => { const p = []; for (let j = 0; j <= 4; j++) { const a = (i + d * j * .5) * TAU / 12, r = .225 - j * .026; p.push([Math.sin(a) * r, rimY - .012 - j * .1, -rimZ + Math.cos(a) * r]); } return p; };
      for (const d of [1, -1]) k.tube('linen', pts(d), .0045, { seg: 3, tseg: 8 });
    }
    k.solid(-.25, .25, bz - .25, bz + .25, 3);
  });

  // ---- tennis net (retractable), futsal goals (slide), balls, benches, umpire chair
  const netGroup = new THREE.Group(); netGroup.position.set(cx, -.028, 0);
  {
    const n = 32, pos = [], uv = [], idx = [], hw = 6.4, top = x => .914 + (1.07 - .914) * Math.pow(Math.abs(x) / hw, 2);
    for (let i = 0; i <= n; i++) { const x = -hw + 2 * hw * i / n; pos.push(x, .04, 0, x, top(x), 0); uv.push(x, .04, x, top(x)); }
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    netGroup.add(new THREE.Mesh(g, meshMat('tennisnet', '#0d0e10', .8, 0, 6, .25, 9)));
    const pts = []; for (let i = 0; i <= n; i++) { const x = -hw + 2 * hw * i / n; pts.push(V3(x, top(x), 0)); }
    const tape = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, .028, 8), M.plasticWhite); netGroup.add(tape);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(.05, .91, .02), M.plasticWhite); strap.position.set(0, .455, 0); netGroup.add(strap);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1.12, 14), M.blackMetal); p.position.set(s * (hw + .03), .56, 0); netGroup.add(p);
      const c = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 8), M.chrome); c.position.set(s * (hw + .03), 1.12, 0); netGroup.add(c); }
    mergeGroup(netGroup, false);
  }
  kit.add(netGroup);
  for (const s of [-1, 1]) for (const x of [-6.43, 6.43]) if (s > 0) kit.cyl('steel', .07, .07, .006, cx + x, -.028, 0, { seg: 16 });
  const goalNet = meshMat('goalnet', '#dfe3e6', .9, 0, 2, .24, 5);
  const goals = [-1, 1].map(s => {
    const g = new THREE.Group(), parts = new Map();
    const tube = (mat, a, b, r) => { const A = V3(...a), B = V3(...b), d = B.clone().sub(A), c = new THREE.CylinderGeometry(r, r, d.length(), 10);
      c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize())); c.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
      if (!parts.has(mat)) parts.set(mat, []); parts.get(mat).push(c); };
    // local: mouth at z=0 facing +Z, depth toward -Z
    for (const x of [-1.54, 1.54]) {
      for (let i = 0; i < 8; i++) tube(i % 2 ? M.red : M.plasticWhite, [x, i * .255, 0], [x, (i + 1) * .255, 0], .04);
      tube(M.plasticWhite, [x, 2.04, 0], [x, 2.04, -.6], .025); tube(M.plasticWhite, [x, 2.04, -.6], [x, .03, -1], .025); tube(M.plasticWhite, [x, .03, 0], [x, .03, -1], .025);
    }
    for (let i = 0; i < 12; i++) tube(i % 2 ? M.red : M.plasticWhite, [-1.54 + i * .2567, 2.04, 0], [-1.54 + (i + 1) * .2567, 2.04, 0], .04);
    tube(M.plasticWhite, [-1.54, .03, -1], [1.54, .03, -1], .025); tube(M.plasticWhite, [-1.54, 2.04, -.6], [1.54, 2.04, -.6], .02);
    for (const [mat, list] of parts) g.add(new THREE.Mesh(mergeGeometries(list, false), mat));
    const netM = goalNet;
    const quad = (p, uvs) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uvs.flat(), 2)); q.setIndex([0, 1, 2, 0, 2, 3]); q.computeVertexNormals(); g.add(new THREE.Mesh(q, netM)); };
    quad([[-1.54, .03, -1], [1.54, .03, -1], [1.54, 2.04, -.6], [-1.54, 2.04, -.6]], [[0, 0], [3, 0], [3, 2], [0, 2]]);
    quad([[-1.54, 2.04, -.6], [1.54, 2.04, -.6], [1.54, 2.04, 0], [-1.54, 2.04, 0]], [[0, 0], [3, 0], [3, .6], [0, .6]]);
    for (const x of [-1.54, 1.54]) quad([[x, .03, 0], [x, .03, -1], [x, 2.04, -.6], [x, 2.04, 0]], [[0, 0], [1, 0], [.6, 2], [0, 2]]);
    g.rotation.y = s < 0 ? 0 : Math.PI; mergeGroup(g, false);
    g.userData.side = s; kit.add(g); return g;
  });
  const placeGoals = p => goals.forEach(g => {             // p 0 = parked in the corners, 1 = on the goal lines
    const s = g.userData.side, a = Math.min(1, p * 2), b = Math.max(0, p * 2 - 1);
    g.position.set(24 + (cx - 24) * b, -.028, s * (17.8 + (14 - 17.8) * a));
  });
  placeGoals(0);

  // balls in play
  const mkBall = (r, hex, rough) => { const m = new THREE.Mesh(ballGeo(r), M.color(hex, rough)); m.visible = false; kit.add(m); return m; };
  const bb = mkBall(.12, '#c4611d', .8), fb = mkBall(.105, '#e9e9e4', .45), tb = mkBall(.034, '#c6d63a', .9);
  for (const a of [[Math.PI / 2, 0], [0, 0], [0, Math.PI / 2]]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.1205, .0028, 4, 40), M.rubber); r.rotation.set(a[0], a[1], 0); bb.add(r); }
  for (let i = 0; i < 12; i++) { const y = 1 - (i + .5) / 6, r = Math.sqrt(1 - y * y), a = i * 2.39, d = V3(Math.cos(a) * r, y, Math.sin(a) * r);
    const p = new THREE.Mesh(new THREE.CircleGeometry(.036, 5), M.plasticBlack); p.position.copy(d).multiplyScalar(.1058); p.lookAt(d.clone().multiplyScalar(2)); fb.add(p); }

  mergeGroup(bb, false); mergeGroup(fb, false);
  // ball rack by the gate
  kit.at(21.45, -.028, 6.2, 0, k => {
    for (const x of [-.24, .24]) for (const z of [-.85, .85]) k.box('blackMetal', .03, 1.05, .03, x, 0, z);
    for (const y of [.3, .66, 1.02]) for (const x of [-.14, .14]) k.rod('blackMetal', .016, x, y, -.85, x, y, .85);
    for (const y of [.3, .66, 1.02]) for (const x of [-.24, .24]) k.rod('blackMetal', .012, x, y + .05, -.85, x, y + .05, .85);
    for (let i = 0; i < 6; i++) { const z = -.68 + i * .272;
      k.ball(M.color('#c4611d', .8), .12, 0, 1.13, z, { seg: 16 });
      for (const rot of [{ rx: Math.PI / 2 }, {}, { ry: Math.PI / 2 }]) k.geo('rubber', new THREE.TorusGeometry(.1205, .0028, 4, 32), 0, 1.13, z, rot);
      k.ball('plasticWhite', .105, 0, .755, z, { seg: 14 }); }
    k.cyl('steel', .17, .14, .3, 0, 0, 0, { open: true, seg: 16 });
    for (let i = 0; i < 26; i++) { const a = i * 2.39, r = .11 * Math.sqrt((i % 13 + .5) / 13); k.ball(M.color('#c6d63a', .9), .033, Math.sin(a) * r, .2 + (i / 26) * .14, Math.cos(a) * r, { seg: 8 }); }
    k.solid(-.28, .28, -.9, .9, 1.2);
  });
  // benches on the east sideline
  for (const z of [-5.5, 5.5]) kit.at(42.25, -.028, z, -Math.PI / 2, k => {
    for (const x of [-1.3, 0, 1.3]) { k.box('blackMetal', .05, .44, .4, x, 0, 0); k.rod('blackMetal', .022, x, .4, -.17, x, .92, -.3); }
    for (let i = 0; i < 4; i++) k.box('woodBlack', 2.9, .035, .095, 0, .44, -.16 + i * .108, { r: .01 });
    for (const y of [.66, .8]) k.box('woodBlack', 2.9, .09, .03, 0, y, -.245 - (y - .66) * .2, { r: .01 });
    k.box('linen', .34, .07, .5, -.9, .475, 0, { r: .025, ry: .2 }); k.box('fabricBlack', .5, .26, .28, 1.0, 0, .34, { r: .1, seg: 3 });
    for (const x of [.3, .46]) { k.cyl('chrome', .034, .034, .2, x, .48, 0, { seg: 12 }); k.cyl('plasticBlack', .02, .02, .04, x, .68, 0, { seg: 10 }); }
    k.solid(-1.45, 1.45, -.3, .25, .9);
  });
  // umpire chair
  kit.at(40.3, -.028, 0, -Math.PI / 2, k => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.rod('blackMetal', .028, x * .5, 0, z * .55, x * .3, 1.75, z * .3);
    k.box('blackMetal', .72, .05, .72, 0, 1.72, 0, { r: .012 });
    k.box('leatherBlack', .5, .08, .46, 0, 1.9, -.02, { r: .035 }); k.box('leatherBlack', .5, .5, .07, 0, 2.02, -.28, { r: .03, rx: -.1 });
    for (const x of [-.31, .31]) { k.box('woodBlack', .07, .04, .5, x, 2.14, -.03, { r: .012 }); k.rod('blackMetal', .016, x, 1.75, .17, x, 2.14, .17); k.rod('blackMetal', .016, x, 1.75, -.25, x, 2.14, -.25); }
    for (let i = 1; i < 6; i++) { const y = i * .29, z = .55 - y / 1.75 * .25; k.rod('blackMetal', .018, -.4 + y * .06, y, z + .06, .4 - y * .06, y, z + .06); }
    k.solid(-.55, .55, -.6, .6, 2.4);
  });

  // ---- fence 4 m with gate opening on the west side at z = 2
  const fm = meshMat('chainlink', '#0e0f11', .5, .6, 2, .11, 7);
  const run = (ax, az, bx, bz, y0 = -.03, y1 = 4) => {
    const len = Math.hypot(bx - ax, bz - az), along = ax === bx;
    const g = new THREE.PlaneGeometry(len, y1 - y0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len, uv.getY(i) * (y1 - y0));
    kit.geo(fm, g, (ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2, { ry: along ? Math.PI / 2 : 0 });
    const n = Math.max(1, Math.round(len / 3.2));
    for (let i = 0; i <= n; i++) kit.cyl('blackMetal', .032, .032, y1 + .08, ax + (bx - ax) * i / n, -.03, az + (bz - az) * i / n, { seg: 8 });
    for (const y of [y1, 2, .08]) kit.rod('blackMetal', y === y1 ? .028 : .016, ax, y, az, bx, y, bz, { seg: 6 });
    kit.solid(Math.min(ax, bx) - .05, Math.max(ax, bx) + .05, Math.min(az, bz) - .05, Math.max(az, bz) + .05, 4);
  };
  run(21, -19, 43, -19); run(21, 19, 43, 19); run(43, -19, 43, 19); run(21, -19, 21, 1); run(21, 3, 21, 19);
  { const g = new THREE.PlaneGeometry(2, 1.4); const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 1.4); kit.geo(fm, g, 21, 3.3, 2, { ry: Math.PI / 2 });
    for (const y of [4, 2.6]) kit.rod('blackMetal', .025, 21, y, 1, 21, y, 3, { seg: 6 });
    // open gate leaf, swung into the court
    const l = new THREE.PlaneGeometry(1.8, 2.45); const u2 = l.attributes.uv; for (let i = 0; i < 4; i++) u2.setXY(i, u2.getX(i) * 1.8, u2.getY(i) * 2.45);
    kit.geo(fm, l, 21.93, 1.29, 1.02);
    for (const y of [.08, 2.52]) kit.rod('blackMetal', .025, 21.03, y, 1.02, 22.83, y, 1.02); kit.rod('blackMetal', .025, 22.83, .08, 1.02, 22.83, 2.52, 1.02); }

  kit.solid(21, 22.85, .98, 1.06, 2.5);
  // ---- floodlight masts
  for (const [x, z] of [[21.35, -12], [21.35, 12], [42.65, -12], [42.65, 12]]) {
    const s = x < cx ? 1 : -1;
    kit.cyl('blackMetal', .12, .08, 7.6, x, -.03, z, { seg: 14 }); kit.cyl('concrete', .25, .25, .18, x, -.03, z, { seg: 14 });
    kit.at(x, 7.55, z, s * Math.PI / 2, k => {
      k.box('blackMetal', 1.3, .09, .09, 0, 0, 0);
      for (const dx of [-.42, .42]) { k.box('blackMetal', .56, .12, .38, dx, .06, .14, { r: .03, rx: .42 }); k.box('glowWhite', .48, .02, .3, dx, .028, .17, { rx: .42 }); }
    });
    kit.lamp(x + s * .6, 7.2, z, 30, 'white', 'down');
    G.cone(x + s * .9, -.03, z, 3.4, .3, 7.4, G.COOL, .045);
    G.disc(x + s * 3.5, -.02, z, 5, 5, G.COOL, .05);
  }

  // ---- control pillar and games
  const SPORTS = ['basketball', 'tennis', 'futsal'], NAMES = { basketball: 'Basketball', tennis: 'Tennis', futsal: 'Futsal' };
  let cur = 0, netP = 0, goalP = 0, shot = null;
  kit.box('charcoalDark', .24, 1.05, .2, 20.45, -.03, 3.45, { r: .03, solid: true });
  const screenTex = tex(256, 256, () => {});
  const paintScreen = () => { const g = screenTex.image.getContext('2d'); g.fillStyle = '#07090c'; g.fillRect(0, 0, 256, 256); g.textAlign = 'center';
    SPORTS.forEach((s, i) => { const on = i === cur; g.fillStyle = on ? '#ffffff' : '#1a2028'; g.fillRect(18, 22 + i * 74, 220, 60); g.fillStyle = on ? '#0a0c10' : '#8c99a8'; g.font = '600 30px sans-serif'; g.fillText(NAMES[s], 128, 62 + i * 74); });
    screenTex.needsUpdate = true; };
  paintScreen();
  const sm = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff', emissiveMap: screenTex, emissiveIntensity: .9, roughness: .25 }); sm.name = 'courtscreen';
  kit.box('blackMetal', .04, .3, .3, 20.33, 1.02, 3.45, { r: .008, rz: -.3 });
  { const g = new THREE.PlaneGeometry(.26, .26); g.rotateY(-Math.PI / 2); kit.geo(sm, g, 20.3, 1.172, 3.45, { rz: -.3 }); }
  kit.interact(20.3, 1.15, 3.45, 1.6, () => 'Set up ' + NAMES[SPORTS[(cur + 1) % 3]].toLowerCase(), () => {
    cur = (cur + 1) % 3; shot = null; bb.visible = fb.visible = tb.visible = false;
    drawCourt(t.image.getContext('2d'), t.image.width, t.image.height, SPORTS[cur]); t.needsUpdate = true; paintScreen();
  });
  const shootLabel = () => ['Shoot a free throw', 'Hit a serve', 'Take a penalty'][cur];
  kit.interact(cx, 1.25, -8.2, 2.2, shootLabel, () => {
    if (shot && shot.t < shot.T) return;
    shot = { t: 0, sport: cur, T: cur === 0 ? 2.6 : cur === 1 ? 2.2 : 2.0 };
    bb.visible = cur === 0; tb.visible = cur === 1; fb.visible = cur === 2;
  });
  // painted marks to stand on
  kit.cyl('plasticWhite', .09, .09, .004, cx, -.022, -8.0, { seg: 16 });

  const lerp = (a, b, t) => a + (b - a) * t;
  const fly = (m, a, b, u, arc) => m.position.set(lerp(a[0], b[0], u), lerp(a[1], b[1], u) + arc * 4 * u * (1 - u), lerp(a[2], b[2], u));
  kit.update(dt => {
    const wantNet = cur === 1 ? 1 : 0, wantGoal = cur === 2 ? 1 : 0;
    netP += Math.sign(wantNet - netP) * Math.min(Math.abs(wantNet - netP), dt * .6);
    goalP += Math.sign(wantGoal - goalP) * Math.min(Math.abs(wantGoal - goalP), dt * .38);
    const e = netP * netP * (3 - 2 * netP); netGroup.visible = netP > .01; netGroup.scale.y = Math.max(.001, e);
    placeGoals(goalP);
    if (!shot) return;
    const s = shot; s.t += dt;
    if (s.sport === 0) {                       // swish
      if (s.t < 1.15) fly(bb, [cx, 1.9, -8.4], [cx, rimY + .12, -rimZ], s.t / 1.15, 1.35);
      else if (s.t < 1.5) fly(bb, [cx, rimY + .12, -rimZ], [cx, 2.4, -rimZ], (s.t - 1.15) / .35, 0);
      else { const u = s.t - 1.5, y = Math.abs(Math.cos(u * 4.2)) * 2.25 * Math.exp(-u * 1.5); bb.position.set(cx, .09 + y, -rimZ + u * 1.1); }
      bb.rotation.x += dt * 7;
    } else if (s.sport === 2) {                // low drive into the corner
      if (s.t < .7) fly(fb, [cx, .08, -8], [cx + 1.1, .85, -14.6], s.t / .7, .35);
      else { const u = Math.min(1, (s.t - .7) / .6); fb.position.set(cx + 1.1 - u * .1, lerp(.85, .08, u * u), -14.6 + u * .35); }
      if (s.t < 1.2) fb.rotation.x -= dt * 16;
    } else {                                   // serve over the net
      if (s.t < .8) fly(tb, [cx + 1, 2.7, -11.8], [cx - 2.2, .03, 4.6], s.t / .8, .35);
      else if (s.t < 1.6) fly(tb, [cx - 2.2, .03, 4.6], [cx - 3.6, .03, 13], (s.t - .8) / .8, 1.1);
      else fly(tb, [cx - 3.6, .03, 13], [cx - 4.3, .03, 17], Math.min(1, (s.t - 1.6) / .6), .35);
    }
  });
}

// ================================================================ arrival court, south
function buildArrival(ctx, G, P) {
  const { kit, M, env } = ctx;
  kit.zone('out:site');
  // drive: large pavers with fine joints on a dark bed
  ground(kit, 'gravel', -17.4, -5.6, 8.45, 33, PAVE - .012);
  for (let i = 0; i < 12; i++) for (let j = 0; j < 5; j++) {
    const w = 11.8 / 5, d = (33 - 8.5) / 12, off = i % 2 ? w / 2 : 0;
    const a = -17.4 + j * w - off, x0 = Math.max(-17.4, a), x1 = Math.min(-5.6, a + w);
    if (x1 - x0 > .1) kit.box('paver', x1 - x0 - .06, .02, d - .06, (x0 + x1) / 2, PAVE - .018, 8.5 + d * (i + .5));
    if (off && j === 4) { const e = -5.6 - (a + w); if (e > .1) kit.box('paver', e - .06, .02, d - .06, -5.6 - e / 2, PAVE - .018, 8.5 + d * (i + .5)); }
  }
  // entrance apron, step and stepping slabs from the pedestrian gate
  ground(kit, 'paver', -5.6, 4.4, 8.45, 11.2, PAVE);
  kit.box('marbleBlack', 3.2, .045, 1.1, 1, -.05, 8.75);
  ground(kit, 'gravel', -.4, 2.4, 11.2, 33, PAVE - .012);
  for (let i = 0; i < 18; i++) kit.box('paver', 2.2, .025, 1.05, 1, PAVE - .022, 11.85 + i * 1.19, { r: .008 });
  ground(kit, 'paver', -5.6, -.4, 20, 21.6, PAVE);
  // door flanking planters and wall washers
  for (const x of [-1.15, 3.1]) {
    kit.box('charcoalDark', .7, .6, .7, x, PAVE, 9.0, { r: .03, solid: true });
    plant(kit, 'snake', x, PAVE + .55, 9.0, { h: 1.0, pot: null, seed: x > 0 ? 3 : 4 });
  }
  for (const x of [-.35, 2.35]) { kit.box('blackMetal', .1, .5, .09, x, 1.75, 8.2, { r: .012 }); kit.box('glowWarm', .06, .02, .06, x, 1.73, 8.2); kit.box('glowWarm', .06, .02, .06, x, 2.25, 8.2); G.disc(x, PAVE, 9, .9, 1.2, G.WARM, .25); }

  // reflecting pond with stepping slabs
  const px0 = 3.6, px1 = 11.4, pz0 = 11.6, pz1 = 18.4;
  kit.box('marbleBlack', px1 - px0, .08, pz1 - pz0, (px0 + px1) / 2, -.5, (pz0 + pz1) / 2);
  for (const [a, b, c, d] of [[px0 - .25, px1 + .25, pz0 - .25, pz0], [px0 - .25, px1 + .25, pz1, pz1 + .25], [px0 - .25, px0, pz0, pz1], [px1, px1 + .25, pz0, pz1]])
    kit.box('marbleBlack', b - a, .5, d - c, (a + b) / 2, -.49, (c + d) / 2);
  sheet(kit, waterMat(env, .9, .12, [new THREE.Vector2(5, 12.5), new THREE.Vector2(10, 17.5)]), px0, px1, pz0, pz1, -.06);
  for (let i = 0; i < 6; i++) { const x = px0 + .7 + i * 1.3; kit.box('paver', .92, .09, 1.3, x, -.065, 15, { r: .015 }); kit.box('charcoalDark', .5, .38, .6, x, -.45, 15); kit.floor(x - .65, x + .65, 14.35, 15.65, .025); }
  kit.solid(px0, px1, pz0, 14.35, 1); kit.solid(px0, px1, 15.65, pz1, 1);
  G.disc(7.5, -.05, 15, 5.5, 4.5, G.WARM, .1);
  for (const [x, z] of [[4.4, 12.5], [6.1, 12.1], [10.6, 17.6], [9.6, 17.9], [10.8, 12.3]]) { kit.cyl('leaf', .26, .26, .006, x, -.056, z, { seg: 14 }); if (R() > .4) kit.ball('petalWhite', .07, x + .05, -.03, z, { sy: .5, seg: 8 }); }

  // boundary wall, pedestrian gate, sliding slatted vehicle gate
  const wall = (a, b) => { kit.box('charcoal', b - a, 1.9, .28, (a + b) / 2, LAWN, 33.1, { solid: true }); kit.box('charcoalDark', b - a + .04, .08, .36, (a + b) / 2, LAWN + 1.9, 33.1, { r: .012 });
    kit.box('glowWarm', b - a - .1, .012, .012, (a + b) / 2, LAWN + 1.875, 33.26); kit.box('blackMetal', b - a, .012, .01, (a + b) / 2, .65, 33.245); };
  wall(-34, -14.2); wall(-5.8, -.35); wall(2.35, 46);
  for (const x of [-14.2, -5.8, -.35, 2.35]) kit.box('marbleBlack', .42, 2.15, .46, x, LAWN, 33.1, { r: .02, solid: true });
  for (let i = 0; i < 14; i++) kit.box('blackMetal', 7.9, .085, .06, -10, .06 + i * .128, 33.1, { r: .012 });
  for (const x of [-13.9, -10, -6.1]) kit.box('blackMetal', .1, 1.86, .09, x, 0, 33.02);
  kit.box('steel', 8.6, .02, .14, -10, PAVE - .01, 33.1);
  for (let i = 0; i < 17; i++) kit.box('blackMetal', .075, 1.85, .05, -.14 + i * .142, .02, 33.1, { r: .012 });
  kit.box('chrome', .03, .5, .03, 1.95, .8, 33.17); kit.solid(-14.2, 2.35, 33, 33.2, 2);
  const num = M.picture(256, 128, g => { g.fillStyle = '#101113'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#f2efe6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '300 92px "Segoe UI", sans-serif'; g.fillText('29', 128, 68); }, { glow: 1.0 });
  kit.plane(num, .72, .36, 3.6, 1.25, 33.245);
  kit.box('plasticBlack', .16, .3, .05, -.9, 1.0, 33.26, { r: .015 }); kit.box('glowBlue', .03, .03, .006, -.9, 1.22, 33.29);
  G.disc(3.6, PAVE, 34.2, 1.6, 1.4, G.WARM, .2);

  // street beyond the gate
  kit.box('asphalt', 92, .1, 6.2, 6, -.19, 38.6); kit.floor(-34, 46, 33.3, 41.7, -.09);
  kit.box('paver', 92, .1, 1.7, 6, -.17, 34.4); kit.box('concrete', 92, .12, .18, 6, -.14, 35.3); kit.box('concrete', 92, .14, .18, 6, -.16, 41.8);
  for (let x = -30; x < 46; x += 6) kit.box('plasticWhite', 2.6, .006, .12, x, -.093, 38.6);
  kit.solid(-34, 46, 41.6, 41.9, 3);
  for (const x of [-24, -2, 20, 38]) { kit.cyl('blackMetal', .07, .05, 4.2, x, -.1, 34.6, { seg: 10 }); kit.box('blackMetal', .14, .08, .7, x, 4.08, 34.85, { r: .02 }); kit.box('glowWarm', .1, .015, .5, x, 4.065, 34.9); G.disc(x, -.085, 36.5, 4.5, 3.5, G.WARM, .3); G.cone(x, -.1, 35, 1.9, .12, 4.1, G.WARM, .08); }

  // the car, parked on the drive and facing the garage
  car(kit, -8.9, PAVE, 19.5, Math.PI, { color: '#b9bdc2' });

  // planting and trees
  for (const [x, z, h, s] of [[-4.6, 26, 8.5, 1], [-4.6, 31, 9, 2], [5.6, 26, 8.6, 3], [5.6, 31, 9.2, 4], [-19.5, 26, 8, 5], [-19.5, 17, 7.6, 6]]) uplitTree(kit, G, 'royalpalm', x, z, { h, seed: s });
  uplitTree(kit, G, 'frangipani', -3.6, 14, { h: 3.6, seed: 11 });
  uplitTree(kit, G, 'frangipani', 13.6, 14.5, { h: 3.4, seed: 12 });
  uplitTree(kit, G, 'frangipani', 9, 23.5, { h: 3.8, seed: 13 });
  uplitTree(kit, G, 'fanpalm', 15.5, 24, { h: 5.2, seed: 21 });
  uplitTree(kit, G, 'raintree', -27, 26, { h: 6, seed: 31 });
  P.bed(-5.2, -.8, 11.8, 19.6, 55, LAWN, .8); P.bed(-5.2, -.8, 22, 32.4, 60, LAWN, .9);
  P.bed(2.9, 12.5, 19.2, 22, 45, LAWN, .8); P.bed(11.9, 13.5, 11.5, 19, 20, LAWN, .8); P.bed(3, 20, 29.5, 32.5, 75, LAWN, 1.15);
  P.bed(3.8, 11, 8.9, 10.9, 24, LAWN, .65); P.bed(12, 18, 9, 10.6, 20, LAWN, .65);
  P.bed(-20, -17.8, 10, 32, 55, LAWN, .9); P.bed(-33, -17, 30.6, 32.4, 50, LAWN, 1.1);
  for (let z = 10.5; z < 33; z += 4) bollard(kit, G, -5.35, z, LAWN);
  for (let z = 13; z < 33; z += 4) bollard(kit, G, 2.75, z, LAWN);
  for (let z = 12; z < 31; z += 4.5) bollard(kit, G, -17.65, z, LAWN);
}

// ================================================================ west garden, north edge, slope
function buildGarden(ctx, G, P) {
  const { kit, M } = ctx;
  kit.zone('out:site');
  // yoga pavilion: timber deck, slim black frame, slatted roof
  const cx = -27, cz = 7, Y = .14;
  kit.box('charcoalDark', 7.4, .1, 6.4, cx, LAWN, cz); kit.box('deck', 7.6, .09, 6.6, cx, Y - .09, cz, { r: .012 });
  kit.floor(cx - 3.8, cx + 3.8, cz - 3.3, cz + 3.3, Y);
  kit.box('glowWarm', 7.3, .012, .012, cx, Y - .1, cz - 3.28); kit.box('glowWarm', 7.3, .012, .012, cx, Y - .1, cz + 3.28);
  for (const x of [-3.55, 3.55]) for (const z of [-3.05, 3.05]) kit.box('blackMetal', .12, 2.9, .12, cx + x, Y, cz + z, { solid: true });
  for (const z of [-3.05, 3.05]) kit.box('blackMetal', 7.3, .18, .12, cx, Y + 2.9, cz + z);
  for (const x of [-3.55, 3.55]) kit.box('blackMetal', .12, .18, 6.0, cx + x, Y + 2.9, cz);
  for (let i = 0; i < 25; i++) kit.box('woodBlack', .07, .14, 6.6, cx - 3.4 + i * .283, Y + 3.08, cz);
  for (const z of [-3.0, 3.0]) kit.box('glowSoft', 6.9, .02, .03, cx, Y + 2.88, cz + z * .97);
  for (const z of [-2.99, 2.99]) for (let i = 0; i < 2; i++) kit.box('curtainSheer', .5, 2.7, .09, cx + (i ? 3.2 : -3.2), Y + .15, cz + z, { r: .04 });
  [-1.7, .1].forEach((dx, i) => {
    kit.box(i ? 'fabricBlack' : 'fabricCharcoal', .66, .012, 1.8, cx + dx, Y, cz, { r: .005 });
    kit.box('linen', .23, .1, .1, cx + dx + .52, Y, cz - .5, { r: .02 });
    kit.cyl('fabricWhite', .12, .12, .6, cx + dx, Y + .12, cz + 1.25, { rz: Math.PI / 2, seg: 16 });
  });
  for (const [dx, dz] of [[2.2, -.9], [2.5, .4]]) kit.lathe('linen', [[0, 0], [.28, .01], [.34, .09], [.3, .17], [0, .19]], cx + dx, Y, cz + dz);
  kit.cyl('woodBlack', .3, .3, .05, cx + 2.3, Y + .24, cz + 1.5); kit.cyl('blackMetal', .04, .1, .24, cx + 2.3, Y, cz + 1.5);
  kit.lathe('ceramicBlack', [[0, 0], [.07, 0], [.11, .07], [.09, .12], [0, .12]], cx + 2.3, Y + .29, cz + 1.5);
  plant(kit, 'bird', cx + 3.0, Y, cz + 2.5, { h: 1.7, pot: 'black', seed: 2 }); plant(kit, 'palm', cx - 3.0, Y, cz - 2.5, { h: 1.9, pot: 'black', seed: 5 });
  G.disc(cx, Y, cz, 4.6, 4.2, G.WARM, .28);
  // stepping stones: terrace -> fire corner and pavilion
  const path = [[-18.8, -11], [-19.8, -11.6], [-20.4, -12.8], [-20.9, -14], [-20.6, -10], [-21.3, -8.8], [-21.8, -7.4], [-22.3, -6], [-22.7, -4.6], [-23.2, -3.2], [-23.8, -1.8], [-24.5, -.4], [-25.3, .9], [-26, 2.2], [-26.6, 3.2]];
  for (const [x, z] of path) { kit.box('paver', 1.15, .03, .85, x, LAWN - .012, z, { r: .012, ry: rr(-.12, .12) + .35 }); }
  for (const [x, z] of [[-22.4, -12.4], [-22.6, -3], [-22.6, 4], [-21.4, -17]]) bollard(kit, G, x, z, LAWN);
  uplitTree(kit, G, 'raintree', -28.5, -4.5, { h: 6.2, seed: 41 });
  uplitTree(kit, G, 'frangipani', -20.6, 2.5, { h: 3.5, seed: 42 });
  uplitTree(kit, G, 'frangipani', -32, -12, { h: 3.6, seed: 43 });
  uplitTree(kit, G, 'royalpalm', -31.5, -24, { h: 9.5, seed: 44 });
  uplitTree(kit, G, 'royalpalm', -29, -28.5, { h: 8.5, seed: 45 });
  uplitTree(kit, G, 'fanpalm', -22, -27.5, { h: 5.5, seed: 46 });
  uplitTree(kit, G, 'raintree', -31, 17, { h: 5.8, seed: 47 });
  uplitTree(kit, G, 'royalpalm', 20, -25, { h: 9.5, seed: 48 });
  uplitTree(kit, G, 'royalpalm', 25, -28.5, { h: 8.2, seed: 49 });
  uplitTree(kit, G, 'fanpalm', 33, -26, { h: 5.6, seed: 50 });
  uplitTree(kit, G, 'frangipani', 17, -22.5, { h: 3.4, seed: 51 });
  P.bed(-33.6, -31.6, -20, 30, 120, LAWN, 1.25);
  P.bed(-33, -24, -8, 0, 40); P.bed(-32, -30, 11, 14, 14); P.bed(-24, -21, 11.5, 15, 18, LAWN, .8);
  P.bed(-33, -19, -30, -24.5, 90); P.bed(14, 21, -31, -23.5, 55); P.bed(22, 44, -24, -20.5, 70); P.bed(44, 45.6, -20, 30, 75, LAWN, 1.2); P.bed(22, 44, 20.5, 24, 60);
  P.bed(19.2, 20.6, -18, -1, 20, LAWN, .6); P.bed(19.2, 20.6, 8, 18, 14, LAWN, .6);
  // north edge: low grasses, frameless glass balustrade, the city beyond
  for (let i = 0; i < 230; i++) { const x = rr(-19, 24), z = rr(-32.4, -26.2); P.add('grass', i % 3 ? 'leaf' : 'leafLight', x, LAWN, z, rr(.6, .9)); }
  for (let i = 0; i < 46; i++) P.add('shrub', 'leafDark', rr(-19, 24), LAWN, rr(-32.4, -30.6), rr(.5, .8));
  kit.box('charcoalDark', 80, .2, .22, 6, LAWN - .05, -33);
  for (let x = -34; x < 46; x += 2) { kit.box('glass', 1.95, 1.0, .018, x + 1, LAWN + .16, -33); kit.box('steel', .07, .3, .06, x + .03, LAWN + .1, -33); }
  kit.box('steel', 80, .025, .035, 6, LAWN + 1.16, -33);
  kit.box('glowSoft', 80, .012, .012, 6, LAWN + .15, -32.88);
}

function buildSlope(ctx, P) {
  const { kit } = ctx;
  kit.zone('out:site');
  const x0 = -34, x1 = 46, z0 = -33.1, z1 = 41.9;
  const inner = [], N = 40;
  for (let i = 0; i < N; i++) inner.push([x0 + (x1 - x0) * i / N, z0]);
  for (let i = 0; i < N; i++) inner.push([x1, z0 + (z1 - z0) * i / N]);
  for (let i = 0; i < N; i++) inner.push([x1 - (x1 - x0) * i / N, z1]);
  for (let i = 0; i < N; i++) inner.push([x0, z1 - (z1 - z0) * i / N]);
  const outer = inner.map(([x, z]) => { const dx = x - 6, dz = z - 4, l = Math.hypot(dx, dz), r = Math.max(78, l + 24); return [6 + dx / l * r, 4 + dz / l * r]; });
  const rows = 8, pos = [], idx = [], n = inner.length;
  const at = (i, t) => { const [ax, az] = inner[i], [bx, bz] = outer[i];
    const y = LAWN - .08 - 11.9 * Math.pow(t, 1.15) + Math.sin(i * .9 + t * 11) * .7 * Math.sin(Math.PI * t);
    return [ax + (bx - ax) * t, y, az + (bz - az) * t]; };
  for (let j = 0; j <= rows; j++) for (let i = 0; i < n; i++) pos.push(...at(i, j / rows));
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, d = b + n; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  kit.geo('hedge', g);
  for (let i = 0; i < 440; i++) {
    const k = R() * n | 0, t = Math.pow(R(), .9) * .96 + .02, p = at(k, t), q = at((k + 1) % n, t), u = R();
    P.add('far', i % 3 === 0 ? 'leaf' : 'leafDark', p[0] + (q[0] - p[0]) * u, p[1] - .25 + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u, rr(1.5, 3.4) * (.6 + t * .7));
  }
  P.finish();
}

// ================================================================ courtside terrace (part of the house)
function buildTerrace(ctx) {
  const { kit, M } = ctx;
  kit.zone('courtside');
  // L-shaped sofa in the south-east corner
  kit.at(14.75, 0, 7.25, Math.PI, k => sofa(k, 3.9));
  kit.at(17.25, 0, 5.2, -Math.PI / 2, k => sofa(k, 3.1, {}));
  kit.box('rugPattern', 4.0, .012, 3.0, 14.9, .004, 5.0, { r: .005 });
  // coffee table
  kit.at(14.7, 0, 5.1, 0, k => {
    k.box('marbleBlack', 1.5, .05, .85, 0, .34, 0, { r: .012 });
    for (const x of [-.65, .65]) { k.box('blackMetal', .04, .34, .65, x, 0, 0); }
    k.box('blackMetal', 1.3, .025, .04, 0, .06, 0);
    k.box('woodBlack', .42, .025, .3, -.35, .39, .05, { r: .008 }); k.box('linen', .24, .03, .17, -.38, .415, .05, { ry: .2 });
    k.lathe('ceramicBlack', [[0, 0], [.07, 0], [.11, .09], [.05, .19], [.035, .25], [.05, .27]], .42, .39, -.1);
    for (const [x, z] of [[.05, .12], [.16, .2]]) { k.cyl('glass', .033, .037, .12, x, .39, z, { seg: 14 }); }
    k.solid(-.75, .75, -.45, .45, .42);
  });
  // BBQ counter against the west wall
  kit.at(8.05, 0, 5.45, Math.PI / 2, k => {
    k.box('blackMetal', 4.0, .08, .56, 0, 0, -.04);
    k.box('charcoalDark', 4.1, .8, .64, 0, .08, 0, { r: .012 });
    for (let i = 0; i < 5; i++) { const x = -1.6 + i * .8; k.box('charcoalDark', .77, .72, .02, x, .12, .325, { r: .006 }); k.box('steel', .3, .018, .025, x, .73, .35, { r: .006 }); }
    k.box('marbleBlack', 4.24, .05, .74, 0, .88, .02, { r: .008 });
    k.box('marbleBlack', 4.24, .5, .025, 0, .93, -.335);
    k.box('glowWarm', 4.0, .012, .012, 0, 1.42, -.31);
    // grill with domed lid
    k.box('steel', 1.1, .09, .58, -.55, .93, 0, { r: .02 });
    const lid = new THREE.CylinderGeometry(.27, .27, 1.06, 24, 1, false, 0, Math.PI); lid.rotateZ(Math.PI / 2); k.geo('steel', lid, -.55, 1.02, 0, { sy: .85 });
    k.rod('chrome', .016, -.95, 1.17, .3, -.15, 1.17, .3); for (const x of [-.9, -.2]) k.rod('chrome', .01, x, 1.17, .3, x, 1.15, .23);
    for (let i = 0; i < 5; i++) k.cyl('chrome', .026, .026, .03, -.95 + i * .2, .97, .29, { rx: Math.PI / 2, seg: 12 });
    // sink and tap, board, bottles
    k.box('steel', .5, .012, .38, 1.1, .93, 0, { r: .004 }); k.box('blackMetal', .42, .005, .3, 1.1, .943, 0);
    k.tube('chrome', [[1.1, .93, -.23], [1.1, 1.25, -.23], [1.1, 1.32, -.13], [1.1, 1.24, -.04]], .018, { seg: 8 });
    k.box('woodBlack', .42, .03, .28, .5, .93, .08, { r: .01, ry: .1 }); for (let i = 0; i < 3; i++) k.ball('petalYellow', .034, .42 + i * .075, .995, .08 + (i % 2) * .04, { seg: 10 });
    for (let i = 0; i < 3; i++) k.lathe('glassSmoke', [[0, 0], [.038, 0], [.04, .17], [.014, .23], [.014, .29]], 1.72 + i * .11, .93, -.18 + (i % 2) * .05, { seg: 14 });
    plant(k, 'flowers', -1.75, .93, -.05, { h: .42, pot: 'black', seed: 0 });
    k.solid(-2.15, 2.15, -.36, .42, 1.2);
  });
  // dining bar stools
  for (const z of [4.4, 5.5, 6.6]) kit.at(9.0, 0, z, -Math.PI / 2, k => {
    k.cyl('blackMetal', .2, .2, .015, 0, 0, 0); k.cyl('blackMetal', .025, .025, .62, 0, 0, 0, { seg: 10 });
    const f = new THREE.TorusGeometry(.15, .012, 6, 24); f.rotateX(Math.PI / 2); k.geo('steel', f, 0, .24, 0);
    k.box('leatherBlack', .4, .07, .38, 0, .62, 0, { r: .032, seg: 3 }); k.box('leatherBlack', .38, .2, .06, 0, .7, .18, { r: .028, rx: .14 });
    k.solid(-.22, .22, -.22, .22, .9);
  });
  // ceiling fan
  kit.at(14.6, 3.6, 4.9, 0, k => { k.cyl('blackMetal', .08, .08, .04, 0, -.04, 0); k.cyl('blackMetal', .018, .018, .36, 0, -.4, 0, { seg: 8 }); });
  const fan = new THREE.Group(); const hub = new THREE.Mesh(new THREE.CylinderGeometry(.14, .12, .12, 24), M.blackMetal); fan.add(hub);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(.09, .07, .025, 24), M.glowSoft); lens.position.y = -.07; fan.add(lens);
  for (let i = 0; i < 5; i++) {
    const g = new THREE.BoxGeometry(.7, .014, .15); g.rotateX(.14); g.translate(.52, 0, 0); g.rotateY(i * TAU / 5); fan.add(new THREE.Mesh(g, M.woodBlack));
  }
  mergeGroup(fan, false);
  fan.position.set(14.6, 3.14, 4.9); kit.add(fan);
  kit.update(dt => { fan.rotation.y += dt * 4.2; });
  kit.lamp(14.6, 2.9, 4.9, 4);
  // soffit downlights
  for (const x of [9.3, 12.75, 16.4]) for (const z of [1.6, 6.4]) kit.downlight(x, 3.6, z, 7, 'warm');
  // lounge chairs by the north glass, planters on the open sides
  kit.at(16.6, 0, 1.3, -.5, k => sofa(k, 1.0));
  kit.at(15.85, 0, 1.0, 0, k => sideTable(k, 0, 0));
  plant(kit, 'bird', 10.7, 0, 7.45, { h: 1.9, pot: 'black', seed: 7 });
  plant(kit, 'olive', 12.0, 0, 7.45, { h: 1.9, pot: 'black', seed: 8 });
  plant(kit, 'palm', 8.1, 0, 2.75, { h: 1.8, pot: 'black', seed: 9 });
}

// ================================================================
export function build(ctx) {
  const { kit } = ctx;
  _seed = 12345;
  const G = makeGlows(ctx.env);

  // ---- base ground: lawn everywhere in the lot except the house, pool, pond and court
  kit.zone('out:site');
  const holes = [[-18, 18, -8, 8], [POOL.x0 - .2, POOL.x1 + .2, POOL.z0 - 1.18, POOL.z1 + .2], [3.35, 11.65, 11.35, 18.65], [COURT.x0, COURT.x1, COURT.z0, COURT.z1]];
  for (const [a, b, c, d] of carve([-34, 46, -33.1, 33.2], holes)) ground(kit, 'grass', a, b, c, d, LAWN);
  // paving: north terrace and pool decks, east walk, south skirt
  for (const [a, b, c, d] of carve([-18.4, 18.4, -23, -8], [[POOL.x0 - .1, POOL.x1 + .1, POOL.z0 - 1.18, POOL.z1 + .1]])) ground(kit, 'paver', a, b, c, d, PAVE);
  ground(kit, 'paver', 18, 21, -13.5, 9.6, PAVE);
  ground(kit, 'paver', 7.5, 18.4, 8, 9.6, PAVE);
  ground(kit, 'paver', -19.2, -18, -8, 8.45, PAVE);
  // boundary
  kit.solid(-34.4, -34, -34, 42, 3); kit.solid(46, 46.4, -34, 42, 3); kit.solid(-34, 46, -33.25, -32.95, 3);

  const P = planting(kit);
  kit.zone('out:site'); buildPool(ctx, G);
  buildFire(ctx, G);
  // planters along the house (north glass slides stay clear)
  kit.zone('out:site');
  for (const x of [-17.2, -12.6, -3.9, 3.9, 7.8, 15.6]) {
    kit.box('charcoalDark', 1.5, .42, .5, x, PAVE, -9.75, { r: .02, solid: true });
    for (const dx of [-.5, -.17, .17, .5]) P.add('grass', dx > 0 ? 'leafLight' : 'leaf', x + dx, PAVE + .38, -9.75, .6);
  }
  for (let x = -16; x <= 16; x += 5.33) bollard(kit, G, x, -22.75, PAVE);
  kit.zone('out:site'); buildCourt(ctx, G);
  buildArrival(ctx, G, P);
  buildGarden(ctx, G, P);
  buildSlope(ctx, P);       // also flushes the instanced planting
  buildTerrace(ctx);
  kit.zone('out:site'); G.finish(kit);
}
