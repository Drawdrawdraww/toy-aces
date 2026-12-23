// The plastic army men: their bodies, how they move, and the hands and gun you see in first person.
// Sizes in this file are a real soldier's metres; K shrinks them to 6 cm. The shapes come from tools/army.py.
import * as THREE from 'three';
import { lit } from './shaders.js?v=25';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const sm = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _f = new V3(), _q = new Q4(), _q2 = new Q4(), _m = new THREE.Matrix4();
export const TALL = 0.096, K = TALL / 1.94; // game units: a soldier's height, and one of his metres

// how each gun is held. left: where the left hand goes (up: a second upright grip). sight: height of the sights. stock: grip to shoulder.
const B = 0.056;
export const HOLD = {
  pistol: { left: [-0.010, -0.018, 0.004], up: 1, muzzle: [0, B + 0.002, -0.175], sight: [0, B + 0.031], ads: -0.40, hip: [0.105, -0.150, -0.40], reach: 0.50, mag: [0, -0.10, 0.02] },
  smg: { left: [0, B - 0.002, -0.262], muzzle: [0, B, -0.388], sight: [0, B + 0.038], ads: -0.30, hip: [0.120, -0.165, -0.33], reach: 0.30, mag: [0, -0.06, -0.112] },
  shotgun: { left: [0, B - 0.018, -0.378], muzzle: [0, B + 0.010, -0.645], sight: [0, B + 0.032], ads: -0.28, hip: [0.120, -0.150, -0.30], reach: 0.30, mag: [0, 0.0, -0.10] },
  rifle: { left: [0, B + 0.006, -0.330], muzzle: [0, B + 0.006, -0.695], sight: [0, B + 0.0545], ads: -0.26, hip: [0.115, -0.160, -0.28], reach: 0.30, mag: [0, -0.08, -0.12] },
  sniper: { left: [0, B - 0.020, -0.270], muzzle: [0, B, -0.885], sight: [0, B + 0.056], ads: -0.24, hip: [0.125, -0.165, -0.25], reach: 0.32, mag: [0, -0.03, -0.11] },
  mg: { left: [0, B, -0.380], muzzle: [0, B, -0.750], sight: [0, B + 0.0625], ads: -0.24, hip: [0.130, -0.175, -0.25], reach: 0.28, mag: [0, -0.06, -0.12] },
  launcher: { left: [0, 0.016, -0.297], up: 1, muzzle: [0, B, -0.455], sight: [0, B + 0.092], ads: -0.26, hip: [0.130, -0.170, -0.28], reach: 0.28, mag: [0, 0.0, -0.08] },
  bazooka: { left: [0, 0.034, -0.246], up: 1, muzzle: [0, B + 0.030, -0.60], sight: [-0.052, B + 0.110], ads: -0.30, hip: [0.170, -0.150, -0.26], reach: 0.10, mag: [0, 0.03, 0.30], shoulder: 1 },
};
const KNEE = new V3(0, 0, -1), ELB = new V3(0, 0, 1);

export class Barracks {
  static async load(G) { const buf = await (await fetch('assets/army/army.bin?v=25')).arrayBuffer(); return new Barracks(G, buf); }
  constructor(G, buf) {
    this.G = G; const n = new DataView(buf).getUint32(0, true), J = this.J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n, T = { uint16: Uint16Array, int8: Int8Array, uint8: Uint8Array }, get = ([t, at, c]) => new T[t](buf.slice(o + at, o + at + c * T[t].BYTES_PER_ELEMENT)); this.geo = {};
    for (const m of J.meshes) { const g = new THREE.BufferGeometry(), p = get(m.p), N = p.length / 3, pos = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) pos[i] = m.lo[i % 3] + p[i] / 65535 * m.size[i % 3]; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const ib = new THREE.InterleavedBuffer(get(m.n), 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 0, true)); g.setAttribute('shut', new THREE.InterleavedBufferAttribute(ib, 1, 3, true)); if (m.si) { g.setAttribute('skinIndex', new THREE.BufferAttribute(get(m.si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(get(m.sw), 4, true)); } g.setIndex(new THREE.BufferAttribute(get(m.i), 1)); g.computeBoundingSphere(); this.geo[m.name] = g; }
    this.rest = {}; this.ids = {}; J.bones.forEach(([nm, , x, y, z], i) => { this.rest[nm] = new V3(x, y, z); this.ids[nm] = i; });
    const R = this.rest, dir = (a, b) => new V3().subVectors(R[b], R[a]), AD = new V3(0.62, -0.785, 0).normalize(); this.len = { th: dir('thL', 'shL').length(), sh: dir('shL', 'ftL').length(), ua: dir('uaL', 'faL').length(), fa: dir('faL', 'haL').length() }; this.inv = {}; // rest direction of each limb, so a new direction gives its turn
    for (const s of ['L', 'R']) { const m = s === 'L' ? -1 : 1, ad = new V3(AD.x * m, AD.y, 0); this.inv['th' + s] = basis(dir('th' + s, 'sh' + s).normalize(), KNEE).invert(); this.inv['sh' + s] = basis(dir('sh' + s, 'ft' + s).normalize(), KNEE).invert(); this.inv['ua' + s] = basis(ad, ELB).invert(); this.inv['fa' + s] = this.inv['ha' + s] = this.inv['ua' + s]; }
  }
  // moulded plastic: one colour all through, a faint seam where the two halves of the mould met, a little scuffed
  plastic(color, { seam = 'x', dark = 1, matt = false } = {}) {
    const m = lit(new THREE.MeshPhysicalMaterial({ color: tone(color, dark), roughness: matt ? 0.62 : 0.40, clearcoat: this.G.Q === 'low' || matt ? 0 : 0.35, clearcoatRoughness: 0.24 }), { quality: this.G.Q, ao: '(.12 + .88*vShut)', vPars: 'attribute float shut; varying float vShut; varying vec3 vRest;', v: 'vShut = shut; vRest = position;', fPars: 'varying float vShut; varying vec3 vRest; float ph3(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y)*p.z); }',
      fMap: `{ float s = 1. - smoothstep(.0006, .0030, abs(vRest.${seam}${seam === 'z' ? ' - .006' : ''})); float n = ph3(floor(vRest*210.)), n2 = ph3(floor(vRest*37.)); diffuseColor.rgb *= (1. + s*.16)*(.95 + .06*n + .05*n2)*mix(.74, 1., vShut); }`, f: 'totalEmissiveRadiance += diffuseColor.rgb*.006;' }); return this.G.addDyn(m);
  }
}
const _t = new THREE.Color(); function tone(c, dark = 1) { const o = new THREE.Color(c), l = o.r * 0.3 + o.g * 0.59 + o.b * 0.11; return o.lerp(_t.setRGB(l, l, l), 0.14).multiplyScalar(0.80 * dark); } // paint colours are brighter than plastic is
// a turn that points y down a limb, with its bend facing `pole`
function basis(d, pole, out = new Q4()) { _d.crossVectors(pole, d); if (_d.lengthSq() < 1e-8) _d.crossVectors(X, d); _d.normalize(); _e.crossVectors(_d, d).normalize(); _m.makeBasis(_d, d, _e); return out.setFromRotationMatrix(_m); }
// two-bone reach: from a to b with lengths l1 and l2, bending toward pole. Returns the middle joint in out and pulls b within reach.
function reach(a, b, l1, l2, pole, out) { _f.subVectors(b, a); let L = _f.length(); const mx = (l1 + l2) * 0.999; if (L > mx) { _f.multiplyScalar(mx / L); b.copy(a).add(_f); L = mx; } if (L < 0.08) { L = 0.08; } _f.normalize(); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); _e.copy(pole).addScaledVector(_f, -pole.dot(_f)); if (_e.lengthSq() < 1e-6) _e.set(0, 0, -1); _e.normalize(); return out.copy(a).addScaledVector(_f, x).addScaledVector(_e, h); }

export class Troop {
  constructor(kit, color) {
    this.kit = kit; this.root = new THREE.Group(); this.root.scale.setScalar(K); const mat = this.mat = kit.plastic(color, { seam: 'z' }), gm = this.gmat = kit.plastic(color, { dark: 0.62, matt: true }); this.B = {}; const bones = kit.J.bones.map(([nm, , x, y, z]) => { const b = new THREE.Bone(); b.position.set(x, y, z); this.B[nm] = b; this.root.add(b); return b; }); this.root.updateMatrixWorld(true); const sk = this.sk = new THREE.Skeleton(bones), I = new THREE.Matrix4();
    // the skeleton is laid out in the model's own space, so its rest matrices are plain offsets
    sk.boneInverses.forEach((m, i) => m.makeTranslation(-kit.J.bones[i][2], -kit.J.bones[i][3], -kit.J.bones[i][4]).multiply(new THREE.Matrix4()));
    const mk = g => { const m = new THREE.SkinnedMesh(g, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.bind(sk, I); this.root.add(m); return m; }; sk.boneInverses.forEach((m, i) => { const b = kit.J.bones[i]; m.makeTranslation(-b[2], -b[3], -b[4]); }); this.near = mk(kit.geo.soldier); this.far = mk(kit.geo.soldier_far); this.far.visible = false;
    this.gun = new THREE.Mesh(kit.geo.pistol, gm); this.gun.castShadow = true; this.root.add(this.gun); this.k = 'pistol'; this.t = Math.random(); this.ph = Math.random(); this.rec = 0; this.cr = 0; this.leg = 0; this.stop = 0; this.rl = 0;
  }
  color(c) { this.mat.color.copy(tone(c)); this.gmat.color.copy(tone(c, 0.62)); }
  hold(k) { if (this.k === k) return; this.k = k; this.gun.geometry = this.kit.geo[k]; }
  // st: vel (world), yaw, pitch, crouch, air, reload (0 to 1), firing
  update(dt, st, eye) {
    const r = this.root; r.position.copy(st.feet); r.rotation.y = st.yaw; const d = r.position.distanceTo(eye), far = d > (this.kit.G.Q === 'high' ? 1.5 : 1); this.near.visible = !far; this.far.visible = far; this.rec = Math.max(0, this.rec - dt * 9); this.cr += ((st.crouch ? 1 : 0) - this.cr) * Math.min(1, dt * 12); this.rl = st.reload || 0;
    const c = Math.cos(st.yaw), s = Math.sin(st.yaw), vx = (st.vel.x * c - st.vel.z * s) / K, vz = (st.vel.x * s + st.vel.z * c) / K, v = Math.hypot(vx, vz), L = this.L = Math.min(1.5, 0.35 + v * 0.10); this.ph = (this.ph + v * dt / (2.1 * L)) % 1; this.t += dt;
    // limbs move in small jumps, like a stop-motion film, while the body glides
    if ((this.stop -= dt) > 0 && this.posed) return; this.stop = d > 5 ? 1 / 10 : 1 / 18; this.posed = true; this.pose(vx, vz, v, st.pitch, st.air);
  }
  pose(vx, vz, v, pitch, air) {
    const { rest: R, inv: I, len: N } = this.kit, b = this.B, cr = this.cr, run = clamp(v / 9, 0, 1), H = HOLD[this.k], set = (n, p, q) => { b[n].position.copy(p); b[n].quaternion.copy(q); }; let dx = 0, dz = 0; if (v > 0.2) { dx = vx / v; dz = vz / v; }
    const back = dz > 0.35 ? -1 : 1, want = v > 0.4 ? clamp(Math.atan2(-dx * back, -dz * back), -1.1, 1.1) : 0; this.leg += (want - this.leg) * 0.5; const bob = Math.sin(this.ph * Math.PI * 4) * 0.028 * run, hipY = 0.935 - 0.36 * cr - 0.05 * run + bob + (air ? 0.03 : 0), P = _a.set(0, hipY, 0.03 + 0.05 * cr).clone();
    const lean = 0.10 + 0.20 * run * back * Math.abs(dz) + 0.26 * cr, qP = new Q4().setFromAxisAngle(Y, this.leg * 0.55).multiply(_q.setFromAxisAngle(X, -lean * 0.45)); set('pelvis', P, qP);
    const up = (from, n, q) => _b.subVectors(R[n], R[from]).applyQuaternion(q).add(b[from].position).clone(), qS = new Q4().setFromAxisAngle(Y, this.leg * 0.25).multiply(_q.setFromAxisAngle(X, -lean * 0.8 + pitch * 0.22)); const pS = up('pelvis', 'spine', qP); set('spine', pS, qS);
    const side = H.shoulder ? 0.12 : this.k === 'pistol' ? 0.10 : 0.42, qC = new Q4().setFromAxisAngle(X, -lean * 0.8 + pitch * 0.55).multiply(_q.setFromAxisAngle(Y, -side)); const pC = up('spine', 'chest', qS); set('chest', pC, qC); const pH = up('chest', 'head', qC), qH = new Q4().setFromAxisAngle(X, pitch * 0.85 - 0.05); if (!H.shoulder && this.k !== 'pistol') qH.multiply(_q.setFromAxisAngle(Z, -0.12)); set('head', pH, qH);
    // ---------- legs ----------
    const lq = new Q4().setFromAxisAngle(Y, this.leg), fwd = new V3(0, 0, -1).applyQuaternion(lq); for (const [s, x, o] of [['L', -1, 0], ['R', 1, 0.5]]) {
      const hip = _b.subVectors(R['th' + s], R.pelvis).applyQuaternion(qP).add(P).clone(), f = (this.ph + o) % 1, ft = new V3(x * 0.125, 0.095, 0).applyQuaternion(lq); let toe = 0; if (v > 0.25 && !air) { const u = f < 0.5 ? f * 2 : (f - 0.5) * 2, st = f < 0.5; const off = st ? lerp(0.5, -0.5, u) : lerp(-0.5, 0.5, u * u * (3 - 2 * u)); ft.x += dx * off * this.L; ft.z += dz * off * this.L; ft.y += st ? 0 : Math.sin(u * Math.PI) * (0.10 + 0.26 * run); toe = st ? sm(0.6, 1, u) * 0.5 : lerp(0.6, -0.35, u); toe *= run * back; } else if (air) { ft.y += 0.20 + (s === 'L' ? 0.16 : 0); ft.z += s === 'L' ? -0.16 : 0.16; toe = 0.5; } else { ft.z += (s === 'L' ? -0.13 : 0.15) * (0.6 + cr); if (cr > 0.5 && s === 'R') { ft.y += 0.05; toe = 0.9; } }
      const pole = _c.copy(fwd).addScaledVector(X, x * 0.12).clone(), kn = reach(hip, ft, N.th, N.sh, pole, new V3()); basis(_a.subVectors(kn, hip).normalize(), pole, _q).multiply(I['th' + s]); set('th' + s, hip, _q); basis(_a.subVectors(ft, kn).normalize(), pole, _q2).multiply(I['sh' + s]); set('sh' + s, kn, _q2); set('ft' + s, ft, _q.setFromAxisAngle(X, toe).premultiply(lq));
    }
    // ---------- the gun, then both arms reach for it ----------
    const aim = new Q4().setFromAxisAngle(X, pitch), g = this.gun, piv = _c.copy(R.head).sub(R.chest).multiplyScalar(0.55).applyQuaternion(qC).add(pC).clone(), rl = Math.sin(clamp(this.rl, 0, 1) * Math.PI); _a.set(H.shoulder ? 0.185 : this.k === 'pistol' ? 0.03 : 0.115, H.shoulder ? 0.045 : -0.045 - 0.05 * cr * 0, -(H.shoulder ? 0.12 : this.k === 'pistol' ? 0.52 : 0.10 + H.reach) + this.rec * 0.06).applyQuaternion(aim).add(piv); g.position.copy(_a); g.position.y -= rl * 0.10; g.quaternion.copy(aim).multiply(_q.setFromAxisAngle(X, rl * 0.5 + this.rec * 0.10)).multiply(_q2.setFromAxisAngle(Z, rl * 0.5));
    for (const [s, x] of [['L', -1], ['R', 1]]) { const sh = _b.subVectors(R['ua' + s], R.chest).applyQuaternion(qC).add(pC).clone(), t = s === 'R' ? _a.set(0.012, -0.045, 0.045) : _a.set(H.left[0] - (H.up ? 0.02 : 0.012), H.left[1] - (H.up ? 0.045 : 0.045), H.left[2] + 0.035); if (s === 'L' && rl > 0) t.lerp(_f.set(H.mag[0], H.mag[1] - 0.16, H.mag[2] + 0.06), rl); const w = t.clone().applyQuaternion(g.quaternion).add(g.position), hand = w.clone(); w.addScaledVector(_c.subVectors(sh, w).normalize(), 0.055); const pole = new V3(x * 0.75, -1, 0.35), el = reach(sh, w, N.ua, N.fa, pole, new V3()); basis(_a.subVectors(el, sh).normalize(), pole, _q).multiply(I['ua' + s]); set('ua' + s, sh, _q); basis(_a.subVectors(w, el).normalize(), pole, _q2).multiply(I['fa' + s]); set('fa' + s, el, _q2); basis(_a.subVectors(hand, w).normalize(), pole, _q).multiply(I['ha' + s]); set('ha' + s, w, _q); }
  }
  muzzle(out) { const m = HOLD[this.k].muzzle; return this.gun.localToWorld(out.set(...m)); }
  // a stiff copy in the pose it had, for when he is knocked over like any toy
  freeze() {
    const g = new THREE.BufferGeometry(), src = (this.far.visible ? this.far : this.near), a = src.geometry.attributes, n = a.position.count, gg = this.gun.geometry, m = gg.attributes.position.count, P = new Float32Array((n + m) * 3), N = new Float32Array((n + m) * 3), S = new Float32Array(n + m), c = new V3(0, 0.95, 0); this.root.updateMatrixWorld(true); this.sk.update(); const M = this.kit.J.bones.map((b, i) => new THREE.Matrix4().compose(this.sk.bones[i].position, this.sk.bones[i].quaternion, new V3(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(-b[2], -b[3], -b[4]))), p = new V3(), q = new V3(), nn = new V3();
    for (let i = 0; i < n; i++) { p.set(0, 0, 0); q.set(0, 0, 0); for (let k = 0; k < 4; k++) { const w = a.skinWeight.getComponent(i, k); if (!w) continue; const mt = M[a.skinIndex.getComponent(i, k)]; p.addScaledVector(_a.fromBufferAttribute(a.position, i).applyMatrix4(mt), w); q.addScaledVector(nn.fromBufferAttribute(a.normal, i).transformDirection(mt), w); } p.sub(c).toArray(P, i * 3); q.normalize().toArray(N, i * 3); S[i] = a.shut.getX(i); }
    for (let i = 0; i < m; i++) { p.fromBufferAttribute(gg.attributes.position, i).applyQuaternion(this.gun.quaternion).add(this.gun.position).sub(c).toArray(P, (n + i) * 3); nn.fromBufferAttribute(gg.attributes.normal, i).applyQuaternion(this.gun.quaternion).toArray(N, (n + i) * 3); S[n + i] = gg.attributes.shut.getX(i); }
    const I = new Uint32Array(src.geometry.index.count + gg.index.count); I.set(src.geometry.index.array); for (let i = 0; i < gg.index.count; i++) I[src.geometry.index.count + i] = gg.index.array[i] + n; g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('shut', new THREE.BufferAttribute(S, 1)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const o = new THREE.Group(), me = new THREE.Mesh(g, this.kit.plastic('#ffffff', { seam: 'y' })); me.material.color.copy(this.mat.color); me.castShadow = me.receiveShadow = true; me.scale.setScalar(K); o.add(me); o.position.copy(this.root.position).addScaledVector(Y, 0.95 * K); o.quaternion.copy(this.root.quaternion); o.userData.free = () => { g.dispose(); this.kit.G.dropMat(me.material); }; return o;
  }
  dispose() { this.root.removeFromParent(); for (const m of [this.mat, this.gmat]) this.kit.G.dropMat(m); }
}

// Your own hands and gun. Drawn a few times larger and further away than they are, which looks the same and keeps them crisp.
export class Hands {
  constructor(kit, color, parent) {
    this.kit = kit; this.root = new THREE.Group(); this.root.visible = false; parent.add(this.root); const A = this.a = kit.plastic(color), g = this.g = kit.plastic(color, { dark: 0.60 }); this.body = new THREE.Group(); this.root.add(this.body); this.gun = new THREE.Mesh(kit.geo.pistol, g); this.R = new THREE.Mesh(kit.geo.handR, A); this.Lh = new THREE.Mesh(kit.geo.handL, A); this.Lg = new THREE.Mesh(kit.geo.handR, kit.plastic(color)); this.Lg.scale.x = -1; this.Lg.material.side = THREE.DoubleSide; this.shell = new THREE.Mesh(kit.geo.shell, A); this.shell.position.set(0, B + 0.030, -0.455); this.gun.add(this.shell);
    this.body.add(this.gun, this.R, this.Lh, this.Lg); for (const m of [this.gun, this.R, this.Lh, this.Lg, this.shell]) m.frustumCulled = false; this.k = 'pistol'; this.bob = 0; this.kick = 0; this.kv = 0; this.sw = new V3(); this.ads = 0; this.up = 0; this.land = 0; this.t = 0; this.run = 0; this.SC = 9;
  }
  color(c) { this.a.color.copy(tone(c)); this.Lg.material.color.copy(tone(c)); this.g.color.copy(tone(c, 0.60)); }
  hold(k) { this.k = k; this.gun.geometry = this.kit.geo[k]; this.up = 1; this.shell.visible = k === 'bazooka'; }
  fire(k) { this.kv += k; }
  // st: speed (0 to 1.5), ground, ads (0 to 1), look [dx, dy], reload (0 to 1), dt
  update(dt, st, camera) {
    const H = HOLD[this.k], r = this.root; r.position.copy(camera.position); r.quaternion.copy(camera.quaternion); r.scale.setScalar(K * this.SC); this.t += dt; const a = this.ads = st.ads, k = 1 - a * 0.88; this.up = Math.max(0, this.up - dt * 3.6); this.land = Math.max(0, this.land - dt * 4); this.run += ((st.sprint ? 1 : 0) - this.run) * Math.min(1, dt * 9); this.kv += (-this.kick * 420 - this.kv * 26) * dt; this.kick += this.kv * dt; this.bob = st.bob;
    this.sw.x += (clamp(-st.look[0] * 0.9, -0.05, 0.05) - this.sw.x) * Math.min(1, dt * 10); this.sw.y += (clamp(st.look[1] * 0.9, -0.05, 0.05) - this.sw.y) * Math.min(1, dt * 10); const b = this.bob * Math.PI * 2, sp = Math.min(1, st.speed) * k, rl = st.reload, dip = rl > 0 ? sm(0, 0.18, rl) * (1 - sm(0.80, 1, rl)) : 0, e = this.up * this.up;
    const g = this.body; g.position.set(lerp(H.hip[0], -H.sight[0], a) + Math.cos(b * 0.5) * 0.010 * sp + this.sw.x * k, lerp(H.hip[1], -H.sight[1], a) - Math.abs(Math.sin(b * 0.5)) * 0.012 * sp + this.sw.y * k - dip * 0.09 - e * 0.30 - this.land * 0.03 + Math.sin(this.t * 1.6) * 0.0016 * k - this.run * 0.05, lerp(H.hip[2], H.ads, a) + this.kick * 0.9 + this.run * 0.05);
    g.rotation.set(this.kick * (1.4 - a * 0.9) + dip * 0.42 - e * 0.9 + this.sw.y * 1.2 * k - this.run * 0.30, (0.035 + this.sw.x * 1.6) * k + this.run * 0.55 + dip * 0.12, this.sw.x * 1.5 * k + dip * 0.45 + this.run * 0.18, 'YXZ');
    // the left hand: under the barrel, on a second grip, or fetching a new magazine
    const up = !!H.up, L = up ? this.Lg : this.Lh; this.Lh.visible = !up; this.Lg.visible = up; L.position.set(...H.left); L.rotation.set(0, 0, 0); if (this.k === 'pistol') { L.rotation.set(0.10, 0.35, -0.10); } if (this.k === 'mg') L.position.y -= 0.006; const f = rl > 0 ? sm(0.14, 0.34, rl) * (1 - sm(0.62, 0.80, rl)) : 0; if (f) { L.position.lerp(_a.set(H.mag[0] - 0.02, H.mag[1] - 0.16 * sm(0.3, 0.45, rl) * (1 - sm(0.48, 0.62, rl)) - 0.02, H.mag[2]), f); L.rotation.z -= f * 0.4; } if (st.pump) { const p = Math.sin(clamp(st.pump, 0, 1) * Math.PI); if (this.k === 'shotgun') L.position.z += p * 0.09; else if (this.k === 'sniper') g.rotation.z += p * 0.16; }
    if (this.k === 'bazooka') this.shell.visible = st.ammo > 0 || rl > 0.55;
  }
  muzzle(camera, out) { const m = HOLD[this.k].muzzle, g = this.body; out.set(...m).applyQuaternion(g.quaternion).add(g.position).multiplyScalar(K).applyQuaternion(camera.quaternion).add(camera.position); return out; }
  dispose() { this.root.removeFromParent(); for (const m of [this.a, this.g, this.Lg.material]) this.kit.G.dropMat(m); }
}
