// The view: Petronas Twin Towers, the Kuala Lumpur skyline, the park, the hills and the sky.
// Everything here is procedural, lives only in cityScene, and switches time of day by uniforms alone.
import * as THREE from 'three';
import { SUN_DIR } from './modes.js';

const G = -35;                       // city ground level (the house stands on a hill at y = 0)
const TZ = -720, TX = 50;            // tower axes: 100 m apart, so the skybridge between the faces is 58 m
const FH = 4.2;                      // Petronas floor pitch

const rnd = (() => { let s = 1234567; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; })();
const rr = (a, b) => a + (b - a) * rnd();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- noise texture (tileable fbm, 3 independent channels)
function noiseTexture(N = 512) {
  const data = new Uint8Array(N * N * 4);
  for (let ch = 0; ch < 3; ch++) {
    const acc = new Float32Array(N * N);
    for (let o = 0, per = 6, amp = .5; o < 6; o++, per *= 2, amp *= .55) {
      const lat = Float32Array.from({ length: per * per }, rnd);
      for (let y = 0; y < N; y++) { const fy = y / N * per, iy = fy | 0, ty = fy - iy, sy = ty * ty * (3 - 2 * ty), y1 = (iy + 1) % per;
        for (let x = 0; x < N; x++) { const fx = x / N * per, ix = fx | 0, tx = fx - ix, sx = tx * tx * (3 - 2 * tx), x1 = (ix + 1) % per;
          const a = lat[iy * per + ix], b = lat[iy * per + x1], c = lat[y1 * per + ix], d = lat[y1 * per + x1];
          acc[y * N + x] += amp * (a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy); } }
    }
    let lo = 1e9, hi = -1e9; for (const v of acc) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < N * N; i++) data[i * 4 + ch] = (acc[i] - lo) / (hi - lo) * 255;
  }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// ---------------------------------------------------------------- shared uniforms and GLSL
const C = () => ({ value: new THREE.Color() });
const U = {
  uZen: C(), uMid: C(), uHor: C(), uGlow: C(), uSunCol: C(), uAmbUp: C(), uAmbDn: C(), uHaze: { value: .0002 },
  uGlowDir: { value: new THREE.Vector3(-.42, 0, -.91).normalize() }, uSunDir: { value: new THREE.Vector3(...SUN_DIR).normalize() },
  uLightDir: { value: new THREE.Vector3(0, 1, 0) }, uDay: { value: 1 }, uDusk: { value: 0 }, uNight: { value: 0 }, uCity: { value: 0 },
  uTime: { value: 0 }, uNoise: { value: null },
};
const SKY = /* glsl */`
uniform vec3 uZen, uMid, uHor, uGlow, uSunCol, uAmbUp, uAmbDn, uGlowDir, uSunDir, uLightDir;
uniform float uHaze, uDay, uDusk, uNight, uCity, uTime; uniform sampler2D uNoise;
vec3 skyBase(vec3 d){
  float h = max(d.y, 0.);
  vec3 c = mix(uHor, uMid, smoothstep(0., .24, h));
  c = mix(c, uZen, smoothstep(.14, .8, h));
  float az = dot(normalize(d.xz + 1e-5), uGlowDir.xz) * .5 + .5;
  c = mix(c, uGlow, pow(az, 5.) * exp(-h * 7.) * uDusk);
  c += uGlow * pow(az, 2.) * exp(-h * 3.5) * .10 * uDusk;
  float s = max(dot(d, uSunDir), 0.);
  c += uSunCol * (pow(s, 12.) * .07 + pow(s, 120.) * .22) * uDay;
  return c;
}
vec3 haze(vec3 c, vec3 wp, float keep){
  vec3 v = wp - cameraPosition; float dist = length(v); v /= dist;
  float low = mix(1., .45, smoothstep(0., 450., wp.y - (${G}.)));
  float f = 1. - exp(-pow(dist * uHaze * low, 1.25));
  vec3 hc = skyBase(normalize(vec3(v.x, .015, v.z)));
  return mix(c, hc, f * (1. - keep));
}
float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// anti-aliased box pulse: fraction of [a,b] (in a period of 1) covering a pixel of width w
float pint(float x, float a, float b){ return floor(x) * (b - a) + clamp(fract(x), a, b) - a; }
float pulse(float x, float w, float a, float b){ w = max(w, 1e-4); return (pint(x + w * .5, a, b) - pint(x - w * .5, a, b)) / w; }
`;
const OUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;
const shader = (vs, fs, extra = {}, opt = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, ...extra },
  vertexShader: vs, fragmentShader: SKY + fs.replace(/\}\s*$/, OUT + '}'), ...opt });

// ---------------------------------------------------------------- sky dome
function skyDome() {
  const m = new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, vertexShader: `varying vec3 vd;
    void main(){ vd = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }`,
  fragmentShader: SKY + `varying vec3 vd;
  float cl(vec2 p){ return texture2D(uNoise, p * .11).r * .62 + texture2D(uNoise, p * .37 + .31).g * .28 + texture2D(uNoise, p * 1.3 + .7).b * .10; }
  void main(){
    vec3 d = normalize(vd); float h = max(d.y, 0.);
    vec3 c = skyBase(d);
    vec2 p = d.xz / (h + .14);
    float fade = smoothstep(.0, .09, d.y);
    if (uDay > .5) {
      // fair-weather cumulus, lit from the sun side, grey flat bases
      vec2 q = p * .95 + vec2(uTime * .0016, 0.);
      float n = cl(q), dens = smoothstep(.53, .68, n);
      float n2 = cl(q + normalize(uSunDir.xz) * .16);
      float lit = clamp(.62 + (n - n2) * 4.5, 0., 1.);
      vec3 cc = mix(vec3(.46, .54, .68), vec3(1.22, 1.17, 1.10), lit);
      cc = mix(cc, vec3(.55, .63, .76), smoothstep(.68, .9, n) * .45);
      cc = mix(uHor * 1.08, cc, smoothstep(.02, .3, h));
      c = mix(c, cc, dens * fade * .95);
      float ci = texture2D(uNoise, vec2(p.x * .05 + p.y * .02, p.y * .22)).g;           // high cirrus
      c += vec3(.085) * smoothstep(.55, .85, ci) * smoothstep(.1, .35, h);
      float s = dot(d, uSunDir);
      c += uSunCol * smoothstep(.99985, .99993, s) * 18. * (1. - dens * .85);
    } else {
      float az = dot(normalize(d.xz + 1e-5), uGlowDir.xz) * .5 + .5;
      vec2 r = vec2(dot(p, vec2(.95, -.31)), dot(p, vec2(.31, .95)));
      float n = texture2D(uNoise, r * vec2(.045, .17) + vec2(uTime * .0003, .2)).r * .7 + texture2D(uNoise, r * vec2(.17, .55)).g * .3;
      float n2 = texture2D(uNoise, p * .09 + .55).b * .65 + texture2D(uNoise, p * .34).r * .35;
      if (uDusk > .5) {
        float streak = smoothstep(.52, .74, n) * fade;
        float low = exp(-h * 4.);
        vec3 pink = mix(vec3(.36, .17, .30), vec3(1.35, .48, .22), pow(az, 3.));
        vec3 cc = mix(vec3(.075, .09, .2), pink, clamp(low * 1.25, 0., 1.));
        c = mix(c, cc, streak * (.55 + .4 * low));
        float puff = smoothstep(.58, .8, n2) * smoothstep(.06, .25, h);
        c = mix(c, mix(vec3(.028, .045, .12), vec3(.30, .13, .22), pow(az, 2.) * exp(-h * 2.5)), puff * .6);
        c += vec3(.9, .32, .16) * smoothstep(.56, .66, n) * smoothstep(.78, .66, n) * pow(az, 4.) * exp(-h * 5.) * fade * .7;
      } else {
        float city = exp(-h * 5.5);
        c += vec3(.075, .036, .014) * city + vec3(.022, .013, .012) * exp(-h * 1.8);
        float puff = smoothstep(.50, .78, n2 * .7 + n * .3) * fade;
        c = mix(c, vec3(.016, .019, .032) + vec3(.07, .036, .022) * exp(-h * 3.), puff * .8);
        vec3 cell = floor(d * 420.); float st = hash21(cell.xy + cell.z * 17.13);
        c += vec3(.5, .55, .7) * step(.9988, st) * smoothstep(.25, .6, h) * (1. - puff) * .35;
      }
    }
    if (d.y < 0.) c = mix(c, c * .75, smoothstep(0., -.3, d.y));
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb += (hash21(gl_FragCoord.xy) - .5) / 255.;
  }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), m);
  mesh.frustumCulled = false; mesh.renderOrder = 100; mesh.name = 'sky'; return mesh;
}

// ---------------------------------------------------------------- a small geometry accumulator for the landmarks
class Geo {
  constructor() { this.p = []; this.n = []; this.a = []; }
  v(p, n, kind, u, seed) { this.p.push(...p); this.n.push(...n); this.a.push(kind, u, seed); }
  // quad a-b (bottom) c-d (top): a,b,c,d anticlockwise seen from outside
  quad(a, b, c, d, na, nb, nc, nd, kind, ua, ub, seed = 0) {
    this.v(a, na, kind, ua, seed); this.v(b, nb, kind, ub, seed); this.v(c, nc, kind, ub, seed);
    this.v(a, na, kind, ua, seed); this.v(c, nc, kind, ub, seed); this.v(d, nd, kind, ua, seed);
  }
  flat(a, b, c, d, kind, ua = 0, ub = 1, seed = 0) {
    const e = new THREE.Vector3().fromArray(c).sub(new THREE.Vector3().fromArray(a));
    const f = new THREE.Vector3().fromArray(d).sub(new THREE.Vector3().fromArray(b));
    const n = e.cross(f).normalize().toArray();
    this.quad(a, b, c, d, n, n, n, n, kind, ua, ub, seed);
  }
  three(geo, kind, matrix, seed = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (matrix) g.applyMatrix4(matrix);
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) this.v([P.getX(i), P.getY(i), P.getZ(i)], [N.getX(i), N.getY(i), N.getZ(i)], kind, 0, seed);
  }
  beam(a, b, r0, r1, kind, seg = 8) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, L, seg, 1, false);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    this.three(g, kind, new THREE.Matrix4().compose(A.add(B).multiplyScalar(.5), q, new THREE.Vector3(1, 1, 1)));
  }
  ball(x, y, z, r, kind, sy = 1, w = 14, h = 10) { this.three(new THREE.SphereGeometry(r, w, h), kind, new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z)); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(this.a, 3));
    g.computeBoundingSphere(); return g;
  }
}

// Plan outline: Rub el Hizb (two interlocked squares) with 8 semicircular lobes in the notches.
// Unit circumradius. Returns a list of edges {a,b,na,nb,facet}: smooth on the lobes, sharp at corners.
function petronasProfile(arc = 6) {
  const pts = [], ri = Math.cos(Math.PI / 4) / Math.cos(Math.PI / 8), d = .745, rho = .19;
  const tip = [1, 0], notch = [ri * Math.cos(Math.PI / 8), ri * Math.sin(Math.PI / 8)];
  const c = [d * Math.cos(Math.PI / 8), d * Math.sin(Math.PI / 8)];
  // where the lobe circle meets the star edge tip->notch
  const ex = notch[0] - tip[0], ey = notch[1] - tip[1], fx = tip[0] - c[0], fy = tip[1] - c[1];
  const A = ex * ex + ey * ey, B = 2 * (fx * ex + fy * ey), Cc = fx * fx + fy * fy - rho * rho;
  const t = (-B - Math.sqrt(B * B - 4 * A * Cc)) / (2 * A);
  const J = [tip[0] + ex * t, tip[1] + ey * t];
  const a0 = Math.atan2(J[1] - c[1], J[0] - c[0]);
  let half = Math.PI / 8 - a0; while (half < 0) half += Math.PI * 2; while (half > Math.PI * 2) half -= Math.PI * 2;
  const rot = (p, k) => { const s = Math.sin(k * Math.PI / 4), co = Math.cos(k * Math.PI / 4); return [p[0] * co - p[1] * s, p[0] * s + p[1] * co]; };
  const mirror = p => rot([p[0], -p[1]], 1);
  const enorm = (a, b) => { const x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y); return [x / l, y / l]; };
  for (let k = 0; k < 8; k++) {
    const t0 = rot(tip, k), j0 = rot(J, k), j1 = rot(mirror(J), k), t1 = rot(tip, k + 1);
    let n = enorm(t0, j0); pts.push({ a: t0, b: j0, na: n, nb: n, facet: k * 2 });
    const cc = rot(c, k), s0 = a0 + k * Math.PI / 4;
    for (let i = 0; i < arc; i++) {
      const u = s0 + 2 * half * i / arc, v = s0 + 2 * half * (i + 1) / arc;
      const nu = [Math.cos(u), Math.sin(u)], nv = [Math.cos(v), Math.sin(v)];
      pts.push({ a: [cc[0] + rho * nu[0], cc[1] + rho * nu[1]], b: [cc[0] + rho * nv[0], cc[1] + rho * nv[1]], na: nu, nb: nv, facet: k * 2 + 1 });
    }
    n = enorm(j1, t1); pts.push({ a: j1, b: t1, na: n, nb: n, facet: k * 2 + 2 });
  }
  return pts;
}
// Scalloped circle for the annex "bustle" and the crown.
function scallop(lobes, per, depth) {
  const out = [], r = a => 1 - depth + depth * Math.abs(Math.sin(a * lobes / 2));
  const N = lobes * per;
  for (let i = 0; i < N; i++) {
    const u = i / N * Math.PI * 2, v = (i + 1) / N * Math.PI * 2;
    out.push({ a: [Math.cos(u) * r(u), Math.sin(u) * r(u)], b: [Math.cos(v) * r(v), Math.sin(v) * r(v)],
      na: [Math.cos(u), Math.sin(u)], nb: [Math.cos(v), Math.sin(v)], facet: Math.floor(i / per) });
  }
  return out;
}
// Wall between two heights. Plan (x, z) -> world; profile is anticlockwise in (x,z) maths sense, so wind accordingly.
function loft(g, prof, cx, cz, h0, h1, r0, r1, kind) {
  const slope = (r0 - r1) / (h1 - h0);
  let u = 0;
  for (const e of prof) {
    const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) * r0;
    const P = (p, r, h) => [cx + p[0] * r, G + h, cz + p[1] * r];
    const N = n => { const l = Math.hypot(1, slope); return [n[0] / l, slope / l, n[1] / l]; };
    g.quad(P(e.b, r0, h0), P(e.a, r0, h0), P(e.a, r1, h1), P(e.b, r1, h1), N(e.nb), N(e.na), N(e.na), N(e.nb), kind, u + len, u, e.facet);
    u += len;
  }
}
// Horizontal band following the outline: a list of [outset, dy] points (bottom to top).
function ring(g, prof, cx, cz, h, r, pts, kind) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [o0, y0] = pts[i], [o1, y1] = pts[i + 1];
    const dx = o1 - o0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nr = dy / l, ny = -dx / l;
    const P = (p, o, y) => [cx + p[0] * (r + o), G + h + y, cz + p[1] * (r + o)];
    const N = n => [n[0] * nr, ny, n[1] * nr];
    for (const e of prof) g.quad(P(e.b, o0, y0), P(e.a, o0, y0), P(e.a, o1, y1), P(e.b, o1, y1), N(e.nb), N(e.na), N(e.na), N(e.nb), kind, 0, 0, e.facet);
  }
}
// flat terrace ring from radius r0 (outer) in to r1
function cap(g, prof, cx, cz, h, r0, r1, kind) {
  const P = (p, r) => [cx + p[0] * r, G + h, cz + p[1] * r], up = [0, 1, 0];
  for (const e of prof) g.quad(P(e.a, r0), P(e.a, r1), P(e.b, r1), P(e.b, r0), up, up, up, up, kind, 0, 0, e.facet);
}

// kinds: 0 ribbon wall, 1 steel sunshade, 2 solid steel, 3 skybridge wall, 4 podium wall,
//        6 concrete, 7 lit pod glazing, 8 red/white mast, 9 crystal glass, 10 podium roof
function petronas(g) {
  const prof = petronasProfile(5);
  const tiers = [[0, 240, 23, 23], [240, 300, 20.8, 20.6], [300, 340, 18.2, 17.4], [340, 358, 15.2, 14.2], [358, 375, 12, 10.6]];
  const shade = [[0, -.75], [.95, -.2], [.95, .2], [0, .55]];
  for (const sgn of [-1, 1]) {
    const cx = sgn * TX, cz = TZ;
    tiers.forEach(([h0, h1, r0, r1], i) => {
      loft(g, prof, cx, cz, h0, h1, r0, r1, 0);
      for (let h = Math.ceil((h0 + 2) / FH) * FH; h < h1 - 2; h += FH) ring(g, prof, cx, cz, h, r0 + (r1 - r0) * (h - h0) / (h1 - h0), shade, 1);
      // setback: a deep cornice, a low parapet and pointed finials at the eight points
      ring(g, prof, cx, cz, h1, r1, [[0, -2.2], [1.5, -1], [1.5, .6], [.3, 1.2], [.3, 3.2], [-.2, 3.2]], 2);
      const inner = tiers[i + 1] ? tiers[i + 1][2] : 8.6;
      cap(g, prof, cx, cz, h1 + .1, r1, Math.min(inner - .6, r1), 2);
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4, x = cx + Math.cos(a) * (r1 + .2), z = cz + Math.sin(a) * (r1 + .2);
        g.beam([x, G + h1, z], [x, G + h1 + 9 - i * .6, z], .75, .08, 2, 5);
      }
    });
    // slender vertical fins on the star points
    for (const [h0, h1, r0, r1] of tiers) for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
      g.beam([cx + c * (r0 + .35), G + h0, cz + s * (r0 + .35)], [cx + c * (r1 + .35), G + h1, cz + s * (r1 + .35)], .42, .42, 2, 4);
    }
    // crown: stacked, ribbed, bullet-shaped drums
    const crown = scallop(16, 4, .10);
    const stages = [[375, 383, 8.8, 8.0], [383, 390, 7.3, 6.2], [390, 396, 5.5, 4.3], [396, 401, 3.8, 2.5]];
    for (const [h0, h1, r0, r1] of stages) {
      loft(g, crown, cx, cz, h0, h1, r0, r1, 0);
      for (let h = h0; h <= h1; h += 1.9) ring(g, crown, cx, cz, h, r0 + (r1 - r0) * (h - h0) / (h1 - h0), [[0, -.4], [.5, 0], [0, .35]], 1);
      ring(g, crown, cx, cz, h1, r1, [[0, -.4], [.9, .2], [0, .9]], 2);
      for (let k = 0; k < 16; k += 2) { const a = k / 16 * Math.PI * 2; g.beam([cx + Math.cos(a) * (r0 + .2), G + h0, cz + Math.sin(a) * (r0 + .2)], [cx + Math.cos(a) * (r1 + .2), G + h1 + 1.6, cz + Math.sin(a) * (r1 + .2)], .32, .14, 2, 4); }
    }
    // pinnacle: mast, stacked rings, ring ball, finial
    g.beam([cx, G + 400, cz], [cx, G + 424, cz], 1.7, 1.05, 2, 10);
    g.beam([cx, G + 424, cz], [cx, G + 445, cz], .9, .5, 2, 8);
    g.beam([cx, G + 445, cz], [cx, G + 452, cz], .4, .12, 2, 6);
    for (let i = 0; i < 6; i++) ring(g, scallop(8, 2, .02), cx, cz, 403 + i * 2.1, 2.5 - i * .2, [[-.8, -.3], [0, 0], [-.8, .3]], 2);
    for (let i = -3; i <= 3; i++) ring(g, scallop(10, 2, .02), cx, cz, 421 + i * .9, Math.sqrt(12.5 - i * i) , [[-1, -.22], [0, 0], [-1, .22]], 2);
    g.ball(cx, G + 421, cz, 1.9, 2);
    g.ball(cx, G + 445, cz, 1.05, 2, 1.1, 10, 8);

    // annex "bustle" on the outer, rear side
    const bx = cx + sgn * 22, bz = cz - 14, sc = scallop(12, 5, .09);
    for (const [h0, h1, r] of [[0, 168, 11.5], [168, 180, 9.6], [180, 188, 7]]) {
      loft(g, sc, bx, bz, h0, h1, r, r, 0);
      for (let h = Math.ceil((h0 + 2) / FH) * FH; h < h1 - 1; h += FH) ring(g, sc, bx, bz, h, r, [[0, -.6], [.6, -.1], [.6, .15], [0, .45]], 1);
      ring(g, sc, bx, bz, h1, r, [[0, -1.2], [.9, -.4], [.9, .6], [0, 1.1]], 2);
      cap(g, sc, bx, bz, h1 + .5, r, 0, 2);
    }
    g.beam([bx, G + 188, bz], [bx, G + 201, bz], .7, .1, 2, 6);
  }

  // ---- double-deck skybridge (levels 41-42) and its two-hinged arch
  const x0 = -TX + 19, x1 = TX - 19, y = G + 170, z0 = TZ - 3.2, z1 = TZ + 3.2;
  g.flat([x0, y, z1], [x1, y, z1], [x1, y + 9, z1], [x0, y + 9, z1], 3, x0, x1);
  g.flat([x1, y, z0], [x0, y, z0], [x0, y + 9, z0], [x1, y + 9, z0], 3, x1, x0);
  g.flat([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], 2);
  g.flat([x0, y + 9, z1], [x1, y + 9, z1], [x1, y + 9, z0], [x0, y + 9, z0], 2);
  const box = (cx, cy, cz, w, h, d, k) => g.three(new THREE.BoxGeometry(w, h, d), k, new THREE.Matrix4().makeTranslation(cx, cy, cz));
  for (const [dy, t] of [[-.2, 1.1], [4.5, .8], [9.1, .9]]) { box(0, y + dy, z1 + .2, x1 - x0, t, .7, 1); box(0, y + dy, z0 - .2, x1 - x0, t, .7, 1); }
  for (const sx of [x0 + 3, x1 - 3, -12, 12]) box(sx, y + 4.5, TZ, 2.2, 9.6, 7.4, 2);      // towers-end vestibules and frames
  for (const s of [-1, 1]) {
    const foot = [s * (TX - 21.6), G + 122, TZ], head = [s * 1.6, G + 166.5, TZ];
    g.beam(foot, head, 1.35, 1.1, 2, 10);
    g.ball(foot[0], foot[1], foot[2], 1.9, 2);
    g.beam([s * (TX - 18), G + 122, TZ], foot, 1.2, 1.2, 2, 8);
  }
  g.ball(0, G + 167, TZ, 2.3, 2, .7);
  box(0, y - 1.6, TZ, 9, 1.8, 6.6, 2);

  // ---- Suria KLCC: curved, banded mall wrapped round the feet of the towers
  const arc = (r, h, a0, a1, cz) => {
    const n = 40; let u = 0;
    for (let i = 0; i < n; i++) {
      const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n;
      const P = (a, y) => [Math.sin(a) * r * 1.5, G + y, cz + Math.cos(a) * r];
      const N = a => { const x = Math.sin(a) / 1.5, z = Math.cos(a), l = Math.hypot(x, z); return [x / l, 0, z / l]; };
      const len = (q - p) * r * 1.25;
      g.quad(P(p, 0), P(q, 0), P(q, h), P(p, h), N(p), N(q), N(q), N(p), 4, u, u + len); u += len;
      const Q = (a, y) => [Math.sin(a) * r * 1.5 * .15, G + y, cz + Math.cos(a) * r * .15];
      g.quad(P(p, h), P(q, h), Q(q, h), Q(p, h), [0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0], 10, 0, 0);
      for (let y = 6; y <= h; y += 6) {
        const R = (a, yy, o) => [Math.sin(a) * (r + o) * 1.5, G + yy, cz + Math.cos(a) * (r + o)];
        g.quad(R(p, y - .7, .1), R(q, y - .7, .1), R(q, y, 1.4), R(p, y, 1.4), N(p), N(q), N(q), N(p), 1, 0, 0);
      }
    }
  };
  arc(62, 30, -1.75, 1.75, TZ - 8);
  arc(46, 38, -1.2, 1.2, TZ - 8);
  // glazed entrance drum with a low dome between the towers
  loft(g, scallop(16, 2, .03), 0, TZ + 46, 0, 34, 15, 15, 4);
  cap(g, scallop(16, 2, .03), 0, TZ + 46, 34, 16, 10, 2);
  g.ball(0, G + 34, TZ + 46, 10, 7, .45, 24, 10);
}

// KL Tower: fluted concrete shaft, bulbous jewelled head, red and white antenna, on its forested hill.
const KLT = [-800, -930], HILL = 42;
function klTower(g) {
  const [x, z] = KLT, at = (y) => G + HILL - 6 + y;
  const lathe = (pts, kind, seg = 24) => g.three(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, at(y))), seg), kind, new THREE.Matrix4().makeTranslation(x, 0, z));
  lathe([[17, 0], [11, 14], [8.5, 70], [7.6, 224]], 6, 16);
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.beam([x + Math.cos(a) * 12, at(4), z + Math.sin(a) * 12], [x + Math.cos(a) * 8, at(224), z + Math.sin(a) * 8], 1.1, .8, 6, 4); }
  lathe([[7.6, 222], [12, 232], [22, 246], [25, 252]], 6);
  lathe([[25, 252], [27.5, 262], [25.5, 272]], 7);
  lathe([[25.5, 272], [27, 274], [23, 278]], 2);
  lathe([[23, 278], [20, 287]], 7);
  lathe([[20, 287], [21.5, 289], [15, 294], [8, 300], [5, 306], [8, 310], [7, 314], [3.4, 320]], 2);
  g.beam([x, at(320), z], [x, at(372), z], 3.4, 2.4, 8, 8);
  g.beam([x, at(372), z], [x, at(402), z], 1.9, 1.3, 8, 6);
  g.beam([x, at(402), z], [x, at(421), z], .8, .3, 8, 5);
  for (const h of [340, 372, 402]) g.ball(x, at(h), z, 4 - (h - 340) / 30, 2, .35, 10, 6);
  return G + HILL - 6 + 421;
}

// Merdeka 118: a faceted crystal of tilted glass triangles and a long needle.
const MDK = [-2150, 420];
function merdeka(g) {
  const [x, z] = MDK;
  const levels = [[0, 46, 0], [120, 40, .22], [260, 37, -.05], [390, 31, .2], [470, 24, 0], [518, 15, .25]];
  const pts = levels.map(([h, r, tw], i) => Array.from({ length: 8 }, (_, k) => {
    const a = k * Math.PI / 4 + tw + .2, rr_ = r * (k % 2 ? .82 : 1.06), hh = h + (i && i < 5 ? (k % 2 ? 22 : -22) : i === 5 ? (k < 4 ? 14 : -12) : 0);
    return [x + Math.cos(a) * rr_, G + hh, z + Math.sin(a) * rr_];
  }));
  for (let i = 0; i < levels.length - 1; i++) for (let k = 0; k < 8; k++) {
    const a = pts[i][k], b = pts[i][(k + 1) % 8], c = pts[i + 1][(k + 1) % 8], d = pts[i + 1][k];
    const tri = (p, q, r, s) => g.flat(p, q, r, r, 9, 0, 30, s);
    tri(b, a, d, k + i * 8); tri(b, d, c, k + i * 8 + 3);
  }
  const top = [x, G + 545, z];
  for (let k = 0; k < 8; k++) g.flat(pts[5][(k + 1) % 8], pts[5][k], top, top, 9, 0, 20, k + 40);
  g.beam([x, G + 530, z], [x, G + 600, z], 4.5, 1.8, 2, 8);
  g.beam([x, G + 600, z], [x, G + 679, z], 1.8, .35, 2, 6);
}

const landmarkMaterial = () => shader(`
  attribute vec3 aT; varying vec3 wp, wn; varying float vKind, vU, vSeed;
  void main(){ vec4 p = modelMatrix * vec4(position, 1.); wp = p.xyz; wn = normal; vKind = aT.x; vU = aT.y; vSeed = aT.z;
    gl_Position = projectionMatrix * viewMatrix * p; }`,
`varying vec3 wp, wn; varying float vKind, vU, vSeed;
  vec3 env(vec3 r){ vec3 c = skyBase(normalize(vec3(r.x, max(r.y, .0), r.z)));
    c = mix(c, c * .5 + uAmbDn * .25, smoothstep(.04, -.3, r.y));                                  // city below
    return c + vec3(.28, .28, .27) * smoothstep(.45, .75, texture2D(uNoise, vec2(atan(r.x, r.z) * .48, r.y * .9)).r) * smoothstep(-.05, .25, r.y) * uDay; }
  void main(){
    float k = floor(vKind + .5), h = wp.y - (${G}.);
    vec3 n = normalize(wn), v = normalize(cameraPosition - wp);
    if (dot(n, v) < -.25) n = -n;
    float nv = clamp(dot(n, v), 0., 1.), sun = max(dot(n, uLightDir), 0.), fr = .04 + .96 * pow(1. - nv, 5.);
    vec3 r = reflect(-v, n);
    vec3 amb = mix(uAmbDn, uAmbUp, n.y * .5 + .5), c, em = vec3(0.);
    float spec = pow(max(dot(r, uLightDir), 0.), 28.);
    bool towers = abs(wp.z - (${TZ}.)) < 120. && abs(wp.x) < 110. && k < 3.5;

    // floor and bay structure
    float fh = k == 3. ? 4.5 : k == 4. ? 6. : ${FH};
    float yc = k == 3. ? (h - 170.) / fh : h / fh, wy = fwidth(yc);
    float xc = vU / (k == 4. ? 4.5 : 2.3), wx = fwidth(xc);
    float glassy = pulse(yc, wy, .2, .72);                       // horizontal glass ribbon
    float mull = pulse(xc, wx, .09, 1.);                          // thin steel mullions

    // stainless steel
    vec3 F0 = vec3(.60, .62, .64);
    float brushed = .92 + .16 * hash21(vec2(vSeed, floor(h / ${FH} + .5)));
    vec3 steel = F0 * (amb * .42 + uSunCol * sun * .62) + F0 * env(r) * .58 + uSunCol * spec * 1.5;
    steel *= brushed * (.88 + .12 * mod(vSeed, 2.));
    // blue-green glass
    float cell = hash21(floor(vec2(xc, yc)) + vSeed * 7.31 + floor(wp.x * .02));
    vec3 glass = vec3(.014, .040, .046) * (amb * 2.6 + uSunCol * sun * .7) + env(r) * (fr * .75 + .14) * vec3(.62, .92, .96);
    glass *= .85 + .3 * cell * (1. - smoothstep(.5, 1.4, wx));
    glass += uSunCol * pow(max(dot(r, uLightDir), 0.), 220.) * 2.;

    // architectural floodlighting (dusk and night)
    float wash = 0.;
    wash += step(240., h) * exp(-max(h - 240., 0.) / 16.) + step(300., h) * exp(-max(h - 300., 0.) / 13.);
    wash += step(340., h) * exp(-max(h - 340., 0.) / 8.) + step(358., h) * exp(-max(h - 358., 0.) / 8.);
    wash += step(375., h) * .55 + .5 * exp(-max(h - 34., 0.) / 40.);
    float flood = .46 + .34 * smoothstep(120., 380., h) + wash * .50;
    float face = .16 + .84 * pow(nv, 1.6);                          // gives the points and lobes their relief
    float fac = .66 + .50 * mod(vSeed, 2.) + .14 * hash21(vec2(vSeed, 3.));
    vec3 white = vec3(.88, .95, 1.06);
    float lit = uCity * flood * face * fac * 1.42;

    float row = hash21(vec2(floor(yc), vSeed * .37 + floor(wp.x * .03)));
    float on = mix(step(.42, cell * .55 + row * .45), .58, smoothstep(.55, 1.3, wx));
    vec3 office = vec3(1., .74, .43) * (.10 + .62 * on) * (.75 + .5 * row);

    if (k == 0.) {
      float gl = glassy * mull;
      c = mix(steel, glass, gl);
      vec3 st = white * lit * .80 * (.66 + .66 * smoothstep(.72, 1., fract(yc)));
      vec3 gw = white * lit * .11 + office * (.14 + .30 * face);
      em = mix(st, gw * uCity, gl);
    } else if (k == 1.) {
      c = steel * (n.y > .3 ? 1.12 : n.y < -.3 ? .72 : 1.);
      em = white * lit * (n.y < -.2 ? 1.75 : n.y > .3 ? .72 : 1.32);
    } else if (k == 2.) {
      c = steel;
      em = white * lit * (h > 374. ? 1.45 : 1.12) * (towers ? 1. : 0.);
      if (!towers) em = white * uCity * .18;
    } else if (k == 3.) {
      float gl = max(pulse(yc, wy, .16, .84), 0.) * mull;
      c = mix(steel, glass, gl);
      em = mix(white * lit * .95, vec3(1., .86, .62) * (.55 + 1.0 * on) * uCity, gl);
    } else if (k == 4.) {
      float gl = pulse(yc, wy, .12, .8) * mull;
      vec3 stone = vec3(.55, .53, .50) * (amb * .7 + uSunCol * sun * .6) + env(r) * .12;
      c = mix(stone, glass, gl);
      em = mix(vec3(.9, .74, .5) * .34, vec3(1., .72, .38) * (.45 + .9 * on), gl) * uCity;
    } else if (k == 6.) {
      c = vec3(.50, .47, .43) * (amb * .7 + uSunCol * sun * .7);
      em = mix(vec3(.55, .75, 1.), vec3(1., .8, .55), smoothstep(200., 250., h)) * uCity * .42 * face;
    } else if (k == 7.) {
      float gl = pulse(vSeed + (wp.x + wp.z) / 3.2, fwidth((wp.x + wp.z) / 3.2), .12, 1.);
      c = mix(vec3(.4, .38, .34) * (amb + uSunCol * sun * .6), glass, gl * .8) + env(r) * .1;
      em = mix(vec3(.3, .55, 1.) * .5, vec3(1., .84, .55) * 1.5, pulse(h / 5.2, fwidth(h / 5.2), .2, .7)) * uCity * gl;
    } else if (k == 8.) {
      vec3 paint = mod(floor(h / 17.), 2.) < 1. ? vec3(.55, .03, .02) : vec3(.75);
      c = paint * (amb * .8 + uSunCol * sun * .8);
      em = paint * uCity * .8;
    } else if (k == 9.) {
      float diag = pulse((wp.y + wp.x * .7 + wp.z * .7) / 14., fwidth((wp.y + wp.x * .7 + wp.z * .7) / 14.), .0, .07);
      float tone = .7 + .6 * hash21(vec2(vSeed, 9.));
      c = (vec3(.02, .05, .08) * (amb * 2. + uSunCol * sun) + env(r) * (.30 + fr * .6) * vec3(.75, .9, 1.)) * tone + diag * .1 * (amb + uSunCol * sun);
      float win = step(.72, hash21(floor(vec2((wp.x + wp.z) / 9., wp.y / 8.))));
      em = (vec3(1., .82, .55) * mix(win, .28, smoothstep(.4, 1., fwidth(wp.y / 8.))) * .55 + vec3(.55, .75, 1.) * diag * .9) * uCity;
    } else {                                                         // mall roofs
      vec3 roof = vec3(.30, .31, .32);
      c = roof * (amb + uSunCol * sun * .7);
      float sk = pulse(wp.x / 11., fwidth(wp.x / 11.), .4, .6) * pulse(wp.z / 9., fwidth(wp.z / 9.), .2, .8);
      em = vec3(1., .75, .45) * (sk * 1.1 + .05) * uCity;
    }
    // at dusk the steel still picks up a little sky; at night the floodlight is all there is
    c *= mix(1., .55, uDusk * step(k, 3.5));
    c += em;
    gl_FragColor = vec4(haze(c, wp, min(dot(em, vec3(.3)) * .55, .6)), 1.);
  }`);

// ---------------------------------------------------------------- generic buildings (instanced)
// A box of unit size standing on y=0. Faces are flat so the shader can lay windows on them.
const boxGeo = () => { const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(); g.translate(0, .5, 0);
  // drop the bottom face (faces are ordered +x -x +y -y +z -z, 6 vertices each)
  const keep = a => { const s = a.itemSize, o = []; for (let i = 0; i < a.count; i++) if (i < 18 || i >= 24) for (let j = 0; j < s; j++) o.push(a.array[i * s + j]); return new THREE.Float32BufferAttribute(o, s); };
  const r = new THREE.BufferGeometry(); r.setAttribute('position', keep(g.attributes.position)); r.setAttribute('normal', keep(g.attributes.normal)); return r; };
const prismGeo = sides => { const g = new THREE.CylinderGeometry(.54, .54, 1, sides, 1, false, Math.PI / sides).toNonIndexed(); g.translate(0, .5, 0); g.computeVertexNormals(); g.deleteAttribute('uv'); return g; };
function houseGeo() {
  const P = [], N = [];
  const tri = (a, b, c) => { const n = new THREE.Vector3(...c).sub(new THREE.Vector3(...b)).cross(new THREE.Vector3(...a).sub(new THREE.Vector3(...b))).normalize();
    for (const v of [a, b, c]) { P.push(...v); N.push(n.x, n.y, n.z); } };
  const q = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  const A = [-.5, 0, .5], B = [.5, 0, .5], Cc = [.5, 0, -.5], D = [-.5, 0, -.5], h = .68;
  const E = [-.5, h, .5], F = [.5, h, .5], Gg = [.5, h, -.5], H = [-.5, h, -.5], R = [-.3, 1, 0], S = [.3, 1, 0];
  q(A, B, F, E); q(B, Cc, Gg, F); q(Cc, D, H, Gg); q(D, A, E, H);
  q(E, F, S, R); q(Gg, H, R, S); tri(F, Gg, S); tri(H, E, R);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}

const buildingMaterial = () => shader(`
  attribute vec4 aB;                       // seed, style, lit fraction, tone
  varying vec3 wp, wn, vDim; varying vec2 vUv2; varying vec4 vB; varying float vUp;
  void main(){
    mat4 m = modelMatrix * instanceMatrix;
    vec3 s = vec3(length(m[0].xyz), length(m[1].xyz), length(m[2].xyz));
    vec4 p = m * vec4(position, 1.); wp = p.xyz;
    wn = normalize(mat3(m) * (normal / s));
    vec3 ln = normalize(normal / s), lp = position * s;
    vec2 t = normalize(vec2(ln.z, -ln.x) + 1e-6);
    vUv2 = vec2(dot(lp.xz, t), lp.y); vDim = s; vB = aB; vUp = normal.y;
    gl_Position = projectionMatrix * viewMatrix * p; }`,
`varying vec3 wp, wn, vDim; varying vec2 vUv2; varying vec4 vB; varying float vUp;
  void main(){
    vec3 n = normalize(wn), v = normalize(cameraPosition - wp);
    float seed = vB.x, style = floor(vB.y + .5), litF = vB.z, tone = vB.w;
    vec3 amb = mix(uAmbDn, uAmbUp, n.y * .5 + .5);
    float sun = max(dot(n, uLightDir), 0.);
    float h1 = fract(seed * 17.31), h2 = fract(seed * 73.7), h3 = fract(seed * 191.3);
    vec3 wall = mix(vec3(.24, .23, .22), vec3(.62, .59, .53), h1);
    wall = mix(wall, vec3(.45, .50, .55), step(.75, h2));
    wall = mix(wall, vec3(.62, .46, .36), step(.9, h3));
    vec3 tint = mix(vec3(.45, .70, .85), vec3(.55, .80, .72), h1);
    tint = mix(tint, vec3(.80, .72, .60), step(.82, h2)); tint = mix(tint, vec3(.55, .62, .70), step(.6, h3));
    vec3 c, em = vec3(0.);
    if (vUp > .25) {
      if (style > 2.5) {                                     // pitched roofs: clay tile, slate, metal
        wall = mix(vec3(.30, .085, .042), vec3(.40, .17, .09), h1);
        wall = mix(wall, vec3(.15, .17, .19), step(.55, h2)); wall = mix(wall, vec3(.34, .36, .35), step(.85, h3));
      } else wall = mix(vec3(.24), vec3(.46, .45, .42), h2) * (.85 + .3 * texture2D(uNoise, wp.xz * .013).r);
      c = wall * (amb + uSunCol * sun * .62);
    } else {
      vec2 cs = style == 0. ? vec2(2.4 + h1, 3.8) : style == 1. ? vec2(3.6 + h1 * 2., 3.4) : style == 2. ? vec2(6. + h2 * 3., 3.2) : vec2(3., 3.1);
      vec2 g = vUv2 / cs + vec2(h3, 0.), w = fwidth(g);
      vec4 wd = style == 0. ? vec4(.06, .97, .18, .96) : style == 1. ? vec4(.2, .8, .28, .78) : style == 2. ? vec4(.05, .95, .34, .88) : vec4(.3, .7, .3, .72);
      float win = pulse(g.x, w.x, wd.x, wd.y) * pulse(g.y, w.y, wd.z, wd.w);
      if (vDim.y - vUv2.y < 2.2 && style < 2.5) win = 0.;                                   // parapet
      vec3 r = reflect(-v, n);
      vec3 sky = skyBase(normalize(vec3(r.x, abs(r.y) * .8 + .03, r.z)));
      sky = mix(sky, uAmbDn * .6 + uHor * .25, smoothstep(.1, -.1, r.y));
      float fr = .05 + .95 * pow(1. - clamp(dot(n, v), 0., 1.), 5.);
      vec2 id = floor(g);
      float cell = hash21(id + seed * 41.), row = hash21(vec2(id.y, seed * 13.));
      float far = smoothstep(.35, 1.1, max(w.x, w.y));
      vec3 glass = sky * (fr + (style == 0. ? .30 : .16)) * tint * (.88 + .24 * cell * (1. - far)) + vec3(.01, .016, .022);
      vec3 skin = wall * (amb + uSunCol * sun * .62) * (style == 0. ? .55 : style > 2.5 ? .72 : .95);
      skin *= .9 + .1 * pulse(vUv2.x / 9. + h1, fwidth(vUv2.x / 9.), .0, .55);                // vertical bays
      c = mix(skin, glass, win);
      // lit rooms: individual windows, with some floors fully dark or fully on
      float p = clamp(litF * (.35 + 1.5 * row), 0., 1.);
      float on = step(cell, p);
      float temp = hash21(id * 1.7 + seed);
      vec3 lc = mix(vec3(1., .62, .28), vec3(1., .86, .62), temp);
      lc = mix(lc, vec3(.62, .80, 1.), step(.72, h2) * .9 + step(.92, temp) * .4);
      float power = .35 + 1.25 * hash21(id + 7.7);
      vec3 near = lc * on * power;
      vec3 avg = mix(vec3(1., .72, .42), vec3(.68, .82, 1.), step(.72, h2)) * p * .95;
      em = mix(near, avg, far) * win * uCity;
      // street glow and the odd lit crown
      em += vec3(1., .55, .22) * exp(-(wp.y - (${G}.)) / 11.) * .09 * uCity;
      if (style < 2.5 && h3 > .80 && vDim.y > 90.) {
        vec3 cc = h1 < .33 ? vec3(.3, .6, 1.) : h1 < .66 ? vec3(1., .75, .45) : vec3(.95, .97, 1.);
        em += cc * smoothstep(4.5, 3.5, vDim.y - vUv2.y) * 1.5 * uCity;
      }
    }
    c += em;
    gl_FragColor = vec4(haze(c, wp, min(dot(em, vec3(.3)) * .6, .55)), 1.);
  }`);

function instanced(geo, mat, list) {
  const g = geo.clone();
  const m = new THREE.InstancedMesh(g, mat, list.length), a = new Float32Array(list.length * 4), o = new THREE.Object3D();
  list.forEach((b, i) => {
    o.position.set(b.x, b.y ?? G, b.z); o.rotation.set(0, b.ry || 0, 0); o.scale.set(b.w, b.h, b.d); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    a.set([b.seed, b.style, b.lit, b.tone || 0], i * 4);
  });
  g.setAttribute('aB', new THREE.InstancedBufferAttribute(a, 4));
  m.frustumCulled = false; return m;
}

// ---------------------------------------------------------------- city layout
const LAKE = { x: -40, z: -560, rx: 105, rz: 52 };
const inPark = (x, z) => Math.hypot((x + 20) / 250, (z + 530) / 150) < 1;
const inLake = (x, z, m = 0) => Math.hypot((x - LAKE.x) / (LAKE.rx + m), (z - LAKE.z) / (LAKE.rz + m)) < 1;
const ROADS = [
  { w: 26, p: [[-2600, -300], [-900, -350], [-330, -400], [0, -360], [300, -385], [900, -460], [2600, -520]] },
  { w: 22, p: [[-2400, -820], [-700, -700], [-300, -650], [-200, -800], [0, -850], [220, -790], [360, -640], [900, -700], [2400, -1000]] },
  { w: 20, p: [[-330, -400], [-300, -650]] }, { w: 20, p: [[300, -385], [360, -640], [420, -1100], [700, -2600]] },
  { w: 24, p: [[-2500, 420], [-700, 300], [0, 330], [800, 250], [2500, 380]] },
  { w: 18, p: [[-330, -400], [-420, -60], [-330, 300], [-500, 1200], [-600, 2400]] },
  { w: 18, p: [[300, -385], [430, -40], [360, 290], [520, 1400]] },
  { w: 30, p: [[-3200, -1500], [-1300, -1250], [-300, -1150], [700, -1300], [3200, -1700]] },
];
function roadDist(x, z) {
  let best = 1e9;
  for (const r of ROADS) for (let i = 0; i < r.p.length - 1; i++) {
    const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - r.w / 2);
  }
  return best;
}
// Tallest thing allowed at (x,z): keeps the line of sight from the house to the towers clear.
function maxH(x, z) {
  const d = Math.hypot(x, z), ang = Math.abs(Math.atan2(x, -z));
  let m = 1e3;
  if (z < 0 && d < 720 && ang < 25 * Math.PI / 180) m = 24;
  else if (z < 0 && d < 720 && ang < 32 * Math.PI / 180) m = 70;
  if (z < TZ + 40 && z > TZ - 500 && Math.abs(x) < 130) m = Math.min(m, 110);   // calm backdrop behind the towers
  if (Math.abs(x) < 360 && z < -520 && z > -1300) m = Math.min(m, 130);
  if (d < 340) m = Math.min(m, 24 + Math.max(0, d - 220) * .35);                // nothing looms over the hill
  return m;
}
const reserved = (x, z, r) => inPark(x, z) || (Math.abs(x) < 130 + r && Math.abs(z - TZ) < 85 + r)
  || Math.hypot(x - KLT[0], z - KLT[1]) < 170 + r || Math.hypot(x - MDK[0], z - MDK[1]) < 90 + r
  || [[225, -690], [125, -830], [-165, -755]].some(([a, b]) => Math.hypot(x - a, z - b) < 34 + r);

function layout() {
  const tall = [], oct = [], houses = [], lamps = [], taken = [];
  const free = (x, z, r) => !taken.some(t => Math.abs(t[0] - x) < t[2] + r && Math.abs(t[1] - z) < t[2] + r);
  const B = (list, x, z, w, d, h, o = {}) => list.push({ x, z, w, d, h, seed: rnd(), style: 0, lit: .3, ...o });
  function tower(x, z, H, opt = {}) {
    const w = opt.w ?? rr(22, 40), d = opt.d ?? rr(20, 36), ry = rnd() < .65 ? rr(-.12, .12) : rr(-.8, .8);
    const style = opt.style ?? (rnd() < .45 ? 0 : rnd() < .55 ? 1 : 2), lit = opt.lit ?? (style === 0 ? rr(.14, .42) : rr(.14, .34));
    const seed = rnd(), o = { ry, style, lit, seed };
    const list = rnd() < .16 ? oct : tall, top = rnd();
    if (H > 70 && rnd() < .5) B(tall, x, z, w * 1.5, d * 1.4, rr(12, 22), { ry, style: 1, lit: .5, seed: rnd() });
    if (top < .32 && H > 80) {                                       // stepped crown
      B(list, x, z, w, d, H * .82, o); B(list, x, z, w * .74, d * .74, H * .13, { ...o, y: G + H * .82 }); B(list, x, z, w * .46, d * .46, H * .07, { ...o, y: G + H * .95 });
    } else if (top < .55 && H > 80) {                                // twin slabs
      const c = Math.cos(ry), s = Math.sin(ry);
      B(list, x + c * w * .2, z - s * w * .2, w * .62, d, H, o); B(list, x - c * w * .24, z + s * w * .24, w * .5, d * .82, H * .91, { ...o, seed: seed + .001 });
    } else {
      B(list, x, z, w, d, H, o);
      if (H > 40) B(tall, x, z, w * rr(.3, .55), d * rr(.3, .55), rr(4, 9), { ry, style: 1, lit: .05, seed: rnd(), y: G + H });
    }
    if (H > 150) lamps.push([x, G + H + 9, z]);
  }

  // KLCC neighbours (hand placed)
  const fs = { ry: -.12, style: 0, lit: .34, seed: .415 };               // Four Seasons Place, 343 m
  B(tall, 225, -690, 40, 26, 34, { ...fs, style: 1, lit: .7 });
  B(tall, 225, -690, 29, 20, 312, fs); B(tall, 221, -690, 20, 19, 20, { ...fs, y: G + 312 }); B(tall, 217, -690, 11, 17, 11, { ...fs, y: G + 332, lit: .9 });
  lamps.push([217, G + 346, -690]);
  const mx = { ry: .35, style: 0, lit: .3, seed: .77 };                  // Maxis Tower
  B(oct, 125, -830, 40, 40, 196, mx); B(oct, 125, -830, 31, 31, 16, { ...mx, y: G + 196 }); lamps.push([125, G + 220, -830]);
  const m3 = { ry: .1, style: 2, lit: .26, seed: .15 };                  // Menara 3 Petronas
  B(oct, -165, -755, 38, 38, 208, m3); B(oct, -165, -755, 30, 30, 26, { ...m3, y: G + 208 }); B(oct, -165, -755, 18, 18, 14, { ...m3, y: G + 234 });
  lamps.push([-165, G + 252, -755]);
  for (const [x, z, H, w] of [[285, -600, 168, 30], [355, -720, 205, 34], [-300, -760, 188, 30], [-260, -930, 158, 34], [310, -900, 180, 32], [225, -990, 140, 30], [-90, -980, 92, 40], [70, -1010, 105, 36],
    [-390, -600, 176, 28], [-440, -780, 204, 30], [410, -570, 184, 30], [-360, -470, 118, 30], [390, -450, 138, 28]]) { tower(x, z, H, { w, d: w * .82 }); taken.push([x, z, w * .7]); }

  // the high-rise field: clusters thin out with distance, fewer to the south
  const hubs = [[0, -900, 560, 1], [420, -640, 300, .9], [-460, -560, 300, .9], [-950, -420, 420, .7], [900, -900, 500, .6], [-1700, 300, 520, .8], [700, 300, 420, .45], [-600, 700, 500, .4], [150, -1700, 700, .7]];
  let n = 0;
  for (let i = 0; i < 9000 && n < 330; i++) {
    let x, z, w = 0;
    if (rnd() < .78) { const h = hubs[(rnd() * hubs.length) | 0]; x = h[0] + (rnd() + rnd() - 1) * h[2] * 1.3; z = h[1] + (rnd() + rnd() - 1) * h[2]; w = h[3]; }
    else { const a = rnd() * Math.PI * 2, d = rr(360, 2900); x = Math.sin(a) * d; z = -Math.cos(a) * d; w = .35; }
    const d = Math.hypot(x, z);
    if (d < 320 || reserved(x, z, 24) || roadDist(x, z) < 22 || !free(x, z, 27)) continue;
    let H = 30 + Math.pow(rnd(), 2.3) * 150 * w + rnd() * 26;
    if (z > 0) H *= .72;
    H = Math.min(H, maxH(x, z)); if (H < 20) continue;
    tower(x, z, H); taken.push([x, z, 27]); n++;
  }
  // mid-rise blocks, then shophouses and houses with pitched roofs
  for (let i = 0, m = 0; i < 8000 && m < 560; i++) {
    const a = rnd() * Math.PI * 2, d = 390 + Math.pow(rnd(), 1.3) * 2100, x = Math.sin(a) * d, z = -Math.cos(a) * d;
    const w = rr(18, 46), dd = rr(12, 24);
    if (reserved(x, z, w / 2) || roadDist(x, z) < w * .6 || !free(x, z, w * .5)) continue;
    let H = Math.min(rr(12, 42), maxH(x, z)); taken.push([x, z, w * .5]); m++;
    B(tall, x, z, w, dd, H, { ry: rr(-.5, .5), style: rnd() < .5 ? 1 : 2, lit: rr(.07, .3) });
    if (rnd() < .4) B(tall, x, z, w * .25, dd * .4, 3, { y: G + H, style: 1, lit: 0 });
  }
  for (let i = 0, m = 0; i < 16000 && m < 1900; i++) {
    const a = rnd() * Math.PI * 2, d = 215 + Math.pow(rnd(), 1.45) * 2000, x = Math.sin(a) * d, z = -Math.cos(a) * d;
    if (reserved(x, z, 8) || roadDist(x, z) < 9 || !free(x, z, 7)) continue;
    // little terraces of 3-5 houses in a row
    const ry = Math.round(rnd() * 3) * Math.PI / 2 + rr(-.2, .2), w = rr(11, 24), h = rr(6.5, 11);
    for (let k = 0; k < 3; k++) {
      const ox = (rnd() - .5) * 8 + Math.sin(ry) * (k - 1) * 17, oz = (rnd() - .5) * 8 + Math.cos(ry) * (k - 1) * 17;
      if (reserved(x + ox, z + oz, 8) || roadDist(x + ox, z + oz) < 8 || !free(x + ox, z + oz, 6)) continue;
      B(houses, x + ox, z + oz, w, rr(9, 12), h, { ry, style: 3, lit: rr(.08, .4) }); m++;
    }
  }
  // thin far field out to the hills
  for (let i = 0; i < 900; i++) {
    const a = rnd() * Math.PI * 2, d = rr(2500, 6200), x = Math.sin(a) * d, z = -Math.cos(a) * d;
    B(tall, x, z, rr(24, 70), rr(20, 50), rnd() < .13 ? rr(60, 170) : rr(9, 34), { ry: rr(0, 1.5), style: rnd() < .4 ? 0 : 1, lit: rr(.15, .4) });
  }
  return { tall, oct, houses, lamps, taken };
}

// ---------------------------------------------------------------- terrain, water, roads
// Height of the ground: the house's hill, KL Tower's hill, otherwise the flat city.
function ground(x, z) {
  const d = Math.hypot(x - 6, z);
  let y = G;
  if (d < 250) {
    const t = smooth(68, 245, d);
    y = -14.2 + (G + 14.2) * t + (Math.sin(x * .045 + 1.3) * Math.cos(z * .052) * 2.4 + Math.sin((x + z) * .021) * 1.6) * smooth(70, 120, d) * (1 - t);
  }
  const k = Math.hypot(x - KLT[0], z - KLT[1]);
  if (k < 260) y = Math.max(y, G + HILL * smooth(260, 30, k));
  return y;
}
const groundMaterial = () => shader(`varying vec3 wp, wn;
  void main(){ vec4 p = modelMatrix * vec4(position,1.); wp = p.xyz; wn = normal; gl_Position = projectionMatrix * viewMatrix * p; }`,
`varying vec3 wp, wn;
  void main(){
    vec3 n = normalize(wn);
    float a = texture2D(uNoise, wp.xz * .0011).r, b = texture2D(uNoise, wp.xz * .0083 + .4).g, f = texture2D(uNoise, wp.xz * .09).b;
    float d = length(wp.xz);
    vec3 green = mix(vec3(.018, .042, .012), vec3(.065, .105, .028), b) * (.7 + .6 * f);
    vec3 town = mix(vec3(.11, .11, .11), vec3(.27, .24, .20), b) * (.8 + .4 * f);
    float urban = smoothstep(.34, .62, a * .7 + b * .3) * smoothstep(190., 320., d);
    vec3 alb = mix(green, town, urban);
    float park = 1. - smoothstep(.93, 1.04, length((wp.xz - vec2(-20., -530.)) / vec2(250., 150.)));
    alb = mix(alb, mix(vec3(.05, .11, .03), vec3(.10, .17, .045), f), park);
    float path = 1. - smoothstep(.02, .045, abs(length((wp.xz - vec2(-40., -555.)) / vec2(150., 85.)) - 1.));
    alb = mix(alb, vec3(.42, .34, .26), path * park);
    vec3 c = alb * (mix(uAmbDn, uAmbUp, n.y * .5 + .5) + uSunCol * max(dot(n, uLightDir), 0.) * .62);
    // street lamps, shopfronts and yards after dark: one soft dot per cell
    vec2 q = wp.xz / 17., id = floor(q), w2 = fwidth(q);
    float h = hash21(id), far = smoothstep(.25, .8, max(w2.x, w2.y));
    vec2 off = vec2(hash21(id + 3.1), hash21(id + 7.7)) * .6 + .2;
    float dotm = smoothstep(.16, .04, length(fract(q) - off)) * step(.45, h);
    float near = mix(dotm * 2.6, .085, far);
    vec3 lc = mix(vec3(1., .52, .17), vec3(.85, .92, 1.), step(.9, h));
    c += lc * near * uCity * (.12 + urban + park * .35) * smoothstep(150., 260., d);
    c += vec3(.030, .016, .007) * urban * uCity;
    gl_FragColor = vec4(haze(c, wp, 0.), 1.);
  }`);

function terrain() {
  const mat = groundMaterial(), group = [];
  const flat = new THREE.RingGeometry(150, 15000, 96, 6); flat.rotateX(-Math.PI / 2); flat.translate(6, G, 0);
  group.push(new THREE.Mesh(flat, mat));
  const hill = new THREE.RingGeometry(1, 252, 96, 34); hill.rotateX(-Math.PI / 2); hill.translate(6, 0, 0);
  const P = hill.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), d = Math.hypot(x - 6, z); P.setY(i, ground(x, z) + (d > 249 ? -.4 : .05)); }
  hill.computeVertexNormals(); group.push(new THREE.Mesh(hill, mat));
  const k = new THREE.RingGeometry(1, 262, 48, 12); k.rotateX(-Math.PI / 2); k.translate(KLT[0], 0, KLT[1]);
  const Q = k.attributes.position; for (let i = 0; i < Q.count; i++) Q.setY(i, ground(Q.getX(i), Q.getZ(i)) + (Math.hypot(Q.getX(i) - KLT[0], Q.getZ(i) - KLT[1]) > 259 ? -.4 : .05));
  k.computeVertexNormals(); group.push(new THREE.Mesh(k, mat));
  return group;
}

function lake() {
  const s = new THREE.Shape();
  for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2, r = 1 + .1 * Math.sin(a * 3 + 1) + .06 * Math.sin(a * 5);
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * LAKE.rx * r, Math.sin(a) * LAKE.rz * r); }
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.translate(LAKE.x, G + .5, LAKE.z);
  return new THREE.Mesh(g, shader(`varying vec3 wp;
    void main(){ vec4 p = modelMatrix * vec4(position,1.); wp = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
  `varying vec3 wp;
    void main(){
      vec3 v = normalize(wp - cameraPosition);
      vec2 rip = vec2(texture2D(uNoise, wp.xz * .021 + uTime * .006).r, texture2D(uNoise, wp.xz * .027 - uTime * .005).g) - .5;
      vec3 n = normalize(vec3(rip.x * .09, 1., rip.y * .09));
      vec3 r = reflect(v, n); r.y = abs(r.y);
      vec3 c = skyBase(r) * .55 + vec3(.004, .018, .016);
      // the floodlit towers standing in the water
      float tw = exp(-pow((wp.x + rip.x * 26. - cameraPosition.x * .1 - (-41.)) / 9., 2.)) + exp(-pow((wp.x + rip.x * 26. - 34.) / 9., 2.));
      c += vec3(.7, .8, .95) * tw * uCity * .7 * (.5 + rip.y);
      // illuminated fountains
      vec2 f = (wp.xz - vec2(${LAKE.x}., ${LAKE.z + 12}.)) / vec2(34., 9.);
      float ringm = smoothstep(.2, .0, abs(length(f) - 1.)) * step(.3, fract(atan(f.y, f.x) * 5.));
      c += mix(vec3(.55), mix(vec3(.3, .7, 1.), vec3(1., .5, .8), .5 + .5 * sin(uTime * .3)) * 2.2, uCity) * ringm * .8;
      gl_FragColor = vec4(haze(c, wp, 0.), 1.);
    }`));
}

function roads() {
  const P = [], A = [];
  ROADS.forEach((road, ri) => {
    let s = 0;
    for (let i = 0; i < road.p.length - 1; i++) {
      const [ax, az] = road.p[i], [bx, bz] = road.p[i + 1], L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L * road.w / 2, nz = (bx - ax) / L * road.w / 2;
      const steps = Math.ceil(L / 60);
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps;
        const v = (t, side) => { const x = ax + (bx - ax) * t + nx * side * 1.02, z = az + (bz - az) * t + nz * side * 1.02; P.push(x, ground(x, z) + .45 + ri * .02, z); A.push(s + L * t, side, road.w); };
        v(t0, -1); v(t0, 1); v(t1, 1); v(t0, -1); v(t1, 1); v(t1, -1);
      }
      s += L;
    }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(A, 3));
  return new THREE.Mesh(g, shader(`attribute vec3 aR; varying vec3 wp, vR;
    void main(){ vec4 p = modelMatrix * vec4(position,1.); wp = p.xyz; vR = aR; gl_Position = projectionMatrix * viewMatrix * p; }`,
  `varying vec3 wp, vR;
    void main(){
      float s = vR.x, t = vR.y, wt = fwidth(t);
      vec3 c = vec3(.055, .057, .062) * (uAmbUp + uSunCol * max(uLightDir.y, 0.) * .7);
      float median = smoothstep(.10 + wt, .10, abs(t));
      c = mix(c, vec3(.05, .09, .03) * (uAmbUp + uSunCol * .4), median);
      // cars: two lanes each way, random gaps
      float lane = abs(t) < .52 ? 0. : 1., centre = lane < .5 ? .33 : .72, dir = sign(t);
      float x = (s * dir - uTime * (13. - lane * 3.)) / 17. + lane * .37;
      float id = floor(x), has = step(.45, hash21(vec2(id, lane + dir * 3.7)));
      float w = fwidth(x);
      float car = mix(pulse(x, w, .2, .48) * has, .15, smoothstep(.4, 1.2, w));
      float across = smoothstep(.13 + wt, .02, abs(abs(t) - centre));
      vec3 paint = mix(vec3(.55), vec3(.08, .09, .11), step(.5, hash21(vec2(id, 9.)))) * (uAmbUp + uSunCol * .5);
      c = mix(c, paint, car * across * uDay);
      vec3 beam = dir > 0. ? vec3(1., .10, .035) : vec3(1., .88, .66);
      c += beam * car * smoothstep(.2 + wt, .02, abs(abs(t) - centre)) * 3.2 * uCity;
      float lamp = pulse(s / 34., fwidth(s / 34.), .0, .12) * smoothstep(.2, .0, abs(abs(t) - .92));
      c += vec3(1., .55, .18) * (lamp * 3. + .055) * uCity;
      gl_FragColor = vec4(haze(c, wp, car * uCity * .4), 1.);
    }`));
}

// Titiwangsa range: two layered ridges in the north and east, a low one all round.
function hills() {
  const out = [];
  const mat = shader(`attribute float aH; varying vec3 wp; varying float vH;
    void main(){ vec4 p = modelMatrix * vec4(position,1.); wp = p.xyz; vH = aH; gl_Position = projectionMatrix * viewMatrix * p; }`,
  `varying vec3 wp; varying float vH;
    void main(){
      float a = atan(wp.x, -wp.z);
      float n = texture2D(uNoise, vec2(a * 3.1, wp.y * .0016)).r, f = texture2D(uNoise, vec2(a * 17., wp.y * .009)).g;
      vec3 c = mix(vec3(.010, .030, .020), vec3(.04, .075, .035), n) * (.75 + .5 * f) * (uAmbUp * 1.1 + uSunCol * .35 * (.5 + n));
      c += vec3(1., .6, .25) * step(.965, hash21(floor(vec2(a * 900., wp.y / 18.)))) * smoothstep(.35, .0, vH) * uCity * .5;
      float keep = 0.;
      vec3 v = normalize(wp - cameraPosition);
      float d = length(wp.xz);
      float fz = clamp(mix(.62, .84, smoothstep(6500., 11000., d)) + (1. - vH) * .14, 0., .96);
      vec3 hz = skyBase(normalize(vec3(v.x, .02, v.z)));
      gl_FragColor = vec4(mix(c, hz * mix(vec3(.82, .9, 1.), vec3(1.), uDusk), fz), 1.);
    }`, {}, { side: THREE.DoubleSide });
  for (const [R, H, seed] of [[7600, 420, .3], [10800, 800, 2.1]]) {
    const N = 360, P = [], A = [];
    const height = a => {
      const bias = .25 + .75 * smooth(-.2, .9, Math.cos(a - .9));                 // highest to the north-east
      return H * bias * (.55 + .22 * Math.sin(a * 5 + seed * 7) + .14 * Math.sin(a * 13 + seed) + .08 * Math.sin(a * 31 + seed * 3) + .04 * Math.sin(a * 71));
    };
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2, b = (i + 1) / N * Math.PI * 2;
      const v = (t, h, top) => { P.push(Math.sin(t) * R, G + h, -Math.cos(t) * R); A.push(top); };
      v(a, -5, 0); v(b, -5, 0); v(b, height(b), 1); v(a, -5, 0); v(b, height(b), 1); v(a, height(a), 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(A, 1));
    out.push(new THREE.Mesh(g, mat));
  }
  return out;
}

// ---------------------------------------------------------------- vegetation
function clumpGeo(leaves, size) {
  const P = [], N = [], core = new THREE.IcosahedronGeometry(leaves ? .68 : .95, 0), C = core.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < C.count; i++) { v.fromBufferAttribute(C, i); v.multiplyScalar(1 + (leaves ? 0 : .22 * Math.sin(v.x * 7 + v.y * 11 + v.z * 5))); P.push(v.x, v.y * .8, v.z); v.normalize(); N.push(v.x, v.y, v.z); }
  const n = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < leaves; i++) {
    const y = 1 - (i + .5) / leaves * 1.55, a = i * 2.39996 + rr(-.3, .3), q = Math.sqrt(1 - y * y);     // even cover, open below
    n.set(Math.cos(a) * q, y, Math.sin(a) * q).normalize(); t.crossVectors(n, up).normalize(); u.crossVectors(n, t);
    const r = rr(.72, 1.06), roll = rr(0, 6.28), s = size * rr(.7, 1.3);
    for (let k = 0; k < 3; k++) {
      const g = roll + k * 2.094, out = rr(-.1, .2);
      v.copy(n).multiplyScalar(r + out).addScaledVector(t, Math.cos(g) * s).addScaledVector(u, Math.sin(g) * s);
      P.push(v.x, v.y * .8, v.z);
      v.normalize(); N.push(v.x, v.y, v.z);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
function palmGeo() {
  const P = [], N = [];
  const tri = (a, b, c) => { for (const v of [a, b, c]) P.push(...v); const n = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).normalize();
    if (n.y < 0) n.negate(); for (let i = 0; i < 3; i++) N.push(n.x, n.y, n.z); };
  for (let k = 0; k < 9; k++) {
    const a = k / 9 * Math.PI * 2 + rr(-.2, .2), c = Math.cos(a), s = Math.sin(a), pts = [];
    for (let i = 0; i <= 4; i++) { const t = i / 4; pts.push([c * t * 3.6, 9 + Math.sin(t * 2.4) * 1.3 - t * t * 1.4, s * t * 3.6, Math.sin(Math.PI * Math.min(t * .85 + .12, 1)) * .75]); }
    for (let i = 0; i < 4; i++) {
      const [x0, y0, z0, w0] = pts[i], [x1, y1, z1, w1] = pts[i + 1];
      for (const sd of [-1, 1]) { const A = [x0, y0, z0], B = [x1, y1, z1], C_ = [x1 - s * w1 * sd, y1 - .35, z1 + c * w1 * sd], D = [x0 - s * w0 * sd, y0 - .35, z0 + c * w0 * sd]; tri(A, B, C_); tri(A, C_, D); }
    }
  }
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, b = a + Math.PI / 2, r0 = .28, r1 = .18;
    const q = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r];
    tri(q(a, r0, 0), q(b, r0, 0), q(b, r1, 9)); tri(q(a, r0, 0), q(b, r1, 9), q(a, r1, 9)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
const leafMaterial = () => shader(`varying vec3 wp, wn, vc; varying float vh;
  void main(){
    mat4 m = modelMatrix * instanceMatrix; vec4 p = m * vec4(position, 1.); wp = p.xyz;
    vec3 s = vec3(dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, m[2].xyz));
    wn = normalize(mat3(m) * (normal / s)); vh = position.y; vc = instanceColor;
    gl_Position = projectionMatrix * viewMatrix * p; }`,
`varying vec3 wp, wn, vc; varying float vh;
  void main(){
    vec3 an = abs(wn);                                             // project along the facing axis, so leaves never smear
    vec2 q = (an.y > .55 ? wp.xz : an.x > an.z ? wp.zy : wp.xy) * .095;
    vec3 t = texture2D(uNoise, q).rgb, t2 = texture2D(uNoise, q * 3.7 + .3).rgb;
    vec3 n = normalize(wn + (t2 - .5) * 2.6 + (t - .5) * 1.2);
    vec3 v = normalize(cameraPosition - wp);
    vec3 t3 = texture2D(uNoise, q * 1.3 + .6).rgb;
    float leaf = t3.g * .55 + t2.b * .45;
    float ao = mix(.42, 1.1, smoothstep(-.6, .75, vh > 2. ? .7 : vh)) * (.5 + 1. * t2.g) * (.75 + .5 * t.b);
    ao *= .55 + .9 * smoothstep(.25, .75, leaf);
    float sun = max(dot(n, uLightDir), 0.);
    vec3 c = vc * ao * (mix(uAmbDn, uAmbUp, n.y * .5 + .5) * 1.05 + uSunCol * sun * .85);
    c += vc * uSunCol * pow(max(dot(-v, uLightDir), 0.), 3.) * .25;                   // light through leaves
    c += vec3(.05, .09, .10) * pow(max(dot(reflect(-v, n), uLightDir), 0.), 8.) * uDay * .5;
    // park and garden lighting down in the city
    float low = 1. - smoothstep(-31., -22., wp.y);
    c += vec3(1., .62, .25) * low * .05 * uCity * smoothstep(.55, .8, texture2D(uNoise, wp.xz * .031).g);
    gl_FragColor = vec4(haze(c, wp, 0.), 1.);
  }`, {}, { side: THREE.DoubleSide });

function vegetation(taken) {
  const near = [[], []], far = [], palms = [];
  const occupied = (x, z) => taken.some(t => Math.abs(t[0] - x) < t[2] * .8 && Math.abs(t[1] - z) < t[2] * .8);
  const col = () => {
    const c = new THREE.Color(), k = rnd();
    if (k < .5) c.setRGB(rr(.022, .045), rr(.065, .11), rr(.012, .028));
    else if (k < .76) c.setRGB(rr(.05, .085), rr(.12, .17), rr(.015, .032));
    else if (k < .92) c.setRGB(rr(.012, .025), rr(.042, .065), rr(.018, .032));
    else if (k < .985) c.setRGB(rr(.12, .17), rr(.16, .20), rr(.025, .045));
    else c.setRGB(rr(.17, .24), rr(.055, .085), .015);                 // flame of the forest
    return c;
  };
  const push = (list, x, z, r, lift = .45) => list.push({ x, y: ground(x, z) + r * lift, z, sx: r, sy: r * rr(.75, 1.15), sz: r * rr(.85, 1.15), ry: rr(0, 6.3), c: col() });
  const lot = (x, z) => x > -36 && x < 48 && z > -36 && z < 36;
  // dense canopy on the hill, from just below the garden down to the city
  for (let gx = -250; gx <= 262; gx += 8) for (let gz = -250; gz <= 250; gz += 8) {
    const x = gx + rr(-3.5, 3.5), z = gz + rr(-3.5, 3.5), d = Math.hypot(x - 6, z);
    if (d < 62 || d > 245 || lot(x, z)) continue;
    if (d > 150 && z > -40 && rnd() < .45) continue;
    if (z > 0 && d > 110 && rnd() < .3) continue;
    let r = rr(2.3, 5.4) * (rnd() < .07 ? 1.35 : 1);
    if (d < 95) r = Math.min(r, 3.2);
    if (rnd() < .035 && d > 75) palms.push({ x, y: ground(x, z) + 1, z, sx: 1, sy: rr(.9, 1.35), sz: 1, ry: rr(0, 6.3), c: new THREE.Color(.05, .12, .02) });
    else if (d < 138 && z < 40) push(near[(rnd() * 2) | 0], x, z, r);
    else push(far, x, z, r * 1.2);
  }
  // KLCC park
  for (let i = 0, n = 0; i < 6000 && n < 850; i++) {
    const x = rr(-275, 235), z = rr(-685, -375);
    if (!inPark(x, z) || inLake(x, z, 14) || roadDist(x, z) < 6) continue;
    const clear = Math.abs(Math.hypot((x + 40) / 150, (z + 555) / 85) - 1) < .07; if (clear) continue;
    push(far, x, z, rr(3.5, 7.5)); n++;
    if (rnd() < .07) palms.push({ x: x + 6, y: G, z: z + 4, sx: 1.2, sy: rr(1, 1.3), sz: 1.2, ry: rr(0, 6.3), c: new THREE.Color(.06, .13, .025) });
  }
  // KL Tower's forest reserve
  for (let i = 0; i < 420; i++) { const a = rnd() * 6.283, d = 30 + Math.sqrt(rnd()) * 205; push(far, KLT[0] + Math.cos(a) * d, KLT[1] + Math.sin(a) * d, rr(5.5, 10)); }
  // street trees and green pockets across the city
  for (let i = 0, n = 0; i < 9000 && n < 2500; i++) {
    const a = rnd() * 6.283, d = 240 + Math.pow(rnd(), 1.5) * 1500, x = Math.sin(a) * d, z = -Math.cos(a) * d;
    if (inPark(x, z) || roadDist(x, z) < 4 || occupied(x, z)) continue;
    push(far, x, z, rr(4, 8), .4); n++;
    if (rnd() < .5) push(far, x + rr(6, 10), z + rr(-6, 6), rr(3.5, 6), .4), n++;
  }
  const mat = leafMaterial();
  const make = (geo, list) => {
    const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D();
    list.forEach((t, i) => { o.position.set(t.x, t.y, t.z); o.rotation.set(0, t.ry, 0); o.scale.set(t.sx, t.sy, t.sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, t.c); });
    m.frustumCulled = false; return m;
  };
  return [make(clumpGeo(66, .36), near[0]), make(clumpGeo(56, .42), near[1]), make(clumpGeo(0, 0), far), make(palmGeo(), palms)];
}

// blinking red aviation lights
function beacons(list) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(p => p.slice(0, 3)), 3));
  g.setAttribute('aP', new THREE.Float32BufferAttribute(list.map(() => rnd()), 1));
  const pts = new THREE.Points(g, shader(`attribute float aP; varying float vP; varying vec3 wp;
    void main(){ vP = aP; wp = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); gl_Position.z -= .00002 * gl_Position.w; gl_PointSize = 3.2; }`,
  `varying float vP; varying vec3 wp;
    void main(){
      float d = length(gl_PointCoord - .5);
      float blink = .2 + .8 * smoothstep(.2, .8, sin(uTime * 2.4 + vP * 6.283));
      if (d > .5 || uCity < .05) discard;
      gl_FragColor = vec4(vec3(3.2, .12, .06) * blink * smoothstep(.5, .15, d), 1.);
    }`, {}, { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  pts.frustumCulled = false; return pts;
}

// ---------------------------------------------------------------- looks
const LOOKS = {
  day: { zen: [.10, .26, .68], mid: [.26, .50, .90], hor: [.64, .76, .90], glow: [0, 0, 0], sun: [2.5, 2.25, 1.9], up: [.52, .64, .86], dn: [.30, .29, .25], haze: .000185 },
  dusk: { zen: [.012, .038, .155], mid: [.055, .115, .36], hor: [.36, .21, .38], glow: [1.45, .46, .17], sun: [.30, .13, .09], up: [.085, .12, .27], dn: [.075, .050, .060], haze: .000175 },
  night: { zen: [.0045, .009, .028], mid: [.010, .019, .050], hor: [.052, .040, .050], glow: [0, 0, 0], sun: [.035, .048, .080], up: [.028, .040, .080], dn: [.048, .029, .019], haze: .000165 },
};

export function buildCity(scene, ctx) {
  U.uNoise.value = noiseTexture();
  if (ctx?.env?.time) U.uTime = ctx.env.time;
  const root = new THREE.Group(); root.name = 'kl'; scene.add(root);
  const add = (...o) => root.add(...o);

  add(skyDome(), ...terrain(), lake(), roads(), ...hills());

  const g = new Geo(); petronas(g); const klTop = klTower(g); merdeka(g);
  const landmarks = new THREE.Mesh(g.build(), landmarkMaterial()); landmarks.name = 'landmarks'; add(landmarks);

  const L = layout(), bm = buildingMaterial();
  add(instanced(boxGeo(), bm, L.tall), instanced(prismGeo(8), bm, L.oct), instanced(houseGeo(), bm, L.houses));
  add(...vegetation(L.taken));
  add(beacons([...L.lamps, [-TX, G + 454, TZ], [TX, G + 454, TZ], [-TX - 22, G + 202, TZ - 14], [TX + 22, G + 202, TZ - 14],
    [KLT[0], klTop + 2, KLT[1]], [KLT[0], klTop - 50, KLT[1]], [MDK[0], G + 682, MDK[1]], [MDK[0], G + 600, MDK[1]]]));

  // real lights for anything lit by three.js that another part may place out here
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1), dir = new THREE.DirectionalLight(0xffffff, 1);
  scene.add(hemi, dir);

  function setMode(name) {
    const k = LOOKS[name] || LOOKS.day, city = ctx?.MODES?.[name]?.city ?? (name === 'day' ? 0 : name === 'dusk' ? .8 : 1);
    U.uZen.value.fromArray(k.zen); U.uMid.value.fromArray(k.mid); U.uHor.value.fromArray(k.hor); U.uGlow.value.fromArray(k.glow);
    U.uSunCol.value.fromArray(k.sun); U.uAmbUp.value.fromArray(k.up); U.uAmbDn.value.fromArray(k.dn); U.uHaze.value = k.haze;
    U.uDay.value = +(name === 'day'); U.uDusk.value = +(name === 'dusk'); U.uNight.value = +(name === 'night');
    U.uCity.value = city;
    if (name === 'dusk') U.uLightDir.value.set(U.uGlowDir.value.x, .12, U.uGlowDir.value.z).normalize();
    else U.uLightDir.value.copy(U.uSunDir.value);
    dir.position.copy(U.uLightDir.value).multiplyScalar(100); dir.color.setRGB(...k.sun); hemi.color.setRGB(...k.up); hemi.groundColor.setRGB(...k.dn); hemi.intensity = 2;
  }
  setMode('day');
  return { setMode, update(dt, t) {} };
}
