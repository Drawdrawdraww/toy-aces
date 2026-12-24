// Marmalade the cat. She walks the floor, sits, watches planes, and swats any that fly too low.
// Her body is one skinned mesh under a few layers of fur; every pose is worked out here, legs included.
// The host's cat decides what to do; everyone else is told and plays the same moves.
import * as THREE from 'three';
import { lit } from './shaders.js?v=39';
import { lighter } from './lod.js?v=39';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, X = new V3(1, 0, 0), Y = new V3(0, 1, 0), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const sm = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, rnd = (a, b) => a + Math.random() * (b - a);
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _q = new Q4(), _q2 = new Q4(), _q3 = new Q4();
export const ST = { sit: 0, walk: 1, stalk: 2, pounce: 3, lie: 4, groom: 5, angry: 6, jump: 7, sleep: 8, play: 9, eat: 10, carry: 11 };

export async function loadCat(url) {
  const buf = await (await fetch(url)).arrayBuffer(), n = new DataView(buf).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n, A = {};
  const T = { uint16: Uint16Array, int8: Int8Array, uint8: Uint8Array }; for (const [k, t, s, at, c] of J.arrays) A[k] = [T[t], new T[t](buf.slice(o + at, o + at + c * T[t].BYTES_PER_ELEMENT)), s]; return { J, A };
}

export class Cat {
  // the paw on the key: how high it is (0 on the key, 1 well clear) t seconds into her sleep. Every six and a half seconds, for easy, normal and ace
  static LIFT = [3.4, 2.5, 1.9];
  static lifted(t, level) { const P = 6.5, w = Cat.LIFT[level] || 2.5, u = (t % P + P) % P - (P - w); return u <= 0 ? 0 : sm(0, 0.40, u) * (1 - sm(w - 0.45, w, u)); }
  // asleep: a ring of cat. Hips and chest turned towards each other, rolled so that belly and paws are inside it, nose on the tail (metres; hips p, chest c)
  static CURL = { p: [0.052, 0.074, 0.078], c: [0.052, 0.070, -0.070], pw: -0.95, cw: 0.95, roll: -0.75, cr: -1.15, pp: 0, cp: 0, bow: 0.030, nw: 0.75, neck: -0.75, hw: 2.15, hq: -0.10, hr: 0.25, f: [[-0.010, 0.0, -0.100, 0.4], [-0.035, 0.0, -0.075, 0.4], [-0.005, 0, 0.012, 1], [0.010, 0, 0.038, 1]], t: [-0.9, -0.34, 0.02, -0.38], k: [-0.160, 0, -0.030], yaw: 1.70 };
  constructor(data, S, Q, addDyn, G = null, floor = null) {
    this.G = G; this.floor = floor && new Floor(floor, S);
    this.S = S; this.Q = Q; const { J, A } = data; this.root = new THREE.Group(); this.root.visible = false;
    // ---------- skin ----------
    const g = new THREE.BufferGeometry(), p = A.position[1], N = p.length / 3, pos = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) pos[i] = (J.lo[i % 3] + p[i] / 65535 * J.size[i % 3]) * S;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(A.normal[1], 4, true)); g.setAttribute('fcol', new THREE.BufferAttribute(A.color[1], 4, true)); g.setAttribute('lie', new THREE.BufferAttribute(A.lie[1], 4, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(A.skinIndex[1], 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(A.skinWeight[1], 4, true)); g.setIndex(new THREE.BufferAttribute(A.index[1], 1));
    this.fullGeo = g; { const L = lighter(Uint32Array.from(A.index[1]), pos, 0.28, 0.02); if (L) { const q = this.lightGeo = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, a); q.setIndex(new THREE.BufferAttribute(L, 1)); } }
    this.B = {}; this.rest = {}; const bones = J.bones.map(([nm, , x, y, z]) => { const b = new THREE.Bone(); b.name = nm; b.position.set(x, y, z).multiplyScalar(S); this.B[nm] = b; this.rest[nm] = b.position.clone(); this.root.add(b); return b; }); // the pose is written for every bone directly, so there's no chain of parents
    this.root.updateMatrixWorld(true); const sk = new THREE.Skeleton(bones), bind = new THREE.Matrix4();
    const nShell = Q === 'high' ? 14 : Q === 'medium' ? 5 : 0, mk = h => {
      const U = { fh: { value: h } }, m = lit(new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 }), { quality: Q, extraU: U, vPars: 'attribute vec4 fcol, lie; uniform float fh; varying vec4 vF; varying vec3 vRest;', v: 'vF = vec4(fcol.rgb*fcol.rgb, fcol.a); vRest = position;',
        fPars: `varying vec4 vF; varying vec3 vRest; uniform float fh; vec4 h4(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract(vec4((p.x + p.y)*p.z, (p.x + p.z)*p.y, (p.y + p.z)*p.x, (p.x*p.y + p.z)*7.13)); }`,
        // each hair is a thin column through the layers; far away they blur into one another
        fMap: `float shortF = step(vF.a, .30); vec3 hl = (vRest/${S.toFixed(1)} - vec3(${J.head.map(v => v.toFixed(5)).join()}))/1.14; hl.z = -hl.z; float ax = abs(hl.x);
          float nose = length(vec3(hl.x/.0072, (hl.y + .0030 + ax*.18)/.0044, (hl.z - .0545)/.0085)), isNose = step(nose, 1.) * step(.04, hl.z); ${h > 0 ? 'if (isNose > .5) discard;' : ''}
          vec3 fq = vRest*mix(${(590 / S).toFixed(1)}, ${(1150 / S).toFixed(1)}, shortF), fi = floor(fq); vec4 fr = h4(fi); float px = max(length(dFdx(fq)), length(dFdy(fq))), blur = smoothstep(.35, 1.1, px); vec4 fc = h4(floor(vRest*${(95 / S).toFixed(1)}));
          ${h > 0 ? `float th = fh/(.55 + .45*fr.w); float hr = length(fract(fq) - .5 - (fr.xyz - .5)*.45), rad = .62*pow(max(1. - th, 0.), .75); if (mix(step(hr, rad), step(fr.y*.999, pow(max(1. - fh, 0.), 1.15)), blur) < .5 || vF.a*20. < fh*1.2) discard;` : ''}
          float mouth = max(smoothstep(.0011, .0004, ax)*step(-.0170, hl.y)*step(hl.y, -.0060)*step(.040, hl.z), smoothstep(.0012, .0004, abs(hl.y + .0182 - 11.*ax*ax - .10*ax + .0009*step(.012, ax)))*step(ax, .0150)*step(.026, hl.z));
          vec3 hc = mix(vF.rgb, vec3(.10,.045,.032), mouth*.85); float nostril = smoothstep(1., .55, length(vec2((ax - .0034)/.0016, (hl.y + .0052)/.0013))); hc = mix(hc, mix(vec3(.62,.27,.22), vec3(.05,.02,.02), nostril), isNose);
          diffuseColor.rgb = hc*mix(mix(${nShell ? '.42' : '.92'}, 1.12, pow(fh, .8)), 1.05, isNose)*mix(.80 + .40*fr.z, 1., blur*.7)*(.94 + .12*fc.x);` });
      const obc = m.onBeforeCompile; m.onBeforeCompile = s => { obc(s); if (h > 0) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normalize(normal.xyz + lie.xyz*(.35 + fh*1.25))*fcol.a*fh*${(0.020 * S).toFixed(4)}; transformed.y -= fcol.a*fh*fh*${(0.0032 * S).toFixed(5)};`); }; const k = m.customProgramCacheKey(); m.customProgramCacheKey = () => k + ',cat' + (h > 0 ? 1 : 0); return addDyn(m);
    };
    this.layers = []; for (let i = 0; i <= nShell; i++) { const m = new THREE.SkinnedMesh(g, mk(i / Math.max(1, nShell))); m.frustumCulled = false; m.castShadow = i === 0; m.receiveShadow = true; m.renderOrder = i ? 2.2 + i * 0.01 : 2; m.bind(sk, bind); this.root.add(m); this.layers.push(m); }
    // ---------- eyes, lids, whiskers: they ride on the head ----------
    const head = this.B.head, H0 = this.rest.head, HK = 1.14, at = (x, y, f) => new V3(J.head[0] + x * HK, J.head[1] + y * HK, J.head[2] - f * HK).multiplyScalar(S).sub(H0);
    this.lips = at(0, -0.0205, 0.0500);
    const eyeM = addDyn(lit(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.06 }), { quality: Q, vPars: 'varying vec3 vE;', v: 'vE = normalize(position);', fPars: 'varying vec3 vE; uniform float pup;', extraU: { pup: this.pup = { value: 0.3 } },
      fMap: `{ vec3 e = normalize(vE); float r = length(e.xy), a = atan(e.y, e.x), sl = length(vec2(e.x/mix(.10, .62, pup), e.y/.66)); vec3 ir = mix(vec3(.50,.40,.07), vec3(.17,.27,.07), smoothstep(.25, .78, r))*(.80 + .20*sin(a*46. + sin(a*17.)*2.)); ir = mix(ir, vec3(.62,.42,.09), smoothstep(.44, .16, r)*.6); vec3 c = mix(ir, vec3(.02,.018,.012), smoothstep(.80, .90, r)); c = mix(vec3(.004), c, smoothstep(.92, 1.06, sl)); c *= smoothstep(.80, .05, e.y)*.75 + .25; diffuseColor.rgb = e.z < 0. ? c : vec3(.02); }`, f: 'totalEmissiveRadiance += diffuseColor.rgb*.05;' }));
    // lids: a ring of skin over each eyeball with an almond opening, dark along the edge. Closing them reshapes the opening.
    const eR = 0.0122 * HK * S, eg = new THREE.SphereGeometry(eR, 28, 20), LN = 48, LM = 11, down = (() => { /* short hairs running away from the lash line */ const w = 256, h = 32, d = new Uint8Array(w * h * 4); for (let x = 0; x < w; x++) { const a = 0.80 + 0.20 * Math.abs(Math.sin(x * 12.9898) * 43758.5453 % 1), b = Math.abs(Math.sin(x * 78.233) * 9631.77 % 1); for (let y = 0; y < h; y++) { const k = clamp(a * (0.84 + 0.16 * Math.sin(y * 0.9 + b * 40)), 0, 1) * 255; d.set([k, k * 0.985, k * 0.96, 255], (y * w + x) * 4); } } const t = new THREE.DataTexture(d, w, h); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; })(), lidM = addDyn(lit(new THREE.MeshStandardMaterial({ map: down, vertexColors: true, roughness: 0.94, side: THREE.DoubleSide }), { quality: Q }));
    this.eyes = [-1, 1].map(x => { const e = new THREE.Mesh(eg, eyeM), lg = new THREE.BufferGeometry(), c = at(x * 0.0186, 0.0046, 0.0286), col = new Float32Array((LN + 1) * (LM + 1) * 3), uv = [], I = []; for (let i = 0; i <= LN; i++) for (let m = 0; m <= LM; m++) { uv.push(i / LN * 1.5, m / LM * 1.4); if (i < LN && m < LM) { const a = i * (LM + 1) + m, b = a + LM + 1; I.push(a, b, a + 1, b, b + 1, a + 1); } }
      lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(col.length), 3)); lg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(col.length), 3)); lg.setAttribute('color', new THREE.BufferAttribute(col, 3)); lg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); lg.setIndex(I); const l = new THREE.Mesh(lg, lidM); l.frustumCulled = false; e.receiveShadow = l.receiveShadow = true; /* or the sun reaches them through the roof */ e.position.copy(c); l.position.copy(c); e.rotation.y = l.rotation.y = -x * 0.20; head.add(e, l); return { e, l, x, v: -1, z: c.z }; }); const dark = new THREE.Color('#24130c'), pale = new THREE.Color('#e9c49a'), warm = new THREE.Color('#dca873'), k_ = new THREE.Color();
    this.lids = (E, open, cross) => { if (Math.abs(E.v - open - cross * 9) < 0.01) return; E.v = open + cross * 9; const g = E.l.geometry.attributes, p = g.position, n = g.normal, cl = g.color, shut = 1 - open; /* asleep, the eye sinks into the fur */ E.e.position.z = E.l.position.z = E.z + 0.17 * eR * shut * shut; for (let i = 0; i <= LN; i++) { const t = i / LN * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), u0 = c * 0.93, w = Math.pow(1 - Math.pow(Math.abs(c), 2.1), 0.8), v0 = (s > 0 ? w * lerp(-0.31, 0.70, open) : -w * lerp(0.25, 0.66, Math.min(1, open * 1.6))) + u0 * E.x * 0.10 + (s > 0 ? cross * u0 * E.x * 0.5 - cross * 0.1 : 0); for (let m = 0; m <= LM; m++) { const q = Math.pow(m / LM, 1.5), r = lerp(1, 1.16, q * q) + 0.045 * Math.sin(Math.min(1, q * 2.4) * Math.PI) + 0.02; let u = lerp(u0, c * 1.0, q), v = lerp(v0, s * 1.0, q); const l = Math.hypot(u, v); if (l > 0.999) { u *= 0.999 / l; v *= 0.999 / l; } const z = -Math.sqrt(1 - u * u - v * v), j = i * (LM + 1) + m; p.setXYZ(j, u * eR * r, v * eR * r, z * eR * r); n.setXYZ(j, u, v, z); const rim = Math.hypot(u - u0, v - v0), f = sm(lerp(0.03, 0.13, open), lerp(0.10, 0.42, open), rim); k_.copy(warm).lerp(pale, s > 0 ? 0.25 : 0.7).multiplyScalar(1 - 0.35 * sm(0.7, 1, l)).lerp(dark, 1 - f); cl.setXYZ(j, k_.r, k_.g, k_.b); } } p.needsUpdate = n.needsUpdate = cl.needsUpdate = true; };
    { const P = [], I = []; for (const x of [-1, 1]) for (let i = 0; i < 9; i++) { const r = i % 3, c = Math.floor(i / 3), a = at(x * (0.0125 + c * 0.0022), -0.0125 - r * 0.0030, 0.0485 - c * 0.0035), L = (0.046 + 0.010 * Math.sin(i * 2.7)) * S, d = new V3(x * 1, 0.24 - r * 0.24 + Math.sin(i * 5.1) * 0.05, 0.30 + c * 0.16).normalize(), n = 6, b = P.length / 3; for (let k = 0; k <= n; k++) { const t = k / n, q = a.clone().addScaledVector(d, t * L); q.y -= t * t * 0.010 * S; const w = 0.00030 * S * (1 - t * 0.9); for (let m = 0; m < 3; m++) { const an = m * 2.094; P.push(q.x, q.y + Math.cos(an) * w, q.z + Math.sin(an) * w); } if (k) for (let m = 0; m < 3; m++) { const u = b + (k - 1) * 3 + m, v = b + (k - 1) * 3 + (m + 1) % 3; I.push(u, v, u + 3, v, v + 3, u + 3); } } } const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); wg.setIndex(I); wg.computeVertexNormals(); const wm = new THREE.Mesh(wg, addDyn(lit(new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.4, side: THREE.DoubleSide }), { quality: Q }))); wm.receiveShadow = true; head.add(wm); }
    // ---------- state ----------
    this.pos = new V3(); this.yaw = 0; this.vel = 0; this.state = ST.sit; this.t = 0; this.tgt = new V3(); this.look = new V3(0, 1, 5); this.phase = 0; this.time = 0; this.hop = 0; this.paw = 1; this.P = null; this.hy = this.hp = 0; this.blink = 3; 
    // what she is really doing; the fields above are only what is being drawn
    this.L = { pos: new V3(), yaw: 0, vel: 0, state: ST.sit, t: 0, tgt: new V3(), look: new V3(0, 1, 5), hop: 0, paw: 1 }; this.path = null; this.rest_ = 3; this.cool = 3; this.wake = 0; this.hits = 0; this.hitT = 0; this.madAt = null; this.mad = 0; this.net = null; this.purr = 0; this.keyed = -1;
    this.len = {}; for (const [a, b] of [['fu', 'fl'], ['fl', 'fp'], ['hu', 'hl'], ['hl', 'hm'], ['hm', 'hp']]) for (const s of ['L', 'R']) this.len[a + s] = this.rest[a + s].distanceTo(this.rest[b + s]);
  }
  // ---------- poses: where the hips, the chest, the feet and the tail go (metres, she faces -z) ----------
  target(o) {
    const t = this.time, st = this.state, ph = this.phase * Math.PI * 2, v = this.vel / this.S, br = Math.sin(t * 2.1) * 0.0016;
    const P = o, foot = (i, x, y, z, k = 0) => { const f = P.f[i]; f[0] = x; f[1] = y; f[2] = z; f[3] = k; }, tail = (a, b, c, d) => { P.t[0] = a; P.t[1] = b; P.t[2] = c; P.t[3] = d; }; // tail: lift at the root, curl along it, sideways swing, sideways curl
    P.neck = 0; P.roll = 0; P.py = 0.215 + br; P.pz = 0.135; P.pp = 0; P.cy = 0.215 + br * 1.4; P.cz = -0.055; P.cp = 0; P.hk = [0, 0]; P.jaw = 0; P.ear = 0; P.lid = 0.12; P.cx = P.px = 0; P.pw = P.cw = P.nw = P.cr = P.bow = P.curl = P.hw = P.hq = 0;
    const X4 = [-0.035, 0.035, -0.042, 0.042], Z4 = [-0.121, -0.121, 0.142, 0.142];
    if (st === ST.walk || st === ST.angry || st === ST.carry || (st === ST.stalk && v > 0.02)) {
      const run = sm(0.9, 1.7, v), low = st === ST.stalk ? 0.055 : 0, duty = lerp(0.64, 0.5, run), T = lerp(0.62, 0.36, sm(0.3, 1.9, v)), half = Math.min(0.105, v * T * duty * 0.5), off = run > 0.5 ? [0.5, 0, 0, 0.5] : [0.25, 0.75, 0, 0.5];
      for (let i = 0; i < 4; i++) { const u = (this.phase + off[i]) % 1; let z, y = 0, k = 0; if (u < duty) { const q = u / duty; z = lerp(-half, half, q); k = i > 1 ? sm(0.55, 1, q) * 0.55 : 0; } else { const q = (u - duty) / (1 - duty); z = lerp(half, -half, q * q * (3 - 2 * q)); y = Math.sin(q * Math.PI) * lerp(0.026, 0.046, run); k = (1 - q) * 0.6 * (i > 1 ? 1 : 1.5); } foot(i, X4[i] * lerp(0.72, 0.9, low * 18), y, Z4[i] + z, k); if (i > 1) P.hk[i - 2] = k; }
      const b = Math.sin(ph * 2); P.py += 0.0045 * b - low * 0.8; P.cy += -0.0045 * b - low - run * 0.01; P.pp = Math.sin(ph * 2 + 1) * 0.05 * run; P.px = Math.sin(ph) * 0.006; P.cx = -Math.sin(ph) * 0.005; P.roll = Math.sin(ph) * 0.05; P.neck = low ? -0.55 : -0.12 * run;
      if (st === ST.angry) { tail(0.70, 0.06, Math.sin(t * 9) * 0.28, 0); P.ear = 1; P.lid = 0.34; P.jaw = 0.25 + 0.2 * Math.sin(t * 7); } else if (low) { tail(-0.45, -0.10, Math.sin(t * 2.2) * 0.12, Math.sin(t * 5) * 0.12); P.ear = 0.1; } else tail(0.35 - run * 0.25, 0.02, Math.sin(ph) * 0.10, Math.sin(t * 1.7) * 0.05); if (st === ST.carry) { P.neck = 0.30; P.jaw = 0.42; P.cy += 0.010; tail(0.80, 0.04, Math.sin(t * 3) * 0.10, 0.06); } /* head high, very pleased with herself */
    } else if (st === ST.stalk) { // flat to the floor, back end wiggling
      const w = Math.sin(t * 13) * sm(0.15, 0.5, this.t); for (let i = 0; i < 4; i++) foot(i, X4[i], 0, Z4[i] + (i > 1 ? -0.035 : 0.02), i > 1 ? 0.35 : 0); P.py = 0.150; P.cy = 0.128; P.pp = -0.10; P.px = w * 0.011; P.roll = w * 0.10; P.hk = [0.35, 0.35]; P.neck = -0.45; tail(-0.75, -0.06, w * 0.10, Math.sin(t * 6) * 0.25);
    } else if (st === ST.pounce || st === ST.jump) this.leap(P, foot, tail, X4, Z4, st === ST.jump);
    else if (st === ST.sleep) { // curled up, chin on her paws, breathing slowly. She twitches when something disturbs her
      const b = Math.sin(t * 1.15), tw = Math.max(0, Math.sin(t * 0.83) - 0.93) * 9 * (this.stir || 0); const C = Cat.CURL; for (let k = 0; k < 4; k++) foot(k, ...C.f[k]); if (this.keyed >= 0) { const u = Cat.lifted(this.t, this.keyed); foot(0, C.k[0], 0.004 + 0.042 * u, C.k[2] + 0.026 * u, 0.10 - 0.45 * u); } /* one paw on what she is guarding; now and then it lifts */ P.hk = [1, 1]; P.curl = 1; P.px = C.p[0]; P.py = C.p[1] + b * 0.0030; P.pz = C.p[2]; P.cx = C.c[0]; P.cy = C.c[1] + b * 0.0046; P.cz = C.c[2]; P.pw = C.pw; P.cw = C.cw; P.roll = C.roll; P.cr = C.cr; P.pp = C.pp; P.cp = C.cp; P.bow = C.bow; P.nw = C.nw; P.neck = C.neck; P.hw = C.hw + tw * 0.05; P.hq = C.hq + b * 0.012; P.lid = 1; P.ear = 0.10 + tw * 0.5; tail(C.t[0], C.t[1], C.t[2] + tw * 0.10, C.t[3]);
    } else if (st === ST.play) { // down on her elbows, back end up, batting at it with one paw and then the other
      const k = t * 5.2, s = Math.floor(k) & 1, u = k % 1, hit = Math.sin(Math.PI * Math.min(1, u * 1.35)); this.reach(_a); _a.x = clamp(_a.x, -0.13, 0.13); _a.z = clamp(_a.z, -0.27, -0.13); for (let i = 2; i < 4; i++) foot(i, X4[i] * 1.15, 0, Z4[i] + 0.005, 0.1); foot(1 - s, X4[1 - s] * 1.5, 0, -0.150, 0.1); foot(s, lerp(X4[s] * 1.4, _a.x, hit * 0.9), 0.012 + 0.058 * Math.sin(Math.PI * u) , lerp(-0.150, _a.z, hit), 0.5 * hit); P.py = 0.205; P.pp = -0.16; P.cy = 0.128 + 0.006 * hit; P.cz = -0.062; P.cp = -0.14; P.roll = (s ? -1 : 1) * 0.07 * hit; P.neck = -0.42; P.jaw = 0.12 * hit; P.lid = 0; tail(0.25, 0.10, Math.sin(t * 7) * 0.35, Math.sin(t * 5) * 0.2);
    } else if (st === ST.eat) { // head down over something delicious
      const c = Math.sin(t * 11); for (let i = 0; i < 4; i++) foot(i, X4[i], 0, Z4[i] + (i < 2 ? 0.015 : 0)); P.py = 0.208; P.cy = 0.136; P.cz = -0.050; P.cp = -0.22; P.neck = -1.02; P.jaw = 0.16 + 0.14 * c; P.lid = 0.45; tail(0.45, 0.05, Math.sin(t * 1.9) * 0.18, 0.08);
    } else if (st === ST.lie) { // tucked up like a loaf
      foot(0, -0.040, 0, -0.105, 0.2); foot(1, 0.040, 0, -0.105, 0.2); foot(2, -0.056, 0, 0.075, 1); foot(3, 0.056, 0, 0.075, 1); P.hk = [1, 1]; P.py = 0.092 + br; P.pz = 0.125; P.cy = 0.098 + br * 1.5; P.cz = -0.045; P.neck = 0.42; P.lid = 0.62 + 0.25 * Math.sin(t * 0.4); tail(-1.0, -0.2, 0.55, 0.40);
    } else { // sitting; grooming is sitting with a paw at the mouth
      foot(0, -0.026, 0, -0.085); foot(1, 0.026, 0, -0.085); foot(2, -0.056, 0, 0.022, 1); foot(3, 0.056, 0, 0.022, 1); P.hk = [1, 1]; P.py = 0.085 + br * 0.5; P.pz = 0.092; P.pp = 0.62; P.cy = 0.222 + br; P.cz = -0.012; P.cp = 0.80; P.neck = 0.25; const sw = Math.sin(t * 0.9) * 0.5 + Math.sin(t * 2.3) * 0.2; tail(-1.25, -0.25, 0.45 + sw * 0.10, 0.40 + sw * 0.08);
      if (st === ST.groom) { const l = Math.sin(t * 6.5); foot(1, 0.012, 0.176 + l * 0.012, -0.098, 1.3); P.neck = -0.10; P.groom = 1; P.lid = 0.75; P.jaw = 0.2 + l * 0.15; }
    }
    if (st !== ST.groom) P.groom = 0; return P;
  }
  // rear up and strike: gather, spring, hit at HIT seconds, land
  leap(P, foot, tail, X4, Z4, calm) {
    const t = this.t, up = sm(0.02, 0.20, t) * (1 - sm(0.42, 0.74, t)) * (calm ? 0.42 : 1), k = calm ? 0 : sm(0.06, 0.20, t) * (1 - sm(0.30, 0.52, t)), crouch = (1 - sm(0.0, 0.10, t)) + sm(0.60, 0.74, t) * (1 - sm(0.80, 1.05, t));
    P.py = lerp(0.215, 0.235, up) - 0.07 * crouch; P.pz = lerp(0.135, 0.085, up); P.pp = up * 1.05; P.cy = lerp(0.215, 0.395, up) - 0.075 * crouch; P.cz = lerp(-0.055, -0.035, up); P.cp = up * 1.12; P.neck = up * 0.1 - 0.2 * crouch; P.ear = 0.35 * up; P.jaw = 0.5 * up; P.lid = 0; P.hk = [0.15 + crouch * 0.4, 0.15 + crouch * 0.4];
    for (let i = 2; i < 4; i++) foot(i, X4[i], this.hop > 0.02 ? 0.012 : 0, Z4[i] - 0.02, P.hk[0]);
    this.reach(_a); // the striking paw goes to the plane, the other hangs in front of her chest
    const s = this.paw, o = 1 - s, wind = sm(0.02, 0.12, t) * (1 - sm(0.12, 0.20, t)); foot(o, X4[o] * 1.3, lerp(0, 0.30, up), lerp(-0.121, -0.135, up), up * 1.2);
    foot(s, lerp(X4[s] * lerp(1, 1.8, up), _a.x + X4[s] * 1.4 * wind, k), lerp(lerp(0, 0.30, up), _a.y + 0.07 * wind, k), lerp(lerp(-0.121, -0.145, up), _a.z + 0.05 * wind, k), 0.2 * up); P.strike = k; tail(0.55 * up - 0.4, -0.02, Math.sin(this.time * 8) * 0.3 * up, 0.15);
  }
  // where something hangs from her teeth, in the world
  mouth(o) { const h = this.B.head; return o.copy(this.lips).applyQuaternion(h.quaternion).add(h.position).applyQuaternion(this.root.quaternion).add(this.root.position); }
  // the target seen from the cat, in metres
  reach(out) { out.copy(this.tgt).sub(this.root.position).applyAxisAngle(Y, -this.yaw).divideScalar(this.S); return out; }
  blank() { return { f: [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], t: [0, 0, 0, 0], hk: [0, 0], strike: 0, groom: 0 }; }
  // write the pose to the bones
  pose(dt) {
    this.time += dt; this.t += dt; const S = this.S, B = this.B, R = this.rest, st = this.state; this.root.position.copy(this.pos).setY(this.pos.y + this.hop); this.root.rotation.y = this.yaw;
    const v = this.vel / S; if (v > 0.02) this.phase = (this.phase + dt / lerp(0.62, 0.36, sm(0.3, 1.9, v))) % 1;
    const N = this.target(this.N ||= this.blank()); if (!this.P) this.P = JSON.parse(JSON.stringify(N)); const P = this.P, fast = st === ST.pounce || st === ST.jump ? 26 : st === ST.walk || st === ST.angry || st === ST.carry || st === ST.play ? 13 : st === ST.sleep ? 3.2 : 7, e = 1 - Math.exp(-fast * dt);
    for (const k of ['pw', 'cw', 'nw', 'cr', 'bow', 'curl', 'hw', 'hq', 'neck', 'roll', 'py', 'pz', 'pp', 'cy', 'cz', 'cp', 'cx', 'px', 'jaw', 'ear', 'lid', 'groom']) P[k] += (N[k] - P[k]) * e; for (let i = 0; i < 4; i++) { P.t[i] += (N.t[i] - P.t[i]) * Math.min(e, 1 - Math.exp(-7 * dt)); for (let j = 0; j < 4; j++) P.f[i][j] += (N.f[i][j] - P.f[i][j]) * (st === ST.pounce && i === this.paw ? 1 - Math.exp(-46 * dt) : st === ST.walk || st === ST.angry || st === ST.carry || st === ST.play ? 1 - Math.exp(-24 * dt) : e); } for (const i of [0, 1]) P.hk[i] += (N.hk[i] - P.hk[i]) * e;
    const set = (n, p, q) => { B[n].position.copy(p); B[n].quaternion.copy(q); }, off = (n, m, q, o) => o.subVectors(R[m], R[n]).applyQuaternion(q);
    // hips, back, chest
    const qp = this.qp ||= new Q4(), qc = this.qc ||= new Q4(), qs = this.qs ||= new Q4(), qn = this.qn ||= new Q4(), qh = this.qh ||= new Q4(), pp = this.ppv ||= new V3(), cp = this.cpv ||= new V3();
    pp.set(P.px, P.py, P.pz).multiplyScalar(S); cp.set(P.cx, P.cy, P.cz).multiplyScalar(S); qp.setFromAxisAngle(X, P.pp).multiply(_q.setFromAxisAngle(_e.set(0, 0, 1), P.roll)); qc.setFromAxisAngle(X, P.cp).multiply(_q.setFromAxisAngle(_e.set(0, 0, 1), P.cr - P.roll)); if (P.pw) qp.premultiply(_q.setFromAxisAngle(Y, P.pw)); if (P.cw) qc.premultiply(_q.setFromAxisAngle(Y, P.cw)); set('pelvis', pp, qp); set('chest', cp, qc);
    const sp = off('pelvis', 'spine', qp, _a).add(pp); sp.lerp(_b.lerpVectors(pp, cp, 0.48).add(_c.set(0, 0.012 * S, 0).applyQuaternion(_q.copy(qp).slerp(qc, 0.5))), 0.55); sp.x += P.bow * S; qs.copy(qp).slerp(qc, 0.5); set('spine', sp, qs);
    // neck and head: the head points where she is looking
    const lk = _d.copy(this.look).sub(this.root.position).applyAxisAngle(Y, -this.yaw).divideScalar(S); qn.copy(qc).slerp(_q.setFromAxisAngle(Y, P.cw + P.nw), 0.35 + 0.65 * P.curl).multiply(_q.setFromAxisAngle(X, P.neck)); const nk = off('chest', 'neck', qc, _a).add(cp); set('neck', nk, qn); const hd = off('neck', 'head', qn, _b).add(nk);
    lk.sub(_c.copy(hd).divideScalar(S)); let hy = clamp(Math.atan2(-lk.x, -lk.z), -1.25, 1.25), hp = clamp(Math.atan2(lk.y, Math.hypot(lk.x, lk.z)), -0.9, 1.15); if (Math.abs(Math.atan2(-lk.x, -lk.z)) > 2.3) hy *= 0.2; if (P.groom > 0.02) { hy = lerp(hy, -0.15, P.groom); hp = lerp(hp, -0.95 + Math.sin(this.time * 6.5) * 0.12, P.groom); }
    const he = 1 - Math.exp(-(st === ST.pounce ? 16 : 6) * dt); this.hy += (hy - this.hy) * he; this.hp += (hp - this.hp) * he; qh.setFromAxisAngle(Y, lerp(this.hy, P.hw, P.curl)).multiply(_q.setFromAxisAngle(X, lerp(this.hp, P.hq, P.curl))); if (P.curl > 0.01) qh.multiply(_q.setFromAxisAngle(_e.set(0, 0, 1), P.curl * Cat.CURL.hr)); set('head', hd, qh);
    for (const s of ['L', 'R']) { const x = s === 'L' ? 1 : -1, tw = Math.sin(this.time * 1.3 + x) > 0.96 ? 0.25 : 0; set('ear' + s, off('head', 'ear' + s, qh, _a).add(hd), _q.copy(qh).multiply(_q2.setFromAxisAngle(_e.set(0, 0, 1), x * (P.ear * 0.75 + tw))).multiply(_q3.setFromAxisAngle(X, -P.ear * 0.55))); }
    set('jaw', off('head', 'jaw', qh, _a).add(hd), _q.copy(qh).multiply(_q2.setFromAxisAngle(X, -P.jaw * 0.5)));
    // legs: put each paw where it should be and bend the joints to suit
    for (let i = 0; i < 4; i++) {
      const s = i & 1 ? 'R' : 'L', f = P.f[i], front = i < 2, k = front ? 'f' : 'h', root = front ? 'chest' : 'pelvis', rq = front ? qc : qp, rp = front ? cp : pp, j0 = off(root, k + 'u' + s, rq, this.j0 ||= new V3()).add(rp), kf = f[3];
      const pawQ = this.pq ||= new Q4(), end = this.je ||= new V3(); pawQ.setFromAxisAngle(X, front ? -kf : 0); if (P.curl > 0.01) pawQ.premultiply(_q.setFromAxisAngle(Y, front ? P.cw : P.pw));
      if (front) { // f = middle of the paw on the floor; the wrist sits above and behind it
        end.set(f[0] * S, f[1] * S + R['fp' + s].y, f[2] * S + (R['fp' + s].z + 0.121 * S)); if (kf) { _a.set(0, -R['fp' + s].y, -0.023 * S); end.add(_a).sub(_b.copy(_a).applyQuaternion(pawQ)); } this.limb(j0, end, 'fu' + s, 'fl' + s, 'fp' + s, 1, 0.985, P.cw); set('fp' + s, end, pawQ);
      } else { // the back foot can lie flat (sitting) or stand on its toes
        const hk = P.hk[i - 2], toe = (this.toe ||= new V3()).set(f[0] * S, f[1] * S + R['hp' + s].y, f[2] * S + (R['hp' + s].z - 0.142 * S)), flat = hk > 0.7 ? (hk - 0.7) / 0.3 : 0, mq = _q3.setFromAxisAngle(X, flat ? lerp(0, 1.02, flat) : -hk * 0.55); if (P.curl > 0.01) mq.premultiply(_q.setFromAxisAngle(Y, P.pw)); end.subVectors(R['hm' + s], R['hp' + s]).applyQuaternion(mq).add(toe); const h2 = end.clone(); this.limb(j0, h2, 'hu' + s, 'hl' + s, 'hm' + s, -1, 0.985, P.pw);
        B['hm' + s].position.copy(h2); B['hm' + s].quaternion.setFromUnitVectors(_a.subVectors(R['hp' + s], R['hm' + s]).normalize(), _b.subVectors(toe, h2).normalize()); set('hp' + s, toe.sub(h2).setLength(this.len['hm' + s]).add(h2), pawQ.setFromAxisAngle(X, f[1] > 0.004 ? -0.5 * Math.min(1, f[1] / 0.03) : 0));
      }
    }
    // tail
    let tq = this.tq ||= new Q4(); tq.copy(qp); if (P.curl > 0.01) tq.slerp(_q.setFromAxisAngle(Y, P.pw), P.curl); tq.multiply(_q.setFromAxisAngle(X, -P.t[0])).multiply(_q.setFromAxisAngle(Y, P.t[2])); const tp = off('pelvis', 't0', qp, this.tp ||= new V3()).add(pp), flr = 0.016 * S;
    for (let i = 0; i < 7; i++) { const n = 't' + i; if (i) { tq.multiply(_q.setFromAxisAngle(X, -P.t[1])).multiply(_q.setFromAxisAngle(Y, P.t[3])); } B[n].position.copy(tp); B[n].quaternion.copy(tq); const L = _a.subVectors(i < 6 ? R['t' + (i + 1)] : _b.copy(R.t6).add(_c.set(0, 0.041 * S, -0.014 * S)), R[n]), d = L.applyQuaternion(tq); if (tp.y + d.y < flr) { const h = Math.hypot(d.x, d.z) || 1e-4, l = d.length(), y = Math.max(flr - tp.y, -l * 0.95), w = Math.sqrt(l * l - y * y) / h; _b.set(d.x * w, y, d.z * w); B[n].quaternion.premultiply(_q.setFromUnitVectors(_c.copy(d).normalize(), _e.copy(_b).normalize())); d.copy(_b); } tp.add(d); }
    // eyes: lids close from above, and she blinks now and then
    this.blink -= dt; if (this.blink < -0.16) this.blink = rnd(1.8, 6); const bl = this.blink < 0 ? Math.sin(-this.blink / 0.16 * Math.PI) : 0, lid = Math.max(P.lid, bl); for (const E of this.eyes) this.lids(E, clamp(1 - lid, 0, 1), P.ear * 0.55); this.pup.value += ((st === ST.stalk || st === ST.pounce ? 1 : 0.22) - this.pup.value) * Math.min(1, dt * 4);
    this.root.visible = true;
  }
  // two-bone limb from a to b; dir says which way the middle joint points. b is pulled in when out of reach.
  limb(a, b, n0, n1, n2, dir, max, yaw = 0) {
    const B = this.B, R = this.rest, L1 = this.len[n0], L2 = this.len[n1], d = _a.subVectors(b, a); let l = d.length(); const m = (L1 + L2) * max; if (l > m) { d.multiplyScalar(m / l); b.copy(a).add(d); l = m; } l = Math.max(l, Math.abs(L1 - L2) * 1.05); const u = d.normalize(), c = clamp((L1 * L1 + l * l - L2 * L2) / (2 * L1 * l), -1, 1), pole = _b.set(Math.sin(yaw) * dir, 0, Math.cos(yaw) * dir); pole.addScaledVector(u, -pole.dot(u)); if (pole.lengthSq() < 1e-6) pole.set(0, dir, 0); pole.normalize();
    const j = _c.copy(a).addScaledVector(u, L1 * c).addScaledVector(pole, L1 * Math.sqrt(1 - c * c)); B[n0].position.copy(a); B[n0].quaternion.setFromUnitVectors(_d.subVectors(R[n1], R[n0]).normalize(), _e.subVectors(j, a).normalize()); B[n1].position.copy(j); B[n1].quaternion.setFromUnitVectors(_d.subVectors(R[n2], R[n1]).normalize(), _e.subVectors(b, j).normalize());
  }
  // ---------- what she draws ----------
  copy(a) { this.pos.copy(a.pos); this.yaw = a.yaw; this.vel = a.vel; this.state = a.state; this.t = a.t; this.tgt.copy(a.tgt); this.look.copy(a.look); this.hop = a.hop; this.paw = a.paw; }
  snap() { const L = this.L; return { ...L, pos: L.pos.clone(), tgt: L.tgt.clone(), look: L.look.clone() }; }
  show(A, B, k) { this.copy(A); if (B && B.state === A.state) { this.pos.lerpVectors(A.pos, B.pos, k); this.hop = lerp(A.hop, B.hop, k); this.t = lerp(A.t, B.t, k); } const t = this.t; this.pose(0.02); this.t = t; }
  restore() { this.P = null; }
  draw(dt) { const s = this.state; this.copy(this.L); if (s !== this.state && this.state === ST.pounce) this.P && (this.P.strike = 0); this.pose(dt); }
  // ---------- her mind (host, or solo) ----------
  place(x, z) { this.spot = null; this.L.pos.set(x, 0, z).multiplyScalar(this.S); this.path = null; this.L.state = ST.sit; this.L.t = 0; }
  go(x, z, state = ST.walk) { const L = this.L; if (this.spot) { this.after = [x, z, state]; this.hopTo([this.spot[3], 0, this.spot[4]], null); return true; } const p = this.floor?.path(L.pos.x, L.pos.z, x, z); if (!p || p.length < 2) return false; this.path = p; this.leg = 1; L.state = state; L.t = 0; return true; }
  // up onto a table, or back down
  hopTo(to, spot) { const L = this.L; this.path = null; this.a0 = L.pos.clone(); this.a1 = new V3(...to).multiplyScalar(spot ? this.S : 1); this.next = spot; L.state = ST.jump; L.t = 0; L.vel = 0; if (Math.random() < 0.3) this.say('meow', 1.2, 0.5); }
  jumping(dt) { const L = this.L, t = L.t, k = clamp((t - 0.10) / 0.42, 0, 1), up = this.a1.y > this.a0.y; this.turnTo(this.a1, dt, 12); L.pos.lerpVectors(this.a0, this.a1, sm(0, 1, k)); L.pos.y = lerp(this.a0.y, this.a1.y, up ? sm(0, 0.7, k) : sm(0.25, 1, k)); L.hop = Math.sin(k * Math.PI) * (up ? 0.16 : 0.10) * this.S; if (t > 0.92) { L.hop = 0; L.pos.copy(this.a1); this.spot = this.next; const a = this.after; this.after = null; if (a) { if (!this.go(a[0], a[1], a[2])) this.settle(); } else { this.settle(this.spot && Math.random() < 0.7 ? ST.sit : null); if (this.spot) this.rest_ = rnd(9, 20); } } }
  settle(s = null) { const L = this.L; this.path = null; L.vel = 0; const r = Math.random(); L.state = s ?? (r < 0.5 ? ST.sit : r < 0.75 ? ST.groom : ST.lie); L.t = 0; this.rest_ = L.state === ST.lie ? rnd(9, 18) : rnd(4, 11); }
  // someone shot her. She is fine, but she is not happy.
  shotBy(id) { if (this.brain) { this.brain.shot(id); return; } this.hits++; this.hitT = 4; const L = this.L; if (this.mad <= 0 && this.hits >= 6 && this.G.who(id)) { this.mad = 9; this.madAt = id; this.hits = 0; this.cool = Math.min(this.cool, 0.4); this.say('hiss', 1); this.G.catMad(id); } else if (L.state === ST.lie || L.state === ST.groom || L.state === ST.sit) { this.say('meow', 1.15); this.flee(); } }
  flee() { for (let i = 0; i < 8; i++) { const q = this.floor?.random(); if (q && this.go(q[0], q[1])) return; } }
  say(n, rate = 1, vol = 0.9) { const p = _e.copy(this.L.pos).setY(this.L.pos.y + 0.34 * this.S).clone(); this.G.sound.play(n, { pos: p, vol, rate, ref: 1.1 }); this.G.broadcast({ t: 'cv', n, r: rate }); }
  think(dt) {
    if (this.brain) { this.brain.think(dt); return; } /* Operation Marmalade: prowl.js */
    const G = this.G, L = this.L, S = this.S; L.t += dt; this.cool -= dt; this.mad -= dt; if ((this.hitT -= dt) <= 0) this.hits = 0; if (L.state === ST.pounce) { this.strike(dt); return; } if (L.state === ST.jump) { this.jumping(dt); return; }
    const eye = _d.copy(L.pos).setY(L.pos.y + 0.33 * S), mad = this.mad > 0 && G.who(this.madAt), foe = mad && mad.alive ? mad : null; let near = null, nd = 5.2, prey = null, pd = 9;
    for (const p of G.prey()) { if (!p.alive || p.inv > 0 || (p.army && Math.hypot(p.vel.x, p.vel.z) < 0.2)) continue; // small things only count when they move
      const d = p.pos.distanceTo(eye); if (d < nd && G.world.clear(eye, p.pos)) { nd = d; near = p; const h = Math.hypot(p.pos.x - L.pos.x, p.pos.z - L.pos.z), low = p.pos.y - L.pos.y < 1.12 * S && p.pos.y > L.pos.y - 0.45 * S; if (low && h < 2.2 * S && h < pd && (!foe || p === foe)) { pd = h; prey = p; } } }
    const aim = foe || prey || near; if (aim) L.look.lerp(aim.pos, 1 - Math.exp(-8 * dt)); else { _a.set(-Math.sin(L.yaw), 0, -Math.cos(L.yaw)).multiplyScalar(2).add(eye); _a.y = eye.y - 0.1 + Math.sin(L.t * 0.7) * 0.15; L.look.lerp(_a, 1 - Math.exp(-3 * dt)); }
    if (prey && this.cool <= 0) { // where will it be when the paw gets there?
      const at = _a.copy(prey.pos).addScaledVector(prey.vel, HIT), h = Math.hypot(at.x - L.pos.x, at.z - L.pos.z); if (h < (foe ? 1.45 : 1.2) * S && at.y - L.pos.y < 1.12 * S && at.y > 0.02 && this.turnTo(at, dt, 14) < 0.9) { this.spring(prey, at); return; }
      if (L.state !== ST.stalk && L.state !== ST.angry && pd < 1.9 * S && Math.random() < dt * 5) { L.state = ST.stalk; L.t = 0; L.vel = 0; this.path = null; this.preyId = prey.id; if (prey.army) { if (prey === G.army.me) G.hud.center('Marmalade has seen you.\nStand still!', 1.6); } else if (prey === G.me) G.hud.center('Marmalade has seen you.\nClimb!', 1.4); else G.tellOne(prey.id, { t: 'cw' }); }
    }
    if (foe) { if (L.state !== ST.angry || (this.repath = (this.repath || 0) - dt) <= 0) { this.repath = 0.5; if (!this.go(foe.pos.x, foe.pos.z, ST.angry)) { L.state = ST.angry; this.path = null; } } }
    else if (L.state === ST.angry) this.settle(ST.sit);
    if (L.state === ST.stalk) { if (prey) this.turnTo(prey.pos, dt, 9); if (L.t > 2.6 || (!prey && L.t > 0.7)) this.settle(ST.sit); return; }
    if (this.path) this.walk(dt, L.state === ST.angry ? 2.1 : this.rush ? 1.5 : 0.85); else { L.vel = 0; if (L.state === ST.walk) this.settle(); }
    if (!this.path && L.state !== ST.angry && (this.rest_ -= dt) <= 0) { if (this.want) { const w = this.want; this.want = null; if (Math.hypot(w[3] - L.pos.x, w[4] - L.pos.z) < 0.5) { this.hopTo([w[0], w[1], w[2]], w); return; } } this.wander(); }
    if (L.state === ST.sit && near && this.cool < -2 && Math.random() < dt * 0.10) this.say('meow', rnd(0.92, 1.1), 0.7);
  }
  wander() { const G = this.G, H = [...G.prey()].filter(p => p.alive), P = H.filter(p => !p.bot), who = P.length && Math.random() < 0.55 ? P[Math.floor(Math.random() * P.length)] : H.length ? H[Math.floor(Math.random() * H.length)] : null, L = this.L; this.rush = Math.random() < 0.55; this.want = null;
    // most often she picks a table with a good view of somebody
    if (this.floor.perch.length && Math.random() < 0.62) { const near = who && Math.random() < 0.75 ? who.pos : L.pos, S = [...this.floor.perch].filter(q => q !== this.spot).sort((a, b) => Math.hypot(a[0] * this.S - near.x, a[2] * this.S - near.z) - Math.hypot(b[0] * this.S - near.x, b[2] * this.S - near.z)), q = S[Math.floor(Math.random() * Math.min(4, S.length))]; if (q && this.go(q[3], q[4])) { this.want = q; return; } } for (let i = 0; i < 10; i++) { let q = this.floor.random(); if (H.length && i < 5 && Math.random() < 0.6) { const p = H[Math.floor(Math.random() * H.length)]; q = this.floor.nearest(p.pos.x + rnd(-1.5, 1.5) * this.S, p.pos.z + rnd(-1.5, 1.5) * this.S) || q; } if (q && Math.hypot(q[0] - this.L.pos.x, q[1] - this.L.pos.z) > 1.2 && this.go(q[0], q[1])) return; } this.settle(); }
  // turn toward a point; returns how far off she still is
  turnTo(p, dt, rate) { const L = this.L, want = Math.atan2(-(p.x - L.pos.x), -(p.z - L.pos.z)); let d = want - L.yaw; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; L.yaw += clamp(d, -rate * dt, rate * dt); return Math.abs(d); }
  walk(dt, v) { const L = this.L, q = this.path[this.leg]; _a.set(q[0], 0, q[1]); const far = Math.hypot(q[0] - L.pos.x, q[1] - L.pos.z), off = this.turnTo(_a, dt, v > 1.8 ? 9 : 6.5), want = v * this.S * clamp(1.25 - off * 1.3, 0.06, 1) * (this.leg === this.path.length - 1 ? clamp(far / 0.5, 0.3, 1) : 1); L.vel += (want - L.vel) * Math.min(1, dt * 5); L.pos.x -= Math.sin(L.yaw) * L.vel * dt; L.pos.z -= Math.cos(L.yaw) * L.vel * dt; { // stay on the line that was checked for furniture, firmly so when she brushes against something
      const a = this.path[this.leg - 1], dx = q[0] - a[0], dz = q[1] - a[1], l2 = dx * dx + dz * dz || 1, u = clamp(((L.pos.x - a[0]) * dx + (L.pos.z - a[1]) * dz) / l2, 0, 1), k = Math.min(1, dt * (this.floor.free(L.pos.x, L.pos.z) ? 1.2 : 12)); L.pos.x += (a[0] + dx * u - L.pos.x) * k; L.pos.z += (a[1] + dz * u - L.pos.z) * k; }
    this.stuck = (this.stuckAt ||= new V3()).distanceTo(L.pos) > 0.12 ? (this.stuckAt.copy(L.pos), 0) : (this.stuck || 0) + dt; if (this.stuck > 1) { const m = Math.min(1, dt * 3); L.pos.x += (q[0] - L.pos.x) * m; L.pos.z += (q[1] - L.pos.z) * m; }
    if (Math.hypot(q[0] - L.pos.x, q[1] - L.pos.z) < (this.leg < this.path.length - 1 ? 0.34 : 0.18)) { if (++this.leg >= this.path.length) { this.path = null; if (L.state === ST.walk) { this.settle(this.want ? ST.sit : null); if (this.want) this.rest_ = 0.5; } } } }
  spring(p, at) {
    const L = this.L, S = this.S; L.state = ST.pounce; L.t = 0; L.vel = 0; this.path = null; this.preyId = p.id; this.done = false; L.tgt.copy(at); L.paw = Math.random() < 0.5 ? 0 : 1; this.from = L.pos.clone(); const d = new V3(at.x - L.pos.x, 0, at.z - L.pos.z), h = d.length(), mv = clamp(h - 0.17 * S, -0.1 * S, 1.25 * S); d.normalize(); this.to = L.pos.clone().addScaledVector(d, mv); this.dive = false;
    if (this.spot) { const n = h > 0.42 * S && this.floor.nearest(at.x, at.z, 4); if (n && Math.hypot(n[0] - L.pos.x, n[1] - L.pos.z) < 1.5 * S) { this.to.set(n[0], 0, n[1]); this.dive = true; } else this.to.copy(this.from).addScaledVector(d, clamp(mv, 0, 0.12 * S)); } // off the table after it, or a swipe from where she sits
    else for (let k = 0.75; k > -0.1 && !this.floor.free(this.to.x, this.to.z); k -= 0.25) this.to.copy(this.from).addScaledVector(d, mv * Math.max(0, k)); this.up = clamp(at.y - L.pos.y - 0.50 * S, 0, 0.64 * S);
    this.say('swish', 1, 0.8);
  }
  strike(dt) {
    const L = this.L, G = this.G, p = G.who(this.preyId), t = L.t; if (p && p.alive && t < HIT) { _a.copy(p.pos).addScaledVector(p.vel, HIT - t); L.tgt.lerp(_a, Math.min(1, dt * 9 * (this.brain ? this.brain.K.track : 1))); L.look.copy(p.pos); } this.turnTo(L.tgt, dt, 8);
    const k = this.dive ? sm(0.03, 0.40, t) : sm(0.03, 0.24, t); L.pos.lerpVectors(this.from, this.to, k).setY(this.dive ? this.from.y * (1 - sm(0.22, 0.56, t)) : this.from.y); L.hop = this.up * (t < 0.22 ? sm(0.03, 0.22, t) : Math.max(0, 1 - Math.pow((t - 0.22) / 0.34, 2)));
    if (!this.done && t >= HIT) { this.done = true; if (p && p.alive && !(p.inv > 0) && p.pos.distanceTo(L.tgt) < 0.17 + p.hitR * 0.6) { const v = new V3(L.paw ? -1 : 1, -0.15, -0.35).applyAxisAngle(Y, L.yaw).normalize().multiplyScalar(2.6); G.swat(p, v); } }
    if (t > 1.05) { L.hop = 0; if (this.dive) { this.spot = null; L.pos.y = 0; } else if (this.spot) L.pos.copy(this.from); this.cool = this.mad > 0 ? 0.9 : this.army ? rnd(9, 17) : rnd(2.2, 4.5); if (this.mad > 0) { L.state = ST.angry; L.t = 0; this.repath = 0; } else { this.settle(ST.sit); this.rest_ = rnd(1.5, 4); if (this.done && Math.random() < 0.35) L.state = ST.groom; } }
  }
  // does this bullet touch her?
  touched(a, b, seg) { const L = this.L, S = this.S, f = _a.set(-Math.sin(L.yaw), 0, -Math.cos(L.yaw)), sit = L.state === ST.sit || L.state === ST.groom, h = L.hop; if (Math.hypot(b.x - L.pos.x, b.z - L.pos.z) > 1.4 || b.y > 1.4 + h + L.pos.y) return false; const c = _b; for (const [z, y, r] of sit ? [[0.02, 0.15, 0.09], [0.06, 0.34, 0.055]] : [[-0.12, 0.2, 0.075], [0.05, 0.2, 0.075], [0.23, 0.29, 0.055]]) if (seg(a, b, c.copy(L.pos).addScaledVector(f, z * S).setY(L.pos.y + y * S + h)) < r * S) return true; return false; }
  pack() { const L = this.L, r = v => Math.round(v * 1000) / 1000; return [r(L.pos.x), r(L.pos.z), r(L.yaw), L.state, r(L.t), r(L.tgt.x), r(L.tgt.y), r(L.tgt.z), r(L.hop), L.paw, r(L.vel), r(L.look.x), r(L.look.y), r(L.look.z), r(L.pos.y)]; }
  unpack(a) { if (Array.isArray(a) && a.length === 15 && a.every(Number.isFinite)) this.net = a; }
  follow(dt) { const a = this.net, L = this.L; L.t += dt; if (!a) return; const k = 1 - Math.exp(-12 * dt), far = Math.hypot(a[0] - L.pos.x, a[1] - L.pos.z) > 2; L.pos.x = far ? a[0] : lerp(L.pos.x, a[0], k); L.pos.z = far ? a[1] : lerp(L.pos.z, a[1], k); let d = a[2] - L.yaw; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; L.yaw += d * k; if (L.state !== a[3] || Math.abs(L.t - a[4]) > 0.35) { L.state = a[3]; L.t = a[4]; } L.tgt.set(a[5], a[6], a[7]); L.hop = lerp(L.hop, a[8], 1 - Math.exp(-22 * dt)); L.paw = a[9] ? 1 : 0; L.vel = a[10]; L.look.set(a[11], a[12], a[13]); L.pos.y = lerp(L.pos.y, a[14], 1 - Math.exp(-20 * dt)); }
  // fewer layers of fur, on a simpler shape, when she is far from the camera
  detail(eye) {
    const d = eye.distanceTo(this.root.position), n = this.layers.length - 1, far = d > (this.far ? 3.6 : 4), keep = Math.max(1, Math.round(n * (d < 2.2 ? 1 : d < 4.5 ? 0.6 : d < 8 ? 0.35 : 0.2))); if (n) for (let i = 1; i <= n; i++) this.layers[i].visible = Math.floor(i * keep / n) !== Math.floor((i - 1) * keep / n);
    if (far !== this.far) { this.far = far; for (const m of this.layers) m.geometry = far && this.lightGeo ? this.lightGeo : this.fullGeo; }
  }
}

const HIT = 0.20; // seconds from the start of a leap to the blow

// Where her paws can go: a grid of the floor worked out ahead of time (tools/floor.mjs), with the shortest way round the furniture.
class Floor {
  constructor(J, S) { this.w = J.w; this.h = J.h; this.c = J.cell * S; this.ox = J.x * S; this.oz = J.z * S; const b = atob(J.bits); this.g = new Uint8Array(this.w * this.h); for (let i = 0; i < this.g.length; i++) this.g[i] = b.charCodeAt(i >> 3) >> (i & 7) & 1; this.all = this.g.slice(); this.open = []; for (let i = 0; i < this.g.length; i++) if (this.g[i]) this.open.push(i); this.perch = this.perches = (J.perch || []).map(([x, y, z, ax, az]) => [x, y, z, ax * S, az * S]); }
  id(x, z) { const i = Math.floor((x - this.ox) / this.c), j = Math.floor((z - this.oz) / this.c); return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i; }
  at(i) { return [this.ox + (i % this.w + 0.5) * this.c, this.oz + (Math.floor(i / this.w) + 0.5) * this.c]; }
  free(x, z) { const i = this.id(x, z); return i >= 0 && !!this.g[i]; }
  // the whole house again
  restore() { this.g.set(this.all); this.perch = this.perches; this.open = []; for (let i = 0; i < this.g.length; i++) if (this.g[i]) this.open.push(i); }
  // shut or open the squares round a place
  bar(x, z, w, d, open) { for (let i = 0; i < this.g.length; i++) { const [a, b] = this.at(i); if (Math.abs(a - x) < w && Math.abs(b - z) < d) this.g[i] = open ? this.all[i] : 0; } }
  // keep to one part of the house, and off some of it
  block(zone, shut) { this.open = []; for (let i = 0; i < this.g.length; i++) { const [x, z] = this.at(i); this.g[i] = zone(x, z) && !shut(x, z) ? 1 : 0; if (this.g[i]) this.open.push(i); } this.perch = this.perch.filter(q => zone(q[3], q[4])); }
  random() { return this.at(this.open[Math.floor(Math.random() * this.open.length)]); }
  nearest(x, z, R = 9) { const i0 = Math.floor((x - this.ox) / this.c), j0 = Math.floor((z - this.oz) / this.c); let b = -1, bd = 1e9; for (let j = j0 - R; j <= j0 + R; j++) for (let i = i0 - R; i <= i0 + R; i++) if (i >= 0 && j >= 0 && i < this.w && j < this.h && this.g[j * this.w + i]) { const d = (i - i0) ** 2 + (j - j0) ** 2; if (d < bd) { bd = d; b = j * this.w + i; } } return b < 0 ? null : this.at(b); }
  sees(a, b) { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / this.c * 2.5); for (let i = 1; i < n; i++) if (!this.free(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n))) return false; return true; }
  path(x0, z0, x1, z1) {
    const A = this.nearest(x0, z0), B = this.nearest(x1, z1); if (!A || !B) return null; const s = this.id(...A), e = this.id(...B), W = this.w, N = this.g.length, G = this.cost ||= new Float32Array(N), F = this.from ||= new Int32Array(N); G.fill(1e9); G[s] = 0; F[s] = -1; const heap = [[0, s]], push = q => { let i = heap.push(q) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; }, ex = e % W, ey = Math.floor(e / W);
    while (heap.length) { const [, u] = pop(); if (u === e) break; const x = u % W, y = Math.floor(u / W); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= this.h) continue; const v = ny * W + nx; if (!this.g[v] || (dx && dy && (!this.g[y * W + nx] || !this.g[ny * W + x]))) continue; const g = G[u] + (dx && dy ? 1.414 : 1); if (g < G[v] - 1e-4) { G[v] = g; F[v] = u; push([g + Math.hypot(nx - ex, ny - ey), v]); } } }
    if (G[e] >= 1e9) return null; const P = []; for (let u = e; u >= 0; u = F[u]) P.push(this.at(u)); P.reverse(); const O = [P[0]]; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 40); while (j > i + 1 && !this.sees(P[i], P[j])) j--; O.push(P[j]); i = j; } return O; // straighten the way
  }
}
