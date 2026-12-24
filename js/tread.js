// The rug remembers: its pile lies down under boots, bodies and spilt plastic, rises again slowly, and stays black where it has burned.
// Kept as one picture of the rug from above (red: pressed, green: burnt), painted on the graphics card.
import * as THREE from 'three';
const V3 = THREE.Vector3, N = 220;

export class Tread {
  constructor(box, px = 1024) {
    this.box = box; const w = box.max.x - box.min.x, h = box.max.z - box.min.z; this.rt = new THREE.WebGLRenderTarget(px, px, { depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.u = { tTread: { value: this.rt.texture }, trM: { value: new THREE.Vector4(1 / w, 1 / h, -box.min.x / w, -box.min.z / h) } };
    this.cam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1); this.scene = new THREE.Scene(); this.wipe = new THREE.Scene(); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.k = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2); for (const b of [this.a, this.k]) b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('a', this.a); g.setAttribute('k', this.k); g.instanceCount = 0; this.g = g; this.n = 0; this.t = 0; this.c = 0; this.rest = 0;
    const vs = 'attribute vec4 a; attribute vec2 k; varying vec2 u, w; void main(){ u = position.xy; w = k; gl_Position = vec4((a.xy + position.xy*a.zw)*2. - 1., 0., 1.); }', o = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
    this.scene.add(Object.assign(new THREE.Mesh(g, new THREE.ShaderMaterial({ ...o, blendEquation: THREE.MaxEquation, vertexShader: vs, fragmentShader: 'varying vec2 u, w; void main(){ float d = length(u); if (d > 1.) discard; gl_FragColor = vec4(w.x*smoothstep(1., .55, d), w.y*smoothstep(1., .15, d), 0., 1.); }' })), { frustumCulled: false }));
    this.sub = { value: new V3() }; this.wipe.add(Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...o, blendEquation: THREE.ReverseSubtractEquation, uniforms: { s: this.sub }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform vec3 s; void main(){ gl_FragColor = vec4(s, 0.); }' })), { frustumCulled: false })); this.fresh = true;
  }
  stamp(p, r, press, burn) { if (this.n >= N || p.y > 0.05) return; const { x, y, z, w } = this.u.trM.value, u = p.x * x + z, v = p.z * y + w; if (u < 0 || v < 0 || u > 1 || v > 1) return; this.a.setXYZW(this.n, u, v, r * x, r * y); this.k.setXY(this.n++, press, burn); }
  press(p, r, k) { this.stamp(p, r, k, 0); }
  burn(p, r) { this.stamp(p, r, 0.55, 0.95); }
  clear() { this.fresh = true; this.old = []; this.due_ = null; this.want = null; }
  // a copy of the rug every so often, so that a replay can start from an unburnt one
  keep(t) { this.due_ = t; }
  back(t) { let b = null; for (const o of this.old || []) if (o.t <= t && (!b || o.t > b.t)) b = o; this.n = 0; if (b) this.want = b; }
  blit(r, from, to) { this.cp ||= (() => { const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { s: { value: null } }, vertexShader: 'varying vec2 u; void main(){ u = position.xy*.5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D s; void main(){ gl_FragColor = texture2D(s, u); }' }); s.add(Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), { frustumCulled: false })); return { s, m }; })(); this.cp.m.uniforms.s.value = from.texture; r.setRenderTarget(to); r.render(this.cp.s, this.cam); }
  // paint this frame's marks, and let the old ones rise
  draw(r, dt) {
    if (this.want || this.due_ != null) { const was = r.getRenderTarget(); if (this.want) { this.blit(r, this.want.rt, this.rt); this.want = null; } else { const O = this.old ||= []; const o = O.length < 4 ? { rt: this.rt.clone() } : O.shift(); o.t = this.due_; this.blit(r, this.rt, o.rt); O.push(o); } this.due_ = null; r.setRenderTarget(was); }
    this.t += dt; const due = this.t > 0.12; if (!this.n && !due && !this.fresh) return; const was = r.getRenderTarget(); r.setRenderTarget(this.rt); if (this.fresh) { this.fresh = false; const c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setClearColor(0, 1); r.clear(true, false, false); r.setClearColor(c, a); }
    if (due) { this.t = 0; this.c++; this.sub.value.set(3.2 / 255, this.c % 5 ? 0 : 1.01 / 255, 0); r.render(this.wipe, this.cam); } if (this.n) { this.g.instanceCount = this.n; for (const [b, k] of [[this.a, 4], [this.k, 2]]) { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * k); b.needsUpdate = true; } r.render(this.scene, this.cam); this.n = 0; } r.setRenderTarget(was);
  }
}
