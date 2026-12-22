// Visual effects: tracers, sparks, fireballs, smoke and debris.
import * as THREE from 'three';
import { softSprite, smokeSprite } from './textures.js?v=9';

export class FX {
  constructor(scene, quality) {
    this.scene = scene; this.q = quality;
    this.glowTex = softSprite('rgba(255,240,200,1)', 'rgba(255,120,20,0)');
    this.smokeTex = smokeSprite();
    // tracer pool
    const tg = new THREE.CylinderGeometry(0.004, 0.004, 0.16, 6); tg.rotateX(Math.PI / 2);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.6, 1.2), transparent: true, opacity: 0.95, depthWrite: false });
    this.tracers = [];
    for (let i = 0; i < 260; i++) { const m = new THREE.Mesh(tg, this.tracerMat); m.visible = false; scene.add(m); this.tracers.push({ m, life: 0, vel: new THREE.Vector3(), owner: null, local: false, dmg: 0, prev: new THREE.Vector3() }); }
    // sprite pool
    this.sprites = [];
    for (let i = 0; i < (quality === 'low' ? 90 : 220); i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, transparent: true, depthWrite: false }));
      s.visible = false; scene.add(s); this.sprites.push({ s, life: 0, max: 1, vel: new THREE.Vector3(), grow: 1, kind: 'smoke' });
    }
    // debris
    this.debris = [];
    const dg = new THREE.BoxGeometry(0.022, 0.008, 0.03);
    for (let i = 0; i < 60; i++) { const m = new THREE.Mesh(dg, new THREE.MeshStandardMaterial({ color: '#888', roughness: 0.4 })); m.castShadow = quality !== 'low'; m.visible = false; scene.add(m); this.debris.push({ m, life: 0, vel: new THREE.Vector3(), spin: new THREE.Vector3() }); }
    // flash light
    this.flash = new THREE.PointLight('#ffb060', 0, 6, 2); scene.add(this.flash);
    this.ti = 0; this.si = 0; this.di = 0;
  }
  tracer(pos, vel, owner, local, dmg) {
    const t = this.tracers[this.ti = (this.ti + 1) % this.tracers.length];
    t.m.position.copy(pos); t.prev.copy(pos); t.vel.copy(vel); t.life = 1.05; t.owner = owner; t.local = local; t.dmg = dmg; t.m.visible = true;
    t.m.lookAt(_tmp.copy(pos).add(vel));
    return t;
  }
  sprite(kind, pos, vel, size, life, grow, color) {
    const p = this.sprites[this.si = (this.si + 1) % this.sprites.length];
    p.kind = kind; p.life = p.max = life; p.vel.copy(vel); p.grow = grow; p.size = size;
    const m = p.s.material;
    if (kind === 'fire') { m.map = this.glowTex; m.blending = THREE.AdditiveBlending; m.color.set(color || '#ffffff').multiplyScalar(3); }
    else { m.map = this.smokeTex; m.blending = THREE.NormalBlending; m.color.set(color || '#5a5550'); }
    m.needsUpdate = true; p.s.position.copy(pos); p.s.scale.setScalar(size); p.s.visible = true; p.s.material.rotation = Math.random() * 6.28;
  }
  muzzle(pos) { this.sprite('fire', pos, _zero, 0.03, 0.05, 1, '#ffd890'); }
  sparks(pos, n = 6) {
    for (let i = 0; i < n; i++) this.sprite('fire', pos, _tmp.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(1.0), 0.016, 0.25 + Math.random() * 0.2, 0.5, '#ffcf70');
  }
  puff(pos, dark = false) { this.sprite('smoke', pos, _tmp.set((Math.random() - 0.5) * 0.06, 0.12, (Math.random() - 0.5) * 0.06), 0.04, 1.6, 4, dark ? '#2c2a28' : '#8a8580'); }
  explode(pos, color) {
    for (let i = 0; i < 14; i++) this.sprite('fire', pos, _tmp.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(0.9), 0.08 + Math.random() * 0.08, 0.35 + Math.random() * 0.35, 3, i % 2 ? '#ffb347' : '#ff6a2a');
    for (let i = 0; i < 12; i++) this.sprite('smoke', _tmp2.copy(pos).add(_tmp.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.15)), _tmp.set((Math.random() - 0.5) * 0.4, 0.15 + Math.random() * 0.3, (Math.random() - 0.5) * 0.4), 0.15, 2.5 + Math.random(), 5, '#3a3633');
    for (let i = 0; i < 14; i++) {
      const d = this.debris[this.di = (this.di + 1) % this.debris.length];
      d.m.material.color.set(i % 3 ? color : '#f5efe2'); d.m.position.copy(pos); d.m.visible = true; d.life = 4;
      d.vel.set(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).multiplyScalar(2); d.spin.set(Math.random() * 10, Math.random() * 10, Math.random() * 10);
    }
    this.flash.position.copy(pos); this.flash.intensity = 6;
  }
  // collide(p) -> truthy if inside geometry; hitTest(tracer, from, to) -> handled
  update(dt, collide, hitTest) {
    for (const t of this.tracers) {
      if (t.life <= 0) continue;
      t.life -= dt; t.prev.copy(t.m.position); t.m.position.addScaledVector(t.vel, dt);
      if (t.life <= 0) { t.m.visible = false; continue; }
      if (t.local && hitTest(t, t.prev, t.m.position)) { t.life = 0; t.m.visible = false; continue; }
      if (collide(t.m.position, 0.005)) { this.sparks(t.m.position, 4); t.life = 0; t.m.visible = false; }
    }
    for (const p of this.sprites) {
      if (p.life <= 0) continue;
      p.life -= dt; if (p.life <= 0) { p.s.visible = false; continue; }
      const k = 1 - p.life / p.max;
      p.s.position.addScaledVector(p.vel, dt); p.vel.multiplyScalar(1 - dt * 1.5);
      p.s.scale.setScalar(p.size * (1 + k * p.grow));
      p.s.material.opacity = p.kind === 'fire' ? (1 - k) : (1 - k) * 0.7 * Math.min(1, k * 8);
    }
    for (const d of this.debris) {
      if (d.life <= 0) continue;
      d.life -= dt; if (d.life <= 0) { d.m.visible = false; continue; }
      d.vel.y -= 9.8 * dt; d.m.position.addScaledVector(d.vel, dt);
      if (d.m.position.y < 0.01) { d.m.position.y = 0.01; d.vel.y *= -0.3; d.vel.x *= 0.6; d.vel.z *= 0.6; d.spin.multiplyScalar(0.5); }
      d.m.rotation.x += d.spin.x * dt; d.m.rotation.y += d.spin.y * dt; d.m.rotation.z += d.spin.z * dt;
    }
    if (this.flash.intensity > 0) this.flash.intensity = Math.max(0, this.flash.intensity - dt * 18);
  }
}
const _tmp = new THREE.Vector3(), _tmp2 = new THREE.Vector3(), _zero = new THREE.Vector3();
