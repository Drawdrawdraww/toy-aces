// ---------- calls from Python ----------
void field(const float *P, long n, int w, float *D) {
#pragma omp parallel for schedule(dynamic, 2048)
  for (long i = 0; i < n; i++) D[i] = one(V(P[i*3], P[i*3+1], P[i*3+2]), w).d; }
IN v3 grad(v3 p, int w, float e, int m) { // m >= 0 adds the fine relief
  static const float T[4][3] = { { 1, -1, -1 }, { -1, -1, 1 }, { -1, 1, -1 }, { 1, 1, 1 } }; v3 g = V(0, 0, 0); for (int i = 0; i < 4; i++) { v3 t = V(T[i][0], T[i][1], T[i][2]), q = add(p, mul(t, e)); float d = one(q, w).d - (m >= 0 ? relief(q, m) : 0); g = add(g, mul(t, d)); } return nrm(g); }
void surface(float *P, long n, int w, float eps, int fine, int steps, float *N, float *A, int *M) { // pull points onto the surface; normal, how closed-in, material
#pragma omp parallel for schedule(dynamic, 512)
  for (long i = 0; i < n; i++) { v3 p = V(P[i*3], P[i*3+1], P[i*3+2]); for (int k = 0; k < steps; k++) { S s = one(p, w); v3 g = grad(p, w, eps, -1); p = sub(p, mul(g, cl(s.d, -.012f*SIZE, .012f*SIZE)*.95f)); } S s = one(p, w); v3 g = grad(p, w, eps, fine ? s.m : -1), gs = fine ? grad(p, w, .004f*SIZE, -1) : g; float r = 0, wt = 0, h = .0045f*SIZE; for (int k = 0; k < 6; k++) { float c = powf(.74f, k); r += c*cl((h - one(add(p, mul(gs, h)), w).d)/h, 0, 1); wt += c; h *= 2.05f; } P[i*3] = p.x; P[i*3+1] = p.y; P[i*3+2] = p.z; N[i*3] = g.x; N[i*3+1] = g.y; N[i*3+2] = g.z; A[i] = cl(1 - 1.30f*r/wt, .06f, 1); M[i] = s.m; } }
// a quick look: march rays and shade
void shot(int W, int H, const float *C, const float *T, float fov, int w, unsigned char *out) {
  v3 c = V(C[0], C[1], C[2]), t = V(T[0], T[1], T[2]), f = nrm(sub(t, c)), r = nrm(cross(f, V(0, 1, 0))), u = cross(r, f); static const float TONE[8] = LOOK_TONE, GL[8] = LOOK_GLOSS;
#pragma omp parallel for schedule(dynamic, 2)
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { float px = (x + .5f - W*.5f)/H*2*fov, py = (H*.5f - y - .5f)/H*2*fov; v3 d = nrm(add(f, add(mul(r, px), mul(u, py)))), p; float s = .1f*SIZE; int hit = 0; for (int k = 0; k < 160; k++) { p = add(c, mul(d, s)); float q = one(p, w).d; if (q < .0002f*SIZE) { hit = 1; break; } s += q*.80f; if (s > 9) break; } float R = .30f + .10f*(float)y/H, G = R*1.02f, B = R*1.05f;
    if (hit) { int m = one(p, w).m; v3 n = grad(p, w, .0007f*SIZE, m), L = nrm(V(-.55f, .75f, -.60f)), h = nrm(sub(L, d)); float a = 0, wt = 0, o = .006f*SIZE; for (int k = 0; k < 5; k++) { float cc = powf(.75f, k); a += cc*cl((o - one(add(p, mul(n, o)), w).d)/o, 0, 1); wt += cc; o *= 2.1f; } a = cl(1 - 1.25f*a/wt, .06f, 1); float sh = 1; { float q = .008f*SIZE; for (int k = 0; k < 40 && q < .9f*SIZE; k++) { float e = one(add(p, mul(L, q)), w).d; sh = mn(sh, 14*e/q); if (sh < .02f) break; q += cl(e, .004f*SIZE, .05f*SIZE); } sh = cl(sh, 0, 1); }
      float k = mx(dot(n, L), 0)*sh*1.05f + (.30f + .20f*n.y)*a + .22f*powf(1 - mx(-dot(n, d), 0), 3)*a, sp = GL[m]*powf(mx(dot(n, h), 0), GL[m] > .9f ? 160 : 34)*sh*2 + GL[m]*.10f*a; float tn = TONE[m]; R = .50f*tn*k + sp; G = .56f*tn*k + sp; B = .33f*tn*k + sp; }
    unsigned char *q = out + (y*W + x)*3; q[0] = (unsigned char)(255*powf(cl(R, 0, 1), .4545f)); q[1] = (unsigned char)(255*powf(cl(G, 0, 1), .4545f)); q[2] = (unsigned char)(255*powf(cl(B, 0, 1), .4545f)); }
}
