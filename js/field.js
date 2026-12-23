// The army men's battlefield in the playroom: the toys that make it, what a soldier bumps into, and how bots find their way.
// Built ahead of time by tools/field.mjs. Loaded only when somebody plays the mode.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MeshBVH } from './../lib/three-mesh-bvh.module.js';
import { lit, U } from './shaders.js?v=26';
import { loadTex } from './world.js?v=26';
import { lodReady, lighter } from './lod.js?v=26';

const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, VER = '?v=26', _a = new V3(), _b = new V3(), _tp = new V3(), _cp = new V3(), _d = new V3(), _box = new THREE.Box3(), _seg = new THREE.Line3(), _ray = new THREE.Ray();
export async function unpack(url) { const buf = await (await fetch(url + VER)).arrayBuffer(), n = new DataView(buf).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); return { J, part: (k, T) => { const [, at, len] = J.parts.find(p => p[0] === k); return T ? new T(buf.slice(4 + n + at, 4 + n + at + len)) : new Uint8Array(buf, 4 + n + at, len); }, buf, at: 4 + n }; }

export class Field {
  static async load(G) { const [f, n, sh, tex] = await Promise.all([unpack('assets/army/field.bin'), unpack('assets/army/nav.bin'), loadTex('army/shade', { srgb: false, flip: false, repeat: false, full: true }), loadTex('tex/toybox_c', { flip: false, repeat: false }), MeshoptDecoder.ready, lodReady]); return new Field(G, f, n, sh, tex); }
  constructor(G, f, nv, shade, tex) {
    this.G = G; const W = G.world, S = this.S = W.S, J = f.J, Q = G.Q; this.root = new THREE.Group(); this.root.visible = false; G.scene.add(this.root);
    // ---------- the toys, as one mesh ----------
    const vb = new Uint8Array(J.nv * 24), ib = new Uint8Array(J.ni * 4); MeshoptDecoder.decodeVertexBuffer(vb, J.nv, 24, f.part('v')); MeshoptDecoder.decodeIndexBuffer(ib, J.ni, 4, f.part('i')); const g = new THREE.BufferGeometry(), u16 = new Uint16Array(vb.buffer), pos = new Float32Array(J.nv * 3); for (let i = 0; i < J.nv; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = (J.lo[k] + u16[i * 12 + k] / 65535 * J.size[k]) * S;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const I8 = new THREE.InterleavedBuffer(new Int8Array(vb.buffer), 24), U8 = new THREE.InterleavedBuffer(vb, 24), U16 = new THREE.InterleavedBuffer(u16, 12); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(I8, 3, 8, true)); g.setAttribute('uv', new THREE.InterleavedBufferAttribute(U16, 2, 6, true)); g.setAttribute('tint', new THREE.InterleavedBufferAttribute(U8, 4, 16, true)); g.setAttribute('_rm', new THREE.InterleavedBufferAttribute(U8, 4, 20, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ib.buffer), 1));
    const mat = this.mat = G.addDyn(lit(new THREE.MeshStandardMaterial({ map: tex }), { quality: Q, rm: true, ao: 'vT.a', vPars: 'attribute vec4 tint; centroid varying vec4 vT;', v: 'vT = tint;', fPars: 'centroid varying vec4 vT; float fh(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y)*p.z); }',
      fMap: 'diffuseColor.rgb *= vT.rgb*vT.rgb; { float k = smoothstep(1.1, .1, distance(vWP, cameraPosition)); if (k > 0.) { vec3 q = vWP*760.; float n = fh(floor(q))*.6 + fh(floor(q*.31))*.4; diffuseColor.rgb *= 1. + (n - .5)*.16*k; } }' }));
    // cut it up so that only what is on screen gets drawn
    const IX = g.index.array, tiles = new Map(); for (let i = 0; i < IX.length; i += 3) { const k = Math.floor(pos[IX[i] * 3] / 2.2) * 64 + Math.floor(pos[IX[i] * 3 + 2] / 2.2); let t = tiles.get(k); if (!t) tiles.set(k, t = []); t.push(IX[i], IX[i + 1], IX[i + 2]); }
    this.tiles = []; for (const t of tiles.values()) { const q = new THREE.BufferGeometry(), I = Uint32Array.from(t); for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, a); q.setIndex(new THREE.BufferAttribute(I, 1)); const bb = new THREE.Box3(); for (const i of t) bb.expandByPoint(_a.fromArray(pos, i * 3)); q.boundingBox = bb; q.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(q, mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 1.5; const L = lighter(I, pos, 0.25, 0.004); m.userData.lod = [q.index, L ? new THREE.BufferAttribute(L, 1) : q.index]; this.tiles.push(m); this.root.add(m); }
    // ---------- what gets in the way ----------
    const col = f.part('col', Float32Array).map(v => v * S), nToys = J.toys * 9, box = [-8.4, 0.75, 7.9, 14.0].map(v => v * S), cp = W.collision, L = []; for (let i = 0; i < cp.length; i += 9) { const x0 = Math.min(cp[i], cp[i + 3], cp[i + 6]), x1 = Math.max(cp[i], cp[i + 3], cp[i + 6]), z0 = Math.min(cp[i + 2], cp[i + 5], cp[i + 8]), z1 = Math.max(cp[i + 2], cp[i + 5], cp[i + 8]); if (x1 > box[0] && x0 < box[1] && z1 > box[2] && z0 < box[3]) for (let k = 0; k < 9; k++) L.push(cp[i + k]); }
    const mk = a => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(a, 3)); return new MeshBVH(q, { maxLeafTris: 6 }); }, both = new Float32Array(L.length + col.length); both.set(L); both.set(col, L.length); this.bvh = mk(both); this.toys = { bvh: mk(col.slice(0, nToys)), surf: 'wood' };
    // ---------- soft shadows on the floor under them ----------
    U.tShade.value = shade; shade.wrapS = shade.wrapT = THREE.ClampToEdgeWrapping; const w = 8.25 * S, h = 5.5 * S; U.shadeM.value.set(1 / w, 1 / h, 8 * S / w, -8.25 * S / h);
    // ---------- the rug's pile, thick as grass from down there ----------
    const n = Q === 'high' ? 12 : Q === 'medium' ? 6 : 0; let rug = null; W.rooms.play.group.traverse(o => { if (o.userData?.mat === 'rugkids') rug = o; }); this.pile = []; if (rug && n) for (let i = 1; i <= n; i++) { const fh = i / n, m = W.material('rugkids', 'play', 'lm', { extraU: { ph: { value: fh } }, fPars: 'uniform float ph; float rh(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }',
      fMap: 'if (vNormal.y < -9.) discard; { vec2 q = vWP.xz*430.; q += (rh(floor(vWP.xz*24.)) - .5)*ph*.9 + vec2(sin(vWP.z*31.), cos(vWP.x*27.))*ph*.55; vec2 c = floor(q); float r = rh(c), r2 = rh(c + 7.7), D = distance(vWP, cameraPosition), px = max(length(dFdx(q)), length(dFdy(q))), bl = smoothstep(.35, 1.3, px); float th = ph/(.45 + .55*r); if (D > 3.4) discard; float rad = .60*pow(max(1. - th, 0.), .55), d = length(fract(q) - .5 - (vec2(r, r2) - .5)*.4), far = smoothstep(3.4, 1.4, D); if (mix(step(d, rad), step(r2, pow(max(1. - ph, 0.), .8)*far), bl) < .5 || ph > far + .1) discard; diffuseColor.rgb *= mix(.50, 1.22, ph)*(.80 + .40*r2); }' });
      m.normalMap = null; m.side = THREE.FrontSide; const q = new THREE.Mesh(rug.geometry, m); q.applyMatrix4(rug.matrixWorld); q.position.y += fh * 0.0052 * S; q.receiveShadow = true; q.matrixAutoUpdate = false; q.updateMatrix(); q.updateMatrixWorld(true); q.renderOrder = 2.9 - fh * 0.5; this.root.add(q); this.pile.push(q); }
    // ---------- paths ----------
    const N = this.N = nv.J; N.cn = nv.part('cn'); N.Y = nv.part('y', Uint16Array); N.m = nv.part('m'); N.cv = nv.part('cv'); const c = N.nx * N.nz; N.start = new Uint32Array(c + 1); for (let i = 0; i < c; i++) N.start[i + 1] = N.start[i] + N.cn[i]; const k = N.n = N.Y.length; N.cell_ = new Uint32Array(k); for (let i = 0; i < c; i++) for (let j = N.start[i]; j < N.start[i + 1]; j++) N.cell_[j] = i; N.g = new Float32Array(k); N.from = new Int32Array(k); N.seen = new Uint32Array(k); N.shut = new Uint32Array(k); N.tag = 0; N.off = [1, 1 + N.nx, N.nx, N.nx - 1, -1, -1 - N.nx, -N.nx, 1 - N.nx]; N.upq = Math.round(N.up * 20000); this.heap = [];
  }
  // full detail close by; less further off, and in the floor's reflection
  detail(eye, mirror = false) { for (const m of this.tiles) m.geometry.index = m.userData.lod[mirror || this.G.Q === 'low' || m.geometry.boundingBox.distanceToPoint(eye) > 1.3 ? 1 : 0]; for (const p of this.pile) p.visible = !mirror; }
  // too much for this computer: every other layer of the rug's pile goes. Returns false when there is nothing left to drop.
  thin() { if (this.pile.length < 5) return false; this.pile = this.pile.filter((p, i) => { if (i % 2) return true; p.removeFromParent(); return false; }); return true; }
  show(on) { this.root.visible = on; U.shadeOn.value = on ? 1 : 0; U.macro.value = on ? 1 : 0; this.G.world.setToys(on ? this.toys : null); }
  // ---------- touching ----------
  hit(a, b) { _d.subVectors(b, a); const L = _d.length(); if (L < 1e-7) return null; _ray.origin.copy(a); _ray.direction.copy(_d).divideScalar(L); const h = this.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, L); if (!h) return null; const n = h.face.normal.clone(); if (n.dot(_ray.direction) > 0) n.negate(); return { point: h.point.clone(), normal: n, distance: h.distance, surf: 'wood' }; }
  clear(a, b) { _d.subVectors(b, a); const L = _d.length(); if (L < 1e-7) return true; _ray.origin.copy(a); _ray.direction.copy(_d).divideScalar(L); return !this.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, L); }
  // the surfaces within r of a point: up to three, each as a plane (n, d) at the nearest place
  closest(p, r) {
    const L = []; _box.min.copy(p).subScalar(r); _box.max.copy(p).addScalar(r); this.bvh.shapecast({ intersectsBounds: b => b.intersectsBox(_box), intersectsTriangle: t => { t.closestPointToPoint(p, _tp); const d = _tp.distanceTo(p); if (d > r) return; const n = new V3(); if (d > 1e-6) n.subVectors(p, _tp).divideScalar(d); else t.getNormal(n); for (const c of L) if (c.n.dot(n) > 0.92) { if (d < c.g) { c.g = d; c.n = n; c.d = n.dot(_tp); } return; } if (L.length < 3) L.push({ n, d: n.dot(_tp), g: d }); } }); return L;
  }
  // push a standing capsule (feet at p) out of whatever it is in. Returns how much it was lifted by ground under it.
  capsule(p, r, h, out) {
    _seg.start.set(p.x, p.y + r, p.z); _seg.end.set(p.x, p.y + h - r, p.z); _box.makeEmpty(); _box.expandByPoint(_seg.start); _box.expandByPoint(_seg.end); _box.min.subScalar(r); _box.max.addScalar(r); let up = 0; out.set(0, 0, 0); const x0 = _seg.start.x, y0 = _seg.start.y, z0 = _seg.start.z;
    this.bvh.shapecast({ intersectsBounds: b => b.intersectsBox(_box), intersectsTriangle: t => { const d = t.closestPointToSegment(_seg, _tp, _cp); if (d < r) { const k = r - d; _cp.sub(_tp); if (d < 1e-6) t.getNormal(_cp); _cp.normalize(); if (_cp.y > up) up = _cp.y; _seg.start.addScaledVector(_cp, k); _seg.end.addScaledVector(_cp, k); } } });
    out.set(_seg.start.x - x0, _seg.start.y - y0, _seg.start.z - z0); p.add(out); return up;
  }
  // ---------- finding the way ----------
  pos(i, out) { const N = this.N, c = N.cell_[i]; return out.set((N.x + (c % N.nx + 0.5) * N.cell) * this.S, N.Y[i] / 20000 * this.S, (N.z + (Math.floor(c / N.nx) + 0.5) * N.cell) * this.S); }
  // places that cost more to cross (the railway)
  avoid(f) { const N = this.N; N.dear = new Uint8Array(N.n); for (let k = 0; k < N.n; k++) { const c = N.cell_[k]; if (N.Y[k] < 2000 && f(N.x + (c % N.nx + 0.5) * N.cell, N.z + (Math.floor(c / N.nx) + 0.5) * N.cell)) N.dear[k] = 1; } }
  // somebody keeps failing here: everyone finds it less inviting
  sour(k) { const N = this.N; if (N.dear && k >= 0) { N.dear[k] = Math.min(60, N.dear[k] + 12); for (let d = 0; d < 8; d++) { const m = this.step_(k, d); if (m >= 0) N.dear[m] = Math.min(60, N.dear[m] + 8); } } }
  sky(i) { return this.N.cv[i] / 255; }
  node(p, R = 5) { const N = this.N, S = this.S, ci = Math.floor((p.x / S - N.x) / N.cell), cj = Math.floor((p.z / S - N.z) / N.cell), y = p.y / S * 20000; let b = -1, bd = 1e9; for (let r = 0; r <= R; r++) { for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) { if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= N.nx || j >= N.nz) continue; const c = j * N.nx + i; for (let k = N.start[c]; k < N.start[c + 1]; k++) { const d = Math.abs(N.Y[k] - y) + r * 260 + (N.Y[k] > y + 900 ? 4000 : 0); if (d < bd) { bd = d; b = k; } } } if (b >= 0 && bd < 700 + r * 260) break; } return b; }
  step_(k, d) { const N = this.N; if (!(N.m[k] >> d & 1)) return -1; const c = N.cell_[k] + N.off[d], y = N.Y[k] + N.upq; let b = -1; for (let m = N.start[c]; m < N.start[c + 1]; m++) if (N.Y[m] <= y && (b < 0 || N.Y[m] > N.Y[b])) b = m; return b; }
  random() { return Math.floor(Math.random() * this.N.n); }
  // shortest way from one place to another. shy: how much to avoid open ground (planes about)
  path(a, b, shy = 0, max = 26000) {
    const N = this.N; if (a < 0 || b < 0) return null; const tag = ++N.tag, H = this.heap; H.length = 0; const nx = N.nx, bc = N.cell_[b], bx = bc % nx, bz = Math.floor(bc / nx), by = N.Y[b], h = k => { const c = N.cell_[k], dx = Math.abs(c % nx - bx), dz = Math.abs(Math.floor(c / nx) - bz); return (Math.max(dx, dz) + 0.414 * Math.min(dx, dz) + Math.abs(N.Y[k] - by) / 900) * 1.15; };
    const push = (f, k) => { let i = H.length; H.push([f, k]); while (i) { const p = (i - 1) >> 1; if (H[p][0] <= f) break; H[i] = H[p]; i = p; } H[i] = [f, k]; }, pop = () => { const t = H[0], l = H.pop(); if (H.length) { let i = 0; const n = H.length; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= l[0]) break; H[i] = H[c]; i = c; } H[i] = l; } return t; };
    N.g[a] = 0; N.from[a] = -1; N.seen[a] = tag; push(h(a), a); let n = 0, best = a, bh = h(a); while (H.length && n++ < max) { const [, k] = pop(); if (N.shut[k] === tag) continue; N.shut[k] = tag; if (k === b) { best = b; break; } const hk = h(k); if (hk < bh) { bh = hk; best = k; } for (let d = 0; d < 8; d++) { const m = this.step_(k, d); if (m < 0 || N.shut[m] === tag) continue; const dy = N.Y[m] - N.Y[k], g = N.g[k] + (d & 1 ? 1.414 : 1) * (1 + shy * N.cv[m] / 255) + (dy > 320 ? 2.5 : dy < -2000 ? 1.5 : 0) + (N.m[m] !== 255 ? 0.45 : 0) + (N.dear ? N.dear[m] * 1.6 : 0); if (N.seen[m] !== tag || g < N.g[m]) { N.seen[m] = tag; N.g[m] = g; N.from[m] = k; push(g + h(m), m); } } }
    const P = []; for (let k = best; k >= 0; k = N.from[k]) P.push(k); P.reverse(); return P;
  }
  // can one walk straight from node a to node b?
  straight(a, b) { const N = this.N, nx = N.nx, A = N.cell_[a], B = N.cell_[b]; let x = A % nx, z = Math.floor(A / nx), k = a; const x1 = B % nx, z1 = Math.floor(B / nx), n = Math.max(Math.abs(x1 - x), Math.abs(z1 - z)), dx = (x1 - x) / Math.max(1, n), dz = (z1 - z) / Math.max(1, n), x0 = x, z0 = z; for (let i = 1; i <= n; i++) { const X = Math.round(x0 + dx * i), Z = Math.round(z0 + dz * i), sx = X - x, sz = Z - z, d = DI[(sz + 1) * 3 + sx + 1]; if (d < 0) continue; const m = this.step_(k, d); if (m < 0 || Math.abs(N.Y[m] - N.Y[k]) > 320 || N.m[m] !== 255) return false; k = m; x = X; z = Z; } return k === b; }
}
const DI = [5, 6, 7, 4, -1, 0, 3, 2, 1];
export { clamp, _b };
