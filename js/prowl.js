// How Marmalade behaves in Operation Marmalade. She cannot be hurt, only fooled. She hears running, landing, guns and clockwork; she sees what
// moves; whoever stands quite still is just another toy. A dot of light, a ball of wool or a biscuit will take her mind off anything.
// Runs on the host's computer only. The body, and how she walks and leaps, are in cat.js.
import * as THREE from 'three';
import { ST, Cat } from './cat.js?v=40';
const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, rnd = (a, b) => a + Math.random() * (b - a), pick = L => L[Math.floor(Math.random() * L.length)], turn = d => d - Math.round(d / (Math.PI * 2)) * Math.PI * 2, _a = new V3(), _b = new V3(), _eye = new V3();
// easy, normal, ace: how well she hears and sees, how long she remembers, how fast she runs, how long things amuse her
export const WITS = [
  { hear: 0.75, see: 0.75, grace: 0.70, chase: 1.42, stare: 1.9, play: 11, eat: 6.5, bored: 16, react: 0.60, wind: 0.62, track: 0.10, nap: 150, walk: 26, nose: 0.15, off: 9, fool: 3, mind: 25 },
  { hear: 1.15, see: 1.25, grace: 1.10, chase: 1.72, stare: 2.6, play: 8.0, eat: 5, bored: 11, react: 0.34, wind: 0.48, track: 0.40, nap: 85, walk: 42, nose: 0.38, off: 6.5, fool: 1, mind: 40 },
  { hear: 1.55, see: 1.8, grace: 1.6, chase: 2.05, stare: 3.4, play: 6.0, eat: 4, bored: 8, react: 0.16, wind: 0.36, track: 0.75, nap: 55, walk: 60, nose: 0.55, off: 4.5, fool: 1, mind: 80 }];
// wind: how long she gathers herself before she leaps, track: how much of a last swerve she still follows. nap: seconds until she gets up by
// herself (the first mission), walk: how long she then prowls, nose: how often she goes where somebody is. off: how long she sulks when she has lost you. fool: how often standing
// still in the open takes her in, and mind: after how many seconds she has forgotten that it did
// what the screen says about her
export const MOOD = { sleep: 0, stir: 1, calm: 2, look: 3, hunt: 4, carry: 5, busy: 6, eat: 7, light: 8, come: 9, chew: 10, peek: 11, panic: 12 };
const ROUND = [[1.2, 3.2], [6.9, -3.2], [0.6, 4.7], [3.6, 2.6], [-1.6, 3.4], [4.4, -1.6], [7.3, 3.2]]; // where she goes for a stroll in the great room (metres)

const SHELVES = [[2.6, 8.75], [5.85, 8.8], [6.2, 9.6], [2.3, 10.5], [5.7, 11.3], [6.2, 13.1], [2.65, 13.3], [2.1, 11.2], [3.3, 10.35], [3.1, 7.2]]; // and in the library, with a look into the hall now and then
// the finale: how long she chews before she looks up, how long she then looks, how many mouthfuls there are in a bowl, and for how long the bell drives her mad
const DINE = [{ chew: [3.3, 4.8], peek: [1.1, 1.5], meal: 7, trot: 1.55, mad: 9 }, { chew: [2.5, 4.0], peek: [1.3, 2.0], meal: 6, trot: 1.8, mad: 7 }, { chew: [1.8, 3.2], peek: [1.5, 2.6], meal: 6, trot: 2.1, mad: 5.5 }];

export class Prowl {
  constructor(O) { this.O = O; this.G = O.G; this.c = O.G.cat; this.S = O.S; this.n = new Map(); this.dot = { id: 'dot', pos: new V3(), vel: new V3(), alive: true, army: 1, hitR: 0, inv: 1 }; this.last = new V3(); }
  get L() { return this.c.L; }
  get K() { return WITS[this.O.A.level] || WITS[1]; }
  // asleep in the basket (mission 1), or lying next to it (mission 2)
  reset(mission) {
    const c = this.c, L = this.L, B = this.O.basket, S = this.S; this.m = mission; this.n.clear(); this.q = null; this.got = null; this.toy = null; this.cool = 1; this.tired = 0; this.lit = 0; this.woken = 0; this.lost = 0; this.wake = 0; this.quiet = 9; this.eyeT = 0; this.shots = 0; this.drops = 0; this.wild = false; this.walkT = 0; this.nap = this.K.nap * rnd(0.85, 1.2); this.hid = 0; this.alarm = 0; this.known = -1; this.cross = 0; this.tricks = new Map(); c.path = null; c.spot = null; c.after = null; c.mad = 0; c.want = null; L.vel = 0; L.hop = 0; L.t = rnd(0, 5);
    this.supper = false; this.chew = false; this.meal = 0; this.perkUp = 0; this.desk = c.floor.perches.find(p => Math.abs(p[0] - 4.6) < 0.2 && Math.abs(p[2] - 12.7) < 0.2);
    if (mission === 3 && this.desk) { const d = this.desk; c.spot = d; L.pos.set(d[0] * S, d[1] * S, d[2] * S); L.yaw = 0.25; L.state = ST.sit; this.s = 'post'; this.up_ = true; this.until = rnd(7, 11); }
    else if (mission === 1) { L.pos.copy(B.c); L.pos.y = 0.030 * S; L.yaw = B.ry + Cat.CURL.yaw; this.perch(); L.state = ST.sleep; this.s = 'sleep'; } else { const p = this.side(); L.pos.set(p[0], 0, p[1]); c.turnTo(_a.copy(B.c).add(_b.set(Math.sin(B.ry), 0, Math.cos(B.ry)).multiplyScalar(3)), 9, 9); L.state = ST.lie; this.s = 'guard'; this.until = rnd(9, 14); }
    this.t = 0; L.look.copy(L.pos).add(_a.set(-Math.sin(L.yaw), 0, -Math.cos(L.yaw)));
  }
  to(s) { this.s = s; this.t = 0; this.on = 0; this.countT = 0; }
  // her cushion, written down the way cat.js writes down a table she can jump on
  perch() { const B = this.O.basket, e = this.edge(); this.c.spot = [B.x, 0.030, B.z, e[0], e[1]]; }
  // the nearest piece of floor in front of the basket, and one to lie down on beside it
  edge() { const B = this.O.basket, S = this.S; return this.c.floor.nearest((B.x + Math.sin(B.ry) * 0.46) * S, (B.z + Math.cos(B.ry) * 0.46) * S, 7) || [B.x * S, B.z * S]; }
  side() { const B = this.O.basket, S = this.S; return this.c.floor.nearest((B.x + Math.sin(B.ry + 1.0) * 0.58) * S, (B.z + Math.cos(B.ry + 1.0) * 0.58) * S, 6) || this.edge(); }
  get mood() { const s = this.s; if (s === 'trot' || this.supper) return MOOD.come; if (s === 'dine') return this.chew ? MOOD.chew : MOOD.peek; if (s === 'panic') return MOOD.panic; if (s === 'maul') return MOOD.busy; return s === 'sleep' ? (this.wake > 0.45 ? MOOD.stir : MOOD.sleep) : s === 'hunt' || s === 'aim' || s === 'paw' ? MOOD.hunt : s === 'carry' || s === 'drop' ? MOOD.carry : s === 'play' ? MOOD.busy : s === 'eat' ? MOOD.eat : s === 'light' ? MOOD.light : s === 'search' || s === 'look' || s === 'stare' || s === 'rouse' ? MOOD.look : MOOD.calm; }

  // ---------- eyes and ears ----------
  speed(q) { if (q.truck) return Math.abs(this.O.truck.v) > 0.05 ? 0.62 : 0; if (q.seat >= 0) return 0; return Math.hypot(q.vel.x, q.vel.z) + (q.ground === false ? 0.2 : 0); }
  flat(p) { return Math.hypot(p.x - this.L.pos.x, p.z - this.L.pos.z); }
  eye(o) { const L = this.L; return o.copy(L.pos).setY(L.pos.y + (L.state === ST.lie || L.state === ST.sleep ? 0.17 : 0.31) * this.S); }
  sees(p) { this.eye(_eye); return this.G.world.clear(_eye, p) && this.O.A.field.clear(_eye, p); }
  who(q) { if (q.truck) return this.O.truck.runs; return q.alive && !q.gone && !q.grabbed && !(q.seat >= 0) && q.cap !== 1 && q.cap !== 4 && !(q.inv > 0); }
  // everybody she might notice, and how far along she is with noticing him (0 to 1)
  watch(dt) {
    const L = this.L, K = this.K, O = this.O, S = this.S, T = O.truck, all = [...O.A.men]; if (T.runs && T.seat.some(i => i >= 0)) all.push(T.prey); if (this.s === 'sleep' || this.s === 'rouse' || this.s === 'carry' || this.s === 'drop' || this.s === 'trot' || this.s === 'panic' || this.s === 'dine' && (this.chew || this.t < 0.30)) { for (const [q, v] of this.n) this.n.set(q, Math.max(0, v - dt * 0.6)); return null; }
    const busy = this.s === 'play' || this.s === 'eat' || this.s === 'light' ? 0.22 : this.s === 'maul' ? 0.6 : this.s === 'dine' ? 3.4 : 1, lamp = this.m === 3 ? O.lib : null, dx = L.look.x - L.pos.x, dz = L.look.z - L.pos.z, face = Math.hypot(dx, dz) > 0.05 ? Math.atan2(-dx, -dz) : L.yaw; let top = null, tv = 0;
    for (const q of all) { let v = this.n.get(q) || 0; if (!this.who(q)) { this.n.delete(q); continue; } const d = this.flat(q.pos) / S, sp = this.speed(q), f = sp < 0.05 ? 0 : sp < 0.21 ? 0.26 : sp < 0.42 ? 0.90 : 1.55; let got = 0; if (f && d < 6.5) { const a = Math.abs(turn(Math.atan2(-(q.pos.x - L.pos.x), -(q.pos.z - L.pos.z)) - face)); if ((a < 1.30 || d < 0.45) && this.sees(q.pos)) got = f * K.see * (lamp?.lit(q.pos) ? 2.1 : 1) * (this.cross > 0 ? 1.35 : 1) * Math.max(0.06, 1.22 - d / 5.2) * busy * (a < 0.6 ? 1.15 : 0.8); } v = clamp(v + (got > 0 ? got * 1.15 : -0.30) * dt, 0, 1.2); this.n.set(q, v); if (v > tv && got > 0) { tv = v; top = q; } }
    return tv >= 1 ? top : null;
  }
  // a noise: r is how far away (metres) it can just be heard, loud how much it matters to somebody asleep
  heard(p, r, loud, dt = 1) {
    const d = this.flat(p) / this.S, R = r * this.K.hear * (this.cross > 0 ? 1.25 : 1); if (d > R) return; const k = 1 - d / R; if (this.m === 3 && this.O.lib.loud && this.O.near3(p)) return; /* the clock is striking */ if (this.s === 'dine') { if (this.chew) this.perkUp += loud * (0.3 + 0.7 * k) * dt * 2.4; else (this.ear ||= new V3()).copy(p); return; } if (this.s === 'sleep') { this.wake += loud * (0.25 + 0.75 * k) * this.K.hear * dt; this.quiet = 0; this.ear ||= new V3(); this.ear.copy(p); return; }
    if ((this.s === 'guard' || this.s === 'stroll' || this.s === 'idle' || this.s === 'look' || this.s === 'home' || this.s === 'search' || this.s === 'post') && this.cool <= 0) { this.alarm = (this.alarm || 0) + loud * (0.3 + 0.7 * k) * dt * 1.8; if (this.alarm > 0.30) { this.alarm = 0; const was = this.s; this.last.copy(p); if (was !== 'search' || this.flat(p) > 0.5) { this.to('search'); this.c.path = null; if (was === 'guard') this.c.say('meow', 1.1, 0.6); } } }
  }
  shot(id) { const m = this.O.A.get(id); if (this.s === 'sleep') { this.wake = 9; if (m) (this.ear ||= new V3()).copy(m.pos); return; } if (!m || this.s === 'carry' || this.s === 'drop') return; if (++this.shots > 2 && this.who(m)) { this.shots = 0; this.q = m; this.last.copy(m.pos); this.lost = 0; this.c.say('hiss', 1); this.to('hunt'); } else if (this.s !== 'hunt') { this.last.copy(m.pos); this.to('search'); this.c.path = null; this.c.say('meow', 1.25); } }

  // ---------- every frame ----------
  think(dt) {
    const c = this.c, L = this.L, O = this.O; if (O.phase === 9) { L.t += dt; L.vel = 0; c.path = null; return; } L.t += dt; this.t += dt; this.cool -= dt; this.alarm = Math.max(0, (this.alarm || 0) - dt * 0.05); this.tired = Math.max(0, this.tired - dt); this.cross = Math.max(0, this.cross - dt); if (this.s !== 'sleep') this.walkT -= dt; if (O.A.over) { L.vel *= 0.9; if (L.state === ST.walk || L.state === ST.angry || L.state === ST.carry) { c.path = null; L.state = ST.sit; } if (L.state === ST.pounce) c.strike(dt); return; }
    if (L.state === ST.pounce) { c.strike(dt); if (L.state !== ST.pounce) this.landed(); return; } if (L.state === ST.jump) { const s = this.s; c.jumping(dt); if (L.state !== ST.jump && s === 'home') { this.to('sleep'); L.state = ST.sleep; L.t = 0; this.wake = 0.2; } else if (L.state !== ST.jump && !c.path) { L.state = ST.sit; } return; }
    if (this.supper && !this.got && !['carry', 'drop', 'aim', 'dine', 'trot', 'panic'].includes(this.s)) { /* nothing in the world is as important as dinner */ this.supper = false; if (this.toy) { this.toy.stale = O.t + 4; this.toy = null; } this.q = null; this.n.clear(); c.path = null; this.to('trot'); this.tries = 0; c.say('meow', 1.15, 1); O.say('supper'); }
    if (this.got && this.s !== 'carry' && this.s !== 'drop') { /* somebody came off the truck into her paws */ this.to('carry'); this.c.path = null; L.state = ST.carry; O.say('caught', this.got); }
    const q = this.watch(dt); if (q && this.s !== 'hunt' && this.s !== 'aim' && this.s !== 'paw' && this.cool <= 0) { this.q = q; this.last.copy(q.pos); this.lost = 0; this.wait = this.K.react; this.to('hunt'); O.spotted(q); }
    if (!['sleep', 'rouse', 'trot', 'dine', 'panic'].includes(this.s)) this.tempt(dt); this[this.s](dt);
  }
  // look at something, smoothly
  gaze(p, dt, k = 8) { this.L.look.lerp(p, 1 - Math.exp(-k * dt)); }
  // walk there. False when there is no way
  go(x, z, state = ST.walk) { return this.c.go(x, z, state); }

  // ---------- things that take her mind off it ----------
  tempt(dt) {
    const O = this.O, S = this.S, L = this.L, s = this.s, hunting = s === 'hunt' || s === 'aim' || s === 'paw', full = s === 'carry' || s === 'drop';
    // a dot of light
    if (!this.tired && s !== 'light') { let b = null, bd = (full ? 1.5 : hunting ? 2.6 : 4.8) * S; for (const m of O.A.men) if (m.dot && m.dotT > O.t - 0.3) { const d = this.flat(m.dot); if (d < bd && m.dot.y < 0.55 * S && this.sees(m.dot)) { bd = d; b = m; } } if (b) { if ((this.lure = (this.lure || 0) + dt) > (full ? 0.55 : hunting ? 0.30 : 0.18)) { this.lure = 0; this.lamp = b; if (full) this.letGo(); if (hunting) O.say('dot', b); this.to('light'); this.c.path = null; return; } } else this.lure = 0; }
    if (s === 'play' || s === 'eat' || s === 'light') return; if ((this.toyT = (this.toyT || 0) - dt) > 0) return; this.toyT = 0.12;
    for (const b of O.toys) { if (b.done || b.stale > O.t) continue; const d = this.flat(b.pos) / S, v = b.vel.length(), roll = b.k !== 1 && v > 0.12; if (b.k >= 3 && b.rest) continue; if (b.k === 2 && !roll) continue; /* her own ball bores her until it rolls */ const R = b.k === 4 ? (full ? 1.2 : hunting ? 2.4 : 5.2) : b.k === 3 ? (full ? 2.2 : hunting ? 3.4 : 7.5) : b.k === 1 ? (full ? 0 : hunting ? 1.3 : 3.0) : full ? (roll ? 1.6 : 0) : hunting ? (roll ? 2.6 : 0.5) : roll ? 4.8 : 2.4; if (d > R || b.pos.y > 0.5 * S || !this.sees(_a.copy(b.pos).setY(b.pos.y + 0.03))) continue; const n = this.c.floor.nearest(b.pos.x, b.pos.z, 3); if (!n || Math.hypot(n[0] - b.pos.x, n[1] - b.pos.z) > 0.34 * S) continue; if (full) this.letGo(); if (hunting) O.say('toy', b); this.toy = b; this.n.clear(); /* and everything else is forgotten */ this.c.path = null; this.to(b.k === 1 ? 'eat' : 'play'); return; }
  }
  letGo() { const m = this.got; this.got = null; if (m) this.O.dropped(m); }

  // ---------- one thing at a time ----------
  sleep(dt) {
    const L = this.L, c = this.c; L.state = ST.sleep; L.vel = 0; this.quiet += dt; if (this.quiet > 0.7) this.wake = Math.max(0, this.wake - dt * 0.055); c.stir = clamp(this.wake * 1.6, 0, 1); _a.set(-Math.sin(L.yaw), 0, -Math.cos(L.yaw)).multiplyScalar(0.6).add(L.pos).setY(L.pos.y + 0.02); this.gaze(_a, dt, 3); if (this.wake > 0.5 && !this.half) { this.half = true; this.O.say('stir'); } if (this.wake < 0.3) this.half = false;
    if (this.G.sound.every('snore', 3.6)) this.O.sound('snore', L.pos, 0.55, 1); if (this.m === 1 && !this.O.A.over) { const n = this.nap; this.nap -= dt; if (n > 3.4 && this.nap <= 3.4) { this.O.say('yawn'); this.c.say('meow', 0.8, 0.5); } if (this.nap <= 0) { this.up(); return; } }
    if (this.wake >= 1) { this.wake = 0; this.woken++; this.walkT = this.K.walk * 0.6; this.nap = this.K.nap * rnd(0.8, 1.2); this.half = false; this.to('rouse'); L.state = ST.sit; L.t = 0; c.say('meow', 0.9, 0.9); this.O.say('awake'); }
  }
  rouse(dt) { const L = this.L; L.state = ST.sit; if (this.ear) this.gaze(this.ear, dt, 5); const T = this.O.truck, go = T.runs && T.seat.some(i => i >= 0); if (this.t > (go ? 0.70 : 1.15)) { this.cool = 0; if (go) { this.q = T.prey; this.last.copy(T.pos); this.lost = 0; this.wait = 0; this.to('hunt'); this.O.spotted(T.prey); return; } this.last.copy(this.ear || L.pos); this.to('search'); } }
  // she has slept enough, for now
  up(s = this.K.walk) { const L = this.L; this.walkT = s; this.nap = this.K.nap * rnd(0.8, 1.2); if (this.s !== 'sleep') return; this.wake = 0; this.half = false; this.cool = 1.2; L.state = ST.sit; L.t = 0; this.O.say('up'); this.to('stroll'); this.way = null; this.c.path = null; }
  // the playroom door has gone down: she comes, whatever she was doing
  alarmed(p) { this.wild = true; this.cool = 0; this.tired = 0; if (this.s === 'carry' || this.s === 'drop') return; if (this.toy) { this.toy.stale = this.O.t + 8; this.toy = null; } this.on = 0; this.q = p; this.last.copy(p.pos); this.lost = 0; this.wait = this.K.react + 0.55; if (this.s === 'sleep') { this.woken++; this.O.say('awake'); } this.wake = 0; this.c.path = null; if (this.L.state !== ST.jump) this.L.state = ST.sit; this.to('hunt'); this.O.spotted(p); }
  // off to where the noise came from
  search(dt) { const c = this.c, L = this.L; this.gaze(this.last, dt, 5); if (!c.path && L.state !== ST.jump) { if (this.t < 0.1 || !this.gone) { this.gone = true; if (!this.go(this.last.x, this.last.z)) { this.gone = false; this.to('look'); return; } if (L.state === ST.jump) return; } else { this.gone = false; this.to('look'); return; } } if (c.path) c.walk(dt, 1.05); if (!c.path) { this.gone = false; this.to('look'); } if (this.t > 14) { this.gone = false; this.to('look'); } const W = this.m === 3 && O_radio(this.O); if (W && this.flat(W.pos) < 0.62 * this.S) { this.gone = false; c.path = null; this.to('maul'); L.t = 0; } }
  // a box that squeals: she gives it a slap, and then another
  maul(dt) { const L = this.L, W = this.O.lib.radio; L.vel = 0; this.c.path = null; this.c.turnTo(W.pos, dt, 9); this.gaze(W.pos, dt, 12); L.state = ST.play; L.tgt.copy(W.pos).setY(0.05); if (this.flat(W.pos) > 0.27 * this.S && !this.c.floor.free(W.pos.x, W.pos.z)) { const n = this.c.floor.nearest(W.pos.x, W.pos.z + 0, 4); if (n) { L.pos.x += (n[0] - L.pos.x) * Math.min(1, dt * 2.4); L.pos.z += (n[1] - L.pos.z) * Math.min(1, dt * 2.4); } } if (this.t > 0.75 && !this.hit_) { this.hit_ = true; if (W.hot > 0 || W.call > 0) this.O.slap(); } if (this.t > 1.5) { this.hit_ = false; if (W.hot > 0) { this.t = 0; L.t = 0; return; } this.cool = 0.3; this.stay = [1.4, 2.2, 3.2][this.O.A.level]; this.to('look'); } }
  // sits down and looks about her
  look(dt) { const L = this.L, a = L.yaw + Math.sin(this.t * 1.25) * 1.05; L.state = ST.sit; L.vel = 0; this.c.path = null; _a.set(-Math.sin(a), 0, -Math.cos(a)).multiplyScalar(1.6).add(L.pos).setY(0.05); this.gaze(_a, dt, 5); if (this.t > (this.stay ||= rnd(3.2, 5))) { this.stay = 0; this.rest(); } }
  rest() { if (this.m === 3) { this.to(this.desk && Math.random() < 0.42 ? 'post' : 'stroll'); this.up_ = false; this.c.path = null; return; } if (this.m === 1 && !this.wild) this.to(this.walkT > 0 ? 'stroll' : 'home'); else if (this.wild) this.to('stroll'); else if (Math.random() < 0.5) { this.to('home'); } else this.to('stroll'); this.c.path = null; }
  // back to bed, or back beside it
  home(dt) {
    const c = this.c, L = this.L, B = this.O.basket; if (this.m === 1) { if (!c.path) { const e = this.edge(); if (Math.hypot(L.pos.x - e[0], L.pos.z - e[1]) < 0.45) { c.hopTo([B.x, 0.030, B.z], [B.x, 0.030, B.z, e[0], e[1]]); return; } if (!this.go(e[0], e[1])) { this.to('look'); return; } } } else if (!c.path) { const p = this.side(); if (Math.hypot(L.pos.x - p[0], L.pos.z - p[1]) < 0.35) { this.to('guard'); this.until = rnd(11, 19); L.state = Math.random() < 0.35 ? ST.groom : ST.lie; L.t = 0; return; } if (!this.go(p[0], p[1])) { this.to('look'); return; } }
    if (c.path) { this.ahead(dt); c.walk(dt, 0.85); }
  }
  // up on the desk, where one can see the whole library
  post(dt) {
    const c = this.c, L = this.L, p = this.desk, S = this.S; if (!p) { this.to('stroll'); return; } if (c.spot !== p) { if (!c.path) { if (Math.hypot(L.pos.x - p[3], L.pos.z - p[4]) < 0.5) { c.hopTo([p[0], p[1], p[2]], p); return; } if (!this.go(p[3], p[4])) { this.to('stroll'); return; } if (L.state === ST.jump) return; } this.ahead(dt); if (c.path) c.walk(dt, 0.85); this.up_ = false; return; }
    if (!this.up_) { this.up_ = true; this.t = 0; this.until = rnd(9, 15) * (this.cross > 0 ? 0.6 : 1); L.t = 0; } L.vel = 0; L.state = this.t > 4 && this.t < 7.5 && this.until > 12 ? ST.groom : ST.sit; const a = Math.sin(this.t * 0.46) * 1.15 + Math.sin(this.t * 0.19 + 1) * 0.35; _a.set(-Math.sin(a) * 3.0 * S, 0.05, -Math.cos(a) * 3.0 * S).add(_b.copy(L.pos).setY(0)); c.turnTo(_a, dt, 1.1); this.gaze(_a, dt, 3.2); if (this.t > this.until) { this.up_ = false; this.to('stroll'); this.way = null; c.path = null; }
  }
  // the biscuits rattle in the bowl: there at once, whatever she was doing
  trot(dt) {
    const c = this.c, L = this.L, F = this.O.fin, p = F.stand, S = this.S, D = DINE[this.O.A.level] || DINE[1]; this.gaze(F.at, dt, 6); const d = Math.hypot(L.pos.x - p.x, L.pos.z - p.z); if (d < 0.30 * S) { c.path = null; this.to('dine'); this.chew = true; this.meal = D.meal; this.perkUp = 0; this.warned = false; this.len = rnd(...D.chew) + 0.6; L.t = 0; this.O.say('dine'); return; } if (F.food < 0.05) { this.to('look'); return; }
    if (!c.path) { if (this.tries++ > 6 || !this.go(p.x, p.z)) { this.to('look'); return; } if (L.state === ST.jump) return; } if (c.path) c.walk(dt, D.trot); if (this.G.sound.every('miaow', 2.4)) c.say('meow', rnd(1.05, 1.25), 0.8);
  }
  // head down in the bowl; now and then she lifts it and looks about her. That is when nothing should move
  dine(dt) {
    const c = this.c, L = this.L, O = this.O, F = O.fin, S = this.S, D = DINE[O.A.level] || DINE[1], k = Math.min(1, dt * 5); L.vel = 0; L.pos.x += (F.stand.x - L.pos.x) * k; L.pos.z += (F.stand.z - L.pos.z) * k; c.turnTo(F.at, dt, 6); this.perkUp = Math.max(0, this.perkUp - dt * 0.10);
    if (this.chew) { L.state = ST.eat; this.gaze(_a.copy(F.at).setY(0.02), dt, 9); if (this.G.sound.every('crunch', 0.36)) O.sound('crunch', F.at, 0.7, rnd(0.9, 1.15)); F.food = Math.max(0.12, (this.meal - Math.min(1, this.t / this.len)) / D.meal); if (!this.warned && (this.t > this.len - 0.55 || this.perkUp > 0.24)) { this.warned = true; this.len = Math.min(this.len, this.t + 0.55); O.say('ears'); } if (this.t > this.len) { this.meal--; this.chew = false; this.t = 0; L.t = 0; this.len = rnd(...D.peek); this.fix = this.perkUp > 0.10 && this.ear ? this.ear.clone() : null; this.swing = Math.random() < 0.5 ? 1 : -1; O.say('peek'); } return; }
    L.state = ST.perk; if (this.fix) this.gaze(this.fix, dt, 7); else { const a = L.yaw + this.swing * Math.sin(this.t / this.len * Math.PI * 1.5) * 1.15; _a.set(-Math.sin(a), 0, -Math.cos(a)).multiplyScalar(1.4 * S).add(L.pos).setY(0.06); this.gaze(_a, dt, 7); }
    if (this.t > this.len) { this.perkUp = 0; if (this.meal <= 0) { F.food = 0; this.n.clear(); this.cool = 1.5; this.stay = rnd(2.4, 3.6); O.say('fed'); O.sound('purr', L.pos, 0.8, 1); this.to('look'); return; } this.chew = true; this.warned = false; this.t = 0; L.t = 0; this.len = rnd(...D.chew); O.say('chew'); }
  }
  // somebody fumbled at her neck while her head was up
  felt(m) { if (this.s !== 'dine' || this.chew || this.t < 0.38 || !this.who(m)) return; this.O.say('felt', m); this.q = m; this.last.copy(m.pos); this.lost = 0; this.wait = 0.10; this.cool = 0; this.c.path = null; this.to('hunt'); this.O.spotted(m, true); }
  // it hangs. She runs from it, it runs with her
  panic_() { const L = this.L; this.supper = false; this.wild = true; this.q = null; this.toy = null; this.n.clear(); this.c.path = null; this.to('panic'); this.laps = 0; L.vel = 0; L.state = ST.perk; this.c.say('hiss', 1.1, 1); this.mad = (DINE[this.O.A.level] || DINE[1]).mad; }
  panic(dt) {
    const c = this.c, L = this.L, S = this.S, f = c.floor; if (this.t < 0.75) { const u = this.t / 0.75; L.state = ST.perk; L.hop = Math.sin(Math.min(1, u * 1.5) * Math.PI) * 0.17 * S; L.yaw += dt * 5; this.gaze(_a.copy(L.pos).setY(0), dt, 9); return; } L.hop = 0; if (this.t > this.mad) { this.t = 0; const T = this.O.truck, men = this.O.crew.filter(m => this.who(m)), p = T.runs && T.seat.some(i => i >= 0) ? T.prey : men.length ? pick(men) : null; this.c.path = null; if (p) { this.alarmed(p); this.O.say('awake'); } else { this.to('look'); } return; }
    if (!c.path) { for (let i = 0; i < 12; i++) { const q = f.random(); if (q[1] < 5.2 * S && q[0] < 7.4 * S && Math.hypot(q[0] - L.pos.x, q[1] - L.pos.z) > 2.6 * S && this.go(q[0], q[1])) break; } if (!c.path) return; } this.ahead(dt); c.walk(dt, 2.35); if (this.G.sound.every('miaow', 1.7)) c.say('meow', rnd(1.25, 1.5), 1);
  }
  ahead(dt) { const L = this.L; _a.set(-Math.sin(L.yaw), 0, -Math.cos(L.yaw)).multiplyScalar(2).add(L.pos).setY(0.22 * this.S + Math.sin(this.t * 0.9) * 0.1); this.gaze(_a, dt, 4); }
  // beside the basket, one eye open, facing the room
  guard(dt) { const L = this.L, B = this.O.basket, f = B.ry + Math.sin(this.t * 0.42 + 1) * 0.95; L.vel = 0; if (L.state === ST.groom && this.t > 6) { L.state = ST.lie; L.t = 0; } _a.copy(L.pos).add(_b.set(Math.sin(B.ry), 0, Math.cos(B.ry)).multiplyScalar(2)); this.c.turnTo(_a, dt, 1.4); _a.copy(L.pos).add(_b.set(Math.sin(f), 0, Math.cos(f)).multiplyScalar(2)).setY(0.06); this.gaze(_a, dt, 3);
    if (this.t > 1.4 && this.t > this.countT) { this.countT = this.t + 7; const n = this.O.A.men.filter(m => m.bot && !m.gone && m.cap === 1).length; if (this.known >= 0 && n < this.known) { this.cross = this.K.walk * 0.8; this.O.say('missing'); this.known = n; this.to('stroll'); this.way = null; this.c.path = null; return; } this.known = n; }
    if (this.t > this.until) { this.to('stroll'); this.c.path = null; } }
  stroll(dt) { const c = this.c, L = this.L, S = this.S; if (!c.path) { if (this.way) { this.way = null; this.to('idle'); L.state = Math.random() < 0.45 ? ST.groom : ST.sit; L.t = 0; this.until = this.m === 1 || this.cross > 0 ? rnd(2, 4.2) : rnd(4, 9); return; } if (this.m === 1 && !this.wild) { if (this.walkT <= 0) { this.to('home'); return; } for (let i = 0; i < 8; i++) { const w = this.somewhere(i); if (w && Math.hypot(w[0] - L.pos.x, w[1] - L.pos.z) > 0.7 * S && this.go(w[0], w[1])) { this.way = w; break; } } if (!c.path && L.state !== ST.jump) { this.to('idle'); L.state = ST.sit; this.until = 2; } if (!c.path) return; } else if (this.cross > 0 && !this.wild) { const men = this.O.A.men.filter(m => m.alive && !m.gone && !m.grabbed && m.cap !== 1 && m.cap !== 4 && !(m.seat >= 0)); for (let i = 0; i < 6 && !c.path; i++) { const m = men.length ? pick(men) : null, q = m ? c.floor.nearest(m.feet.x + rnd(-1.3, 1.3) * S, m.feet.z + rnd(-1.3, 1.3) * S, 8) : null; if (q && Math.hypot(q[0] - L.pos.x, q[1] - L.pos.z) > 0.6 * S && this.go(q[0], q[1])) { this.way = q; break; } } if (!c.path && L.state !== ST.jump) { this.to('idle'); L.state = ST.sit; this.until = 1.5; return; } } else if (this.m === 3) { const men = this.O.crew.filter(m => m.alive && !m.grabbed && !(m.seat >= 0)); for (let i = 0; i < 8 && !c.path; i++) { const m = i < 2 && men.length && Math.random() < this.K.nose * (this.cross > 0 ? 1 : 0.55) ? pick(men) : null, w = m ? c.floor.nearest(m.feet.x + rnd(-1.1, 1.1) * S, m.feet.z + rnd(-1.1, 1.1) * S, 8) : (q => [q[0] * S, q[1] * S])(pick(SHELVES)); if (w && Math.hypot(w[0] - L.pos.x, w[1] - L.pos.z) > 1.0 * S && this.go(w[0], w[1])) { this.way = w; break; } } if (L.state === ST.jump) return; if (!c.path) { this.to('idle'); L.state = ST.sit; this.until = 2; return; } } else for (let i = 0; i < 6; i++) { const w = pick(ROUND); if (Math.hypot(w[0] * S - L.pos.x, w[1] * S - L.pos.z) > 1.4 * S && this.go(w[0] * S, w[1] * S)) { this.way = w; break; } } if (!c.path) { this.to('home'); return; } } this.ahead(dt); c.walk(dt, 0.72); }
  idle(dt) { const L = this.L, a = L.yaw + Math.sin(this.t * 0.8) * 0.9; L.vel = 0; _a.set(-Math.sin(a), 0, -Math.cos(a)).multiplyScalar(2).add(L.pos).setY(0.1); this.gaze(_a, dt, 3); if (this.t > this.until) { if (this.m === 1 || this.m === 3 || this.wild) this.rest(); else this.to(this.cross > 0 || Math.random() < 0.45 ? 'stroll' : 'home'); this.c.path = null; } }
  // where to next, in the playroom: often past somebody, sometimes past the truck
  somewhere(i) { const O = this.O, S = this.S, f = this.c.floor, r = i ? 1 : Math.random(), men = O.crew.filter(m => m.alive && !m.grabbed), near = (p, d) => f.nearest(p.x + rnd(-d, d) * S, p.z + rnd(-d, d) * S, 6); if (r < this.K.nose && men.length) return near(pick(men).feet, 0.7); if (r < this.K.nose + 0.20) return near(O.truck.pos, 0.6); for (let k = 0; k < 20; k++) { const q = f.random(); if (q[0] < 0.1 * S && q[1] > 8.5 * S) return q; } return null; }

  // after somebody
  hunt(dt) {
    const c = this.c, L = this.L, q = this.q, S = this.S, K = this.K; if (!q || !this.who(q)) { this.q = null; if (!this.other()) { this.cool = 0.6; this.to('look'); } return; }
    if (this.wait > 0) { this.wait -= dt; L.vel = 0; c.path = null; if (L.state !== ST.sit && L.state !== ST.lie) L.state = ST.sit; this.gaze(q.pos, dt, 14); if (this.wait <= 0) this.G.sound.every('growl', 2) && c.say('meow', 1.35, 0.7); return; }
    const sp = this.speed(q), seen = this.sees(q.pos), d = this.flat(q.pos); if ((seen || (q.truck && d < 5.5 * S)) && sp > 0.05) { this.last.copy(q.pos); this.lost = 0; } else this.lost += dt; /* the truck she can follow by ear */ this.gaze(this.last, dt, 10);
    if (q.truck) { this.drive(dt, q, seen, d); return; }
    if (this.lost > 0.22 && d < 0.62 * S) { c.path = null; L.vel = 0; L.state = ST.sit; } // close enough to have a good look
    if (this.lost > K.grace) { this.to('stare'); c.path = null; L.state = ST.sit; L.t = 0; return; } // nothing moves any more: was that a mouse, or a toy?
    const reach = 1.12 * S; if (this.cool <= 0 && seen && sp > 0.05 && d < reach && q.pos.y - L.pos.y < 0.8 * S) { if (c.turnTo(q.pos, dt, 15) < 0.8) { this.crouch(q); return; } }
    if (this.lost > 0.22 && d < 0.62 * S) return;
    if ((this.plan = (this.plan || 0) - dt) <= 0 || !c.path) { this.plan = 0.30; const n = c.floor.nearest(this.last.x, this.last.z, 9); if (!n || Math.hypot(n[0] - this.last.x, n[1] - this.last.z) > 0.44 * S) { if (n && this.flat(_a.set(n[0], 0, n[1])) > 0.3) this.go(n[0], n[1]); else { this.to('paw'); c.path = null; L.t = 0; return; } } else if (this.flat(this.last) > 0.12) this.go(this.last.x, this.last.z); }
    if (L.state === ST.jump) return; if (c.path) { L.state = ST.walk; c.walk(dt, d < 1.5 * S ? Math.min(K.chase, 1.5) : K.chase); } else { L.vel = 0; L.state = ST.stalk; c.turnTo(this.last, dt, 9); if (this.t > 9) { this.to('stare'); } }
  }
  // low to the floor, back end wiggling: this is where he will be when she lands, unless he does something about it
  crouch(q) { const w = this.K.wind * (q.truck ? 1 : 0.8); this.mark = (this.mark || new V3()).copy(q.pos).addScaledVector(q.vel, w + 0.2); this.windT = w; this.c.path = null; this.L.vel = 0; this.L.state = ST.stalk; this.L.t = 0; this.to('aim'); this.O.say('aim', q.truck ? -2 : q); if (this.G.sound.every('growl', 1.2)) this.c.say('growl', 1.1, 0.8); }
  aim(dt) { const q = this.q, c = this.c, L = this.L; if (!q || !this.who(q)) { this.to('look'); return; } L.vel = 0; L.state = ST.stalk; c.turnTo(this.mark, dt, 12); this.gaze(q.pos, dt, 14); if (this.t < this.windT) return; const at = _b.copy(q.pos).addScaledVector(q.vel, 0.2).sub(this.mark).multiplyScalar(this.K.track).add(this.mark), r = 1.25 * this.S; if (Math.hypot(at.x - L.pos.x, at.z - L.pos.z) > r) at.sub(L.pos).setLength(r).add(L.pos); L.tgt.copy(at); this.to('hunt'); c.spring(q, at.clone()); }
  // after the truck. Her ears are enough for that while it runs; under low furniture it is safe if it goes in far enough
  drive(dt, q, seen, d) {
    const c = this.c, L = this.L, S = this.S, K = this.K, sp = this.speed(q), n = c.floor.nearest(q.pos.x, q.pos.z, 9), out = n ? Math.hypot(n[0] - q.pos.x, n[1] - q.pos.z) / S : 9, cover = out > 0.17; if (cover && sp < 0.05) this.hid += dt; else this.hid = Math.max(0, this.hid - dt * 2); if (seen && !cover) this.lost = 0;
    if (this.cool <= 0 && seen && !cover && d < 1.08 * S && c.turnTo(q.pos, dt, 15) < 0.8) { this.crouch(q); return; }
    if (this.lost > K.grace * 1.6 || this.hid > K.grace * 2.6) { this.lostIt(); return; }
    if (cover && d < 0.48 * S && this.cool <= 0) { this.cool = 1.5; L.tgt.copy(q.pos); L.state = ST.play; L.t = 0; c.path = null; this.O.sound('swish', L.pos, 0.7, 1.1); this.O.caught(q); }
    if ((this.plan = (this.plan || 0) - dt) <= 0 || !c.path) { this.plan = 0.28; const a = sp > 0.05 ? Math.min(0.55, d / S * 0.28) : 0, g = c.floor.nearest(this.last.x + q.vel.x * a, this.last.z + q.vel.z * a, 9); if (g && this.flat(_a.set(g[0], 0, g[1])) > 0.16 * S) this.go(g[0], g[1]); } if (L.state === ST.jump) return;
    if (c.path) { L.state = ST.walk; c.walk(dt, K.chase); } else { L.vel = 0; if (L.state !== ST.play || L.t > 0.8) L.state = ST.stalk; c.turnTo(this.last, dt, 9); }
  }
  lostIt() { this.hid = 0; this.lost = 0; this.q = null; this.n.clear(); this.cool = this.K.off; this.c.path = null; this.L.state = ST.sit; this.O.say('lost'); this.O.sound('sniff', this.L.pos, 0.6, 1); this.stay = Math.min(3.4, this.K.off * 0.5); this.to('look'); }
  // is somebody else in plain sight?
  other() { let b = null, bv = 0.6; for (const [q, v] of this.n) if (v > bv && this.who(q)) { bv = v; b = q; } if (!b) return false; this.q = b; this.last.copy(b.pos); this.lost = 0; this.wait = 0; this.to('hunt'); return true; }
  // he got under something. She can't, but her arm can
  paw(dt) { const L = this.L, q = this.q, S = this.S; if (!q || !this.who(q)) { this.to('look'); return; } L.vel = 0; L.state = ST.play; L.tgt.copy(q.pos); this.c.turnTo(q.pos, dt, 8); this.gaze(q.pos, dt, 9); if (this.G.sound.every('paw', 0.55)) this.O.sound('swish', L.pos, 0.5, 1.2); if (this.speed(q) > 0.06) this.last.copy(q.pos); const n = this.c.floor.nearest(q.pos.x, q.pos.z, 9); if (n && Math.hypot(n[0] - q.pos.x, n[1] - q.pos.z) < 0.36 * S && this.speed(q) > 0.05) { this.lost = 0; this.to('hunt'); return; } if (this.t > 5.5) { this.cool = 2.5; this.n.set(q, 0); this.q = null; this.O.say('gaveup'); this.rest(); } }
  // nose to nose with something that may only be a toy
  stare(dt) { const L = this.L, q = this.q, K = this.K; if (!q || !this.who(q)) { this.to('look'); return; } L.vel = 0; if (L.state !== ST.sit) L.state = ST.sit; this.c.turnTo(this.last, dt, 6); this.gaze(this.last, dt, 7); const sp = this.speed(q); if (sp > 0.07 && this.sees(q.pos)) { if ((this.tw = (this.tw || 0) + dt) > 0.12) { this.tw = 0; this.last.copy(q.pos); this.lost = 0; this.wait = K.react * 0.4; this.cool = Math.min(this.cool, 0.2); this.to('hunt'); this.O.spotted(q, true); } } else this.tw = 0; if (this.t > K.stare) { const e = this.tricks.get(q), now = this.O.clock, n = e && now - e.t < K.mind ? e.n : 0, f = this.c.floor.nearest(q.pos.x, q.pos.z, 9), open = f && Math.hypot(f[0] - q.pos.x, f[1] - q.pos.z) < 0.24 * this.S; if (open && n >= K.fool && !(q.inv > 0)) { this.O.say('wise', q); this.crouch(q); return; } this.tricks.set(q, { n: n + 1, t: now }); this.n.set(q, 0); this.cool = 1.6; this.q = null; this.O.say('fooled', q); this.O.sound('sniff', L.pos, 0.6, 1); this.rest(); } }
  // paws back on the ground after a leap
  landed() { const L = this.L; this.c.settle(ST.sit); this.cool = this.q?.truck ? [2.1, 1.55, 1.15][this.O.A.level] ?? 1.5 : 0.75; if (this.got) { this.to('carry'); this.c.path = null; L.state = ST.carry; this.O.say('caught', this.got); return; } if (this.s === 'light') { this.lit += 1; return; } this.wait = 0.12; this.lost = Math.min(this.lost, 0.3); this.to('hunt'); }
  // home with the prize
  carry(dt) {
    const c = this.c, L = this.L, B = this.O.basket; if (!this.got || !this.got.grabbed) { this.got = null; this.to('look'); return; } if (!c.path) { const e = this.edge(); if (B.gap(L.pos) < 0.42 * this.S || this.t > 26) { this.to('drop'); L.vel = 0; return; } const up = !this.go(e[0], e[1], ST.carry); if (L.state === ST.jump) return; if (up) { L.state = ST.carry; L.pos.x += (e[0] - L.pos.x) * Math.min(1, dt); L.pos.z += (e[1] - L.pos.z) * Math.min(1, dt); } } L.state = ST.carry; _a.set(-Math.sin(L.yaw), 0, -Math.cos(L.yaw)).multiplyScalar(2).add(L.pos).setY(0.36 * this.S); this.gaze(_a, dt, 6); if (c.path) c.walk(dt, 0.98); if (!c.path && B.gap(L.pos) < 0.5 * this.S) this.to('drop');
  }
  drop(dt) { const L = this.L, B = this.O.basket; L.vel = 0; L.state = ST.eat; L.t = 0; this.c.turnTo(B.c, dt, 7); this.gaze(_a.copy(B.c).setY(0.03), dt, 9); if (this.t > 0.75) { const m = this.got; this.got = null; this.drops++; if (m) this.O.jail(m); L.state = ST.sit; this.cool = 2.5; this.O.sound('purr', L.pos, 0.7, 1); if (this.other()) return; if (this.m === 1) this.walkT = Math.min(this.walkT, 4); this.to(this.m === 1 && !this.wild ? 'home' : 'look'); } }

  // ---------- amusements ----------
  play(dt) {
    const c = this.c, L = this.L, b = this.toy, S = this.S, O = this.O; if (!b || b.done) { this.toy = null; this.to('look'); return; } this.gaze(b.pos, dt, 10); const d = this.flat(b.pos); if (!this.on && d > 0.27 * S) { if (this.t > 12) { b.stale = O.t + 20; this.to('look'); return; } if (!c.path || (this.plan = (this.plan || 0) - dt) <= 0) { this.plan = 0.4; if (!this.go(b.pos.x, b.pos.z)) { b.stale = O.t + 20; this.to('look'); return; } if (L.state === ST.jump || !c.path) return; } c.walk(dt, 1.55); return; }
    if (!this.on) { this.on = 1; this.t = 0; c.path = null; O.say('playing', -1, b.k); } L.vel = 0; L.state = ST.play; L.tgt.copy(b.pos); c.turnTo(b.pos, dt, 7); if (d > 0.20 * S) { const k = Math.min(1, dt * 3.5), n = c.floor.free(b.pos.x, b.pos.z) || d > 0.34 * S; if (n) { L.pos.x += (b.pos.x - L.pos.x) * k * 0.5; L.pos.z += (b.pos.z - L.pos.z) * k * 0.5; } }
    if ((this.bat = (this.bat || 0) - dt) <= 0) { this.bat = rnd(0.32, 0.62); const a = L.yaw + rnd(-1.5, 1.5) + (Math.random() < 0.25 ? Math.PI : 0), v = rnd(0.18, 0.46); b.vel.set(-Math.sin(a) * v, rnd(0.10, 0.42), -Math.cos(a) * v); b.rest = false; O.sound('woolhit', b.pos, 0.7, rnd(0.85, 1.2)); } if (this.t > this.K.play * (b.k === 2 ? 0.45 : b.k === 3 ? 1.25 : 1) * (this.wild ? 0.5 : 1)) { this.on = 0; b.stale = O.t + 22; if (b.k >= 3) { b.rest = true; b.run = 0; b.vel.set(0, 0, 0); b.stale = O.t + 6; } this.toy = null; this.cool = 0.8; O.say('bored', -1, b.k); this.rest(); }
  }
  eat(dt) {
    const c = this.c, L = this.L, b = this.toy, S = this.S, O = this.O; if (!b || b.done) { this.toy = null; this.on = 0; this.to('look'); return; } const d = this.flat(b.pos); this.gaze(b.pos, dt, 10); if (!this.on && d > 0.235 * S) { if (this.t > 12) { b.stale = O.t + 30; this.to('look'); return; } if (!c.path || (this.plan = (this.plan || 0) - dt) <= 0) { this.plan = 0.5; if (!this.go(b.pos.x, b.pos.z)) { b.stale = O.t + 30; this.to('look'); return; } if (L.state === ST.jump) return; } if (d < 0.40 * S && c.path) { c.path = null; } if (c.path) c.walk(dt, 1.05); else { c.turnTo(b.pos, dt, 6); const k = Math.min(1, dt * 2.6); L.pos.x += (b.pos.x - L.pos.x) * k * (d > 0.22 * S ? 1 : 0); L.pos.z += (b.pos.z - L.pos.z) * k * (d > 0.22 * S ? 1 : 0); L.state = ST.walk; L.vel = 0.3; if (this.t > 9) this.on = 1; } return; }
    if (!this.on) { this.on = 1; this.t = 0; c.path = null; O.say('eating', b); } L.vel = 0; L.state = ST.eat; c.turnTo(b.pos, dt, 5); if (this.G.sound.every('crunch', 0.42)) O.sound('crunch', b.pos, 0.6, rnd(0.9, 1.15)); const E = this.K.eat * (this.wild ? 0.6 : 1); b.left = 1 - this.t / E; if (this.t > E) { this.on = 0; b.done = true; this.toy = null; this.cool = 1.2; O.sound('purr', L.pos, 0.8, 1); this.stay = rnd(2.2, 3.4); this.to('look'); }
  }
  // the red dot. Nobody has ever caught it
  light(dt) {
    const c = this.c, L = this.L, S = this.S, O = this.O; let b = null, bd = 6 * S; for (const m of O.A.men) if (m.dot && m.dotT > O.t - 0.25 && m.dot.y < 0.6 * S) { const d = this.flat(m.dot); if (d < bd) { bd = d; b = m; } } if (b) { this.dot.vel.copy(b.dot).sub(this.dot.pos).divideScalar(Math.max(dt, 0.004)).clampLength(0, 2); this.dot.pos.copy(b.dot); this.miss = 0; } else this.miss = (this.miss || 0) + dt; const p = this.dot.pos; this.gaze(p, dt, 16); this.lit += dt;
    if (this.miss > 0.8) { this.cool = 0.4; this.to('look'); this.stay = 1.6; c.path = null; return; } if (this.lit > this.K.bored) { this.lit = 0; this.tired = 14; O.say('tired'); this.rest(); return; }
    const d = this.flat(p); if (d < 0.50 * S && this.cool <= 0 && this.miss < 0.1) { if (c.turnTo(p, dt, 16) < 0.6) { this.cool = rnd(0.7, 1.4); c.path = null; c.spring(this.dot, p.clone()); return; } } if (d > 0.30 * S && ((this.plan = (this.plan || 0) - dt) <= 0 || !c.path)) { this.plan = 0.22; this.go(p.x, p.z); if (L.state === ST.jump) return; } if (c.path && d > 0.30 * S) { L.state = ST.walk; c.walk(dt, d > 1.2 * S ? 1.75 : 1.15); } else { c.path = null; L.vel = 0; L.state = ST.stalk; c.turnTo(p, dt, 9); }
  }
}
void lerp;
function O_radio(O) { const W = O.lib.radio; return W.hot > 0 || W.call > 0 && W.hush <= 0 && O.phase === 1 ? W : null; } // is there something to hit?
