// Phone and tablet controls: a stick that appears under your left thumb, a speed slider on the edge,
// and Fire, Boost and Rocket under your right thumb. Also keeps the game full screen where the phone allows it.
import { $ } from './hud.js?v=30';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Touch {
  // on: { rocket(), power(), used(name) }
  constructor(on) {
    this.sx = this.sy = 0; this.fire = this.boost = false; this.thr = 0.6; this.on = on; this.id = null;
    const zone = $('steer'), stick = $('stick'), knob = $('knob');
    // ---------- steering: put a thumb down anywhere on the left and drag ----------
    const reach = () => stick.offsetWidth * 0.47; // drag this far for full deflection
    const draw = () => { const r = reach(); stick.style.transform = `translate(${this.bx - this.rx}px,${this.by - this.ry}px)`; knob.style.transform = `translate(${this.sx * r}px,${this.sy * r}px)`; };
    const move = e => {
      const r = reach(); let dx = e.clientX - this.bx, dy = e.clientY - this.by; const l = Math.hypot(dx, dy);
      if (l > r * 1.3) { const k = (l - r * 1.3) / l; this.bx += dx * k; this.by += dy * k; } // the stick trails a thumb that wanders off, so turning back is instant
      const m = Math.max(l, r); this.sx = dx / m; this.sy = dy / m; if (l > r * 0.4) on.used('steer'); draw();
    };
    zone.addEventListener('pointerdown', e => {
      if (this.id !== null) return; this.id = e.pointerId; zone.setPointerCapture(e.pointerId); this.layout(); const h = stick.offsetWidth / 2;
      this.bx = clamp(e.clientX, h * 0.8, innerWidth); this.by = clamp(e.clientY, h * 0.8, innerHeight - h * 0.8); stick.classList.add('on'); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === this.id) move(e); });
    const end = e => { if (e.pointerId === this.id) this.release(); }; zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    this.draw = draw;
    // ---------- on foot: drag anywhere on the right to look, also with the thumb that is firing ----------
    const look = $('look'), eyes = new Map(); const eye = e => { const p = eyes.get(e.pointerId); if (!p) return; const k = 720 / Math.max(360, innerHeight) * 1.9; on.look((e.clientX - p[0]) * k, (e.clientY - p[1]) * k); p[0] = e.clientX; p[1] = e.clientY; };
    for (const z of [look, $('fire')]) { z.addEventListener('pointerdown', e => { if (!on.foot()) return; eyes.set(e.pointerId, [e.clientX, e.clientY]); if (z === look) z.setPointerCapture(e.pointerId); }); z.addEventListener('pointermove', eye); for (const n of ['pointerup', 'pointercancel']) z.addEventListener(n, e => eyes.delete(e.pointerId)); }
    // ---------- speed slider ----------
    const tz = $('throttle-zone'), set = e => { const r = tz.getBoundingClientRect(), k = $('throttle-knob').offsetHeight; this.thr = clamp(1 - (e.clientY - r.top - k / 2) / (r.height - k), 0, 1); this.put(); };
    tz.addEventListener('pointerdown', e => { tz.setPointerCapture(e.pointerId); tz.classList.add('on'); set(e); }); tz.addEventListener('pointermove', e => { if (tz.classList.contains('on')) set(e); });
    for (const n of ['pointerup', 'pointercancel']) tz.addEventListener(n, () => tz.classList.remove('on'));
    // ---------- fire and boost: hold either, or slide from one onto the other to do both ----------
    const held = { fire: new Set(), boost: new Set() }, btn = { fire: $('fire'), boost: $('boost-btn') };
    const over = (b, e) => { const r = b.getBoundingClientRect(); return Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < r.width / 2 + 6; };
    const press = (k, id, v) => { held[k][v ? 'add' : 'delete'](id); this[k] = held[k].size > 0; btn[k].classList.toggle('on', this[k]); if (v) on.used(k); };
    for (const k in btn) {
      const b = btn[k], other = k === 'fire' ? 'boost' : 'fire', off = e => { press(k, e.pointerId, false); press(other, e.pointerId, false); };
      b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); press(k, e.pointerId, true); }); b.addEventListener('pointermove', e => { if (held[k].has(e.pointerId)) press(other, e.pointerId, !on.foot() && over(btn[other], e)); });
      b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
    }
    this.clear = () => { for (const k in held) { held[k].clear(); this[k] = false; btn[k].classList.remove('on'); } };
    for (const [id, go] of [['rocket-btn', () => on.rocket()], ['power-btn', () => on.power()], ['bash-btn', () => on.bash()]]) { const rk = $(id); rk.addEventListener('pointerdown', e => { e.preventDefault(); rk.classList.add('on'); go(); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) rk.addEventListener(n, () => rk.classList.remove('on')); }
    addEventListener('resize', () => { if (this.id === null) this.release(); this.put(); });
  }
  // where the stick rests when nobody is touching it
  layout() { const s = $('stick'), z = $('steer').getBoundingClientRect(); this.rx = z.left + s.offsetLeft + s.offsetWidth / 2; this.ry = z.top + s.offsetTop + s.offsetHeight / 2; }
  release() { this.id = null; this.sx = this.sy = 0; this.layout(); this.bx = this.rx; this.by = this.ry; $('stick').classList.remove('on'); this.draw(); }
  put() { const t = $('throttle-zone'), k = $('throttle-knob'), h = t.clientHeight - k.offsetHeight; k.style.transform = `translateY(${(1 - this.thr) * h}px)`; $('throttle-fill').style.height = this.thr * h + k.offsetHeight / 2 + 'px'; }
  reset() { this.release(); this.clear(); this.put(); }
}

// ---------- full screen ----------
const root = document.documentElement, element = () => document.fullscreenElement || document.webkitFullscreenElement;
export const canFullscreen = () => !!(root.requestFullscreen || root.webkitRequestFullscreen) && document.fullscreenEnabled !== false;
export const isFullscreen = () => !!element() || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || !!navigator.standalone;
let busy = false, refused = 0;
export async function goFullscreen() {
  if (busy || refused > 1 || isFullscreen() || !canFullscreen()) return; busy = true;
  try { await (root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen()); refused = 0; try { await screen.orientation?.lock?.('landscape'); } catch (e) { /* tablets may refuse to lock */ } } catch (e) { refused++; }
  busy = false;
}
export function leaveFullscreen() { if (element()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); }
// Browsers only allow full screen from a tap, so any tap brings it on, and back again if a stray swipe closed it.
export function stayFullscreen(wanted) {
  const tap = e => { if (wanted() && !e.target.closest?.('input, select, #fullscreen')) goFullscreen(); };
  for (const n of ['pointerup', 'click']) document.addEventListener(n, tap, true);
}
