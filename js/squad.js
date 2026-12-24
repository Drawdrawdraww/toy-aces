// Army men with friends. The host's computer runs the war: bots, health, who gets which gun, which blocks fall. Every friend runs his own
// soldier and judges his own shots, so what you see in your sights is what you hit. Thirty times a second everybody says where they are
// and what happened; the others show it a blink later, smoothly and in the right order.
import * as THREE from 'three';
import { GUNS } from './guns.js?v=39';
import { MOST } from './match.js?v=39';
import { FLAK } from './raid.js?v=39';
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, UP = new V3(0, 1, 0), RATE = 1 / 30, PLACES = MOST;
const BONES = ['chest', 'head', 'spine', 'pelvis', 'uaL', 'uaR', 'faL', 'faR', 'thL', 'thR', 'shL', 'shR', 'ftL', 'ftR', 'haL', 'haR'], F = { alive: 1, ground: 2, crouch: 4, dash: 8, inv: 16, flow: 32, ready: 64, slide: 128, plane: 256 };
const clock = () => performance.now() / 1000, I = (v, k) => Math.round(v * k), turn = d => d - Math.round(d / (Math.PI * 2)) * Math.PI * 2, num = a => Array.isArray(a) && a.every(v => typeof v !== 'number' || Number.isFinite(v));
const vec = (a, i, k) => new V3((+a[i] || 0) / k, (+a[i + 1] || 0) / k, (+a[i + 2] || 0) / k), put = (v, k) => [I(v.x, k), I(v.y, k), I(v.z, k)];

// one player's words arriving over the wire: works out how late they come, and plays them back in step
class Stream {
  constructor() { this.off = null; this.jit = 0.012; this.Q = []; }
  heard(T) { const d = T - clock(); if (this.off === null) this.off = d; else { this.jit += (Math.min(0.2, Math.abs(d - this.off)) - this.jit) * 0.06; this.off = d > this.off ? d : this.off + (d - this.off) * 0.02; } }
  get delay() { return clamp(0.040 + this.jit * 2.2, 0.045, 0.18); }
  get now() { return this.off === null ? -1e9 : clock() + this.off - this.delay; }
  add(T, fn) { this.Q.push([T, fn]); if (this.Q.length > 2000) this.run(1e12); }
  run(t = this.now) { while (this.Q.length && this.Q[0][0] <= t) { const f = this.Q.shift()[1]; try { f(); } catch (e) { console.error(e); } } }
}

export class Squad {
  constructor(A, host) { this.A = A; this.G = A.G; this.host = host; this.E = []; this.T = 0; this.streams = new Map(); this.guests = new Map(); this.fresh = new Set(); this.burns = new Map(); this.dirty = false; A.guest = !host; A.field.forts.guest = !host; if (host) { A.field.forts.onBreak = p => this.fresh.add(p); A.field.forts.onRest = p => this.say('z', p.i, ...put(p.p, 1e4), ...[p.q.x, p.q.y, p.q.z, p.q.w].map(v => I(v, 1e4))); } }
  stream(id) { let s = this.streams.get(id); if (!s) this.streams.set(id, s = new Stream()); return s; }
  say(k, ...a) { this.E.push([k, clock(), ...a]); }
  idx(m) { return this.A.men.indexOf(m); }
  // who did it, in as few letters as possible
  who(by) { const A = this.A, m = A.get(by) || A.men.find(q => q.plane && q.plane.id === by); return m ? this.idx(m) : by; }
  back(w) { return typeof w === 'number' ? this.A.men[w]?.id : ['cat', 'train', 'fort'].includes(w) ? w : 'fort'; }

  // ---------- where everybody is ----------
  state(m) { const f = (m.alive ? F.alive : 0) | (m.ground ? F.ground : 0) | (m.crouch > 0.5 ? F.crouch : 0) | (m.dash || (m === this.A.me && this.A.sprint) ? F.dash : 0) | (m.inv > 0 ? F.inv : 0) | (m.flow > 0 ? F.flow : 0) | (m.pup ? (m.rdy ? F.ready : 0) : !m.bot || m.ai?.tgt || m.rel || this.A.t - (m.loud ?? -9) < 1.6 ? F.ready : 0) | ((m === this.A.me ? this.A.slideT > 0 : m.slide) ? F.slide : 0) | (m.plane ? F.plane : 0); return [f, ...put(m.feet, 1e4), I(m.yaw % (Math.PI * 2) + (m.ry || 0), 1e3), I(m.pitch + (m.rp || 0), 1e3), I(clamp(m.hp, 0, 100), 1), I(m.lean || 0, 100), I(m.pup ? m.rlp || 0 : this.A.rl(m), 100), I(m.mel || 0, 100), I(m.burn || 0, 100), m.gi, m.lf || 0]; }
  tick(dt) {
    const A = this.A, net = this.G.net; for (const s of this.streams.values()) s.run(); if ((this.T -= dt) > 0) return; this.T = Math.max(0, this.T + RATE); const now = clock();
    if (this.host) { for (const p of this.fresh) this.say('k', p.i, ...put(p.p, 1e4), ...[p.q.x, p.q.y, p.q.z, p.q.w].map(v => I(v, 1e4)), ...put(p.v, 1e3), ...put(p.w, 1e2), I(p.char, 100)); this.fresh.clear(); if (this.dirty) { this.dirty = false; this.say('b', A.men.map(m => [m.step, m.kills, m.deaths, m.run, m.best, m.place, m.plane ? m.plane.id : 0, Math.round(m.flagT || 0), m.tg || 0, m.downs || 0, Math.round(m.dmg || 0)]), A.need); } }
    for (const [m, b] of this.burns) this.say('h', this.idx(m), I(b.d, 10), 1, 1, 0, 13, ...put(b.dir, 1e3), 0, 500, 0, 4, 0, 0, 0, 0, 0, I(b.h, 100)); this.burns.clear();
    const e = this.E.map(x => { x[1] = I(x[1] - now, 1e3); return x; }); this.E = []; const T = +now.toFixed(4);
    if (this.host) { if (net.conns.size) net.broadcast({ t: 'As', T, n: +this.G.now.toFixed(3), h: A.hold ? A.hold.pack() : 0, m: A.men.map(m => this.state(m)), e }); } else net.send('host', { t: 'Am', T, s: this.state(A.me), e });
  }
  // a soldier someone else is moving: between the last two things we heard about him, a moment ago
  hear(m, T, s) { if (s.length !== 13 || !num(s)) return; if ((s[12] | 0) < (m.lf || 0)) return; const B = m.buf ||= []; B.push({ T, s }); if (B.length > 40) B.shift(); }
  follow(m, dt, st) {
    const B = m.buf, A = this.A, t = st.now, lf = m.lf || 0; if (!B) return; while (B.length && (B[0].s[12] | 0) < lf) B.shift(); if (!B.length || (B[0].s[12] | 0) !== lf) return; while (B.length > 2 && B[1].T <= t && (B[1].s[12] | 0) === lf) B.shift(); const a = B[0], b = B[1] && (B[1].s[12] | 0) === lf ? B[1] : a, gap = b.T - a.T, k = gap > 1e-4 ? clamp((t - a.T) / gap, 0, 1.6) : 0, s = a.s, e = b.s, f = (k > 0.5 ? e : s), P = i => lerp(s[i], e[i], k) / 1e4;
    const x = P(1), y = P(2), z = P(3), far = Math.hypot(e[1] - s[1], e[3] - s[3]) > 6000; if (far) m.feet.set(e[1] / 1e4, e[2] / 1e4, e[3] / 1e4); else m.feet.set(x, y, z); if (gap > 1e-4 && k < 1.55 && !far) { const g = 1e4 * gap, q = 1 - Math.exp(-dt * 26); m.vel.x += ((e[1] - s[1]) / g - m.vel.x) * q; m.vel.y += ((e[2] - s[2]) / g - m.vel.y) * q; m.vel.z += ((e[3] - s[3]) / g - m.vel.z) * q; } else m.vel.multiplyScalar(Math.exp(-dt * 14));
    m.yaw = s[4] / 1e3 + turn((e[4] - s[4]) / 1e3) * Math.min(k, 1); m.pitch = lerp(s[5], e[5], Math.min(k, 1)) / 1e3; m.rp = m.ry = 0; m.ground = !!(f[0] & F.ground); m.crouch += ((f[0] & F.crouch ? 1 : 0) - m.crouch) * Math.min(1, dt * 14); m.dash = !!(f[0] & F.dash); m.rdy = !!(f[0] & F.ready); m.slide = !!(f[0] & F.slide); m.lean = f[7] / 100; m.rlp = lerp(s[8], e[8], e[8] < s[8] ? 0 : k) / 100;
    const mel = f[9] / 100; if (mel > 0 && !(m.mel > 0)) { this.G.sound.play('whoosh', { pos: m.pos, vol: 0.7, ref: 0.3 }); m.troop.chest.v.y -= 5; } m.mel = mel; if (f[11] !== m.gi && GUNS[f[11]]) { m.gi = f[11]; m.troop.hold(m.gun.k); }
    if (!this.host) { m.hp = f[6]; m.burn = f[10] / 100; m.inv = f[0] & F.inv ? 0.1 : 0; } m.pump = Math.max(0, (m.pump || 0) - dt / (60 / m.gun.rpm)); m.cd = Math.max(0, (m.cd || 0) - dt); m.quiet = (m.quiet || 0) + dt; if (m.quiet > 0.5) m.shotN = 0; m.pos.copy(m.feet); m.pos.y += (m.crouch > 0.5 ? 0.062 : 0.088) * 0.55;
    if (f[0] & F.flow && m.alive) { m.gushT = (m.gushT || 0) + dt; for (let i = 0; m.gushT > 0.05 && i < 3; i++) { m.gushT -= 0.05; A.gush(m, GUNS.find(g => g.fire)); } }
  }

  // ---------- saying what happened ----------
  fired(m, g, eye, aim, sp, seed) { this.say('f', this.idx(m), g.flak ? 99 : GUNS.indexOf(g), ...put(eye, 1e4), ...put(aim, 1e5), I(sp, 1e5), seed); }
  how(m, how) { const g = how.g ? GUNS.findIndex(q => q.k === how.g.k) : -1, kind = how.bash ? (how.bash > 1 ? 3 : 2) : how.fire ? 4 : how.crush ? 5 : how.boom ? 1 : 0; return [how.zone ?? 1, Math.min(40, how.n || 1), Math.max(0, BONES.indexOf(how.bone)), g, ...put(how.dir, 1e3), ...put(_v.copy(how.at || m.pos).sub(m.feet).clampLength(0, 0.4), 1e4), kind, I(how.push ?? -1, 100), I(how.boom || 0, 100), ...put(how.from ? _v.copy(how.from).sub(m.feet) : _v.set(0, 0, 0), 1e4)]; }
  unhow(m, a, i) { const kind = a[i + 10], g = GUNS[a[i + 3]] || null, bash = kind === 2 ? 1 : kind === 3 ? 2 : 0; return { zone: clamp(a[i] | 0, 0, 2), n: clamp(a[i + 1] | 0, 1, 40), bone: BONES[a[i + 2]] || 'chest', g: bash ? { k: 'bash', dmg: 62, rec: { shake: 0.4 } } : g, dir: vec(a, i + 4, 1e3).normalize(), at: vec(a, i + 7, 1e4).add(m.feet), bash: bash || undefined, fire: kind === 4 ? 1 : undefined, crush: kind === 5 ? 1 : undefined, push: a[i + 11] < 0 ? undefined : clamp(a[i + 11] / 100, 0, 2), boom: a[i + 12] > 0 ? a[i + 12] / 100 : undefined, from: a[i + 12] > 0 ? vec(a, i + 13, 1e4).add(m.feet) : undefined }; }
  // a friend hit somebody (told to the host)
  hit(m, dmg, how) { this.say('h', this.idx(m), I(dmg, 10), ...this.how(m, how), 0); }
  scorch(m, dmg, heat, dir) { const b = this.burns.get(m) || { d: 0, h: 0, dir: new V3() }; b.d += dmg; b.h += heat; b.dir.copy(dir).normalize(); this.burns.set(m, b); }
  // the host has settled it (told to everyone)
  hurt(m, dmg, by, how) { if (this.host && m.hp > 0) this.say('h', this.idx(m), this.who(by), I(dmg, 10), I(m.hp, 1), ...this.how(m, how)); }
  fell(m, by, how) { if (this.host) this.say('d', this.idx(m), this.who(by), ...this.how(m, how), ...put(m.feet, 1e4), ...put(m.vel, 1e3), I(m.yaw, 1e3), I(m.back - this.A.t, 10)); }
  spawned(m) { if (this.host) this.say('p', this.idx(m), ...put(m.feet, 1e4), m.step, m.lf); }
  winged(m) { if (this.host) this.say('w', this.idx(m), m.place, m.plane ? m.plane.id : m.id); }
  ended() { if (this.host) this.say('x', this.A.hold ? this.A.hold.win : 0); }
  pool(p) { this.say('l', this.who(p.o), ...put(p.p, 1e4), I(p.r, 1e4), I(p.t, 10)); }
  seat(m) { this.say('n', this.idx(m), m.id, m.name, m.color, m.bot ? 1 : 0, m.step, m.kills, m.deaths, m.team || 0); }
  // everything a newcomer needs, or everybody at the start of a match
  whole(go) { const A = this.A, L = A.field.forts; return { t: 'Ag', go: go ? 1 : 0, lv: A.level, over: A.over ? 1 : 0, at: +A.t.toFixed(2), need: A.need, hold: A.hold ? A.hold.pack() : 0, game: A.hold ? A.hold.key : '', men: A.men.map(m => [m.id, m.name, m.color, m.bot ? 1 : 0, m.step, m.kills, m.deaths, m.run, m.best, m.place, m.plane ? m.plane.id : 0, m.alive ? 1 : 0, ...put(m.feet, 1e4), I(m.yaw, 1e3), I(m.hp, 1), m.lf || 0, m.gone ? 1 : 0, m.team || 0, Math.round(m.flagT || 0)]), pl: A.places.map(m => this.idx(m)), forts: go ? [] : L.P.filter(p => p.st).map(p => [p.i, ...put(p.p, 1e4), I(p.q.x, 1e4), I(p.q.y, 1e4), I(p.q.z, 1e4), I(p.q.w, 1e4), I(p.char, 100)]) }; }
  begun() { if (!this.host) return; this.E = []; this.fresh.clear(); this.burns.clear(); for (const s of this.streams.values()) s.Q = []; this.dirty = true; const w = this.whole(true); for (const id of this.guests.keys()) this.G.net.send(id, w); }

  // ---------- hearing it ----------
  data(from, m) {
    const A = this.A, G = this.G; if (this.host) {
      if (m.t === 'Ar') { const p = G.planes.get(from); if (!p || this.guests.has(from)) return; if (A.op && A.op.crew.length >= 4) { G.net.send(from, { t: 'Aw', full: 1 }); return; } this.guests.set(from, { name: p.name, color: p.own || p.color }); this.stream(from); if (A.over) { G.net.send(from, { t: 'Aw' }); return; } if (!this.enlist(from)) G.net.send(from, this.whole(false)); }
      else if (m.t === 'Am' && Number.isFinite(m.T)) { const k = A.get(from), s = this.stream(from), p = G.planes.get(from); if (p) p.lastSeen = G.now; if (!k || !k.pup) return; s.heard(m.T); if (Array.isArray(m.s)) this.hear(k, m.T, m.s); for (const e of Array.isArray(m.e) ? m.e.slice(0, 200) : []) if (num(e)) s.add(m.T + (+e[1] || 0) / 1e3, () => this.told(k, e)); }
      return;
    }
    if (m.t === 'Aw' && m.full) { this.onFull?.(); return; }
    if (m.t === 'Ag' && Array.isArray(m.men)) { const s = this.stream('host'); s.Q = []; this.E = []; if (A.on) { A.begin(m); A.shown = false; } else this.onStart?.(m); }
    else if (m.t === 'Aw') { if (!A.on) this.onWait?.(); }
    else if (m.t === 'As' && A.on && Number.isFinite(m.T)) { const s = this.stream('host'); s.heard(m.T); if (Number.isFinite(m.n)) { const d = m.n - G.now; A.shift = Math.abs(d - (A.shift || 0)) > 0.4 ? d : A.shift + (d - A.shift) * 0.05; } if (A.hold && m.h) s.add(m.T, () => A.hold.hear(m.h)); const L = Array.isArray(m.m) ? m.m : []; for (const e of Array.isArray(m.e) ? m.e.slice(0, 900) : []) { if (!Array.isArray(e)) continue; const T = m.T + (+e[1] || 0) / 1e3, me = this.idx(A.me), now = (e[0] === 'h' && e[2] === me) || (e[0] === 'd' && e[3] === me); if (now) this.learn(e); else s.add(T, () => this.learn(e)); } L.forEach((q, i) => { const k = A.men[i]; if (!k || !Array.isArray(q)) return; if (k !== A.me) this.hear(k, m.T, q); else if ((q[12] | 0) === (k.lf || 0) && k.alive) { k.hp = q[6]; k.burn = q[10] / 100; } }); }
  }
  // the host: what a friend says he did
  told(m, e) {
    const A = this.A, G = this.G; if (A.over) return; if (e[0] === 'o') { A.op?.told(m, e); return; } if (e[0] === 'f') { if (!m.alive) return; this.shoot(m, e, 3); }
    else if (e[0] === 'h') { const v = A.men[e[2]], d = clamp(e[3] / 10, 0, 400); if (!v || v === m && !(e[14] === 1)) return; const how = this.unhow(v, e, 4); if (how.fire) { if (v.alive && !(v.inv > 0) && !v.plane) A.blaze.touch(v, m.id, d, how.dir, clamp(e[20] / 100, 0, 1)); return; } if (v.inv > 0) return; how.all = how.boom || how.n < 2 ? null : Array.from({ length: Math.min(6, how.n) }, () => [how.at.clone().add(_v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.016)), how.bone]); A.hurt(v, d, m.id, how); }
    else if (e[0] === 't') { const R = A.raid, t = R?.T[e[2]]; if (t && !t.dead && R.phase === 'raid') R.hurt(t, clamp(e[3] / 10, 0, 6), m); }
    else if (e[0] === 'm') { const R = A.raid, p = R?.P[(e[3] | 0) - 1]; if (!R) return; if (p) R.man(m, p); else R.leave(m); }
    else if (e[0] === 'l') { const p = { p: vec(e, 3, 1e4), r: clamp(e[6] / 1e4, 0.005, 0.05), t: clamp(e[7] / 10, 0, 5), o: m.id }; A.blaze.pools.push(p); this.pool(p); }
  }
  shoot(m, e, i) { const g = e[i] === 99 ? FLAK : GUNS[e[i]]; if (!g || g.fire || (g.flak && !(this.A.raid && m.post >= 0))) return; const eye = vec(e, i + 1, 1e4), aim = vec(e, i + 4, 1e5); if (aim.lengthSq() < 0.5) return; aim.normalize(); const sp = clamp(e[i + 7] / 1e5, 0, 0.4), seed = Math.max(1, Math.abs(e[i + 8] | 0)); if (g.flak) { if (this.host) this.fired(m, g, eye, aim, sp, seed); this.A.raid.shell(m, eye, aim, sp, seed); return; } if (GUNS[m.gi] !== g) { m.gi = e[i]; m.troop.hold(g.k); } if (this.host) this.fired(m, g, eye, aim, sp, seed); m.quiet = 0; m.shotN = (m.shotN || 0) + 1; m.loud = this.A.t; if (g.pump) m.pump = 1; this.A.loose(m, g, eye, aim, sp, seed); }
  // a friend: what the host says happened
  learn(e) {
    const A = this.A, G = this.G, k = e[0], m = A.men[e[2]]; if (k === 'f') { if (m && m !== A.me && m.alive && m.troop) this.shoot(m, e, 3); return; }
    if (k === 'k') { A.field.forts.told(e[2], vec(e, 3, 1e4), new Q4(e[6], e[7], e[8], e[9]).normalize(), vec(e, 10, 1e3), vec(e, 13, 1e2), e[16] / 100); return; } if (k === 'z') { A.field.forts.lay(e[2], vec(e, 3, 1e4), new Q4(e[6], e[7], e[8], e[9]).normalize()); return; }
    if (k === 'l') { if (A.men[e[2]] !== A.me) A.blaze.pools.push({ p: vec(e, 3, 1e4), r: e[6] / 1e4, t: e[7] / 10, o: this.back(e[2]) }); return; }
    if (k === 'O') { A.op?.news(String(e[2]), e[3] | 0, e[4] | 0); return; } if (k === 'S') { G.sound.play(String(e[2]), { pos: new V3(e[3] / 1e3, e[4] / 1e3, e[5] / 1e3), vol: clamp(e[6] / 100, 0, 1.5), rate: clamp(e[7] / 100, 0.3, 2.5), ref: 0.8 }); return; }
    if (k === 'R') { if (A.raid) A.raid.turn(e[2] | 0, e[3] === 2 ? 2 : 1); return; } if (k === 'T') { const R = A.raid, t = R?.T[e[2]]; if (t && !t.dead) { t.hp = 0; R.down(t, A.men[e[3]] || null); } return; }
    if (k === 'x') { if (A.hold) A.hold.win = e[2] === 2 ? 2 : 1; A.end(); return; }
    if (k === 'b') { const L = e[2]; if (e[3]) A.need = clamp(e[3] | 0, 1, 3); let mine = false; L.forEach((r, i) => { const q = A.men[i]; if (!q) return; const was = q.step; q.step = r[0]; q.kills = r[1]; q.deaths = r[2]; q.run = r[3]; q.best = r[4]; q.flagT = r[7] | 0; q.tg = r[8] | 0; q.downs = r[9] | 0; q.dmg = r[10] | 0; if (r[6]) q.pid = r[6]; if (q === A.me && was !== q.step) { mine = true; if (q.alive && q.step < GUNS.length) q.swap = q.step > was ? 0.27 : 0.4; if (q.step === GUNS.length - 1 && was < q.step) G.hud.medal('Last gun'); } else if (q.step === GUNS.length - 1 && was < q.step) G.hud.feed(`${q.name} is on the last gun`, q.color); }); void mine; A.checkLead(); A.board(); return; }
    if (k === 'n') { this.settle(+e[2], String(e[3]), String(e[4]).slice(0, 14), String(e[5]), !!e[6], e[7] | 0, e[8] | 0, e[9] | 0, clamp(e[10] | 0, 0, 2)); return; }
    if (!m) return; if (k === 'g') { A.bench(m); A.board(); return; }
    if (k === 'h') { const by = this.back(e[3]); if (!m.alive) return; A.hurt(m, clamp(e[4] / 10, 0, 400), by, { ...this.unhow(m, e, 6), net: 1, hp: e[5] }); if (by === 'cat' && m === A.me) { G.sound.play('thwack', { pos: m.pos, vol: 1.2, ref: 0.8 }); A.shake = 1.2; } }
    else if (k === 'd') { const feet = vec(e, 20, 1e4); if (m !== A.me || m.feet.distanceTo(feet) > 0.3) m.feet.copy(feet); m.vel.copy(vec(e, 23, 1e3)); const by = this.back(e[3]), how = { ...this.unhow(m, e, 4), net: 1 }; if (!m.alive) return; m.hp = 0; A.fell(m, by, how); m.back = A.t + e[27] / 10; if (by === A.me.id && m !== A.me) G.hud.hitMark(true, how.zone === 2 ? 'head' : ''); if (by === 'cat' && m === A.me) { G.sound.play('thwack', { pos: m.pos, vol: 1.2, ref: 0.8 }); A.shake = 1.2; } }
    else if (k === 'p') { m.step = e[6] | 0; m.lf = e[7] | 0; A.put(m, vec(e, 3, 1e4)); }
    else if (k === 'w') { m.pid = typeof e[4] === 'string' ? e[4] : m.id; if (!m.place) A.wings(m); }
  }

  // ---------- coming and going ----------
  // a newcomer gets the place of the bot who is furthest behind, or one of his own. True: everybody starts afresh
  enlist(id) {
    const A = this.A, G = this.G, g = this.guests.get(id), say = () => G.hud.feed(`${g.name} joins the floor war`, g.color); if (A.idle) { A.begin(); A.shown = false; say(); return true; } /* the host was only trying guns: now it counts */
    if (A.op) { const m = A.slot(); if (!m) return false; G.hud.feed(`${g.name} joins the mission`, g.color); A.settle(m, id, g.name, g.color, false, 0, 0, 0, 1); this.seat(m); A.spawn(m); A.board(); return false; }
    if (A.hold) { const H = A.hold, t = H.sideFor(), B = H.bots(t).sort((a, b) => a.kills - b.kills), m = (B.length > H.want(t)[t - 1] ? B[0] : null) || A.slot() || B[0] || H.bots(3 - t)[0]; if (!m) return false; say(); A.settle(m, id, g.name, H.paint(t, this.idx(m)), false, 0, 0, 0, t); this.seat(m); A.spawn(m); A.sides(); return false; }
    const B = A.men.filter(m => m.bot && !m.gone), L = B.filter(m => !m.place).sort((a, b) => a.step - b.step); let m = B.length > A.want() ? L[0] : null; const step = m ? m.step : A.lowest(); m ||= A.slot() || L[0]; if (!m) return false;
    say(); A.settle(m, id, g.name, g.color, false, m === L[0] ? m.step : step, 0, 0); this.seat(m); A.spawn(m); A.recount(); A.board(); return false;
  }
  // a friend hears that a place has changed hands
  settle(i, id, name, color, bot, step, kills, deaths, team = 0) { const A = this.A, m = A.men[i] || (i === A.men.length && i < PLACES ? A.recruit(id, name, color, bot) : null); if (!m || m === A.me) return; A.settle(m, id, name, /^#[0-9a-f]{6}$/i.test(color) ? color : '#4a7a33', bot, step, kills, deaths, team); A.board(); }
  away(m) { if (this.host) this.say('g', this.idx(m)); }
  // a friend has gone: a bot carries on in his boots, unless there are enough bots already
  left(id) {
    const A = this.A; if (!this.guests.delete(id)) return; this.streams.delete(id); const m = A.get(id); if (!m) return; m.plane = null; m.bot = true; const full = A.hold ? A.hold.bots(m.team).length > A.hold.want()[m.team - 1] : A.men.filter(q => q.bot && !q.gone).length > A.want(); m.bot = false; if (A.op) { A.op.gone(m); A.bench(m); A.board(); return; } if (!A.over && full) { A.bench(m); A.recount(); A.board(); if (A.alone) A.practice(); return; }
    const name = A.nameFor(), pl = m.place; A.settle(m, 'man' + (A.nb = (A.nb || 40) + 1), name, m.color, true, m.step, m.kills, m.deaths, m.team || 0); m.lv = A.botLevel(); this.seat(m); if (pl && !A.over) { m.plane = A.wingman(m); this.winged(m); } else if (!A.over) A.spawn(m); A.board();
  }
}
const _v = new V3(); void UP;
