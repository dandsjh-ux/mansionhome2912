// Screenshots: node tools/shot.mjs <outDir> [--mode=day|dusk|night] [--only=shell,floor1] [--nogi] [--q=low] name:x,y,z,yawDeg,pitchDeg ...
// y is the FLOOR height you stand on (0/4/8). yaw 0 looks north (-Z), 90 looks west (-X), 180 south, -90 east. Needs tools/serve.mjs running on 8830.
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
const require = createRequire(process.env.PPT || import.meta.url);
const pp = require('puppeteer-core'); const [out, ...a] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(a.filter(x => x.startsWith('--')).map(x => { const [k, v] = x.slice(2).split('='); return [k, v ?? '1']; })), views = a.filter(x => !x.startsWith('--'));
const b = await (pp.launch || pp.default.launch)({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--no-first-run'], defaultViewport: { width: +(opt.w || 1120), height: +(opt.h || 630) } });
const p = await b.newPage(); await p.evaluateOnNewDocument(() => { Element.prototype.requestPointerLock = () => Promise.resolve(); }); p.on('console', m => { if (['error', 'warn'].includes(m.type())) console.log('[' + m.type() + ']', m.text().slice(0, 600)); }); p.on('pageerror', e => console.log('[pageerror]', e.message));
await p.goto(`http://localhost:${opt.port || 8830}/?test&mode=${opt.mode || 'day'}${opt.only ? '&only=' + opt.only : ''}${opt.nogi ? '&nogi' : ''}${opt.dev ? '&dev' : ''}${opt.q ? '&q=' + opt.q : ''}`);
await p.waitForFunction('window.__ready', { timeout: 400000 });
for (const v of views) { const [n, c] = v.split(':'), q = c.split(',').map(Number);
  const info = await p.evaluate(q => { const m = window.__m; m.look(...q); m.renderer.info.autoReset = false; for (let i = 0; i < 3; i++) { m.player.enabled = false; const P = m.player.pos.clone(); m.tick(1/60); m.player.pos.copy(P); m.look(...q); m.renderer.info.reset(); m.draw(); } const i = m.renderer.info.render; return i.calls + ' calls, ' + (i.triangles / 1000 | 0) + 'k tris'; }, q);
  await p.screenshot({ path: path.join(out, n + '.jpg'), type: 'jpeg', quality: 86 }); console.log(n, info); }
await b.close();
