import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Geometry kit. Everything static is baked into one mesh per (zone, material).
// All UVs are in METRES, so a material's texture.repeat decides its real-world size.
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

export function boxUV(g) {                      // world-scale box projection
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ny >= nx && ny >= nz) { uv[i*2] = x; uv[i*2+1] = z; }
    else if (nx >= nz) { uv[i*2] = z; uv[i*2+1] = y; }
    else { uv[i*2] = x; uv[i*2+1] = y; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

export class Kit {
  constructor(M) {
    this.M = M; this.batches = new Map(); this.colliders = []; this.surfaces = []; this.ramps = [];
    this.lamps = []; this.interactives = []; this.updaters = []; this.dynamic = new THREE.Group();
    this.mirrors = []; this._zone = 'misc'; this._st = [new THREE.Matrix4()]; this.cache = new Map();
  }
  mat(m) { if (typeof m !== 'string') return m; const r = this.M[m]; if (!r) { console.warn('no material', m); return this.M.whiteWall; } return r; }
  zone(z) { this._zone = z; return this; }
  // ---- transform stack: rotations are about Y, radians
  at(x, y, z, ry, fn) {
    _q.setFromEuler(_e.set(0, ry || 0, 0));
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
    this._st.push(this.top.clone().multiply(m)); fn(this); this._st.pop();
  }
  get top() { return this._st[this._st.length - 1]; }
  world(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.top); }
  // ---- raw geometry. o: {rx,ry,rz,sx,sy,sz, solid}
  geo(mat, g, x = 0, y = 0, z = 0, o = {}) {
    mat = this.mat(mat);
    _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0));
    _m.compose(_p.set(x, y, z), _q, _s.set(o.sx || 1, o.sy || 1, o.sz || 1)).premultiply(this.top);
    g = g.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) boxUV(g);
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    g.morphAttributes = {}; g.applyMatrix4(_m);
    const key = this._zone + '|' + mat.uuid;
    let b = this.batches.get(key); if (!b) this.batches.set(key, b = { zone: this._zone, mat, geos: [] });
    b.geos.push(g);
    if (o.solid) { g.computeBoundingBox(); const bb = g.boundingBox;
      this.colliders.push([bb.min.x, bb.max.x, bb.min.y, bb.max.y, bb.min.z, bb.max.z]); }
    return this;
  }
  _c(key, make) { let g = this.cache.get(key); if (!g) this.cache.set(key, g = make()); return g; }
  // Box: x,z = centre, y = BOTTOM. o.r = rounded edge radius (cushions, soft edges), o.seg = smoothness
  box(mat, w, h, d, x, y, z, o = {}) {
    let g;
    if (o.r) { const r = Math.min(o.r, w/2-1e-4, h/2-1e-4, d/2-1e-4), s = o.seg || 2;
      g = this._c(`rb${w},${h},${d},${r},${s}`, () => boxUV(new RoundedBoxGeometry(w, h, d, s, r))); }
    else g = this._c(`b${w},${h},${d}`, () => boxUV(new THREE.BoxGeometry(w, h, d)));
    return this.geo(mat, g, x, y + h/2, z, o);
  }
  // Cylinder / cone: r0 = bottom radius, r1 = top radius, y = BOTTOM
  cyl(mat, r0, r1, h, x, y, z, o = {}) {
    const s = o.seg || 24;
    const g = this._c(`c${r0},${r1},${h},${s},${o.open?1:0}`, () => {
      const g = new THREE.CylinderGeometry(r1, r0, h, s, 1, !!o.open), uv = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position, R = Math.max(r0, r1);
      for (let i = 0; i < uv.count; i++) if (Math.abs(n.getY(i)) > .99) uv.setXY(i, p.getX(i), p.getZ(i)); else uv.setXY(i, uv.getX(i) * 6.283 * R, uv.getY(i) * h);
      return g; });
    return this.geo(mat, g, x, y + h/2, z, o);
  }
  // Rod between two points
  rod(mat, r, ax, ay, az, bx, by, bz, o = {}) {
    const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz), d = b.clone().sub(a), L = d.length();
    const g = new THREE.CylinderGeometry(o.r1 ?? r, r, L, o.seg || 10); const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6.283 * r, uv.getY(i) * L);
    g.applyQuaternion(_q.setFromUnitVectors(_p.set(0, 1, 0), d.normalize()));
    return this.geo(mat, g, (ax+bx)/2, (ay+by)/2, (az+bz)/2);
  }
  // Smooth tube through points [[x,y,z],...]
  tube(mat, pts, r, o = {}) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), !!o.closed, 'catmullrom', o.tension ?? .5);
    return this.geo(mat, new THREE.TubeGeometry(c, o.tseg || pts.length * 6, r, o.seg || 8, !!o.closed));
  }
  // Sphere / ellipsoid centred at x,y,z
  ball(mat, r, x, y, z, o = {}) { const s = o.seg || 20;
    return this.geo(mat, this._c(`s${r},${s}`, () => new THREE.SphereGeometry(r, s, Math.max(6, s * .6 | 0))), x, y, z, o); }
  // Lathe: profile [[radius, y], ...] bottom to top. Great for vases, bowls, basins, toilets, lamps.
  lathe(mat, prof, x, y, z, o = {}) {
    return this.geo(mat, new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), o.seg || 28), x, y, z, o); }
  // Extruded outline: pts [[x,y],...] in the XY plane, extruded by depth along +Z, centred on z. o.bevel. o.flat = lay it flat (outline in XZ, y = bottom)
  extrude(mat, pts, depth, x, y, z, o = {}) {
    const sh = pts instanceof THREE.Shape ? pts : new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
    const b = o.bevel || 0;
    let g = new THREE.ExtrudeGeometry(sh, { depth: depth - 2*b, bevelEnabled: !!b, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 2, curveSegments: o.seg || 16 });
    g.translate(0, 0, -(depth - 2*b)/2);
    if (o.flat) { g.rotateX(Math.PI/2); g.translate(0, depth/2, 0); }
    return this.geo(mat, boxUV(g), x, y, z, o);
  }
  // Flat rectangle w x h, centre x,y,z, facing +Z before rotation. UV 0..1 (for pictures/screens) unless o.metres
  plane(mat, w, h, x, y, z, o = {}) { const g = new THREE.PlaneGeometry(w, h); if (o.metres) boxUV(g); return this.geo(mat, g, x, y, z, o); }
  // ---- collision (local coords): block a box so the visitor can't walk through it
  solid(x0, x1, z0, z1, h = 1, y0 = 0) {
    const b = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y0 + h, z1)).applyMatrix4(this.top);
    this.colliders.push([b.min.x, b.max.x, b.min.y, b.max.y, b.min.z, b.max.z]); return this;
  }
  // Extra walkable flat surface (platforms, decks)
  floor(x0, x1, z0, z1, y) { const b = new THREE.Box3(new THREE.Vector3(x0, y, z0), new THREE.Vector3(x1, y, z1)).applyMatrix4(this.top);
    this.surfaces.push([b.min.x, b.max.x, b.min.z, b.max.z, b.max.y]); return this; }
  // ---- light. Lamps are BAKED into a light volume (no runtime cost). I in candela-ish units.
  // kind: 'point' (all round) | 'down' (downlight). Always also model the visible glowing fitting with an M.glow* material.
  lamp(x, y, z, I = 8, color = 'warm', kind = 'point') {
    const p = this.world(x, y, z), c = color === 'warm' ? [1, .80, .58] : color === 'white' ? [1, .94, .86] : color;
    this.lamps.push({ p: [p.x, p.y, p.z], c: c.map(v => v * I), kind }); return this;
  }
  // Recessed ceiling downlight; y = ceiling height in local coords
  downlight(x, y, z, I = 9, color = 'white') {
    this.cyl('blackMetal', .055, .055, .012, x, y - .012, z, { seg: 16 });
    this.cyl('glowWarm', .04, .04, .004, x, y - .016, z, { seg: 14 });
    return this.lamp(x, y - .12, z, I, color, 'down');
  }
  // Glowing LED strip between two points (axis-aligned), with baked light along it
  strip(ax, ay, az, bx, by, bz, I = 2, mat = 'glowWarm', th = .015) {
    const L = Math.hypot(bx-ax, by-ay, bz-az), n = Math.max(1, Math.round(L / 1.2));
    this.box(mat, Math.max(th, Math.abs(bx-ax)), Math.max(th, Math.abs(by-ay)), Math.max(th, Math.abs(bz-az)), (ax+bx)/2, Math.min(ay, by), (az+bz)/2);
    for (let i = 0; i < n; i++) { const t = (i + .5) / n; this.lamp(ax+(bx-ax)*t, ay+(by-ay)*t, az+(bz-az)*t, I); }
    return this;
  }
  // Real mirror, facing +Z before ry. Only renders reflections while the visitor is in `room`.
  mirror(w, h, x, y, z, ry, room) { const p = this.world(x, y, z), f = this.world(x + Math.sin(ry||0), y, z + Math.cos(ry||0)).sub(p);
    this.mirrors.push({ w, h, p, ry: Math.atan2(f.x, f.z), room }); return this; }
  // Something the visitor can use (E / tap). fn runs on use; label may be a string or () => string
  interact(x, y, z, r, label, fn) { this.interactives.push({ p: this.world(x, y, z), r, label, fn }); return this; }
  // Moving objects: add a THREE.Object3D in LOCAL coords; it keeps its own mesh (use sparingly)
  add(obj) { const g = new THREE.Group(); g.applyMatrix4(this.top); g.add(obj); g.userData.zone = this._zone; this.dynamic.add(g); return obj; }
  update(fn) { this.updaters.push(fn); return this; }          // fn(dt, t, player)
  // Many copies of one thing: list of THREE.Matrix4 in local coords
  instances(mat, geo, mats) { const im = new THREE.InstancedMesh(geo, this.mat(mat), mats.length); mats.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = im.receiveShadow = true; this.add(im); return im; }

  finish(scene) {
    const meshes = [];
    for (const b of this.batches.values()) {
      const g = b.geos.length > 1 ? mergeGeometries(b.geos, false) : b.geos[0];
      if (!g) { console.error('merge failed', b.zone, b.mat.name); continue; }
      const m = new THREE.Mesh(g, b.mat); m.name = b.zone + ':' + b.mat.name; m.userData.zone = b.zone;
      const see = b.mat.transparent || b.mat.userData.noShadow;
      m.castShadow = !see; m.receiveShadow = !b.mat.userData.glow; m.matrixAutoUpdate = false;
      if (b.mat.transparent) m.renderOrder = b.mat.userData.order || 2;
      scene.add(m); meshes.push(m);
    }
    this.batches.clear(); scene.add(this.dynamic); return meshes;
  }
}
