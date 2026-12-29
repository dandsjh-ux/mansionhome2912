// Light baker. Run with tools/serve.mjs up:  node tools/bake.mjs [raysPerProbe=128]
// Opens the page headless, pulls out the triangles + lamps, path-traces an L1 irradiance volume (3 bounces)
// for sky, sun and lamps separately, plus floor contact shadows. Writes assets/gi.bin and assets/ao.bin.
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), assets = path.join(here, '../assets');
const G = { x0:-20, y0:0, z0:-10, nx:80, ny:25, nz:40, s:.5 }, CN = G.nx * G.ny * G.nz, A = { x0:-18, z0:-8, w:720, h:320, n:3 };
const SUN = (() => { const v = [-0.70, 0.56, -0.44], l = Math.hypot(...v); return v.map(a => a / l); })();

if (isMainThread) await main(); else work();

async function main() {
  const RAYS = +(process.argv[2] || 128), PRE = process.argv[3] || '', t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
  const require = createRequire(process.env.PPT || import.meta.url), pp = require('puppeteer-core');
  const b = await (pp.launch || pp.default.launch)({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
  const p = await b.newPage(); p.on('pageerror', e => log('pageerror', e.message));
  await p.goto(`http://localhost:${process.env.PORT || 8830}/?test&nogi&q=low&mode=day`); await p.waitForFunction('window.__ready', { timeout: 400000 });
  const meta = await p.evaluate(async () => {
    const { scene, kit, ctx } = window.__m, T = ctx.THREE, pos = [], alb = [], v = new T.Vector3(), im = new T.Matrix4(), c1 = document.createElement('canvas'); c1.width = c1.height = 4; const g2 = c1.getContext('2d', { willReadFrequently: true });
    const memo = new Map(), albedo = m => { if (memo.has(m)) return memo.get(m); let a = [m.color?.r ?? .5, m.color?.g ?? .5, m.color?.b ?? .5];
      if (m.userData.albedo) a = m.userData.albedo; else if (m.map?.image && !(m.map.image.data)) { try { g2.drawImage(m.map.image, 0, 0, 4, 4); const d = g2.getImageData(0, 0, 4, 4).data; const s = [0, 0, 0]; for (let i = 0; i < 64; i += 4) for (let k = 0; k < 3; k++) s[k] += (d[i + k] / 255) ** 2.2 / 16; a = a.map((x, k) => x * s[k]); } catch (e) {} }
      a = a.map(x => Math.max(.01, Math.min(.85, x))); if (m.metalness > .5) a = a.map(x => x * .7); memo.set(m, a); return a; };
    let skipped = 0; scene.updateMatrixWorld(true);
    scene.traverse(o => { if (!o.isMesh || !o.geometry?.attributes?.position) return; let vis = true; for (let q = o; q; q = q.parent) if (!q.visible) vis = false; if (!vis) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material; if (m.transparent || m.isShaderMaterial || m.alphaTest > 0 || m.userData.noBake || o.userData.noBake) { skipped++; return; }
      const a = albedo(m), P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count, N = o.isInstancedMesh ? o.count : 1;
      for (let k = 0; k < N; k++) { const mw = o.matrixWorld.clone(); if (o.isInstancedMesh) { o.getMatrixAt(k, im); mw.multiply(im); }
        for (let i = 0; i + 2 < n; i += 3) { const t = []; for (let j = 0; j < 3; j++) { v.fromBufferAttribute(P, I ? I.getX(i + j) : i + j).applyMatrix4(mw); t.push(v.x, v.y, v.z); }
          if (Math.abs(t[0]) > 70 || Math.abs(t[2]) > 70) continue; for (const q of t) pos.push(q); alb.push(a[0], a[1], a[2]); } } });
    const put = (n, d) => fetch('/assets/' + n, { method: 'PUT', body: d }); await put('_tri.tmp', new Float32Array(pos).buffer); await put('_alb.tmp', new Uint8Array(alb.map(x => x * 255)).buffer);
    return { tris: alb.length / 3, lamps: kit.lamps, skipped }; });
  await b.close(); log('scene', meta.tris, 'triangles,', meta.lamps.length, 'lamps');
  const share = f => { const d = fs.readFileSync(path.join(assets, f)), s = new SharedArrayBuffer(d.length); new Uint8Array(s).set(d); fs.unlinkSync(path.join(assets, f)); return s; };
  const tri = new Float32Array(share('_tri.tmp')), alb = new Uint8Array(share('_alb.tmp')); const bvh = buildBVH(tri); log('bvh', bvh.count, 'nodes');
  const vol = new Float32Array(new SharedArrayBuffer(CN * 36 * 4)), nxt = new Float32Array(new SharedArrayBuffer(CN * 36 * 4)), direct = new Float32Array(new SharedArrayBuffer(CN * 36 * 4)), bad = new Uint8Array(new SharedArrayBuffer(CN)), ao = new Uint8Array(new SharedArrayBuffer(A.w * A.h * A.n));
  const N = Math.max(2, os.cpus().length - 1), ws = Array.from({ length: N }, () => new Worker(fileURLToPath(import.meta.url), { workerData: { tri, alb, bvh, vol, nxt, direct, bad, ao, lamps: meta.lamps, RAYS } }));
  const phase = (name, total, chunk) => new Promise(res => { let next = 0, live = ws.length; for (const w of ws) { const go = () => { if (next >= total) { w.removeAllListeners('message'); if (!--live) res(); return; } w.postMessage({ name, a: next, b: Math.min(total, next + chunk) }); next += chunk; }; w.on('message', go); w.on('error', e => { throw e; }); go(); } });
  await phase('direct', CN, 200); log('direct'); dilate(direct, bad); vol.set(direct);
  for (let i = 0; i < 3; i++) { await phase('bounce', CN, 200); dilate(nxt, bad); vol.set(nxt); log('bounce', i + 1); }
  await phase('ao', A.h * A.n, 4); log('floor shadows'); ws.forEach(w => w.terminate());
  // room-aware smoothing: average with neighbours that share the room, so noise goes but light never leaks through a wall
  const { roomAt } = await import('../js/plan.js'), id = Array.from({ length: CN }, (_, i) => { const x = i % G.nx, y = (i / G.nx | 0) % G.ny, z = i / (G.nx * G.ny) | 0, Y = G.y0 + (y + .5) * G.s; return (roomAt(G.x0 + (x + .5) * G.s, Y, G.z0 + (z + .5) * G.s) || 'out') + (Y / 4 | 0) + (Y % 4 > 3.6 ? 'slab' : ''); });
  for (let pass = 0; pass < 2; pass++) { nxt.set(vol); for (let i = 0; i < CN; i++) { const x = i % G.nx, y = (i / G.nx | 0) % G.ny, z = i / (G.nx * G.ny) | 0; const nb = []; for (const [dx, dy, dz] of [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0],[0,-1,0]]) { const X = x + dx, Y = y + dy, Z = z + dz; if (X < 0 || Y < 0 || Z < 0 || X >= G.nx || Y >= G.ny || Z >= G.nz) continue; const j = X + G.nx * (Y + G.ny * Z); if (id[j] === id[i]) nb.push(j); }
    if (nb.length) for (let k = 0; k < 36; k++) { let s = 0; for (const j of nb) s += nxt[j * 36 + k]; vol[i * 36 + k] = nxt[i * 36 + k] * .4 + s / nb.length * .6; } } }
  // an L1 lobe must never go negative behind a strong light (it shows as black halos on ceilings)
  for (let i = 0; i < CN * 9; i++) { const o = i * 4, l = Math.hypot(vol[o], vol[o+1], vol[o+2]), m = Math.max(0, vol[o+3]) * .82; if (l > m) { const k = l ? m / l : 0; vol[o] *= k; vol[o+1] *= k; vol[o+2] *= k; } }
  // pack: [set][voxel][r(4) g(4) b(4)] as half floats
  const out = new Uint16Array(CN * 36); for (let s = 0; s < 3; s++) for (let i = 0; i < CN; i++) for (let k = 0; k < 12; k++) out[(s * CN + i) * 12 + k] = half(vol[i * 36 + s * 12 + k]);
  fs.writeFileSync(path.join(assets, PRE + 'gi.bin'), Buffer.from(out.buffer)); fs.writeFileSync(path.join(assets, PRE + 'ao.bin'), Buffer.from(ao)); log('written');
}
function half(v) { const s = v < 0 ? 0x8000 : 0; v = Math.min(65000, Math.abs(v)); if (v < 6.1e-5) return s | Math.round(v / 5.96e-8); const e = Math.floor(Math.log2(v)), m = Math.round((v / 2 ** e - 1) * 1024); return s | ((e + 15) << 10) + m; }
function dilate(V, bad) { const b = Uint8Array.from(bad), { nx, ny, nz } = G; for (let it = 0; it < 3; it++) { const fix = [];
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const i = x + nx * (y + ny * z); if (!b[i]) continue; const acc = new Float32Array(36); let n = 0;
    for (const [dx, dy, dz, w] of [[1,0,0,1],[-1,0,0,1],[0,0,1,1],[0,0,-1,1],[0,-1,0,1.5],[0,1,0,.7]]) { const X = x + dx, Y = y + dy, Z = z + dz; if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue; const j = X + nx * (Y + ny * Z); if (b[j]) continue; n += w; for (let k = 0; k < 36; k++) acc[k] += V[j * 36 + k] * w; }
    if (n) fix.push([i, acc.map(a => a / n)]); }
  for (const [i, a] of fix) { V.set(a, i * 36); b[i] = 0; } } }

function buildBVH(T) {
  const n = T.length / 9, idx = new Uint32Array(new SharedArrayBuffer(n * 4)), cx = new Float32Array(n * 3), bb = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) { idx[i] = i; for (let k = 0; k < 3; k++) { const a = T[i*9+k], b = T[i*9+3+k], c = T[i*9+6+k], lo = Math.min(a, b, c), hi = Math.max(a, b, c); bb[i*6+k] = lo; bb[i*6+3+k] = hi; cx[i*3+k] = (lo + hi) / 2; } }
  const box = new Float32Array(new SharedArrayBuffer(n * 2 * 24)), info = new Int32Array(new SharedArrayBuffer(n * 2 * 8)); let count = 1; const st = [[0, 0, n]];
  while (st.length) { const [node, a, b] = st.pop(), B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], C = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let i = a; i < b; i++) { const t = idx[i]; for (let k = 0; k < 3; k++) { B[k] = Math.min(B[k], bb[t*6+k]); B[3+k] = Math.max(B[3+k], bb[t*6+3+k]); C[k] = Math.min(C[k], cx[t*3+k]); C[3+k] = Math.max(C[3+k], cx[t*3+k]); } }
    box.set(B, node * 6); if (b - a <= 4) { info[node*2] = -a - 1; info[node*2+1] = b - a; continue; }
    let best = 1e30, ax = -1, sp = 0; const NB = 12, area = q => { const x = q[3]-q[0], y = q[4]-q[1], z = q[5]-q[2]; return x < 0 ? 0 : x*y + y*z + z*x; };
    for (let k = 0; k < 3; k++) { const lo = C[k], w = C[3+k] - lo; if (w < 1e-6) continue; const bins = Array.from({ length: NB }, () => ({ n: 0, q: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9] }));
      for (let i = a; i < b; i++) { const t = idx[i], q = bins[Math.min(NB - 1, (cx[t*3+k] - lo) / w * NB | 0)]; q.n++; for (let j = 0; j < 3; j++) { if (bb[t*6+j] < q.q[j]) q.q[j] = bb[t*6+j]; if (bb[t*6+3+j] > q.q[3+j]) q.q[3+j] = bb[t*6+3+j]; } }
      const L = [], R = []; const sweep = (o, arr) => { const q = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; let c = 0; for (const i of o) { c += bins[i].n; for (let j = 0; j < 3; j++) { q[j] = Math.min(q[j], bins[i].q[j]); q[3+j] = Math.max(q[3+j], bins[i].q[3+j]); } arr[i] = c * area(q); } }; const o = [...Array(NB).keys()]; sweep(o, L); sweep(o.slice().reverse(), R);
      for (let i = 0; i < NB - 1; i++) { const c = L[i] + R[i+1]; if (c < best) { best = c; ax = k; sp = lo + w * (i + 1) / NB; } } }
    let m = a; if (ax >= 0) { let j = b - 1; while (m <= j) { if (cx[idx[m]*3+ax] < sp) m++; else { const t = idx[m]; idx[m] = idx[j]; idx[j--] = t; } } } if (m === a || m === b) m = (a + b) >> 1;
    const l = count; count += 2; info[node*2] = l; info[node*2+1] = 0; st.push([l, a, m], [l + 1, m, b]); }
  return { idx, box, info, count };
}

function work() {
  const { tri: T, alb, bvh, vol, nxt, direct, bad, ao, lamps, RAYS } = workerData, { idx, box, info } = bvh, stack = new Int32Array(96), { nx, ny, nz } = G;
  let hT = 0, hI = -1, back = false;
  function trace(ox, oy, oz, dx, dy, dz, far, any) { const ix = 1/(dx||1e-9), iy = 1/(dy||1e-9), iz = 1/(dz||1e-9); let sp = 0, best = far; hI = -1; stack[sp++] = 0;
    while (sp) { const n = stack[--sp], b = n * 6; let a = (box[b]-ox)*ix, c = (box[b+3]-ox)*ix, t0 = a < c ? a : c, t1 = a < c ? c : a; a = (box[b+1]-oy)*iy; c = (box[b+4]-oy)*iy; if (a > c) { const q = a; a = c; c = q; } if (a > t0) t0 = a; if (c < t1) t1 = c; a = (box[b+2]-oz)*iz; c = (box[b+5]-oz)*iz; if (a > c) { const q = a; a = c; c = q; } if (a > t0) t0 = a; if (c < t1) t1 = c;
      if (t1 < 0 || t0 > t1 || t0 > best) continue; const l = info[n*2];
      if (l < 0) { for (let i = -l - 1, e = i + info[n*2+1]; i < e; i++) { const q = idx[i] * 9, e1x = T[q+3]-T[q], e1y = T[q+4]-T[q+1], e1z = T[q+5]-T[q+2], e2x = T[q+6]-T[q], e2y = T[q+7]-T[q+1], e2z = T[q+8]-T[q+2];
        const px = dy*e2z-dz*e2y, py = dz*e2x-dx*e2z, pz = dx*e2y-dy*e2x, det = e1x*px+e1y*py+e1z*pz; if (det > -1e-10 && det < 1e-10) continue; const inv = 1/det, sx = ox-T[q], sy = oy-T[q+1], sz = oz-T[q+2], u = (sx*px+sy*py+sz*pz)*inv; if (u < 0 || u > 1) continue;
        const rx = sy*e1z-sz*e1y, ry = sz*e1x-sx*e1z, rz = sx*e1y-sy*e1x, v = (dx*rx+dy*ry+dz*rz)*inv; if (v < 0 || u + v > 1) continue; const t = (e2x*rx+e2y*ry+e2z*rz)*inv; if (t > 1e-4 && t < best) { best = t; hI = idx[i]; back = det < 0; if (any) return true; } } }
      else { stack[sp++] = l; stack[sp++] = l + 1; } }
    hT = best; return hI >= 0; }
  // fixed ray set per voxel (jittered by voxel index) so direct and bounce passes agree
  const dirs = new Float32Array(RAYS * 3); const setDirs = i => { const r = ((i * 2654435761) >>> 0) / 4294967296, r2 = ((i * 1597334677) >>> 0) / 4294967296; for (let k = 0; k < RAYS; k++) { const y = 1 - 2 * ((k + r2) / RAYS), s = Math.sqrt(1 - y * y), a = 2.399963 * k + r * 6.283; dirs[k*3] = Math.cos(a) * s; dirs[k*3+1] = y; dirs[k*3+2] = Math.sin(a) * s; } };
  const add = (V, i, set, ch, e0, e1, x, y, z) => { const o = i * 36 + set * 12 + ch * 4; V[o] += e1 * x; V[o+1] += e1 * y; V[o+2] += e1 * z; V[o+3] += e0; };
  const e = new Float32Array(9);
  function sample(x, y, z, nX, nY, nZ) { // irradiance of all 3 sets at a surface
    const fx = Math.min(nx - 1.001, Math.max(0, (x - G.x0) / G.s - .5)), fy = Math.min(ny - 1.001, Math.max(0, (y - G.y0) / G.s - .5)), fz = Math.min(nz - 1.001, Math.max(0, (z - G.z0) / G.s - .5)), X = fx | 0, Y = fy | 0, Z = fz | 0; e.fill(0);
    for (let c = 0; c < 8; c++) { const a = c & 1, b = c >> 1 & 1, d = c >> 2, w = (a ? fx - X : 1 - fx + X) * (b ? fy - Y : 1 - fy + Y) * (d ? fz - Z : 1 - fz + Z); if (w < 1e-4) continue; const o = (X + a + nx * (Y + b + ny * (Z + d))) * 36;
      for (let s = 0; s < 3; s++) for (let ch = 0; ch < 3; ch++) { const q = o + s * 12 + ch * 4; e[s*3+ch] += w * (vol[q] * nX + vol[q+1] * nY + vol[q+2] * nZ + vol[q+3]); } }
    for (let k = 0; k < 9; k++) if (e[k] < 0) e[k] = 0; }
  const inside = (x, y, z) => x > G.x0 && x < -G.x0 && y > -.1 && y < 12.5 && z > G.z0 && z < -G.z0, W0 = Math.PI / RAYS, W1 = 2 * Math.PI / RAYS;
  const skyL = y => y > 0 ? .85 + .3 * (1 - y) : .12;
  parentPort.on('message', ({ name, a, b }) => {
    for (let i = a; i < b; i++) {
      if (name === 'ao') { const f = i / A.h | 0, z = A.z0 + ((i % A.h) + .5) * .05; for (let x = 0; x < A.w; x++) { const px = A.x0 + (x + .5) * .05; let s = 0; const R = 56, r = ((x * 73856093 ^ i * 19349663) >>> 0) % 1000 / 1000;
          for (let k = 0; k < R; k++) { const u = (k + .5) / R, q = Math.sqrt(u), an = 2.399963 * k + r * 6.283; if (trace(px, f * 4 + .035, z, q * Math.cos(an), Math.sqrt(1 - u), q * Math.sin(an), 1.1, false)) s += Math.pow(hT / 1.1, .7); else s += 1; }
          ao[(f * A.h + i % A.h) * A.w + x] = Math.round(255 * Math.min(1, .12 + .88 * s / R)); } continue; }
      const X = i % nx, Y = (i / nx | 0) % ny, Z = i / (nx * ny) | 0, x = G.x0 + (X + .5) * G.s, y = G.y0 + (Y + .5) * G.s, z = G.z0 + (Z + .5) * G.s; setDirs(i);
      if (name === 'direct') { let bk = 0; for (let k = 0; k < 36; k++) direct[i*36+k] = 0;
        for (let k = 0; k < RAYS; k++) { const dx = dirs[k*3], dy = dirs[k*3+1], dz = dirs[k*3+2]; if (trace(x, y, z, dx, dy, dz, 200, false)) { if (back && hT < 3) bk++; } else { const L = skyL(dy); for (let c = 0; c < 3; c++) add(direct, i, 0, c, W0 * L, W1 * L, dx, dy, dz); } }
        bad[i] = bk > RAYS * .3 ? 1 : 0;
        for (const l of lamps) { let dx = l.p[0] - x, dy = l.p[1] - y, dz = l.p[2] - z; const d = Math.hypot(dx, dy, dz); if (d > 14 || d < 1e-3) continue; dx /= d; dy /= d; dz /= d; let I = 1; if (l.kind === 'down') { const c = Math.max(0, dy); I = .06 + 1.5 * c * c * c; }
          if (d > .3 && trace(x, y, z, dx, dy, dz, d - .16, true)) continue; const E = I / Math.max(l.kind === 'down' ? 1.1 : .5, d * d); for (let c = 0; c < 3; c++) add(direct, i, 2, c, E * .25 * l.c[c], E * (.24 + .26 * Math.min(1, Math.max(0, (d - .4) / .9))) * l.c[c], dx, dy, dz); } }
      else { const o = i * 36; for (let k = 0; k < 36; k++) nxt[o+k] = direct[o+k];
        for (let k = 0; k < RAYS; k++) { const dx = dirs[k*3], dy = dirs[k*3+1], dz = dirs[k*3+2]; if (!trace(x, y, z, dx, dy, dz, 200, false) || back) continue; const h = hI, t = hT, q = h * 9;
          let nX = (T[q+4]-T[q+1])*(T[q+8]-T[q+2])-(T[q+5]-T[q+2])*(T[q+7]-T[q+1]), nY = (T[q+5]-T[q+2])*(T[q+6]-T[q])-(T[q+3]-T[q])*(T[q+8]-T[q+2]), nZ = (T[q+3]-T[q])*(T[q+7]-T[q+1])-(T[q+4]-T[q+1])*(T[q+6]-T[q]); const l = Math.hypot(nX, nY, nZ) || 1; nX /= l; nY /= l; nZ /= l;
          const hx = x + dx*t, hy = y + dy*t, hz = z + dz*t, ins = inside(hx, hy, hz); if (ins) sample(hx + nX*.27, hy + nY*.27, hz + nZ*.27, nX, nY, nZ); else { e.fill(0); const s = 2.2 * (.5 + .5 * nY); e[0] = e[1] = e[2] = s; }
          const cs = nX*SUN[0] + nY*SUN[1] + nZ*SUN[2]; if (cs > 0 && !trace(hx + nX*.01, hy + nY*.01, hz + nZ*.01, SUN[0], SUN[1], SUN[2], 120, true)) { e[3] += cs; e[4] += cs; e[5] += cs; }
          for (let s = 0; s < 3; s++) for (let c = 0; c < 3; c++) { const L = e[s*3+c] * alb[h*3+c] / 255 / Math.PI; if (L > 0) add(nxt, i, s, c, W0 * L, W1 * L, dx, dy, dz); } } }
    }
    parentPort.postMessage(1); });
}
