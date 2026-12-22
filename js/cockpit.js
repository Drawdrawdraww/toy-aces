// First-person cockpit: a toy dashboard with gauges, the plane's nose and wings,
// and a control stick with a red fire button that moves with your steering.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export class Cockpit {
  constructor(parent, color) {
    this.group = new THREE.Group(); this.group.visible = false; parent.add(this.group);
    const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 });
    const cream = new THREE.MeshPhysicalMaterial({ color: '#f3ecdd', roughness: 0.35, clearcoat: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: '#2a2522', roughness: 0.55 });
    const rubber = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.85 });
    const metal = new THREE.MeshStandardMaterial({ color: '#8d8f93', metalness: 0.9, roughness: 0.3 });
    const add = (geo, mat, x, y, z, parent = this.group) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.renderOrder = 10; parent.add(m); return m; };

    // nose with spinning propeller
    const NY = -0.235;
    const nose = new THREE.CylinderGeometry(0.05, 0.085, 0.55, 32); nose.rotateX(Math.PI / 2);
    add(nose, paint, 0, NY, -0.66);
    const cowl = new THREE.CylinderGeometry(0.042, 0.052, 0.08, 32, 1, true); cowl.rotateX(Math.PI / 2); add(cowl, metal, 0, NY, -0.96);
    const spin = new THREE.ConeGeometry(0.025, 0.07, 24); spin.rotateX(-Math.PI / 2); add(spin, cream, 0, NY, -1.03);
    this.prop = new THREE.Group(); this.prop.position.set(0, NY, -1.0); this.group.add(this.prop);
    for (const a of [0, Math.PI]) { const arm = new THREE.Group(); arm.rotation.z = a; const b = add(new THREE.BoxGeometry(0.022, 0.16, 0.005), new THREE.MeshStandardMaterial({ color: '#6b4325', roughness: 0.5 }), 0, 0.08, 0, arm); b.rotation.y = 0.35; this.prop.add(arm); }
    this.disc = add(new THREE.CircleGeometry(0.17, 32), new THREE.MeshBasicMaterial({ color: '#d8c8b0', transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }), 0, NY, -1.005);
    // wings reaching out at the lower corners
    for (const sx of [-1, 1]) {
      const w = add(new RoundedBoxGeometry(0.9, 0.02, 0.26, 2, 0.01), paint, sx * 0.62, -0.3, -0.42); w.rotation.z = sx * 0.04;
      add(new THREE.BoxGeometry(0.12, 0.022, 0.26), cream, sx * 1.02, -0.32, -0.42);
    }
    // canopy frame arch
    const arch = new THREE.TorusGeometry(0.46, 0.006, 8, 48, Math.PI); add(arch, dark, 0, -0.16, -0.42);
    // dashboard with gauges
    const dash = new THREE.Group(); dash.position.set(-0.03, -0.165, -0.3); dash.rotation.x = -0.5; this.group.add(dash);
    add(new RoundedBoxGeometry(0.3, 0.085, 0.05, 3, 0.016), paint, 0, 0, 0, dash);
    this.canvas = document.createElement('canvas'); this.canvas.width = 1024; this.canvas.height = 256;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace;
    const face = add(new THREE.PlaneGeometry(0.275, 0.07), new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.4, emissive: '#ffffff', emissiveMap: this.tex, emissiveIntensity: 0.35 }), 0, 0, 0.026, dash);
    void face;
    // control stick
    this.stick = new THREE.Group(); this.stick.position.set(0.15, -0.27, -0.24); this.group.add(this.stick);
    add(new THREE.ConeGeometry(0.035, 0.04, 16), rubber, 0.15, -0.27, -0.24);
    add(new THREE.CylinderGeometry(0.006, 0.007, 0.12, 12), metal, 0, 0.06, 0, this.stick);
    const grip = add(new THREE.CapsuleGeometry(0.014, 0.05, 6, 12), dark, 0, 0.135, 0, this.stick); grip.rotation.x = 0.15;
    this.fireBtn = add(new THREE.SphereGeometry(0.01, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d8261b', roughness: 0.3, emissive: '#ff2a10', emissiveIntensity: 0.2 }), 0, 0.17, 0.002, this.stick);
    this.rocketBtn = add(new THREE.CylinderGeometry(0.005, 0.005, 0.006, 12), new THREE.MeshStandardMaterial({ color: '#e8b52a', roughness: 0.3, emissive: '#ffb020', emissiveIntensity: 0 }), 0.012, 0.15, -0.008, this.stick);
    this.rocketBtn.rotation.z = Math.PI / 2;
    this.drawT = 0;
  }
  draw(st) {
    const c = this.canvas.getContext('2d'), W = 1024, H = 256;
    c.fillStyle = '#231d19'; c.fillRect(0, 0, W, H);
    const dial = (cx, label, v, max, col, text) => {
      c.save(); c.translate(cx, 120);
      c.fillStyle = '#f4ecdc'; c.beginPath(); c.arc(0, 0, 92, 0, 7); c.fill();
      c.strokeStyle = '#3a312b'; c.lineWidth = 10; c.stroke();
      for (let i = 0; i <= 10; i++) { const a = Math.PI * (0.75 + 1.5 * i / 10); c.strokeStyle = '#3a312b'; c.lineWidth = i % 5 ? 3 : 6; c.beginPath(); c.moveTo(Math.cos(a) * 70, Math.sin(a) * 70); c.lineTo(Math.cos(a) * 84, Math.sin(a) * 84); c.stroke(); }
      const a = Math.PI * (0.75 + 1.5 * Math.min(1, Math.max(0, v / max)));
      c.strokeStyle = col; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 72, Math.sin(a) * 72); c.stroke();
      c.fillStyle = '#3a312b'; c.beginPath(); c.arc(0, 0, 10, 0, 7); c.fill();
      c.font = '700 22px Fredoka, sans-serif'; c.textAlign = 'center'; c.fillText(label, 0, 46); c.font = '700 26px Fredoka, sans-serif'; c.fillText(text, 0, 76);
      c.restore();
    };
    dial(150, 'SPEED', st.speed, st.maxSpeed, '#e2412f', st.speed.toFixed(1));
    dial(400, 'THROTTLE', st.throttle, 1, '#f08a24', Math.round(st.throttle * 100) + '%');
    dial(650, 'HULL', st.hp, 100, st.hp > 40 ? '#3fa55a' : '#e2412f', Math.round(st.hp) + '');
    // lock lamp and rocket lamps
    c.fillStyle = st.locked ? '#ff3b2a' : st.locking ? '#ffb84a' : '#4a3d35'; c.beginPath(); c.arc(860, 70, 34, 0, 7); c.fill();
    c.fillStyle = '#f4ecdc'; c.font = '700 22px Fredoka, sans-serif'; c.textAlign = 'center'; c.fillText('LOCK', 860, 135);
    for (let i = 0; i < 4; i++) { c.fillStyle = i < st.rockets ? '#ffc23a' : '#4a3d35'; c.fillRect(800 + i * 32, 170, 22, 40); }
    c.fillStyle = '#f4ecdc'; c.font = '700 18px Fredoka, sans-serif'; c.fillText('ROCKETS', 860, 240);
    if (st.warn) { c.fillStyle = Math.floor(performance.now() / 200) % 2 ? '#ff3b2a' : '#7a1a12'; c.fillRect(0, 0, W, 16); c.fillRect(0, H - 16, W, 16); }
    this.tex.needsUpdate = true;
  }
  update(dt, st, camera) {
    this.group.visible = st.visible; if (!st.visible) return;
    this.group.position.copy(camera.position); this.group.quaternion.copy(camera.quaternion);
    this.prop.rotation.z += dt * (25 + st.throttle * 55); this.disc.material.opacity = 0.08 + st.throttle * 0.1;
    this.stick.rotation.x += ((-st.pitch * 0.35) - this.stick.rotation.x) * Math.min(1, dt * 12);
    this.stick.rotation.z += ((-st.roll * 0.35) - this.stick.rotation.z) * Math.min(1, dt * 12);
    this.fireBtn.material.emissiveIntensity = st.firing ? 2.5 : 0.2; this.fireBtn.position.y = st.firing ? 0.166 : 0.17;
    this.rocketBtn.material.emissiveIntensity = st.rockets > 0 ? 1.5 + Math.sin(performance.now() / 150) : 0;
    this.drawT -= dt; if (this.drawT <= 0) { this.drawT = 0.08; this.draw(st); }
  }
  setColor(color) { this.group.traverse(o => { if (o.material && o.material.clearcoat === 1 && o.material.color) o.material.color.set(color); }); }
}
