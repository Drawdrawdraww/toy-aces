// Loads assets/army/kit.bin: guns with their moving parts, gloved hands, and soldiers in pieces that can come apart.
// Also the paint those models are finished with.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export async function loadKit(url) {
  const [buf] = await Promise.all([(await fetch(url)).arrayBuffer(), MeshoptDecoder.ready]), n = new DataView(buf).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n, geo = {}, info = {};
  for (const m of J.meshes) {
    const vb = new Uint8Array(m.nv * m.st), ib = new Uint8Array(m.ni * 4); MeshoptDecoder.decodeVertexBuffer(vb, m.nv, m.st, new Uint8Array(buf, o + m.v[0], m.v[1])); MeshoptDecoder.decodeIndexBuffer(ib, m.ni, 4, new Uint8Array(buf, o + m.i[0], m.i[1]));
    const g = new THREE.BufferGeometry(), u = new Uint16Array(vb.buffer), w = m.st / 2, P = new Float32Array(m.nv * 3); for (let i = 0; i < m.nv; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = m.lo[k] + u[i * w + k] / 65535 * m.size[k];
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); const I8 = new THREE.InterleavedBuffer(new Int8Array(vb.buffer), m.st), U8 = new THREE.InterleavedBuffer(vb, m.st), at = (n, b, c, off, norm = true) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(b, c, off, norm)); at('normal', I8, 3, 8); at('shut', I8, 1, 11); at('tint', U8, 4, 12); at('_rm', U8, 4, 16); if (m.sk) { at('skinIndex', U8, 4, 20, false); at('skinWeight', U8, 4, 24); } if (m.uv) g.setAttribute('uv', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Uint16Array(vb.buffer), m.st / 2), 2, m.st / 2 - 2, true));
    const max = m.nv < 65536 ? new Uint16Array(new Uint32Array(ib.buffer)) : new Uint32Array(ib.buffer); g.setIndex(new THREE.BufferAttribute(max, 1)); g.computeBoundingSphere(); geo[m.name] = g; info[m.name] = m;
  }
  return { geo, info, meta: J.meta, extra: J.extra };
}
export const HASH = 'float kh(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y)*p.z); } float kn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(mix(kh(i), kh(i + vec3(1,0,0)), f.x), mix(kh(i + vec3(0,1,0)), kh(i + vec3(1,1,0)), f.x), f.y), mix(mix(kh(i + vec3(0,0,1)), kh(i + vec3(1,0,1)), f.x), mix(kh(i + vec3(0,1,1)), kh(i + vec3(1,1,1)), f.x), f.y), f.z); }';
// painted like a scale model: worn bright along the edges, a little dust in the corners, fine scratches
export const PAINT = {
  vPars: 'attribute float shut; attribute vec4 tint; varying float vShut; varying vec3 vRest; varying vec4 vT;', v: 'vShut = shut; vRest = position; vT = tint;', ao: '(.10 + .90*vShut)', rm: true,
  fPars: 'varying float vShut; varying vec3 vRest; varying vec4 vT; ' + HASH,
  fMap: `{ vec3 c = vT.rgb*vT.rgb*1.5 + .006; float n = kn(vRest*46.), n2 = kn(vRest*vec3(520., 520., 90.)), n3 = kn(vRest*900.); float wear = smoothstep(.62, .95, vT.a*(.45 + .75*n) + (n2 - .5)*.35*vT.a); float mt = vRM.y;
    c *= (.90 + .14*n + .08*(n3 - .5)); c = mix(c, mix(c*1.9 + .035, vec3(.42,.43,.45), mt*.8), wear*(.45 + .4*mt)); float scr = smoothstep(.90, .99, n2)*(1. - vT.a); c += scr*.035; c = mix(c, vec3(.30,.27,.22), (1. - vShut)*.22*(.4 + n)); diffuseColor.rgb = c*mix(.55, 1., vShut); }`,
};
