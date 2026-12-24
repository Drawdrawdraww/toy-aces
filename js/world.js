// The house: loads the baked level, builds its materials, and answers questions about it
// (what did I hit, which room is this, what can the camera see).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MeshBVH } from './../lib/three-mesh-bvh.module.js';
import { lit, U, dynRoom, Probes, litR } from './shaders.js?v=40';
import { lodReady, lighter } from './lod.js?v=40';

const A = 'assets/', VER = '?v=40', gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export const loadGLB = url => gltf.loadAsync(A + url + VER);
export const loadJSON = async url => (await fetch(A + url + VER)).json();
const texCache = new Map(); let maxAniso = 4, texScale = 1, near = false;
// the floors, rugs, walls and toy blocks you see from close by: a phone with memory to spare gets these at full size
const NEAR = new Set(['oak_c', 'pine_c', 'dark_c', 'check_c', 'tile_c', 'brick_c', 'brick_n', 'rug_c', 'rug2_c', 'rugkids_c', 'runner_c', 'walnut_c', 'marble_c', 'marbleb_c', 'paper_c', 'paperkids_c', 'books_c', 'art_c', 'toybox_c'].map(n => 'tex/' + n));
// Loads a texture; lower graphics settings shrink the big ones to save memory.
export function loadTex(name, { srgb = true, flip = true, repeat = true, full = false } = {}) {
  const key = name + srgb + flip; if (texCache.has(key)) return texCache.get(key);
  const p = new Promise((res, rej) => {
    const im = new Image(); im.decoding = 'async'; im.crossOrigin = 'anonymous'; // some hosts serve images from another address
    im.onload = () => {
      let src = im; const big = full || (near && NEAR.has(name)) ? 1 : texScale;
      if (big < 1 && Math.max(im.width, im.height) > 512) { const c = document.createElement('canvas'); c.width = im.width * big; c.height = im.height * big; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); src = c; }
      const t = new THREE.Texture(src); t.flipY = flip; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; t.needsUpdate = true; res(t);
    };
    im.onerror = () => rej(new Error('Could not load ' + name)); im.src = A + name + '.webp' + VER;
  });
  texCache.set(key, p); return p;
}

let lift_ = null; function carLift(nodes, S) { if (lift_ === null) { const b = new THREE.Box3(); for (const o of nodes) if (((o.userData.name || o.parent.userData.name || o.name).split('|')[2] || '').startsWith('ToyCar:')) b.expandByObject(o); lift_ = b.isEmpty() ? 0 : Math.max(0, b.min.y - 0.0125 * S); } return lift_; }

export async function buildWorld(scene, renderer, Q, progress, roomy = false) {
  maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), Q === 'high' || (roomy && Q === 'medium') ? 8 : Q === 'medium' ? 4 : 2); texScale = Q === 'high' ? 1 : 0.5; near = roomy && Q === 'medium';
  let done = 0, total = 1; const tick = p => { total++; return p.then(v => { done++; progress(done / total); return v; }); };
  const [J, glb, probeBuf] = await Promise.all([tick(loadJSON('house/house.json')), tick(loadGLB('house/house.glb')), tick(fetch(A + 'house/probes.bin' + VER).then(r => r.arrayBuffer()))]);
  const S = J.S, probes = new Probes(probeBuf, J.probe, S); litR.value = J.vr;
  const V = a => new THREE.Vector3(a[0] * S, a[1] * S, a[2] * S);

  // ---------- rooms ----------
  const rooms = {}; const tmpC = new THREE.Color();
  for (const [name, [x0, x1, z0, z1, h]] of Object.entries(J.rooms)) {
    const b = new THREE.Box3(new THREE.Vector3(x0 * S, 0, z0 * S), new THREE.Vector3(x1 * S, h * S, z1 * S)), c = b.getCenter(new THREE.Vector3()); let s = 0, n = 0;
    for (let x = b.min.x + 1; x < b.max.x; x += 0.9) for (let z = b.min.z + 1; z < b.max.z; z += 0.9) { probes.at(_v.set(x, h * S * 0.45, z), tmpC); s += tmpC.r * 0.21 + tmpC.g * 0.72 + tmpC.b * 0.07; n++; }
    const g = new THREE.Group(); g.name = name; scene.add(g);
    rooms[name] = { name, box: b, group: g, doors: [], mats: [], rMin: { value: b.min.clone() }, rMax: { value: b.max.clone() }, rC: { value: new THREE.Vector3(c.x, Math.min(c.y, 2.4), c.z) }, avg: { value: Math.max(0.05, s / n) }, visible: true };
  }
  const outG = new THREE.Group(); scene.add(outG);
  const doors = J.doors.map(([ax, p0, p1, a, b, h, ra, rb]) => {
    const box = ax === 'z' ? new THREE.Box3(new THREE.Vector3(a * S, 0, p0 * S), new THREE.Vector3(b * S, h * S, p1 * S)) : new THREE.Box3(new THREE.Vector3(p0 * S, 0, a * S), new THREE.Vector3(p1 * S, h * S, b * S));
    const d = { box, a: ra, b: rb, axis: ax }; rooms[ra].doors.push(d); rooms[rb].doors.push(d); return d;
  });
  { const b = new THREE.Box3(new THREE.Vector3(8.25 * S, 0, 5.75 * S), new THREE.Vector3(10.5 * S, 3 * S, 5.75 * S)), d = { box: b, a: 'east', b: 'hall', axis: 'z', open: true }; rooms.east.doors.push(d); rooms.hall.doors.push(d); }

  // ---------- materials ----------
  const lms = {}; await Promise.all(Object.keys(J.lm).map(r => tick(loadTex(`house/lm_${r}`, { repeat: false, full: r === 'great' }).then(t => { t.channel = 1; t.anisotropy = 1; lms[r] = t; }))));
  const texFor = (m, key, srgb) => m[key] ? tick(loadTex('tex/' + m[key], { srgb, flip: !m.gltf, full: !!m.full })) : null;
  const tw = (t, tr, m) => { if (!t) return null; t = t.clone(); if (tr) { t.repeat.set(tr[0], tr[1]); t.offset.set(tr[2], tr[3]); t.rotation = tr[4]; } return t; };
  const matInfo = J.mats, nodes = []; glb.scene.updateMatrixWorld(true); glb.scene.traverse(o => { if (o.isMesh) nodes.push(o); });
  const sets = {}; await Promise.all(Object.entries(matInfo).map(async ([n, m]) => { const [c, nr, rt, mr, et] = await Promise.all([texFor(m, 'c', true), texFor(m, 'n', false), texFor(m, 'rt', false), texFor(m, 'mr', false), texFor(m, 'et', true)]); sets[n] = { c, n: nr, rt, mr, et }; }));
  function material(name, room, kind, ext = {}) {
    const m = matInfo[name], t = sets[name], R = rooms[room] || rooms.great;
    if (m.glass) { const g = new THREE.MeshPhysicalMaterial({ color: '#dfeaea', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }); g.envMapIntensity = 1; R.mats.push(g); return lit(g, { kind: 'dyn', room: R, quality: Q }); }
    const Cls = m.sheen && Q === 'high' ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    const p = { color: m.f ? new THREE.Color().setRGB(...m.f) : new THREE.Color(m.tint || '#ffffff'), roughness: m.r ?? 0.6, metalness: m.m ?? 0, side: m.double ? THREE.DoubleSide : THREE.FrontSide };
    const mat = new Cls(p); mat.map = tw(t.c, m.ct); if (t.n && Q !== 'low') { mat.normalMap = tw(t.n, m.nt); const s = (m.ns ?? 1); mat.normalScale.set(s, s); }
    if (t.rt) { mat.roughnessMap = t.rt; mat.roughness = m.rk ?? 1; } if (t.mr) { mat.roughnessMap = mat.metalnessMap = tw(t.mr, m.mt); }
    if (m.at) { mat.alphaTest = m.at; } if (m.env) mat.envMapIntensity = m.env;
    if (m.sheen && Q === 'high') { mat.sheen = 1; mat.sheenColor = new THREE.Color().setRGB(...m.sheen.slice(0, 3)); mat.sheenRoughness = m.sheen[3]; mat.specularIntensity = 0.45; }
    if (m.emi) { mat.emissive = new THREE.Color(m.emc); mat.emissiveIntensity = m.emi * (name === 'shade' ? 1.1 : 1); } if (t.et) { mat.emissive = new THREE.Color('#ffffff'); mat.emissiveMap = t.et; mat.emissiveIntensity = 1.2; }
    if (kind === 'lm') { mat.lightMap = lms[room]; mat.lightMapIntensity = J.lm[room]; }
    R.mats.push(mat); if (R.env) mat.envMap = R.env;
    return lit(mat, { kind, room: R, quality: Q, floor: !!m.floor && Q === 'high', lamp: name === 'shade' || name === 'bulb', ...ext });
  }

  // ---------- geometry ----------
  await lodReady; const floors = [], cast = {}, P = [], Sf = []; const surfs = ['wood', 'plaster', 'stone', 'metal', 'glass', 'cloth', 'paper', 'leaf'];
  for (const o of nodes) {
    const [room, kind, ...rest] = (o.userData.name || o.parent.userData.name || o.name).split('|'), name = rest.join('|'), m = matInfo[name], g = o.geometry; if (!m) continue;
    const uvt = J.uvt[`${room}|${kind}|${name}`], u = g.attributes.uv, f = new Float32Array(u.count * 2); for (let i = 0; i < u.count; i++) { f[i * 2] = u.getX(i) * uvt[0] + uvt[2]; f[i * 2 + 1] = u.getY(i) * uvt[1] + uvt[3]; } g.setAttribute('uv', new THREE.BufferAttribute(f, 2));
    if (g.attributes.color) { g.setAttribute('irr', g.attributes.color); g.deleteAttribute('color'); }
    const mesh = new THREE.Mesh(g, material(name, room, kind)); mesh.applyMatrix4(o.matrixWorld); if (name.startsWith('ToyCar:')) { mesh.position.y -= carLift(nodes, S); mesh.updateMatrix(); } /* it used to hover over the rug */ mesh.receiveShadow = true; mesh.castShadow = false; mesh.matrixAutoUpdate = false; mesh.updateMatrixWorld(true); mesh.userData.mat = name;
    if (m.glass) mesh.renderOrder = 5; else if (rooms[room]) (rooms[room].solid ||= []).push([mesh, kind === 'lm' ? 1 : 0]); else mesh.renderOrder = 28; (rooms[room]?.group || outG).add(mesh); if (m.floor) floors.push(mesh);
    // positions for collisions and for the sun's shadow maps
    const pa = g.attributes.position, ix = g.index, n = ix.count, w = new Float32Array(n * 3); for (let i = 0; i < n; i++) { _v.fromBufferAttribute(pa, ix.getX(i)).applyMatrix4(mesh.matrixWorld); _v.toArray(w, i * 3); }
    // a lighter version for its shadow, and for when it is seen from another room
    let far = null; if (kind === 'vl' && !m.glass) { const vp = new Float32Array(pa.count * 3); for (let i = 0; i < pa.count; i++) _v.fromBufferAttribute(pa, i).applyMatrix4(mesh.matrixWorld).toArray(vp, i * 3); const L = lighter(ix.array, vp, 0.24, 0.014); if (L) { mesh.userData.lod = [ix, new THREE.BufferAttribute(L, 1)]; far = new Float32Array(L.length * 3); for (let i = 0; i < L.length; i++) { const j = L[i] * 3; far[i * 3] = vp[j]; far[i * 3 + 1] = vp[j + 1]; far[i * 3 + 2] = vp[j + 2]; } } }
    if (!m.glass && name !== 'bulb') (cast[room] ||= []).push(far || w);
    if (!m.ghost && room !== 'out') { P.push(w); Sf.push([n, Math.max(0, surfs.indexOf(m.surf || 'wood'))]); }
  }
  // the drawn walls are paper thin, so shadows also get a proper roof and outer walls
  { const shell = [], quad = (a, b, c, d) => { for (const v of [a, b, c, a, c, d]) shell.push(v[0] * S, v[1] * S, v[2] * S); }, G = 0.2;
    const outer = (room, side, a = -99) => { const [x0, x1, z0, z1, h] = J.rooms[room], ns = side === 'n' || side === 's', ho = J.win.filter(w => w[0] === room && w[1] === side), lo = Math.max(a, (ns ? x0 : z0) - 0.24), hi = (ns ? x1 : z1) + 0.24, e = side === 'n' ? z0 - 0.23 : side === 's' ? z1 + 0.23 : side === 'w' ? x0 - 0.23 : x1 + 0.23, us = [lo, hi, ...ho.flatMap(w => [w[2], w[3]])].sort((a, b) => a - b), vs = [-0.1, h + G, ...ho.flatMap(w => [w[4], w[5]])].sort((a, b) => a - b), at = (u, v) => ns ? [u, v, e] : [e, v, u];
      for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < vs.length - 1; j++) { const u = (us[i] + us[i + 1]) / 2, v = (vs[j] + vs[j + 1]) / 2; if (us[i + 1] - us[i] < 1e-4 || vs[j + 1] - vs[j] < 1e-4 || ho.some(w => u > w[2] && u < w[3] && v > w[4] && v < w[5])) continue; quad(at(us[i], vs[j]), at(us[i + 1], vs[j]), at(us[i + 1], vs[j + 1]), at(us[i], vs[j + 1])); } };
    for (const [n, [x0, x1, z0, z1, h]] of Object.entries(J.rooms)) if (n !== 'sun') quad([x0 - 0.24, h + G, z0 - 0.24], [x1 + 0.24, h + G, z0 - 0.24], [x1 + 0.24, h + G, z1 + 0.24], [x0 - 0.24, h + G, z1 + 0.24]);
    for (const w of [['great', 'n'], ['great', 'w'], ['east', 'n'], ['east', 'e', 2.6], ['hall', 'w'], ['hall', 'e'], ['hall', 's', 8.24], ['play', 'w'], ['play', 's'], ['library', 's'], ['library', 'e']]) outer(...w); cast.shell = [Float32Array.from(shell)];
    // the same shell is drawn in plain plaster, so a hairline gap between two pieces never shows bright garden
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(cast.shell[0], 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.165, 0.12), side: THREE.DoubleSide })); m.matrixAutoUpdate = false; m.renderOrder = 26; scene.add(m); }
  const join = L => { let n = 0; for (const a of L) n += a.length; const r = new Float32Array(n); n = 0; for (const a of L) { r.set(a, n); n += a.length; } return r; };
  const casterMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), shellMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), casters = [];
  // cut the shadow casters into tiles, so the sharp shadow map only redraws what is near you
  const tiles = (r, a) => { if (r === 'shell') return [a]; const M = new Map(); for (let i = 0; i < a.length; i += 9) { const k = Math.floor((a[i] + a[i + 3] + a[i + 6]) / 15) * 1000 + Math.floor((a[i + 2] + a[i + 5] + a[i + 8]) / 15); let q = M.get(k); if (!q) M.set(k, q = []); q.push(i); } return [...M.values()].map(I => { const o = new Float32Array(I.length * 9); I.forEach((i, j) => o.set(a.subarray(i, i + 9), j * 9)); return o; }); };
  for (const [r, L] of Object.entries(cast)) for (const part of tiles(r, join(L))) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(part, 3)); const c = new THREE.Mesh(g, r === 'shell' ? shellMat : casterMat); c.castShadow = true; c.visible = false; c.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); scene.add(c); casters.push(c); }
  progress(0.93); await new Promise(r => setTimeout(r));

  // ---------- collision ----------
  const cg = new THREE.BufferGeometry(); const cp = join(P); cg.setAttribute('position', new THREE.BufferAttribute(cp, 3)); const surf = new Uint8Array(cp.length / 3); { let k = 0; for (const [n, s] of Sf) { surf.fill(s, k, k + n); k += n; } }
  const bvh = new MeshBVH(cg, { maxLeafTris: 8 }), cidx = cg.index.array; const ray = new THREE.Ray(), sphere = new THREE.Sphere(), _t = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }, _d = new THREE.Vector3();
  const B = new THREE.Box3(new THREE.Vector3(-8 * S, 0, -5.5 * S), new THREE.Vector3(17 * S, 4.6 * S, 13.75 * S));
  const surfAt = face => surfs[surf[cidx[face * 3]]];
  const nrm = (face, out) => { const a = cidx[face * 3] * 3, b = cidx[face * 3 + 1] * 3, c = cidx[face * 3 + 2] * 3; _e1.set(cp[b] - cp[a], cp[b + 1] - cp[a + 1], cp[b + 2] - cp[a + 2]); _e2.set(cp[c] - cp[a], cp[c + 1] - cp[a + 1], cp[c + 2] - cp[a + 2]); return out.crossVectors(_e1, _e2).normalize(); };
  // first thing between two points: { point, normal, surf, distance } or null
  let toys = null; // the army men's battlefield, while it is set up: { bvh, surf, more: what a mode adds }
  const tray = L => { const a = toys.bvh.raycastFirst(ray, THREE.DoubleSide, 0, L), b = toys.more?.bvh.raycastFirst(ray, THREE.DoubleSide, 0, a ? a.distance : L); return b || a; };
  function hit(a, b) {
    _d.subVectors(b, a); const L = _d.length(); if (L < 1e-6) return null; ray.origin.copy(a); ray.direction.copy(_d).divideScalar(L);
    const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, L); if (toys) { const t = tray(h ? h.distance : L); if (t) { const n = t.face.normal.clone(); if (n.dot(ray.direction) > 0) n.negate(); return { point: t.point.clone(), normal: n, surf: toys.surf, distance: t.distance }; } } if (!h) return null;
    const n = nrm(h.faceIndex, new THREE.Vector3()); if (n.dot(ray.direction) > 0) n.negate(); return { point: h.point.clone(), normal: n, surf: surfAt(h.faceIndex), distance: h.distance };
  }
  const clear = (a, b) => !hit(a, b);
  // free distance along a direction, up to max
  function free(p, dir, max) { ray.origin.copy(p); ray.direction.copy(dir); const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, max), m = h ? h.distance : max; if (toys) { const t = tray(m); if (t) return t.distance; } return m; }
  function inside(p, r = 0) { for (const R of roomList) { const b = R.box; if (p.x > b.min.x + r && p.x < b.max.x - r && p.z > b.min.z + r && p.z < b.max.z - r && p.y > 0 && p.y < b.max.y - r) return R; } for (const d of doors) { const b = d.box; if (p.x > b.min.x - 0.01 && p.x < b.max.x + 0.01 && p.z > b.min.z - 0.01 && p.z < b.max.z + 0.01 && p.y > 0 && p.y < b.max.y) return rooms[d.a]; } return null; }
  function fanHit(p, r) { const f = fan; _d.set(p.x - f.c.x, 0, p.z - f.c.z); return p.y > f.c.y - 0.12 - r && p.y < f.c.y + 0.14 + r && _d.length() < f.r + r; }
  // is a ball at p touching anything?
  function collide(p, r = 0.1) { if (p.y < r * 0.6) return 'wall'; sphere.center.copy(p); sphere.radius = r; if (bvh.intersectsSphere(sphere) || (toys && (toys.bvh.intersectsSphere(sphere) || toys.more?.bvh.intersectsSphere(sphere)))) return 'object'; if (!inside(p)) return 'wall'; if (fanHit(p, 0)) return 'fan'; return null; }
  // like collide(), but swept from the previous position, and says which way to bounce
  function contact(p, r, prev) {
    const s = prev && hit(prev, p); if (s) return { n: s.normal, point: s.point, type: 'object', surf: s.surf };
    const h = bvh.closestPointToPoint(p, _t, 0, r); if (h && h.distance < r) { const n = new THREE.Vector3().subVectors(p, h.point); const fnv = nrm(h.faceIndex, _d); if (n.lengthSq() < 1e-8) n.copy(fnv); n.normalize(); return { n, point: h.point.clone(), type: 'object', surf: surfAt(h.faceIndex) }; }
    if (toys) for (const b of [toys, toys.more]) { const t = b?.bvh.closestPointToPoint(p, _t, 0, r); if (t && t.distance < r) { const n = new THREE.Vector3().subVectors(p, t.point); if (n.lengthSq() < 1e-8) n.set(0, 1, 0); n.normalize(); return { n, point: t.point.clone(), type: 'object', surf: toys.surf }; } }
    if (fanHit(p, 0)) return { n: new THREE.Vector3(p.x - fan.c.x, (p.y - fan.c.y) * 6, p.z - fan.c.z).normalize(), point: p.clone(), type: 'fan', surf: 'wood' };
    if (!inside(p)) { const R = nearestRoom(p), c = R.box.clampPoint(p, new THREE.Vector3()); return { n: R.box.getCenter(new THREE.Vector3()).sub(p).normalize(), point: c, type: 'wall', surf: 'plaster', out: true }; }
    return null;
  }
  const roomList = Object.values(rooms), nearestRoom = p => { let b = roomList[0], d = 1e9; for (const r of roomList) { const e = r.box.distanceToPoint(p); if (e < d) { d = e; b = r; } } return b; };
  const roomAt = p => inside(p) || nearestRoom(p);

  // ---------- garden outside the windows ----------
  const gt = await tick(loadTex('house/garden', { repeat: false, full: true })); gt.wrapS = THREE.RepeatWrapping; gt.generateMipmaps = false; gt.minFilter = THREE.LinearFilter;
  const gardenMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: gt }, k: { value: 1 }, mir: { value: 0 }, bMin: dynRoom.rMin, bMax: dynRoom.rMax },
    vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }',
    // the panorama is projected onto a lawn, so the ground moves correctly as you fly past a window
    fragmentShader: `varying vec3 vP; uniform sampler2D t; uniform float k, mir; uniform vec3 bMin, bMax; void main(){
      if (mir > 0.) { vec3 m = vP - cameraPosition; vec3 f = cameraPosition - m*(cameraPosition.y/m.y); if (any(lessThan(f.xz, bMin.xz)) || any(greaterThan(f.xz, bMax.xz))) { gl_FragColor = vec4(vec3(.10,.08,.06), 1.); return; } }
      vec3 c = vec3(6., 3.4, 5.), d = normalize(vP - cameraPosition); vec3 q = cameraPosition - c;
      float R = 70., b = dot(q, d), e = b*b - dot(q,q) + R*R; float h = -b + sqrt(max(e, 0.)); if (d.y < 0.) { float g = (-.35 - cameraPosition.y)/d.y; h = min(h, g); } vec3 p = normalize(q + d*h);
      vec2 u = vec2(atan(p.z, p.x)/6.2831853 + .5 + .46, asin(clamp(p.y,-1.,1.))/3.14159265 + .5); vec3 a = texture2D(t, u).rgb; a = pow(a, vec3(1.12)); a = a/(1.02 - a*.88)*2.1; gl_FragColor = vec4(a*vec3(1.06,1.,.9)*k, 1.); }`
  });
  const garden = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 16), gardenMat); garden.frustumCulled = false; garden.renderOrder = 30; outG.add(garden);

  // ---------- sunlight ----------
  const sunDir = new THREE.Vector3(...J.sun.dir).normalize(), sun = new THREE.DirectionalLight(new THREE.Color().setRGB(...J.sun.c), J.sun.i); sun.castShadow = Q !== 'low'; scene.add(sun, sun.target);

  // ---------- things that move by themselves ----------
  const dyn = (o, q = {}) => { const m = new THREE.MeshStandardMaterial(o); rooms.great.dyn; dynMats.push(m); return lit(m, { quality: Q, ...q }); }, dynMats = [], moving = new THREE.Group(); scene.add(moving); const anim = [];
  const fan = { c: V(J.fix.fan), r: J.fix.fan[3] * S }, fanG = new THREE.Group(); fanG.position.copy(fan.c); moving.add(fanG);
  { const wood = dyn({ map: await loadTex('tex/walnut_c'), roughness: 0.4 }), brass = dyn({ color: '#d0a354', metalness: 1, roughness: 0.28 });
    const hub = new THREE.Mesh(new THREE.LatheGeometry([[0, -0.13], [0.05, -0.13], [0.1, -0.1], [0.13, -0.03], [0.13, 0.05], [0.07, 0.1], [0.03, 0.14]].map(p => new THREE.Vector2(p[0] * S, p[1] * S)), 28), brass); hub.material.side = THREE.DoubleSide; fanG.add(hub);
    const sh = new THREE.Shape(); sh.moveTo(0, -0.045); sh.quadraticCurveTo(0.4, -0.085, 0.68, -0.07); sh.quadraticCurveTo(0.74, 0, 0.68, 0.07); sh.quadraticCurveTo(0.4, 0.085, 0, 0.045);
    for (let i = 0; i < 5; i++) { const a = new THREE.Group(); a.rotation.y = i * Math.PI * 0.4; const g = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.003, bevelSegments: 1 }); g.scale(S, S, S); g.rotateX(-Math.PI / 2 + 0.2); const bl = new THREE.Mesh(g, wood); bl.position.x = 0.17 * S; bl.castShadow = true; const ar = new THREE.Mesh(new THREE.BoxGeometry(0.16 * S, 0.012 * S, 0.03 * S), brass); ar.position.x = 0.14 * S; a.add(bl, ar); fanG.add(a); }
    anim.push((dt, t) => { fanG.rotation.y = -t * 4.2; }); }
  // toy train on its track
  const TR = J.fix.train.map(v => v * S), train = [], rail = { lag: 0, t: 0, still: false }; /* a mission can make it wait at a stop */ { const red = dyn({ color: '#b4261d', roughness: 0.3 }), blk = dyn({ color: '#1b1c1f', roughness: 0.4, metalness: 0.4 }), br = dyn({ color: '#d0a354', metalness: 1, roughness: 0.25 }), grn = dyn({ color: '#23614a', roughness: 0.3 }), cr = dyn({ color: '#e8dcc2', roughness: 0.4 });
    const add = (g, geo, m, x, y, z, rx = 0, rz = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x * S, y * S, z * S); q.rotation.set(rx, 0, rz); q.scale.setScalar(S); q.castShadow = q.receiveShadow = true; g.add(q); return q; };
    for (let c = 0; c < 4; c++) { const g = new THREE.Group(); moving.add(g); train.push(g);
      for (const z of [-0.05, 0, 0.05]) for (const x of [-0.05, 0.05]) add(g, new THREE.CylinderGeometry(0.02, 0.02, 0.01, 16), c ? blk : br, x, 0.045, z, 0, Math.PI / 2);
      add(g, new THREE.BoxGeometry(0.09, 0.02, 0.2), blk, 0, 0.062, 0);
      if (!c) { add(g, new THREE.CylinderGeometry(0.036, 0.036, 0.12, 24), red, 0, 0.11, -0.035, Math.PI / 2); add(g, new THREE.CylinderGeometry(0.038, 0.038, 0.008, 24), br, 0, 0.11, -0.096, Math.PI / 2); add(g, new THREE.BoxGeometry(0.085, 0.1, 0.07), red, 0, 0.12, 0.06); add(g, new THREE.BoxGeometry(0.1, 0.012, 0.09), blk, 0, 0.176, 0.06); add(g, new THREE.CylinderGeometry(0.018, 0.011, 0.05, 16), blk, 0, 0.165, -0.065); add(g, new THREE.SphereGeometry(0.016, 16, 10), br, 0, 0.146, -0.015); }
      else { add(g, new THREE.BoxGeometry(0.085, 0.075, 0.18), [grn, cr, red][c - 1], 0, 0.11, 0); add(g, new THREE.BoxGeometry(0.095, 0.01, 0.19), blk, 0, 0.152, 0); for (const x of [-0.0432, 0.0432]) for (const z of [-0.05, 0, 0.05]) add(g, new THREE.BoxGeometry(0.002, 0.03, 0.032), br, x, 0.118, z); } }
    anim.push((dt, t) => { rail.t = t; train.forEach((g, i) => { const a = -(t - rail.lag) * 0.32 + i * 0.112; g.position.set(TR[0] + Math.cos(a) * TR[2], 0.03 * S, TR[1] + Math.sin(a) * TR[3]); g.rotation.y = Math.atan2(Math.sin(a) * TR[2], -Math.cos(a) * TR[3]) + Math.PI; }); }); }

  const spawns = J.spawn.map(V), lamps = J.lamps.map(l => ({ p: V(l), on: true }));
  let lampN = 0; function killLamp(p) { for (const l of lamps) if (l.on && l.p.distanceTo(p) < 0.42) { l.on = false; U.dead.value[lampN++ % 8].set(l.p.x, l.p.y, l.p.z, U.time.value); return l.p; } return null; }

  // ---------- visibility: only draw what can be seen through the open doors ----------
  // Each doorway narrows the view of the rooms behind it. Near rooms are drawn first, so whatever their walls hide costs nothing.
  const pm = new THREE.Matrix4(); let camRoom = rooms.great;
  const qd = [0, 1, 2, 3].map(() => new THREE.Vector4());
  // the part of the screen a doorway covers, within what the doorway before it lets through
  function through(d, R, low) {
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9; const b = d.box, ax = b.max.x - b.min.x < b.max.z - b.min.z, put = (x, y, w) => { x /= w; y /= w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }, E = 0.03;
    for (const f of [b.min, b.max]) { for (let i = 0; i < 4; i++) { const far = i === 1 || i === 2, top = i > 1; qd[i].set(ax ? f.x : far ? b.max.x : b.min.x, top ? b.max.y : low ? -b.max.y : b.min.y, ax ? (far ? b.max.z : b.min.z) : f.z, 1).applyMatrix4(pm); }
      for (let i = 0; i < 4; i++) { const p = qd[i], n = qd[(i + 1) % 4]; if (p.w > E) put(p.x, p.y, p.w); if (p.w > E !== n.w > E) { const t = (E - p.w) / (n.w - p.w); put(p.x + (n.x - p.x) * t, p.y + (n.y - p.y) * t, E); } } }
    const r = [Math.max(R[0], x0 - 0.02), Math.min(R[1], x1 + 0.02), Math.max(R[2], y0 - 0.02), Math.min(R[3], y1 + 0.02)]; return r[0] < r[1] && r[2] < r[3] ? r : null;
  }
  function see(cam) {
    camRoom = inside(cam.position) || camRoom; pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const seen = new Map([[camRoom, 0]]), low = U.reflOn.value > 0;
    const go = (r, R, dep, from) => { if (dep > 4) return; for (const d of r.doors) { if (d === from) continue; const o = rooms[d.a === r.name ? d.b : d.a]; if (o === camRoom) continue; let q = R; if (d.box.distanceToPoint(cam.position) >= 0.3) { q = through(d, R, low); if (!q) continue; } if (!(seen.get(o) <= dep)) seen.set(o, dep); go(o, q, dep + 1, d); } }; go(camRoom, [-1, 1, -1, 1], 1, null);
    for (const r of roomList) { r.visible = seen.has(r); r.group.visible = r.visible; const k = seen.get(r) ?? 6; if (k !== r.depth) { r.depth = k; for (const [m, late] of r.solid || []) { m.renderOrder = 1 + k * 2 + late; if (m.userData.lod) m.geometry.index = m.userData.lod[k > 0 || Q === 'low' ? 1 : 0]; } } } return camRoom;
  }
  // the floor's reflection is blurred, so it gets the lighter shapes
  function mirrorLod(on) { for (const [m] of camRoom.solid || []) if (m.userData.lod) m.geometry.index = m.userData.lod[on || Q === 'low' ? 1 : 0]; }
  function setDynRoom(r) { dynRoom.rMin.value.copy(r.rMin.value); dynRoom.rMax.value.copy(r.rMax.value); dynRoom.rC.value.copy(r.rC.value); dynRoom.avg.value = r.avg.value; }

  return { J, S, V, scene, rooms, roomList, doors, floors, casters, probes, sun, sunDir, garden, gardenMat, spawns, lamps, killLamp, hit, clear, free, collide, contact, inside, roomAt, see, mirrorLod, setDynRoom, get camRoom() { return camRoom; }, dynMats, dyn, moving, train, rail, fan, bounds: B, fire: V(J.fix.fire), center: new THREE.Vector3(0, 1.6 * S, 0), update(dt, t) { U.time.value = t; for (const f of anim) f(dt, t); }, picks: J.pick.map(([k, p]) => ({ k, p: V(p) })), collision: cp, material, setToys: t => { toys = t; }, navNodes: J.nodes.map(V), props: J.props, tris: cp.length / 9 };
}
const _v = new THREE.Vector3(), _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3();
