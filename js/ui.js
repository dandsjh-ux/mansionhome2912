import { PLACES } from './views.js';
const $ = s => document.querySelector(s), h = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
export function makeUI(ctx) {
  const root = $('#ui'), bar = $('#bar'), steps = ['shell', 'grounds', 'floor1', 'floor2', 'floor3'], words = { shell: 'Pouring the floors and walls', grounds: 'Filling the pool', floor1: 'Setting the tables', floor2: 'Making the beds', floor3: 'Racking the billiard balls' };
  let app, open = false, locked = false, started = false, toastT;
  const progress = p => { $('#loadword').textContent = words[p] || 'Switching on the lights'; bar.style.transform = `scaleX(${(steps.indexOf(p) + 1) / 7})`; };
  function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2600); }
  function menu(on) { open = on; $('#rooms').classList.toggle('on', on); $('#rooms').inert = !on; $('#bRooms').setAttribute('aria-expanded', on); if (on) { document.exitPointerLock?.(); $('#rooms button').focus({ preventScroll: true }); } }
  // the guide stays until you have really walked a little, or press Got it
  let guideT = 0, from = null; const guide = on => { $('#guide').classList.toggle('on', on); $('#guide').inert = !on; clearInterval(guideT); if (!on) return; from = null; let s = 0;
    guideT = setInterval(() => { const p = app.player.pos; if (!from) from = p.clone(); s++; if (s > 9 && p.distanceTo(from) > 5) guide(false); }, 1000); };
  function begin() { const first = !started; if (!started) { started = true; document.body.classList.add('in'); app.setDrone(false); } $('#start').inert = true; if (first) guide(true); }
  function grab() { if (!app.touch) { try { const r = app.renderer.domElement.requestPointerLock(); r?.catch?.(() => {}); } catch (e) {} } }
  function go(p) { begin(); app.player.teleport(p[1], p[2], p[3], p[4] * Math.PI / 180, p[5] * Math.PI / 180); menu(false); if (!locked) grab(); }
  return {
    progress, toast, hide() { root.remove(); },
    room(n) { const e = $('#room'); if (e && e.textContent !== n) { e.textContent = n; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); } },
    mode(n) { document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === n)); },
    quality(q) { const b = $('#bQual'); if (b) b.textContent = q === 'low' ? 'Fast' : 'Fine'; },
    drone(on) { document.body.classList.toggle('in', !on); },
    prompt(t) { const e = $('#prompt'); if (!e) return; if (t) $('#ptext').textContent = t; e.classList.toggle('on', !!t); },
    ready(errors) { bar.style.transform = 'scaleX(1)'; document.body.classList.add('ready'); $('#start').inert = false; if (errors.length) console.warn(errors); },
    bind(a) {
      app = a; const dom = app.renderer.domElement; $('#start').inert = true; $('#rooms').inert = true; $('#guide').inert = true;
      const st = PLACES[0][1][0]; app.player.teleport(st[1], st[2], st[3], st[4] * Math.PI / 180, st[5] * Math.PI / 180);   // everyone starts outside, on the path
      $('#gotit').onclick = () => { guide(false); grab(); }; $('#bHelp').onclick = () => guide(!$('#guide').classList.contains('on'));
      this.quality(app.quality); if (app.touch) document.body.classList.add('touch');
      const list = $('#places'); for (const [t, ps] of PLACES) { const s = h('section'); s.append(h('h2', '', t)); const u = h('ul'); for (const p of ps) { const b = h('button', '', p[0]); b.onclick = () => go(p); const l = h('li'); l.append(b); u.append(l); } s.append(u); list.append(s); }
      $('#enter').onclick = () => { go(PLACES[0][1][0]); };
      $('#tour').onclick = () => { begin(); menu(true); };
      $('#bRooms').onclick = () => menu(!open); $('#closeRooms').onclick = () => menu(false);
      $('#bFly').onclick = () => { app.setDrone(true); started = false; $('#start').inert = false; menu(false); guide(false); document.exitPointerLock?.(); };
      $('#bQual').onclick = () => app.setQuality(app.quality === 'low' ? 'high' : 'low');
      $('#prompt').onclick = () => app.use();
      document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { if (b.dataset.mode !== app.mode) app.setMode(b.dataset.mode); });
      document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === dom; document.body.classList.toggle('locked', locked); });
      addEventListener('mousemove', e => { if (locked) app.player.look(Math.max(-120, Math.min(120, e.movementX)), Math.max(-120, Math.min(120, e.movementY))); });
      addEventListener('keydown', e => { if (e.repeat || e.ctrlKey || e.metaKey) return; const k = e.code;
        if (k === 'Escape' && open) return menu(false); if (!started) return;
        if (k === 'KeyH') guide(!$('#guide').classList.contains('on')); if (k === 'KeyE' || k === 'KeyF') app.use(); if (k === 'KeyM' || k === 'Tab') { if (k === 'Tab' && open) return; e.preventDefault(); menu(!open); }
        const m = { Digit1: 'day', Digit2: 'dusk', Digit3: 'night' }[k]; if (m && m !== app.mode) app.setMode(m); });
      // mouse: click to look around; also works by dragging if pointer lock is refused
      const ptr = new Map(); let joy = null;
      dom.addEventListener('pointerdown', e => { if (!started) return; if (open) menu(false); dom.setPointerCapture?.(e.pointerId);
        if (e.pointerType === 'mouse') { if (locked) { app.use(); return; } grab(); }
        const side = e.pointerType !== 'mouse' && e.clientX < innerWidth * .4 && !joy; const p = { x: e.clientX, y: e.clientY, joy: side }; ptr.set(e.pointerId, p);
        if (side) { joy = p; p.ox = p.x; p.oy = p.y; const j = $('#joy'); j.style.left = p.x + 'px'; j.style.top = p.y + 'px'; j.classList.add('on'); } });
      dom.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p || locked) return;
        if (p.joy) { let dx = (e.clientX - p.ox) / 55, dy = (e.clientY - p.oy) / 55; const L = Math.max(1, Math.hypot(dx, dy)); dx /= L; dy /= L; app.player.stick = [dx, dy]; $('#joy i').style.transform = `translate(${dx * 34}px,${dy * 34}px)`; }
        else app.player.look((e.clientX - p.x) * 1.8, (e.clientY - p.y) * 1.8); p.x = e.clientX; p.y = e.clientY; });
      const up = e => { const p = ptr.get(e.pointerId); if (p?.joy) { joy = null; app.player.stick = [0, 0]; $('#joy').classList.remove('on'); $('#joy i').style.transform = ''; } ptr.delete(e.pointerId); };
      dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up); dom.addEventListener('contextmenu', e => e.preventDefault());
    },
  };
}
