// Everything breakable. Whole props and their fracture pieces share one batched draw call.
// Pieces, balls, blocks and plane wreckage all run through the same small rigid-body step.
import * as THREE from 'three';
import { lit } from './shaders.js?v=41';
import { loadGLB, loadJSON, loadTex } from './world.js?v=41';
import { lightGeometry } from './lod.js?v=41';

const V3 = THREE.Vector3, rnd = (a, b) => a + Math.random() * (b - a), _a = new V3(), _b = new V3(), _c = new V3(), _n = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new V3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0), UP = new V3(0, 1, 0);
const BACK = 80; // seconds until a broken prop is put back
const KNOCK = { ball: 0.72, cone: 0.3, poolball: 0.55, car: 0.25 };

export class Props {
  constructor(world, fx, sound, Q, addDyn) { Object.assign(this, { world, fx, sound, Q, addDyn }); this.bodies = []; this.max = Q === 'high' ? 240 : Q === 'medium' ? 130 : 60; this.t = 0; this.shadows = fx.DN > 300; }
  async load() {
    const S = this.world.S, [glb, J] = await Promise.all([loadGLB('props.glb'), loadJSON('props.json')]); this.info = J.info; const src = {}; glb.scene.updateMatrixWorld(true);
    glb.scene.traverse(o => { if (o.isMesh) src[o.userData.name || o.parent.userData.name || o.name] = o; });
    const conv = o => { const s = o.geometry, n = s.attributes.position.count, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), q = new Float32Array(n * 3), nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld); for (let i = 0; i < n; i++) { _a.fromBufferAttribute(s.attributes.position, i).applyMatrix4(o.matrixWorld).multiplyScalar(S).toArray(p, i * 3); _a.fromBufferAttribute(s.attributes.normal, i).applyMatrix3(nm).normalize().toArray(q, i * 3); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(s.index.array), 1));
      if (s.attributes.color) { const c = new Float32Array(n * 3), r = new Float32Array(n * 4), rm = s.attributes._rm; for (let i = 0; i < n; i++) { c[i * 3] = s.attributes.color.getX(i); c[i * 3 + 1] = s.attributes.color.getY(i); c[i * 3 + 2] = s.attributes.color.getZ(i); r[i * 4] = rm.getX(i); r[i * 4 + 1] = rm.getY(i); r[i * 4 + 2] = rm.getZ(i); r[i * 4 + 3] = rm.getW(i); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('_rm', new THREE.BufferAttribute(r, 4)); }
      if (s.attributes.uv) { const u = new Float32Array(n * 2); for (let i = 0; i < n; i++) { u[i * 2] = s.attributes.uv.getX(i); u[i * 2 + 1] = s.attributes.uv.getY(i); } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); } return g; };
    const list = this.world.props; this.meta = { body: {}, glass: {} }; const bins = { body: [], glass: [] };
    for (const [n, o] of Object.entries(src)) if (!n.includes('@')) bins[J.info[n.split('~')[0]].glass ? 'glass' : 'body'].push([n, conv(o)]);
    const opts = { quality: this.Q, rm: true }, mats = { body: lit(new THREE.MeshStandardMaterial({ vertexColors: true }), opts), glass: lit(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide }), { ...opts, fMap: 'diffuseColor.a = mix(1., .30, vRM.w);' }) };
    this.batch = {}; this.geo = {};
    for (const k of ['body', 'glass']) { let v = 0, i = 0; for (const e of bins[k]) { const g = e[1], f = e[0].includes('~') ? null : lightGeometry(g, 0.25, 0.006, 300); e[2] = f; for (const x of [g, f]) if (x) { v += x.attributes.position.count; i += x.index.count; } } const b = this.batch[k] = new THREE.BatchedMesh(k === 'body' ? list.length + this.max + 120 : 260, v, i, this.addDyn(mats[k])); b.castShadow = true; b.receiveShadow = true; b.sortObjects = k === 'glass'; b.frustumCulled = false; if (k === 'glass') b.renderOrder = 3; this.world.scene.add(b); for (const [n, g, f] of bins[k]) { this.geo[n] = { b, id: b.addGeometry(g), far: f ? b.addGeometry(f) : -1, ...shape(g) }; } }
    // textured props are instanced
    this.inst = {}; for (const n of ['teacup', 'radio', 'car']) { const cnt = list.filter(p => p.k === n).length, parts = []; for (const m of J.info[n].tex) { const t = J.tex[`${n}@${m}`], g = conv(src[`${n}@${m}`]), [c, mr, nn] = await Promise.all([t.c && loadTex('tex/' + t.c, { flip: false }), t.mr && loadTex('tex/' + t.mr, { flip: false, srgb: false }), t.n && this.Q !== 'low' && loadTex('tex/' + t.n, { flip: false, srgb: false })]); const mat = lit(new THREE.MeshStandardMaterial({ map: c || null, roughnessMap: mr || null, metalnessMap: mr || null, normalMap: nn || null, color: new THREE.Color().setRGB(...t.f), roughness: t.r, metalness: t.m }), { quality: this.Q }); this.addDyn(mat); const im = new THREE.InstancedMesh(lightGeometry(g, 0.45, 0.0025) || g, mat, cnt + 1); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.world.scene.add(im); parts.push(im); if (parts.length === 1) this.geo[n] = { ...shape(g) }; } this.inst[n] = { parts, i: 0 }; }
    this.items = list.map((p, i) => {
      const I = J.info[p.k], s = p.s, pos = this.world.V(p.p), q = new THREE.Quaternion().setFromAxisAngle(UP, p.r), it = { i, k: p.k, I, s, pos, q, hp: I.hp, dead: 0, r: I.r * s * S, y0: pos.y + I.y0 * s * S, y1: pos.y + I.y1 * s * S, m: new THREE.Matrix4().compose(pos, q, _s.setScalar(s)) };
      if (this.inst[p.k]) it.ii = this.inst[p.k].i++; else { const g = this.geo[p.k]; it.g = g; it.id = g.b.addInstance(g.id); if (p.k === 'poolball') { it.col = new THREE.Color().setRGB(...(J.ball[Math.round(p.r)] || [1, 1, 1])).multiplyScalar(1.15); if (i === list.findLastIndex(q2 => q2.k === 'poolball')) it.col.set('#ffffff'); g.b.setColorAt(it.id, it.col); } }
      it.c = new V3(pos.x, (it.y0 + it.y1) / 2, pos.z); it.hh = (it.y1 - it.y0) / 2; it.room = this.world.roomAt(it.c); this.show(it, true); return it;
    });
    this.radios = this.items.filter(i => i.k === 'radio');
  }
  // skip things in rooms you can't see into, and use the lighter shapes for things far away
  cull(eye) {
    for (const r of this.world.roomList) if (r.visible !== r.propsOn) { r.propsOn = r.visible; for (const it of this.items) if (it.room === r && it.g && it.on) it.g.b.setVisibleAt(it.id, r.visible); }
    for (const it of this.items) if (it.g && it.g.far >= 0 && it.room.visible) { const d = it.c.distanceTo(eye) / (it.r + 0.05), far = d > (it.lo ? 9 : 10.5); if (far !== it.lo) { it.lo = far; it.g.b.setGeometryIdAt(it.id, far ? it.g.far : it.g.id); } }
    for (const n in this.inst) { const v = this.items.some(i => i.k === n && i.room.visible) || this.bodies.some(b => b.inst === this.inst[n]); for (const p of this.inst[n].parts) p.visible = v; }
  }
  place(it, m) { if (it.ii !== undefined) for (const p of this.inst[it.k].parts) { p.setMatrixAt(it.ii, m); p.instanceMatrix.needsUpdate = true; } else it.g.b.setMatrixAt(it.id, m); }
  show(it, on) {
    it.on = on; this.place(it, on ? it.m : ZERO); if (it.g) it.g.b.setVisibleAt(it.id, on && it.room?.visible !== false);
    if (!this.shadows || it.k.startsWith('balloon')) return; if (on) it.sh ??= this.fx.pin(this.fx.decal(10, it.pos, UP, it.r * 1.75, 0)); else { this.fx.unpin(it.sh); it.sh = undefined; }
  }
  // first prop crossed by a segment
  hit(a, b, r = 0) {
    let best = null, bt = 2; _a.subVectors(b, a);
    for (const it of this.items) { if (it.dead) continue; const c = it.c, R = it.r + r, H = it.hh + r; if (Math.abs(c.x - a.x) > R + 0.5 || Math.abs(c.z - a.z) > R + 0.5 || Math.abs(c.y - a.y) > H + 0.5) continue; let t0 = 0, t1 = 1; for (const [o, d, m, h] of [[a.x, _a.x, c.x, R], [a.y, _a.y, c.y, H], [a.z, _a.z, c.z, R]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(o - m) > h) { t0 = 2; break; } continue; } let u = (m - h - o) / d, v = (m + h - o) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); } if (t0 <= t1 && t0 < bt) { bt = t0; best = it; } }
    return best ? { it: best, t: bt } : null;
  }
  // returns true when the prop gave way
  damage(it, dir, dmg = 1) { it.hp -= dmg; if (it.hp <= 0) { this.smash(it, dir, 1); return true; } this.sound.impact(it.I.mat, it.c, 0.8); return false; }
  smash(it, dir, power = 1, quiet = false) {
    if (it.dead) return; it.dead = this.t + BACK; this.show(it, false); const mat = it.I.mat, d = _n.copy(dir); if (d.lengthSq() < 1e-6) d.set(rnd(-1, 1), 0.3, rnd(-1, 1)); d.normalize(); if (!quiet) this.sound.smash(mat, it.c, it.r); const fx = this.fx;
    if (it.k in KNOCK) { const bd = this.addBody(it.k, it, d, power, KNOCK[it.k]); if (bd && it.col) bd.g?.b.setColorAt(bd.id, it.col); return; }
    if (it.k.startsWith('balloon')) { const c = { red: '#c5342a', yellow: '#e9b52c', blue: '#2a67aa', green: '#368a53' }[it.k.slice(8)]; for (let i = 0; i < 16; i++) fx.part(3, it.c, _a.set(rnd(-1, 1), rnd(-0.6, 1), rnd(-1, 1)).multiplyScalar(rnd(0.6, 2)), rnd(0.006, 0.012), rnd(0.4, 1), { col: c, k: 0.9, g: 3, drag: 3 }); for (let i = 0; i < 22; i++) fx.part(2, it.c, _a.set(rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)).multiplyScalar(rnd(0.3, 1.4)), 0.009, rnd(1, 2), { col: ['#ff5a4a', '#ffd84a', '#4ab0ff', '#6ae07a', '#ff8ad0'][i % 5], k: 1.6, g: 1.2, drag: 2.5 }); return; }
    if (it.k.startsWith('blocks')) { const n = it.k === 'blocks' ? 8 : 4, s = it.k === 'blocks' ? 1 : 0.66, cs = ['#c5342a', '#2a67aa', '#e9b52c', '#368a53', '#ffffff']; for (let i = 0; i < n; i++) { const b = this.addBody('cube', { pos: _b.set(it.pos.x + rnd(-0.1, 0.1) * s, it.pos.y + 0.02 + 0.1 * i * s * 1.2, it.pos.z + rnd(-0.08, 0.08) * s), q: _q.setFromAxisAngle(UP, rnd(0, 6)), s: it.s * s }, d, power * 0.8, 0.35); b?.g.b.setColorAt(b.id, _col.set(cs[i % 5])); } return; }
    const key = it.I.n ? it.k : it.I.frag, I = this.info[key], sc = it.I.n ? it.s : it.s * it.I.r / I.r; for (let i = 0; i < I.n; i++) this.addPiece(`${key}~${i}`, it, sc, d, power, mat);
    const c = { ceramic: '#ece6da', glass: '#e6f0f2', metal: '#8f8f8f', wood: '#a88b66', paper: '#ece4d2', wax: '#f3ead2' }[mat] || '#ddd'; for (let i = 0; i < 5 * fx.k; i++) fx.part(0, it.c, _a.set(rnd(-0.3, 0.3), rnd(0, 0.3), rnd(-0.3, 0.3)), rnd(0.02, 0.04), rnd(0.6, 1.3), { grow: 3, col: c, a: 0.32, drag: 3 });
    for (let i = 0; i < 16 * fx.k; i++) fx.part(3, it.c, _a.set(rnd(-1, 1), rnd(-0.2, 1.2), rnd(-1, 1)).multiplyScalar(rnd(0.4, 1.5)).addScaledVector(d, power * 0.8), rnd(0.002, 0.005), rnd(0.4, 1), { col: c, k: mat === 'glass' ? 2.4 : 0.5, g: 6, drag: 0.5, bounce: 0.3 });
    if (mat === 'metal') { fx.sparks(it.c, 16, null, 1.1); if (it.k === 'radio' || it.k === 'robot') { fx.light(it.c, '#8ac8ff', 1.6, 7, 4); fx.sparks(it.c, 14, null, 1.4); } }
    if (it.k === 'book' ) for (let i = 0; i < 9; i++) fx.part(0, it.c, _a.set(rnd(-0.4, 0.4), rnd(0.3, 0.9), rnd(-0.4, 0.4)), 0.02, 1.8, { col: '#f4ecda', a: 0.5, grow: 0.6, drag: 2.5, g: 0.5 });
    if (['mug', 'teacup', 'teapot', 'bottle', 'glass'].includes(it.k) && this.shadows) { const h = this.world.hit(_a.copy(it.pos).setY(it.pos.y + 0.03), _b.copy(it.pos).setY(it.pos.y - 3)); if (h) fx.decal(11, h.point, h.normal, rnd(0.10, 0.17)); }
  }
  addPiece(key, it, s, d, power, mat) { const g = this.geo[key]; if (!g) return; const S = 1, pos = _b.copy(g.c).multiplyScalar(s * S).applyQuaternion(it.q).add(it.pos), v = _c.subVectors(pos, it.c || pos).multiplyScalar(8).add(_a.set(rnd(-0.6, 0.6), rnd(0.2, 1.2), rnd(-0.6, 0.6))).addScaledVector(d, power * rnd(0.4, 1.4)); this.push({ g, id: g.b.addInstance(g.id), pos: pos.clone(), q: it.q.clone(), vel: v.clone(), ang: new V3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)), s, r: g.r * s, thin: g.thin, ax: g.ax, off: g.c, rest: mat === 'glass' ? 0.22 : 0.32, life: rnd(11, 17), mat }); }
  addBody(key, it, d, power, rest) { const g = this.geo[key]; const b = { pos: it.pos.clone().addScaledVector(UP, g.c.y * it.s), q: it.q.clone(), vel: new V3().copy(d).multiplyScalar(power * rnd(0.8, 1.5)).add(_a.set(rnd(-0.2, 0.2), rnd(0.3, 0.9) * power, rnd(-0.2, 0.2))), ang: new V3(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)), s: it.s, r: g.r * it.s, thin: g.thin, ax: g.ax, off: g.c, rest, life: BACK - 2, mat: this.info[key].mat, ball: key.includes('ball'), g }; if (g.b) b.id = g.b.addInstance(g.id); else { b.inst = this.inst[key]; b.ii = b.inst.parts[0].count - 1; b.g = null; } this.push(b); return b; }
  // free-standing object (plane wreckage)
  addObject(obj, o) { const b = { obj, pos: obj.position, q: obj.quaternion, s: 1, off: new V3(), rest: 0.25, life: 6, mat: 'metal', r: 0.03, thin: 0.01, ang: new V3(rnd(-7, 7), rnd(-7, 7), rnd(-7, 7)), ...o }; this.push(b); return b; }
  push(b) { if (this.bodies.length >= this.max) this.drop(this.bodies.findIndex(x => !x.obj) < 0 ? 0 : this.bodies.findIndex(x => !x.obj)); this.bodies.push(b); this.write(b, 1); }
  drop(i) { const b = this.bodies[i]; if (!b) return; if (b.obj) b.obj.removeFromParent(); else if (b.g) b.g.b.deleteInstance(b.id); else for (const p of b.inst.parts) { p.setMatrixAt(b.ii, ZERO); p.instanceMatrix.needsUpdate = true; } b.onEnd?.(); this.bodies.splice(i, 1); }
  write(b, k) { if (b.obj) { b.obj.scale.setScalar(k * (b.os || 1)); return; } _m.compose(b.pos, b.q, _s.setScalar(b.s * k)); _m.multiply(_m2.makeTranslation(-b.off.x, -b.off.y, -b.off.z)); if (b.g) b.g.b.setMatrixAt(b.id, _m); else for (const p of b.inst.parts) { p.setMatrixAt(b.ii, _m); p.instanceMatrix.needsUpdate = true; } }
  // a new round: everything back on its shelf
  restore() { for (const it of this.items) if (it.dead) it.dead = this.t; for (const b of this.bodies) if (!b.obj) b.life = Math.min(b.life, 0.7); }
  // shove everything loose, and break what stands within reach. Returns what broke.
  blast(pos, R, power, breakThings) {
    for (const b of this.bodies) { _a.subVectors(b.pos, pos); const d = _a.length(); if (d < R * 1.6) { b.sleep = false; b.still = 0; b.vel.addScaledVector(_a.divideScalar(Math.max(d, 0.05)), power * 2.4 * (1 - d / (R * 1.6))); b.vel.y += power * 0.8; b.ang.set(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)); } }
    const out = []; if (breakThings) for (const it of this.items) if (!it.dead && it.c.distanceTo(pos) < R + it.r) { const dir = new V3().subVectors(it.c, pos); out.push([it, dir]); this.smash(it, dir, power * 1.4, out.length > 6); } return out;
  }
  update(dt) {
    this.t += dt; for (const it of this.items) if (it.dead && this.t > it.dead) { it.dead = 0; it.hp = it.I.hp; it.grow = 0.01; this.show(it, true); }
    for (const it of this.items) if (it.grow) { it.grow = Math.min(1, it.grow + dt * 2.5); const e = 1 - Math.pow(1 - it.grow, 3); this.place(it, _m.compose(it.pos, it.q, _s.setScalar(it.s * e))); if (it.grow >= 1) { it.grow = 0; this.place(it, it.m); } }
    const W = this.world; let clinks = 0;
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i]; b.life -= dt; if (b.life <= 0) { this.drop(i); continue; }
      if (b.life < 0.8) { this.write(b, Math.max(0.001, b.life / 0.8)); if (b.sleep) continue; } if (b.sleep) continue;
      b.vel.y -= (b.g0 ?? 9.0) * dt; b.vel.multiplyScalar(1 - (b.ball ? 0.12 : 0.35) * dt); const v = b.vel.length(); if (v > 9) b.vel.multiplyScalar(9 / v); _b.copy(b.pos).addScaledVector(b.vel, dt); _a.copy(b.vel).normalize();
      const h = W.hit(b.pos, _c.copy(_b).addScaledVector(_a, b.r));
      if (h) {
        const vn = b.vel.dot(h.normal); b.pos.copy(h.point).addScaledVector(h.normal, b.r * 1.01); if (vn < 0) { b.vel.addScaledVector(h.normal, -(1 + b.rest) * vn); const f = b.ball ? 0.985 : 0.62; _a.copy(h.normal).multiplyScalar(b.vel.dot(h.normal)); b.vel.sub(_a).multiplyScalar(f).add(_a); b.ang.crossVectors(h.normal, b.vel).divideScalar(Math.max(b.r, 0.02)); if (!b.ball) b.ang.multiplyScalar(0.55); if (b.ang.length() > 25) b.ang.setLength(25);
          if (vn < -0.5 && clinks++ < 3) this.sound.clink(b.mat, b.pos, Math.min(1, -vn / 3)); b.onHit?.(h, vn); if (this.bodies[i] !== b) continue; }
        if (h.normal.y > 0.5 && b.vel.length() < (b.ball ? 0.06 : 0.3)) { b.still = (b.still || 0) + 1; if (b.still > 3) { b.sleep = true; if (!b.ball && b.ax) { _n.copy(b.ax).applyQuaternion(b.q); const sg = _n.dot(h.normal) < 0 ? -1 : 1; b.q.premultiply(_q.setFromUnitVectors(_n.multiplyScalar(sg), h.normal)); b.pos.copy(h.point).addScaledVector(h.normal, b.thin * b.s + 0.001); } this.write(b, 1); continue; } }
      } else b.pos.copy(_b);
      if (b.pos.y < -1) { b.life = 0; continue; }
      const w = b.ang.length(); if (w > 1e-3) b.q.premultiply(_q.setFromAxisAngle(_a.copy(b.ang).divideScalar(w), w * dt)); b.step?.(dt, b); if (b.life >= 0.8) this.write(b, 1);
    }
  }
}
const _m2 = new THREE.Matrix4(), _col = new THREE.Color();
// size, centre and thinnest axis of a piece, so it can lie flat when it lands
function shape(g) {
  const p = g.attributes.position, n = p.count, c = new V3(); g.computeBoundingBox(); g.boundingBox.getCenter(c); const m = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) { const x = p.getX(i) - c.x, y = p.getY(i) - c.y, z = p.getZ(i) - c.z; m[0] += x * x; m[1] += y * y; m[2] += z * z; m[3] += x * y; m[4] += x * z; m[5] += y * z; }
  const tr = (m[0] + m[1] + m[2]) || 1e-9; let v = new V3(0.57, 0.6, 0.55); for (let k = 0; k < 40; k++) { const x = v.x, y = v.y, z = v.z; v.set((tr - m[0]) * x - m[3] * y - m[4] * z, -m[3] * x + (tr - m[1]) * y - m[5] * z, -m[4] * x - m[5] * y + (tr - m[2]) * z).normalize(); }
  let thin = 0, r = 0; for (let i = 0; i < n; i++) { const x = p.getX(i) - c.x, y = p.getY(i) - c.y, z = p.getZ(i) - c.z; thin = Math.max(thin, Math.abs(x * v.x + y * v.y + z * v.z)); r += Math.hypot(x, y, z); }
  return { c, ax: v, thin, r: Math.max(0.006, r / n * 0.62) };
}
