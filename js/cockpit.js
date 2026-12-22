// First-person cockpit, laid out like Hamouda's sketch: a big arched dashboard with a dark rim,
// the pink nose and spinning propeller above it, three round gauges, a slot panel for rockets,
// and a hand on the control stick with a red fire button. Needles and lights follow real values.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const SKIN = '#f2d3a8', NOSE = '#f4a3c0';

function gaugeFace(label, ticks = 10) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#fbf6ec'; x.beginPath(); x.arc(128, 128, 124, 0, 7); x.fill();
  for (let i = 0; i <= ticks; i++) {
    const a = Math.PI * (0.75 + 1.5 * i / ticks), big = i % 5 === 0;
    x.strokeStyle = '#2d2724'; x.lineWidth = big ? 8 : 4; x.lineCap = 'round';
    x.beginPath(); x.moveTo(128 + Math.cos(a) * (big ? 84 : 94), 128 + Math.sin(a) * (big ? 84 : 94)); x.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108); x.stroke();
  }
  // red zone at the top of the scale
  x.strokeStyle = '#e2412f'; x.lineWidth = 10; x.beginPath(); x.arc(128, 128, 104, Math.PI * 1.95, Math.PI * 2.25); x.stroke();
  x.fillStyle = '#2d2724'; x.font = '700 34px Fredoka, sans-serif'; x.textAlign = 'center'; x.fillText(label, 128, 196);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function motionTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.strokeStyle = 'rgba(40,34,30,0.55)'; x.lineCap = 'round';
  for (let i = 0; i < 6; i++) { x.lineWidth = 3 + (i % 2) * 2; x.beginPath(); x.arc(128, 128, 70 + i * 9, Math.PI * (1.05 + i * 0.02), Math.PI * (1.45 - i * 0.03)); x.stroke(); x.beginPath(); x.arc(128, 128, 70 + i * 9, Math.PI * (0.05 + i * 0.02), Math.PI * (0.45 - i * 0.03)); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Cockpit {
  constructor(parent) {
    this.group = new THREE.Group(); this.group.visible = false; parent.add(this.group);
    // everything is built at full size, then shrunk toward the bottom centre of the view so most of the screen stays open
    const SHRINK = 0.62, pivot = new THREE.Vector3(0, -0.3, -0.36);
    this.root = this.group; this.inner = new THREE.Group(); this.inner.scale.setScalar(SHRINK); this.inner.position.copy(pivot).multiplyScalar(1 - SHRINK); this.root.add(this.inner);
    const plastic = (color, rough = 0.38) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 0.6, clearcoatRoughness: 0.2 });
    const face = plastic('#efe9de', 0.5), rimM = plastic('#45474b', 0.45), nose = plastic(NOSE, 0.32), grey = plastic('#8a8c90', 0.4);
    const black = new THREE.MeshStandardMaterial({ color: '#1d1b1a', roughness: 0.6 }), skin = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.75 });
    this.rimM = rimM;
    const chrome = new THREE.MeshStandardMaterial({ color: '#d9dadc', metalness: 1, roughness: 0.18 });
    const add = (geo, mat, x, y, z, parent = this.inner) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
    const Z = -0.36; // dashboard depth in front of the eyes

    // arched dashboard: the top edge rises to just under the middle of the view
    const arch = (t) => { const x = -0.62 + t * 1.24, k = x / 0.62; return new THREE.Vector2(x, -0.005 - 0.27 * Math.pow(Math.abs(k), 2.2)); };
    const shape = new THREE.Shape(); shape.moveTo(-0.62, -0.6);
    for (let i = 0; i <= 40; i++) { const p = arch(i / 40); shape.lineTo(p.x, p.y); }
    shape.lineTo(0.62, -0.6); shape.lineTo(-0.62, -0.6);
    const dashGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 4, curveSegments: 12 });
    add(dashGeo, face, 0, 0, Z - 0.05);
    // thick dark rim along the top edge
    const rimPts = []; for (let i = 0; i <= 40; i++) { const p = arch(i / 40); rimPts.push(new THREE.Vector3(p.x, p.y + 0.004, Z + 0.012)); }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts), 80, 0.022, 14, false), rimM, 0, 0, 0);
    // pink nose of the plane, peeking over the middle of the rim
    const hump = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2); hump.scale(0.2, 0.05, 0.35);
    add(hump, nose, 0, -0.02, Z - 0.3);
    const stripPts = []; for (let i = 12; i <= 28; i++) { const p = arch(i / 40); stripPts.push(new THREE.Vector3(p.x, p.y + 0.028, Z - 0.008)); }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stripPts), 40, 0.012, 10, false), nose, 0, 0, 0);
    // propeller: two blades sticking up over the nose, with motion lines
    this.prop = new THREE.Group(); this.prop.position.set(0, -0.03, Z - 0.26); this.inner.add(this.prop);
    for (const a of [0, Math.PI]) { const arm = new THREE.Group(); arm.rotation.z = a; const b = add(new RoundedBoxGeometry(0.035, 0.24, 0.01, 2, 0.005), black, 0, 0.13, 0, arm); b.rotation.y = 0.4; this.prop.add(arm); }
    add(new THREE.SphereGeometry(0.03, 16, 12), nose, 0, -0.03, Z - 0.25);
    this.blur = add(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ map: motionTexture(), transparent: true, depthWrite: false, opacity: 0.8 }), 0, -0.03, Z - 0.245);
    // three round gauges: throttle (left), speed (centre, higher), hull (right)
    this.gauges = [];
    const gauge = (x, y, r, label) => {
      const g = new THREE.Group(); g.position.set(x, y, Z + 0.004); this.inner.add(g);
      const bez = new THREE.CylinderGeometry(r * 1.12, r * 1.18, 0.022, 40); bez.rotateX(Math.PI / 2); add(bez, black, 0, 0, 0, g);
      add(new THREE.TorusGeometry(r * 1.12, r * 0.07, 10, 48), chrome, 0, 0, 0.011, g);
      add(new THREE.CircleGeometry(r, 48), new THREE.MeshStandardMaterial({ map: gaugeFace(label), roughness: 0.5 }), 0, 0, 0.0115, g);
      const needle = new THREE.Group(); needle.position.z = 0.014; g.add(needle);
      add(new THREE.BoxGeometry(r * 0.07, r * 0.82, 0.003), new THREE.MeshStandardMaterial({ color: '#d42a1e', roughness: 0.4 }), 0, r * 0.36, 0, needle);
      add(new THREE.CylinderGeometry(r * 0.1, r * 0.1, 0.006, 16).rotateX(Math.PI / 2), black, 0, 0, 0.016, g);
      const glass = new THREE.CircleGeometry(r, 48); add(glass, new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.12, roughness: 0.05, clearcoat: 1 }), 0, 0, 0.02, g);
      this.gauges.push(needle); return g;
    };
    gauge(-0.27, -0.17, 0.062, 'THROTTLE');
    gauge(0, -0.105, 0.066, 'SPEED');
    gauge(0.27, -0.17, 0.062, 'HULL');
    // slot panel at lower right: one window per rocket, and a lock lamp
    const panel = new THREE.Group(); panel.position.set(0.125, -0.225, Z + 0.006); this.inner.add(panel);
    add(new RoundedBoxGeometry(0.13, 0.075, 0.016, 2, 0.006), plastic('#f7f3ea', 0.45), 0, 0, 0, panel);
    this.slots = [];
    for (let i = 0; i < 3; i++) {
      add(new RoundedBoxGeometry(0.022, 0.055, 0.006, 2, 0.006), black, -0.035 + i * 0.035, 0, 0.007, panel);
      const s = add(new RoundedBoxGeometry(0.014, 0.045, 0.004, 2, 0.004), new THREE.MeshStandardMaterial({ color: '#3a332e', emissive: '#ffb020', emissiveIntensity: 0, roughness: 0.4 }), -0.035 + i * 0.035, 0, 0.01, panel);
      this.slots.push(s);
    }
    this.lockLamp = add(new THREE.SphereGeometry(0.011, 16, 10), new THREE.MeshStandardMaterial({ color: '#5a1a14', emissive: '#ff2a10', emissiveIntensity: 0, roughness: 0.3 }), 0.075, 0.03, 0.01, panel);
    // a row of toy toggle switches on the left
    for (let i = 0; i < 3; i++) {
      const sw = new THREE.Group(); sw.position.set(-0.17 + i * 0.03, -0.25, Z + 0.006); this.inner.add(sw);
      add(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 16).rotateX(Math.PI / 2), chrome, 0, 0, 0, sw);
      const lever = add(new THREE.CapsuleGeometry(0.003, 0.016, 4, 8), plastic(['#e2412f', '#f2b22a', '#2f7fd6'][i]), 0, 0.008, 0.008, sw); lever.rotation.x = 0.6;
    }
    // control stick held by a hand, bottom centre
    this.stick = new THREE.Group(); this.stick.position.set(-0.02, -0.37, -0.27); this.inner.add(this.stick);
    add(new THREE.CylinderGeometry(0.01, 0.012, 0.16, 12), grey, 0, 0.08, 0, this.stick);
    const grip = add(new THREE.CapsuleGeometry(0.03, 0.06, 6, 16), grey, 0, 0.19, 0, this.stick);
    this.fireBtn = add(new THREE.SphereGeometry(0.017, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#e02a1c', roughness: 0.3, emissive: '#ff2a10', emissiveIntensity: 0.15 }), -0.012, 0.235, 0.012, this.stick);
    this.fireBtn.rotation.x = 0.25;
    // hand: palm wrapped round the grip, four fingers, thumb resting by the red button, and a sleeve
    const hand = new THREE.Group(); hand.position.set(0, 0.18, 0); this.stick.add(hand);
    const palm = add(new THREE.SphereGeometry(1, 20, 14), skin, 0.01, -0.005, 0.03, hand); palm.scale.set(0.045, 0.05, 0.03);
    for (let i = 0; i < 4; i++) { const f = add(new THREE.CapsuleGeometry(0.011, 0.045, 4, 10), skin, -0.012, 0.022 - i * 0.017, 0.022, hand); f.rotation.z = Math.PI / 2 - 0.15; f.rotation.y = 0.5; }
    const thumb = add(new THREE.CapsuleGeometry(0.011, 0.035, 4, 10), skin, -0.03, 0.045, 0.02, hand); thumb.rotation.z = -0.7; thumb.rotation.x = 0.4;
    this.thumb = thumb;
    const sleeve = add(new THREE.CylinderGeometry(0.045, 0.055, 0.2, 18), new THREE.MeshStandardMaterial({ color: '#7a5233', roughness: 0.9 }), 0.03, -0.1, 0.09, hand); sleeve.rotation.x = 0.9;
    this.t = 0;
  }
  update(dt, st, camera) {
    this.group.visible = st.visible; if (!st.visible) return;
    this.group.position.copy(camera.position); this.group.quaternion.copy(camera.quaternion);
    this.t += dt;
    this.prop.rotation.z += dt * (20 + st.throttle * 45);
    this.blur.rotation.z = -this.t * 3; this.blur.material.opacity = 0.35 + st.throttle * 0.55;
    const ang = v => Math.PI * (1.25 - 1.5 * Math.min(1, Math.max(0, v)));
    const target = [st.throttle, st.speed / st.maxSpeed, st.hp / 100];
    this.gauges.forEach((n, i) => { const want = ang(target[i]) - Math.PI / 2; n.rotation.z += (want - n.rotation.z) * Math.min(1, dt * 8); });
    this.stick.rotation.x += ((-st.pitch * 0.3) - this.stick.rotation.x) * Math.min(1, dt * 12);
    this.stick.rotation.z += ((-st.roll * 0.3) - this.stick.rotation.z) * Math.min(1, dt * 12);
    this.fireBtn.material.emissiveIntensity = st.firing ? 2.5 : 0.15; this.fireBtn.position.y = st.firing ? 0.229 : 0.235;
    this.thumb.position.y = st.firing ? 0.04 : 0.045;
    this.slots.forEach((s, i) => { s.material.emissiveIntensity = i < st.rockets ? 1.8 : 0; });
    this.lockLamp.material.emissiveIntensity = st.locked ? 3 : st.locking ? (Math.sin(this.t * 25) > 0 ? 2 : 0) : 0;
    this.rimM.emissive.set(st.warn && Math.sin(this.t * 20) > 0 ? '#c01a0e' : '#000000'); this.rimM.emissiveIntensity = st.warn ? 1.2 : 0;
  }
}
