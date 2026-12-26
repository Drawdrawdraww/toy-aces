// The mixer: positions every sound in 3D, muffles what is behind walls, echoes to suit the room,
// and layers the engine, the wind and the house itself.
import * as THREE from 'three';
import { buildBank } from './soundbank.js?v=41';

const MAT = { ceramic: 'ceramic', glass: 'glass', metal: 'metal', wood: 'wood', paper: 'paper', wax: 'wax', rubber: 'rubber', ball: 'ball', balloon: 'balloon', stone: 'ceramic' };
const HIT = { plaster: 'plaster', wood: 'wood', stone: 'stone', metal: 'metal', cloth: 'cloth', leaf: 'cloth', paper: 'paper', glass: 'glass' };
const _p = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3();
export class Sound {
  constructor() { this.ctx = null; this.enabled = true; this.music = true; this.bank = null; this.cd = {}; this.lp = new THREE.Vector3(); this.lv = new THREE.Vector3(); this.loops = new Map(); this.birdT = 2; this.tockT = 0; this.tock = 0; this.trainT = 14; this.n = 0; }
  async prepare(pause) { this.sr = 44100; this.bank = await buildBank(this.sr, pause); if (this.ctx) this.wire(); }
  setWorld(w) { this.world = w; }
  unlock() {
    if (this.ctx) { if (this.enabled) this.ctx.resume?.(); return; } if (!this.enabled) return;
    try { const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C(); } catch (e) { return; }
    const c = this.ctx, g = (v, to) => { const n = c.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.16; this.master = g(0.85, comp); const mu = this.mute = c.createBiquadFilter(); mu.type = 'lowpass'; mu.frequency.value = 20000; mu.Q.value = 0.4; comp.connect(mu); mu.connect(c.destination);
    this.duck = g(1, this.master); this.sfx = g(1, this.master); this.eng = g(1, this.duck); this.amb = g(1, this.duck); this.ui = g(0.7, this.master); this.mus = g(0, this.master); this.send = g(0.5); this.verbs = {};
    if (this.bank) this.wire();
  }
  // sound must never stop the game: if anything here fails, carry on in silence
  wire() { if (this.buf || this.dead) return; try { this.build(); } catch (e) { console.warn('Sound is off:', e); this.dead = true; this.buf = null; } }
  build() {
    // room echoes have to match the sound card's own rate (44.1 or 48 kHz)
    const fit = a => { const k = this.sr / this.ctx.sampleRate; if (k === 1) return a; const o = new Float32Array(Math.floor(a.length / k)); for (let i = 0; i < o.length; i++) { const x = i * k, j = Math.floor(x), f = x - j; o[i] = a[j] * (1 - f) + (a[j + 1] || 0) * f; } return o; };
    const c = this.ctx, mk = a => { const b = c.createBuffer(1, a.length, this.sr); b.copyToChannel(a, 0); return b; }; this.buf = {};
    for (const [n, L] of Object.entries(this.bank)) { if (n.startsWith('ir_')) { const l = fit(L[0]), r = fit(L[1]), b = c.createBuffer(2, l.length, c.sampleRate); b.copyToChannel(l, 0); b.copyToChannel(r, 1); const v = c.createConvolver(); v.buffer = b; const g = c.createGain(); g.gain.value = 0; this.send.connect(v); v.connect(g); g.connect(this.master); this.verbs[n.slice(3)] = g; } else if (n === 'tail' || n === 'ring') { const b = c.createBuffer(2, L[0].length, this.sr); b.copyToChannel(L[0], 0); b.copyToChannel(L[1], 1); this.buf[n] = [b]; } else this.buf[n] = L.map(mk); }
    this.setRoom(this.roomName || 'great', true);
    const loop = (n, to) => { const s = c.createBufferSource(); s.buffer = this.buf[n][0]; s.loop = true; const g = c.createGain(); g.gain.value = 0; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; s.connect(f); f.connect(g); g.connect(to); s.start(); return { s, g, f }; };
    this.L = { e: loop('engine', this.eng), p: loop('prop', this.eng), w: loop('wind', this.eng), b: loop('burn', this.eng), m: loop('swing', this.mus) }; this.L.m.g.gain.value = 1;
    const sh = c.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) cv[i] = Math.tanh((i / 128 - 1) * 1.4); sh.curve = cv; this.L.e.g.disconnect(); this.L.e.g.connect(sh); sh.connect(this.eng);
    if (this.world) this.house();
  }
  house() { // things in the house that make noise
    if (this.houseOn || !this.buf || !this.world) return; this.houseOn = true; const S = this.world.S, at = (n, p, v, o = {}) => this.loopAt(n, new THREE.Vector3(...p).multiplyScalar(S), v, this.amb, o);
    at('fire', [7.5, 0.3, 0.9], 0.9, { ref: 0.9 }); this.trainL = this.loopAt('train', new THREE.Vector3(), 0.35, this.amb, { ref: 0.6 });
    this.radios = (this.props?.radios || []).map(it => ({ it, l: this.loopAt('swing', it.c.clone(), 0, this.amb, { ref: 0.55, radio: true }) }));
  }
  // another wireless somewhere: { c: where, dead: whether it has stopped }
  addRadio(it) { if (!this.radios) { (this.props.radios ||= []).push(it); return; } if (this.ctx) this.radios.push({ it, l: this.loopAt('swing', it.c.clone(), 0, this.amb, { ref: 0.55, radio: true }) }); }
  loopAt(n, pos, vol, to, { ref = 0.6, radio = false } = {}) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.buf[n][0]; s.loop = true; const g = c.createGain(), f = c.createBiquadFilter(), p = this.panner(pos, ref); f.type = 'lowpass'; f.frequency.value = 18000; g.gain.value = vol;
    if (radio) { const h = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 420; const b = c.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = 1500; b.gain.value = 7; b.Q.value = 0.8; f.frequency.value = 3400; s.connect(h); h.connect(b); b.connect(f); } else s.connect(f);
    f.connect(g); g.connect(p); p.connect(to); p.connect(this.send); s.start(0, Math.random() * s.buffer.duration); return { s, g, f, p, pos, vol, t: 0 };
  }
  panner(pos, ref = 0.6) { const p = this.ctx.createPanner(); p.panningModel = this.hrtf ? 'HRTF' : 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.25; p.maxDistance = 60; this.setPos(p, pos); return p; }
  setPos(p, v) { if (p.positionX) { const t = this.ctx.currentTime; p.positionX.setTargetAtTime(v.x, t, 0.02); p.positionY.setTargetAtTime(v.y, t, 0.02); p.positionZ.setTargetAtTime(v.z, t, 0.02); } else p.setPosition(v.x, v.y, v.z); }
  setRoom(n, now) { this.roomName = n; if (!this.buf) return; const k = { great: ['room', 0.55], hall: ['hall', 0.75], east: ['hall', 0.75], play: ['room', 0.4], library: ['books', 0.5], sun: ['glass', 0.6] }[n] || ['room', 0.5]; for (const [m, g] of Object.entries(this.verbs)) g.gain.setTargetAtTime(m === k[0] ? k[1] : 0, this.ctx.currentTime, now ? 0.01 : 0.25); }
  get on() { return this.enabled && this.buf && this.ctx.state === 'running'; }
  play(n, { pos = null, vol = 1, rate = 1, ref = 0.6, bus = null, delay = 0, wet = 1 } = {}) {
    if (!this.on || !this.buf[n]) return null; const c = this.ctx, L = this.buf[n], t = c.currentTime + delay; let v = vol, occ = false;
    if (pos) { const d = pos.distanceTo(this.lp); if (v * ref / (ref + 1.25 * Math.max(0, d - ref)) < 0.012 || this.n > 46) return null; occ = d > 1.2 && this.world && !this.world.clear(_p.copy(pos).lerp(this.lp, 0.03), this.lp); if (occ) v *= 0.55; }
    const s = c.createBufferSource(); s.buffer = L[Math.floor(Math.random() * L.length)]; s.playbackRate.value = rate * (0.95 + Math.random() * 0.1); const g = c.createGain(); g.gain.value = v; let o = s; if (occ) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 950; s.connect(f); o = f; } o.connect(g); let out = g; if (pos) { const p = this.panner(pos, ref); g.connect(p); out = p; } out.connect(bus || this.sfx); if (wet && !bus) out.connect(this.send); this.n++; s.onended = () => { this.n--; out.disconnect(); }; s.start(t); return s;
  }
  every(k, s) { const t = this.ctx?.currentTime || 0; if (t < (this.cd[k] || 0)) return false; this.cd[k] = t + s; return true; }
  // ---- events ----
  gun(pos, me) { if (me) this.play('gun', { vol: 0.42, rate: 1.0 }); else if (this.every('gun', 0.03)) this.play('gun', { pos, vol: 0.75, ref: 0.8, rate: 0.93 }); }
  impact(surf, pos, vol = 1) { if (!this.every('imp', 0.022)) return; this.play('hit_' + (HIT[surf] || MAT[surf] === 'ceramic' && 'glass' || HIT.wood), { pos, vol: 0.75 * vol }); }
  smash(mat, pos, r = 0.15) { this.play('smash_' + (MAT[mat] || 'wood'), { pos, vol: 1.1, ref: 1.0, rate: THREE.MathUtils.clamp(1.25 - r * 1.1, 0.8, 1.3) }); }
  clink(mat, pos, v) { if (this.every('clk', 0.03)) this.play('clink_' + ({ glass: 'glass', ceramic: 'ceramic', metal: 'metal' }[mat] || 'wood'), { pos, vol: 0.4 * v }); }
  boom(pos, s = 1) { const d = pos.distanceTo(this.lp); this.play('boom', { pos, vol: 1.7 * s, ref: 1.7 }); if (d > 4) this.play('boomfar', { pos, vol: 1.3 * s, ref: 3 }); if (this.on) { const t = this.ctx.currentTime, k = Math.max(0.25, Math.min(1, d / 7)) * (this.low ?? 1); this.duck.gain.cancelScheduledValues(t); this.duck.gain.setTargetAtTime(k, t, 0.01); this.duck.gain.setTargetAtTime(this.low ?? 1, t + 0.25, 0.4); } }
  hit() { this.play('tick', { vol: 0.5, wet: 0 }); } kill() { this.play('kill', { vol: 0.75, wet: 0 }); } hurt() { this.play('hurt', { vol: 0.85 }); } crash(pos) { this.play('crash', { pos, vol: 0.9 }); }
  whiz(pos) { if (this.every('whiz', 0.05)) this.play('whiz', { pos, vol: 0.9, ref: 0.5 }); }
  flyby(pos) { if (this.every('fly', 0.8)) this.play('flyby', { pos, vol: 0.9, ref: 0.6 }); }
  rocket(pos) { this.play('rocket', { pos, vol: 1.2, ref: 1 }); } boostOn(pos) { this.play('boost', { pos, vol: 0.8 }); }
  // a blast too close: the world goes dull, then comes back. k: 0 to 1
  deafen(k) { if (!this.on) return; const f = this.mute.frequency, t = this.ctx.currentTime; f.cancelScheduledValues(t); f.setTargetAtTime(20000 * Math.pow(0.028, k), t, 0.015); f.setTargetAtTime(20000, t + 0.35 + k * 0.7, 0.35 + k * 0.5); }
  // turn the live match down while a replay is on screen
  dim(k) { if (this.on) this.duck.gain.setTargetAtTime(k, this.ctx.currentTime, 0.1); this.low = k; }
  ui1(n, vol = 0.6) { this.play(n, { vol, bus: this.ui, wet: 0 }); }
  lockTone() { this.ui1('lock', 0.5); } lockingTone() { this.ui1('locking', 0.35); } unlockTone() { this.ui1('unlock', 0.3); } warn() { this.ui1('warn', 0.55); }
  // ---- every frame ----
  update(dt, cam, st) { if (this.buf) try { this.mix(dt, cam, st); } catch (e) { console.warn('Sound is off:', e); this.dead = true; this.buf = null; this.master?.gain.setValueAtTime(0, this.ctx.currentTime); } }
  mix(dt, cam, st) {
     const c = this.ctx, t = c.currentTime, on = this.enabled ? 1 : 0; cam.getWorldPosition(this.lp); cam.getWorldDirection(_f); _u.set(0, 1, 0).applyQuaternion(cam.quaternion); const l = c.listener;
    if (l.positionX) { const k = 0.02; l.positionX.setTargetAtTime(this.lp.x, t, k); l.positionY.setTargetAtTime(this.lp.y, t, k); l.positionZ.setTargetAtTime(this.lp.z, t, k); l.forwardX.setTargetAtTime(_f.x, t, k); l.forwardY.setTargetAtTime(_f.y, t, k); l.forwardZ.setTargetAtTime(_f.z, t, k); l.upX.setTargetAtTime(_u.x, t, k); l.upY.setTargetAtTime(_u.y, t, k); l.upZ.setTargetAtTime(_u.z, t, k); } else { l.setPosition(this.lp.x, this.lp.y, this.lp.z); l.setOrientation(_f.x, _f.y, _f.z, _u.x, _u.y, _u.z); }
    this.master.gain.setTargetAtTime(on * 0.85, t, 0.05); this.mus.gain.setTargetAtTime(on * (this.music && st.menu ? 0.20 : 0), t, st.menu ? 0.8 : 0.5);
    const L = this.L, m = st.me && st.me.alive ? st.me : null, thr = m ? m.throttle : 0, sp = m ? m.speed : 0, bo = m && m.boosting ? 1 : 0, inn = st.cockpit ? 1 : 0;
    const rpm = 0.72 + thr * 0.62 + sp * 0.06 + bo * 0.28 + (m && m.hp < m.hpMax * 0.35 ? Math.sin(t * 23) * 0.05 * Math.sin(t * 3.1) : 0), tone = m ? (m.type === 'bomber' ? 0.78 : m.type === 'racer' ? 1.16 : 1) * (m.small > 0 ? 1.7 : 1) : 1; L.e.s.playbackRate.setTargetAtTime(rpm * tone, t, 0.12); L.p.s.playbackRate.setTargetAtTime((0.7 + thr * 0.7 + bo * 0.3) * tone, t, 0.12);
    L.e.g.gain.setTargetAtTime(m ? 0.12 + thr * 0.13 + bo * 0.07 : 0, t, m ? 0.12 : 0.05); L.e.f.frequency.setTargetAtTime(inn ? 700 : 900 + thr * 2600 + bo * 2500, t, 0.1); L.p.g.gain.setTargetAtTime(m ? 0.05 + thr * 0.09 : 0, t, 0.12); L.p.f.frequency.setTargetAtTime(inn ? 900 : 5000, t, 0.1); L.w.g.gain.setTargetAtTime(m ? Math.min(0.34, sp * sp * 0.05) * (inn ? 0.7 : 1) : 0.012, t, 0.15); L.w.f.frequency.setTargetAtTime(500 + sp * 1000, t, 0.15); L.b.g.gain.setTargetAtTime(bo * 0.20, t, bo ? 0.04 : 0.12);
    // other engines, pitched by how fast they close in on you
    const seen = new Set(); for (const p of st.planes) { if (p === st.me || !p.alive) continue; const d = p.pos.distanceTo(this.lp); if (d > 14) continue; seen.add(p.id); let q = this.loops.get(p.id); if (!q) { q = this.loopAt('engine', p.pos, 0, this.eng, { ref: 0.55 }); this.loops.set(p.id, q); q.g.gain.value = 0; } this.setPos(q.p, p.pos); const vr = _p.subVectors(p.pos, this.lp).normalize().dot(_f.subVectors(p.vel, st.vel)); q.s.playbackRate.setTargetAtTime((0.78 + p.throttle * 0.6 + (p.boosting ? 0.25 : 0)) * (p.type === 'bomber' ? 0.78 : p.type === 'racer' ? 1.16 : 1) * (p.small > 0 ? 1.7 : p.big > 1 ? 0.7 : 1) * THREE.MathUtils.clamp(1 - vr * 0.075, 0.7, 1.4), t, 0.06); q.t -= dt; if (q.t <= 0) { q.t = 0.2; q.occ = this.world && !this.world.clear(p.pos, this.lp); } q.g.gain.setTargetAtTime(q.occ ? 0.4 : 0.85, t, 0.1); q.f.frequency.setTargetAtTime(q.occ ? 600 : 4200, t, 0.1); if (d < 0.75 && st.me && vr > 0 && q.vr <= 0) this.flyby(p.pos); q.vr = vr; }
    for (const [id, q] of this.loops) if (!seen.has(id)) { q.g.gain.setTargetAtTime(0, t, 0.05); q.s.stop(t + 0.4); this.loops.delete(id); }
    if (!this.houseOn) this.house(); if (!this.on) return;
    if (this.trainL && this.world?.train[0]) { this.setPos(this.trainL.p, this.world.train[0].position); if ((this.trainT -= dt) < 0) { this.trainT = 24 + Math.random() * 30; this.play('whistle', { pos: this.world.train[0].position.clone(), vol: 0.4 }); } }
    for (const r of this.radios || []) { const live = !r.it.dead && this.music && !st.menu; r.l.t -= dt; if (r.l.t <= 0) { r.l.t = 0.3; r.l.occ = !this.world.clear(r.it.c, this.lp); } r.l.g.gain.setTargetAtTime(live ? (r.l.occ ? 0.22 : 0.55) : 0, t, live ? 0.2 : 0.01); r.l.f.frequency.setTargetAtTime(r.l.occ ? 700 : 3400, t, 0.15); }
    if ((this.birdT -= dt) < 0 && this.world) { this.birdT = 1.6 + Math.random() * 6; const S = this.world.S; this.play('bird', { pos: _p.set((Math.random() * 26 - 9) * S, 3 * S, (Math.random() < 0.75 ? -9 - Math.random() * 5 : 17) * S).clone(), vol: 0.9, ref: 2.4, bus: this.amb }); }
    if ((this.tockT -= dt) < 0 && this.world) { this.tockT = 0.5; const b = this.buf.tock[this.tock ^= 1]; for (const it of this.props?.items || []) if (it.k === 'clock' && !it.dead && it.c.distanceTo(this.lp) < 3) { const s = c.createBufferSource(), g = c.createGain(), p = this.panner(it.c, 0.25); s.buffer = b; g.gain.value = 0.35; s.connect(g); g.connect(p); p.connect(this.amb); s.start(); s.onended = () => p.disconnect(); } }
  }
}
