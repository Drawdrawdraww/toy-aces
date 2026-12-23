// Lighter copies of detailed shapes, for things that are far away or only cast shadows.
import { MeshoptSimplifier as M } from './../lib/meshopt_simplifier.module.js';
import * as THREE from 'three';

export const lodReady = M.ready;
// keep: share of the triangles to aim for. err: how far the surface may move, in game units.
export function lighter(index, pos, keep = 0.25, err = 0.012, min = 900) {
  if (index.length < min * 3) return null;
  try { const [ix] = M.simplify(index instanceof Uint32Array ? index : Uint32Array.from(index), pos, 3, Math.floor(index.length / 3 * keep) * 3, err, ['ErrorAbsolute', 'Prune']); return ix.length && ix.length < index.length * 0.85 ? ix : null; } catch (e) { return null; }
}
// a lighter geometry with its own trimmed vertices
export function lightGeometry(g, keep, err, min) {
  const p = g.attributes.position, pos = p.array.length === p.count * 3 && p.array instanceof Float32Array ? p.array : Float32Array.from({ length: p.count * 3 }, (_, i) => p.getComponent(Math.floor(i / 3), i % 3)), ix = lighter(g.index.array, pos, keep, err, min); if (!ix) return null;
  const [map, n] = M.compactMesh(ix), out = new THREE.BufferGeometry(); // compactMesh also rewrites ix to the new numbering
  for (const [k, a] of Object.entries(g.attributes)) { const s = a.itemSize, b = new a.array.constructor(n * s); for (let i = 0; i < map.length; i++) if (map[i] !== 0xffffffff) for (let c = 0; c < s; c++) b[map[i] * s + c] = a.array[i * s + c]; out.setAttribute(k, new THREE.BufferAttribute(b, s, a.normalized)); }
  out.setIndex(new THREE.BufferAttribute(ix, 1)); return out;
}
