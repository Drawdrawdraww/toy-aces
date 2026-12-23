// A gloved hand with a joint in every finger. The left hand is the right one mirrored.
import * as THREE from 'three';
const D = Math.PI / 180, Q = new THREE.Quaternion(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), W = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), V = new THREE.Vector3();
// degrees: index, middle, ring and little finger (three joints each), then where the thumb's first and second bones point
export const POSES = {
  open: [8, 10, 6, 8, 12, 8, 10, 14, 8, 14, 16, 10, -.66, -.30, -.69, -.55, -.25, -.80],
  grip: [20, 34, 18, 66, 84, 46, 70, 84, 46, 74, 84, 46, -.42, -.80, -.42, -.10, -.42, -.90],
  fire: [28, 62, 34, 66, 84, 46, 70, 84, 46, 74, 84, 46, -.42, -.80, -.42, -.10, -.42, -.90],
  cock: [22, 44, 24, 66, 84, 46, 70, 84, 46, 74, 84, 46, -.72, -.58, -.38, -.80, -.55, .24],
  fore: [44, 58, 32, 46, 60, 34, 50, 60, 34, 56, 60, 34, -.90, -.12, -.42, -.66, -.52, -.55],
  post: [64, 82, 44, 66, 84, 46, 68, 84, 46, 70, 84, 46, -.44, -.80, -.40, .10, -.62, -.78],
  wrap: [54, 60, 34, 58, 64, 36, 62, 66, 36, 66, 68, 38, -.62, -.46, -.63, -.30, -.30, -.90],
  mag: [46, 50, 30, 50, 54, 32, 54, 56, 32, 60, 58, 34, -.56, -.78, -.28, -.20, -.92, -.32],
  pinch: [52, 44, 24, 60, 56, 32, 70, 74, 40, 74, 78, 42, -.46, -.76, -.46, -.06, -.74, -.67],
  hook: [40, 84, 50, 44, 86, 50, 60, 84, 46, 70, 84, 46, -.66, -.45, -.60, -.40, -.50, -.77],
};
export class Hand {
  constructor(kit, mat, left = false) {
    const H = kit.extra.hands; this.root = new THREE.Group(); this.in = new THREE.Group(); this.root.add(this.in); if (left) this.in.scale.x = -1; this.left = left; const at = H.bones.map(b => new THREE.Vector3(b[2], b[3], b[4])), B = this.B = H.bones.map(([n, p], i) => { const b = new THREE.Bone(); b.name = n; b.position.copy(at[i]); if (p >= 0) b.position.sub(at[p]); return b; }); H.bones.forEach(([, p], i) => (p >= 0 ? B[p] : this.in).add(B[i]));
    this.mesh = new THREE.SkinnedMesh(kit.geo.hand, mat); this.mesh.frustumCulled = false; this.in.add(this.mesh); const inv = at.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)); this.mesh.bind(new THREE.Skeleton(B, inv), new THREE.Matrix4());
    this.ax = H.spread.map(s => new THREE.Vector3(-Math.cos(s), 0, -Math.sin(s))); this.td = new THREE.Vector3(...H.thumb); this.p = POSES.open.slice(); this.set(this.p);
  }
  // fingers go to pose p; k blends toward it
  set(p, k = 1) {
    const c = this.p, B = this.B; for (let i = 0; i < 18; i++) c[i] += (p[i] - c[i]) * k; for (let f = 0; f < 4; f++) for (let j = 0; j < 3; j++) B[1 + f * 3 + j].quaternion.setFromAxisAngle(this.ax[f], c[f * 3 + j] * D);
const d = this.td; Q0.setFromUnitVectors(d, V.set(c[12], c[13], c[14]).normalize()); Q1.setFromUnitVectors(d, W.set(c[15], c[16], c[17]).normalize()); Q.setFromUnitVectors(d, V.multiplyScalar(-0.55).addScaledVector(W, 1.55).normalize()); B[13].quaternion.copy(Q0); B[14].quaternion.copy(Q0.invert()).multiply(Q1); B[15].quaternion.copy(Q1.invert()).multiply(Q);
  }
  // points the sleeve at an elbow, given in the space this hand sits in
  elbow(e) { V.copy(e).sub(this.root.position).applyQuaternion(Q.copy(this.root.quaternion).invert()); if (this.left) V.x = -V.x; this.B[16].quaternion.setFromUnitVectors(Z, V.normalize()); }
}
