// Route finding through the house: a graph of points in open air, linked wherever a plane can fly straight between them.
import * as THREE from 'three';
const _d = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _s = new THREE.Vector3();
export class Nav {
  constructor(world) {
    this.w = world; const N = this.nodes = world.navNodes, n = N.length, D = Array.from({ length: n }, () => new Float32Array(n).fill(1e9)), X = this.next = Array.from({ length: n }, () => new Int16Array(n).fill(-1)); this.links = 0;
    for (let i = 0; i < n; i++) { D[i][i] = 0; X[i][i] = i; for (let j = i + 1; j < n; j++) { const d = N[i].distanceTo(N[j]); if (d < 14 && this.wide(N[i], N[j])) { D[i][j] = D[j][i] = d; X[i][j] = j; X[j][i] = i; this.links++; } } }
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) if (D[i][k] < 1e9) for (let j = 0; j < n; j++) if (D[i][k] + D[k][j] < D[i][j]) { D[i][j] = D[i][k] + D[k][j]; X[i][j] = X[i][k]; } this.D = D;
  }
  // straight line with room for the wings
  wide(a, b, r = 0.13) { _d.subVectors(b, a).normalize(); _s.set(-_d.z, 0, _d.x).normalize().multiplyScalar(r); if (!this.w.clear(a, b)) return false; for (const s of [1, -1]) if (!this.w.clear(_a.copy(a).addScaledVector(_s, s), _b.copy(b).addScaledVector(_s, s))) return false; return this.w.clear(_a.copy(a).setY(a.y - r), _b.copy(b).setY(b.y - r)); }
  nearest(p) { const o = this.nodes.map((q, i) => [q.distanceToSquared(p), i]).sort((x, y) => x[0] - y[0]); for (let k = 0; k < Math.min(9, o.length); k++) if (this.w.clear(p, this.nodes[o[k][1]])) return o[k][1]; return o[0][1]; }
  // where to head next to get from a to b
  step(a, b, st) {
    if (this.w.clear(a, b)) { st.path = null; return b; }
    if (!st.path || st.goal.distanceToSquared(b) > 2.5 || st.age > 6) { const i = this.nearest(a), j = this.nearest(b), P = [i]; let k = i; while (k !== j && P.length < 40) { k = this.next[k][j]; if (k < 0) break; P.push(k); } st.path = P.map(q => this.nodes[q]); st.goal = b.clone(); st.i = 0; st.age = 0; }
    while (st.i < st.path.length - 1 && (st.path[st.i].distanceTo(a) < 0.75 || this.w.clear(a, st.path[st.i + 1]))) st.i++;
    return st.path[Math.min(st.i, st.path.length - 1)];
  }
}
