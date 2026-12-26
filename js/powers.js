// Power-ups from the parcels: flares, mines, a shield and the shrink ray.
// Each pilot's own device decides what hits their plane; everyone else is told and plays the same effects.
import * as THREE from 'three';
import { lit } from './shaders.js?v=41';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), rnd = (a, b) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp;
export const POWERS = {
  flares: { name: 'Flares', n: 2, col: '#ffcf70', tip: 'to fool a rocket' },
  mine: { name: 'Mines', n: 3, col: '#ff7a5c', tip: 'to drop one behind you' },
  shield: { name: 'Shield', n: 1, col: '#7fd0ff', tip: 'for 5 seconds of safety' },
  shrink: { name: 'Shrink ray', n: 1, col: '#d59bff', tip: 'to go tiny for 8 seconds' },
};
const KINDS = Object.keys(POWERS), SHIELD = 5, SMALL = 8, MINE_LIFE = 28, MINE_NEAR = 0.24, MINE_R = 0.62, MINE_DMG = 75;

export class Powers {
  constructor(G) { this.G = G; this.mines = []; this.flares = []; this.seq = 0; this.time = { value: 0 }; }
  reset() { for (const m of this.mines) m.mesh.removeFromParent(); this.mines.length = 0; this.flares.length = 0; for (const p of this.G.planes.values()) { p.pw = null; p.shield = p.small = 0; } }
  // a parcel was opened: something random is inside, a little more of whatever helps a plane in trouble
  give(p, k = null) {
    const G = this.G; if (!k) { const bag = G.army?.raid ? ['shield', 'shrink'] : [...KINDS, ...KINDS]; /* nothing chases a bomber */ if (p.hp < p.hpMax * 0.5) bag.push('shield', 'shield'); if (p.pw) bag.push(p.pw.k); k = bag[Math.floor(Math.random() * bag.length)]; }
    p.pw = { k, n: Math.min(6, POWERS[k].n + (p.pw?.k === k ? p.pw.n : 0)) }; if (p === G.me) { G.hud.center(`${POWERS[k].name}${p.pw.n > 1 ? ' ×' + p.pw.n : ''}\n${G.isTouch ? 'Tap the parcel' : 'Press G'} ${POWERS[k].tip}`, 2.4); G.sound.ui1('parcel', 0.6); }
  }
  use(p) {
    const G = this.G, w = p.pw; if (!p.alive || G.match.over) return; if (!w) { if (p === G.me) G.hud.center('No power-up yet. Fly through a parcel to get one', 1.6); return; } const me = p === G.me;
    if ((w.k === 'shield' && p.shield > 0) || (w.k === 'shrink' && p.small > 0)) return; if (--w.n <= 0) p.pw = null;
    if (w.k === 'flares') { const m = { t: 'pw', k: 'fl', o: p.id, p: p.pos.toArray(), v: p.vel.toArray() }; this.flare(m); G.tell(m); }
    else if (w.k === 'mine') { const at = _a.copy(p.forward(_b)).multiplyScalar(-0.17 * p.size).add(p.pos); at.y -= 0.03; const m = { t: 'pw', k: 'mn', id: p.id + ':m' + (++this.seq), o: p.id, p: at.toArray() }; this.mine(m); G.tell(m); }
    else if (w.k === 'shield') { p.shield = SHIELD; G.sound.play('shieldon', me ? { vol: 0.7 } : { pos: p.pos, vol: 1 }); }
    else { p.small = SMALL; G.sound.play('shrink', me ? { vol: 0.7 } : { pos: p.pos, vol: 1 }); for (let i = 0; i < 18; i++) G.fx.part(2, p.pos, _a.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(rnd(0.2, 0.8)), 0.014, rnd(0.3, 0.7), { col: '#d59bff', k: 4, drag: 2.5 }); }
  }
  remote(m) { if (m.t === 'mx') { const i = this.mines.find(q => q.id === m.id); if (i) this.blow(i, false); return; } if (![m.p].every(a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite))) return; if (m.k === 'fl' && Array.isArray(m.v) && m.v.every(Number.isFinite)) this.flare(m); else if (m.k === 'mn' && this.mines.length < 60) this.mine(m); }
  // ---------- flares ----------
  flare(m) {
    const G = this.G, pos = new V3().fromArray(m.p), v = new V3().fromArray(m.v), side = new V3(-v.z, 0, v.x).normalize(), L = []; for (let i = 0; i < 8; i++) L.push({ pos: pos.clone(), vel: v.clone().multiplyScalar(0.25).addScaledVector(side, (i % 2 ? 1 : -1) * rnd(0.5, 1.5)).add(_a.set(rnd(-0.2, 0.2), rnd(0.1, 0.7), rnd(-0.2, 0.2))), t: rnd(1.5, 2.4) });
    this.flares.push({ L, t: 2.4 }); G.sound.play('flare', { pos, vol: 1.2, ref: 0.9 }); G.fx.light(pos, '#ffb060', 3, 5, 6);
    for (const r of G.rockets) if (!r.dead && r.target === m.o && !r.flare) r.flare = L[Math.floor(Math.random() * L.length)]; // every rocket after this plane falls for it
  }
  // ---------- mines ----------
  mine(m) { const o = this.G.planes.get(m.o), pos = new V3().fromArray(m.p), mesh = this.mineMesh(); mesh.position.copy(pos); this.G.scene.add(mesh); this.mines.push({ id: m.id, owner: m.o, pos, y: pos.y, t: clamp(+m.a || 0, 0, MINE_LIFE), mesh, tick: 0 }); if (!m.a) this.G.sound.play('minedrop', { pos, vol: 0.9 }); void o; if (this.mines.length > 40) this.blow(this.mines[0], false, true); }
  list() { return this.mines.map(m => ({ t: 'pw', k: 'mn', id: m.id, o: m.owner, p: [m.pos.x, m.y, m.pos.z], a: +(m.t + 0.01).toFixed(1) })); } // for a pilot who joins later
  mineMesh() {
    const G = this.G, kit = this.kit ||= (() => { const M = o => G.addDyn(lit(new THREE.MeshStandardMaterial(o), { quality: G.Q })), stud = new THREE.CylinderGeometry(0.0035, 0.005, 0.012, 10); stud.translate(0, 0.030, 0); return { ball: new THREE.SphereGeometry(0.027, 26, 18), band: new THREE.TorusGeometry(0.0272, 0.0022, 8, 30), stud, body: M({ color: '#2a2c30', roughness: 0.38, metalness: 0.75 }), brass: M({ color: '#d0a354', metalness: 1, roughness: 0.28 }) }; })();
    const g = new THREE.Group(), add = (a, b) => { const q = new THREE.Mesh(a, b); q.castShadow = true; g.add(q); return q; }; add(kit.ball, kit.body); add(kit.band, kit.brass).rotation.x = Math.PI / 2;
    for (const d of [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0.58, 0.58, 0.58], [-0.58, 0.58, 0.58], [0.58, -0.58, 0.58], [0.58, 0.58, -0.58], [-0.58, -0.58, 0.58], [-0.58, 0.58, -0.58], [0.58, -0.58, -0.58], [-0.58, -0.58, -0.58]]) add(kit.stud, kit.brass).quaternion.setFromUnitVectors(_a.set(0, 1, 0), _b.set(...d).normalize());
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 12, 8), new THREE.MeshBasicMaterial({ color: '#ff2a18' })); eye.position.y = 0.041; g.add(eye); g.userData.eye = eye; g.rotation.set(rnd(-0.3, 0.3), rnd(0, 6), rnd(-0.3, 0.3)); return g;
  }
  // a mine goes off. Each device works out the damage to the planes it flies itself.
  blow(m, tell, quiet = false) {
    const G = this.G, i = this.mines.indexOf(m); if (i < 0) return; this.mines.splice(i, 1); m.mesh.removeFromParent(); if (quiet) return;
    G.fx.explode(m.pos, { s: 1.15 }); G.sound.boom(m.pos, 1); G.jar(m.pos, 1); G.shatterAround(m.pos, 0.6, 1.2, tell); const own = G.planes.get(m.owner);
    for (const p of G.planes.values()) if (p.alive && G.simulates(p) && p.id !== m.owner && G.foe(own, p)) { const d = p.pos.distanceTo(m.pos); if (d < MINE_R) G.applyDamage(p, MINE_DMG * clamp(1.25 - d / MINE_R, 0.25, 1), m.owner); }
    if (tell) G.tell({ t: 'mx', id: m.id });
  }
  // did a bullet strike a mine?
  bullet(a, b, segDist) { for (const m of this.mines) if (m.t > 0.3 && segDist(a, b, m.pos) < 0.045) { this.blow(m, true); return true; } return false; }
  update(dt) {
    const G = this.G, fx = G.fx; this.time.value += dt;
    for (const f of this.flares) { f.t -= dt; for (const q of f.L) { q.t -= dt; if (q.t <= 0) continue; q.vel.y -= 1.1 * dt; q.vel.multiplyScalar(1 - 1.4 * dt); q.pos.addScaledVector(q.vel, dt); fx.part(2, q.pos, null, 0.055, 0.07, { col: '#ffd9a0', k: 9 }); if (Math.random() < dt * 50) fx.part(0, q.pos, _a.set(rnd(-0.05, 0.05), rnd(0, 0.1), rnd(-0.05, 0.05)), 0.014, 1.3, { grow: 4, col: '#d8d2c8', a: 0.4, drag: 2 }); if (Math.random() < dt * 30) fx.part(3, q.pos, _a.set(rnd(-0.6, 0.6), rnd(-0.4, 0.8), rnd(-0.6, 0.6)), 0.003, 0.4, { col: '#ffcf80', k: 10, g: 4 }); } }
    this.flares = this.flares.filter(f => f.t > 0);
    for (const m of [...this.mines]) {
      m.t += dt; if (m.t > MINE_LIFE) { fx.sparks(m.pos, 6); this.blow(m, false, true); continue; } m.pos.y = m.y + Math.sin(m.t * 1.7) * 0.012; m.mesh.position.copy(m.pos); m.mesh.rotation.y += dt * 0.5; const own = G.planes.get(m.owner), mine = own && G.me && !G.foe(own, G.me); let near = 9;
      for (const p of G.planes.values()) if (p.alive && p.id !== m.owner && !(p.inv > 0) && G.foe(own, p)) { const d = p.pos.distanceTo(m.pos); near = Math.min(near, d); if (m.t > 0.7 && G.simulates(p) && d < MINE_NEAR + p.hitR * 0.5) { this.blow(m, true); break; } }
      const e = m.mesh.userData.eye; if (e) { const on = m.t < 0.7 ? 1 : (m.t * (near < 1.2 ? 7 : 1.6)) % 1 < 0.4; e.visible = !!on; e.material.color.set(mine ? '#5dff7a' : '#ff2a18'); if (on && m.t > 0.7) fx.part(2, _a.copy(m.pos).setY(m.pos.y + 0.041), null, 0.03, 0.05, { col: mine ? '#5dff7a' : '#ff3a20', k: 1.6 }); }
      if (near < 1.4 && (m.tick -= dt) <= 0) { m.tick = clamp(near * 0.3, 0.09, 0.5); G.sound.play('beep', { pos: m.pos, vol: 0.5, ref: 0.5 }); }
    }
    for (const p of G.planes.values()) { // shields
      const on = p.alive && p.shield > 0; if (on && !p.bubble) { p.bubble = this.bubble(); G.scene.add(p.bubble); } if (!p.bubble) continue; p.bubble.visible = on; if (!on) { p.wasShield = false; continue; } if (!p.wasShield && p !== G.me && !G.simulates(p)) G.sound.play('shieldon', { pos: p.pos, vol: 1 }); p.wasShield = true;
      p.bubble.position.copy(p.pos); p.bubble.scale.setScalar(Math.max(0.105, p.T.tip[0] * 0.5 * p.T.scale * 1.22) * p.size); const u = p.bubble.material.uniforms; u.hit.value = Math.max(0, 1 - (G.now - (p.shieldHit ?? -9)) * 3); u.k.value = p === G.me && p.shield < 1.2 ? 0.55 + 0.45 * Math.sin(G.now * 22) : p === G.me ? 0.5 : 1;
    }
  }
  bubble() {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: this.time, hit: { value: 0 }, k: { value: 1 } }, vertexShader: 'varying vec3 n, v, o; void main(){ o = position; vec4 p = modelViewMatrix*vec4(position, 1.); n = normalize(normalMatrix*normal); v = normalize(-p.xyz); gl_Position = projectionMatrix*p; }',
      fragmentShader: 'varying vec3 n, v, o; uniform float time, hit, k; float hex(vec2 p){ p.x *= 1.1547; p.y += mod(floor(p.x), 2.)*.5; p = abs(fract(p) - .5); return abs(max(p.x*1.5 + p.y, p.y*2.) - 1.); } void main(){ float f = pow(1. - abs(dot(n, v)), 2.6); vec2 u = vec2(atan(o.z, o.x)*3.2, o.y*7.); float h = smoothstep(.10, .0, hex(u)); float w = .5 + .5*sin(o.y*14. - time*7.); vec3 c = vec3(.30,.68,1.)*(f*1.15 + h*(.10 + .16*w*f) + hit*(.35 + h*.8)); gl_FragColor = vec4(c*k, 1.); }' });
    const q = new THREE.Mesh(this.sphere ||= new THREE.SphereGeometry(1, 40, 28), m); q.renderOrder = 7; return q;
  }
}
// a parcel: teal paper, gold ribbon and a bow
export function parcelMesh(M) {
  const g = new THREE.Group(), add = (geo, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; g.add(q); return q; }, paper = M({ color: '#1f8f8a', roughness: 0.42 }), gold = M({ color: '#e8bb55', metalness: 0.85, roughness: 0.26, emissive: '#ffb030', emissiveIntensity: 0.35 });
  add(new THREE.BoxGeometry(0.098, 0.082, 0.098), paper); add(new THREE.BoxGeometry(0.104, 0.022, 0.104), paper, 0, 0.034, 0); for (const r of [0, Math.PI / 2]) { add(new THREE.BoxGeometry(0.022, 0.0875, 0.1000), gold, 0, 0.0015, 0).rotation.y = r; add(new THREE.BoxGeometry(0.022, 0.0232, 0.1056), gold, 0, 0.034, 0).rotation.y = r; }
  const loop = new THREE.TorusGeometry(0.0165, 0.0052, 8, 20, Math.PI * 1.7); for (const s of [-1, 1]) { const q = add(loop, gold, s * 0.017, 0.056, 0); q.rotation.set(0, s > 0 ? 0 : Math.PI, 0.55); q.scale.z = 1.7; } add(new THREE.SphereGeometry(0.0085, 12, 10), gold, 0, 0.051, 0); return g;
}
