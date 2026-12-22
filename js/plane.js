// Toy plane model and arcade flight model.
import * as THREE from 'three';

export const COLORS = ['#e2412f', '#2f7fd6', '#f2b22a', '#3fa55a', '#8e4fd1', '#f06aa1', '#1fb5b0', '#f4efe6'];
// K sets the plane's size and speed relative to the house: smaller, slower planes make the house feel bigger.
export const K = 0.5;
export const PLANE_RADIUS = 0.13 * K;

const _shapes = {};
function roundedWing(span, chord, tip, sweep = 0) {
  const s = new THREE.Shape(), h = span / 2, c = chord / 2, t = tip / 2;
  s.moveTo(-h + t, -c + sweep);
  s.lineTo(h - t, -c + sweep);
  s.quadraticCurveTo(h, -c + sweep, h, 0 + sweep / 2);
  s.quadraticCurveTo(h, c, h - t, c);
  s.lineTo(-h + t, c);
  s.quadraticCurveTo(-h, c, -h, sweep / 2);
  s.quadraticCurveTo(-h, -c + sweep, -h + t, -c + sweep);
  return s;
}
function roundelTexture(color) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#f7f2e8'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill();
  x.fillStyle = '#1c1c1c'; x.beginPath(); x.arc(64, 64, 44, 0, 7); x.fill();
  x.fillStyle = color; x.beginPath(); x.arc(64, 64, 34, 0, 7); x.fill();
  x.fillStyle = '#f7f2e8'; x.beginPath(); x.moveTo(64, 38); for (let i = 1; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 11 : 26; x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makePlaneMesh(color, quality = 'high') {
  const lo = quality === 'low';
  const Paint = lo ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial;
  const paint = new Paint({ color, roughness: 0.32, metalness: 0, ...(lo ? {} : { clearcoat: 1, clearcoatRoughness: 0.12 }) });
  const cream = new Paint({ color: '#f5efe2', roughness: 0.35, ...(lo ? {} : { clearcoat: 0.8, clearcoatRoughness: 0.15 }) });
  const metal = new THREE.MeshStandardMaterial({ color: '#3a3a3c', metalness: 0.8, roughness: 0.35 });
  const rubber = new THREE.MeshStandardMaterial({ color: '#151515', roughness: 0.8 });
  const glass = new (lo ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial)({ color: '#203348', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.55, ...(lo ? {} : { clearcoat: 1 }) });
  const woodM = new THREE.MeshStandardMaterial({ color: '#6b4325', roughness: 0.5 });

  const root = new THREE.Group();
  const body = new THREE.Group(); body.scale.setScalar(0.1 * K); root.add(body);
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !lo; m.receiveShadow = !lo; body.add(m); return m; };

  // fuselage (lathe along Y, turned to point the nose at -Z)
  const prof = [[0.0, -1.55], [0.1, -1.5], [0.2, -1.0], [0.3, -0.4], [0.37, 0.2], [0.39, 0.6], [0.37, 0.95], [0.0, 0.96]].map(([r, y]) => new THREE.Vector2(r, y));
  const fg = new THREE.LatheGeometry(prof, 32); fg.rotateX(-Math.PI / 2); add(fg, paint);
  const cowl = new THREE.CylinderGeometry(0.33, 0.38, 0.4, 32, 1, true); cowl.rotateX(-Math.PI / 2); add(cowl, metal, 0, 0, -1.15);
  const sp = new THREE.ConeGeometry(0.17, 0.38, 24); sp.rotateX(-Math.PI / 2); add(sp, cream, 0, 0, -1.48);
  const ring = new THREE.TorusGeometry(0.29, 0.035, 8, 32); add(ring, cream, 0, 0, 0.75);
  // wings
  const wingGeo = new THREE.ExtrudeGeometry(roundedWing(3.3, 0.8, 0.55, 0.1), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 3, curveSegments: 10 });
  wingGeo.rotateX(Math.PI / 2); wingGeo.translate(0, 0, 0);
  const wing = add(wingGeo, paint, 0, -0.14, -0.15); wing.rotation.z = 0;
  // wing tips
  for (const sx of [-1, 1]) { const tip = new THREE.BoxGeometry(0.35, 0.09, 0.78); const m = add(tip, cream, sx * 1.48, -0.16, -0.15); m.scale.set(1, 1, 1); }
  // roundels
  const rt = roundelTexture(color), rm = new THREE.MeshBasicMaterial({ map: rt, transparent: true, toneMapped: true, color: '#cfcfcf' });
  for (const sx of [-1, 1]) { const r = new THREE.Mesh(new THREE.CircleGeometry(0.26, 24), rm); r.rotation.x = -Math.PI / 2; r.position.set(sx * 1.05, -0.08, -0.13); body.add(r); }
  // tailplane and fin
  const tp = new THREE.ExtrudeGeometry(roundedWing(1.35, 0.45, 0.3), { depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
  tp.rotateX(Math.PI / 2); add(tp, paint, 0, 0.02, 1.3);
  const finShape = new THREE.Shape(); finShape.moveTo(0, 0); finShape.lineTo(0.55, 0); finShape.quadraticCurveTo(0.5, 0.55, 0.25, 0.62); finShape.quadraticCurveTo(0.05, 0.6, 0, 0);
  const fin = new THREE.ExtrudeGeometry(finShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
  fin.rotateY(-Math.PI / 2); fin.translate(0.02, 0.08, 1.0); add(fin, cream);
  const finStripe = new THREE.BoxGeometry(0.07, 0.12, 0.42); add(finStripe, paint, 0, 0.45, 1.27);
  // canopy and pilot
  const can = new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2); can.scale(0.25, 0.26, 0.5); add(can, glass, 0, 0.28, -0.05);
  add(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshStandardMaterial({ color: '#6b4a32', roughness: 0.7 }), 0, 0.42, 0.02);
  add(new THREE.BoxGeometry(0.24, 0.05, 0.05), metal, 0, 0.44, -0.1);
  // landing gear
  for (const sx of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 8), metal, sx * 0.55, -0.38, -0.3).rotation.z = sx * 0.15;
    const w = add(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 20), rubber, sx * 0.6, -0.58, -0.3); w.rotation.z = Math.PI / 2;
    const g = add(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 8), metal, sx * 0.75, -0.12, -0.62); g.rotation.x = Math.PI / 2; // gun barrels
  }
  // propeller
  const prop = new THREE.Group(); prop.position.set(0, 0, -1.6); body.add(prop);
  for (const a of [0, Math.PI]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.75, 0.03), woodM); b.position.y = 0.38; const arm = new THREE.Group(); arm.rotation.z = a; b.rotation.y = 0.35; arm.add(b); b.castShadow = !lo; prop.add(arm); }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.78, 32), new THREE.MeshBasicMaterial({ color: '#d8c8b0', transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide }));
  disc.position.set(0, 0, -1.62); body.add(disc);

  root.userData = { prop, disc, paint, body };
  return root;
}

// ---------- flight model ----------
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _wy = new THREE.Vector3(0, 1, 0);
export const SPEED = { min: 1.1 * K, max: 4.2 * K };

export class Plane {
  constructor(id, name, color, quality) {
    this.id = id; this.name = name; this.color = color;
    this.mesh = makePlaneMesh(color, quality);
    this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.vel = new THREE.Vector3();
    this.speed = 3; this.throttle = 0.6; this.hp = 100; this.alive = false; this.firing = false; this.inv = 0;
    this.ang = new THREE.Vector3(); // pitch, yaw, roll rates
    this.lastHitBy = null; this.lastHitTime = -99; this.respawnAt = 0;
    this.kills = 0; this.deaths = 0;
    this.buf = []; // remote interpolation buffer
    this.smokeT = 0; this.gunSide = 0; this.fireCd = 0; this.remoteFireCd = 0;
  }
  forward(out = _f) { return out.set(0, 0, -1).applyQuaternion(this.quat); }
  spawn(p, lookAt) {
    this.pos.copy(p);
    const m = new THREE.Matrix4().lookAt(p, lookAt, _wy); this.quat.setFromRotationMatrix(m);
    this.speed = 2.4 * K; this.throttle = 0.45; this.hp = 100; this.alive = true; this.inv = 2.5; this.ang.set(0, 0, 0);
    this.lastHitBy = null;
  }
  bank() { _r.set(1, 0, 0).applyQuaternion(this.quat); _u.set(0, 1, 0).applyQuaternion(this.quat); return Math.atan2(_r.y, _u.y); }
  // input: {pitch, roll, yaw, throttleDelta|throttle, assist}
  step(inp, dt) {
    if (inp.throttle !== undefined) this.throttle = inp.throttle; else this.throttle = THREE.MathUtils.clamp(this.throttle + (inp.throttleDelta || 0) * dt * 0.6, 0, 1);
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
    const target = _v.set(pitchIn * 1.5 * ctrl, -inp.yaw * 0.6 * ctrl, rollRate * ctrl);
    this.ang.lerp(target, 1 - Math.exp(-4 * dt));
    _e.set(this.ang.x * dt, this.ang.y * dt, this.ang.z * dt, 'XYZ');
    this.quat.multiply(_q.setFromEuler(_e));
    // banked planes turn
    const turn = Math.sin(bank) * 1.35 * Math.max(0, Math.cos(nose));
    this.quat.premultiply(_q.setFromAxisAngle(_wy, turn * dt * ctrl));
    // pull the nose down a little when stalling
    if (this.speed < 1.4 * K) { _r.set(1, 0, 0).applyQuaternion(this.quat); this.quat.premultiply(_q.setFromAxisAngle(_r, -(1.4 * K - this.speed) / K * 0.8 * dt)); }
    this.quat.normalize();
    const tgt = SPEED.min + this.throttle * (SPEED.max - SPEED.min);
    this.speed += (tgt - this.speed) * 0.9 * dt - fwd.y * 3.0 * K * dt;
    this.speed = THREE.MathUtils.clamp(this.speed, 0.7 * K, 7 * K);
    this.vel.copy(fwd).multiplyScalar(this.speed);
    this.vel.y -= Math.max(0, 1.3 * K - this.speed) * 0.7;
    this.pos.addScaledVector(this.vel, dt);
    if (this.inv > 0) this.inv -= dt;
  }
  // write pose to mesh, spin prop
  sync(dt) {
    this.mesh.position.copy(this.pos); this.mesh.quaternion.copy(this.quat);
    const ud = this.mesh.userData; ud.prop.rotation.z += dt * (25 + this.throttle * 55);
    ud.disc.material.opacity = 0.06 + this.throttle * 0.1;
    this.mesh.visible = this.alive && !(this.inv > 0 && Math.floor(this.inv * 10) % 2 === 0 && this.inv < 2.4);
  }
  packState() {
    const p = this.pos, q = this.quat, r = v => Math.round(v * 1000) / 1000;
    const st = [r(p.x), r(p.y), r(p.z), r(q.x), r(q.y), r(q.z), r(q.w), r(this.speed), r(this.throttle), Math.round(this.hp), this.alive ? 1 : 0, this.firing ? 1 : 0, this.inv > 0 ? 1 : 0];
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
    this.speed = last[7]; this.throttle = last[8]; this.hp = last[9]; this.firing = !!last[11]; this.inv = last[12] ? 1 : 0;
    this.aimDir = last.length >= 16 ? (this.aimDir || new THREE.Vector3()).set(last[13], last[14], last[15]) : null;
    this.vel.set(0, 0, -1).applyQuaternion(this.quat).multiplyScalar(this.speed);
    this.remoteAlive = !!last[10];
  }
  gunMuzzle(side, out) { return out.set((side ? 0.075 : -0.075) * K, -0.012 * K, -0.08 * K).applyQuaternion(this.quat).add(this.pos); }
}
