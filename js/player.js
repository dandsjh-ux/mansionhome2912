import * as THREE from 'three';
export class Player {
  constructor(cam, kit, dom) { this.cam = cam; this.kit = kit; this.dom = dom; this.pos = new THREE.Vector3(1, 0, 14); this.yaw = 0; this.pitch = 0; this.vel = new THREE.Vector3(); this.vy = 0; this.keys = {}; this.stick = [0, 0]; this.enabled = false; this.eye = 1.65; this.bob = 0; this.r = .26;
    addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; this.keys[e.code] = true; if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code) && this.enabled) e.preventDefault(); });
    addEventListener('keyup', e => this.keys[e.code] = false); addEventListener('blur', () => this.keys = {});
  }
  look(dx, dy, k = .0022) { this.yaw -= dx * k; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * k)); }
  ground(x, z, y) { let g = -50; const k = this.kit;
    for (const s of k.surfaces) if (x >= s[0] && x <= s[1] && z >= s[2] && z <= s[3] && s[4] <= y + .5 && s[4] > g) g = s[4];
    for (const r of k.ramps) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) { const h = r.y0 + (r.y1 - r.y0) * (z - r.z0) / (r.z1 - r.z0); if (h <= y + .5 && h > g) g = h; }
    return g; }
  hit(x, z, y) { const R = this.r; for (const c of this.kit.colliders) if (c[3] > y + .32 && c[2] < y + 1.7 && x + R > c[0] && x - R < c[1] && z + R > c[4] && z - R < c[5]) return true; return false; }
  teleport(x, y, z, yaw = 0, pitch = 0) { this.pos.set(x, y, z); this.yaw = yaw; this.pitch = pitch; this.vy = 0; this.vel.set(0, 0, 0); }
  step(dt) {
    const k = this.keys; let f = 0, s = 0;
    if (this.enabled) { f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) - this.stick[1]; s = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + this.stick[0]; }
    const L = Math.hypot(f, s); if (L > 1) { f /= L; s /= L; }
    const sp = (k.ShiftLeft || k.ShiftRight) ? 5.6 : 3.0, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    const tx = (-sn * f + cs * s) * sp, tz = (-cs * f - sn * s) * sp, a = Math.min(1, dt * 11);
    this.vel.x += (tx - this.vel.x) * a; this.vel.z += (tz - this.vel.z) * a;
    const p = this.pos, n = Math.max(1, Math.ceil(Math.hypot(this.vel.x, this.vel.z) * dt / .12));
    for (let i = 0; i < n; i++) { const dx = this.vel.x * dt / n, dz = this.vel.z * dt / n, stuck = this.hit(p.x, p.z, p.y);
      const ok = (x, z) => (stuck || !this.hit(x, z, p.y)) && this.ground(x, z, p.y) > p.y - 1.2;
      if (ok(p.x + dx, p.z)) p.x += dx; else this.vel.x = 0; if (ok(p.x, p.z + dz)) p.z += dz; else this.vel.z = 0; }
    const g = this.ground(p.x, p.z, p.y);
    if (g > p.y) p.y += (g - p.y) * Math.min(1, dt * 14); else if (p.y - g < .3) { p.y += (g - p.y) * Math.min(1, dt * 14); this.vy = 0; } else { this.vy -= 9.8 * dt; p.y = Math.max(g, p.y + this.vy * dt); }
    const v = Math.hypot(this.vel.x, this.vel.z); this.bob += v * dt * 2.1;
    this.cam.position.set(p.x, p.y + this.eye + Math.sin(this.bob * 2) * .012 * Math.min(1, v / 3), p.z);
    this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
