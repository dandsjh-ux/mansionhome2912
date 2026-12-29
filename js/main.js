import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { U, loadGI, mixGI, roomLight } from './gi.js';
import { Kit } from './kit.js';
import { makeMaterials } from './materials.js';
import { MODES, SUN_DIR } from './modes.js';
import { ROOMS, roomAt, floorY } from './plan.js';
import { Player } from './player.js';
import { buildCity } from './city.js';
import { makeUI } from './ui.js';

const Q = new URLSearchParams(location.search), testing = Q.has('test');
const canvas = document.getElementById('c');
const touch = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.autoClear = false;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;

const scene = new THREE.Scene(), cityScene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(66, 1, .07, 420), cityCam = new THREE.PerspectiveCamera(66, 1, 4, 24000);
const M = makeMaterials(), kit = new Kit(M);
const env = { skyCube: { value: null }, time: { value: 0 }, mode: 'dusk', night: { value: 0 } };

// ---------- architectural glass: sky reflection by Fresnel, slight tint, no transmission pass
function glassMat(tint, body) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { sky: env.skyCube, k: { value: 1 }, body: { value: body }, tint: { value: new THREE.Color(tint) } },
    vertexShader: `varying vec3 wp, wn;
      void main(){ vec4 p = modelMatrix * vec4(position,1.); wp = p.xyz; wn = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `uniform samplerCube sky; uniform float k, body; uniform vec3 tint; varying vec3 wp, wn;
      void main(){ vec3 v = normalize(wp - cameraPosition), n = normalize(wn); if (dot(v, n) > 0.) n = -n;
        float f = .045 + .955 * pow(1. - max(dot(-v, n), 0.), 5.); f = min(f * 1.6, 1.) * k;
        vec3 r = reflect(v, n); vec3 c = min(texture(sky, vec3(-r.x, r.y, r.z)).rgb, vec3(6.));
        float a = 1. - (1. - f) * (1. - body);
        gl_FragColor = vec4(c * f + tint * body, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  m.name = 'glass'; m.userData.noShadow = true; return m;
}
M.glass = glassMat('#0c1416', .06); M.glassSmoke = glassMat('#08090a', .55);

// ---------- light: one sun with a frozen shadow map; everything else is the baked volume
const sun = new THREE.DirectionalLight(0xffffff, 1); sun.position.set(...SUN_DIR).multiplyScalar(90); sun.castShadow = true;
sun.shadow.mapSize.set(touch ? 2048 : 4096, touch ? 2048 : 4096); Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 40, bottom: -40, near: 5, far: 190 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; scene.add(sun, sun.target);

const ctx = { THREE, kit, M, ROOMS, floorY, env, scene, cityScene, touch, MODES };
const city = buildCity(cityScene, ctx);

const only = Q.get('only')?.split(',');
const ui = makeUI(ctx);
const parts = ['shell', 'grounds', 'floor1', 'floor2', 'floor3'], errors = [];
for (const p of parts) {
  if (only && !only.includes(p)) continue;
  ui.progress(p);
  await new Promise(r => setTimeout(r, 0));
  try { kit.zone(p); (await import(`./${p}.js`)).build(ctx); } catch (e) { errors.push(p + ': ' + e.message); console.error('[' + p + ']', e); kit._st.length = 1; }
}
const statics = kit.finish(scene);

// ---------- mirrors: live only while you are in the room
const mirrors = kit.mirrors.map(m => {
  const dull = new THREE.Mesh(new THREE.PlaneGeometry(m.w, m.h), M.mirrorDark); const live = new Reflector(new THREE.PlaneGeometry(m.w, m.h), { textureWidth: 1024, textureHeight: Math.min(1024, 1024 * m.h / m.w | 0) || 512, clipBias: .002, multisample: 2 });
  for (const o of [dull, live]) { o.position.copy(m.p); o.rotation.y = m.ry; scene.add(o); }
  const f = live.onBeforeRender; live.onBeforeRender = (r, s, c) => { const b = s.background; s.background = env.skyCube.value; const ac = r.autoClear; r.autoClear = true; f.call(live, r, s, c); r.autoClear = ac; s.background = b; };
  live.visible = false; return { ...m, dull, live };
});

// outdoor zones keep the sky as their reflection whatever room you are in
const outdoorMats = new Map();
scene.traverse(o => { if (!o.isMesh || !String(o.userData.zone || o.parent?.userData.zone || '').startsWith('out') || !o.material.isMeshStandardMaterial) return;
  if (!outdoorMats.has(o.material)) { const c = o.material.clone(); c.name = o.material.name; c.userData = { ...o.material.userData, src: o.material }; if (o.material.userData.uniforms) c.userData.uniforms = o.material.userData.uniforms; outdoorMats.set(o.material, c); }
  o.material = outdoorMats.get(o.material); });

const hasGI = Q.has('nogi') ? false : await loadGI(`assets/${Q.has('dev') ? 'dev_' : ''}gi.bin`, `assets/${Q.has('dev') ? 'dev_' : ''}ao.bin`);
const fill = new THREE.HemisphereLight(0xffffff, 0x8a8a88, hasGI ? 0 : 1.4); scene.add(fill);

// ---------- environment captures
const pmrem = new THREE.PMREMGenerator(renderer);
const skyRT = new THREE.WebGLCubeRenderTarget(touch ? 512 : 1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
const skyCam = new THREE.CubeCamera(4, 24000, skyRT); skyCam.position.set(0, 4, -14); env.skyCube.value = skyRT.texture;
const roomRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }); const roomCam = new THREE.CubeCamera(.1, 300, roomRT);
let skyEnv = null, probes = {}, curRoom, modeName;

function probeFor(room) {
  if (probes[room]) return probes[room];
  const r = ROOMS[room], y = floorY(r.f), pos = new THREE.Vector3((r.x0 + r.x1) / 2, y + 1.7, (r.z0 + r.z1) / 2);
  if (room === 'foyer' || room === 'landing' || room === 'topstair') pos.set(1, y + 1.7, room === 'landing' ? 1.5 : 4.5);
  const pb = U.pbOn.value; U.pbOn.value = 0; const bg = scene.background; scene.background = env.skyCube.value; const ac = renderer.autoClear; renderer.autoClear = true;
  const e = scene.environment; scene.environment = skyEnv.texture; M.glass.uniforms.k.value = 0;
  mirrors.forEach(m => { m.live.visible = false; m.dull.visible = true; });
  roomCam.position.copy(pos); roomCam.update(renderer, scene);
  renderer.autoClear = ac; scene.background = bg; scene.environment = e; U.pbOn.value = pb;
  const rt = pmrem.fromCubemap(roomRT.texture);
  const top = room === 'foyer' ? 7.6 : y + 3.6;
  return probes[room] = { rt, pos, min: new THREE.Vector3(r.x0, y, r.z0), max: new THREE.Vector3(r.x1, top, r.z1) };
}
function enterRoom(room) {
  if (room === curRoom) return; curRoom = room;
  const r = room && ROOMS[room], indoors = r && !r.outdoor; cull(room, null);
  if (indoors) { const p = probeFor(room); scene.environment = p.rt.texture; U.pbOn.value = 1; U.pbMin.value.copy(p.min); U.pbMax.value.copy(p.max); U.pbPos.value.copy(p.pos); }
  else { scene.environment = skyEnv.texture; U.pbOn.value = 0; }
  M.glass.uniforms.k.value = M.glassSmoke.uniforms.k.value = indoors ? .12 : 1;
  mirrors.forEach(m => { const on = m.room === room; m.live.visible = on; m.dull.visible = !on; });
  target.adapt = r && hasGI ? Math.max(indoors ? .6 : 1, Math.min(indoors ? 3 : 1.7, Math.pow((modeName === 'day' ? 2.7 : 1.9) / Math.max(.05, roomLight(r.x0, r.x1, floorY(r.f), floorY(r.f) + 3.6, r.z0, r.z1)), .6))) : 1; ui.room(r ? r.name : 'Garden');
}
// ---------- hide rooms that cannot be seen from where you stand
const SHUT = ['garage', 'pantry', 'powder', 'dressing', 'ensuite', 'famBath', 'bath2', 'guestBath', 'master', 'bed2', 'bed3', 'bed4', 'guest', 'gym'];
const BLIND = ['garage', 'powder', 'dressing', 'ensuite', 'famBath', 'bath2', 'guestBath'];   // no clear window to the outside
const STAIRS = ['foyer', 'landing', 'topstair'], zoneObjs = {};
scene.traverse(o => { const z = o.userData.zone; if (z && (ROOMS[z] || z === 'out:balcony' || z === 'out:roofdeck')) (zoneObjs[z] ||= []).push(o); });
const nearRoom = (r, p) => Math.abs(p.y - floorY(r.f)) < 2.5 && Math.hypot(Math.max(r.x0 - p.x, 0, p.x - r.x1), Math.max(r.z0 - p.z, 0, p.z - r.z1)) < 3.2;
function cull(room, feet, all) {
  const cur = ROOMS[room], inside = cur && !cur.outdoor, c = cam.position;
  for (const z in zoneObjs) { const k = z.replace('out:', ''), r = ROOMS[k]; let v = true;
    if (!all && k !== room && !(feet && nearRoom(r, feet))) {
      if (inside) { v = r.f === cur.f && !SHUT.includes(k);
        if (!v && STAIRS.includes(room)) v = STAIRS.includes(k) || k === 'corridor' || k === 'lounge';
        if (!v && ['corridor', 'lounge', 'family', 'sidehall'].includes(room)) v = STAIRS.includes(k); }
      else if (BLIND.includes(k)) v = false;
      else if (c.z > 8.5 && /^bed|^guest$/.test(k)) v = false;
      else if (c.z > 8.5 && c.x > -18 && k === 'master') v = false; }
    for (const o of zoneObjs[z]) o.visible = v; }
}
const target = { adapt: 1 }; let expo = 1;
function setMode(name) {
  modeName = env.mode = name; const m = MODES[name];
  env.night.value = m.city;
  sun.color.setRGB(...m.sun); sun.intensity = m.sunI; sun.visible = m.sunI > 0;
  const seen = new Set(); const glow = x => { if (x.userData?.glow && !seen.has(x)) { seen.add(x); x.emissiveIntensity = x.userData.glow * m.glow; } };
  for (const k in M) if (M[k].isMaterial) glow(M[k]); outdoorMats.forEach(glow);
  city.setMode(name, m); city.update(0, env.time.value);
  const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; const ac = renderer.autoClear; renderer.autoClear = true;
  skyCam.update(renderer, cityScene); renderer.autoClear = ac;
  skyEnv?.dispose(); skyEnv = pmrem.fromCubemap(skyRT.texture); renderer.toneMapping = tm;
  outdoorMats.forEach(c => { c.envMap = skyEnv.texture; c.needsUpdate = true; });
  for (const k in probes) probes[k].rt.dispose(); probes = {};
  mixGI(m); if (!hasGI) fill.intensity = name === 'day' ? 1.6 : .8;
  outdoorMats.forEach(c => c.envMapIntensity = m.garden || 1);
  // the sun's shadow map is drawn once, with every room present
  cull(null, null, true); renderer.shadowMap.needsUpdate = true; const smallRT = new THREE.WebGLRenderTarget(4, 4); scene.environment = skyEnv.texture; renderer.setRenderTarget(smallRT); renderer.render(scene, cam); renderer.setRenderTarget(null); smallRT.dispose();
  curRoom = undefined; ui.mode(name);
  kit.updaters.forEach(f => f.onMode?.(name, m));
}

// ---------- post
let composer, bloom, quality = Q.get('q') || localStorage.mh_quality || (touch ? 'low' : 'high');
function setupPost() {
  composer?.dispose(); composer = null; if (quality === 'low') return;
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); composer = new EffectComposer(renderer, rt);
  const a = new RenderPass(cityScene, cityCam); a.clear = true; const b = new RenderPass(scene, cam); b.clear = false; b.clearDepth = true;
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .28, .55, 1.0); composer.addPass(a); composer.addPass(b); composer.addPass(bloom); composer.addPass(new OutputPass());
}
let scale = 1;
function resize() { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, quality === 'low' ? 1 : 1.5) * scale;
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer?.setPixelRatio(pr); composer?.setSize(w, h); bloom?.resolution?.set(w / 2, h / 2);
  for (const c of [cam, cityCam]) { c.aspect = w / h; c.fov = w < h ? 78 : 66; c.updateProjectionMatrix(); } }
addEventListener('resize', resize); setupPost(); resize();

function draw() {
  cityCam.position.copy(cam.position); cityCam.quaternion.copy(cam.quaternion); if (cityCam.fov !== cam.fov) { cityCam.fov = cam.fov; cityCam.updateProjectionMatrix(); }
  const m = MODES[modeName]; expo += ((m.exposure * target.adapt) - expo) * (testing ? 1 : .05); renderer.toneMappingExposure = expo;
  if (composer) composer.render(); else { renderer.clear(); renderer.render(cityScene, cityCam); renderer.clearDepth(); renderer.render(scene, cam); }
}

// ---------- visitor
const player = new Player(cam, kit, canvas); let drone = !testing, dt0 = performance.now(), t = 0, near = null, slow = 0, frames = 0;
const app = { ctx, player, setMode, kit, scene, cam, renderer, draw, errors, statics, U, city, cityScene, enterRoom, mirrors, MODES, SUN_DIR,
  get mode() { return modeName; }, get quality() { return quality; }, get near() { return near; }, get drone() { return drone; }, touch,
  setQuality(q) { quality = q; localStorage.mh_quality = q; setupPost(); resize(); ui.quality(q); },
  setDrone(on) { drone = on; player.enabled = !on; ui.drone(on); if (!on) kit.interactives.length; },
  use() { if (near) near.fn(ctx, player); } , renderScaleUp() {} };
ctx.app = app; ui.bind(app);
setMode(Q.get('mode') || 'dusk'); 

function tick(dt) {
  t += dt; env.time.value = t;
  if (drone) { const a = -.55 + Math.sin(t * .05) * .75; const R = 40 + Math.sin(t * .037) * 6; // slow arc on the street side, towers behind the house, then round to the pool
    cam.position.set(Math.sin(a) * R + 2, 9 + Math.sin(t * .06) * 3.5, Math.cos(a) * R); cam.lookAt(1, 7.5, -8); }
  else player.step(dt);
  kit.updaters.forEach(f => f(dt, t, player)); city.update(dt, t);
  const p = cam.position; const rm = roomAt(p.x, drone ? 99 : player.pos.y + .3, p.z); enterRoom(rm); cull(rm, drone ? null : player.pos);
  if (!drone) { near = null; let bd = 1e9; const d = cam.getWorldDirection(new THREE.Vector3());
    for (const i of kit.interactives) { const v = i.p.clone().sub(p), L = v.length(); if (L > i.r + .6) continue; const c = v.dot(d) / (L || 1); if (c < .55 && L > .9) continue; const s = L - c; if (s < bd) { bd = s; near = i; } }
    ui.prompt(near && (typeof near.label === 'function' ? near.label() : near.label)); }
}
function loop(now) { requestAnimationFrame(loop); const raw = (now - dt0) / 1000; dt0 = now; const dt = Math.min(.05, raw); tick(dt); draw();
  // keep it smooth: drop resolution a little if the machine struggles
  if (++frames > 60 && raw < .5) { slow = slow * .97 + raw * .03; if (frames % 90 === 0) { if (slow > .030 && scale > .6) { scale -= .1; resize(); } else if (slow < .0155 && scale < 1) { scale = Math.min(1, scale + .05); resize(); } } } }

app.look = (x, y, z, yaw, pitch = 0) => { drone = false; player.teleport(x, y, z, yaw * Math.PI / 180, pitch * Math.PI / 180); cam.position.set(x, y + 1.65, z); cam.rotation.set(player.pitch, player.yaw, 0, 'YXZ'); };
app.tick = tick; app.cull = cull; window.__m = app;
if (testing) { ui.hide(); player.enabled = false; app.look(0, 0, 14, 0); window.__ready = true; }
else { tick(0); draw(); ui.ready(errors); requestAnimationFrame(n => { dt0 = n; loop(n); }); window.__ready = true; }
