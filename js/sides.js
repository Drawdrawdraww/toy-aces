// Two sides of plastic soldiers, red and blue: who is on which, the two guns each man carries, and the part of the screen that goes with them.
// Hold the Fort (hold.js) and Air Raid (raid.js) are both built on this.
import * as THREE from 'three';
import { GUNS } from './guns.js?v=40';
import { $ } from './hud.js?v=40';

const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, _a = new V3(), _k = new THREE.Color(), write = (e, t) => { if (e._t !== t) { e._t = t; e.textContent = t; } };
export const SIDES = [null, { name: 'Red', hex: '#e2412f', ink: '#ff7566', plastic: [0.008, 0.95, 0.42] }, { name: 'Blue', hex: '#2f7fd6', ink: '#74b4ff', plastic: [0.600, 0.86, 0.43] }];
const IDX = Object.fromEntries(GUNS.map((g, i) => [g.k, i]));

export class Sides {
  // kits: what one can carry (name, line, guns, fast, rockets). store: where this player's choice is remembered
  constructor(A, kits, store) { this.A = A; this.G = A.G; this.S = A.field.S; this.K = kits; this.store = store; this.mates = []; this.kit = clamp(this.G.store.get(store, 1) | 0, 0, kits.length - 1); this.open = this.picked = false; this.listen(); }
  screen(on) { if (on) this.menu(); else { const Q = $('kits'); Q.classList.add('hidden'); Q._on = undefined; for (const m of this.mates) m.style.display = 'none'; } }

  // ---------- who plays for whom ----------
  // red and blue plastic, no two men quite the same
  paint(t, i) { const [h, s, l] = SIDES[t].plastic; return '#' + _k.setHSL(h, s + ((i * 5) % 7 - 3) * 0.012, l + ((i * 37) % 9 - 4) * 0.011).getHexString(); }
  people(extra = 0) { const h = [0, 0]; for (const m of this.A.men) if (!m.bot && !m.gone && m.team) h[m.team - 1]++; if (extra) h[extra - 1]++; return h; }
  bots(t) { return this.A.men.filter(m => m.bot && !m.gone && m.team === t); }


  // ---------- kits ----------
  give(m) { if (m === this.A.me && !window.__auto) m.kit = this.kit; else if (!m.pup) m.kit = this.choose(m); m.bag = this.K[m.kit || 0].guns.map(k => ({ gi: IDX[k], ammo: GUNS[IDX[k]].mag, left: k === 'bazooka' ? this.K[m.kit || 0].rockets - 1 : Infinity })); m.slot = 0; m.to = null; m.fresh = true; m.fast = this.K[m.kit || 0].fast || 1; }
  // the gun he is bringing up now
  arm(m) { if (m.pup) { m.gi = m.gi || 0; return; } if (m.to !== null && m.to !== undefined) { m.slot = m.to; m.to = null; } const b = m.bag[m.slot]; m.gi = b.gi; m.ammo = b.ammo; }
  spare(m) { return m.bag ? m.bag[m.slot].left : Infinity; }
  loaded(m) { if (m.bag) m.bag[m.slot].left--; }
  swap(m, s) { if (!m.alive || !m.bag || s === m.slot || m.swap > 0 || m.mel > 0) return false; m.bag[m.slot].ammo = m.ammo; m.to = s; m.rel = null; m.pump = 0; m.press = 0; m.swap = m.bot ? 0.26 : 0.18; if (m === this.A.me) { this.A.aimHold = false; this.G.sound.play('cloth', { vol: 0.4 }); } return true; }
  // before going in, or in the first moments of a life, the choice counts at once. Otherwise it is for next time
  pickKit(i) { const A = this.A, m = A.me; if (!this.K[i]) return; this.kit = i; this.G.store.set(this.store, i); this.open = false; if (m.alive) this.picked = true; this.G.sound.ui1('click', 0.5); if (m.alive && m.fresh && A.t - (m.born || 0) < 9) { this.give(m); m.swap = 0; A.equip(m); m.fresh = true; } this.cards(); }
  // what the team is short of
  choose(m) { const L = this.odds(m); for (const o of this.A.men) if (o !== m && o.team === m.team && !o.gone && o.kit !== undefined) L[o.kit] *= 0.52; let r = Math.random() * L.reduce((a, b) => a + b); for (let i = 0; i < 4; i++) if ((r -= L[i]) <= 0) return i; return 1; }

  // ---------- on screen ----------
  menu() {
    const A = this.A, row = $('kits').querySelector('.row'); row.textContent = ''; this.K.forEach((q, i) => { const b = document.createElement('button'), n = document.createElement('b'), l = document.createElement('small'), g = document.createElement('span'); b.type = 'button'; n.textContent = q.name; l.textContent = q.line; for (const k of q.guns) { const e = document.createElement('i'); e.style.setProperty('--g', `url(${A.badges[k].url})`); e.style.aspectRatio = A.badges[k].ar; g.append(e); } b.append(g, n, l); if (!this.G.isTouch) { const d = document.createElement('kbd'); d.textContent = i + 1; n.prepend(d); } b.onclick = e => { e.stopPropagation(); this.pickKit(i); }; row.append(b); }); this.cards();
  }
  // keys, and the two places on the screen that change guns
  listen() {
    const A = this.A; $('swap-btn').addEventListener('pointerdown', e => { e.preventDefault(); if (A.hold === this) this.other(); }); $('other-gun').addEventListener('pointerdown', e => { if (A.hold !== this) return; e.preventDefault(); e.stopPropagation(); this.other(); });
    addEventListener('keydown', e => { if (A.hold !== this || !A.on || A.over || !A.foot || e.repeat || e.target.tagName === 'INPUT') return; const n = /^Digit([1-4])$/.exec(e.code); if (n) { const i = n[1] - 1; if (!A.me.alive || this.open) this.pickKit(i); else if (i < 2) this.swap(A.me, i); } else if (e.code === 'KeyB') { this.open = !this.open; this.G.sound.ui1('click', 0.4); } else if (e.code === 'KeyX') this.other(); });
  }
  other() { const m = this.A.me; if (m.alive && this.swap(m, 1 - (m.to ?? m.slot))) return true; return false; }
  cards() { const L = $('kits').querySelectorAll('.row button'); L.forEach((b, i) => { b.classList.toggle('on', i === this.kit); b.setAttribute('aria-pressed', i === this.kit); }); }
  // your own side, wherever they are
  friends(on) {
    const A = this.A, m = A.me, me = m.team, cam = this.G.camera, W = innerWidth, H = innerHeight; let n = 0; if (on) for (const o of A.men) { if (o === m || o.team !== me || !o.alive || (A.op && o.bot)) continue; const p = _a.copy(o.feet).setY(o.feet.y + 0.112), d = p.distanceTo(cam.position); p.project(cam); if (p.z > 1 || Math.abs(p.x) > 1.02 || Math.abs(p.y) > 1.02) continue; const e = this.mates[n] ||= $('mates').appendChild(document.createElement('div')); n++; e.style.display = ''; e.style.transform = `translate(${((p.x * 0.5 + 0.5) * W).toFixed(1)}px,${((0.5 - p.y * 0.5) * H).toFixed(1)}px) scale(${clamp(1.15 - d * 0.10, 0.62, 1.05).toFixed(2)})`; e.style.setProperty('--c', SIDES[me].ink); write(e, d < 3.2 ? o.name : ''); } for (let i = n; i < this.mates.length; i++) this.mates[i].style.display = 'none';
  }
  // kits: before you go in, for the first moments, or when you ask. And the gun that is not in your hands
  cardsUp(can = true) {
    const A = this.A, G = this.G, m = A.me; const early = m.alive && m.fresh && !this.picked && A.t < (G.isTouch ? 5.5 : 9) && A.t - (m.born || 0) < 9, up = can && !A.over && !document.body.classList.contains('menu-open') && (!m.alive || this.open || early), Q = $('kits'); if (Q._on !== up) { Q._on = up; Q.classList.toggle('hidden', !up); this.cards(); } if (up) write(Q.querySelector('p'), m.alive && !early ? 'Your next life' : m.alive ? 'Pick your kit' : `Pick your kit. Back in ${Math.max(0, Math.ceil(m.back - A.t))}`);
    const o = $('other-gun'), b = m.bag?.[1 - (m.slot || 0)], g = b && GUNS[b.gi]; if (g && o._g !== g.k) { o._g = g.k; const i = o.querySelector('i'); i.style.setProperty('--g', `url(${A.badges[g.k].url})`); i.style.aspectRatio = A.badges[g.k].ar; write(o.querySelector('span'), g.name); } o.style.visibility = m.alive && g ? '' : 'hidden';
  }
}
