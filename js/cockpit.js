// First-person cockpit, laid out like Hamouda's sketch: a big arched dashboard with a dark rim,
// the pink nose and spinning propeller above it, three round gauges, a slot panel for rockets,
// and a hand on the control stick with a red fire button. Needles and lights follow real values.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { loadGLB, loadTex } from './world.js?v=40';

const NOSE = '#ea7fa6', V3 = THREE.Vector3; let kit = null;
export async function loadCockpitKit() {
  const t = (n, srgb, repeat) => loadTex('plane/pit_' + n, { srgb, repeat, full: true });
  const [glb, dc, dmr, dn, lc, ln] = await Promise.all([loadGLB('plane/pit.glb'), t('dash_c', true, false), t('dash_mr', false, false), t('dash_n', false, false), t('leather_c', false, true), t('leather_n', false, true)]);
  let glove; glb.scene.updateMatrixWorld(true); glb.scene.traverse(o => { if (o.isMesh) glove = o; });
  kit = { glove, dc, dmr, dn, lc, ln }; return kit;
}
function gaugeFace(title, unit, nums) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), M = S / 2, ink = '#e9e3d2';
  const g = x.createRadialGradient(M, M, 40, M, M, M); g.addColorStop(0, '#1b1b1c'); g.addColorStop(0.8, '#121213'); g.addColorStop(1, '#050505'); x.fillStyle = g; x.fillRect(0, 0, S, S);
  const at = (i, n) => Math.PI * (0.75 + 1.5 * i / n), arc = (a, b, col, w, r) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'butt'; x.beginPath(); x.arc(M, M, r, a, b); x.stroke(); };
  arc(at(0, 1), at(0.62, 1), '#4f8f4f', 11, 222); arc(at(0.62, 1), at(0.86, 1), '#c99a2c', 11, 222); arc(at(0.86, 1), at(1, 1), '#c23a2a', 11, 222);
  for (let i = 0; i <= 50; i++) { const a = at(i, 50), big = i % 10 === 0, mid = i % 5 === 0, r0 = big ? 178 : mid ? 192 : 201; x.strokeStyle = ink; x.lineWidth = big ? 9 : mid ? 6 : 3; x.beginPath(); x.moveTo(M + Math.cos(a) * r0, M + Math.sin(a) * r0); x.lineTo(M + Math.cos(a) * 215, M + Math.sin(a) * 215); x.stroke(); }
  x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 50px "Barlow Condensed", sans-serif'; nums.forEach((n, i) => { const a = at(i, nums.length - 1); x.fillText(n, M + Math.cos(a) * 143, M + Math.sin(a) * 143); });
  x.font = '600 32px "Barlow Condensed", sans-serif'; x.fillText(title, M, M + 66); x.globalAlpha = 0.7; x.font = '500 30px "Barlow Condensed", sans-serif'; x.fillText(unit, M, M + 172); x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function glassTex() { // window glare across an instrument glass
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.beginPath(); x.arc(64, 64, 62, 0, 7); x.clip(); const g = x.createLinearGradient(20, 0, 90, 128); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.38, 'rgba(255,255,255,.12)'); g.addColorStop(0.4, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function motionTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), im = x.createImageData(256, 256);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const dx = i - 127.5, dy = j - 127.5, r = Math.hypot(dx, dy) / 128, a = Math.atan2(dy, dx), b = Math.pow(0.5 + 0.5 * Math.cos(a * 2), 3), e = Math.max(0, Math.min(1, (1 - r) * 40)) * Math.min(1, r * 5), tip = r > 0.9, k = (j * 256 + i) * 4; im.data[k] = tip ? 235 : 36; im.data[k + 1] = tip ? 190 : 34; im.data[k + 2] = tip ? 60 : 32; im.data[k + 3] = 255 * e * (0.05 + b * 0.3) * (tip ? 1.3 : 1); }
  x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Cockpit {
  constructor(parent) {
    this.group = new THREE.Group(); this.group.visible = false; parent.add(this.group);
    // everything is built at full size, then shrunk toward the bottom centre of the view so most of the screen stays open
    const SHRINK = 0.62, pivot = new V3(0, -0.3, -0.36);
    this.root = this.group; this.inner = new THREE.Group(); this.inner.scale.setScalar(SHRINK); this.inner.position.copy(pivot).multiplyScalar(1 - SHRINK); this.root.add(this.inner);
    const Std = o => new THREE.MeshStandardMaterial(o), rep = (t, a, b) => { const c = t.clone(); c.repeat.set(a, b); c.needsUpdate = true; return c; };
    const leather = (color, a, b, n = 0.8) => new THREE.MeshPhysicalMaterial({ color, map: rep(kit.lc, a, b), roughnessMap: rep(kit.lc, a, b), normalMap: rep(kit.ln, a, b), normalScale: new THREE.Vector2(n, n), roughness: 1.05, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color('#c9a27c') });
    // these maps carry shade in red and roughness in green, so spread the shade over all three channels
    const grey = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb *= texture2D(map, vMapUv).r;'); }; return m; };
    const rimM = grey(leather('#2a211c', 34, 1.2)), nose = new THREE.MeshPhysicalMaterial({ color: NOSE, roughness: 0.42, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.14 }), black = Std({ color: '#161514', roughness: 0.55, metalness: 0.4 }), steel = Std({ color: '#8d8c88', roughness: 0.34, metalness: 1 }), brass = Std({ color: '#b08a4a', roughness: 0.3, metalness: 1 }), bake = Std({ color: '#231a15', roughness: 0.34 });
    this.rimM = rimM;
    const add = (geo, mat, x, y, z, parent = this.inner) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
    const Z = -0.36; // dashboard depth in front of the eyes

    // arched dashboard: the top edge rises to just under the middle of the view
    const arch = (t) => { const x = -0.62 + t * 1.24, k = x / 0.62; return new THREE.Vector2(x, -0.005 - 0.27 * Math.pow(Math.abs(k), 2.2)); };
    const shape = new THREE.Shape(); shape.moveTo(-0.62, -0.6);
    for (let i = 0; i <= 40; i++) { const p = arch(i / 40); shape.lineTo(p.x, p.y); }
    shape.lineTo(0.62, -0.6); shape.lineTo(-0.62, -0.6);
    const dashGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 4, curveSegments: 12 });
    { const p = dashGeo.attributes.position, uv = dashGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 0.62) / 1.24, (p.getY(i) + 0.42) / 0.44); }
    kit.dn.anisotropy = kit.dc.anisotropy = 8;
    add(dashGeo, new THREE.MeshPhysicalMaterial({ map: kit.dc, roughnessMap: kit.dmr, metalnessMap: kit.dmr, metalness: 1, roughness: 1, normalMap: kit.dn, normalScale: new THREE.Vector2(0.9, 0.9), clearcoat: 0.25, clearcoatRoughness: 0.3 }), 0, 0, Z - 0.05);
    // thick padded leather rim along the top edge, with a line of stitching
    const rimPts = [], stitch = []; for (let i = 0; i <= 40; i++) { const p = arch(i / 40); rimPts.push(new V3(p.x, p.y + 0.004, Z + 0.012)); stitch.push(new V3(p.x, p.y - 0.0045, Z + 0.0335)); }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts), 120, 0.022, 18, false), rimM, 0, 0, 0);
    { const c = new THREE.CatmullRomCurve3(stitch), n = 170, g = new THREE.CapsuleGeometry(0.0009, 0.0042, 2, 5), im = new THREE.InstancedMesh(g, Std({ color: '#b79d78', roughness: 0.9 }), n), q = new THREE.Quaternion(), up = new V3(0, 1, 0), m = new THREE.Matrix4(), one = new V3(1, 1, 1); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; q.setFromUnitVectors(up, c.getTangentAt(t)); im.setMatrixAt(i, m.compose(c.getPointAt(t), q, one)); } im.frustumCulled = false; this.inner.add(im); }
    // pink nose of the plane, peeking over the middle of the rim: painted metal with a hinge line and rivets
    const hump = new THREE.SphereGeometry(1, 56, 28, 0, Math.PI * 2, 0, Math.PI / 2); hump.scale(0.2, 0.05, 0.35);
    add(hump, nose, 0, -0.02, Z - 0.3);
    const on = (u, z) => { const k = Math.max(0, 1 - (u / 0.2) ** 2 - (z / 0.35) ** 2); return new V3(u, 0.05 * Math.sqrt(k) - 0.02, Z - 0.3 + z); };
    { const line = pts => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0011, 5, false), black, 0, 0, 0), riv = [], R = []; for (let i = 0; i <= 20; i++) R.push(i / 20);
      line(R.map(t => on(0, -0.3 + t * 0.55))); for (const z of [-0.14, 0.08]) line(R.map(t => { const w = 0.196 * Math.sqrt(1 - (z / 0.35) ** 2); return on((t * 2 - 1) * w, z); }));
      for (const s of [-1, 1]) for (let i = 0; i < 22; i++) riv.push(on(s * 0.009, -0.28 + i * 0.024)); for (const z of [-0.152, -0.128, 0.068, 0.092]) for (let i = 0; i < 18; i++) riv.push(on((i / 17 * 2 - 1) * 0.17, z));
      const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0019, 7, 5), steel, riv.length), m = new THREE.Matrix4(); riv.forEach((p, i) => im.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z))); im.frustumCulled = false; this.inner.add(im); }
    const stripPts = []; for (let i = 12; i <= 28; i++) { const p = arch(i / 40); stripPts.push(new V3(p.x, p.y + 0.028, Z - 0.008)); }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stripPts), 40, 0.012, 10, false), nose, 0, 0, 0);
    // propeller: two blades sticking up over the nose, blurred when spinning
    this.prop = new THREE.Group(); this.prop.position.set(0, -0.03, Z - 0.66); this.inner.add(this.prop);
    for (const a of [0, Math.PI]) { const arm = new THREE.Group(); arm.rotation.z = a; const b = add(new RoundedBoxGeometry(0.05, 0.36, 0.012, 3, 0.006), black, 0, 0.2, 0, arm); b.rotation.y = 0.45; this.prop.add(arm); }
    add(new THREE.SphereGeometry(0.045, 24, 16), nose, 0, -0.03, Z - 0.66);
    this.blur = add(new THREE.PlaneGeometry(0.84, 0.84), new THREE.MeshBasicMaterial({ map: motionTexture(), transparent: true, depthWrite: false, opacity: 0.8 }), 0, -0.03, Z - 0.655);
    // three round gauges: throttle (left), speed (centre, higher), hull (right)
    this.gauges = []; const glass = glassTex();
    const gauge = (x, y, r, title, unit, nums) => {
      const g = new THREE.Group(); g.position.set(x, y, Z + 0.013); this.inner.add(g);
      const prof = [[r * 1.17, 0], [r * 1.17, 0.010], [r * 1.12, 0.0155], [r * 1.05, 0.0165], [r * 1.0, 0.0145], [r * 0.985, 0.003]].map(p => new THREE.Vector2(p[0], p[1])), bez = new THREE.LatheGeometry(prof, 72); bez.rotateX(Math.PI / 2); add(bez, steel, 0, 0, 0, g); steel.side = THREE.DoubleSide;
      add(new THREE.CircleGeometry(r, 64), Std({ map: gaugeFace(title, unit, nums), roughness: 0.62 }), 0, 0, 0.0035, g);
      const shade = add(new THREE.RingGeometry(r * 0.8, r, 64), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.4, depthWrite: false }), 0, 0, 0.0038, g); { const p = shade.geometry.attributes.position, a = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) a[i * 4 + 3] = Math.hypot(p.getX(i), p.getY(i)) > r * 0.9 ? 1 : 0; shade.geometry.setAttribute('color', new THREE.BufferAttribute(a, 4)); shade.material.vertexColors = true; }
      const needle = new THREE.Group(); needle.position.z = 0.0075; g.add(needle); const ns = new THREE.Shape(); ns.moveTo(-r * 0.045, -r * 0.22); ns.lineTo(-r * 0.03, r * 0.55); ns.lineTo(0, r * 0.84); ns.lineTo(r * 0.03, r * 0.55); ns.lineTo(r * 0.045, -r * 0.22); const ng = new THREE.ExtrudeGeometry(ns, { depth: 0.0012, bevelEnabled: false });
      add(ng, Std({ color: '#e8502e', roughness: 0.5, emissive: '#e8401c', emissiveIntensity: 0.12 }), 0, 0, 0, needle); const sh = add(ng, new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false }), 0.0016, -0.0022, -0.003, needle); sh.scale.z = 0.05;
      add(new THREE.CylinderGeometry(r * 0.085, r * 0.1, 0.004, 24).rotateX(Math.PI / 2), black, 0, 0, 0.010, g);
      add(new THREE.CircleGeometry(r * 1.0, 48), new THREE.MeshPhysicalMaterial({ map: glass, transparent: true, opacity: 0.2, roughness: 0.03, depthWrite: false }), 0, 0, 0.0135, g);
      this.gauges.push(needle); return g;
    };
    gauge(-0.27, -0.17, 0.062, 'POWER', '%', ['0', '20', '40', '60', '80', '100']);
    gauge(0, -0.105, 0.066, 'AIRSPEED', '% max', ['0', '20', '40', '60', '80', '100']);
    gauge(0.27, -0.17, 0.062, 'HULL', '%', ['0', '20', '40', '60', '80', '100']);
    // slot panel at lower right: one window per rocket, and a lock lamp
    const panel = new THREE.Group(); panel.position.set(0.125, -0.225, Z + 0.015); this.inner.add(panel);
    add(new RoundedBoxGeometry(0.13, 0.075, 0.012, 3, 0.004), black, 0, 0, 0, panel);
    this.slots = []; const lampG = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.12, roughness: 0.04 });
    for (let i = 0; i < 3; i++) {
      add(new RoundedBoxGeometry(0.0225, 0.055, 0.007, 3, 0.003), steel, -0.035 + i * 0.03, 0, 0.0045, panel);
      this.slots.push(add(new RoundedBoxGeometry(0.0165, 0.048, 0.004, 3, 0.002), Std({ color: '#2a211a', emissive: '#ff9c1e', emissiveIntensity: 0, roughness: 0.4 }), -0.035 + i * 0.03, 0, 0.0068, panel)); add(new THREE.PlaneGeometry(0.0165, 0.048), lampG, -0.035 + i * 0.03, 0, 0.0092, panel);
    }
    add(new THREE.TorusGeometry(0.0098, 0.0022, 10, 28), steel, 0.05, 0.012, 0.008, panel);
    this.lockLamp = add(new THREE.SphereGeometry(0.0092, 20, 12), Std({ color: '#5a120c', emissive: '#ff2a10', emissiveIntensity: 0, roughness: 0.14 }), 0.05, 0.012, 0.0058, panel);
    // a row of toggle switches on the left
    for (let i = 0; i < 3; i++) {
      const sw = new THREE.Group(); sw.position.set(-0.1725 + i * 0.035, -0.25, Z + 0.013); this.inner.add(sw);
      add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.004, 6).rotateX(Math.PI / 2), steel, 0, 0, 0.001, sw); add(new THREE.CylinderGeometry(0.0052, 0.0062, 0.008, 18).rotateX(Math.PI / 2), brass, 0, 0, 0.005, sw);
      const lever = add(new THREE.CylinderGeometry(0.0034, 0.0019, 0.021, 12), steel, 0, 0.0075, 0.013, sw); lever.rotation.x = 0.75; const tip = add(new THREE.SphereGeometry(0.0038, 14, 10), Std({ color: ['#a32618', '#c98d1c', '#d9d4c6'][i], roughness: 0.35 }), 0, 0.0155, 0.0205, sw); tip.scale.y = 1.15;
    }
    // control stick held by a gloved hand, bottom centre
    this.stick = new THREE.Group(); this.stick.position.set(-0.02, -0.37, -0.27); this.inner.add(this.stick);
    add(new THREE.CylinderGeometry(0.0085, 0.011, 0.14, 20), steel, 0, 0.07, 0, this.stick);
    const grip = [[0.012, 0.118], [0.026, 0.122], [0.030, 0.13], [0.0275, 0.15], [0.029, 0.175], [0.027, 0.2], [0.030, 0.222], [0.031, 0.232], [0.028, 0.2415], [0.019, 0.2455], [0, 0.246]].map(p => new THREE.Vector2(p[0], p[1]));
    add(new THREE.LatheGeometry(new THREE.SplineCurve(grip).getPoints(40), 40), bake, 0, 0, 0, this.stick);
    add(new THREE.TorusGeometry(0.0125, 0.0022, 10, 28).rotateX(Math.PI / 2), steel, -0.010, 0.2465, 0.002, this.stick);
    this.fireBtn = add(new THREE.SphereGeometry(0.0118, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1), Std({ color: '#b3170c', roughness: 0.28, emissive: '#ff2a10', emissiveIntensity: 0.1 }), -0.010, 0.2462, 0.002, this.stick);
    const hand = this.hand = new THREE.Group(); hand.position.set(0, 0.182, 0); this.stick.add(hand);
    const gm = grey(leather('#5a3a24', 1, 1, 0.55)); gm.vertexColors = true; const gl = new THREE.Mesh(kit.glove.geometry, gm); gl.applyMatrix4(kit.glove.matrixWorld); hand.add(gl);
    this.t = 0;
  }
  update(dt, st, camera) {
    this.group.visible = st.visible; if (!st.visible) return;
    this.group.position.copy(camera.position); this.group.quaternion.copy(camera.quaternion);
    this.t += dt;
    // the engine shakes the panel a little, and guns shake it more
    const sh = 0.00022 + st.throttle * 0.00022 + (st.firing ? 0.0007 : 0); this.inner.position.x += (Math.sin(this.t * 91) * sh - this.inner.position.x) * 0.7; this.inner.position.y = -0.092 + Math.sin(this.t * 117) * sh;
    this.prop.rotation.z += dt * (20 + st.throttle * 45); this.prop.visible = st.throttle < 0.15;
    this.blur.rotation.z = -this.t * 3; this.blur.material.opacity = 0.22 + st.throttle * 0.25;
    const ang = v => Math.PI * (1.25 - 1.5 * Math.min(1, Math.max(0, v)));
    const target = [st.throttle, st.speed / st.maxSpeed, st.hp / 100];
    this.gauges.forEach((n, i) => { const want = ang(target[i]) - Math.PI / 2 + Math.sin(this.t * (31 + i * 7)) * 0.006; n.rotation.z += (want - n.rotation.z) * Math.min(1, dt * 8); });
    this.stick.rotation.x += ((-st.pitch * 0.3) - this.stick.rotation.x) * Math.min(1, dt * 12);
    this.stick.rotation.z += ((-st.roll * 0.3) - this.stick.rotation.z) * Math.min(1, dt * 12);
    this.fireBtn.material.emissiveIntensity = st.firing ? 2.5 : 0.1; this.fireBtn.position.y = st.firing ? 0.2435 : 0.2462;
    this.hand.rotation.x = st.firing ? 0.03 : 0;
    this.slots.forEach((s, i) => { s.material.emissiveIntensity = i < st.rockets ? 2.2 : 0; });
    this.lockLamp.material.emissiveIntensity = st.locked ? 5 : st.locking ? (Math.sin(this.t * 25) > 0 ? 3 : 0) : 0;
    this.rimM.emissive.set(st.warn && Math.sin(this.t * 20) > 0 ? '#c01a0e' : '#000000'); this.rimM.emissiveIntensity = st.warn ? 1.2 : 0;
  }
}
