// Breakable forts: every block, brick, domino and ramp of the toy town is a part of its own. Hit one hard enough and it flies;
// whatever it held up comes down after it, light falls through the hole, and soldiers walk where the wall was.
import * as THREE from 'three';
import { MeshBVH } from './../lib/three-mesh-bvh.module.js';
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, clamp = THREE.MathUtils.clamp, rnd = (a, b) => a + Math.random() * (b - a);
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _n = new V3(), _r = new V3(), _u = new V3(), _w = new V3(), _j = new V3(), _sh = new V3(), _q = new Q4(), _qi = new Q4(), _ray = new THREE.Ray();
const PLANK = 0, CUBE = 1, BRICK = 2, DOMINO = 3, RULER = 4, CARD = 5, GONE = -1000, GRAV = 3.2, STEP = 1 / 120, SLOP = 0.0004, ROW = 18;
// how much each kind can take, how heavy it is for its size, how lively it bounces, and the noise it makes
const KIND = [{ hp: 310, rho: 1, e: 0.22, snd: 'block', vol: 0.85 }, { hp: 400, rho: 1, e: 0.22, snd: 'block', vol: 1, rate: 0.82 }, { hp: 62, rho: 1.1, e: 0.32, snd: 'brick', vol: 0.55 }, { hp: 40, rho: 1.5, e: 0.26, snd: 'tile', vol: 0.6 }, { hp: 460, rho: 0.9, e: 0.24, snd: 'block', vol: 0.8, rate: 1.35 }, { hp: 6, rho: 0.7, e: 0.05, snd: 'card', vol: 0.4 }];

export class Forts {
  // T: the parts as tools/field.mjs wrote them. mesh: { vb (24 bytes a vertex), U8 (its buffer on the card), pos }
  constructor(G, F, T, mesh, col0, shade) {
    this.G = G; this.F = F; this.mesh = mesh; const S = this.S = F.S, n = this.n = T.length / ROW; this.P = []; this.on = new Set(); this.rest = new Set(); this.todo = []; this.dim = []; this.tk = G.Q === 'high' ? STEP : G.Q === 'medium' ? 1 / 100 : 1 / 60; this.t = 0; this.acc = 0; this.stale = 0; this.quiet = false;
    const D = this.D = new Float32Array(3 * (n + 1) * 4); this.tex = new THREE.DataTexture(D, 3, n + 1, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    for (let i = 0; i < n; i++) {
      const o = i * ROW, k = T[o + 10], h = new V3(T[o + 7], T[o + 8], T[o + 9]).multiplyScalar(S), c0 = new V3(T[o], T[o + 1], T[o + 2]).multiplyScalar(S), q0 = new Q4(T[o + 3], T[o + 4], T[o + 5], T[o + 6]).normalize(), K = KIND[k], vol = 8 * h.x * h.y * h.z / (0.105 * 0.035 * 0.018 * S * S * S), m = Math.max(0.02, vol * K.rho);
      const p = { i, k, g: T[o + 11], h, c0, q0, qi: q0.clone().invert(), v0: T[o + 12], vn: T[o + 13], t0: col0 + T[o + 16], tn: T[o + 17], c1: T[o + 16], R: h.length(), m, im: 1 / m, ii: new V3(3 / (m * (h.y * h.y + h.z * h.z)), 3 / (m * (h.x * h.x + h.z * h.z)), 3 / (m * (h.x * h.x + h.y * h.y))), hp0: K.hp * (k === PLANK ? clamp(0.55 + vol * 0.42, 0.75, 1.35) : 1), p: c0.clone(), q: q0.clone(), v: new V3(), w: new V3(), st: 0, hp: 0, up: [], on: [], char: 0, nud: new V3() };
      p.hp = p.hp0; this.P.push(p); this.put(p);
    }
    this.col = F.bvh.geometry.attributes.position.array; this.col2 = F.toys.bvh.geometry.attributes.position.array; this.col1 = this.col.slice(); this.triOf = new Int16Array(this.col.length / 9).fill(-1); for (const p of this.P) this.triOf.fill(p.i, p.t0, p.t0 + p.tn); this.ix = F.bvh.geometry.index.array;
    // soft shadows: what each corner looks like once its neighbours have gone
    const vb = mesh.vb; this.ao0 = new Uint8Array(vb.length / 24); this.open = new Uint8Array(this.ao0.length); this.seen = new Float32Array(this.ao0.length); for (let i = 0; i < this.ao0.length; i++) { this.ao0[i] = vb[i * 24 + 19]; this.open[i] = vb[i * 24 + 11]; }
    const first = this.P.length ? this.P[0].v0 : 0; this.grid = new Map(); for (let i = 0; i < first; i++) { if (this.open[i] - this.ao0[i] < 6) continue; const key = this.cell(mesh.pos[i * 3], mesh.pos[i * 3 + 2]); let L = this.grid.get(key); if (!L) this.grid.set(key, L = []); L.push(i); }
    this.floor = shade; this.lean(); this.sel = new Set();
  }
  cell(x, z) { return Math.floor(x / 0.12) * 4096 + Math.floor(z / 0.12); }
  // where the card should draw it
  put(p) { const D = this.D, o = (p.i + 1) * 12, T = this.tape?.rec ? this.tape : null, was = T ? D.slice(o, o + 12) : null; D[o] = p.p.x; D[o + 1] = p.p.y; D[o + 2] = p.p.z; D[o + 3] = p.char; _q.copy(p.q).multiply(p.qi); D[o + 4] = _q.x; D[o + 5] = _q.y; D[o + 6] = _q.z; D[o + 7] = _q.w; D[o + 8] = p.c0.x; D[o + 9] = p.c0.y; D[o + 10] = p.c0.z; D[o + 11] = p.st ? 2 : p.nud.lengthSq() ? 1 : 0; this.tex.needsUpdate = true; if (T) T.block(p, was, D.slice(o, o + 12)); }

  // ---------- what holds up what ----------
  lean() {
    const P = this.P, S = this.S; for (const p of P) {
      p.sam = []; if (p.k === CARD) continue; const mx = p.h.x > p.h.z; p.long = mx; const nx = mx ? 9 : 3, nz = mx ? 3 : 9, near = P.filter(o => o !== p && o.k !== CARD && o.c0.distanceTo(p.c0) < o.R + p.R + 0.01), dn = _a.set(0, -1, 0).applyQuaternion(p.qi).clone(), face = Math.abs(dn.y) >= Math.max(Math.abs(dn.x), Math.abs(dn.z)) ? 1 : Math.abs(dn.x) > Math.abs(dn.z) ? 0 : 2; void face;
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const s = (i / (nx - 1) * 2 - 1) * 0.96, t = (j / (nz - 1) * 2 - 1) * 0.9; _b.set(s * p.h.x, -p.h.y, t * p.h.z).applyQuaternion(p.q0).add(p.c0); _b.y -= 0.0045; let by = -2; for (const o of near) if (this.within(o, _b, 0.0004)) { by = o.i; break; } if (by === -2) { if (_b.y < 0.0005) by = -1; else { _ray.origin.copy(_b).setY(_b.y + 0.0070); _ray.direction.set(0, -1, 0); if (this.F.bvh.raycast(_ray, THREE.DoubleSide, 0, 0.0095).some(h => this.triOf[this.ix[h.faceIndex * 3] / 3 | 0] < 0)) by = -1; } } if (by > -2) p.sam.push([s, t, by]); }
      for (const [, , by] of p.sam) if (by >= 0 && !P[by].up.includes(p.i)) P[by].up.push(p.i);
    }
    void S; for (const p of P) { p.loose0 = p.k !== CARD && p.k !== BRICK && !this.steady(p); if (p.loose0) { for (const [, , by] of p.sam) if (by >= 0 && !p.on.includes(by)) p.on.push(by); if (!p.on.length) for (const o of P) if (o !== p && o.k !== CARD && o.c0.distanceTo(p.c0) < o.R + p.R) for (const s of [-1, -0.7, 0, 0.7, 1]) { _b.set(p.long ? s * p.h.x : 0, -p.h.y, p.long ? 0 : s * p.h.z).applyQuaternion(p.q0).add(p.c0); if (this.gap(o, _b) < 0.02) { p.on.push(o.i); break; } } } } // leaning on something from the start: it goes when that goes
    this.knit = new Map(); for (const p of P) if (p.k === BRICK) for (const o of P) if (o.k === BRICK && o !== p && o.c0.distanceTo(p.c0) < o.R + p.R && p.sam.some(q => q[2] === o.i)) { (this.knit.get(p.i) || this.knit.set(p.i, new Set()).get(p.i)).add(o.i); (this.knit.get(o.i) || this.knit.set(o.i, new Set()).get(o.i)).add(p.i); }
  }
  within(o, q, e = 0) { _c.subVectors(q, o.p).applyQuaternion(_qi.copy(o.q).invert()); return Math.abs(_c.x) < o.h.x + e && Math.abs(_c.y) < o.h.y + e && Math.abs(_c.z) < o.h.z + e; }
  // would it stay where it is on what is left underneath?
  steady(p) {
    if (p.loose0) return p.on.every(i => !this.P[i].st); let s0 = 9, s1 = -9, t0 = 9, t1 = -9; for (const [s, t, by] of p.sam) if (by < 0 || !this.P[by].st) { s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); } return s0 <= 0.08 && s1 >= -0.08 && t0 <= 0.3 && t1 >= -0.3;
  }
  // plastic bricks click together: a piece of wall holds as long as any of it still reaches the floor
  held(p) { const seen = new Set([p.i]), L = [p.i]; while (L.length) { const q = this.P[L.pop()]; if (q.sam.some(s => s[2] < 0 || (this.P[s[2]].k !== BRICK && !this.P[s[2]].st))) return true; for (const o of this.knit.get(q.i) || []) if (!seen.has(o) && !this.P[o].st) { seen.add(o); L.push(o); } } return false; }

  // ---------- breaking ----------
  // the part at a place on a wall
  at(p, e = 0.0035) { let b = -1, bd = 1e9; for (const o of this.P) { const d = o.p.distanceToSquared(p); if (d < (o.R + e) ** 2 && d < bd && this.within(o, p, e)) { bd = d; b = o.i; } } return b; }
  gap(p, at) { _c.subVectors(at, p.p).applyQuaternion(_qi.copy(p.q).invert()); return Math.hypot(Math.max(0, Math.abs(_c.x) - p.h.x), Math.max(0, Math.abs(_c.y) - p.h.y), Math.max(0, Math.abs(_c.z) - p.h.z)); }
  // a bullet
  hit(i, dmg, at, dir, by) {
    const p = this.P[i]; if (!p || this.frozen) return; const k = clamp(dmg / 100, 0.1, 1.6);
    if (p.st) { this.wake(p); this.kick(p, at, dir, 0.16 * k / Math.max(0.35, p.m)); p.by = by; return; }
    p.hp -= dmg; p.by = by; if (this.guest && p.hp <= 0) p.hp = 1; /* the host says when it goes */ if (p.hp <= 0) { this.free(p, by); this.kick(p, at, dir, (0.30 + 0.30 * k) / Math.max(0.6, p.m) * (p.k === DOMINO ? 0.6 : 1)); p.v.y += 0.10; this.crack(p, at, 1); return; }
    // not yet, but it shifts
    const t = p.h.x < p.h.y && p.h.x < p.h.z ? 0 : p.h.y < p.h.z ? 1 : 2; _n.set(t === 0 ? 1 : 0, t === 1 ? 1 : 0, t === 2 ? 1 : 0).applyQuaternion(p.q0); if (Math.abs(_n.y) < 0.5 && p.k !== CARD) { const s = _n.dot(dir) * dmg * 0.0000105 * (p.k === BRICK ? 0.35 : 1); p.nud.addScaledVector(_n, s).clampLength(0, 0.0042); _r.subVectors(at, p.c0); _n.crossVectors(_r, dir); p.tw = clamp((p.tw || 0) + _n.y * dmg * 0.0022, -0.030, 0.030); p.p.copy(p.c0).add(p.nud); p.q.setFromAxisAngle(_u.set(0, 1, 0), p.tw).multiply(p.q0); this.put(p); }
  }
  // an explosion. Returns how many parts it threw
  blast(at, R, dmg, by) {
    if (this.frozen) return 0; let n = 0; const go = []; for (const p of this.P) { const far = p.p.distanceTo(at); if (far > R + p.R) continue; const d = this.gap(p, at), k = 1 - d / R; if (k <= 0) continue; const pow = (150 + dmg * 1.5) * k * k; if (p.st) { if (k > 0.15) { this.wake(p); this.fling(p, at, k * 0.75); } continue; } p.char = Math.max(p.char, clamp((k - 0.30) * 0.95, 0, 0.62)); p.hp -= pow; if (this.guest && p.hp <= 0) p.hp = 1; if (p.hp <= 0) go.push([p, k]); else { this.put(p); _d.subVectors(p.c0, at).setY(0); if (_d.lengthSq() > 1e-8) this.hit(p.i, 0.01, p.c0, _d.normalize(), by); } }
    for (const [p, k] of go) { this.free(p, by); this.fling(p, at, k); n++; if (n < 5) this.crack(p, p.p, 0.7); } return n;
  }
  fling(p, at, k) { _d.subVectors(p.p, at); const l = _d.length() || 1; _d.divideScalar(l); _d.y = Math.max(_d.y, -0.1) + 0.42; _d.normalize(); const s = (0.30 + 1.05 * k) / Math.pow(Math.max(0.35, p.m), 0.35) * rnd(0.75, 1.2); p.v.addScaledVector(_d, s).clampLength(0, 1.9); p.w.add(_a.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(9 * k + 2)).add(_b.crossVectors(_u.set(0, 1, 0), _d).multiplyScalar(4 * k)).clampLength(0, 16); }
  // an impulse at a point, as a change of speed for a block of ordinary weight
  kick(p, at, dir, s) { p.v.addScaledVector(dir, s); _r.subVectors(at, p.p); _j.copy(dir).multiplyScalar(s * p.m); p.w.add(this.turn(p, _w.crossVectors(_r, _j)).multiplyScalar(0.55)).clampLength(0, 20); }
  turn(p, v) { v.applyQuaternion(_qi.copy(p.q).invert()); v.x *= p.ii.x; v.y *= p.ii.y; v.z *= p.ii.z; return v.applyQuaternion(p.q); }
  crack(p, at, k) {
    const G = this.G, fx = G.fx, wood = p.k === PLANK || p.k === CUBE || p.k === RULER, near = at.distanceTo(G.camera.position) < 3.5; if (!near || this.quiet) return; const D = this.F.G.army?.debris; for (let i = 0; i < 4 * k; i++) fx.part(0, at, _a.set(rnd(-0.16, 0.16), rnd(0, 0.16), rnd(-0.16, 0.16)), rnd(0.006, 0.012), rnd(0.7, 1.5), { grow: 3.6, col: wood ? '#cdb893' : '#b9b6b0', a: 0.40, drag: 3 }); D?.chips(at, _n.set(0, 1, 0), wood ? '#d2ac74' : p.k === BRICK ? '#b8201c' : '#e8e2d4', wood ? 6 : 3, 1.1); if (G.sound.every('crk', 0.035)) G.sound.play(KIND[p.k].snd, { pos: at, vol: 0.9, ref: 0.6, rate: rnd(0.8, 1) * (KIND[p.k].rate || 1) });
  }
  // it leaves its place
  free(p, by) {
    if (p.st || (this.guest && !this.word)) return; const G = this.G; p.st = 1; p.by = by; p.v.set(0, 0, 0); p.w.set(0, 0, 0); p.still = p.age = 0; p.hurt = null; this.on.add(p); this.solid(p, false); this.dim.push(p); this.F.mend(p); this.put(p); this.onBreak?.(p);
    // what stood on it, or was joined to it, may follow
    const soon = i => { const o = this.P[i]; if (!this.guest && !o.st && !o.due) { o.due = this.t + rnd(0.03, 0.12); this.todo.push(o); } }; for (const i of p.up) soon(i); if (p.k === BRICK) for (const i of this.knit.get(p.i) || []) soon(i); if (p.k === CARD) for (const o of this.P) if (o.k === CARD && o.g === p.g) soon(o.i); for (const o of this.P) if (o.loose0 && o.on.includes(p.i)) soon(o.i);
    // marks and splashes on it go with it, and whatever lay on it falls
    const fx = G.fx, A = G.army, e = 0.004; for (let i = 0; i < fx.dCount; i++) { if (!fx.dP.getW(i) || fx.pinned?.has(i)) continue; _b.set(fx.dP.getX(i), fx.dP.getY(i), fx.dP.getZ(i)); if (_b.distanceToSquared(p.p) < (p.R + e) ** 2 && this.within(p, _b, e)) fx.hideDecal(i); } if (!A?.goo) return;
    for (const s of A.goo.S) if (s.on && s.p.distanceToSquared(p.p) < (p.R + e) ** 2 && this.within(p, s.p, e)) A.goo.wipe(s); const R = p.R + 0.05; for (const b of A.debris.big) if (b.p.distanceTo(p.p) < R) b.still = false; for (const Q of Object.values(A.debris.sets)) for (const b of Q.L) if (b.on && b.still && b.p.distanceToSquared(p.p) < R * R) b.still = false; for (const b of A.bodies) if (b.rag.by.chest.p.distanceTo(p.p) < R + 0.06) b.rag.wake(); for (const q of A.blaze.pools) if (this.within(p, q.p, 0.006)) q.t = 0;
  }
  // the host's word: this one flies, that one has come to rest there
  told(i, pos, q, v, w, char) { const p = this.P[i]; if (!p) return; this.word = true; if (!p.st) this.free(p); this.word = false; p.st = 1; this.rest.delete(p); this.on.add(p); p.glide = null; p.p.copy(pos); p.q.copy(q); p.v.copy(v); p.w.copy(w); p.char = Math.max(p.char, char); p.still = p.age = 0; if (p.v.lengthSq() > 0.05) this.crack(p, p.p, 0.7); if (this.t - (this.fellT ?? -9) > 0.25) this.fallN = 0; this.fellT = this.t; if (++this.fallN === 4) this.G.sound.play('crumble', { pos: p.p, vol: 0.8, ref: 0.9 }); }
  lay(i, pos, q) { const p = this.P[i]; if (!p) return; if (!p.st) { this.word = true; this.free(p); this.word = false; } if (p.st === 2 && p.p.distanceTo(pos) < 0.002) return; this.on.delete(p); this.rest.delete(p); p.st = 1; p.v.set(0, 0, 0); p.w.set(0, 0, 0); p.glide = { t: 0, p0: p.p.clone(), q0: p.q.clone(), p1: pos, q1: q }; (this.glides ||= new Set()).add(p); }
  // the town as a newcomer finds it
  adopt(L) { this.quiet = true; for (const a of L) { const p = this.P[a[0]]; if (!p) continue; this.word = true; this.free(p); this.word = false; this.on.delete(p); p.p.set(a[1] / 1e4, a[2] / 1e4, a[3] / 1e4); p.q.set(a[4], a[5], a[6], a[7]).normalize(); p.char = a[8] / 100; p.st = 2; this.rest.add(p); this.put(p); } while (this.dim.length) { const p = this.dim.shift(); this.light(p); this.shadeOf(p); } this.quiet = false; this.stale = 0.02; }
  wake(p) { if (p.st !== 2) return; p.st = 1; p.still = p.age = 0; this.rest.delete(p); this.on.add(p); this.stale = 0.02; }
  // take it out of the way of feet and bullets, or put it back
  solid(p, on) { const A = this.col, B = this.col2, a = p.t0 * 9, b = p.c1 * 9, n = p.tn * 9; for (let i = 0; i < n; i++) { const v = on ? this.col1[a + i] : i % 3 === 1 ? GONE : 0; A[a + i] = v; B[b + i] = v; } }

  // ---------- light through the hole ----------
  light(p) {
    const { vb, U8, pos } = this.mesh, near = 0.13, touch = i => { _a.fromArray(pos, i * 3); const d = this.gap0(p, _a); if (d > near) return false; const w = 0.60 * Math.exp(-d / 0.016) + 0.24 * Math.exp(-d / 0.075), s = this.seen[i] = 1 - (1 - this.seen[i]) * (1 - w); vb[i * 24 + 19] = Math.round(this.ao0[i] + (Math.max(this.open[i], this.ao0[i]) - this.ao0[i]) * s); return true; };
    for (const o of this.P) { if (o === p || o.st || o.c0.distanceTo(p.c0) > o.R + p.R + near) continue; let ch = false; for (let i = o.v0; i < o.v0 + o.vn; i++) ch = touch(i) || ch; if (ch) this.send(o.v0, o.vn); }
    const x0 = p.c0.x - p.R - near, x1 = p.c0.x + p.R + near, z0 = p.c0.z - p.R - near, z1 = p.c0.z + p.R + near; for (let x = Math.floor(x0 / 0.12); x <= Math.floor(x1 / 0.12); x++) for (let z = Math.floor(z0 / 0.12); z <= Math.floor(z1 / 0.12); z++) { const L = this.grid.get(x * 4096 + z); if (!L) continue; let a = 1e9, b = -1; for (const i of L) if (touch(i)) { a = Math.min(a, i); b = Math.max(b, i); } if (b >= 0) this.send(a, b - a + 1); } void U8;
  }
  send(v0, n) { const U = this.mesh.U8; U.addUpdateRange(v0 * 24, n * 24); U.needsUpdate = true; }
  gap0(p, at) { _c.subVectors(at, p.c0).applyQuaternion(p.qi); return Math.hypot(Math.max(0, Math.abs(_c.x) - p.h.x), Math.max(0, Math.abs(_c.y) - p.h.y), Math.max(0, Math.abs(_c.z) - p.h.z)); }
  // the floor under it was in deep shade: that goes too
  shadeOf(p) {
    const f = this.floor; if (!f || p.c0.y - p.R > 0.25) return; const { W, H, now, shut, open, seen, M } = f, near = 0.10, x0 = Math.max(0, Math.floor(((p.c0.x - p.R - near) * M.x + M.z) * W)), x1 = Math.min(W - 1, Math.ceil(((p.c0.x + p.R + near) * M.x + M.z) * W)), y0 = Math.max(0, Math.floor(((p.c0.z - p.R - near) * M.y + M.w) * H)), y1 = Math.min(H - 1, Math.ceil(((p.c0.z + p.R + near) * M.y + M.w) * H)); if (x1 < x0 || y1 < y0) return;
    const y = this.G.world.S * 0.0125; for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const k = j * W + i; if (open[k] - shut[k] < 3) continue; _a.set(((i + 0.5) / W - M.z) / M.x, y, ((j + 0.5) / H - M.w) / M.y); const d = this.gap0(p, _a); if (d > near) continue; const w = 0.62 * Math.exp(-d / 0.020) + 0.20 * Math.exp(-d / 0.07); seen[k] = 1 - (1 - seen[k]) * (1 - w); now[k] = Math.round(shut[k] + (open[k] - shut[k]) * seen[k]); } f.dirty ||= [x0, y0, x1, y1]; const q = f.dirty; q[0] = Math.min(q[0], x0); q[1] = Math.min(q[1], y0); q[2] = Math.max(q[2], x1); q[3] = Math.max(q[3], y1);
  }
  upload(r) {
    const f = this.floor; if (!f?.dirty) return; const [x0, y0, x1, y1] = f.dirty, w = x1 - x0 + 1, h = y1 - y0 + 1; f.dirty = null; if (w * h > f.W * f.H * 0.5) { f.tex.needsUpdate = true; return; } const a = new Uint8Array(w * h); for (let j = 0; j < h; j++) a.set(f.now.subarray((y0 + j) * f.W + x0, (y0 + j) * f.W + x0 + w), j * w); const t = new THREE.DataTexture(a, w, h, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; r.initTexture(f.tex); r.copyTextureToTexture(t, f.tex, null, _uv.set(x0, y0)); t.dispose();
  }

  // ---------- falling ----------
  step(dt) {
    this.t += dt; if (this.todo.length) { const L = this.todo; this.todo = []; for (const p of L) { if (p.st) { p.due = 0; continue; } if (p.due > this.t) { this.todo.push(p); continue; } p.due = 0; if (p.k === BRICK ? this.held(p) : p.k !== CARD && this.steady(p)) continue; const by = p.by ?? this.lastBy; this.free(p, by); p.v.set(rnd(-0.02, 0.02), -0.03, rnd(-0.02, 0.02)); p.w.set(rnd(-0.5, 0.5), rnd(-0.5, 0.5), rnd(-0.5, 0.5)); if (p.k === CARD) p.w.multiplyScalar(4); if (this.G.sound.every('creak', 0.10) && !this.quiet) this.G.sound.play(KIND[p.k].snd, { pos: p.p, vol: 0.5 * KIND[p.k].vol, ref: 0.45, rate: rnd(0.85, 1.1) }); } }
    for (let i = 0; i < 4 && this.dim.length; i++) { const p = this.dim.shift(); this.light(p); this.shadeOf(p); }
    if (this.on.size) { const h = this.tk; this.acc = Math.min(this.acc + dt, h * 4); while (this.acc >= h) { this.acc -= h; this.tick(h); } for (const p of this.on) { this.put(p); if (p.st === 2) this.on.delete(p); } this.men(); }
    if (this.glides?.size) for (const p of this.glides) { const g = p.glide; if (!g) { this.glides.delete(p); continue; } g.t += dt / 0.22; const k = Math.min(1, g.t), e = k * k * (3 - 2 * k); p.p.lerpVectors(g.p0, g.p1, e); p.q.slerpQuaternions(g.q0, g.q1, e); if (k >= 1) { p.st = 2; p.glide = null; this.glides.delete(p); this.rest.add(p); this.stale = this.stale > 0 ? this.stale : 0.12; } this.put(p); }
    if (this.stale > 0 && (this.stale -= dt) <= 0) this.pack();
  }
  tick(dt) {
    const L = [...this.on], F = this.F; for (const p of L) {
      p.age += dt; p.v.y -= GRAV * dt; const drag = p.k === CARD ? 3.2 : 0.12; p.v.multiplyScalar(1 - drag * dt); p.w.multiplyScalar(1 - (drag + 0.35) * dt); if (p.k === CARD) { _n.set(0, 0, 1).applyQuaternion(p.q); const s = p.v.dot(_n); p.v.addScaledVector(_n, -s * Math.min(0.5, 9 * dt)); }
      const sp = p.v.length() * dt; if (sp > 0.006) { _ray.origin.copy(p.p); _ray.direction.copy(p.v).normalize(); const h = F.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, sp + 0.004); if (h) { const n = _n.copy(h.face.normal); if (n.dot(p.v) > 0) n.negate(); p.p.copy(h.point).addScaledVector(n, 0.004); const vn = p.v.dot(n); p.v.addScaledVector(n, -vn * 1.2); this.thud(p, -vn); } else p.p.addScaledVector(p.v, dt); } else p.p.addScaledVector(p.v, dt); if (p.p.y < 0.001) p.p.y = 0.001;
      const w = p.w.length(); if (w > 1e-4) p.q.premultiply(_q.setFromAxisAngle(_a.copy(p.w).divideScalar(w), w * dt)).normalize(); this.touch(p);
    }
    for (let it = 0; it < 4; it++) for (const p of L) for (const c of p.C) this.solve(p, c, it);
    for (const p of L) { _sh.set(0, 0, 0); for (const c of p.C) { const d = c.d - _sh.dot(c.n) - SLOP; if (d > 0) _sh.addScaledVector(c.n, Math.min(0.004, d * 0.45)); } p.p.add(_sh); let hard = 0; for (const c of p.C) hard = Math.max(hard, c.hard); if (hard > 0.09) this.thud(p, hard);
      const slow = p.v.lengthSq() < 0.0016 && p.w.lengthSq() < 0.36; p.still = p.C.length && slow ? p.still + dt : 0; if (p.still > 0.28 || (p.age > 6 && p.C.length) || p.age > 14) { p.st = 2; p.v.set(0, 0, 0); p.w.set(0, 0, 0); this.rest.add(p); this.stale = this.stale > 0 ? this.stale : 0.12; this.onRest?.(p); } }
    for (const p of L) if (!Number.isFinite(p.p.x + p.q.x) || p.p.y < -1) { p.p.set(0, -5, 0); p.q.identity(); p.v.set(0, 0, 0); p.w.set(0, 0, 0); p.st = 2; this.rest.add(p); }
  }
  // the places where a part touches the world or another part
  touch(p) {
    const C = p.C = [], F = this.F; for (let i = 0; i < 8; i++) {
      _r.set(i & 1 ? p.h.x : -p.h.x, i & 2 ? p.h.y : -p.h.y, i & 4 ? p.h.z : -p.h.z).applyQuaternion(p.q); const l = _r.length(); _ray.origin.copy(p.p); _ray.direction.copy(_r).divideScalar(l); const h = F.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, l); _b.copy(p.p).add(_r); if (h) { const n = h.face.normal.clone(); if (n.dot(_ray.direction) > 0) n.negate(); const d = _a.subVectors(h.point, _b).dot(n); if (d > 0) { const o = this.triOf[this.ix[h.faceIndex * 3] / 3 | 0]; C.push({ n, d: d * clamp(h.distance / l, 0.3, 1), r: h.point.clone().sub(p.p), o: null, s: o, jn: 0, jt: 0, hard: 0, v0: null }); } } else if (_b.y < 0) C.push({ n: new V3(0, 1, 0), d: -_b.y, r: _r.clone(), o: null, s: -1, jn: 0, jt: 0, hard: 0, v0: null });
    }
    const go = (o, both) => { const R = o.R + p.R; if (p.p.distanceToSquared(o.p) > R * R) return; this.poke(p, o, C, 1); if (both) this.poke(o, p, C, -1); }; for (const o of this.on) if (o !== p) go(o, false); for (const o of this.rest) go(o, true);
  }
  // corners of a that are inside b
  poke(a, b, C, sg) {
    _qi.copy(b.q).invert(); const q = _qi.clone(), h = b.h; for (let i = 0; i < 8; i++) { _r.set(i & 1 ? a.h.x : -a.h.x, i & 2 ? a.h.y : -a.h.y, i & 4 ? a.h.z : -a.h.z).applyQuaternion(a.q).add(a.p); _c.subVectors(_r, b.p).applyQuaternion(q); const x = h.x - Math.abs(_c.x), y = h.y - Math.abs(_c.y), z = h.z - Math.abs(_c.z); if (x < 0 || y < 0 || z < 0) continue; const n = new V3(); let d; if (y <= x && y <= z) { n.y = Math.sign(_c.y) || 1; d = y; } else if (x < z) { n.x = Math.sign(_c.x) || 1; d = x; } else { n.z = Math.sign(_c.z) || 1; d = z; } n.applyQuaternion(b.q).multiplyScalar(sg); const p = sg > 0 ? a : b, o = sg > 0 ? b : a; if (C.length < 14) C.push({ n, d: Math.min(d, 0.012), r: _r.clone().sub(p.p), o, s: -1, jn: 0, jt: 0, hard: 0, v0: null }); }
  }
  solve(p, c, it) {
    const o = c.o && c.o.st === 1 ? c.o : null, n = c.n, r = c.r; _u.crossVectors(p.w, r).add(p.v); if (o) { _d.copy(p.p).add(r).sub(o.p); _u.sub(_a.crossVectors(o.w, _d).add(o.v)); } const vn = _u.dot(n); if (it === 0) { c.b = vn < -0.16 ? -vn * KIND[p.k].e : 0; c.hard = -vn; if (c.s >= 0 && vn < 0) this.knock(p, c, -vn); if (c.o && c.o.st === 2 && -vn * p.m > 0.10 * c.o.m && vn < -0.12) this.wake(c.o); }
    let k = p.im + this.turn(p, _w.crossVectors(r, n)).cross(r).dot(n); if (o) k += o.im + this.turn(o, _w.crossVectors(_d, n)).cross(_d).dot(n); let j = (c.b - vn) / k; const was = c.jn; c.jn = Math.max(0, was + j); j = c.jn - was; if (j) this.push(p, o, r, n, j);
    // rubbing
    _u.crossVectors(p.w, r).add(p.v); if (o) _u.sub(_a.crossVectors(o.w, _d).add(o.v)); _u.addScaledVector(n, -_u.dot(n)); const vt = _u.length(); if (vt > 1e-5 && c.jn > 0) { const t = _sh.copy(_u).divideScalar(vt); let kt = p.im + this.turn(p, _w.crossVectors(r, t)).cross(r).dot(t); if (o) kt += o.im; const max = 0.55 * c.jn, jt = Math.min(vt / kt, Math.max(0, max - c.jt)); c.jt += jt; if (jt > 0) this.push(p, o, r, t.clone(), -jt); }
  }
  push(p, o, r, n, j) { p.v.addScaledVector(n, j * p.im); p.w.add(this.turn(p, _w.crossVectors(r, n)).multiplyScalar(j)); if (o) { o.v.addScaledVector(n, -j * o.im); o.w.add(this.turn(o, _w.crossVectors(_d, n)).multiplyScalar(-j)); } }
  // a flying part strikes one that still stands: it may go as well. Dominoes go very easily
  knock(p, c, v) { const s = this.P[c.s]; if (!s || s.st || this.frozen) return; const J = v * p.m, need = s.k === DOMINO ? 0.018 : s.k === CARD ? 0.001 : s.k === BRICK ? 0.45 : 1.15; if (J < need * Math.max(0.05, s.m)) return; const at = _b.copy(p.p).add(c.r).clone(), dir = c.n.clone().negate(); this.free(s, p.by); if (s.k === DOMINO) { s.v.addScaledVector(dir, Math.min(0.35, v * 0.5)); s.w.add(_a.crossVectors(_u.set(0, 1, 0), dir).multiplyScalar(Math.min(9, 5 + v * 9))); } else this.kick(s, at, dir, Math.min(0.5, 0.45 * J / s.m)); c.n.multiplyScalar(1); }
  thud(p, v) { const K = KIND[p.k], S = this.G.sound; if (v < 0.09 || this.quiet || p.p.distanceTo(this.G.camera.position) > 5) return; if (p.last && this.t - p.last < 0.07) return; p.last = this.t; if (S.every('blk', 0.022)) S.play(K.snd, { pos: p.p, vol: K.vol * clamp(v * 1.5, 0.08, 1), ref: 0.55, rate: rnd(0.9, 1.12) * (K.rate || 1) / Math.pow(Math.max(0.3, Math.min(3, p.m)), 0.10) }); if (v > 0.45 && p.k !== CARD) this.G.fx.part(0, _a.copy(p.p).setY(Math.max(0.004, p.p.y - p.h.z)), _b.set(rnd(-0.08, 0.08), rnd(0.01, 0.05), rnd(-0.08, 0.08)), 0.008, rnd(0.6, 1.2), { grow: 3.6, col: '#cbbfa8', a: 0.30, drag: 3 }); }
  // whoever is underneath
  men() { const A = this.G.army; if (!A || this.guest) return; for (const p of this.on) { const v = p.v.length(); if (v < 0.42 || p.m < 0.25 || p.k === CARD) continue; for (const m of A.men) { if (!m.alive || m.plane || m.inv > 0 || p.hurt?.has(m)) continue; const y = clamp(p.p.y, m.feet.y + 0.012, m.feet.y + m.eye); _d.set(m.feet.x, y, m.feet.z); if (_d.distanceToSquared(p.p) > (p.R + 0.02) ** 2 || this.gap(p, _d) > 0.012) continue; (p.hurt ||= new Set()).add(m); A.crushed(m, p, v); p.v.multiplyScalar(0.45); } } }
  // rubble that has come to rest can be stood on, climbed over and hidden behind
  pack() { const L = [...this.rest].filter(p => p.p.y > -1 && p.k !== CARD), F = this.F; if (!L.length) { F.loose = null; return; } const a = new Float32Array(L.length * 108); let o = 0; for (const p of L) { const v = CORN.map(([x, y, z]) => new V3(x * p.h.x, y * p.h.y, z * p.h.z).applyQuaternion(p.q).add(p.p)); for (const i of BOX) { v[i].toArray(a, o); o += 3; } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); F.loose = new MeshBVH(g, { maxLeafTris: 6 }); F.looseP = L; }

  // everything back where it was, as good as new
  reset() {
    const { vb, U8 } = this.mesh; for (const p of this.P) { if (p.st) this.solid(p, true); p.st = 0; p.hp = p.hp0; p.char = 0; p.nud.set(0, 0, 0); p.tw = 0; p.due = 0; p.glide = null; p.by = undefined; p.p.copy(p.c0); p.q.copy(p.q0); this.put(p); } this.on.clear(); this.rest.clear(); this.todo = []; this.dim = []; this.F.loose = null; this.stale = 0; this.frozen = false; let any = false; for (let i = 0; i < this.seen.length; i++) if (this.seen[i]) { any = true; this.seen[i] = 0; vb[i * 24 + 19] = this.ao0[i]; } if (any) { U8.clearUpdateRanges(); U8.needsUpdate = true; } const f = this.floor; if (f) { f.seen.fill(0); f.now.set(f.shut); f.dirty = null; f.tex.needsUpdate = true; } this.F.heal();
  }
}
const CORN = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], BOX = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 6, 2, 3, 7, 6, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5], _uv = new THREE.Vector2();
// what the graphics card needs to know: which part a corner belongs to, and where that part is now
export const MOVE = { pars: 'attribute float pid; uniform highp sampler2D tPc; varying vec3 vLP; varying float vChar; vec3 qr(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); } float mv_;', pos: (nrm = true) => `mv_ = 0.; vLP = position; vChar = 0.; { int i_ = int(pid + .5); if (i_ > 0) { vec4 a_ = texelFetch(tPc, ivec2(0, i_), 0), c_ = texelFetch(tPc, ivec2(2, i_), 0); vChar = a_.w; if (c_.w > .5) { vec4 q_ = texelFetch(tPc, ivec2(1, i_), 0); transformed = a_.xyz + qr(q_, transformed - c_.xyz); mv_ = step(1.5, c_.w); ${nrm ? 'transformedNormal = normalMatrix*qr(q_, objectNormal); vNormal = normalize(transformedNormal);' : ''} } } }` };
