// Effects: smoke, fire, sparks and dust as one batch of billboards, plus tracers, trails, scorch marks and flashes.
import * as THREE from 'three';
import { U } from './shaders.js?v=33';
import { loadTex } from './world.js?v=33';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new THREE.Color(), rnd = (a, b) => a + Math.random() * (b - a), zero = new V3();
// particle kinds: 0 smoke, 1 explosion film strip, 2 glow, 3 spark streak, 4 ring, 5 tongue of flame
export class FX {
  constructor(scene, Q, main = null) {
    this.scene = scene; this.Q = Q; this.main = main; const N = this.N = Math.round((Q === 'high' ? 1800 : Q === 'medium' ? 900 : 420) * (main ? 0.45 : 1)); this.k = Q === 'high' ? 1 : Q === 'medium' ? 0.65 : 0.4;
    this.p = Array.from({ length: N }, () => ({ life: 0, max: 1, pos: new V3(), vel: new V3(), size: 0, grow: 0, rot: 0, spin: 0, kind: 0, frame: 0, col: new THREE.Color(), a: 1, drag: 1.5, g: 0, bounce: 0, fade: 0 })); this.i = 0; this.live = [];
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aP = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.aC = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.aX = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.aV = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); for (const [n, a] of [['iP', this.aP], ['iC', this.aC], ['iX', this.aX], ['iV', this.aV]]) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); }
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { tS: { value: null }, tB: { value: null }, tP0: U.tP0, tP1: U.tP1, tP2: U.tP2, tP3: U.tP3, pA: U.pA, pB: U.pB, tFar: U.tFar, farM: U.farM, sunC: { value: new V3(4, 3.3, 2.5) }, flP: { value: new THREE.Vector4() }, flC: { value: new V3() }, pull: { value: 0 }, slow: { value: 1 } },
      vertexShader: `precision highp sampler3D; attribute vec4 iP, iC, iX; attribute vec3 iV; varying vec2 vUv; varying vec4 vC; varying vec4 vX; varying vec3 vL, vT, vR; uniform sampler3D tP0, tP2; uniform vec3 pA, pB, sunC, flC; uniform float pull, slow; uniform vec4 flP; uniform sampler2D tFar; uniform mat4 farM;
        #include <packing>
        void main(){ vUv = position.xy*.5 + .5; vC = iC; vX = iX; vec4 mv = viewMatrix*vec4(iP.xyz, 1.); vec2 q = position.xy*iP.w; float c = cos(iX.y), s = sin(iX.y);
          if (iX.x > 2.5 && iX.x < 3.5) { vec3 v = (viewMatrix*vec4(iV, 0.)).xyz; vec2 d = length(v.xy) > 1e-4 ? normalize(v.xy) : vec2(1., 0.); float L = iP.w + length(v)*.022*slow; mv.xyz += vec3(d*position.x*L + vec2(-d.y, d.x)*position.y*iP.w, 0.); }
          else if (iX.x > 4.5) { vec2 v = (viewMatrix*vec4(iV, 0.)).xy; float l = length(v); vec2 d = normalize(v + vec2(sin(iX.z*40.)*.02, .02)); d = normalize(d + vec2(-d.y, d.x)*sin(iX.z*71.)*.35); float L = iP.w*(1.15 + min(l*1.1, 1.5)); mv.xyz += vec3(d*position.x*L + vec2(-d.y, d.x)*position.y*iP.w, 0.); mv.xyz *= 1. - min(.35, iP.w*1.1/max(length(mv.xyz), .001)); }
          else { mv.xy += vec2(q.x*c - q.y*s, q.x*s + q.y*c); if (pull > 0. && iX.x < 1.5) mv.xyz *= 1. - min(.30, iP.w*.8/max(length(mv.xyz), .001)); }
          vL = vec3(1.); if (iX.x < 1.5) { vec3 u = iP.xyz*pA + pB; vec3 m = texture(tP0, u).rgb, y = texture(tP2, u).rgb; vL = max(m + y*.6, 0.)*3.14159; vec4 f = farM*vec4(iP.xyz, 1.); vL += sunC*step(f.z - .002, unpackRGBAToDepth(textureLod(tFar, f.xy, 0.))); vec3 dl = flP.xyz - iP.xyz; vL += flC*flP.w/(1. + dot(dl, dl)*9.); }
          gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vC, vX; varying vec3 vL; uniform sampler2D tS, tB;
        float vh(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(vh(i), vh(i + vec2(1., 0.)), f.x), mix(vh(i + vec2(0., 1.)), vh(i + 1.), f.x), f.y); }
        vec3 fire(float t){ return vec3(1.,.36,.07)*smoothstep(.02,.42,t)*3.2*t + vec3(1.,.72,.3)*pow(max(t - .22, 0.), 1.4)*9.; }
        void main(){ vec4 o = vec4(0.);
          if (vX.x < .5) { vec2 g = vec2(mod(vX.z, 4.), floor(vX.z/4.)); vec4 s = texture2D(tS, (vec2(g.x, 3. - g.y) + vUv)/4.); float c = cos(vX.y), n = sin(vX.y); float li = mix(s.g, c > 0. ? mix(s.g, s.r, abs(n)*.7) : mix(1. - s.g*.7, s.b, abs(n)*.7), .8); float a = s.a*vC.a; o = vec4(vC.rgb*vL*(.25 + li*.95)*.32*a, a); }
          else if (vX.x < 1.5) { float f = vX.z, i = floor(f), k = f - i; vec2 a0 = vec2(mod(i, 8.), 7. - floor(i/8.)); float j = min(i + 1., 63.); vec2 a1 = vec2(mod(j, 8.), 7. - floor(j/8.)); vec3 s = mix(texture2D(tB, (a0 + vUv)/8.).rgb, texture2D(tB, (a1 + vUv)/8.).rgb, k); float h = s.r*s.r*1.35, a = min(1., s.b*1.15)*vC.a; o = vec4(vec3(.17,.155,.145)*vL*s.g*.5*a + fire(h)*vX.w*a, a); }
          else if (vX.x < 2.5) { float d = length(vUv - .5)*2.; float a = pow(max(1. - d, 0.), 2.2); o = vec4(vC.rgb*a*vC.a, 0.); }
          else if (vX.x < 3.5) { vec2 d = abs(vUv - .5)*2.; float a = pow(max(1. - d.y, 0.), 1.6)*max(1. - d.x*d.x, 0.); o = vec4(vC.rgb*a*vC.a, 0.); }
          else if (vX.x > 4.5) { vec2 p = vUv*2. - 1.; float k = vC.r, e = vX.z*61.; vec2 q = p*vec2(1.5, 2.1) + vec2(e - k*2.6, e*1.7); float n = vn(q)*.58 + vn(q*2.4 + 7.)*.30 + vn(q*5.3 - k*3.)*.12, d = length(vec2(p.x*(p.x > 0. ? 1. : .9), p.y*(1. + .45*p.x))), h = (1. - d)*1.22 + (n - .56)*1.95 - k*k*.75; float a = smoothstep(.02, .38, h)*smoothstep(1., .78, max(abs(p.x), abs(p.y)))*vC.a; vec3 c = mix(vec3(.55,.035,.002), vec3(1.,.20,.016), smoothstep(.02,.40,h)); c = mix(c, vec3(1.,.47,.085), smoothstep(.34,.82,h)); c = mix(c, vec3(1.,.82,.42), smoothstep(.80,1.25,h)); o = vec4(c*(.50 + 1.75*clamp(h, 0., 1.2))*vX.w*a, a*mix(.62, .30, k)); }
          else { float d = length(vUv - .5)*2.; float a = smoothstep(.72, .9, d)*smoothstep(1., .92, d); o = vec4(vC.rgb*a*vC.a, 0.); }
          gl_FragColor = o; }`
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; scene.add(this.mesh); g.instanceCount = 0;
    // tracers: glowing streaks
    const T = this.TN = 280; this.tracers = Array.from({ length: T }, () => ({ life: 0, pos: new V3(), prev: new V3(), start: new V3(), vel: new V3(), owner: null, local: false, dmg: 0, far: 0, whiz: 0 })); this.ti = 0;
    const tg = this.tGeo = new THREE.InstancedBufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); tg.setIndex([0, 1, 2, 0, 2, 3]); this.tA = new THREE.InstancedBufferAttribute(new Float32Array(T * 3), 3); this.tB = new THREE.InstancedBufferAttribute(new Float32Array(T * 3), 3); this.tA.setUsage(THREE.DynamicDrawUsage); this.tB.setUsage(THREE.DynamicDrawUsage); tg.setAttribute('a', this.tA); tg.setAttribute('b', this.tB);
    this.tMesh = new THREE.Mesh(tg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 a, b; varying vec2 vU; void main(){ vU = position.xy; vec4 A = viewMatrix*vec4(a, 1.), B = viewMatrix*vec4(b, 1.); vec4 p = mix(A, B, position.x); vec3 d = normalize(B.xyz - A.xyz + 1e-6), s = normalize(cross(d, normalize(p.xyz))); p.xyz += s*position.y*max(.0045, -p.z*.0016); gl_Position = projectionMatrix*p; }', fragmentShader: 'varying vec2 vU; void main(){ float c = max(1. - abs(vU.y), 0.), t = clamp(vU.x, 0., 1.); float k = pow(c, 1.5)*smoothstep(0., .8, t)*smoothstep(1., .94, t); gl_FragColor = vec4((vec3(1.,.55,.16)*k*7. + vec3(1.,.9,.7)*pow(c, 5.)*t*14.), 1.); }' })); this.tMesh.frustumCulled = false; this.tMesh.renderOrder = 9; scene.add(this.tMesh);
    if (main) { this.lights = main.lights; this.mat.uniforms.tS.value = main.mat.uniforms.tS.value; this.mat.uniforms.tB.value = main.mat.uniforms.tB.value; return; }
    // damage marks: multiplied over whatever is behind them
    const D = this.DN = Q === 'high' ? 640 : Q === 'medium' ? 420 : 110; const dg = this.dGeo = new THREE.InstancedBufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); dg.setIndex([0, 1, 2, 0, 2, 3]);
    this.dP = new THREE.InstancedBufferAttribute(new Float32Array(D * 4), 4); this.dX = new THREE.InstancedBufferAttribute(new Float32Array(D * 4), 4); this.dY = new THREE.InstancedBufferAttribute(new Float32Array(D * 3), 3); dg.setAttribute('p', this.dP); dg.setAttribute('x', this.dX); dg.setAttribute('y', this.dY); this.di = 0;
    this.dMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, uniforms: { t: { value: null } }, vertexShader: 'attribute vec4 p, x; attribute vec3 y; varying vec2 u; varying float s; void main(){ float k = floor(x.w); s = fract(x.w); if (s < .001) s = 1.; u = (vec2(mod(k, 4.), 3. - floor(k/4.)) + position.xy*.5 + .5)/4.; gl_Position = projectionMatrix*viewMatrix*vec4(p.xyz + (x.xyz*position.x + y*position.y)*p.w, 1.); }', fragmentShader: 'varying vec2 u; varying float s; uniform sampler2D t; void main(){ gl_FragColor = vec4(mix(vec3(.5), texture2D(t, u).rgb, s), 1.); }' });
    this.dMesh = new THREE.Mesh(dg, this.dMat); this.dMesh.frustumCulled = false; this.dMesh.renderOrder = 2; scene.add(this.dMesh); dg.instanceCount = 0; this.dCount = 0; this.free = [];
    // lights for guns and explosions
    this.lights = Array.from({ length: Q === 'high' ? 3 : Q === 'medium' ? 2 : 1 }, () => { const l = new THREE.PointLight('#ffb060', 0, 7, 2); l.userData.d = 10; scene.add(l); return l; }); this.li = 0;
    // dust in the sunbeams
    const M = Q === 'high' ? 1100 : Q === 'medium' ? 450 : 0; if (M) { const mg = new THREE.BufferGeometry(), s = new Float32Array(M * 3); for (let i = 0; i < M * 3; i++) s[i] = Math.random(); mg.setAttribute('position', new THREE.BufferAttribute(s, 3)); this.dust = new THREE.Points(mg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: U.time, tFar: U.tFar, farM: U.farM, px: { value: 1 } }, vertexShader: `uniform float time, px; uniform sampler2D tFar; uniform mat4 farM; varying float a;
        #include <packing>
        void main(){ vec3 B = vec3(7., 5., 7.), d = vec3(sin(time*.11 + position.y*40.)*.4, sin(time*.07 + position.x*50.)*.3 - time*.012, cos(time*.09 + position.z*30.)*.4); vec3 p = mod(position*B + d - cameraPosition, B) - B*.5 + cameraPosition; vec4 f = farM*vec4(p, 1.); float l = step(f.z - .001, unpackRGBAToDepth(textureLod(tFar, f.xy, 0.))); vec4 mv = viewMatrix*vec4(p, 1.); a = l*(.4 + .6*sin(time*1.3 + position.x*90.))*smoothstep(3.6, 2., length(mv.xyz)); gl_Position = projectionMatrix*mv; gl_PointSize = a > .01 ? clamp(px*2.6/-mv.z, 1., 9.) : 0.; }`, fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(vec3(1.,.86,.62)*pow(max(1. - d, 0.), 1.5)*a*.9, 1.); }' })); this.dust.frustumCulled = false; this.dust.renderOrder = 8; scene.add(this.dust);
      // and the finer stuff that hangs in the air down at a toy soldier's height
      const N2 = Q === 'high' ? 620 : 260, g2 = new THREE.BufferGeometry(), s2 = new Float32Array(N2 * 3); for (let i = 0; i < N2 * 3; i++) s2[i] = Math.random(); g2.setAttribute('position', new THREE.BufferAttribute(s2, 3)); this.motes = new THREE.Points(g2, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.dust.material.uniforms, vertexShader: `uniform float time, px; uniform sampler2D tFar; uniform mat4 farM; varying float a; varying vec2 r;
        #include <packing>
        void main(){ vec3 B = vec3(1.5, .62, 1.5), d = vec3(sin(time*.23 + position.y*40.)*.05, sin(time*.17 + position.x*50.)*.035 - time*.004, cos(time*.19 + position.z*30.)*.05); vec3 p = mod(position*B + d - cameraPosition, B) - B*.5 + cameraPosition; vec4 f = farM*vec4(p, 1.); float l = .10 + .90*step(f.z - .001, unpackRGBAToDepth(textureLod(tFar, f.xy, 0.))); vec4 mv = viewMatrix*vec4(p, 1.); float D = length(mv.xyz); a = l*(.35 + .65*sin(time*1.1 + position.x*90.))*smoothstep(.75, .38, D)*smoothstep(.03, .09, D)*step(.002, p.y); float t = time*(.6 + position.z) + position.y*80.; r = vec2(cos(t), sin(t)); gl_Position = projectionMatrix*mv; gl_PointSize = a > .01 ? clamp(px*(.0011 + .0022*fract(position.x*37.))/-mv.z*1.0, 1.5, 11.) : 0.; }`, fragmentShader: 'varying float a; varying vec2 r; void main(){ vec2 p = gl_PointCoord*2. - 1.; p = vec2(p.x*r.x - p.y*r.y, p.x*r.y + p.y*r.x); float d = length(p*vec2(1., 2.6 + r.x)); gl_FragColor = vec4(vec3(1.,.88,.68)*pow(max(1. - d, 0.), 1.2)*a*.55, 1.); }' })); this.motes.frustumCulled = false; this.motes.renderOrder = 8; this.motes.visible = false; scene.add(this.motes); }
  }
  async load() { const [s, b, d] = await Promise.all([loadTex('fx/smoke', { srgb: false, repeat: false, full: true }), loadTex('fx/boom', { srgb: false, repeat: false }), loadTex('fx/decal', { srgb: false, repeat: false, full: true })]); this.mat.uniforms.tS.value = s; this.mat.uniforms.tB.value = b; this.dMat.uniforms.t.value = d; }
  clear() { for (const p of this.p) p.life = 0; for (const t of this.tracers) t.life = 0; this.geo.instanceCount = 0; this.tGeo.instanceCount = 0; }
  part(kind, pos, vel, size, life, o = {}) {
    let p = null; for (let k = 0; k < 6; k++) { p = this.p[this.i = (this.i + 1) % this.N]; if (p.life <= 0) break; }
    p.kind = kind; p.pos.copy(pos); p.vel.copy(vel || zero); p.size = size; p.life = p.max = life; p.grow = o.grow ?? 0; p.rot = o.rot ?? Math.random() * 6.28; p.spin = o.spin ?? rnd(-0.5, 0.5); p.frame = o.frame ?? Math.floor(Math.random() * 16); p.col.set(o.col ?? '#8a857e'); if (o.k) p.col.multiplyScalar(o.k); p.a = o.a ?? 1; p.drag = o.drag ?? 1.5; p.g = o.g ?? 0; p.bounce = o.bounce ?? 0; p.delay = o.delay || 0; p.heat = o.heat ?? 1; if (kind === 5) p.seed = Math.random(); return p;
  }
  light(pos, col, power, decay = 12, dist = 7) { let l = this.lights[0]; for (const q of this.lights) if (q.intensity < l.intensity) l = q; if (l.intensity > power) return; l.position.copy(pos); l.color.set(col); l.intensity = power; l.distance = dist; l.userData.d = decay; }
  tracer(pos, vel, owner, local, dmg) { const t = this.tracers[this.ti = (this.ti + 1) % this.TN]; t.pos.copy(pos); t.prev.copy(pos); t.start.copy(pos); t.vel.copy(vel); t.life = 1.05; t.owner = owner; t.local = local; t.dmg = dmg; t.whiz = 1; return t; }
  muzzle(pos, dir, me) { this.part(2, pos, null, 0.055, 0.05, { col: '#ffc070', k: 9 }); this.part(3, pos, _a.copy(dir).multiplyScalar(5), 0.013, 0.045, { col: '#ffd9a0', k: 16, drag: 0 }); if (Math.random() < 0.4 * this.k) this.part(0, pos, _a.copy(dir).multiplyScalar(0.7), 0.014, 0.5, { grow: 3, col: '#c9c4ba', a: 0.16 }); if (me || Math.random() < 0.5) this.light(pos, '#ffb060', me ? 0.55 : 0.4, 16, 3); }
  shell(pos, vel) { this.part(3, pos, _a.copy(vel).add(_b.set(rnd(-0.3, 0.3), -0.2, rnd(-0.3, 0.3))), 0.0035, 0.9, { col: '#d9a441', k: 1.1, g: 6, drag: 0.2 }); }
  sparks(pos, n = 6, nrm = null, k = 1) { n = Math.ceil(n * (0.4 + 0.6 * this.k)); for (let i = 0; i < n; i++) { _a.set(rnd(-1, 1), rnd(-0.6, 1), rnd(-1, 1)); if (nrm) _a.addScaledVector(nrm, 1.3); this.part(3, pos, _a.multiplyScalar(rnd(0.6, 2.4) * k), rnd(0.002, 0.0045), rnd(0.18, 0.6), { col: Math.random() < 0.3 ? '#fff0c8' : '#ffb14a', k: rnd(6, 16), g: 5.5, drag: 0.9, bounce: 0.4 }); } this.part(2, pos, null, 0.07 * k, 0.08, { col: '#ffc070', k: 5 }); }
  // small puff of whatever the surface is made of
  dustHit(pos, nrm, surf) {
    const c = { plaster: '#e9e2d2', stone: '#b9ada0', wood: '#a88b66', cloth: '#d8d0c2', paper: '#e8e0ce', metal: '#9a9a9a', glass: '#dfeaec', leaf: '#6f8a4e' }[surf] || '#cfc7b8'; const n = Math.ceil(3 * this.k); for (let i = 0; i < n; i++) this.part(0, pos, _a.copy(nrm).multiplyScalar(rnd(0.12, 0.5)).add(_b.set(rnd(-0.12, 0.12), rnd(-0.05, 0.12), rnd(-0.12, 0.12))), rnd(0.012, 0.024), rnd(0.5, 1.2), { grow: 3.4, col: c, a: 0.42, drag: 3 });
    if (surf === 'metal' || surf === 'stone') this.sparks(pos, 7, nrm, 0.9); else for (let i = 0; i < 4 * this.k; i++) this.part(3, pos, _a.copy(nrm).multiplyScalar(rnd(0.5, 1.4)).add(_b.set(rnd(-0.6, 0.6), rnd(-0.2, 0.6), rnd(-0.6, 0.6))), rnd(0.002, 0.004), rnd(0.25, 0.6), { col: c, k: 0.35, g: 6, drag: 0.6 });
  }
  puff(pos, dark = false, vel = null, s = 1) { this.part(0, pos, _a.set(rnd(-0.05, 0.05), rnd(0.05, 0.16), rnd(-0.05, 0.05)).add(vel ? _b.copy(vel).multiplyScalar(0.12) : zero), rnd(0.018, 0.03) * s, dark ? rnd(1.6, 2.6) : rnd(1, 1.8), { grow: 4.5, col: dark ? '#26211d' : '#8d8780', a: dark ? 0.62 : 0.34, drag: 2 }); }
  flame(pos, vel, s = 1) { this.part(1, pos, _a.copy(vel || zero).multiplyScalar(0.25).add(_b.set(rnd(-0.06, 0.06), rnd(0.05, 0.2), rnd(-0.06, 0.06))), rnd(0.035, 0.06) * s, rnd(0.3, 0.55), { grow: 0.8, frame: rnd(9, 15), heat: 1.25, a: 0.9, drag: 1.5 }); }
  streak(pos, vel) { this.part(0, pos, zero, 0.006, 0.7, { grow: 1.4, col: '#ffffff', a: 0.10, drag: 0 }); }
  explode(pos, o = {}) {
    const s = o.s ?? 1, k = this.k, L = o.glow ?? 1;
    this.part(2, pos, null, 0.75 * s, 0.10, { col: '#ffd9a0', k: 16 * L }); this.part(2, pos, null, 1.5 * s, 0.28, { col: '#ff8a3a', k: 1.6 * L }); this.part(4, pos, null, 0.12 * s, 0.32, { col: '#ffe2bd', k: 0.7 * L, grow: 8, rot: 0, spin: 0 });
    this.part(1, pos, _a.set(0, 0.10, 0), 0.40 * s, 1.35, { frame: -1, grow: 0.5, rot: rnd(-0.5, 0.5), heat: 1.5 * (0.35 + 0.65 * L), a: 1, drag: 2 }); for (let i = 0; i < 3 * k; i++) this.part(1, _b.set(rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1)).multiplyScalar(0.13 * s).add(pos).clone(), _a.set(rnd(-0.5, 0.5), rnd(0, 0.5), rnd(-0.5, 0.5)), rnd(0.15, 0.26) * s, rnd(0.8, 1.2), { frame: -1, grow: 0.5, rot: Math.random() * 6.28, heat: 1.2 * (0.35 + 0.65 * L), delay: rnd(0, 0.12), drag: 2.5 });
    for (let i = 0; i < 12 * k; i++) this.part(0, pos, _a.set(rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)).multiplyScalar(rnd(0.3, 0.9) * s), rnd(0.07, 0.12) * s, rnd(1.6, 3.4), { grow: 3.2, col: i % 3 ? '#3a342f' : '#6b625a', a: 0.6, drag: 2.6, delay: rnd(0.02, 0.2) });
    this.sparks(pos, 46 * s, null, 1.7); // embers that arc and leave smoke
    this.light(pos, '#ff9a48', 15 * s * L, 4.2, 11); this.flash = Math.max(this.flash || 0, 0);
  }
  decal(kind, pos, nrm, size, rot = Math.random() * 6.28) {
    const i = this.free.length ? this.free.pop() : this.dCount < this.DN ? this.dCount++ : this.nextDecal(); this.setDecal(i, kind, pos, nrm, size, rot); return i;
  }
  moveDecal(i, pos, nrm, size, strength) { this.setDecal(i, 10 + Math.min(0.98, strength), pos, nrm, size, 0); }
  hideDecal(i) { if (this.dP.getW(i)) { this.dP.setW(i, 0); this.dP.needsUpdate = true; } }
  setDecal(i, kind, pos, nrm, size, rot) {
    const t = _a.set(0, 1, 0); if (Math.abs(nrm.y) > 0.9) t.set(1, 0, 0); const x = _b.crossVectors(t, nrm).normalize(), y = new V3().crossVectors(nrm, x), c = Math.cos(rot), s = Math.sin(rot), X = x.clone().multiplyScalar(c).addScaledVector(y, s), Y = y.multiplyScalar(c).addScaledVector(x, -s);
    this.dP.setXYZW(i, pos.x + nrm.x * 0.0015, pos.y + nrm.y * 0.0015, pos.z + nrm.z * 0.0015, size); this.dX.setXYZW(i, X.x, X.y, X.z, kind); this.dY.setXYZ(i, Y.x, Y.y, Y.z); this.dP.needsUpdate = this.dX.needsUpdate = this.dY.needsUpdate = true; this.dGeo.instanceCount = this.dCount;
  }
  nextDecal() { for (let n = 0; n < this.DN; n++) { this.di = (this.di + 1) % this.DN; if (!this.pinned?.has(this.di)) return this.di; } return 0; }
  pin(i) { (this.pinned ||= new Set()).add(i); return i; }
  unpin(i) { if (i == null) return; this.pinned?.delete(i); this.dP.setW(i, 0); this.dP.needsUpdate = true; this.free.push(i); }
  bulletMark(h) { const kinds = { plaster: [0, 1], stone: [6, 6], wood: [2, 3], metal: [4, 4], glass: [5, 5], cloth: [7, 7], paper: [7, 7] }[h.surf]; if (!kinds) return; this.decal(kinds[Math.random() < 0.5 ? 0 : 1], h.point, h.normal, h.surf === 'glass' ? rnd(0.09, 0.16) : h.surf === 'plaster' ? rnd(0.030, 0.048) : rnd(0.02, 0.03), h.surf === 'wood' ? 0 : undefined); }
  // onHit(tracer, from, to) decides what a bullet strikes; returns true when it stops
  update(dt, cam, onHit) {
    if (!this.main) for (const l of this.lights) if (l.intensity > 0) { l.intensity *= Math.exp(-l.userData.d * dt); if (l.intensity < 0.01) l.intensity = 0; }
    const fl = this.lights.reduce((a, b) => b.intensity > a.intensity ? b : a); this.mat.uniforms.flP.value.set(fl.position.x, fl.position.y, fl.position.z, fl.intensity); this.mat.uniforms.flC.value.set(fl.color.r, fl.color.g, fl.color.b);
    let n = 0; for (const t of this.tracers) { if (t.life <= 0) continue; t.life -= dt; t.prev.copy(t.pos); t.pos.addScaledVector(t.vel, dt); if (t.life <= 0 || onHit(t, t.prev, t.pos)) { t.life = 0; continue; } const L = Math.min(0.42, t.pos.distanceTo(t.start)); _a.copy(t.vel).normalize(); this.tA.setXYZ(n, t.pos.x - _a.x * L, t.pos.y - _a.y * L, t.pos.z - _a.z * L); this.tB.setXYZ(n, t.pos.x, t.pos.y, t.pos.z); n++; }
    this.tGeo.instanceCount = n; this.tMesh.visible = n > 0; this.tA.needsUpdate = this.tB.needsUpdate = true;
    const L = this.live, nk = this.nearK ?? 1; L.length = 0;
    for (const p of this.p) {
      if (p.life <= 0) continue; if (p.delay > 0) { p.delay -= dt; continue; } p.life -= dt; if (p.life <= 0) continue; p.vel.y -= p.g * dt; p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt)); p.pos.addScaledVector(p.vel, dt); if (p.bounce && p.pos.y < 0.01 && p.vel.y < 0) { p.pos.y = 0.01; p.vel.y *= -p.bounce; p.vel.x *= 0.7; p.vel.z *= 0.7; } p.rot += p.spin * dt; p.d = p.pos.distanceToSquared(cam.position); if (p.d < 0.0025 * nk && (p.kind < 2 || p.kind === 5)) continue; L.push(p);
    }
    if (this.Q !== 'low' || (this.sortT = !this.sortT)) L.sort((a, b) => b.d - a.d);
    for (let i = 0; i < L.length; i++) {
      const p = L[i], k = 1 - p.life / p.max, size = p.size * (1 + p.grow * (p.kind === 4 ? Math.pow(k, 0.5) : 1 - Math.pow(1 - k, 2.2))); let a = p.a, f = p.frame;
      if (p.kind === 0) a *= Math.min(1, k * 9) * Math.pow(1 - k, 1.25); else if (p.kind === 1) { f = p.frame < 0 ? k * 62 : Math.min(62, p.frame + k * 22); a *= Math.min(1, (1 - k) * 3); } else if (p.kind === 2 || p.kind === 4) a *= Math.pow(1 - k, 1.5); else if (p.kind === 5) a *= Math.min(1, k * 14) * Math.min(1, (1 - k) * 2.2); else a *= Math.min(1, (1 - k) * 2.5);
      if (p.d < 0.05 * nk && (p.kind < 2 || p.kind === 5)) a *= Math.sqrt(p.d / 0.05 / nk); // don't fill the lens
      this.aP.setXYZW(i, p.pos.x, p.pos.y, p.pos.z, size); this.aC.setXYZW(i, p.kind === 5 ? k : p.col.r, p.col.g, p.col.b, a); this.aX.setXYZW(i, p.kind, p.rot, p.kind === 5 ? p.seed : f, p.heat); this.aV.setXYZ(i, p.vel.x, p.vel.y, p.vel.z);
    }
    this.geo.instanceCount = L.length; for (const a of [this.aP, this.aC, this.aX, this.aV]) { a.clearUpdateRanges(); a.addUpdateRange(0, L.length * a.itemSize); a.needsUpdate = true; }
  }
}
