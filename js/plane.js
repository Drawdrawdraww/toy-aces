// The planes: die-cast warbirds with paint that chips and burns, parts that tear off, and an arcade flight model.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lit } from './shaders.js?v=29';
import { loadGLB, loadTex } from './world.js?v=29';
import { lodReady, lightGeometry } from './lod.js?v=29';

export const COLORS = ['#e2412f', '#2f7fd6', '#f2b22a', '#3fa55a', '#8e4fd1', '#f06aa1', '#1fb5b0', '#f4efe6'];
// K sets the plane's size and speed relative to the house: smaller, slower planes make the house feel bigger.
export const K = 0.5;
export const PLANE_RADIUS = 0.13 * K;
const SCALE = 0.1 * K;
// The three planes. hp: hull. v, acc, turn, dmg: against the fighter. boost: how fast the tank refills. r, hit: size when touching things and when shot at.
// props: where each propeller sits and its size. guns, exh, tip: x (mirrored), y, z of the muzzles, exhausts and wing tips, in plane lengths.
export const TYPES = {
  racer: { name: 'Racer', line: 'Fast and nimble, thin hull', hp: 70, v: 1.2, acc: 1.4, turn: 1.16, dmg: 0.9, boost: 1.45, r: 0.92, hit: 0.092, scale: 0.98, props: [[0, 0, -1.735, 0.74, 1.32]], key: [0, 0.30, 0.98], guns: [0.055, -0.010, -0.084], exh: [0.030, 0.010, -0.09], tip: [0.119, -0.008, 0], stars: [5, 5, 2, 3] },
  fighter: { name: 'Fighter', line: 'Good at everything', hp: 100, v: 1, acc: 1, turn: 1, dmg: 1, boost: 1, r: 1, hit: 0.1, scale: 1, props: [[0, 0, -1.45, 1, 1]], key: [0, 0.33, 0.86], guns: [0.075, -0.012, -0.088], exh: [0.04, 0.01, -0.05], tip: [0.172, -0.007, 0], stars: [3, 4, 3, 3] },
  bomber: { name: 'Bomber', line: 'Slow, tough, starts with 2 mines', hp: 170, v: 0.84, acc: 0.8, turn: 0.84, dmg: 1.35, boost: 0.8, r: 1.3, hit: 0.13, scale: 1.12, props: [[-0.92, 0.045, -1.30, 0.86, 0.86], [0.92, 0.045, -1.30, 0.86, 0.86]], key: [0, 0.37, 1.24], guns: [0.012, -0.026, -0.215], exh: [0.122, 0, -0.05], tip: [0.236, 0.022, -0.01], stars: [2, 2, 5, 5] },
};
export const PARTS = ['body', 'wingL', 'wingR', 'tail', 'prop'];
const DET = { chrome: [0.62, 0.62, 0.62, 0.26, 1], dark: [0.035, 0.035, 0.04, 0.45, 0.6], rubber: [0.016, 0.016, 0.016, 0.8, 0], skin: [0.72, 0.46, 0.32, 0.5, 0], brass: [0.8, 0.56, 0.22, 0.25, 1], leather: [0.13, 0.06, 0.028, 0.55, 0], prop: [0.05, 0.05, 0.055, 0.35, 0.5] };

let kit = null; // shared geometry and textures
export async function loadPlaneKit(Q) {
  const [glb, c, mrt, n] = await Promise.all([loadGLB('plane/plane.glb'), loadTex('plane/plane_c', { repeat: false, full: true }), loadTex('plane/plane_mrt', { srgb: false, repeat: false, full: true }), loadTex('plane/plane_n', { srgb: false, repeat: false })]);
  const [racer, bomber] = await Promise.all([loadGLB('plane/racer.glb'), loadGLB('plane/bomber.glb')]);
  kit = { Q, c, mrt, n, geo: {}, far: {} }; await lodReady; for (const [t, g] of [['fighter', glb], ['racer', racer], ['bomber', bomber]]) readPlane(t, g); kit.disc = discTexture(); return kit;
}
function readPlane(type, glb) {
  const parts = {}; glb.scene.updateMatrixWorld(true);
  glb.scene.traverse(o => {
    if (!o.isMesh) return; const [part, mat] = (o.userData.name || o.parent.userData.name || o.name).split('|'), src = o.geometry, g = new THREE.BufferGeometry(), v = new THREE.Vector3(), N = src.attributes.position.count;
    const p = new Float32Array(N * 3), q = new Float32Array(N * 3), uv = new Float32Array(N * 2), rm = new Float32Array(N * 4), col = new Float32Array(N * 3), nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld), d = DET[mat] || [1, 1, 1, 0.1, 0];
    for (let i = 0; i < N; i++) { v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(o.matrixWorld).toArray(p, i * 3); v.fromBufferAttribute(src.attributes.normal, i).applyMatrix3(nm).normalize().toArray(q, i * 3); uv[i * 2] = src.attributes.uv.getX(i); uv[i * 2 + 1] = src.attributes.uv.getY(i); rm.set([d[3], d[4], 0, 0], i * 4); col.set(d.slice(0, 3), i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); if (mat === 'paint') g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); else { g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('_rm', new THREE.BufferAttribute(rm, 4)); } g.setIndex(src.index.clone());
    const key = part + (mat === 'paint' ? ':paint' : mat === 'glass' ? ':glass' : ':det'); (parts[key] ||= []).push(g);
  });
  const G = kit.geo[type] = Object.fromEntries(Object.entries(parts).map(([k, L]) => [k, L.length > 1 ? mergeGeometries(L) : L[0]]));
  kit.far[type] = Object.fromEntries(Object.entries(G).filter(([k]) => !k.endsWith(':glass')).map(([k, g]) => [k, g.index && lightGeometry(g, 0.22, 0.02, 200)]));
}
function discTexture() { // spinning propeller: blurred blades with bright tips
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), im = x.createImageData(256, 256);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const dx = i - 127.5, dy = j - 127.5, r = Math.hypot(dx, dy) / 128, a = Math.atan2(dy, dx), b = Math.pow(0.5 + 0.5 * Math.cos(a * 3), 5), edge = Math.max(0, Math.min(1, (1 - r) * 30)) * Math.min(1, r * 6), tip = r > 0.88 ? 1 : 0, k = (j * 256 + i) * 4, al = edge * (0.10 + b * 0.38); im.data[k] = tip ? 235 : 34; im.data[k + 1] = tip ? 190 : 34; im.data[k + 2] = tip ? 60 : 38; im.data[k + 3] = al * 255 * (tip ? 0.75 : 1); }
  x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function makePlaneMesh(color, addDyn, type = 'fighter') {
  const { Q } = kit, T = TYPES[type], geo = kit.geo[type], far = kit.far[type], base = kit.geo.fighter, bfar = kit.far.fighter, U = { team: { value: new THREE.Color(color) }, hurtK: { value: 0 }, glowK: { value: 0 } };
  const Phys = Q === 'low' ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial;
  const paint = lit(new Phys({ map: kit.c, roughnessMap: kit.mrt, metalnessMap: kit.mrt, roughness: 1.05, metalness: 1, normalMap: Q === 'low' ? null : kit.n, normalScale: new THREE.Vector2(0.8, 0.8), ...(Q === 'low' ? {} : { clearcoat: 0.55, clearcoatRoughness: 0.12 }) }), {
    quality: Q, extraU: U, fPars: 'uniform vec3 team; uniform float hurtK, glowK; float hN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); vec4 h = fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+1.,vec2(127.1,311.7))))*43758.5); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }',
    // team colour goes on the paint only; damage burns and pits it
    fMap: `float tm = texture2D(roughnessMap, vRoughnessMapUv).r; diffuseColor.rgb *= mix(vec3(1.), team, tm); float bn = hN(vMapUv*9.)*.6 + hN(vMapUv*31.)*.4, burn = smoothstep(.98 - hurtK*.85, 1.12 - hurtK*.62, bn), pit = step(.975 - hurtK*.03, hN(vMapUv*170.))*step(.05, hurtK); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018,.015,.013), max(burn*.93, pit*.9));`,
    f: 'totalEmissiveRadiance += vec3(3.2,.75,.1)*smoothstep(.35,.5,burn)*(1. - smoothstep(.5,.72,burn))*glowK;' });
  const det = lit(new THREE.MeshStandardMaterial({ vertexColors: true }), { quality: Q, rm: true });
  const glass = lit(new THREE.MeshStandardMaterial({ color: '#a8c4cc', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }), { quality: Q });
  for (const m of [paint, det, glass]) addDyn(m);
  const lod = [], root = new THREE.Group(), body = new THREE.Group(); body.scale.setScalar(SCALE * T.scale); root.add(body); const parts = {}, props = [], discs = [];
  // the propeller and the wind-up key are the same on every plane
  const fill = (n, src, g0, f0) => { const g = new THREE.Group(); body.add(g); parts[n] = g; for (const [s, m] of [['paint', paint], ['det', det]]) if (g0[src + ':' + s]) { const q = new THREE.Mesh(g0[src + ':' + s], m); q.castShadow = q.receiveShadow = true; g.add(q); if (f0[src + ':' + s]) lod.push([q, q.geometry, f0[src + ':' + s]]); } return g; };
  for (const n of ['body', 'wingL', 'wingR', 'tail']) fill(n, n, geo, far); fill('key', 'key', base, bfar).position.set(...T.key);
  { const q = new THREE.Mesh(geo['canopy:glass'], glass); q.renderOrder = 4; parts.body.add(q); }
  T.props.forEach(([x, y, z, k, kz], i) => { const g = fill('prop' + i, 'prop', base, bfar); g.position.set(x, y, z); g.scale.set(k, k, kz); props.push(g); const disc = new THREE.Mesh(new THREE.CircleGeometry(0.86 * k, 40), new THREE.MeshBasicMaterial({ map: kit.disc, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.8 })); disc.position.set(x, y, z - 0.07 * kz); disc.renderOrder = 6; body.add(disc); discs.push(disc); });
  root.userData = { lod, parts, props, discs, key: parts.key, body, U, mats: [paint, det, glass], type };
  return root;
}

// ---------- flight model ----------
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _wy = new THREE.Vector3(0, 1, 0);
export const SPEED = { min: 1.1 * K, max: 4.2 * K };

export class Plane {
  constructor(id, name, color, addDyn, type = 'fighter') {
    this.id = id; this.name = name; this.color = color; this.addDyn = addDyn; this.type = type in TYPES ? type : 'fighter'; this.T = TYPES[this.type]; this.hpMax = this.T.hp;
    this.team = 0; this.big = 1; this.small = 0; this.size = 1; this.shield = 0; this.pace = 1; // big: a boss is larger. small and shield: seconds left of a power-up
    this.mesh = makePlaneMesh(color, addDyn, this.type);
    this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.vel = new THREE.Vector3();
    this.speed = 3; this.throttle = 0.6; this.hp = 100; this.alive = false; this.firing = false; this.inv = 0; this.boost = 0; this.boosting = false;
    this.ang = new THREE.Vector3(); this.shake = new THREE.Vector3(); // pitch, yaw, roll rates; hit wobble
    this.lastHitBy = null; this.lastHitTime = -99; this.respawnAt = 0;
    this.kills = 0; this.deaths = 0;
    this.buf = []; // remote interpolation buffer
    this.smokeT = 0; this.gunSide = 0; this.fireCd = 0; this.remoteFireCd = 0; this.burnFx = 0;
  }
  get radius() { return Math.min(0.13, PLANE_RADIUS * this.T.r * this.size); }
  get hitR() { return this.T.hit * this.size; }
  // swap to another kind of plane; hands back the old model so it can be thrown away
  setType(type) { if (!(type in TYPES) || type === this.type) return null; const old = this.mesh; this.type = type; this.T = TYPES[type]; this.hpMax = this.T.hp; this.mesh = makePlaneMesh(this.color, this.addDyn, type); this.mesh.visible = false; this.far = undefined; old.parent?.add(this.mesh); return old; }
  setColor(c) { this.color = c; this.mesh.userData.U.team.value.set(c); }
  // far planes use a lighter shape
  detail(eye) { const far = this.mesh.position.distanceTo(eye) > (this.far ? 1.7 : 1.9); if (far !== this.far) { this.far = far; for (const [m, a, b] of this.mesh.userData.lod) m.geometry = far ? b : a; } }
  forward(out = _f) { return out.set(0, 0, -1).applyQuaternion(this.quat); }
  spawn(p, lookAt) {
    this.pos.copy(p);
    const m = new THREE.Matrix4().lookAt(p, lookAt, _wy); this.quat.setFromRotationMatrix(m);
    this.speed = 2.4 * K; this.throttle = 0.45; this.hp = this.hpMax; this.shield = this.small = 0; this.size = this.big; this.knock = null; this.alive = true; this.inv = 2.5; this.ang.set(0, 0, 0); this.boost = 1; this.boosting = false;
    this.lastHitBy = null; this.mesh.userData.U.hurtK.value = 0;
  }
  bank() { _r.set(1, 0, 0).applyQuaternion(this.quat); _u.set(0, 1, 0).applyQuaternion(this.quat); return Math.atan2(_r.y, _u.y); }
  // input: {pitch, roll, yaw, throttleDelta|throttle, assist, boost}
  step(inp, dt) {
    const T = this.T, sp = T.v * this.pace, tk = T.turn * (this.small > 0 ? 1.25 : 1);
    if (this.shield > 0) this.shield -= dt; if (this.small > 0) this.small -= dt;
    if (inp.throttle !== undefined) this.throttle = inp.throttle; else this.throttle = THREE.MathUtils.clamp(this.throttle + (inp.throttleDelta || 0) * dt * 0.6, 0, 1);
    // boost: a short burst of extra speed from a tank that refills
    this.boosting = !!inp.boost && this.boost > (this.boosting ? 0 : 0.15); this.boost = THREE.MathUtils.clamp(this.boost + (this.boosting ? -dt / 2.2 : dt * T.boost / 9), 0, 1);
    const fwd = this.forward(new THREE.Vector3());
    const bank = this.bank(), nose = Math.asin(THREE.MathUtils.clamp(fwd.y, -1, 1));
    let rollRate, pitchIn = inp.pitch;
    if (inp.assist) {
      // the stick asks for a bank angle; let go and the wings level out
      // pulling while rolling banks harder, for a tight break turn
      const want = -inp.roll * (0.85 + 0.4 * Math.max(0, inp.pitch) * Math.abs(inp.roll)); rollRate = THREE.MathUtils.clamp((want - bank) * 3, -2.4, 2.4);
      // let go of pitch and the nose eases back to level
      if (Math.abs(pitchIn) < 0.08) pitchIn = THREE.MathUtils.clamp(-nose * 1.6, -0.6, 0.6);
    } else rollRate = -inp.roll * 2.4;
    const ctrl = THREE.MathUtils.clamp((this.speed - 0.6 * K) / (2.0 * K), 0.3, 1); // controls get soft when slow
    const target = _v.set(pitchIn * 1.5 * ctrl * tk, -inp.yaw * 0.6 * ctrl, rollRate * ctrl * tk);
    this.ang.lerp(target, 1 - Math.exp(-4 * dt));
    _e.set(this.ang.x * dt, this.ang.y * dt, this.ang.z * dt, 'XYZ');
    this.quat.multiply(_q.setFromEuler(_e));
    // banked planes turn
    const turn = Math.sin(bank) * 1.35 * tk * Math.max(0, Math.cos(nose));
    this.quat.premultiply(_q.setFromAxisAngle(_wy, turn * dt * ctrl));
    // pull the nose down a little when stalling
    if (this.speed < 1.4 * K) { _r.set(1, 0, 0).applyQuaternion(this.quat); this.quat.premultiply(_q.setFromAxisAngle(_r, -(1.4 * K - this.speed) / K * 0.8 * dt)); }
    this.quat.normalize();
    const tgt = (SPEED.min + this.throttle * (SPEED.max - SPEED.min) + (this.boosting ? 2.0 * K : 0)) * sp;
    this.speed += (tgt - this.speed) * (this.boosting ? 2.6 : 0.9) * T.acc * dt - fwd.y * 3.0 * K * dt;
    this.speed = THREE.MathUtils.clamp(this.speed, 0.7 * K, 7 * K);
    this.vel.copy(fwd).multiplyScalar(this.speed);
    this.vel.y -= Math.max(0, 1.3 * K - this.speed) * 0.7;
    this.pos.addScaledVector(this.vel, dt);
    if (this.knock) { this.pos.addScaledVector(this.knock, dt); this.knock.multiplyScalar(Math.exp(-3.2 * dt)); this.quat.multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), this.knock.length() * 5 * dt)); if (this.knock.length() < 0.06) this.knock = null; } // batted out of the air
    if (this.inv > 0) this.inv -= dt;
  }
  jolt(k = 1) { this.shake.set((Math.random() - 0.5) * 0.5 * k, (Math.random() - 0.5) * 0.3 * k, (Math.random() - 0.5) * 0.9 * k); }
  // write pose to mesh, spin prop
  sync(dt, t = 0) {
    this.shake.multiplyScalar(Math.exp(-6 * dt)); const e = Math.sin(t * 40);
    const want = this.big * (this.small > 0 ? 0.42 : 1); this.size += (want - this.size) * Math.min(1, dt * 7); this.mesh.scale.setScalar(this.size); this.mesh.position.copy(this.pos); this.mesh.quaternion.copy(this.quat).multiply(_q.setFromEuler(_e.set(this.shake.x * e + Math.sin(t * 2.1 + this.gunSide) * 0.006, this.shake.y * e, this.shake.z * e + Math.sin(t * 1.7) * 0.012)));
    const ud = this.mesh.userData, rate = 26 + this.throttle * 50 + (this.boosting ? 30 : 0); for (const q of ud.props) q.rotation.z += dt * rate; ud.key.rotation.y += dt * (1.5 + this.throttle * 3);
    for (const d of ud.discs) { d.rotation.z -= dt * (rate * 0.31); d.material.opacity = 0.65 + this.throttle * 0.35; }
    ud.U.hurtK.value += (THREE.MathUtils.clamp(1 - this.hp / this.hpMax, 0, 1) - ud.U.hurtK.value) * Math.min(1, dt * 5); ud.U.glowK.value = this.hp < this.hpMax * 0.45 ? 0.6 + 0.4 * Math.sin(t * 13) : 0;
    this.mesh.visible = this.alive && !(this.inv > 0 && Math.floor(this.inv * 10) % 2 === 0 && this.inv < 2.4);
  }
  packState() {
    const p = this.pos, q = this.quat, r = v => Math.round(v * 1000) / 1000;
    const st = [r(p.x), r(p.y), r(p.z), r(q.x), r(q.y), r(q.z), r(q.w), r(this.speed), r(this.throttle), Math.round(this.hp), this.alive ? 1 : 0, (this.firing ? 1 : 0) + (this.boosting ? 2 : 0) + (this.shield > 0 ? 4 : 0) + (this.small > 0 ? 8 : 0), this.inv > 0 ? 1 : 0];
    if (this.firing && this.aimDir) st.push(r(this.aimDir.x), r(this.aimDir.y), r(this.aimDir.z)); // where locked guns point
    return st;
  }
  pushRemote(s, now) {
    this.buf.push({ t: now, p: new THREE.Vector3(s[0], s[1], s[2]), q: new THREE.Quaternion(s[3], s[4], s[5], s[6]), s });
    if (this.buf.length > 30) this.buf.shift();
  }
  interpolate(now, delay = 0.12) {
    const b = this.buf; if (!b.length) return;
    const rt = now - delay;
    let i = b.length - 1; while (i > 0 && b[i - 1].t > rt) i--;
    const a = b[Math.max(0, i - 1)], c = b[i];
    const last = b[b.length - 1].s;
    if (c.t <= rt || a === c) { // ahead of data: extrapolate a little
      const dtx = Math.min(rt - c.t, 0.25);
      this.pos.copy(c.p); this.quat.copy(c.q);
      if (c.s[10]) this.pos.addScaledVector(_v.set(0, 0, -1).applyQuaternion(c.q), c.s[7] * dtx);
    } else {
      const k = THREE.MathUtils.clamp((rt - a.t) / (c.t - a.t), 0, 1);
      this.pos.lerpVectors(a.p, c.p, k); this.quat.slerpQuaternions(a.q, c.q, k);
    }
    this.speed = last[7]; this.throttle = last[8]; this.hp = last[9]; this.firing = !!(last[11] & 1); this.boosting = !!(last[11] & 2); this.shield = last[11] & 4 ? 1 : 0; this.small = last[11] & 8 ? 1 : 0; this.inv = last[12] ? 1 : 0;
    this.aimDir = last.length >= 16 ? (this.aimDir || new THREE.Vector3()).set(last[13], last[14], last[15]) : null;
    this.vel.set(0, 0, -1).applyQuaternion(this.quat).multiplyScalar(this.speed);
    this.remoteAlive = !!last[10];
  }
  at(o, side, out) { const k = K * this.T.scale * this.size; return out.set((side ? o[0] : -o[0]) * k, o[1] * k, o[2] * k).applyQuaternion(this.quat).add(this.pos); }
  gunMuzzle(side, out) { return this.at(this.T.guns, side, out); }
  exhaust(side, out) { return this.at(this.T.exh, side, out); }
  wingTip(side, out) { return this.at(this.T.tip, side, out); }
}
