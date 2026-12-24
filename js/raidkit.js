// What Air Raid puts in the playroom: five targets built out of things found in a house, four anti-air guns behind sandbags, and a runway
// along the top of the toy shelf. The shapes come from tools/raid_build.js. The rules are in raid.js.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MeshBVH } from './../lib/three-mesh-bvh.module.js';
import { lit } from './shaders.js?v=40';
import { loadTex } from './world.js?v=40';
import { unpack } from './field.js?v=40';
import { lodReady, lighter } from './lod.js?v=40';
import { HASH } from './kit.js?v=40';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, clamp = THREE.MathUtils.clamp, rnd = (a, b) => a + Math.random() * (b - a), pick = L => L[Math.floor(Math.random() * L.length)], UP = new V3(0, 1, 0), _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _q = new Q4(), _m = new THREE.Matrix4(), _k = new THREE.Color();
const RUG = 0.0125; // metres. Everything here is in metres until it is multiplied by S
// where everything stands: x, z and turn. The targets make a ring round the Keep, with a gun between each two
export const SITES = [
  { k: 'radio', name: 'the wireless', x: -4.72, z: 10.12, ry: 0.35, r: 0.040, h: 0.116, parts: ['radio', 'aerial', 'lamp'] },
  { k: 'tower', name: 'the water tower', x: -3.64, z: 10.02, ry: 0.6, r: 0.052, h: 0.249, parts: ['leg0', 'leg1', 'leg2', 'leg3', 'brace', 'cup', 'water'] },
  { k: 'ammo', name: 'the ammunition', x: -2.74, z: 11.45, ry: -1.1, r: 0.060, h: 0.090, parts: ['box', 'cray0', 'cray1', 'cray2', 'cray3', 'cray4', 'cray5', 'cray6', 'cray7', 'match0', 'match1', 'match2', 'pop0', 'pop1', 'pop2'] },
  { k: 'fuel', name: 'the fuel dump', x: -3.92, z: 12.52, ry: 2.9, r: 0.068, h: 0.135, parts: ['can0', 'can1', 'can2', 'blocks', 'hose'] },
  { k: 'radar', name: 'the radar', x: -5.68, z: 11.32, ry: 1.25, r: 0.046, h: 0.150, parts: ['radar', 'dish'] }];
export const GUNPITS = [[-4.20, 10.60], [-3.42, 11.12], [-3.95, 11.98], [-5.02, 11.58]];
export const DECK = { x0: -4.86, x1: -2.94, y: 0.930, z: 8.432, w: 0.13 }; // the runway: along x, taking off towards -x
// what a soldier or a plane bumps into: boxes [x, y, z, w, h, d, turn] and upright drums [x, y0, z, r, h], from each thing's own middle
const SOLID = {
  radio: { b: [[0, 0.060, 0, 0.074, 0.120, 0.036, 0]], d: [[0.030, 0.12, -0.006, 0.004, 0.20]] }, ammo: { b: [[-0.034, 0.045, -0.018, 0.056, 0.090, 0.024, 0.22], [0.032, 0.0235, -0.030, 0.056, 0.047, 0.038, 0], [0.004, 0.0125, 0.034, 0.046, 0.025, 0.025, 0], [0.036, 0.0125, 0.030, 0.040, 0.025, 0.036, 0.7], [-0.036, 0.0125, 0.040, 0.025, 0.025, 0.044, 0.2]] },
  tower: { d: [[0.037, 0, 0.037, 0.0050, 0.15], [-0.037, 0, 0.037, 0.0050, 0.15], [-0.037, 0, -0.037, 0.0050, 0.15], [0.037, 0, -0.037, 0.0050, 0.15], [0, 0.150, 0, 0.044, 0.100], [0.055, 0.06, 0, 0.003, 0.10]] }, fuel: { b: [[0, 0.040, 0, 0.134, 0.080, 0.112, 0], [0, 0.098, 0, 0.058, 0.072, 0.112, 0], [0.080, 0.004, 0.030, 0.012, 0.008, 0.12, 0]] }, radar: { b: [[0, 0.0117, 0, 0.092, 0.0234, 0.060, 0]], d: [[0, 0.023, 0, 0.0200, 0.050], [0, 0.074, 0, 0.034, 0.072]] },
};
const WRECK = { radio: 0.030, tower: 0.012, ammo: 0.018, fuel: 0.022, radar: 0.030 }; // what is left standing, how high

export class RaidKit {
  static async load(G) { return new RaidKit(G, ...await RaidKit.fetch('raid')); }
  static async fetch(n) { return (await Promise.all([unpack(`assets/army/${n}.bin`), loadTex('army/' + n, { flip: false, repeat: false }), MeshoptDecoder.ready, lodReady])).slice(0, 2); }
  constructor(G, f, tex, whole = [['radio', 'radio', 'aerial'], ['tower', 'leg0', 'water'], ['ammo', 'box', 'pop2'], ['fuel', 'can0', 'hose'], ['radar', 'radar', 'radar']]) {
    this.G = G; const S = this.S = G.world.S, J = f.J, vb = new Uint8Array(J.nv * 24), ib = new Uint8Array(J.ni * 4); MeshoptDecoder.decodeVertexBuffer(vb, J.nv, 24, f.part('v')); MeshoptDecoder.decodeIndexBuffer(ib, J.ni, 4, f.part('i')); const u16 = new Uint16Array(vb.buffer), I = new Uint32Array(ib.buffer); this.geo = {}; this.J = J.things; this.tex = tex;
    // whole targets in one piece as well: that is how they are drawn until something hits them hard enough
    for (const [n, a, b] of whole) { const p = J.things[a], q = J.things[b]; J.things['all_' + n] = { i: [p.i[0], q.i[0] + q.i[1] - p.i[0]], v: [p.v[0], q.v[0] + q.v[1] - p.v[0]], at: [0, 0, 0] }; }
    for (const [k, q] of Object.entries(J.things)) { const [v0, n] = q.v, [i0, m] = q.i, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), b = vb.slice(v0 * 24, (v0 + n) * 24), I8 = new THREE.InterleavedBuffer(new Int8Array(b.buffer), 24), U8 = new THREE.InterleavedBuffer(b, 24), U16 = new THREE.InterleavedBuffer(new Uint16Array(b.buffer), 12); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) pos[i * 3 + c] = (J.lo[c] + u16[(v0 + i) * 12 + c] / 65535 * J.size[c] - q.at[c]) * S; /* measured from the point it turns about */ g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(I8, 3, 8, true)); g.setAttribute('uv', new THREE.InterleavedBufferAttribute(U16, 2, 6, true)); g.setAttribute('tint', new THREE.InterleavedBufferAttribute(U8, 4, 16, true)); g.setAttribute('_rm', new THREE.InterleavedBufferAttribute(U8, 2, 20, true)); const ix = Uint32Array.from(I.subarray(i0, i0 + m), v => v - v0); g.setIndex(new THREE.BufferAttribute(ix, 1)); const L = lighter(ix, pos, 0.24, 0.0022, 300); g.userData.lod = [g.index, L ? new THREE.BufferAttribute(L, 1) : g.index]; g.computeBoundingSphere(); this.geo[k] = g; }
    this.paint = this.stuff(); this.meshes = [];
  }
  // one paint for everything; a target gets its own, because it can burn
  stuff(o = {}) { const char = { value: 0 }, m = this.G.addDyn(lit(new THREE.MeshStandardMaterial({ map: this.tex }), { quality: this.G.Q, rm: true, ao: 'vT.a', extraU: { uChar: char, ...o.U }, vPars: 'attribute vec4 tint; centroid varying vec4 vT; varying vec3 vLP, vLN;', v: 'vT = tint; vLP = position; vLN = normal;', f: o.f || '', fPars: (o.pars || '') + ' varying vec3 vLN; centroid varying vec4 vT; varying vec3 vLP; uniform float uChar; ' + HASH, fMap: 'diffuseColor.rgb *= vT.rgb*vT.rgb; { float k_ = smoothstep(1.1, .1, distance(vWP, cameraPosition)); if (k_ > 0.) diffuseColor.rgb *= 1. + (kh(floor(vLP*700.))*.6 + kh(floor(vLP*230.))*.4 - .5)*.10*k_; } if (uChar > .002) { float n_ = kn(vLP*34.)*.65 + kn(vLP*90.)*.35, c_ = smoothstep(1.02 - uChar*1.12, 1.35 - uChar*1.12, n_*.8 + .30); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018,.015,.013) + .02*n_, c_*.95); }' })); m.userData.char = char; return m; }
  mesh(k, mat = this.paint) { const g = this.geo[k].clone(); g.userData = this.geo[k].userData; const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.name = k; const p = this.J[k].at; m.position.set(p[0], p[1], p[2]).multiplyScalar(this.S); m.userData.at = m.position.clone(); this.meshes.push(m); return m; }
  // close up you get every rivet; further off, and on phones, a lighter copy
  detail(eye) { const near = { high: 1.5, medium: 0.9, low: 0.35 }[this.G.Q]; for (const m of this.meshes) if (m.parent && m.visible) { const L = m.geometry.userData.lod; m.geometry.index = L[m.getWorldPosition(_a).distanceTo(eye) < near ? 0 : 1]; } }
}

// ---------- a target ----------
export class Target {
  constructor(kit, i) {
    const G = this.G = kit.G, S = this.S = kit.S, s = SITES[i]; Object.assign(this, { kit, i, k: s.k, name: s.name, r: s.r * S, h: s.h * S, ry: s.ry }); this.c = new V3(s.x * S, RUG * S, s.z * S); this.mid = this.c.clone().setY(this.c.y + this.h * 0.5); this.root = new THREE.Group(); this.root.position.copy(this.c); G.scene.add(this.root); this.plate = kit.mesh('plate'); this.plate.position.y += 0.0044 * S; this.plate.castShadow = false; this.root.add(this.plate);
    this.mat = kit.stuff(); this.body = new THREE.Group(); this.body.rotation.y = s.ry; this.body.position.y = 0.0058 * S; this.root.add(this.body); this.P = {}; for (const n of s.parts) { const m = kit.mesh(n, this.mat); this.P[n] = m; this.body.add(m); } this.whole = kit.mesh('all_' + s.k, this.mat); this.body.add(this.whole); if (this.P.lamp) { this.glow = G.addDyn(lit(new THREE.MeshStandardMaterial({ color: '#7a1208', emissive: '#ff2a12', emissiveIntensity: 1, roughness: 0.3 }), { quality: G.Q })); this.P.lamp.material = this.glow; this.P.lamp.castShadow = false; } if (this.P.dish) this.dish = this.P.dish; this.loose = []; this.reset();
  }
  reset() { this.hp = 100; this.dead = false; this.t = rnd(0, 9); this.mat.userData.char.value = 0; for (const o of this.loose) o.b.life = Math.min(o.b.life, 0.01); this.loose = []; this.whole.visible = true; for (const [n, m] of Object.entries(this.P)) { m.visible = n === 'lamp' || n === 'dish'; m.position.copy(m.userData.at); m.quaternion.identity(); } this.body.rotation.set(0, this.ry, 0); this.shake = 0; this.wreckT = 0; }
  show(on) { this.root.visible = on; }
  // how far a point is from its side
  gap(p) { const x = p.x - this.c.x, z = p.z - this.c.z, d = Math.max(0, Math.hypot(x, z) - this.r), y = p.y > this.c.y + this.h ? p.y - this.c.y - this.h : 0; return Math.hypot(d, y); }
  hurt(n) { this.shake = Math.min(1, this.shake + n / 40); }
  // where smoke comes from
  top(o) { return o.set(rnd(-0.6, 0.6) * this.r, this.h * rnd(0.35, 0.9), rnd(-0.6, 0.6) * this.r).add(this.c); }
  step(dt) {
    this.t += dt; const G = this.G, fx = G.fx; this.shake = Math.max(0, this.shake - dt * 2.4); if (!this.dead) { const s = this.shake * this.shake; this.body.rotation.z = Math.sin(this.t * 52) * 0.05 * s; this.body.rotation.x = Math.sin(this.t * 43 + 1) * 0.05 * s; } if (this.dish && !this.dead) this.dish.rotation.y = this.t * 1.9; if (this.glow) this.glow.emissiveIntensity = this.dead ? 0 : this.t % 1.1 < 0.16 ? 9 : 0.25; this.mat.userData.char.value += ((this.dead ? 0.9 : (1 - this.hp / 100) * 0.62) - this.mat.userData.char.value) * Math.min(1, dt * 3);
    const worn = 1 - this.hp / 100, far = this.c.distanceTo(G.camera.position); if (worn > 0.3 && far < 9 && Math.random() < dt * (this.dead ? Math.max(3, 22 - this.wreckT * 0.5) : worn > 0.65 ? 16 : 7) * (0.4 + fx.k * 0.6)) { fx.part(0, this.top(_a), _b.set(rnd(-0.03, 0.03), rnd(0.12, 0.26), rnd(-0.03, 0.03)), rnd(0.016, 0.030), rnd(1.2, 2.6), { grow: 4.2, col: this.dead || worn > 0.65 ? '#2c2925' : '#8a857c', a: this.dead ? 0.5 : 0.36, drag: 0.8 }); } if ((worn > 0.62 && !this.dead || this.dead && this.wreckT < 14) && far < 9 && Math.random() < dt * 18) fx.flame(this.top(_a), _b.set(0, 0.05, 0), this.dead ? 0.55 : 0.4); if (this.dead) this.wreckT += dt;
  }
  // from one piece to many. quiet: what a newcomer finds, long after
  gut(quiet) { this.whole.visible = false; for (const [n, m] of Object.entries(this.P)) m.visible = !quiet || /^(radio|box|match0|blocks|radar)$/.test(n); if (quiet) { this.dead = true; this.hp = 0; this.wreckT = 9; } }
  // everything flies apart, each in its own way
  burst(from) {
    if (this.dead) return; this.dead = true; this.hp = 0; this.wreckT = 0; this.gut(); const G = this.G, S = this.S, fx = G.fx, k = this.k, out = (m, up, o = {}) => { const g = new THREE.Group(); m.updateWorldMatrix(true, false); g.position.setFromMatrixPosition(m.matrixWorld); m.getWorldQuaternion(g.quaternion); G.scene.add(g); const c = new THREE.Mesh(m.geometry, this.mat); m.geometry.computeBoundingBox(); m.geometry.boundingBox.getCenter(_a); c.position.copy(_a).negate(); g.position.add(_a.applyQuaternion(g.quaternion)); c.castShadow = c.receiveShadow = true; g.add(c); m.visible = false; const d = _b.subVectors(g.position, from || this.c).setY(0); if (d.lengthSq() < 1e-6) d.set(rnd(-1, 1), 0, rnd(-1, 1)); d.normalize(); const v = d.clone().multiplyScalar(rnd(0.5, 1.1) * (o.out ?? 1)).add(_c.set(rnd(-0.3, 0.3), rnd(0.8, 1.4) * up, rnd(-0.3, 0.3))), b = G.props.addObject(g, { vel: v, life: rnd(9, 13), r: 0.012, thin: 0.006, rest: 0.3, mat: 'wood', ...o }); this.loose.push({ g, b }); return b; }, P = this.P, any = L => L.map(n => P[n]).filter(Boolean);
    const at = _d.copy(this.mid).clone(); G.sound.boom(at, 1.0); G.jar(at, 1.1); for (const [k_, r_] of [[8, 0.40], [9, 0.24]]) fx.decal(k_, _a.copy(this.c).add(_b.set(rnd(-0.03, 0.03), 0.0062 * S, rnd(-0.03, 0.03))), UP, r_);
    if (k === 'radio') { fx.explode(at, { s: 0.75 }); out(P.aerial, 1.6, { r: 0.008, thin: 0.004, ax: new V3(0, 1, 0), mat: 'metal' }); out(P.lamp, 1.8, { r: 0.006 }); fx.sparks(at, 34, null, 1.3); G.sound.play('radio_die', { pos: at, vol: 1.1, ref: 1.2 }); }
    else if (k === 'tower') { fx.explode(at, { s: 0.55 }); for (const m of any(['leg0', 'leg1', 'leg2', 'leg3'])) out(m, 0.7, { r: 0.008, thin: 0.006, ax: new V3(0, 1, 0) }); out(P.cup, 1.0, { r: 0.05, thin: 0.03, out: 0.6 }); P.water.visible = false; P.brace.visible = false; for (let i = 0; i < 90; i++) { const a = rnd(0, 6.283), r = rnd(0.2, 1.1); fx.part(3, _a.copy(at).setY(at.y + this.h * 0.3), _b.set(Math.cos(a) * r, rnd(0.3, 1.7), Math.sin(a) * r), rnd(0.0022, 0.0052), rnd(0.7, 1.3), { col: '#bfe2f4', k: 1.1, g: 3.2, drag: 0.4 }); } for (let i = 0; i < 16; i++) fx.part(0, _a.copy(at).setY(at.y + this.h * 0.3), _b.set(rnd(-0.6, 0.6), rnd(0, 0.7), rnd(-0.6, 0.6)), rnd(0.03, 0.05), rnd(0.8, 1.5), { grow: 3, col: '#dcebf2', a: 0.45, drag: 2.4 }); G.sound.play('splash', { pos: at, vol: 1.2, ref: 1.4 }); }
    else if (k === 'ammo') { fx.explode(at, { s: 0.9 }); for (let i = 0; i < 8; i++) out(P['cray' + i], rnd(1.2, 2.3), { r: 0.008, thin: 0.006, ax: new V3(0, 1, 0), out: 1.2 }); for (const m of any(['match1', 'match2', 'pop0', 'pop1', 'pop2'])) out(m, rnd(0.8, 1.6), { r: 0.015, thin: 0.010 }); this.pops = 2.6; this.popT = 0; }
    else if (k === 'fuel') { fx.explode(at, { s: 1.15 }); for (const m of any(['can0', 'can1', 'can2'])) { const b = out(m, rnd(1.1, 1.9), { r: 0.05, thin: 0.045, ax: new V3(0, 0, 1), mat: 'metal', out: 1.25, step: (dt, q) => { if (q.life > 7 && Math.random() < dt * 60) { fx.part(3, _a.copy(q.pos), _b.set(rnd(-0.4, 0.4), rnd(0.2, 0.9), rnd(-0.4, 0.4)), rnd(0.002, 0.004), rnd(0.4, 0.8), { col: '#ffb35a', k: 1.0, g: 3, drag: 0.6 }); if (Math.random() < 0.4) fx.part(0, q.pos, _b.set(rnd(-0.1, 0.1), rnd(0.1, 0.3), rnd(-0.1, 0.1)), 0.02, 0.9, { grow: 3, col: '#ffd9a8', a: 0.5, drag: 2 }); } } }); void b; } out(P.hose, 1.0, { r: 0.02, thin: 0.006 }); G.sound.play('fizz', { pos: at, vol: 1.2, ref: 1.3 }); }
    else { fx.explode(at, { s: 0.7 }); out(P.dish, 1.9, { r: 0.04, thin: 0.012, ax: new V3(0, 0, 1), mat: 'metal', ang: new V3(rnd(-3, 3), 26, rnd(-3, 3)) }); fx.sparks(at, 26, null, 1.2); }
    for (let i = 0; i < 12; i++) fx.part(0, this.top(_a), _b.set(rnd(-0.3, 0.3), rnd(0.1, 0.5), rnd(-0.3, 0.3)), rnd(0.03, 0.05), rnd(1.4, 2.6), { grow: 3.4, col: '#4a443c', a: 0.6, drag: 1.4 }); void S;
  }
  // fireworks for as long as the poppers last
  crackle(dt) { if (!(this.pops > 0)) return; this.pops -= dt; if ((this.popT -= dt) > 0) return; this.popT = rnd(0.05, 0.22); const G = this.G, fx = G.fx, p = _a.copy(this.c).add(_b.set(rnd(-0.12, 0.12), rnd(0.04, 0.40), rnd(-0.12, 0.12))).clone(), c = pick(['#ff5a4a', '#ffd34a', '#5ad06a', '#5ab4ff', '#c77aff', '#ff8ac0']); for (let i = 0; i < 18; i++) fx.part(2, p, _b.set(rnd(-1, 1), rnd(-0.6, 1), rnd(-1, 1)).multiplyScalar(rnd(0.3, 0.8)), 0.005, rnd(0.3, 0.8), { col: c, k: 5, g: 1.2, drag: 1.5 }); fx.light(p, c, 0.5, 14, 3); G.sound.play('popper', { pos: p, vol: 0.9, ref: 1.1, rate: rnd(0.8, 1.3) }); }
}

// ---------- an anti-air gun in its ring of sandbags ----------
export class Pit {
  constructor(kit, i) {
    const S = this.S = kit.S, [x, z] = GUNPITS[i], G = this.G = kit.G; this.i = i; this.c = new V3(x * S, RUG * S, z * S); this.root = new THREE.Group(); this.root.position.copy(this.c); G.scene.add(this.root); this.ry0 = Math.atan2(-(-4.2 - x), -(11.2 - z)) + Math.PI; const add = (k, to) => { const m = kit.mesh(k); to.add(m); return m; };
    add('base', this.root); const b = this.bags = new THREE.Group(); b.rotation.y = this.ry0 + i * 1.3; this.root.add(b); add('bags', b); this.yoke = new THREE.Group(); this.root.add(this.yoke); add('yoke', this.yoke); this.guns = add('guns', this.yoke); this.guns.rotation.order = 'YXZ'; this.pivot = this.c.clone(); this.pivot.y += 0.0470 * S; this.reset();
  }
  reset() { this.man = null; this.yaw = this.ry0; this.pitch = 0.45; this.heat = 0; this.jam = 0; this.cd = 0; this.side = 0; this.out = 0; this.hp = 60; this.kick = 0; this.set(); }
  show(on) { this.root.visible = on; }
  set() { this.yoke.rotation.y = this.yaw; this.guns.rotation.x = this.pitch; this.guns.position.copy(this.guns.userData.at).add(_a.set(0, 0, this.kick * 0.0045 * this.S).applyAxisAngle(_b.set(1, 0, 0), this.pitch)); }
  turn(o) { return o.setFromEuler(_e.set(this.pitch, this.yaw, 0, 'YXZ')); }
  // the mouth of the left (0) or right (1) barrel
  muzzle(side, o) { return o.set((side ? 1 : -1) * 0.0062, 0, -0.097).multiplyScalar(this.S).applyQuaternion(this.turn(_q)).add(this.pivot); }
  // his eye, behind the ring sight; and where his boots go
  eye(o, back = 0.034) { return o.set(0, 0.0215, back).multiplyScalar(this.S).applyQuaternion(this.turn(_q)).add(this.pivot); }
  feet(o) { return o.set(0, 0.0168, 0.0375).multiplyScalar(this.S).applyAxisAngle(UP, this.yaw).add(this.c); }
}
const _e = new THREE.Euler();

// ---------- the runway ----------
export class Runway {
  constructor(kit) {
    const G = this.G = kit.G, S = this.S = kit.S; this.y = DECK.y * S; this.x0 = DECK.x0 * S; this.x1 = DECK.x1 * S; this.z = DECK.z * S; this.root = new THREE.Group(); G.scene.add(this.root); const cx = (DECK.x0 + DECK.x1) / 2, put = (k, x, z, ry = 0, y = 0) => { const m = kit.mesh(k), g = new THREE.Group(); g.position.set(x * S, (DECK.y + y) * S, z * S); g.rotation.y = ry; g.add(m); this.root.add(g); return g; }; put('strip', cx, DECK.z); put('wire', cx, DECK.z); put('tray', -3.42, 8.319); put('sign', -3.325, 8.312, 0.12); const pole = put('pole', -4.835, 8.322); this.sock = kit.mesh('sock'); this.sock.position.set(0.0115 * S, 0.122 * S, 0); pole.add(this.sock); this.sock.rotation.order = 'YXZ';
    // fairy lights
    const n = 40, m = this.lights = new THREE.InstancedMesh(kit.geo.bulb, G.addDyn(lit(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25, emissive: '#ffffff', emissiveIntensity: 1 }), { quality: G.Q, extraU: {}, f: 'totalEmissiveRadiance *= vColor;' })), n); m.frustumCulled = false; const C = ['#ff4a35', '#ffb52e', '#4fd06a', '#4aa8ff']; this.cols = []; for (let i = 0; i < n; i++) { const s = i < 20 ? -1 : 1, k = i % 20; m.setMatrixAt(i, _m.compose(_a.set((cx - 0.918 + k * 0.0966) * S, (DECK.y + 0.0045) * S, (DECK.z + s * 0.0955) * S), _q.setFromEuler(_e.set(rnd(-0.9, 0.9), rnd(0, 6), s * 1.0)), _b.set(1, 1, 1))); this.cols.push(new THREE.Color(C[(k + (s > 0 ? 2 : 0)) % 4])); m.setColorAt(i, this.cols[i]); } this.root.add(m); this.t = 0;
  }
  show(on) { this.root.visible = on; }
  step(dt) { this.t += dt; const t = this.t; this.sock.rotation.set(0.12 + 0.10 * Math.sin(t * 2.1) + 0.05 * Math.sin(t * 5.3), 0, -1.25 + 0.16 * Math.sin(t * 1.3) + 0.06 * Math.sin(t * 4.1)); if ((this.lt = (this.lt || 0) - dt) > 0) return; this.lt = 0.05; const m = this.lights; for (let i = 0; i < 40; i++) { const k = i % 20, w = Math.pow(Math.max(0, Math.cos((t * 1.15 + k / 20) * 6.283)), 6); /* a ripple towards the end you take off from */ m.setColorAt(i, _k.copy(this.cols[i]).multiplyScalar(0.9 + 3.4 * w)); } m.instanceColor.needsUpdate = true; }
  // over the runway, and how high above it? null if not
  over(p, m = 0) { return p.x > this.x0 - m && p.x < this.x1 + m && Math.abs(p.z - this.z) < DECK.w * this.S + m ? p.y - this.y : null; }
}

// ---------- what gets in the way ----------
export class Solids {
  constructor(kit, targets, pits) { this.S = kit.S; this.T = targets; this.P = pits; this.build(); }
  build() {
    const S = this.S, V = [], who = [], push = (o, w) => { for (const i of BOX) V.push(...o[i].toArray()); for (let i = 0; i < 12; i++) who.push(w); }, box = (c, ry, [x, y, z, w, h, d, t = 0], id) => push(CORN.map(([a, b, e]) => new V3(a * w / 2, b * h / 2, e * d / 2).applyAxisAngle(UP, t).add(_a.set(x, y, z)).applyAxisAngle(UP, ry).multiplyScalar(S).add(c)), id), drum = (c, ry, [x, y, z, r, h], id, n = 10) => { const m = _a.set(x, 0, z).applyAxisAngle(UP, ry).multiplyScalar(S).add(c).clone(), y0 = c.y + y * S, y1 = y0 + h * S; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, A = [m.x + Math.cos(a) * r * S, m.z + Math.sin(a) * r * S], B = [m.x + Math.cos(b) * r * S, m.z + Math.sin(b) * r * S]; V.push(A[0], y0, A[1], A[0], y1, A[1], B[0], y1, B[1], A[0], y0, A[1], B[0], y1, B[1], B[0], y0, B[1], m.x, y1, m.z, B[0], y1, B[1], A[0], y1, A[1]); who.push(id, id, id); } };
    for (const t of this.T) { const c = t.c.clone(); c.y += 0.0058 * S; if (t.dead) { drum(c, 0, [0, 0, 0, SITES[t.i].r * 0.8, WRECK[t.k]], t); continue; } const q = SOLID[t.k]; for (const b of q.b || []) box(c, t.ry, b, t); for (const d of q.d || []) drum(c, t.ry, d, t, d[3] > 0.02 ? 14 : 6); }
    for (const p of this.P) { drum(p.c, 0, [0, 0, 0, 0.022, 0.040], p, 12); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; box(p.c, 0, [Math.sin(a) * 0.0557, 0.0095, Math.cos(a) * 0.0557, 0.0240, 0.0190, 0.0130, a], p); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(V), 3)); this.bvh = new MeshBVH(g, { maxLeafTris: 6 }); this.who = who; this.ix = g.index.array; return this;
  }
  of(h) { return this.who[this.ix[h.faceIndex * 3] / 3 | 0]; }
}
const CORN = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], BOX = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 6, 2, 3, 7, 6, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5];
export { clamp };
