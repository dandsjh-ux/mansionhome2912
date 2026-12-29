import * as THREE from 'three';
// Procedural PBR materials. Every texture is generated here at load from tileable noise.
// kit.js writes UVs in METRES, so texture.repeat = 1 / (size of one tile in metres).

// ---------------------------------------------------------------- noise
const NS = 512, MASK = NS - 1;
let seed = 7;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (a, b, c = 0) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mod = (a, n) => ((a % n) + n) % n;

// periodic gradient-noise fbm, NS x NS, normalised to about -1..1
function field(freq, oct, gain = .55) {
  const out = new Float32Array(NS * NS), xi = new Int32Array(NS), xf = new Float32Array(NS), xs = new Float32Array(NS);
  let amp = 1, f = freq;
  for (let o = 0; o < oct; o++, f *= 2, amp *= gain) {
    const gx = new Float32Array(f * f), gy = new Float32Array(f * f);
    for (let i = 0; i < f * f; i++) { const a = rnd() * 6.2832; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    for (let x = 0; x < NS; x++) { const p = x * f / NS, i = p | 0, t = p - i; xi[x] = i; xf[x] = t; xs[x] = t * t * t * (t * (t * 6 - 15) + 10); }
    for (let y = 0, k = 0; y < NS; y++) {
      const i = xi[y], ty = xf[y], sy = xs[y], r0 = i * f, r1 = ((i + 1) % f) * f;
      for (let x = 0; x < NS; x++, k++) {
        const a = xi[x], b = a + 1 === f ? 0 : a + 1, tx = xf[x], sx = xs[x];
        const n00 = gx[r0 + a] * tx + gy[r0 + a] * ty, n10 = gx[r0 + b] * (tx - 1) + gy[r0 + b] * ty;
        const n01 = gx[r1 + a] * tx + gy[r1 + a] * (ty - 1), n11 = gx[r1 + b] * (tx - 1) + gy[r1 + b] * (ty - 1);
        const u = n00 + (n10 - n00) * sx, v = n01 + (n11 - n01) * sx;
        out[k] += (u + (v - u) * sy) * amp;
      }
    }
  }
  let mx = 0; for (let k = 0; k < out.length; k++) mx = Math.max(mx, Math.abs(out[k]));
  for (let k = 0; k < out.length; k++) out[k] /= mx;
  return out;
}
// bilinear, wrapping sample; u,v in periods
function S(F, u, v) {
  const x = u * NS, y = v * NS, x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0;
  const a = x0 & MASK, b = (x0 + 1) & MASK, r0 = (y0 & MASK) << 9, r1 = ((y0 + 1) & MASK) << 9;
  const p = F[r0 + a] + (F[r0 + b] - F[r0 + a]) * tx, q = F[r1 + a] + (F[r1 + b] - F[r1 + a]) * tx;
  return p + (q - p) * ty;
}

// ---------------------------------------------------------------- texture helpers
const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }
let COUNT = 0;
function texture(data, w, h, tu, tv, srgb) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.repeat.set(1 / tu, 1 / tv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true; COUNT++; return t;
}
const buf = (w, h = w) => new Uint8ClampedArray(w * h * 4);
const put = (d, k, r, g, b) => { const i = k * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; };
const u8 = d => new Uint8Array(d.buffer);
// colour map: remembers its mean linear colour
function cmap(d, w, h, tu, tv) {
  let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 28) { r += LIN[d[i]]; g += LIN[d[i + 1]]; b += LIN[d[i + 2]]; n++; }
  const t = texture(u8(d), w, h, tu, tv, true); t.userData.mean = [r / n, g / n, b / n]; return t;
}
// scalar (roughness) map from a Float32Array of absolute values
function rmap(v, w, h, tu, tv) { const d = buf(w, h); for (let k = 0; k < w * h; k++) { const c = v[k] * 255; put(d, k, c, c, c); } return texture(u8(d), w, h, tu, tv); }
// normal map from a height field in METRES covering tu x tv metres (wrapping Sobel)
function nmap(H, w, h, tu, tv, k0 = 1) {
  const d = buf(w, h), ku = k0 * w / tu / 8, kv = k0 * h / tv / 8;
  for (let y = 0, k = 0; y < h; y++) {
    const ym = ((y + h - 1) % h) * w, y0 = y * w, yp = ((y + 1) % h) * w;
    for (let x = 0; x < w; x++, k++) {
      const xm = x ? x - 1 : w - 1, xp = x < w - 1 ? x + 1 : 0;
      const nx = -(H[ym + xp] + 2 * H[y0 + xp] + H[yp + xp] - H[ym + xm] - 2 * H[y0 + xm] - H[yp + xm]) * ku;
      const ny = -(H[yp + xm] + 2 * H[yp + x] + H[yp + xp] - H[ym + xm] - 2 * H[ym + x] - H[ym + xp]) * kv;
      const l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
      put(d, k, 127.5 + nx * l, 127.5 + ny * l, 127.5 + l);
    }
  }
  return texture(u8(d), w, h, tu, tv);
}
const re = (t, tu, tv = tu) => { const c = t.clone(); c.repeat.set(1 / tu, 1 / tv); c.userData = t.userData; return c; };
// soft domed ellipse stamped with wrap-around into colour + height
function stamp(d, H, w, h, cx, cy, rx, ry, ang, col, ht) {
  const c = Math.cos(ang), s = Math.sin(ang), R = Math.ceil(Math.max(rx, ry));
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
    const a = (i * c + j * s) / rx, b = (j * c - i * s) / ry, q = a * a + b * b; if (q >= 1) continue;
    const x = mod((cx | 0) + i, w), y = mod((cy | 0) + j, h), k = y * w + x, z = ht * Math.sqrt(1 - q);
    if (H) { if (z < H[k]) continue; H[k] = z; }
    const l = 1.08 - .25 * q; put(d, k, col[0] * l, col[1] * l, col[2] * l);
  }
}

export function makeMaterials() {
  const t0 = performance.now(); seed = 7; COUNT = 0;
  const M = {}, S_ = (n, c, r = .6, m = 0, o = {}) => { const x = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o }); x.name = n; return M[n] = x; };
  const N1 = field(3, 5, .46), N2 = field(4, 5, .5), N3 = field(2, 5), N4 = field(16, 5, .65);
  const W = new Float32Array(NS * NS); for (let i = 0; i < W.length; i++) W[i] = rnd() * 2 - 1;

  // ------------------------------------------------------------ marble
  // vein strengths at (u,v) in periods; kx.. are integers so it wraps
  const V = new Float64Array(4), C = new Float64Array(3);   // main, halo, fine, branch / current colour  (typed: much faster than captured lets)
  function veins(u, v, k, m, th, warp) {
    const hx = S(N4, u + .13, v + .71) * .007, hy = S(N4, u + .57, v + .29) * .007;
    const wx = S(N1, u, v) * warp + hx, wy = S(N2, u + .37, v + .11) * warp * .6 + hy;
    const d = Math.abs(mod(k * (u + wx) + m * (v + wy), 1) - .5);
    const fade = smooth(-.45, .2, S(N3, u * 2 + .2, v * 2 + .6));
    const t = th * (.4 + 1.1 * clamp(.5 + S(N2, u * 2 + .8, v * 2 + .3) * 1.1));
    V[0] = (1 - smooth(t * .25, t, d)) * (.25 + .75 * fade);
    const hl = 1 - smooth(0, t * 9, d); V[1] = hl * hl * fade * clamp(.6 + S(N4, u * 2, v * 2) * 1.4);
    const n = Math.abs(S(N1, u + wy + .4, v + wx + .9) + hx * 2.5);
    V[2] = (1 - smooth(.002, .018, n)) * clamp(smooth(.05, .45, S(N3, u + .5, v + .5)) + hl * .4);
    const d2 = Math.abs(mod((m + 1) * (u + wx * 1.7) - k * 2 * (v + wy * 1.3) + .3, 1) - .5);
    V[3] = (1 - smooth(th * .2, th * .9, d2)) * clamp(hl * 1.2 + S(N3, u + .1, v + .4) - .1);
  }
    const mix = (r, g, b, a) => { C[0] += (r - C[0]) * a; C[1] += (g - C[1]) * a; C[2] += (b - C[2]) * a; };
  function whiteMarble(u, v, dram) {
    const cl = S(N3, u + .7, v + .2), gr = W[((v * 1024 | 0) & MASK) * NS + ((u * 1024 | 0) & MASK)];
    const b = 229 + cl * 7 + gr * 1.6; C[0] = b; C[1] = b - 1; C[2] = b - 3.5;
    mix(178, 179, 182, clamp(V[1] * .55 * dram));
    const gold = smooth(.12, .45, S(N1, u + .5, v + .8));
    mix(132 + gold * 45, 133 + gold * 14, 138 - gold * 40, clamp(V[0] * .78 * dram));
    mix(150 + gold * 30, 150 + gold * 10, 153 - gold * 26, clamp(V[3] * .5 * dram));
    mix(166, 167, 170, V[2] * .42);
  }
  function blackMarble(u, v, dram) {
    const cl = S(N3, u + .3, v + .9), gr = W[((v * 1024 | 0) & MASK) * NS + ((u * 1024 | 0) & MASK)];
    const b = 31 + cl * 6 + gr * 2.5; C[0] = b; C[1] = b; C[2] = b + 1.5;
    mix(70, 71, 74, clamp(V[1] * .4 * dram));
    mix(214, 212, 206, clamp(V[0] * .85 * dram));
    mix(168, 167, 164, clamp(V[3] * .65 * dram));
    mix(132, 132, 132, V[2] * .55);
  }
  // polished floor tiles: 3 x 3 tiles of 1.2 m, each with its own veining
  const FS = 1024, FT = FS / 3;
  const fw = buf(FS), fb = buf(FS), fr = new Float32Array(FS * FS);
  for (let y = 0, k = 0; y < FS; y++) for (let x = 0; x < FS; x++, k++) {
    const i = (x / FT) | 0, j = (y / FT) | 0, lx = x - i * FT, ly = y - j * FT;
    const flip = hash(i, j, 3) > .5 ? -1 : 1;
    const u = flip * lx / FS * 1.15 + hash(i, j, 1), v = ly / FS * 1.15 + hash(i, j, 2);
    if (hash(i, j, 4) > .5) veins(u, v, 1, 1, .014, .2); else veins(v, u, 1, hash(i, j, 6) > .5 ? 2 : -1, .013, .22);
    const edge = Math.min(lx, ly, FT - lx, FT - ly), joint = edge < .75 ? 1 : 0;
    whiteMarble(u, v, 1); if (joint) mix(186, 184, 180, .85); put(fw, k, C[0], C[1], C[2]);
    blackMarble(u, v, .9); if (joint) mix(62, 62, 64, .9); put(fb, k, C[0], C[1], C[2]);
    fr[k] = joint ? .5 : .11 + S(N4, u * 2, v * 2) * .035 + V[0] * .02;
  }
  const tFW = cmap(fw, FS, FS, 3.6, 3.6), tFB = cmap(fb, FS, FS, 3.6, 3.6), tFR = rmap(fr, FS, FS, 3.6, 3.6);
  // book slabs: bold veining, no joints
  const slab = (size, metres, white, k, m, th, warp, dram) => {
    const d = buf(size);
    for (let y = 0, q = 0; y < size; y++) for (let x = 0; x < size; x++, q++) {
      const u = x / size, v = y / size; veins(u, v, k, m, th, warp);
      (white ? whiteMarble : blackMarble)(u, v, dram); put(d, q, C[0], C[1], C[2]);
    }
    return cmap(d, size, size, metres, metres);
  };
  const tMW = slab(768, 3.2, true, 1, 2, .03, .2, 1.05), tMB = slab(512, 3, false, 2, 1, .02, .24, 1);
  // wall slabs .6 x 1.2 (4 x 2 per 2.4 m); joint at v = .6 mod 1.2 so it lands on floor level
  const WT = 768, wt = buf(WT);
  for (let y = 0, k = 0; y < WT; y++) for (let x = 0; x < WT; x++, k++) {
    const i = (x / (WT / 4)) | 0, yy = (y + WT / 4) % WT, j = (yy / (WT / 2)) | 0, lx = x - i * WT / 4, ly = yy - j * WT / 2;
    const u = lx / WT * .8 + hash(i, j, 11), v = ly / WT * .8 + hash(i, j, 12);
    veins(u, v, 1, 1, .014, .2); whiteMarble(u, v, .9);
    if (Math.min(lx, ly, WT / 4 - lx, WT / 2 - ly) < .75) mix(176, 174, 170, .9);
    put(wt, k, C[0], C[1], C[2]);
  }
  const tMT = cmap(wt, WT, WT, 2.4, 2.4);

  // ------------------------------------------------------------ wide-plank oak: 4.4 x 3.2 m, 16 planks of .2
  const OS = 1024, od = buf(OS), og = buf(OS), oh = new Float32Array(OS * OS), orr = new Float32Array(OS * OS);
  for (let y = 0, k = 0; y < OS; y++) {
    const row = y >> 6, ly = (y & 63) / 64 * .2, off = hash(row, 5) * 2.2, v = y / OS;
    for (let x = 0; x < OS; x++, k++) {
      const u = x / OS, xm = mod(u * 4.4 + off, 4.4), pl = (xm / 2.2) | 0, lx = xm - pl * 2.2;
      const ox = hash(row, pl, 21), oy = hash(row, pl, 22), tone = hash(row, pl, 23) - .5;
      const warp = S(N1, u + ox, v * 3 + oy);
      const ring = Math.sin((ly * 34 + warp * 1.9 + S(N3, u * 2 + oy, v * 4 + ox) * 1.4 + ox * 9) * 6.2832);
      const late = smooth(.35, 1, ring);
      const streak = S(N4, u + ox, v * 11 + oy), fine = S(N4, u * 2 + oy, v * 28 + ox);
      const pore = smooth(.3, .75, fine * 1.6 + W[k & 262143] * .15);
      const g = 1 + tone * .3 + streak * .18 + fine * .09 - late * .12 - pore * .09;
      const edge = Math.min(ly, .2 - ly, lx, 2.2 - lx);
      const gap = edge < .0022 ? .45 : 1;
      put(od, k, (50 + tone * 3) * g * gap, 41 * g * gap, 34 * g * gap);
      const gg = 1 + (g - 1) * .6;
      put(og, k, 168 * gg * gap, (158 + tone * 3) * gg * gap, (146 + tone * 6) * gg * gap);
      oh[k] = -(1 - smooth(0, .006, edge)) * .0016 - pore * .00012 - late * .00006;
      orr[k] = .4 + pore * .15 - late * .04 + tone * .06 + streak * .05;
    }
  }
  const tOD = cmap(od, OS, OS, 4.4, 3.2), tOG = cmap(og, OS, OS, 4.4, 3.2), tON = nmap(oh, OS, OS, 4.4, 3.2), tOR = rmap(orr, OS, OS, 4.4, 3.2);

  // ------------------------------------------------------------ deck boards .14, 8 mm gaps (2.4 x 2.24 m)
  const DS = 512, dk = buf(DS), dh = new Float32Array(DS * DS);
  for (let y = 0, k = 0; y < DS; y++) {
    const row = y >> 5, ly = (y & 31) / 32 * .14, off = hash(row, 31) * 2.4, v = y / DS;
    for (let x = 0; x < DS; x++, k++) {
      const u = x / DS, lx = mod(u * 2.4 + off, 2.4), tone = hash(row, 32) - .5, ox = hash(row, 33);
      const streak = S(N4, u + ox, v * 12), fine = S(N4, u * 3 + ox, v * 26);
      const g = 1 + tone * .28 + streak * .22 + fine * .12 + S(N3, u * 2 + ox, v * 2) * .12;
      const gap = ly < .009 || lx < .006;
      if (gap) put(dk, k, 26, 21, 17); else put(dk, k, 114 * g, 91 * g, 72 * g);
      dh[k] = gap ? -.006 : -(1 - smooth(.009, .018, ly)) * .0015 - (1 - smooth(0, .008, .14 - ly)) * .0015 + fine * .0003;
    }
  }
  const tDK = cmap(dk, DS, DS, 2.4, 2.24), tDKN = nmap(dh, DS, DS, 2.4, 2.24);

  // ------------------------------------------------------------ neutral furniture grain (1.2 m), grain along U
  const gr = buf(DS);
  for (let y = 0, k = 0; y < DS; y++) for (let x = 0; x < DS; x++, k++) {
    const u = x / DS, v = y / DS;
    const ring = smooth(.2, 1, Math.sin((v * 23 + S(N1, u, v) * .35 + S(N3, u, v * 2) * .25) * 6.2832));
    const streak = S(N4, u, v * 13 + .3), fine = S(N4, u * 2, v * 29 + .6);
    const g = clamp(208 * (1 + streak * .1 + fine * .06 - ring * .055 + S(N3, u + .5, v * 3) * .06), 60, 255);
    put(gr, k, g, g * .985, g * .97);
  }
  const tGR = cmap(gr, DS, DS, 1.2, 1.2);

  // ------------------------------------------------------------ facade panels 2.4 x 1.2 (4.8 m), joint at v = .6 mod 1.2
  const cl = buf(DS), ch = new Float32Array(DS * DS);
  for (let y = 0, k = 0; y < DS; y++) for (let x = 0; x < DS; x++, k++) {
    const u = x / DS, v = y / DS, mx = u * 4.8, my = mod(v * 4.8 + .6, 4.8), i = (mx / 2.4) | 0, j = (my / 1.2) | 0;
    const e = Math.min(mx - i * 2.4, my - j * 1.2);
    const g = 226 + S(N1, u * 2 + hash(i, j, 41), v * 2) * 13 + S(N4, u * 2, v * 2) * 7 + W[k] * 3 + (hash(i, j, 42) - .5) * 9;
    const s = e < .0095 ? .5 : 1; put(cl, k, g * s, g * s, g * s);
    ch[k] = e < .0095 ? -.006 : W[k] * .00012 + S(N4, u * 3, v * 3) * .0004;
  }
  const tCL = cmap(cl, DS, DS, 4.8, 4.8), tCLN = nmap(ch, DS, DS, 4.8, 4.8);

  // ------------------------------------------------------------ concrete (3 m)
  const co = buf(DS), coh = new Float32Array(DS * DS);
  for (let y = 0, k = 0; y < DS; y++) for (let x = 0; x < DS; x++, k++) {
    const u = x / DS, v = y / DS, cloud = S(N1, u + S(N3, u, v) * .15, v), n = S(N4, u * 2, v * 2);
    const pore = W[k] > .985 ? 1 : 0;
    const g = 218 + cloud * 25 + S(N2, u * 2 + .3, v * 2) * 10 + n * 8 + W[k] * 4 - pore * 40;
    put(co, k, g, g, g * .992); coh[k] = n * .0006 + W[k] * .00012 - pore * .0012;
  }
  const tCO = cmap(co, DS, DS, 3, 3), tCON = nmap(coh, DS, DS, 3, 3);

  // ------------------------------------------------------------ porcelain pavers 1.2 x .6, half bond (2.4 m)
  const pv = buf(DS), ph = new Float32Array(DS * DS);
  for (let y = 0, k = 0; y < DS; y++) for (let x = 0; x < DS; x++, k++) {
    const u = x / DS, v = y / DS, my = v * 2.4, j = (my / .6) | 0, mx = mod(u * 2.4 + (j & 1) * .6, 2.4), i = (mx / 1.2) | 0;
    const lx = mx - i * 1.2, ly = my - j * .6, e = Math.min(lx, 1.2 - lx, ly, .6 - ly);
    const g = 222 + S(N1, u * 2 + hash(i, j, 51), v * 2) * 16 + W[k] * 12 + (hash(i, j, 52) - .5) * 14;
    if (e < .004) put(pv, k, 110, 108, 104); else put(pv, k, g, g, g);
    ph[k] = -(1 - smooth(.002, .009, e)) * .003 + W[k] * .00015;
  }
  const tPV = cmap(pv, DS, DS, 2.4, 2.4), tPVN = nmap(ph, DS, DS, 2.4, 2.4);

  // ------------------------------------------------------------ asphalt / soil / bark speckle (1.5 m)
  const as = buf(DS), ash = new Float32Array(DS * DS);
  for (let k = 0; k < DS * DS; k++) { const g = 205 + S(N3, (k & MASK) / DS, (k >> 9) / DS) * 16; put(as, k, g, g, g); }
  for (let i = 0; i < 16000; i++) { const g = 140 + rnd() * rnd() * 140, r = 1 + rnd() * 1.7;
    stamp(as, ash, DS, DS, rnd() * DS, rnd() * DS, r, r * (.6 + rnd() * .4), rnd() * 3, [g, g, g * .98], .0015 + rnd() * .0015); }
  const tAS = cmap(as, DS, DS, 1.5, 1.5), tASN = nmap(ash, DS, DS, 1.5, 1.5);
  // gravel: pale pebbles 1-4 cm (1.2 m)
  const gv = buf(DS), gvh = new Float32Array(DS * DS);
  for (let k = 0; k < DS * DS; k++) put(gv, k, 92, 89, 83);
  for (let i = 0; i < 5200; i++) { const g = 115 + rnd() * 110, r = 4 + rnd() * 6, t = rnd() * 14;
    stamp(gv, gvh, DS, DS, rnd() * DS, rnd() * DS, r, r * (.55 + rnd() * .4), rnd() * 3, [g + t, g + t * .4, g - 4], .004 + rnd() * .009); }
  const tGV = cmap(gv, DS, DS, 1.2, 1.2), tGVN = nmap(gvh, DS, DS, 1.2, 1.2, .8);

  // ------------------------------------------------------------ lawn (2.4 m) and hedge (.8 m)
  const gs = buf(DS), gsh = new Float32Array(DS * DS);
  const green = (x, y) => S(N1, x / DS, y / DS);
  for (let k = 0; k < DS * DS; k++) { const p = green(k & MASK, k >> 9); put(gs, k, 62 + p * 8, 84 + p * 10, 34 + p * 3); }
  for (let i = 0; i < 26000; i++) {
    const x = rnd() * DS, y = rnd() * DS, p = green(x, y), t = rnd(), a = rnd() * 6.3, L = 2.5 + rnd() * 4;
    const col = t > .96 ? [150, 142, 84] : [58 + t * 52 + p * 14, 82 + t * 62 + p * 16, 30 + t * 22];
    stamp(gs, gsh, DS, DS, x, y, L, .9 + rnd() * .5, a, col, .003 + t * .011);
  }
  const tGS = cmap(gs, DS, DS, 2.4, 2.4), tGSN = nmap(gsh, DS, DS, 2.4, 2.4, .9);
  const hg = buf(DS), hgh = new Float32Array(DS * DS);
  for (let k = 0; k < DS * DS; k++) put(hg, k, 18, 29, 13);
  for (let i = 0; i < 4200; i++) { const t = rnd(), r = 7 + rnd() * 7;
    stamp(hg, hgh, DS, DS, rnd() * DS, rnd() * DS, r, r * .55, rnd() * 6.3, [34 + t * 55, 56 + t * 72, 22 + t * 26], .004 + t * .03); }
  const tHG = cmap(hg, DS, DS, .8, .8);

  // ------------------------------------------------------------ soffit timber slats .1 m (slats run along V)
  const sf = buf(256), sfh = new Float32Array(256 * 256);
  for (let y = 0, k = 0; y < 256; y++) for (let x = 0; x < 256; x++, k++) {
    const u = x / 256, v = y / 256, s = x >> 5, l = (x & 31) / 32 * .1;
    const g = 1 + (hash(s, 61) - .5) * .3 + S(N4, u * 8, v) * .22 + S(N4, u * 20, v * 2) * .1;
    if (l < .016) put(sf, k, 22, 17, 13); else put(sf, k, 112 * g, 80 * g, 56 * g);
    sfh[k] = l < .016 ? -.012 : -(1 - smooth(.016, .024, l)) * .002 - (1 - smooth(0, .008, .1 - l)) * .002;
  }
  const tSF = cmap(sf, 256, 256, .8, 2), tSFN = nmap(sfh, 256, 256, .8, 2, .6);

  // ------------------------------------------------------------ pool mosaic 25 mm (.8 m, 32 x 32)
  const pl = buf(DS), plh = new Float32Array(DS * DS);
  const POOL = [[62, 120, 132], [78, 136, 142], [52, 103, 120], [96, 146, 148], [70, 118, 122], [108, 140, 140]];
  for (let y = 0, k = 0; y < DS; y++) for (let x = 0; x < DS; x++, k++) {
    const i = x >> 4, j = y >> 4, lx = x & 15, ly = y & 15, e = Math.min(lx, ly, 15 - lx, 15 - ly);
    const c = POOL[(hash(i, j, 71) * 6) | 0], g = 1 + (hash(i, j, 72) - .5) * .16 + W[k] * .03;
    if (lx < 1 || ly < 1) put(pl, k, 150, 166, 166); else put(pl, k, c[0] * g, c[1] * g, c[2] * g);
    plh[k] = lx < 1 || ly < 1 ? -.0015 : Math.min(0, (e - 2) * .0004);
  }
  const tPL = cmap(pl, DS, DS, .8, .8), tPLN = nmap(plh, DS, DS, .8, .8);

  // ------------------------------------------------------------ .6 x .3 stacked wall tiles (1.2 m)
  const tl = buf(DS), tlh = new Float32Array(DS * DS), tlr = new Float32Array(DS * DS);
  for (let y = 0, k = 0; y < DS; y++) for (let x = 0; x < DS; x++, k++) {
    const i = x >> 8, j = y >> 7, lx = (x & 255) / DS * 1.2, ly = (y & 127) / DS * 1.2, e = Math.min(lx, ly, .6 - lx, .3 - ly);
    const joint = e < .0022, g = joint ? 190 : 250 + (hash(i, j, 81) - .5) * 8 + S(N3, x / DS * 2, y / DS * 2) * 3;
    put(tl, k, g, g, g);
    tlh[k] = joint ? -.0022 : -(1 - smooth(.002, .011, e)) * .0014 + S(N1, x / DS, y / DS) * .0002;
    tlr[k] = joint ? 1 : .26;
  }
  const tTL = cmap(tl, DS, DS, 1.2, 1.2), tTLN = nmap(tlh, DS, DS, 1.2, 1.2), tTLR = rmap(tlr, DS, DS, 1.2, 1.2);

  // ------------------------------------------------------------ paint roller stipple (1 m)
  const ph2 = new Float32Array(256 * 256);
  for (let y = 0, k = 0; y < 256; y++) for (let x = 0; x < 256; x++, k++) ph2[k] = S(N4, x / 256 * 4, y / 256 * 4) * .00045 + S(N2, x / 256 * 3, y / 256 * 3) * .0004;
  const tPN = nmap(ph2, 256, 256, 1, 1);
  // gym rubber flecks (1.2 m)
  const rb = buf(DS);
  for (let k = 0; k < DS * DS; k++) { const g = 36 + W[k] * 5 + S(N3, (k & MASK) / DS, (k >> 9) / DS) * 3; put(rb, k, g, g, g + 1); }
  for (let i = 0; i < 7000; i++) { const g = 62 + rnd() * rnd() * 120; stamp(rb, null, DS, DS, rnd() * DS, rnd() * DS, .9 + rnd() * 1.8, .7 + rnd(), rnd() * 3, [g, g, g + 3], 0); }
  const tRB = cmap(rb, DS, DS, 1.2, 1.2);

  // ------------------------------------------------------------ textiles
  const TS = 256;
  // plain weave (.2 m, 64 threads) with slubs
  const wh = new Float32Array(TS * TS), ml = buf(TS);
  for (let y = 0, k = 0; y < TS; y++) for (let x = 0; x < TS; x++, k++) {
    const i = x >> 2, j = y >> 2, a = Math.sin(((x & 3) + .5) / 4 * Math.PI), b = Math.sin(((y & 3) + .5) / 4 * Math.PI), over = (i + j) & 1;
    wh[k] = (over ? a * (.7 + b * .3) : b * (.7 + a * .3)) * (.001 + hash(over ? i : j, over) * .00022) + S(N4, x / TS * 3, y / TS * 3) * .0006;
    const g = 232 + S(N4, x / TS * 2, y / TS * 2) * 14 + (hash(i, 91) - .5) * 4 + (hash(j, 92) - .5) * 4 + W[k] * 14;
    put(ml, k, g, g, g);
  }
  const tWN = nmap(wh, TS, TS, .2, .2, .9), tML = cmap(ml, TS, TS, .4, .4);
  // chunky knit: 8 stitch columns over .128 m
  const kh = new Float32Array(TS * TS);
  for (let y = 0, k = 0; y < TS; y++) for (let x = 0; x < TS; x++, k++) {
    const lx = (x & 31) / 32, side = lx < .5 ? 0 : 1, a = side ? 1 - lx : lx, ph = mod((y / 24 * 1.5 - a * 2.2), 1);
    const strand = Math.sin(ph * Math.PI), col = Math.sin(clamp(a * 2) * Math.PI);
    const z = Math.sqrt(Math.max(0, strand)) * Math.sqrt(col); kh[k] = z * .004;
  }
  const tKN = nmap(kh, TS, TS, .128, .128, .8);
  // rug pile
  const rh = new Float32Array(TS * TS), rc = buf(TS);
  for (let i = 0; i < 3600; i++) { stamp(rc, rh, TS, TS, rnd() * TS, rnd() * TS, 2.5 + rnd() * 3, 1.4 + rnd(), rnd() * 6.3, [0, 0, 0], .002 + rnd() * .004); }
  const tRN = nmap(rh, TS, TS, .25, .25, .8);
  // hand-knotted Berber pattern: ivory, charcoal diamond lattice (2.4 m)
  const rp = buf(DS);
  for (let y = 0, k = 0; y < DS; y++) for (let x = 0; x < DS; x++, k++) {
    const u = x / DS, v = y / DS, w1 = S(N4, u, v) * .07 + S(N1, u, v) * .12, w2 = S(N4, u + .4, v + .6) * .07 + S(N2, u, v) * .08;
    const a = Math.abs(mod(3 * u + 2 * v + w1, 1) - .5), b = Math.abs(mod(3 * u - 2 * v + w2, 1) - .5);
    const line = 1 - smooth(.028, .055, Math.min(a, b) + W[k] * .012);
    const thin = (1 - smooth(.008, .025, Math.abs(Math.min(a, b) - .13))) * smooth(-.15, .25, S(N3, u * 2, v * 2));
    const knot = hash(x >> 2, y >> 2, 95) - .5, base = 214 + knot * 24 + S(N1, u * 2, v * 2) * 10 + W[k] * 8;
    C[0] = base; C[1] = base - 4; C[2] = base - 13; mix(58 + knot * 20, 56 + knot * 20, 55 + knot * 20, line * .92); mix(120, 116, 110, thin * .6);
    put(rp, k, C[0], C[1], C[2]);
  }
  const tRP = cmap(rp, DS, DS, 2.4, 2.4);
  // leather pebble grain: periodic worley, 40 cells over .16 m
  const lh = new Float32Array(TS * TS), CN = 40, pts = [];
  for (let i = 0; i < CN * CN; i++) pts.push(rnd(), rnd());
  for (let y = 0, k = 0; y < TS; y++) for (let x = 0; x < TS; x++, k++) {
    const px = x / TS * CN + S(N4, x / TS * 2, y / TS * 2) * .5, py = y / TS * CN + S(N4, x / TS * 2 + .5, y / TS * 2) * .5;
    const ix = Math.floor(px), iy = Math.floor(py); let f1 = 9, f2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const q = (mod(iy + j, CN) * CN + mod(ix + i, CN)) * 2, dx = ix + i + pts[q] - px, dy = iy + j + pts[q + 1] - py, d = dx * dx + dy * dy;
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    lh[k] = smooth(0, .45, Math.sqrt(f2) - Math.sqrt(f1)) * .0005 + S(N1, x / TS * 2, y / TS * 2) * .0005;
  }
  const tLE = nmap(lh, TS, TS, .16, .16);
  // curtain folds (.45 m, three uneven folds)
  const fh = new Float32Array(TS * 4);
  for (let y = 0, k = 0; y < 4; y++) for (let x = 0; x < TS; x++, k++) {
    const a = x / TS * 6.2832, s = Math.sin(a * 3 + Math.sin(a) * 1.3); fh[k] = s * .018 + Math.sin(a * 7 + 1) * .004;
  }
  const tFO = nmap(fh, TS, 4, .45, .45 / 64, .8);
  tFO.repeat.set(1 / .45, 1);
  // leaf / petal veins (one leaf per UV unit)
  const lf = buf(TS), lfh = new Float32Array(TS * TS);
  for (let y = 0, k = 0; y < TS; y++) for (let x = 0; x < TS; x++, k++) {
    const u = x / TS, v = y / TS, a = Math.abs(u - .5);
    const mid = 1 - smooth(.004, .016, a), side = (1 - smooth(.03, .11, Math.abs(mod(v * 7 - a * 6, 1) - .5))) * (1 - smooth(.2, .5, a));
    const vein = Math.max(mid, side * .6), g = 215 + S(N1, u, v) * 24 + W[k] * 5 + vein * 34;
    put(lf, k, g, g, g * .97); lfh[k] = -vein * .0006 + S(N4, u, v) * .0004;
  }
  const tLF = cmap(lf, TS, TS, 1, 1), tLFN = nmap(lfh, TS, TS, .12, .12);
  // brushed metal
  const br = new Float32Array(TS * TS);
  for (let y = 0, k = 0; y < TS; y++) for (let x = 0; x < TS; x++, k++) br[k] = .29 + (hash(y, 99) - .5) * .05 + S(N4, x / TS, y / TS * 16) * .03;
  const tBR = rmap(br, TS, TS, .5, .5);

  // ------------------------------------------------------------ materials
  const lin = hex => new THREE.Color(hex);
  const albedo = x => { const m = x.map?.userData.mean || [1, 1, 1], c = x.color; x.userData.albedo = [c.r * m[0], c.g * m[1], c.b * m[2]]; };
  // o: map (tinted so that the average equals hex), n / ns normal, rm roughness map, full = map already coloured
  const P = (name, hex, rough, metal = 0, o = {}) => {
    const { map, n, ns, rm, full, ...rest } = o, x = S_(name, hex, rough, metal, rest);
    if (map) { x.map = map; if (full) x.color.setRGB(1, 1, 1); else { const c = lin(hex), m = map.userData.mean; x.color.setRGB(c.r / m[0], c.g / m[1], c.b / m[2]); } }
    if (n) { x.normalMap = n; if (ns) x.normalScale.set(ns, ns); }
    if (rm) x.roughnessMap = rm;
    albedo(x); return x;
  };
  // outside
  const clad = { map: tCL, n: tCLN };
  P('charcoal', '#74767a', .6, .08, clad); P('charcoalDark', '#3d3e41', .56, .1, clad);
  P('soffit', '#000', .55, 0, { map: tSF, n: tSFN, full: true });
  P('concrete', '#8f8e8a', .82, 0, { map: tCO, n: tCON });
  P('paver', '#7b7c7d', .68, 0, { map: tPV, n: tPVN });
  P('asphalt', '#404143', .92, 0, { map: tAS, n: tASN });
  P('deck', '#000', .68, 0, { map: tDK, n: tDKN, full: true });
  P('poolTile', '#000', .16, 0, { map: tPL, n: tPLN, full: true });
  P('grass', '#000', .95, 0, { map: tGS, n: tGSN, full: true });
  P('gravel', '#000', .95, 0, { map: tGV, n: tGVN, full: true });
  P('hedge', '#000', .85, 0, { map: tHG, n: re(tGSN, .5), full: true });
  // floors
  P('marbleFloor', '#000', 1, 0, { map: tFW, rm: tFR, full: true });
  P('marbleBlackFloor', '#000', 1, 0, { map: tFB, rm: tFR, full: true });
  P('concreteFloor', '#9b9a97', .36, 0, { map: tCO, n: tCON, ns: .2 });
  P('oakDark', '#000', 1, 0, { map: tOD, n: tON, rm: tOR, full: true });
  P('oakGrey', '#000', 1.05, 0, { map: tOG, n: tON, rm: tOR, full: true });
  P('gymRubber', '#000', .86, 0, { map: tRB, n: re(tASN, .5), ns: .25, full: true });
  P('tileBlack', '#242527', .92, 0, { map: tTL, n: tTLN, rm: tTLR });
  P('tileWhite', '#e4e2de', .7, 0, { map: tTL, n: tTLN, rm: tTLR });
  // walls
  P('whiteWall', '#e6e4e0', .86, 0, { n: tPN, ns: .6 });
  P('blackWall', '#2a2b2d', .7, 0, { n: tPN, ns: .6 });
  P('ceiling', '#e8e7e4', .92, 0, { n: tPN, ns: .4 });
  P('marbleTile', '#000', .14, 0, { map: tMT, full: true });
  // stone & furniture
  P('marbleWhite', '#000', .09, 0, { map: tMW, full: true });
  P('marbleBlack', '#000', .1, 0, { map: tMB, full: true });
  const grain = (name, hex, rough) => P(name, hex, rough, 0, { map: tGR });
  grain('woodBlack', '#262220', .42); grain('woodWhite', '#dfdbd3', .5); grain('walnut', '#5c3e2a', .4);
  P('lacquerWhite', '#e6e5e2', .12); P('lacquerBlack', '#202022', .1);
  const fab = (name, hex, rough, ns = .8, extra = {}) => P(name, hex, rough, 0, { map: tML, n: tWN, ns, ...extra });
  fab('fabricWhite', '#dedad2', .95); fab('fabricGrey', '#8b8a88', .95); fab('fabricCharcoal', '#3d3e41', .95); fab('fabricBlack', '#252529', .95);
  fab('linen', '#e7e5df', .93, 1);
  P('knit', '#cbc6bc', .98, 0, { map: re(tML, .25), n: tKN });
  { // velvet: the one physical material, for its sheen
    const x = new THREE.MeshPhysicalMaterial({ color: '#212125', roughness: .82, sheen: 1, sheenRoughness: .45, sheenColor: '#4a4a54' });
    x.name = 'velvetBlack'; x.normalMap = re(tWN, .1); x.normalScale.set(.35, .35); albedo(x); M.velvetBlack = x;
  }
  const leather = (name, hex, rough) => P(name, hex, rough, 0, { n: tLE, ns: .7, map: re(tCO, 1.4) });
  leather('leatherBlack', '#232226', .4); leather('leatherWhite', '#dcd8d0', .45); leather('leatherTan', '#8a5a34', .44);
  const rug = (name, hex) => P(name, hex, 1, 0, { map: re(tML, .6), n: tRN });
  rug('rugWhite', '#d8d4cb'); rug('rugBlack', '#27272a');
  P('rugPattern', '#000', 1, 0, { map: tRP, n: tRN, full: true });
  P('curtainSheer', '#eceae4', .95, 0, { map: tML, n: tFO, ns: .7, transparent: true, opacity: .45, side: 2 });
  P('curtainBlack', '#29292d', .95, 0, { map: tML, n: tFO, side: 2 });
  S_('chrome', '#e4e6e8', .06, 1); P('steel', '#b4b7ba', 1, 1, { rm: tBR }); S_('blackMetal', '#222326', .38, .7); S_('brass', '#c09a55', .24, 1); S_('mirrorDark', '#2a2d32', .03, 1);
  S_('ceramic', '#e9e8e4', .08); S_('ceramicBlack', '#212124', .12); S_('plasticBlack', '#222225', .45); S_('plasticWhite', '#e4e4e2', .4); S_('rubber', '#232325', .9);
  P('paper', '#e6e2d8', .9, 0, { n: re(tPN, .25), ns: .5 });
  S_('red', '#a3221f', .45); S_('blue', '#1f4f9a', .45); S_('yellow', '#d8a51f', .45); S_('green', '#2c6e3c', .5); S_('orange', '#d2621e', .55); S_('pink', '#d77a9a', .6); S_('purple', '#6d4a94', .6);
  const felt = (name, hex) => P(name, hex, .95, 0, { map: tML, n: re(tRN, .1), ns: .35 });
  felt('baize', '#1f6b3f'); S_('ttBlue', '#1c4d7c', .5);
  const court = (name, hex) => P(name, hex, .72, 0, { n: re(tASN, .5), ns: .3 });
  court('courtBlue', '#2a5b86'); court('courtGreen', '#3c7357'); court('line', '#dcdcd8');
  const leaf = (name, hex, rough) => P(name, hex, rough, 0, { map: tLF, n: tLFN, ns: .6, side: 2 });
  leaf('leaf', '#43723a', .5); leaf('leafDark', '#2a522e', .42); leaf('leafLight', '#749f4c', .52);
  P('bark', '#5f4c3b', .92, 0, { map: re(tGR, .35), n: re(tASN, .3) }); P('soil', '#31261e', 1, 0, { map: re(tAS, .4), n: re(tASN, .4) });
  const petal = (name, hex) => P(name, hex, .62, 0, { map: tLF, n: tLFN, ns: .35, side: 2 });
  petal('petalWhite', '#e9e5de'); petal('petalPink', '#e27ca1'); petal('petalRed', '#c22b2b'); petal('petalPurple', '#8f5cbb'); petal('petalYellow', '#ecbb3a');
  P('water', '#5fb4c4', .04, 0, { n: re(tPN, 1.8), ns: .25, transparent: true, opacity: .6 });
  // glass (main.js swaps in the real reflective glass shader for 'glass' and 'glassSmoke')
  S_('glass', '#cfe0e4', .02, 0, { transparent: true, opacity: .12, depthWrite: false }); S_('glassSmoke', '#22262a', .03, 0, { transparent: true, opacity: .5, depthWrite: false });
  P('glassFrost', '#dde5e7', .55, 0, { n: re(tPN, .3), transparent: true, opacity: .86 });
  // glowing: emissiveIntensity is scaled by time of day
  const G = (n, c, i) => { const x = S_(n, '#000', .6, 0, { emissive: c, emissiveIntensity: i }); x.userData.glow = i; };
  G('glowWarm', '#ffd2a0', 3.2); G('glowWhite', '#fff1de', 3.2); G('glowSoft', '#ffdcb4', 1.3); G('glowBlue', '#4aa3ff', 2); G('glowRed', '#ff3b30', 2);
  // helpers
  const cache = new Map();
  M.color = (hex, rough = .6, metal = 0) => { const k = hex + rough + '_' + metal; if (!cache.has(k)) { const x = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal }); x.name = k; cache.set(k, x); } return cache.get(k); };
  // draw(ctx2d, w, h) paints a picture. Use with kit.plane (UV 0..1). o.glow = lit screen, o.rough
  M.picture = (w, h, draw, o = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const x = new THREE.MeshStandardMaterial(o.glow ? { color: '#000', emissive: '#fff', emissiveMap: t, emissiveIntensity: o.glow, roughness: .25 } : { map: t, roughness: o.rough ?? .6 });
    x.name = 'picture'; if (o.glow) x.userData.noShadow = true; x.userData.canvas = c; x.userData.tex = t; return x; };
  console.info(`materials: ${COUNT} textures in ${(performance.now() - t0).toFixed(0)} ms`);
  return M;
}
