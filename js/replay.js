// Kill replay: every device keeps the last few seconds of the fight, and can play them back from behind the plane that won it.
// The real match carries on underneath; only the pictures change.
import * as THREE from 'three';
import { FX } from './fx.js?v=38';
import { $ } from './hud.js?v=38';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), _q = new THREE.Quaternion(), UP = new V3(0, 1, 0), clamp = THREE.MathUtils.clamp;
const KEEP = 6, STEP = 1 / 40, BEFORE = 2.7, AFTER = 0.75;

export class Replay {
  constructor(G) { this.G = G; this.F = []; this.S = []; this.t = 0; this.on = false; this.queue = null; this.fx = null; this.pool = []; this.cam = new V3(); this.look = new V3(); this.lens = 58; }
  async load() { this.fx = new FX(this.G.scene, this.G.Q, this.G.fx); this.fx.mesh.visible = this.fx.tMesh.visible = false; }
  get busy() { return this.on || !!this.queue; }
  // ---------- recording ----------
  record(dt) {
    const G = this.G; this.t += dt; if (this.F.length && this.t - this.F[this.F.length - 1].t < STEP) return; const old = this.F.length && this.F[0].t < this.t - KEEP ? this.F.shift() : null, f = old || { P: new Map(), R: [] }; f.t = this.t; for (const [id] of f.P) if (!G.planes.has(id)) f.P.delete(id);
    for (const p of G.planes.values()) { let q = f.P.get(p.id); if (!q) f.P.set(p.id, q = { p: new V3(), q: new THREE.Quaternion(), v: new V3() }); q.p.copy(p.pos); q.q.copy(p.quat); q.v.copy(p.vel); q.on = p.alive; q.s = p.size; q.b = p.boosting; q.sh = p.shield > 0; }
    f.R.length = 0; for (const r of G.rockets) if (!r.dead) f.R.push({ id: r.id, p: r.pos.clone(), v: r.vel.clone() }); f.C = G.cat?.snap() || null; this.F.push(f); while (this.S.length && this.S[0].t < this.t - KEEP) this.S.shift();
  }
  shot(pos, vel) { if (this.S.length < 900) this.S.push({ t: this.t, p: pos.clone(), v: vel.clone() }); }
  bang(pos, s) { this.S.push({ t: this.t, p: pos.clone(), s }); }
  // ---------- choosing what to show ----------
  // how you were shot down: starts after a glimpse of the wreck
  mine(by, victim, why) { if (!this.G.settings.replay || this.F.length < 20) return false; this.queue = { by, victim, at: this.t, wait: 1.15, label: why, mine: true }; return true; }
  // the shot that won the match, for everyone
  final(by, victim) { if (this.F.length < 20) return; this.stop(); this.queue = { by, victim, at: this.t, wait: 1.1, label: 'The winning shot', final: true }; }
  skip() { if (this.on && this.clock - this.from > 0.25) this.stop(); }
  start(q) {
    const G = this.G; Object.assign(this, { by: q.by, victim: q.victim, kill: q.at, label: q.label, isMine: !!q.mine, isFinal: !!q.final }); this.frames = this.F.filter(f => f.t > q.at - BEFORE - 0.1 && f.t < q.at + AFTER + 0.1).map(f => ({ t: f.t, P: new Map([...f.P].map(([k, v]) => [k, { ...v, p: v.p.clone(), q: v.q.clone(), v: v.v.clone() }])), R: f.R.map(r => ({ ...r })), C: f.C })); this.shots = this.S.filter(s => s.t > q.at - BEFORE && s.t <= q.at + 0.05).slice();
    if (this.frames.length < 8) return; this.from = this.clock = this.frames[0].t; this.on = true; this.blown = false; this.i = 0; this.cam.set(0, 0, 0); this.fresh = true; $('replay').classList.remove('hidden'); $('replay-name').textContent = q.label; $('replay-who').textContent = ''; $('replay-skip').textContent = this.isMine ? (G.isTouch ? 'Tap to skip' : 'Space or click to skip') : ''; document.body.classList.add('replaying'); G.sound.dim(0.3);
  }
  stop() { this.queue = null; if (!this.on) return; const G = this.G; this.on = false; $('replay').classList.add('hidden'); document.body.classList.remove('replaying'); for (const r of this.pool) r.visible = false; this.fx.clear(); this.fx.mesh.visible = this.fx.tMesh.visible = false; G.fx.mesh.visible = true; for (const o of this.hid || []) o.visible = true; this.hid = null; G.sound.dim(1); G.cat?.restore(); this.onEnd?.(this.isMine); }
  // ---------- playing ----------
  update(dt) {
    if (this.queue) { this.queue.wait -= dt; if (this.queue.wait <= 0) { const q = this.queue; this.queue = null; this.start(q); } }
    if (!this.on) return; const k = this.kill - this.clock, slow = k < 0.35 && k > -0.35 ? 0.42 : 1; this.clock += dt * slow; this.dt = dt * slow; if (this.clock > this.kill + AFTER || this.clock > this.frames[this.frames.length - 1].t + 0.4) this.stop();
  }
  // put every plane, rocket and the cat where they were, then place the camera
  apply(camera) {
    const G = this.G, T = this.clock, F = this.frames, dt = this.dt || 0.001; while (this.i < F.length - 2 && F[this.i + 1].t < T) this.i++; const A = F[this.i], B = F[Math.min(this.i + 1, F.length - 1)], k = clamp((T - A.t) / Math.max(1e-4, B.t - A.t), 0, 1), dead = T >= this.kill, now = new Map();
    if (!this.hid) { this.hid = []; for (const b of G.props.bodies) if (b.obj && b.obj.visible) { b.obj.visible = false; this.hid.push(b.obj); } for (const r of G.rockets) if (r.mesh.visible) { r.mesh.visible = false; this.hid.push(r.mesh); } } G.fx.mesh.visible = G.fx.tMesh.visible = false;
    for (const p of G.planes.values()) { const a = A.P.get(p.id), b = B.P.get(p.id) || a, m = p.mesh; if (!a || !a.on || (dead && p.id === this.victim)) { m.visible = false; if (p.bubble) p.bubble.visible = false; if (a) now.set(p.id, { pos: this.end || a.p, quat: a.q, vel: a.v }); continue; } const pos = new V3().lerpVectors(a.p, b.p, k), quat = new THREE.Quaternion().slerpQuaternions(a.q, b.q, k); m.position.copy(pos); m.quaternion.copy(quat); m.scale.setScalar(a.s); m.visible = true; if (p.bubble) { p.bubble.visible = !!a.sh; p.bubble.position.copy(pos); } now.set(p.id, { pos, quat, vel: a.v }); if (a.b && Math.random() < 0.6) this.fx.flame(pos, a.v, 0.3); if (p.id === this.victim) this.end = pos; }
    let n = 0; for (const r of A.R) { const m = this.pool[n] ||= G.rocketMesh(); n++; m.visible = true; const b = B.R.find(q => q.id === r.id) || r; m.position.lerpVectors(r.p, b.p, k); m.lookAt(_a.copy(m.position).add(r.v)); this.fx.part(0, m.position, null, 0.018, 1.3, { grow: 4, col: '#bdb6ab', a: 0.4, drag: 2 }); this.fx.part(2, m.position, null, 0.05, 0.07, { col: '#ffb050', k: 7 }); } for (; n < this.pool.length; n++) this.pool[n].visible = false; if (A.C) G.cat?.show(A.C, B.C, k);
    while (this.shots.length && this.shots[0].t <= T) { const s = this.shots.shift(); if (s.s) { this.fx.explode(s.p, { s: s.s }); G.sound.boom(s.p, 0.6); } else { this.fx.tracer(s.p, s.v, null, false, 0); this.fx.muzzle(s.p, _a.copy(s.v).normalize(), false); G.sound.play('gun', { pos: s.p, vol: 0.5, ref: 0.8 }); } } const V = now.get(this.victim), K = this.by === 'cat' ? null : now.get(this.by);
    if (dead && !this.blown && V) { this.blown = true; this.fx.explode(V.pos, { s: 1.15 }); this.fx.sparks(V.pos, 30, null, 1.4); G.sound.boom(V.pos, 0.9); }
    this.fx.update(dt, camera, (t, a, b) => { if (V && !dead && b.distanceTo(V.pos) < 0.1) { this.fx.sparks(b, 5); return true; } return !G.world.clear(a, b); }); this.fx.mesh.visible = true;
    // behind the winner, leaning toward the loser; for the cat, a low view from the side
    const want = _a, look = _b; if (K && V) { const f = _c.set(0, 0, -1).applyQuaternion(K.quat), d = K.pos.distanceTo(V.pos), s = clamp(G.planes.get(this.by)?.size || 1, 1, 2.2); want.copy(K.pos).addScaledVector(f, -0.42 * s).add(new V3(0, 0.13 * s, 0)); look.copy(K.pos).lerp(V.pos, d < 0.5 ? 0.5 : 0.72); this.lens = 60 - clamp(d, 0, 6) * 2.6; }
    else if (V) { const c = G.cat?.root.position, side = c ? new V3().subVectors(V.pos, c).setY(0) : new V3(1, 0, 0); if (side.lengthSq() < 0.01) side.set(1, 0, 0); side.normalize(); want.copy(c && this.by === 'cat' ? c : V.pos).add(new V3(-side.z, 0, side.x).multiplyScalar(1.5)).setY(0.55); look.copy(V.pos).lerp(_c.copy(c || V.pos).setY(0.5), this.by === 'cat' ? 0.45 : 0); this.lens = 58; } else return;
    if (this.fresh) { this.cam.copy(want); this.look.copy(look); this.fresh = false; } else { this.cam.lerp(want, 1 - Math.exp(-7 * dt)); this.look.lerp(look, 1 - Math.exp(-9 * dt)); } const o = K ? K.pos : look, h = G.world.hit(o, _c.copy(this.cam).addScaledVector(new V3().subVectors(this.cam, o).normalize(), 0.05)); camera.position.copy(h ? _c.copy(h.point).addScaledVector(h.normal, 0.05) : this.cam); camera.up.copy(UP); camera.lookAt(this.look); camera.fov += (this.lens - camera.fov) * 0.2; camera.updateProjectionMatrix(); void _q;
  }
}
