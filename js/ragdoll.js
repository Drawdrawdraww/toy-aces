// Falling soldiers. Fourteen stiff parts hang together at the joints; they tumble, bend only as far as limbs do, land on the toys
// and come apart where they are broken. For the first moments their muscles still pull: they stiffen, clutch, buckle, then let go.
// Parts are moved first, then pulled back to where the joints and the ground allow (XPBD).
import * as THREE from 'three';
const V3 = THREE.Vector3, Q4 = THREE.Quaternion;
// part: bone, a: the end that carries the joint, b: the other end, r: thickness, m: weight (soldier metres and kilos)
const PART = [['pelvis', [0, 0.99, 0], [0, 0.90, 0], 0.125, 14], ['spine', [0, 1.08, 0], [0, 1.17, 0], 0.125, 11], ['chest', [0, 1.28, 0.03], [0, 1.42, 0.03], 0.145, 20], ['head', [0, 1.60, 0], [0, 1.74, 0], 0.115, 6],
  ['thL', [-0.098, 0.88, 0], [-0.112, 0.55, 0], 0.078, 9], ['shL', [-0.112, 0.47, 0], [-0.119, 0.20, 0], 0.062, 4.5], ['ftL', [-0.121, 0.055, 0.05], [-0.126, 0.05, -0.11], 0.045, 1.8], ['thR', [0.098, 0.88, 0], [0.112, 0.55, 0], 0.078, 9], ['shR', [0.112, 0.47, 0], [0.119, 0.20, 0], 0.062, 4.5], ['ftR', [0.121, 0.055, 0.05], [0.126, 0.05, -0.11], 0.045, 1.8],
  ['uaL', [-0.225, 1.42, 0], [-0.36, 1.25, 0], 0.056, 3], ['faL', [-0.385, 1.215, 0], [-0.57, 0.985, 0], 0.048, 2.4], ['uaR', [0.225, 1.42, 0], [0.36, 1.25, 0], 0.056, 3], ['faR', [0.385, 1.215, 0], [0.57, 0.985, 0], 0.048, 2.4]];
// joint: child, parent, kind. ball: how far it swings and twists. hinge: how far it bends, and which way (1: back like a knee, -1: forward like an elbow)
const JOINT = [['spine', 'pelvis', 'ball', 0.45, 0.35], ['chest', 'spine', 'ball', 0.45, 0.35], ['head', 'chest', 'ball', 0.75, 0.70], ['thL', 'pelvis', 'ball', 1.25, 0.5], ['thR', 'pelvis', 'ball', 1.25, 0.5], ['shL', 'thL', 'hinge', 2.3, 1], ['shR', 'thR', 'hinge', 2.3, 1], ['ftL', 'shL', 'ball', 0.55, 0.3], ['ftR', 'shR', 'ball', 0.55, 0.3], ['uaL', 'chest', 'ball', 1.75, 0.9], ['uaR', 'chest', 'ball', 1.75, 0.9], ['faL', 'uaL', 'hinge', 2.4, -1], ['faR', 'uaR', 'hinge', 2.4, -1]];
export const BREAK = { head: 'head', waist: 'spine', armL: 'uaL', armR: 'uaR', foreL: 'faL', foreR: 'faR', legL: 'thL', legR: 'thR', footL: 'shL', footR: 'shR' }; // which joint a break opens
// where the arms go while there is life in them: the left upper arm's turn from rest, then the bend of the elbow
const ARMS = { clutch: [[-0.054, -0.570, -0.012, 0.819], 1.75], gut: [[-0.144, -0.579, 0.066, 0.800], 1.22], face: [[0.479, -0.356, -0.094, 0.797], 1.89], reach: [[0.219, -0.389, 0.030, 0.894], 0.38], star: [[0.185, 0.154, -0.434, 0.868], 0.64], limp: [[-0.048, -0.089, 0.252, 0.962], 0.21] };
// ways to go down. hold: how long he keeps the pose he was in. give: how long the rest takes. k: strength while holding, giving. arms: what each does.
// bend: back, neck, hips, knees at the end (radians). loose: how freely the joints swing from the start
const WAYS = {
  drop: { hold: 0.03, give: 0.55, k: [0.06, 0.05], arms: ['limp', 'limp'], bend: [0.22, 0.55, 0.95, 1.85], legs: 0.7, slack: 5 }, // switched off
  fold: { hold: 0.13, give: 0.80, k: [0.26, 0.1], arms: ['clutch', 'gut'], bend: [0.55, 0.50, 0.90, 1.45], legs: 1, slack: 8 }, // doubled over
  spin: { hold: 0.10, give: 0.75, k: [0.2, 0.08], arms: ['clutch', 'star'], bend: [0.25, 0.30, 0.55, 1.10], legs: 1, slack: 7 }, // turned round by a hit in the arm
  trip: { hold: 0.16, give: 0.85, k: [0.24, 0.1], arms: ['reach', 'reach'], bend: [0.30, -0.10, 0.60, 1.00], legs: 1, slack: 8 }, // a leg goes from under him
  back: { hold: 0.05, give: 0.60, k: [0.12, 0.05], arms: ['reach', 'reach'], bend: [0.35, 0.45, 0.70, 0.55], legs: 0.6, slack: 5 }, // thrown off his feet
  melt: { hold: 0.30, give: 1.25, k: [0.24, 0.12], arms: ['gut', 'reach'], bend: [0.50, 0.45, 1.25, 2.05], legs: 0.8, slack: 13 }, // his knees go soft first
  fly: { hold: 0.02, give: 0.95, k: [0.06, 0.04], arms: ['star', 'star'], bend: [-0.20, -0.20, 0.25, 0.45], legs: 0.8, slack: 4 }, // blown into the air
};
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _n = new V3(), _ra = new V3(), _rb = new V3(), _q = new Q4(), _q2 = new Q4(), _q3 = new Q4(), UP = new V3(0, 1, 0), clamp = THREE.MathUtils.clamp;
const GRAV = 0.98, SUB = 8;
class Body {
  constructor(i, rest, K) { const [name, a, b, r, m] = PART[i]; this.name = name; this.i = i; const j = rest[name], A = new V3(...a), Bb = new V3(...b); this.c = A.clone().add(Bb).multiplyScalar(0.5).sub(j); /* centre, from its bone, at rest */ this.h = Bb.clone().sub(A).multiplyScalar(0.5 * K); this.r = r * K; const l = this.h.length() * 2; this.w = 1 / m; const I = m * (r * K * r * K * 0.55 + l * l / 12) * 1.35; this.iw = 1 / Math.max(I, 1e-9); this.p = new V3(); this.q = new Q4(); this.v = new V3(); this.o = new V3(); this.pp = new V3(); this.pq = new Q4(); this.vi = new V3(); this.touch = []; }
}
export class Ragdoll {
  // bones: name → { position, quaternion } in the soldier's own space; M: that space's place in the world. vel: how he was moving
  constructor(rest, K, field) {
    this.rest = rest; this.K = K; this.field = field; this.B = PART.map((_, i) => new Body(i, rest, K)); this.by = Object.fromEntries(this.B.map(b => [b.name, b]));
    this.J = JOINT.map(([c, p, kind, lim, tw]) => { const C = this.by[c], P = this.by[p], at = rest[c]; return { c: C, p: P, kind, lim, tw, open: false, q0: new Q4(), q1: new Q4(), k: 1, rc: at.clone().sub(rest[c]).sub(C.c).multiplyScalar(K), rp: at.clone().sub(rest[p]).sub(P.c).multiplyScalar(K), ax: kind === 'hinge' ? (c[0] === 'f' ? new V3(0, 0, 1).cross(C.h).normalize() : new V3(1, 0, 0)) : C.h.clone().normalize() }; });
    // things that must not pass through each other
    this.pairs = [['uaL', 'chest'], ['uaR', 'chest'], ['faL', 'chest'], ['faR', 'chest'], ['faL', 'pelvis'], ['faR', 'pelvis'], ['faL', 'spine'], ['faR', 'spine'], ['thL', 'thR'], ['shL', 'shR'], ['ftL', 'ftR'], ['faL', 'thL'], ['faR', 'thR'], ['head', 'uaL'], ['head', 'uaR'], ['shL', 'chest'], ['shR', 'chest']].map(([a, b]) => [this.by[a], this.by[b]]); this.t = 0; this.quiet = 0; this.asleep = false; this.way = null; this.box = new THREE.Box3();
  }
  // take over from the walking figure: bone places now and a moment ago give every part its speed
  begin(root, bones, before, dt, vel) {
    for (const b of this.B) { const n = bones[b.name]; b.q.copy(root.quaternion).multiply(n.quaternion); b.p.copy(b.c).multiplyScalar(this.K).applyQuaternion(b.q).add(_a.copy(n.position).multiplyScalar(this.K).applyQuaternion(root.quaternion)).add(root.position); b.v.copy(vel); b.o.set(0, 0, 0); if (before) { const m = before[b.name]; _q.copy(root.quaternion).multiply(m.quaternion); _b.copy(b.c).multiplyScalar(this.K).applyQuaternion(_q).add(_a.copy(m.position).multiplyScalar(this.K).applyQuaternion(root.quaternion)).add(root.position); _b.subVectors(b.p, _b).divideScalar(Math.max(dt, 0.004)); b.v.addScaledVector(_b, 0.55 / Math.max(1, _b.length() / 1.2)); } }
  }
  // how he goes down: a name from WAYS, and the limb that has stopped working (a bone's name)
  go(name, dead = null, flip = false) {
    const W = this.way = WAYS[name] || WAYS.fold, v = 0.75 + Math.random() * 0.5; this.hold = W.hold * v; this.give = W.give * (0.8 + Math.random() * 0.4); const [bk, nk, hp, kn] = W.bend, side = Math.random() < 0.5 ? 1 : -1, X = (q, a) => q.setFromAxisAngle(_e.set(1, 0, 0), a);
    for (const j of this.J) { j.q0.copy(j.p.q).invert().multiply(j.c.q); const n = j.c.name, L = n.endsWith('L'), one = (L ? 1 : -1) * side, r = 0.8 + Math.random() * 0.4; j.k = 1;
      if (n === 'spine' || n === 'chest') X(j.q1, -bk * r).multiply(_q.setFromAxisAngle(_e.set(0, 0, 1), side * 0.12)); else if (n === 'head') X(j.q1, -nk * r).multiply(_q.setFromAxisAngle(_e.set(0, 1, 0), side * 0.3)); else if (n[0] === 't') { X(j.q1, hp * r * (one > 0 ? 1.15 : 0.75)).multiply(_q.setFromAxisAngle(_e.set(0, 0, 1), (L ? -1 : 1) * 0.16)); j.k = W.legs; } else if (n[0] === 's') { X(j.q1, -kn * r * (one > 0 ? 1.1 : 0.8)); j.k = W.legs; } else if (n[0] === 'f' && n[1] === 't') { X(j.q1, 0.35); j.k = 0.5; }
      else { const A = ARMS[W.arms[(L ? 0 : 1) ^ (flip ? 1 : 0)]], q = A[0]; if (n[0] === 'u') j.q1.set(q[0], L ? q[1] : -q[1], L ? q[2] : -q[2], q[3]); else j.q1.setFromAxisAngle(j.ax, A[1]); j.k = 0.85; } }
    if (dead) for (const j of this.J) if (j.c.name === dead || j.p.name === dead) j.k = 0.04; this.slack = W.slack;
  }
  // joints are stiff, not oiled; and while there is life in them, muscles turn them toward where they want to be
  muscles(h) {
    const W = this.way, t = this.t, a = !W || t < this.hold ? 0 : Math.min(1, (t - this.hold) / this.give); if (a >= 1) this.way = null; const on = this.way && t >= 0, holding = t < this.hold, k = on ? (holding ? W.k[0] : W.k[1] * (1 - a) * (1 - a)) * Math.min(1, h * 60 * SUB) : 0, rate = holding ? 24 : 9, mix = on ? clamp((t - this.hold + 0.03) / 0.14, 0, 1) : 0, c0 = Math.min(0.5, (this.slack || 5) * h);
    for (const j of this.J) { if (j.open) continue; const p = j.p, b = j.c, w = p.iw + b.iw, rel = _a.subVectors(b.o, p.o), m = k * j.k; if (m > 0.002) { _q2.copy(j.q0).slerp(j.q1, mix); _q3.copy(p.q).multiply(_q2).multiply(_q.copy(b.q).invert()); if (_q3.w < 0) _q3.set(-_q3.x, -_q3.y, -_q3.z, -_q3.w); const s = Math.hypot(_q3.x, _q3.y, _q3.z), f = s > 1e-5 ? Math.min(20, 2 * Math.atan2(s, _q3.w) * rate) / s : 0; _b.set(_q3.x * f, _q3.y * f, _q3.z * f).sub(rel).multiplyScalar(m / w); } else _b.copy(rel).multiplyScalar(-c0 / w); b.o.addScaledVector(_b, b.iw); p.o.addScaledVector(_b, -p.iw); }
  }
  // someone walks into him
  nudge(feet, vel) { const v = Math.hypot(vel.x, vel.z); if (v < 0.08) return; for (const b of this.B) { const dx = b.p.x - feet.x, dz = b.p.z - feet.z, d = Math.hypot(dx, dz), r = b.r + 0.0115; if (d > r || b.p.y > feet.y + 0.045 || b.p.y < feet.y - 0.01) continue; if (this.asleep) this.wake(); const k = (1 - d / r) * 0.5; b.v.x += dx / (d + 1e-5) * 0.10 * k + vel.x * 0.35 * k; b.v.z += dz / (d + 1e-5) * 0.10 * k + vel.z * 0.35 * k; b.v.y += 0.05 * k; } }
  // a blow at a point in the world. power: change of speed for a 10 kilo part
  hit(at, dir, power, spread = 0.35) { this.wake(); let best = null, bd = 1e9; for (const b of this.B) { const d = this.near(b, at, _a) - b.r; if (d < bd) { bd = d; best = b; } } if (!best) return null; for (const b of this.B) { const k = b === best ? 1 : spread * Math.exp(-b.p.distanceTo(best.p) / 0.022); b.v.addScaledVector(dir, power * k * Math.min(2.4, 10 * b.w + 0.25)); } _a.subVectors(at, best.p); _b.crossVectors(_a, dir).multiplyScalar(power * 9 / Math.max(best.r * 60, 0.2) * 1.2); best.o.addScaledVector(_b, 22); best.o.clampLength(0, 60); return best; }
  push(from, power, R) { this.wake(); for (const b of this.B) { _a.subVectors(b.p, from); const d = _a.length(); _a.normalize(); _a.y += 0.55; b.v.addScaledVector(_a, power * clamp(1.15 - d / R, 0.05, 1) * (0.7 + Math.random() * 0.6)); b.o.add(_b.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(30 * power)); } }
  near(b, p, out) { _d.copy(b.h).applyQuaternion(b.q); const l = _d.lengthSq(), t = clamp(_e.subVectors(p, b.p).dot(_d) / l, -1, 1); out.copy(b.p).addScaledVector(_d, t); return out.distanceTo(p); }
  // does a bullet's path from a to b touch a part? Returns the part, the place and the distance
  ray(a, b, extra = 0) { if (!this.box.containsPoint(a) && !this.box.containsPoint(b) && !segBox(a, b, this.box)) return null; let hit = null, hd = 1e9; for (const q of this.B) { _d.copy(q.h).applyQuaternion(q.q); const t = segSeg(a, b, _a.copy(q.p).sub(_d), _b.copy(q.p).add(_d), q.r + extra); if (t >= 0 && t < hd) { hd = t; hit = q; } } return hit && { part: hit, t: hd }; }
  break(name) { const c = BREAK[name], j = this.J.find(q => q.c.name === c); if (!j || j.open) return false; j.open = true; this.wake(); return true; }
  wake() { this.asleep = false; this.quiet = 0; }
  step(dt) {
    if (this.asleep) return; this.rem = (this.rem || 0) + dt; if (this.rem < 0.0006) return; dt = this.rem; this.rem = 0; /* slices of time too thin to mean anything are saved up */ this.t += dt; const n = Math.max(1, Math.ceil(dt * 60 * SUB - 0.01)), h = dt / n; this.box.makeEmpty(); const [k0, p0] = this.energy(); for (const b of this.B) { const R = b.r + b.h.length() + b.v.length() * dt + 0.004; this.box.expandByPoint(_a.copy(b.p).addScalar(R)); this.box.expandByPoint(_a.copy(b.p).addScalar(-R)); this.contacts(b, dt); }
    for (let s = 0; s < n; s++) {
      for (const b of this.B) { b.v.y -= GRAV * h; b.v.multiplyScalar(1 - 0.35 * h); b.o.multiplyScalar(1 - 1.6 * h); const sp = b.v.length(); if (sp > 3.4) b.v.multiplyScalar(3.4 / sp); const w = b.o.length(); if (w > 70) b.o.multiplyScalar(70 / w); b.vi.copy(b.v); b.pp.copy(b.p); b.pq.copy(b.q); b.p.addScaledVector(b.v, h); spin(b.q, b.o, h); }
      for (const j of this.J) if (!j.open) { this.limit(j); this.joint(j); } for (const [a, b] of this.pairs) this.apart(a, b); for (const b of this.B) this.ground(b);
      for (const b of this.B) { b.v.subVectors(b.p, b.pp).divideScalar(h); _q.copy(b.pq).invert().premultiply(b.q); const k = 2 / h * (_q.w < 0 ? -1 : 1); b.o.set(_q.x * k, _q.y * k, _q.z * k); }
      for (const b of this.B) this.friction(b, h); this.muscles(h);
    }
    const [k1, p1] = this.energy(); if (k1 + p1 > k0 + p0 && k1 > 1e-9) { const f = Math.sqrt(clamp((k0 + p0 - p1) / k1, 0.04, 1)); for (const b of this.B) { b.v.multiplyScalar(f); b.o.multiplyScalar(f); } } // a falling body never gains energy, whatever its joints and muscles do
    let e = 0; for (const b of this.B) e = Math.max(e, b.v.length() + b.o.length() * 0.008); this.speed = e; if (e < 0.045) { if ((this.quiet += dt) > 0.5) this.asleep = true; } else this.quiet = Math.max(0, this.quiet - dt);
  }
  energy() { let k = 0, p = 0; for (const b of this.B) { k += 0.5 * b.v.lengthSq() / b.w + 0.5 * b.o.lengthSq() / b.iw; p += GRAV * b.p.y / b.w; } return [k, p]; }
  // surfaces near a part, found once a step: at its two ends and its middle
  contacts(b, dt) {
    const F = this.field, L = b.touch; L.length = 0; const reach = b.r + Math.min(0.06, b.v.length() * dt * 1.4) + 0.0035; for (const s of [-1, 1, 0]) { _c.copy(b.h).multiplyScalar(s).applyQuaternion(b.q); _a.copy(b.p).add(_c); const c = F.closest(_a, reach); for (const k of c) L.push({ s, n: k.n, d: k.d }); if (_a.y - reach < 0) L.push({ s, n: UP, d: 0 }); }
  }
  ground(b) { for (const c of b.touch) { _ra.copy(b.h).multiplyScalar(c.s).applyQuaternion(b.q); const gap = _a.copy(b.p).add(_ra).dot(c.n) - c.d - b.r; c.on = gap < 0; if (gap < 0) { _ra.addScaledVector(c.n, -b.r); this.shove(b, _ra, c.n, -gap); } } }
  shove(b, r, n, d) { _d.crossVectors(r, n); const w = b.w + _d.lengthSq() * b.iw, l = d / w; b.p.addScaledVector(n, l * b.w); turn(b.q, _d.multiplyScalar(l * b.iw)); }
  friction(b, h) { let k = 0; for (const c of b.touch) if (c.on) { k = 1; const vn = b.v.dot(c.n), vi = b.vi.dot(c.n), up = vi < -0.12 ? -0.22 * vi : 0; if (vn > up || vi < -0.12) b.v.addScaledVector(c.n, up - vn); if (vi < -0.25) this.knock = Math.max(this.knock || 0, -vi * (0.4 + b.r * 60)); _a.copy(b.v).addScaledVector(c.n, -b.v.dot(c.n)); const l = _a.length(); if (l > 1e-6) b.v.addScaledVector(_a, -Math.min(l, 6.5 * h * (0.35 + l)) / l); } if (k) b.o.multiplyScalar(Math.max(0, 1 - 9 * h)); }
  joint(j) { const a = j.p, b = j.c; _ra.copy(j.rp).applyQuaternion(a.q); _rb.copy(j.rc).applyQuaternion(b.q); _n.copy(b.p).add(_rb).sub(a.p).sub(_ra); const d = _n.length(); if (d < 1e-7) return; _n.divideScalar(d); _a.crossVectors(_ra, _n); _b.crossVectors(_rb, _n); const w = a.w + b.w + _a.lengthSq() * a.iw + _b.lengthSq() * b.iw, l = d / w; a.p.addScaledVector(_n, l * a.w); b.p.addScaledVector(_n, -l * b.w); turn(a.q, _a.multiplyScalar(l * a.iw)); turn(b.q, _b.multiplyScalar(-l * b.iw)); }
  // keep a joint from bending further than it can
  limit(j) {
    const a = j.p, b = j.c; _q.copy(a.q).invert().multiply(b.q); if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w); // child as the parent sees it
    if (j.kind === 'hinge') { // only the turn about x is allowed, one way
      const t = 2 * Math.atan2(_q.x * j.ax.x + _q.y * j.ax.y + _q.z * j.ax.z, _q.w), lo = j.tw > 0 ? -j.lim : -0.03, hi = j.tw > 0 ? 0.03 : j.lim, c = clamp(t, lo, hi); _q2.setFromAxisAngle(j.ax, c); } // knees fold back, elbows forward
    else { const ax = j.ax; const d = _q.x * ax.x + _q.y * ax.y + _q.z * ax.z; _q2.set(ax.x * d, ax.y * d, ax.z * d, _q.w).normalize(); /* twist */ _q3.copy(_q2).invert().premultiply(_q); if (_q3.w < 0) _q3.set(-_q3.x, -_q3.y, -_q3.z, -_q3.w); const sw = 2 * Math.acos(clamp(_q3.w, -1, 1)), tw = 2 * Math.atan2(d, _q.w); if (sw <= j.lim && Math.abs(tw) <= j.tw) return; if (sw > j.lim) { const s = Math.sin(j.lim / 2) / Math.max(1e-6, Math.sin(sw / 2)); _q3.set(_q3.x * s, _q3.y * s, _q3.z * s, Math.cos(j.lim / 2)); } if (Math.abs(tw) > j.tw) _q2.setFromAxisAngle(ax, clamp(tw, -j.tw, j.tw)); _q2.premultiply(_q3); }
    // the correction, shared between the two parts
    _q3.copy(a.q).multiply(_q2).multiply(_q.copy(b.q).invert()); if (_q3.w < 0) _q3.set(-_q3.x, -_q3.y, -_q3.z, -_q3.w); const s = Math.hypot(_q3.x, _q3.y, _q3.z); if (s < 1e-5) return; const an = 2 * Math.atan2(s, _q3.w) * 0.6, k = an / (s * (a.iw + b.iw)); _a.set(_q3.x * k, _q3.y * k, _q3.z * k); turn(b.q, _b.copy(_a).multiplyScalar(b.iw)); turn(a.q, _a.multiplyScalar(-a.iw));
  }
  apart(a, b) { _c.copy(a.h).applyQuaternion(a.q); _e.copy(b.h).applyQuaternion(b.q); const R = (a.r + b.r) * 0.86; if (a.p.distanceToSquared(b.p) > (R + _c.length() + _e.length()) ** 2) return; closest(_a.copy(a.p).sub(_c), _c.multiplyScalar(2), _b.copy(b.p).sub(_e), _e.multiplyScalar(2), _ra, _rb); _n.subVectors(_rb, _ra); const d = _n.length(); if (d >= R || d < 1e-6) return; _n.divideScalar(d); _ra.sub(a.p); _rb.sub(b.p); const k = (R - d) * 0.5; _a.crossVectors(_ra, _n); _b.crossVectors(_rb, _n); const l = k / (a.w + b.w + _a.lengthSq() * a.iw + _b.lengthSq() * b.iw); a.p.addScaledVector(_n, -l * a.w); b.p.addScaledVector(_n, l * b.w); turn(a.q, _a.multiplyScalar(-l * a.iw)); turn(b.q, _b.multiplyScalar(l * b.iw)); }
  // hand the result back to the bones (in a space with no turn, at `at`)
  pose(bones, at) { const k = 1 / this.K; for (const b of this.B) { const n = bones[b.name]; n.quaternion.copy(b.q); n.position.copy(_a.copy(b.c).multiplyScalar(-this.K).applyQuaternion(b.q).add(b.p).sub(at).multiplyScalar(k)); } for (const s of ['L', 'R']) { const f = bones['fa' + s], h = bones['ha' + s]; h.quaternion.copy(f.quaternion); h.position.subVectors(this.rest['ha' + s], this.rest['fa' + s]).applyQuaternion(f.quaternion).add(f.position); } }
}
function turn(q, w) { _q3.set(w.x * 0.5, w.y * 0.5, w.z * 0.5, 0).multiply(q); q.set(q.x + _q3.x, q.y + _q3.y, q.z + _q3.z, q.w + _q3.w).normalize(); }
function spin(q, w, h) { _q3.set(w.x * 0.5 * h, w.y * 0.5 * h, w.z * 0.5 * h, 0).multiply(q); q.set(q.x + _q3.x, q.y + _q3.y, q.z + _q3.z, q.w + _q3.w).normalize(); }
// nearest points of two segments, given start and span
function closest(p1, d1, p2, d2, o1, o2) { const r = _d.subVectors(p1, p2), a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b; let s = den > 1e-14 ? clamp((b * f - c * e) / den, 0, 1) : 0, t = (b * s + f) / Math.max(e, 1e-14); if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); } o1.copy(p1).addScaledVector(d1, s); o2.copy(p2).addScaledVector(d2, t); }
const _s1 = new V3(), _s2 = new V3(), _o1 = new V3(), _o2 = new V3();
// distance along a-b at which it comes within r of segment c-d, or -1
export function segSeg(a, b, c, d, r) { _s1.subVectors(b, a); _s2.subVectors(d, c); const L = _s1.length(); if (L < 1e-9) return -1; closest(a, _s1, c, _s2, _o1, _o2); const m = _o1.distanceTo(_o2); return m > r ? -1 : Math.max(0, _o1.distanceTo(a) - Math.sqrt(Math.max(0, r * r - m * m))); }
function segBox(a, b, x) { let t0 = 0, t1 = 1; for (const k of ['x', 'y', 'z']) { const d = b[k] - a[k]; if (Math.abs(d) < 1e-9) { if (a[k] < x.min[k] || a[k] > x.max[k]) return false; continue; } let u = (x.min[k] - a[k]) / d, v = (x.max[k] - a[k]) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return false; } return true; }
export { PART, segBox };
