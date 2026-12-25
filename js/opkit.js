// What Operation Marmalade adds to the house: the tin truck and how it drives, her basket, the headquarters in the mouse hole, her toys, and
// the sheet of cardboard that closes the playroom door until something heavy drives into it. The shapes come from tools/op_build.js.
import * as THREE from 'three';
import { MeshBVH } from './../lib/three-mesh-bvh.module.js';
import { lit } from './shaders.js?v=40';
import { RaidKit } from './raidkit.js?v=40';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, rnd = (a, b) => a + Math.random() * (b - a), UP = new V3(0, 1, 0), _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _q = new Q4(), _q2 = new Q4(), _m = new THREE.Matrix4();
export const turn = d => d - Math.round(d / (Math.PI * 2)) * Math.PI * 2;
// everything here is in metres until it is multiplied by S
export const HQ = { x: 0.60, z: 7.85, door: 7.9795, r: 0.42 };
export const SEATS = [[-0.0148, 0.0215, -0.0065], [0.0148, 0.0215, -0.0065], [-0.0205, 0.0287, 0.0330], [0.0205, 0.0287, 0.0330], [-0.0205, 0.0287, 0.0760], [0.0205, 0.0287, 0.0760]]; // the driver, his mate, and four in the back
export const GATES = [{ x: -6.15, z: 8.232 }, { x: -1.75, z: 8.232 }]; // the cardboard in the two doors to the hall. Only the first gives way
export const TOPV = 1.22, BOOST = 1.78; // metres a second, and with the spring let go
const GW = 0.70, WHEELS = [[-1, -0.066], [1, -0.066], [-1, 0.064], [1, 0.064]];

export class OpKit extends RaidKit {
  static async load(G) { return new OpKit(G, ...await RaidKit.fetch('op'), []); }
  // something that shines by itself
  lamp(k, col, on = 1) { const m = this.mesh(k, this.G.addDyn(lit(new THREE.MeshStandardMaterial({ color: '#4a4030', emissive: col, emissiveIntensity: on, roughness: 0.3 }), { quality: this.G.Q }))); m.castShadow = false; return m; }
}

// ---------- the truck ----------
export class Truck {
  constructor(kit) {
    const S = this.S = kit.S, G = this.G = kit.G; this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); G.scene.add(this.root); this.P = {}; for (const k of ['truck', 'swheel']) { const m = this.P[k] = kit.mesh(k); this.body.add(m); }
    this.lens = kit.lamp('lens', '#ffd9a0', 0); this.body.add(this.lens); this.wheels = WHEELS.map(([x, z]) => { const hub = new THREE.Group(), m = kit.mesh('wheel'); m.position.set(0, 0, 0); if (x < 0) m.rotation.y = Math.PI; const spin = new THREE.Group(); spin.add(m); hub.add(spin); hub.position.set(x * 0.0372 * S, 0.0165 * S, z * S); hub.userData.spin = spin; this.root.add(hub); return hub; });
    this.key = new THREE.Group(); const k = kit.mesh('key'); k.position.set(0, 0, 0); this.key.add(k); this.key.position.set(0.010 * S, 0.0330 * S, 0.1078 * S); this.body.add(this.key); this.beam = new THREE.Mesh(new THREE.PlaneGeometry(0.40 * S, 0.60 * S).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: Truck.cone(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.beam.position.set(0, 0.0016 * S, -0.36 * S); this.beam.renderOrder = 3; this.root.add(this.beam);
    this.pos = new V3(); this.vel = new V3(); this.prey = { id: 'truck', pos: new V3(), vel: this.vel, alive: true, army: 1, truck: 1, hitR: 0.10, inv: 0 }; this.reset(0, 0, 0, true);
  }
  // what the two headlamps throw on the floor
  static cone() { const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'); for (const s of [-1, 1]) { const g = x.createRadialGradient(64 + s * 16, 176, 4, 64 + s * 24, 112, 92); g.addColorStop(0, 'rgba(255,222,160,.62)'); g.addColorStop(0.45, 'rgba(255,206,130,.24)'); g.addColorStop(1, 'rgba(255,190,110,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 256); } const m = x.createLinearGradient(0, 0, 0, 256); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.45, 'rgba(0,0,0,.75)'); m.addColorStop(0.80, 'rgba(0,0,0,.9)'); m.addColorStop(1, 'rgba(0,0,0,0)'); x.globalCompositeOperation = 'destination-in'; x.fillStyle = m; x.fillRect(0, 0, 128, 256); const w = x.createLinearGradient(0, 0, 128, 0); w.addColorStop(0, 'rgba(0,0,0,0)'); w.addColorStop(0.30, 'rgba(0,0,0,1)'); w.addColorStop(0.70, 'rgba(0,0,0,1)'); w.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = w; x.fillRect(0, 0, 128, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  reset(x, z, yaw, whole) { this.going = !!whole; this.fast = 0; this.pos.set(x * this.S, 0, z * this.S); this.yaw = yaw; this.v = 0; this.steer = 0; this.vel.set(0, 0, 0); this.pitch = this.roll = this.sway = this.nod = 0; this.seat = [-1, -1, -1, -1, -1, -1]; this.wound = whole ? 1 : 0; this.has = { key: whole, wheel: whole, swheel: whole }; this.hits = 0; this.net = null; this.turned = 0; this.keyA = 0; this.shut = 0; this.t = 0; this.place(0); }
  get ready() { return this.has.key && this.has.wheel && this.has.swheel; }
  // wound: how much is left in the spring. It has to be wound right up once; after that it goes until the spring has run down
  get runs() { return this.ready && this.going; }
  // a point of the truck, in the world
  at(x, y, z, o) { return o.set(x, y, z).multiplyScalar(this.S).applyQuaternion(this.root.quaternion).add(this.root.position); }
  seatAt(i, o) { const s = SEATS[i]; return this.at(s[0], s[1], s[2], o); }
  gap(p) { this.local(p, _d); return Math.hypot(Math.max(0, Math.abs(_d.x) - 0.045 * this.S), Math.max(0, Math.abs(_d.z) - 0.108 * this.S)); }
  local(p, o) { const x = p.x - this.pos.x, z = p.z - this.pos.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw); return o.set(x * c - z * s, p.y - this.pos.y, x * s + z * c); }
  // drive it: throttle -1..1, wheel -1 (left)..1. F: what there is to bump into. on: what to tell the rest of the game
  sim(dt, thr, str, F, on = {}, boost = false) {
    const S = this.S; this.fast += ((boost && thr > 0 ? 1 : 0) - this.fast) * Math.min(1, dt * (boost ? 5 : 1.8)); const max = lerp(TOPV, BOOST, this.fast) * S; let a = 0; if (thr > 0.05) a = this.v < 0 ? 4.6 : (1.95 + 1.9 * this.fast) * thr * (1 - this.v / max * 0.86); else if (thr < -0.05) a = this.v > 0.02 ? -4.6 : 1.4 * thr * (1 + this.v / (max * 0.42)); else a = -Math.sign(this.v) * Math.min(1.15, Math.abs(this.v) / Math.max(dt, 1e-3)); this.v = clamp(this.v + a * S * 0.62 * dt, -max * 0.42, max); if (Math.abs(this.v) < 0.004 && Math.abs(thr) < 0.05) this.v = 0;
    this.steer += (str - this.steer) * Math.min(1, dt * 9); const rate = clamp(this.v / (0.13 * S) * Math.tan(this.steer * 0.52), -2.75, 2.75) * (1 - 0.12 * Math.abs(this.v) / max); this.yaw -= rate * dt; const n = Math.max(1, Math.ceil(Math.abs(this.v) * dt / (0.02 * S)));
    for (let i = 0; i < n; i++) this.nudge(dt / n, F, on); this.vel.set(-Math.sin(this.yaw) * this.v, 0, -Math.cos(this.yaw) * this.v); this.sway += (clamp(rate * this.v * 0.036, -0.13, 0.13) - this.sway) * Math.min(1, dt * 7); this.nod += (clamp(a * 0.012, -0.05, 0.05) - this.nod) * Math.min(1, dt * 7);
  }
  // one short step, with a round bumper at either end
  nudge(dt, F, on) {
    const S = this.S, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), d = this.v * dt, A = _a.set(this.pos.x + fx * (0.066 * S + d), this.pos.y + 0.0125 * S, this.pos.z + fz * (0.066 * S + d)), B = _b.set(this.pos.x - fx * (0.060 * S - d), this.pos.y + 0.0125 * S, this.pos.z - fz * (0.060 * S - d));
    for (let i = 0; i < GATES.length; i++) { const g = GATES[i], ax = A.x / S, az = A.z / S; if (on.gate?.(i) && Math.abs(ax - g.x) < GW - 0.03 && Math.abs(az - g.z) < 0.075 && Math.abs(fz) > 0.35) on.smash?.(i, this.v); }
    let bump = 0; for (const [p, s] of [[A, 1], [B, -1]]) { F.capsule(p, 0.042 * S, 0.095 * S, _c); const back = (_c.x * fx + _c.z * fz) * s; if (Math.hypot(_c.x, _c.z) > 1e-4) bump = Math.max(bump, -back * Math.sign(this.v || 1) * s / Math.max(1e-4, Math.abs(d))); }
    const nx = A.x - B.x, nz = A.z - B.z; this.yaw += turn(Math.atan2(-nx, -nz) - this.yaw); this.pos.x = (A.x + B.x) / 2 - fx * 0.003 * S; this.pos.z = (A.z + B.z) / 2 - fz * 0.003 * S; if (bump > 0.35) { const was = Math.abs(this.v); this.v *= bump > 0.8 ? -0.18 : 0.72; if (was > 0.35 * S && bump > 0.8) on.bump?.(was); }
    // the ground under both axles
    const h = z => { const p = _d.set(this.pos.x + fx * z * S, this.pos.y + 0.045 * S, this.pos.z + fz * z * S), q = F.hit(p, _e.copy(p).setY(this.pos.y - 0.05 * S)); return q && q.normal.y > 0.5 ? Math.max(0, q.point.y) : Math.max(0, this.pos.y - 1.5 * dt); }, f = h(0.066), b = h(-0.064); const k = 1 - Math.exp(-dt * 24); this.pos.y += ((f + b) / 2 - this.pos.y) * k; this.pitch += (Math.atan2(f - b, 0.13 * S) - this.pitch) * k;
  }
  // somebody else is driving: glide to where he says he is
  follow(dt) { const n = this.net; if (!n) return; const k = 1 - Math.exp(-dt * 14); n.x += this.vel.x * dt; n.z += this.vel.z * dt; const far = Math.hypot(n.x - this.pos.x, n.z - this.pos.z) > 1.2; this.pos.x = far ? n.x : lerp(this.pos.x, n.x, k); this.pos.y = lerp(this.pos.y, n.y, k); this.pos.z = far ? n.z : lerp(this.pos.z, n.z, k); const was = this.yaw; this.yaw += turn(n.yaw - this.yaw) * (far ? 1 : k); this.v = n.v; this.steer += (n.steer - this.steer) * k; this.pitch += (n.pitch - this.pitch) * k; this.vel.set(-Math.sin(this.yaw) * this.v, 0, -Math.cos(this.yaw) * this.v); this.sway += (clamp(-turn(this.yaw - was) / Math.max(dt, 1e-3) * this.v * 0.030, -0.10, 0.10) - this.sway) * Math.min(1, dt * 7); }
  hear(a) { if (!this.net) this.net = {}; const n = this.net; [n.x, n.y, n.z, n.yaw, n.v, n.steer, n.pitch] = a; }
  pack() { const r = v => Math.round(v * 1e4) / 1e4; return [r(this.pos.x), r(this.pos.y), r(this.pos.z), r(turn(this.yaw)), r(this.v), r(this.steer), r(this.pitch)]; }
  // put the pieces where they belong this frame
  place(dt) {
    const S = this.S, on = this.runs, busy = this.runs && this.seat[0] >= 0; this.t += dt; const lame = this.has.wheel ? 0 : 1, sh = busy ? Math.sin(this.t * 58) * 0.0016 + Math.sin(this.t * 41) * 0.0012 : 0; this.root.position.copy(this.pos); this.root.quaternion.setFromAxisAngle(UP, this.yaw).multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), this.pitch + lame * -0.035)).multiply(_q2.setFromAxisAngle(_a.set(0, 0, 1), lame * -0.075));
    this.body.rotation.set(this.nod + sh, 0, this.sway + sh * 1.4 + (this.wob || 0) * Math.sin(this.t * 22)); this.wob = Math.max(0, (this.wob || 0) - dt * 0.35); this.body.position.y = busy ? Math.abs(Math.sin(this.t * 29)) * 0.0005 * S : 0; this.turned += this.v * dt / (0.0165 * S); this.wheels.forEach((w, i) => { w.visible = i !== 1 || this.has.wheel; w.rotation.y = i < 2 ? -this.steer * 0.52 : 0; w.userData.spin.rotation.x = -this.turned; }); this.P.swheel.visible = this.has.swheel; this.key.visible = this.has.key; this.keyA += dt * (on && busy ? -(1.2 + Math.abs(this.v) * 3 + this.fast * 14) : 0); this.beam.visible = on; this.beam.material.opacity = 0.62 + 0.06 * Math.sin(this.t * 31) * (busy ? 1 : 0); this.key.rotation.z = this.keyA; this.lens.material.emissiveIntensity += ((on ? 2.6 : 0) - this.lens.material.emissiveIntensity) * Math.min(1, dt * 5);
    this.prey.pos.copy(this.pos).setY(this.pos.y + 0.05 * S); this.root.updateMatrixWorld(true);
  }
  show(on) { this.root.visible = on; }
}

// ---------- her basket ----------
export class Basket {
  constructor(kit) { this.S = kit.S; this.root = new THREE.Group(); this.root.add(kit.mesh('basket'), kit.mesh('cushion')); kit.G.scene.add(this.root); this.c = new V3(); }
  put(x, z, ry) { this.x = x; this.z = z; this.ry = ry; this.root.position.set(x * this.S, 0, z * this.S); this.root.rotation.y = ry; this.c.copy(this.root.position); this.root.updateMatrixWorld(true); }
  // a place inside: the prisoners sit along the back, where she leaves them room
  slot(i, o) { const a = -Math.PI / 2 + [0, 0.62, -0.62, 1.22, -1.22, 1.80, -1.80, 0.31][i % 8]; return this.at(Math.cos(a) * 0.196, 0.0345, Math.sin(a) * 0.152, o); }
  at(x, y, z, o) { return o.set(x, y, z).multiplyScalar(this.S).applyAxisAngle(UP, this.ry).add(this.c); }
  // how far outside its rim a point is (0 inside)
  gap(p) { _a.copy(p).sub(this.c).applyAxisAngle(UP, -this.ry).divideScalar(this.S); const l = Math.hypot(_a.x, _a.z) || 1e-6, a = Math.atan2(_a.z / 0.225, _a.x / 0.278); return Math.max(0, l - Math.hypot(Math.cos(a) * 0.278, Math.sin(a) * 0.225)); }
  // what one bumps into: a ring with a low front, and the bottom
  solid() { const P = [], n = 34, S = this.S, v = (a, r, y) => { const p = this.at(Math.cos(a) * 0.272 * r, y, Math.sin(a) * 0.222 * r, new V3()); return [p.x, p.y, p.z]; }, top = a => { const d = Math.abs(turn(a - Math.PI / 2)), k = clamp((d - 0.42) / 0.55, 0, 1); return lerp(0.034, 0.108, k * k * (3 - 2 * k)); }; void S; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, ha = top(a), hb = top(b); for (const [r0, r1] of [[0.965, 1.025]]) { const A0 = v(a, r0, 0), A1 = v(a, r0, ha), B0 = v(b, r0, 0), B1 = v(b, r0, hb), C0 = v(a, r1, 0), C1 = v(a, r1, ha), D0 = v(b, r1, 0), D1 = v(b, r1, hb); P.push(...A0, ...B0, ...B1, ...A0, ...B1, ...A1, ...C0, ...C1, ...D1, ...C0, ...D1, ...D0, ...A1, ...B1, ...D1, ...A1, ...D1, ...C1); } const o = this.at(0, 0.034, 0, new V3()), p = v(a, 0.965, 0.034), q = v(b, 0.965, 0.034); P.push(o.x, o.y, o.z, ...q, ...p); } return P; }
}

// ---------- what gets in a soldier's way outside the playroom ----------
// The house itself, up to knee height, and whatever a mission has put down. Behaves like one tree of triangles, as field.js expects.
export class House {
  constructor(W, extra) {
    if (!House.base || House.of !== W) { const S = W.S, cp = W.collision, box = [-8.4, 0.75, 7.9, 14.0].map(v => v * S), top = 0.72 * S, L = []; for (let i = 0; i < cp.length; i += 9) { if (Math.min(cp[i + 1], cp[i + 4], cp[i + 7]) > top) continue; const x0 = Math.min(cp[i], cp[i + 3], cp[i + 6]), x1 = Math.max(cp[i], cp[i + 3], cp[i + 6]), z0 = Math.min(cp[i + 2], cp[i + 5], cp[i + 8]), z1 = Math.max(cp[i + 2], cp[i + 5], cp[i + 8]); if (x1 > box[0] && x0 < box[1] && z1 > box[2] && z0 < box[3]) continue; /* field.js has those */ if (x0 > 10.7 * S || z0 > 14.0 * S) continue; for (let k = 0; k < 9; k++) L.push(cp[i + k]); } House.base = House.tree(L); House.of = W; }
    this.T = [House.base]; this.set(extra || []);
  }
  static tree(L) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(L), 3)); return new MeshBVH(g, { maxLeafTris: 8 }); }
  set(L) { this.T.length = 1; if (L.length) this.T.push(House.tree(L)); }
  get bvh() { return this; }
  of() { return null; }
  raycastFirst(r, s, a, b) { let h = null; for (const t of this.T) { const q = t.raycastFirst(r, s, a, h ? h.distance : b); if (q) h = q; } return h; }
  shapecast(o) { let k = false; for (const t of this.T) k = t.shapecast(o) || k; return k; }
  intersectsSphere(s) { return this.T.some(t => t.intersectsSphere(s)); }
}

// ---------- the cardboard in the doorway ----------
// It is part of the toy town, so its triangles are lifted out of there and stood up again as a thing of their own that can fall over.
export class Gate {
  constructor(F, i) {
    const S = this.S = F.S, g = GATES[i], P = F.tiles[0].geometry.attributes.position, x0 = (g.x - GW) * S, x1 = (g.x + GW) * S, z0 = (g.z - 0.028) * S, z1 = (g.z + 0.028) * S, y1 = 0.33 * S, inside = (p, k) => { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); return x > x0 && x < x1 && y < y1 && z > z0 && z < z1; }, mine = []; this.F = F; this.i = i; this.g = g; this.cut = [];
    for (const m of F.tiles) { const L = m.userData.lod, got = [], out = L.map((a, n) => { const I = a.array, keep = []; for (let k = 0; k < I.length; k += 3) if (inside(P, I[k]) && inside(P, I[k + 1]) && inside(P, I[k + 2])) { if (!n) got.push(I[k], I[k + 1], I[k + 2]); } else keep.push(I[k], I[k + 1], I[k + 2]); return keep.length === I.length ? a : new THREE.BufferAttribute(Uint32Array.from(keep), 1); }); if (got.length) { mine.push(...got); this.cut.push([m, L, out]); } }
    const q = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(F.tiles[0].geometry.attributes)) q.setAttribute(k, a); q.setIndex(mine); const bb = new THREE.Box3(); for (const k of mine) bb.expandByPoint(_a.fromBufferAttribute(P, k)); q.boundingBox = bb; q.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); q.boundingSphere.radius += 1; this.mesh = new THREE.Mesh(q, F.mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; F.G.scene.add(this.mesh); this.n = mine.length / 3; this.foot = new V3(g.x * S, 0, (g.z - 0.004) * S);
    // the same for what one bumps into
    const B = F.bvh.geometry.attributes.position; this.B = []; for (let k = 0; k < B.count; k += 3) if (inside(B, k) && inside(B, k + 1) && inside(B, k + 2)) this.B.push(k); this.was = this.B.map(k => B.array.slice(k * 3, k * 3 + 9)); this.a = 0; this.w = 0; this.down = false; this.on = false;
  }
  // take charge of it (while the mission runs), or give it back
  own(on) { if (this.on === on) return; this.on = on; for (const [m, L, out] of this.cut) m.userData.lod = on ? out : L; this.mesh.visible = on; this.stand(); }
  solid(on) { if (this.open === !on) return; this.open = !on; const p = this.F.bvh.geometry.attributes.position; this.B.forEach((k, n) => { for (let j = 0; j < 9; j++) p.array[k * 3 + j] = on ? this.was[n][j] : -90; }); this.F.bvh.refit(); }
  stand() { this.a = this.w = 0; this.down = false; this.solid(true); this.pose(); }
  fall(v = 1) { if (this.down) return; this.down = true; this.w = 2.2 + v * 1.6; this.solid(false); }
  step(dt) { if (!this.down || this.a >= 1.55 && this.w === 0) return false; this.w += Math.sin(this.a + 0.08) * 26 * dt; this.a += this.w * dt; let hit = false; if (this.a > 1.545) { this.a = 1.545; hit = this.w > 1.2; this.w = this.w > 1.2 ? -this.w * 0.24 : 0; if (!this.w) this.a = 1.55; } this.pose(); return hit; }
  pose() { const f = this.foot; this.mesh.matrix.makeTranslation(f.x, 0.0022 * this.S * Math.min(1, this.a), f.z).multiply(_m.makeRotationX(-this.a)).multiply(_m.makeTranslation(-f.x, 0, -f.z)); this.mesh.matrixWorldNeedsUpdate = true; }
}

// ---------- the mouse hole ----------
export class Den {
  constructor(kit) {
    const S = kit.S; this.root = new THREE.Group(); this.root.position.set(HQ.x * S, 0, HQ.door * S); this.root.rotation.y = Math.PI; this.f = { value: 1 };
    // the lamp over the door really lights the door, the sign and the reel
    const m = kit.mesh('hq', kit.stuff({ U: { uF: this.f }, pars: 'uniform float uF;', f: `{ vec3 l_ = vec3(${(0.040 * S).toFixed(4)}, ${(0.089 * S).toFixed(4)}, ${(0.022 * S).toFixed(4)}) - vLP; float d_ = length(l_); totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .66, .34) * uF * (.75 * saturate(dot(normalize(vLN), l_ / d_)) + .12) / (1. + d_ * d_ * 190.) * 1.5; }` })); this.root.add(m);
    this.bulb = kit.lamp('glow', '#ffb765', 7); this.root.add(this.bulb); this.in = new THREE.Mesh(kit.geo.inside, Den.room(S, this.f)); this.root.add(this.in);
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(0.42 * S, 0.30 * S).rotateX(-Math.PI / 2), Den.shine()); this.pool.position.set(0.004 * S, 0.0012 * S, 0.115 * S); this.pool.renderOrder = 3; this.root.add(this.pool); this.halo = new THREE.Mesh(new THREE.PlaneGeometry(0.30 * S, 0.24 * S), this.pool.material.clone()); this.halo.position.set(0.040 * S, 0.090 * S, 0.0016 * S); this.halo.renderOrder = 3; this.root.add(this.halo); kit.G.scene.add(this.root); this.t = 0;
  }
  static shine() { return new THREE.MeshBasicMaterial({ map: Den.map ||= Den.glow(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); }
  static glow() { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 2, 64, 64, 63); g.addColorStop(0, 'rgba(255,190,110,.50)'); g.addColorStop(0.35, 'rgba(235,150,70,.20)'); g.addColorStop(1, 'rgba(200,110,40,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  // the room behind the door: the wall has no hole, so each point of the doorway works out what one would see through it
  static room(S, uF) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), R = (a, b, w, h, f) => { x.fillStyle = f; x.fillRect(a, b, w, h); }, T = (s, a, b, f, z = 26) => { x.font = `700 ${z}px "Barlow Condensed", sans-serif`; x.textAlign = 'center'; x.fillStyle = f; x.fillText(s, a, b); }; let q = 7; const rn = () => (q = q * 16807 % 2147483647) / 2147483647;
    // left half: the back wall, made of lolly sticks
    for (let i = 0; i < 11; i++) { const y = i * 47, l = 58 + rn() * 12; R(0, y, 512, 46, `hsl(${30 + rn() * 6},${42 + rn() * 10}%,${l - 14}%)`); for (let k = 0; k < 26; k++) R(rn() * 512, y + rn() * 45, 40 + rn() * 120, 1, `rgba(90,50,20,${0.10 + rn() * 0.18})`); R(0, y + 45, 512, 3, 'rgba(30,14,4,.8)'); }
    R(176, 96, 170, 128, '#e8dfc6'); x.strokeStyle = '#5b6f8c'; x.lineWidth = 3; for (const [a, b, w, h] of [[188, 108, 60, 48], [248, 108, 86, 48], [188, 156, 96, 56], [284, 156, 50, 56]]) x.strokeRect(a, b, w, h); x.strokeStyle = '#c0301f'; x.lineWidth = 4; x.setLineDash([9, 7]); x.beginPath(); x.moveTo(204, 128); x.lineTo(236, 180); x.lineTo(300, 190); x.stroke(); x.setLineDash([]); x.beginPath(); x.moveTo(294, 182); x.lineTo(310, 198); x.moveTo(310, 182); x.lineTo(294, 198); x.stroke(); for (const a of [184, 338]) { x.fillStyle = '#c0301f'; x.beginPath(); x.arc(a, 103, 6, 0, 7); x.fill(); }
    x.fillStyle = '#d8b25a'; x.beginPath(); x.arc(92, 150, 50, 0, 7); x.fill(); x.fillStyle = '#f4efe0'; x.beginPath(); x.arc(92, 150, 41, 0, 7); x.fill(); x.strokeStyle = '#222'; x.lineWidth = 4; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; x.beginPath(); x.moveTo(92 + Math.sin(a) * 33, 150 - Math.cos(a) * 33); x.lineTo(92 + Math.sin(a) * 38, 150 - Math.cos(a) * 38); x.stroke(); } x.beginPath(); x.moveTo(92, 150); x.lineTo(92, 122); x.moveTo(92, 150); x.lineTo(110, 162); x.stroke();
    R(382, 110, 92, 112, '#26302a'); T('CAT', 428, 146, '#e8e4d4', 30); T('AWAY', 428, 174, '#e8e4d4', 30); T('0 DAYS', 428, 208, '#ffb84a', 28); R(20, 268, 180, 12, '#6b4423'); R(34, 222, 24, 46, '#a3352a'); R(60, 230, 20, 38, '#2f6f58'); R(82, 218, 26, 50, '#3a5f94'); x.fillStyle = '#c9c4b8'; x.beginPath(); x.roundRect(130, 234, 48, 34, 8); x.fill();
    // right half: what stands in the middle of the room. A matchbox bunk, a table with the lantern, crates
    x.save(); x.translate(512, 0); x.clearRect(0, 0, 512, 512); R(318, 236, 178, 26, '#d9c79a'); R(318, 262, 178, 66, '#2d5fa3'); T('MATCHES', 408, 306, '#f6d23c', 40); R(330, 214, 154, 24, '#6d8a4e'); R(440, 204, 44, 24, '#f0ead8'); R(318, 328, 14, 184, '#c99a5c'); R(482, 328, 14, 184, '#c99a5c'); R(318, 420, 178, 24, '#d9c79a'); R(318, 444, 178, 52, '#a5281c'); R(330, 402, 154, 20, '#7a5a8c');
    R(96, 356, 178, 20, '#161514'); for (let i = 0; i < 6; i++) { x.fillStyle = '#efe9da'; x.beginPath(); x.arc(118 + i * 27, 366, 5, 0, 7); x.fill(); } for (const a of [106, 222]) { R(a, 376, 42, 136, '#e6c896'); x.strokeStyle = '#b5361f'; x.lineWidth = 6; x.strokeRect(a + 5, 398, 32, 40); } R(168, 336, 74, 20, '#efe6cc'); R(6, 402, 82, 110, '#a87a44'); R(12, 330, 62, 72, '#9a6c3a'); T('BISCUITS', 47, 462, '#3a220c', 22); T('WOOL', 43, 374, '#3a220c', 22);
    R(122, 294, 40, 62, '#b88a34'); R(127, 304, 30, 42, '#fff3c8'); x.strokeStyle = '#b88a34'; x.lineWidth = 5; x.beginPath(); x.arc(142, 292, 15, Math.PI, 0); x.stroke(); x.restore();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return new THREE.ShaderMaterial({ uniforms: { tA: { value: t }, uF, uS: { value: S } }, vertexShader: 'varying vec3 vL, vC; uniform float uS; void main() { vL = position / uS; vC = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz / uS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 vL, vC; uniform sampler2D tA; uniform float uF; const vec3 lo = vec3(-.078, 0., -.115), hi = vec3(.078, .108, .0); const vec3 lamp = vec3(-.0345, .0385, -.050);
      float pl(float a, float n) { return smoothstep(0., .06, abs(fract(a * n) - .5) * 2. < .94 ? 1. : 0.); }
      void main() {
        vec3 d = normalize(vL - vC); d.z = min(d.z, -1e-3); vec3 t = (mix(lo, hi, step(0., d)) - vL) / d; if (abs(d.x) < 1e-5) t.x = 9.; if (abs(d.y) < 1e-5) t.y = 9.; float k = min(t.x, min(t.y, t.z)); vec3 p = vL + d * k, N, a, s = (p - lo) / (hi - lo);
        if (k == t.z) { N = vec3(0., 0., 1.); a = texture2D(tA, vec2(s.x * .5, s.y)).rgb; } else if (k == t.x) { N = vec3(-sign(d.x), 0., 0.); a = vec3(.42, .24, .11) * (.55 + .45 * pl(s.y, 11.)); } else if (d.y < 0.) { N = vec3(0., 1., 0.); a = vec3(.30, .16, .07) * (.45 + .55 * pl(s.x, 12.)); float r = length((p.xz - vec2(.002, -.048)) / vec2(.046, .026)); if (r < 1.) a = mix(vec3(.36, .06, .05), vec3(.62, .48, .26), step(.80, r) + step(r, .30)); } else { N = vec3(0., -1., 0.); a = vec3(.20, .11, .05) * (.6 + .4 * pl(s.z, 5.)); }
        float g = 0., z_ = (-.066 - vL.z) / d.z; if (z_ > 0. && z_ < k) { vec3 q = vL + d * z_; vec2 u = (q.xy - lo.xy) / (hi.xy - lo.xy); vec4 c = texture2D(tA, vec2(.5 + clamp(u.x, .002, .998) * .5, u.y)); if (c.a > .5) { p = q; N = vec3(0., 0., 1.); a = c.rgb / c.a; if (abs(u.x - .277) < .030 && abs(u.y - .365) < .042) g = 1.; } }
        vec3 l = lamp - p; float r = length(l); float n = max(dot(N, l / r), 0.) * .85 + .15; vec3 e = min(s, 1. - s) * vec3(8., 8., 8.); float ao = .45 + .55 * smoothstep(0., 1., min(min(e.x, e.y), 1.));
        vec3 o = a * vec3(1., .60, .27) * n * ao * 2.6 * uF / (1. + r * r * 700.) + a * vec3(.020, .013, .009); o += g * vec3(5.2, 3.2, 1.3) * uF; float gl = length(cross(d, lamp - vC)); o += vec3(1., .5, .16) * .10 * uF * exp(-gl * 62.);
        gl_FragColor = vec4(o, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  }
  step(dt) { this.t += dt; const f = this.f.value = 0.9 + 0.07 * Math.sin(this.t * 11) * Math.sin(this.t * 3.7) + 0.03 * Math.sin(this.t * 23); this.pool.material.opacity = f; this.halo.material.opacity = f * 0.8; this.bulb.material.emissiveIntensity = 7 * f; }
  show(on) { this.root.visible = on; }
}
export { rnd, clamp, lerp, V3, _q };
