// Hold the Fort: red army men against blue. A flag stands in one of the five block houses of the toy town. The side that is in there
// alone pulls it up, and from then on scores every second it has the place to itself. The walls break, as they always do: once a house
// is more hole than wall, the flag moves to another. Everybody picks a kit of two guns before he goes in.
// The host works out who is inside and who scores; friends are told, and show the same flag.
import * as THREE from 'three';
import { lit } from './shaders.js?v=36';
import { GUNS } from './guns.js?v=36';
import { $ } from './hud.js?v=36';
import { seats, side } from './match.js?v=36';

const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, rnd = (a, b) => a + Math.random() * (b - a), pick = L => L[Math.floor(Math.random() * L.length)];
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), M = 0.096 / 1.94; // a soldier's metre
export const GOAL = 150, SIDES = [null, { name: 'Red', hex: '#e2412f', ink: '#ff7566', plastic: [0.008, 0.95, 0.42] }, { name: 'Blue', hex: '#2f7fd6', ink: '#74b4ff', plastic: [0.600, 0.86, 0.43] }];
const IDX = Object.fromEntries(GUNS.map((g, i) => [g.k, i])), ROCKETS = 4; // rockets in one life
export const KITS = [
  { k: 'assault', name: 'Assault', line: 'Quick, and deadly indoors', guns: ['tommy', 'shotgun'], fast: 1.10 },
  { k: 'rifleman', name: 'Rifleman', line: 'Good at every distance', guns: ['rifle', 'revolver'] },
  { k: 'sniper', name: 'Sniper', line: 'One shot from far away', guns: ['sniper', 'pistol'] },
  { k: 'heavy', name: 'Heavy', line: 'Four rockets, for the walls', guns: ['mg', 'bazooka'], fast: 0.97 }];
// the houses, as tools/field_build.js lays them out: name, middle, turn, width, depth (metres). The last number evens out the doors: how many steps further the west end has to walk than the east
const HOUSES = [['the Keep', -4.2, 11.2, 0, 0.42, 0.32, 5], ['the Gatehouse', -5.27, 10.16, 0.12, 0.30, 0.25, -4], ['the Ruin', -3.13, 10.13, -0.18, 0.30, 0.26, 5], ['the Storehouse', -5.25, 12.18, -0.1, 0.27, 0.30, -6], ['the Barracks', -3.10, 12.22, 0.2, 0.32, 0.26, 6]];
const EDGE = 0.040, RUG = 0.0125, cap = t => t[0].toUpperCase() + t.slice(1);
const NEWS = {
  mine: ['{t} takes {h}', '{h} is ours', '{t} raises its flag'], mineS: ['Neighbours complain about the singing', 'New curtains already ordered', 'Previous owners “only popped out for a minute”', 'Door policy to be “strict”'],
  theirs: ['{t} takes {h}', '{h} falls to {t}', '{t} raises its flag'], theirsS: ['Your side “looking into it”', 'Somebody left the door open', 'General found hiding in teacup', 'Letter of complaint in the post'],
  near: ['{t} is nearly there', 'Victory in sight for {t}'], nearS: ['Twenty more and it is all over', 'Rest of the rug advised to hurry'],
};
const say = (t, o) => cap(t.replace(/\{(\w)\}/g, (_, k) => o[k]));

class House {
  constructor(F, i) {
    const [name, x, z, ry, w, d, odds] = HOUSES[i], S = this.S = F.S; Object.assign(this, { i, name, ry, w: w * S, d: d * S, c: new V3(x * S, 0, z * S), cs: Math.cos(ry), sn: Math.sin(ry) }); this.top = 0.40 * S;
    this.P = F.forts.P.filter(p => p.k < 2 && p.c0.y < 0.26 * S && this.within(p.c0, 0.012 * S)); this.all = this.P.reduce((a, p) => a + p.m, 0);
    // where one can stand in there, and how far every other place is from it on foot
    const N = F.N; this.in = []; for (let k = 0; k < N.n; k++) { F.pos(k, _a); if (this.within(_a, -0.004 * S) && _a.y < 0.2 * S) this.in.push(k); }
    const far = this.far = new Uint16Array(N.n).fill(65535), Q = new Int32Array(N.n); let a = 0, b = 0; for (const k of this.in) if (N.Y[k] < 700 && !N.sh[k]) { far[k] = 0; Q[b++] = k; } while (a < b) { const k = Q[a++]; for (let d = 0; d < 8; d++) { const m = F.step_(k, d); if (m >= 0 && far[m] === 65535) { far[m] = far[k] + 1; Q[b++] = m; } } }
    // each side comes from its own end of the room, about the same walk away
    this.base = [null, [], []]; for (let k = 0; k < N.n; k++) if (far[k] >= 56 && far[k] <= 100 && N.Y[k] < 620 && N.m[k] === 255 && !N.dear?.[k]) { F.pos(k, _a).sub(this.c); const c = _a.x / Math.hypot(_a.x, _a.z), f = far[k] - 66 + (c < 0 ? -odds : odds) / 2; if (Math.abs(c) > 0.55 && f >= 0 && f <= 24) this.base[c < 0 ? 1 : 2].push(k); }
  }
  local(p, o) { const x = p.x - this.c.x, z = p.z - this.c.z; return o.set(x * this.cs - z * this.sn, p.y, x * this.sn + z * this.cs); }
  within(p, m) { this.local(p, _d); return Math.abs(_d.x) < this.w / 2 + m && Math.abs(_d.z) < this.d / 2 + m; }
  holds(p) { return p.y < this.top && this.within(p, EDGE * this.S); }
  // how much of it still stands, 0 to 1
  left() { let s = 0; for (const p of this.P) if (!p.st) s += p.m; return s / this.all; }
}

export class Hold {
  constructor(A) {
    this.A = A; this.G = A.G; const F = A.field, S = this.S = F.S; this.H = HOUSES.map((_, i) => new House(F, i)); this.site = this.H[0]; this.root = new THREE.Group(); this.root.visible = false; this.G.scene.add(this.root); this.build(S); this.mates = []; this.menu(); this.kit = clamp(this.G.store.get('kit', 1) | 0, 0, 3); this.reset();
  }
  reset() { this.v = 0; this.owner = 0; this.who = 0; this.n = [0, 0, 0]; this.score = [0, 0, 0]; this.here = 0; this.leaving = 0; this.next = null; this.used = new Set(); this.ruinT = 0; this.told = { owner: 0, near: 0, leaving: 0, who: 0 }; this.win = 0; this.open = this.picked = false; this.t = 0; this.pop = 0; this.low = 1; this.flip = Math.random() < 0.5; this.put(this.H[0], true); }
  show(on) { this.root.visible = on; document.body.classList.toggle('hold', on); if (!on) { $('kits').classList.add('hidden'); $('flag-mark').style.display = 'none'; for (const m of this.mates) m.style.display = 'none'; } }

  // ---------- who plays for whom ----------
  // red and blue plastic, no two men quite the same
  paint(t, i) { const [h, s, l] = SIDES[t].plastic; return '#' + _k.setHSL(h, s + ((i * 5) % 7 - 3) * 0.012, l + ((i * 37) % 9 - 4) * 0.011).getHexString(); }
  people(extra = 0) { const h = [0, 0]; for (const m of this.A.men) if (!m.bot && !m.gone && m.team) h[m.team - 1]++; if (extra) h[extra - 1]++; return h; }
  want(extra = 0) { const S = this.G.settings; return seats(S.bots.fr, S.bots.fb, this.people(extra), S.friends === 'add'); }
  sideFor() { const S = this.G.settings; return side(S.bots.fr, S.bots.fb, this.people(), S.friends === 'add', this.score); }
  bots(t) { return this.A.men.filter(m => m.bot && !m.gone && m.team === t); }

  // ---------- kits ----------
  give(m) { if (m === this.A.me && !window.__auto) m.kit = this.kit; else if (!m.pup) m.kit = this.choose(m); m.bag = KITS[m.kit || 0].guns.map(k => ({ gi: IDX[k], ammo: GUNS[IDX[k]].mag, left: k === 'bazooka' ? ROCKETS - 1 : Infinity })); m.slot = 0; m.to = null; m.fresh = true; m.fast = KITS[m.kit || 0].fast || 1; }
  // the gun he is bringing up now
  arm(m) { if (m.pup) { m.gi = m.gi || 0; return; } if (m.to !== null && m.to !== undefined) { m.slot = m.to; m.to = null; } const b = m.bag[m.slot]; m.gi = b.gi; m.ammo = b.ammo; }
  spare(m) { return m.bag ? m.bag[m.slot].left : Infinity; }
  loaded(m) { if (m.bag) m.bag[m.slot].left--; }
  swap(m, s) { if (!m.alive || !m.bag || s === m.slot || m.swap > 0 || m.mel > 0) return false; m.bag[m.slot].ammo = m.ammo; m.to = s; m.rel = null; m.pump = 0; m.press = 0; m.swap = m.bot ? 0.26 : 0.18; if (m === this.A.me) { this.A.aimHold = false; this.G.sound.play('cloth', { vol: 0.4 }); } return true; }
  // before going in, or in the first moments of a life, the choice counts at once. Otherwise it is for next time
  pickKit(i) { const A = this.A, m = A.me; if (!KITS[i]) return; this.kit = i; this.G.store.set('kit', i); this.open = false; if (m.alive) this.picked = true; this.G.sound.ui1('click', 0.5); if (m.alive && m.fresh && A.t - (m.born || 0) < 9) { this.give(m); m.swap = 0; A.equip(m); m.fresh = true; } this.cards(); }
  // what the team is short of
  choose(m) { const L = [3, 4, 1.5, 1.6]; for (const o of this.A.men) if (o !== m && o.team === m.team && !o.gone && o.kit !== undefined) L[o.kit] *= 0.52; if (this.site.left() > 0.8 && this.owner === 3 - m.team) L[3] *= 1.8; let r = Math.random() * L.reduce((a, b) => a + b); for (let i = 0; i < 4; i++) if ((r -= L[i]) <= 0) return i; return 1; }

  // ---------- the host's arithmetic ----------
  // how long until he is back: the side that is behind returns a little sooner, the side in front a little later
  rest(m) { return 4.2 + clamp((this.score[m.team] - this.score[3 - m.team]) / 60, -1, 1) * 1.1 + (m.bot ? rnd(-0.4, 0.8) : 0); }
  // back on your feet at your own end, out of sight if possible
  place(m) {
    const A = this.A, F = A.field, L = this.site.base[this.flip ? 3 - m.team : m.team], N = F.N; let best = -1, bs = -1e9; for (let i = 0; i < 30; i++) { const k = pick(L); if (k === undefined || N.sh[k]) continue; const p = F.pos(k, _a); if (A.onRails(p)) continue; let s = Math.random() * 0.5; for (const o of A.men) if (o !== m && o.alive) { const d = o.pos.distanceTo(p); if (o.team === m.team) { if (d < 0.12) s -= 3; } else s += Math.min(0, d - 2.2) * 1.5 - (d < 3 && F.clear(_b.copy(p).setY(p.y + 0.07), o.look(_c)) ? 1.2 : 0); } if (s > bs) { bs = s; best = k; } } return best;
  }
  rule(dt) {
    const A = this.A, s = this.site, n = this.n = [0, 0, 0]; this.here += dt; for (const m of A.men) { m.inside = m.alive && s.holds(m.feet); if (m.inside) { n[m.team]++; m.flagT = (m.flagT || 0) + dt; } }
    const t = this.who = n[1] && n[2] ? 3 : n[1] ? 1 : n[2] ? 2 : 0; if (t === 1 || t === 2) { const d = t === 1 ? 1 : -1, was = this.v; this.v = clamp(this.v + d * dt * (0.25 + 0.085 * (Math.min(4, n[t]) - 1)), -1, 1); if (this.owner === 3 - t && was * this.v <= 0) this.owner = 0; if (this.v === d) this.owner = t; } else if (!t) { const to = this.owner === 1 ? 1 : this.owner === 2 ? -1 : 0; this.v += clamp(to - this.v, -dt * 0.05, dt * 0.05); }
    if (this.owner && t === this.owner && Math.abs(this.v) === 1 && !A.alone) { this.score[t] = Math.min(GOAL, this.score[t] + dt); if (this.score[t] >= GOAL) { this.win = t; A.end(); return; } }
    if ((this.ruinT -= dt) <= 0) { this.ruinT = 0.4; const l = s.left(); if (!this.leaving && this.here > 35 && l < this.low) { this.next = this.another(); this.leaving = 8; } } if (this.leaving > 0 && (this.leaving -= dt) <= 0) { this.leaving = 0; this.move(this.next); }
  }
  // the next house: one that has not had the flag yet, or else whichever stands best
  another() { const L = this.H.filter(h => h !== this.site), F = L.filter(h => !this.used.has(h.i) && h.left() > 0.62); return F.length ? pick(F) : L.sort((a, b) => b.left() - a.left())[0]; }
  move(h) { this.v = 0; this.owner = 0; this.flip = !this.flip; this.put(h); } // and the sides change ends, so neither keeps the better door
  // stand the flag up somewhere
  put(h, quiet = false) { this.site = h; this.here = 0; this.used.add(h.i); this.low = Math.min(0.36, h.left() * 0.5); this.next = null; this.leaving = 0; this.pop = quiet ? 1 : 0; this.wool.geometry = this.ring(h); this.pole.position.copy(h.c).setY(RUG * this.S); if (!quiet) for (let i = 0; i < 26; i++) this.G.fx.part(0, _a.copy(h.c).setY(0.24 * this.S), _b.set(rnd(-1, 1), rnd(0, 1.2), rnd(-1, 1)).multiplyScalar(0.22), rnd(0.012, 0.022), rnd(0.8, 1.6), { grow: 3, col: '#d8cbb2', a: 0.35, drag: 2.5 }); }

  // ---------- what goes over the wire ----------
  pack() { const r = v => Math.round(v * 100) / 100; return [this.site.i, r(this.v), this.owner, r(this.score[1]), r(this.score[2]), this.n[1], this.n[2], this.next ? this.next.i : -1, r(this.leaving)]; }
  hear(q) {
    if (!Array.isArray(q) || q.length < 9 || !q.every(Number.isFinite)) return; const h = this.H[q[0]]; if (h && h !== this.site) this.put(h); this.v = clamp(q[1], -1, 1); this.owner = clamp(q[2] | 0, 0, 2); this.score = [0, clamp(q[3], 0, GOAL), clamp(q[4], 0, GOAL)]; this.n = [0, q[5] | 0, q[6] | 0]; this.who = this.n[1] && this.n[2] ? 3 : this.n[1] ? 1 : this.n[2] ? 2 : 0; this.next = this.H[q[7]] || null; this.leaving = q[8];
  }

  // ---------- telling everybody ----------
  notice() {
    const G = this.G, A = this.A, T = this.told, me = A.me.team, S = G.sound, news = (k, t) => { const o = { t: SIDES[t].name, h: this.site.name }; G.hud.paper({ head: say(pick(NEWS[k]), o), sub: say(pick(NEWS[k + 'S']), o), type: 'flag', color: SIDES[t].hex }); };
    if (this.owner !== T.owner) { if (this.owner) { const mine = this.owner === me; news(mine ? 'mine' : 'theirs', this.owner); S.ui1(mine ? 'fanfare' : 'kazoo', 0.6); } T.owner = this.owner; }
    if (this.site !== T.site) { if (T.site) { G.hud.medal('The flag has moved'); G.hud.center(`Get to ${this.site.name}`, 3); S.ui1('boss', 0.45); } T.site = this.site; T.leaving = 0; }
    if (this.leaving > 0 && !T.leaving && this.next) { T.leaving = 1; G.hud.center(`${cap(this.site.name)} is coming down.\nThe flag is moving to ${this.next.name}`, 4); S.ui1('streak', 0.5); }
    const top = this.score[1] >= this.score[2] ? 1 : 2; if (!T.near && this.score[top] >= GOAL - 20) { T.near = 1; news('near', top); S.ui1(top === me ? 'fanfare' : 'kazoo', 0.5); }
    // you, in there
    const inn = A.me.alive && this.site.holds(A.me.feet), st = !inn ? 0 : this.who === 3 ? 3 : this.owner === me && Math.abs(this.v) === 1 ? 2 : 1; if (st !== T.me) { if (st === 3 && T.me) S.play('dry', { vol: 0.6, rate: 0.6 }); if (st === 2 && T.me === 1) S.ui1('pickup', 0.4); T.me = st; } if (st === 1 && S.every('flagup', 0.34)) S.play('cloth', { pos: this.cloth.getWorldPosition(_a), vol: 0.9, ref: 0.5, rate: rnd(0.55, 0.75) }); if (st === 2 && !A.over && S.every('flagtick', 1)) S.play('tick', { vol: 0.22, wet: 0, rate: 1.5 });
  }

  step(dt) { this.t += dt; if (!this.A.guest && !this.A.over) this.rule(dt); this.notice(); this.wave(dt); }

  // ---------- the flag and the ring of wool ----------
  build(S) {
    const G = this.G, mk = (g, o, k = {}) => { const m = new THREE.Mesh(g, G.addDyn(lit(new THREE.MeshStandardMaterial(o), { quality: G.Q, ...k }))); m.castShadow = m.receiveShadow = true; return m; }, P = this.pole = new THREE.Group(); this.root.add(P); this.R = 0.0019 * S;
    const HT = this.HT = 0.50 * S, stick = mk(new THREE.CylinderGeometry(this.R * 0.82, this.R, HT, 14, 1).translate(0, HT / 2, 0), { color: '#d9b27a', roughness: 0.62 }), bead = mk(new THREE.SphereGeometry(0.0056 * S, 24, 16).translate(0, HT + 0.004 * S, 0), { color: '#d8a637', roughness: 0.22, metalness: 0.9 });
    const lump = new THREE.SphereGeometry(0.019 * S, 28, 18), a = lump.attributes.position; for (let i = 0; i < a.count; i++) { _a.fromBufferAttribute(a, i); const n = 1 + 0.08 * Math.sin(_a.x * 210 / S + 1) * Math.cos(_a.z * 170 / S) + 0.05 * Math.sin(_a.y * 320 / S + _a.x * 90 / S); a.setXYZ(i, _a.x * n, Math.max(-0.004 * S, _a.y * 0.62 * n), _a.z * n); } lump.computeVertexNormals(); P.add(stick, bead, mk(lump, { color: '#8d8a83', roughness: 0.72 }));
    const W = this.W = 0.190 * S, H = this.Hh = 0.119 * S, g = this.cg = new THREE.PlaneGeometry(W, H, 26, 12).translate(W / 2, 0, 0); this.c0 = g.attributes.position.array.slice(); this.maps = [this.print(0), this.print(1), this.print(2)]; this.cloth = mk(g, { map: this.maps[0], side: THREE.DoubleSide, roughness: 0.86 }); this.cloth.frustumCulled = false; this.slide = new THREE.Group(); this.slide.add(this.cloth); P.add(this.slide); for (const y of [-1, 1]) { const r = mk(new THREE.TorusGeometry(this.R * 1.7, this.R * 0.42, 8, 18).rotateX(Math.PI / 2).translate(0, y * H * 0.44, 0), { color: '#c9a55c', roughness: 0.3, metalness: 1 }); this.slide.add(r); }
    this.wool = mk(new THREE.BufferGeometry(), { color: '#efe6d2', roughness: 0.95 }); this.wool.castShadow = false; this.wool.frustumCulled = false; this.root.add(this.wool); this.tint = new THREE.Color('#efe6d2');
  }
  // printed cotton: a star for red, a lightning bolt for blue, so that nobody needs the colours to tell them apart
  print(t) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 320; const x = c.getContext('2d'); x.fillStyle = ['#efe8d8', '#b9231a', '#1c56a8'][t]; x.fillRect(0, 0, 512, 320); x.fillStyle = 'rgba(255,255,255,.93)'; x.strokeStyle = 'rgba(255,255,255,.93)'; x.lineJoin = 'round';
    if (t === 1) { x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 42 : 102, a = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(266 + Math.cos(a) * r, 168 + Math.sin(a) * r); } x.closePath(); x.fill(); } else if (t === 2) { x.beginPath(); for (const [u, v] of [[300, 46], [190, 178], [256, 178], [222, 278], [344, 138], [274, 138]]) x.lineTo(u, v); x.closePath(); x.fill(); } else { x.strokeStyle = 'rgba(120,104,80,.55)'; x.lineWidth = 10; x.setLineDash([26, 18]); x.strokeRect(46, 40, 424, 240); }
    if (t) { x.lineWidth = 9; x.strokeRect(24, 24, 464, 272); } const I = x.getImageData(0, 0, 512, 320), D = I.data; for (let j = 0; j < 320; j++) for (let i = 0; i < 512; i++) { const k = (j * 512 + i) * 4, w = 0.93 + 0.05 * Math.sin(i * 1.57) + 0.05 * Math.sin(j * 1.57 + (i & 2 ? 1.57 : 0)) + (Math.random() - 0.5) * 0.05; for (let q = 0; q < 3; q++) D[k + q] = clamp(D[k + q] * w, 0, 255); } x.putImageData(I, 0, 0);
    const T = new THREE.CanvasTexture(c); T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = 4; return T;
  }
  // a strand of wool laid round the house: get inside it and you count
  ring(h) {
    const S = this.S, hw = h.w / 2 + EDGE * S, hd = h.d / 2 + EDGE * S, r = 0.05 * S, N = 420, L = [[hw - r, -hd + r], [hw - r, hd - r], [-hw + r, hd - r], [-hw + r, -hd + r]], C = []; L.forEach(([x, z], k) => { for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (k + i / 8) * Math.PI / 2; C.push(new V3(x + Math.cos(a) * r, 0, z + Math.sin(a) * r)); } }); const curve = new THREE.CatmullRomCurve3(C, true, 'chordal', 0.5), pos = [], ind = [], R = 0.0027 * S, m = 10;
    for (let i = 0; i <= N; i++) { const u = i / N, c = curve.getPointAt(u % 1), t = curve.getTangentAt(u % 1), s = new V3(t.z, 0, -t.x), w = Math.sin(u * 61) * 0.0022 * S + Math.sin(u * 23 + 1) * 0.003 * S; c.addScaledVector(s, w); const x = c.x * h.cs + c.z * h.sn + h.c.x, z = -c.x * h.sn + c.z * h.cs + h.c.z, sx = s.x * h.cs + s.z * h.sn, sz = -s.x * h.sn + s.z * h.cs, y = (RUG + 0.0040) * S + Math.sin(u * 97) * 0.0006 * S; for (let j = 0; j <= m; j++) { const a = j / m * Math.PI * 2, q = R * (1 + 0.24 * Math.cos(3 * (a - u * 260))); pos.push(x + sx * Math.cos(a) * q, y + Math.sin(a) * q, z + sz * Math.cos(a) * q); if (i < N && j < m) { const k = i * (m + 1) + j; ind.push(k, k + m + 1, k + 1, k + 1, k + m + 1, k + m + 2); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ind); g.computeVertexNormals(); this.wool.geometry.dispose(); return g;
  }
  flagAt(o) { return o.copy(this.pole.position).setY(this.sy + RUG * this.S); }
  wave(dt) {
    const v = this.v, t = v > 0.02 ? 1 : v < -0.02 ? 2 : 0, S = this.S; if (this.shown !== t) { this.shown = t; this.cloth.material.map = this.maps[t]; } this.pop = Math.min(1, this.pop + dt / 0.55); const k = this.pop, e = 1 - Math.pow(1 - k, 3) * Math.cos(k * 9); this.pole.scale.set(1, Math.max(0.02, e), 1); this.pole.rotation.z = (1 - k) * 0.3 * Math.sin(this.t * 22);
    const y = lerp(0.262 * S, this.HT - this.Hh * 0.56, Math.abs(v)); this.sy = this.sy === undefined || this.pop < 0.1 ? y : this.sy + (y - this.sy) * Math.min(1, dt * 8); this.slide.position.y = this.sy; const busy = this.busy = lerp(this.busy ?? 0, this.who === 3 || Math.abs(v) < 1 ? 1 : 0, Math.min(1, dt * 3));
    if (this.G.camera.position.distanceTo(this.pole.position) < 9) { const a = this.cg.attributes.position, p = a.array, c = this.c0, T = this.t, W = this.W; for (let i = 0; i < p.length; i += 3) { const u = c[i] / W, q = c[i + 1] / this.Hh, am = W * (0.055 + 0.035 * busy) * Math.pow(u, 0.8), f = T * (4.6 + 2.6 * busy); p[i] = this.R + c[i] * (0.97 - 0.03 * Math.sin(f * 0.7)); p[i + 2] = am * Math.sin(u * 7.2 - f + q * 0.9) + am * 0.45 * Math.sin(u * 13 - f * 1.7 + q * 2.1); p[i + 1] = c[i + 1] - W * u * u * (0.10 + 0.035 * Math.sin(T * 1.3)) + am * 0.22 * Math.sin(u * 9 - f * 1.1); } a.needsUpdate = true; this.cg.computeVertexNormals(); } { const c = this.G.camera.position, to = Math.atan2(c.x - this.pole.position.x, c.z - this.pole.position.z) + 0.38 + Math.sin(this.t * 0.31) * 0.22; this.turn = this.turn === undefined ? to : this.turn + (to - this.turn - Math.round((to - this.turn) / 6.28319) * 6.28319) * Math.min(1, dt * 1.6); this.slide.rotation.y = this.turn; } // the wind is kind: you always get to see what is on it
    _k.set(this.who === 3 ? '#ffb557' : v > 0.02 ? '#d8362a' : v < -0.02 ? '#2f74d0' : '#efe6d2'); this.tint.lerp(_k, Math.min(1, dt * 5)); this.wool.material.color.copy(this.tint); this.wool.material.emissive.copy(this.tint); this.wool.material.emissiveIntensity = 0.10 + 0.10 * busy * (0.5 + 0.5 * Math.sin(this.t * 7));
  }

  // ---------- on screen ----------
  menu() {
    const A = this.A, K = $('kits'), row = K.querySelector('.row'); row.textContent = ''; KITS.forEach((q, i) => { const b = document.createElement('button'), n = document.createElement('b'), l = document.createElement('small'), g = document.createElement('span'); b.type = 'button'; n.textContent = q.name; l.textContent = q.line; for (const k of q.guns) { const e = document.createElement('i'); e.style.setProperty('--g', `url(${A.badges[k].url})`); e.style.aspectRatio = A.badges[k].ar; g.append(e); } b.append(g, n, l); if (!this.G.isTouch) { const d = document.createElement('kbd'); d.textContent = i + 1; n.prepend(d); } b.onclick = e => { e.stopPropagation(); this.pickKit(i); }; row.append(b); });
    $('swap-btn').addEventListener('pointerdown', e => { e.preventDefault(); if (A.hold) this.other(); }); $('other-gun').onpointerdown = e => { if (!A.hold) return; e.preventDefault(); e.stopPropagation(); this.other(); };
    addEventListener('keydown', e => { if (A.hold !== this || !A.on || A.over || e.repeat || e.target.tagName === 'INPUT') return; const n = /^Digit([1-4])$/.exec(e.code); if (n) { const i = n[1] - 1; if (!A.me.alive || this.open) this.pickKit(i); else if (i < 2) this.swap(A.me, i); } else if (e.code === 'KeyB') { this.open = !this.open; this.G.sound.ui1('click', 0.4); } else if (e.code === 'KeyX') this.other(); });
  }
  other() { const m = this.A.me; if (m.alive && this.swap(m, 1 - (m.to ?? m.slot))) return true; return false; }
  cards() { const L = $('kits').querySelectorAll('.row button'); L.forEach((b, i) => { b.classList.toggle('on', i === this.kit); b.setAttribute('aria-pressed', i === this.kit); }); }
  hud(dt) {
    const A = this.A, G = this.G, m = A.me, me = m.team, set = (e, t) => { if (e._t !== t) { e._t = t; e.textContent = t; } }, B = $('holdbar'), cam = G.camera, W = innerWidth, H = innerHeight;
    // the score, and what is going on up there
    for (const t of [1, 2]) { const e = B.querySelector(t === 1 ? '.r' : '.b'); set(e.querySelector('b'), Math.floor(this.score[t])); const w = (this.score[t] / GOAL * 100).toFixed(1) + '%'; if (e._w !== w) { e._w = w; e.querySelector('i').style.width = w; } e.classList.toggle('us', t === me); }
    const own = this.owner, w = this.who, key = [own, w, Math.round(this.v * 50), me].join(); if (B._k !== key) { B._k = key; const c = own ? SIDES[own].hex : this.v > 0.02 ? SIDES[1].hex : this.v < -0.02 ? SIDES[2].hex : '#efe6d2', F = B.querySelector('.f'); F.style.setProperty('--c', c); F.style.setProperty('--p', Math.abs(this.v)); F.classList.toggle('hot', w === 3); set(B.querySelector('p'), w === 3 ? 'Contested' : own && w === own ? `${SIDES[own].name} holds ${this.site.name}` : w ? (own === 3 - w || this.v * (w === 1 ? 1 : -1) < 0 ? `${SIDES[w].name} is pulling the flag down` : `${SIDES[w].name} is raising the flag`) : own ? `${cap(this.site.name)} is empty: nobody scores` : `Nobody holds ${this.site.name}`); }
    // where it is, and how far
    const K = $('flag-mark'), foot = m.alive && !A.over, inn = foot && this.site.holds(m.feet); if (!foot || inn || A.scope) K.style.display = 'none'; else {
      const p = _a.copy(this.site.c).setY(0.60 * this.S), far = Math.round(_b.copy(this.site.c).sub(m.feet).setY(0).length() / M); p.project(cam); let x = p.x, y = p.y; if (p.z > 1) { x = -x; y = -0.9; } const mx = 1 - 60 / W, my = 1 - (G.isTouch ? 84 : 96) / H, off = p.z > 1 || Math.abs(x) > mx; if (off) x = Math.sign(x || 1) * mx; y = clamp(y, -my * 0.4, my); K.style.display = ''; K.style.transform = `translate(${((x * 0.5 + 0.5) * W).toFixed(1)}px,${((0.5 - y * 0.5) * H).toFixed(1)}px)`; K.style.setProperty('--c', own ? SIDES[own].hex : '#efe6d2'); K.classList.toggle('dark', !own); K.classList.toggle('hot', w === 3); K.classList.toggle('off', off); set(K.querySelector('span'), far + ' m'); }
    // your own side, wherever they are
    let n = 0; if (foot && !A.scope) for (const o of A.men) { if (o === m || o.team !== me || !o.alive) continue; const p = _a.copy(o.feet).setY(o.feet.y + 0.112), d = p.distanceTo(cam.position); p.project(cam); if (p.z > 1 || Math.abs(p.x) > 1.02 || Math.abs(p.y) > 1.02) continue; const e = this.mates[n] ||= $('mates').appendChild(document.createElement('div')); n++; e.style.display = ''; e.style.transform = `translate(${((p.x * 0.5 + 0.5) * W).toFixed(1)}px,${((0.5 - p.y * 0.5) * H).toFixed(1)}px) scale(${clamp(1.15 - d * 0.10, 0.62, 1.05).toFixed(2)})`; e.style.setProperty('--c', SIDES[me].ink); set(e, d < 3.2 ? o.name : ''); } for (let i = n; i < this.mates.length; i++) this.mates[i].style.display = 'none';
    // kits: before you go in, for the first moments, or when you ask
    const early = m.alive && m.fresh && !this.picked && A.t < (G.isTouch ? 5.5 : 9) && A.t - (m.born || 0) < 9, up = !A.over && !document.body.classList.contains('menu-open') && (!m.alive || this.open || early), Q = $('kits'); if (Q._on !== up) { Q._on = up; Q.classList.toggle('hidden', !up); this.cards(); } if (up) set(Q.querySelector('p'), m.alive && !early ? 'Your next life' : m.alive ? 'Pick your kit' : `Pick your kit. Back in ${Math.max(0, Math.ceil(m.back - A.t))}`);
    const o = $('other-gun'), b = m.bag?.[1 - (m.slot || 0)], g = b && GUNS[b.gi]; if (g && o._g !== g.k) { o._g = g.k; const i = o.querySelector('i'); i.style.setProperty('--g', `url(${A.badges[g.k].url})`); i.style.aspectRatio = A.badges[g.k].ar; set(o.querySelector('span'), g.name); } o.style.visibility = m.alive && g ? '' : 'hidden';
  }
  board(mini, body, line) {
    const A = this.A, row = m => { const tr = document.createElement('tr'); for (const [v, c] of [[m.name + (m === A.me ? ' (you)' : ''), SIDES[m.team]?.ink], [m.kills], [m.deaths]]) { const td = document.createElement('td'); td.textContent = v; if (c) td.style.color = c; tr.append(td); } return tr; }, L = A.men.filter(m => !m.gone).sort((a, b) => a.team - b.team || b.kills - a.kills || a.deaths - b.deaths); mini.textContent = ''; body.textContent = ''; for (const m of L) body.append(row(m));
    for (const m of [...L].sort((a, b) => b.kills - a.kills).slice(0, 5)) { const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('b'); a.textContent = m.name; a.style.color = SIDES[m.team]?.ink; b.textContent = m.kills; d.append(a, b); if (m === A.me) d.className = 'me'; mini.append(d); } line.textContent = `Be in the fort without the other side, and your flag goes up and scores every second. First to ${GOAL}.`;
  }
  results(T, body, head, box) {
    const A = this.A, me = A.me, w = this.win, mine = w === me.team, s = this.score.map(Math.floor); T('res-head', `${SIDES[w].name} rules the rug`); T('res-sub', `${s[w]} to ${s[3 - w]}. ` + pick(mine ? ['Fort to be opened to visitors on Sundays', 'Losing side offered a cup of tea'] : ['Your side “was just getting started”', 'Fort “too draughty anyway”, say losers'])); $('results').style.setProperty('--c', SIDES[w].hex);
    ['Soldier', 'Kills', 'Deaths', 'Best run', 'In the fort'].forEach((t, i) => { head[i].textContent = t; }); const L = A.men.filter(m => !m.gone).sort((a, b) => (a.team === w ? 0 : 1) - (b.team === w ? 0 : 1) || b.kills - a.kills); for (const m of L) { const tr = document.createElement('tr'); if (m === me) tr.className = 'me'; const f = Math.round(m.flagT || 0); for (const v of [m.name + (m === me ? ' (you)' : ''), m.kills, m.deaths, m.best, `${Math.floor(f / 60)}:${String(f % 60).padStart(2, '0')}`]) { const td = document.createElement('td'); td.textContent = v; tr.append(td); } tr.firstChild.style.setProperty('--c', SIDES[m.team].hex); body.append(tr); }
    const top = f => [...L].sort((a, b) => f(b) - f(a))[0], Q = [['Would not leave the fort', top(m => m.flagT || 0), m => `${Math.round(m.flagT || 0)} seconds inside`], ['Most dangerous toy', top(m => m.kills), m => `${m.kills} kill${m.kills === 1 ? '' : 's'}`], ['Most often horizontal', top(m => m.deaths), m => `knocked over ${m.deaths}×`]]; for (const [t, m, f] of Q) { const e = document.createElement('div'), b = document.createElement('b'), c = document.createElement('span'); e.append(t); b.textContent = m.name; c.textContent = f(m); e.append(b, c); box.append(e); }
  }

  // ---------- how the bots play it ----------
  // where to next: most go in, a few keep watch round about
  goal(m, D) {
    const A = this.A, F = A.field, N = F.N, s = this.leaving > 0 && this.leaving < 5 && this.next ? this.next : this.site, t = m.team, ours = this.owner === t && this.who !== 3 && this.n[t] > 0, B = A.men.filter(o => o.team === t && o.alive && !o.gone), inn = B.filter(o => o !== m && o.role === 1).length, need = Math.max(1, Math.ceil(B.length * (ours ? 0.5 : 0.8))); m.role = m.kit === 2 ? (inn < Math.min(need, 1) ? 1 : 2) : inn < need ? 1 : 2; const ok = k => !N.sh[k] && N.m[k];
    D.dare = Math.random() < 0.75; if (m.role === 1) { const at = m.inside && s === this.site; D.plan = at ? rnd(1.6, 3.6) : rnd(2.2, 4); let b = -1, bs = 1e9; for (let i = 0; i < 14; i++) { const k = pick(s.in); if (!ok(k)) continue; const p = F.pos(k, _a), q = F.sky(k) * 0.6 + (p.y > 0.05 * this.S ? 0.35 : 0) + Math.random() * 0.5 + (at ? Math.abs(p.distanceTo(m.feet) - 0.18) * 0.8 : 0); if (q < bs) { bs = q; b = k; } } if (b >= 0) return b; }
    D.plan = rnd(3, 6); const lo = m.kit === 2 ? 34 : 10, hi = m.kit === 2 ? 78 : 40; let b = -1, bs = -1e9; for (let i = 0; i < 60; i++) { const k = F.random(), f = s.far[k]; if (f < lo || f > hi || !ok(k)) continue; const p = F.pos(k, _a), q = Math.random() + (F.clear(_b.copy(p).setY(p.y + 0.07), _c.copy(s.c).setY(0.10 * this.S)) ? 0.9 : 0) + Math.min(0.10, p.y) * (m.kit === 2 ? 7 : 2) - F.sky(k) * 0.4 - p.distanceTo(m.feet) * 0.18; if (q > bs) { bs = q; b = k; } } return b;
  }
  // does he keep walking while he shoots?
  push(m) { return m.role === 1 && !m.inside; }
  // on his way in he doesn't stop for everybody he sees far off: only for whoever is close, or has just hit him
  rush(m, D) { return this.push(m) && D.dare && D.tgt.pos.distanceTo(m.pos) > 0.8 && this.A.t - m.hurtT > 0.9; }
  // which of his two guns for this
  arms(m, D) {
    if (m.swap > 0 || !m.bag || this.A.t < (m.armT || 0)) return; const T = D.tgt?.alive ? D.tgt : null, d = T ? T.pos.distanceTo(m.pos) : 9; let s = m.slot; if (m.kit === 0) s = T && d < 0.40 && (m.slot || m.ammo < 16) ? 1 : d > 0.55 ? 0 : s; else if (m.kit === 1) s = T && m.slot === 0 && m.ammo <= 0 && d < 1.1 ? 1 : !T || m.ammo <= 0 ? 0 : s; else if (m.kit === 2) s = d < 0.75 ? 1 : 0;
    else { const R = m.bag[1], r = R.left + (m.slot === 1 ? m.ammo : R.ammo); D.shell = null; if (r > 0 && !m.inside) { const h = this.site, foe = this.n[3 - m.team] > 0 || this.owner === 3 - m.team, q = _a.copy(h.c).sub(m.feet).setY(0).length(); if (foe && q > 0.75 && q < 3.2 && (!T || d > 0.8) && !this.n[m.team]) { const eye = m.look(_b).clone(), L = h.P.filter(p => !p.st && p.k === 0 && p.c0.y > 0.02 && p.c0.y < 0.12 * this.S); for (let i = 0; i < 5 && L.length; i++) { const p = pick(L), w = this.A.field.hit(eye, _c.copy(p.c0).sub(eye).multiplyScalar(1.02).add(eye)); if (w && w.pc >= 0 && h.within(w.point, 0.03 * this.S)) { D.shell = { pos: w.point, vel: new V3() }; break; } } } } s = D.shell ? 1 : 0; }
    if (s !== m.slot && this.swap(m, s)) m.armT = this.A.t + 1.4; if (m.kit === 3 && m.slot === 1 && D.shell && !D.tgt) D.wall = D.shell;
  }
}
const _k = new THREE.Color();
