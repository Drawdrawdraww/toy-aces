// A right hand in a tactical glove, and the sleeve of a combat shirt. The wrist is the origin, fingers point along -z, the palm faces -y, the thumb is on the -x side. Metres.
#include "sdf.h"
enum { MESH, LEATHER, RUBBER, STRAP, CLOTH, THREAD, LINER };
static const float F[4][8] = { { -.0300f, .0010f, -.0920f, -.085f, .043f, .026f, .021f, .0098f }, { -.0100f, .0030f, -.0960f, -.020f, .047f, .030f, .022f, .0101f }, { .0105f, .0022f, -.0920f, .045f, .043f, .028f, .021f, .0097f }, { .0292f, -.0008f, -.0830f, .115f, .034f, .021f, .018f, .0087f } };
#define TP V(-.0225f, -.0080f, -.0200f)
#define TD V(-.65937f, -.29971f, -.68934f)
typedef struct { float t, u, w; } fr3; // along a finger, toward its back, sideways
IN fr3 frame(v3 p, v3 o, v3 d) { v3 up = nrm(sub(V(0, 1, 0), mul(d, d.y))), sd = cross(d, up), q = sub(p, o); return (fr3){ dot(q, d), dot(q, up), dot(q, sd) }; }
IN float lens4(float a, float b, float c, float h) { float s = a*a*a*a + b*b*b*b + c*c*c*c; return (sqrtf(sqrtf(s)) - 1)*h; } // a softly squared pad
static float tip(float t, float u, float w, float J0, float J1, float r0, float r1) { v3 p = V(t, u, w*1.06f); return cone(p, V(J0, 0, 0), V(J1, 0, 0), r0, r1); }
static void finger(S *s, v3 p, int i) {
  const float *f = F[i]; v3 d = V(sinf(f[3]), 0, -cosf(f[3])), o = V(f[0], f[1], f[2]); float r = f[7], a = f[4], b = f[4] + f[5], T = b + f[6]; fr3 q = frame(p, o, d); float t = q.t, u = q.u, w = q.w; if (t < -.05f || fabsf(w) > .06f || t > T + .05f) return;
  float e = tip(t, u, w, -.018f, a, r*1.10f, r*1.00f); e = su(e, tip(t, u, w, a, b, r*1.00f, r*.93f), .003f); e = su(e, tip(t, u, w, b, T - r*.78f, r*.93f, r*.82f), .003f);
  e = su(e, ell(V(t, u, w), V(a*.52f, -r*.34f, 0), V(a*.34f, r*.86f, r*.96f)), .004f); e = su(e, ell(V(t, u, w), V((a + b)*.5f, -r*.34f, 0), V(f[5]*.42f, r*.80f, r*.90f)), .003f); e = su(e, ell(V(t, u, w), V(b + f[6]*.44f, -r*.30f, 0), V(f[6]*.52f, r*.72f, r*.86f)), .003f); // flesh on the inside of each bone
  for (int k = 0; k < 2; k++) { float j = k ? b : a; e = su(e, ell(V(t, u, w), V(j, r*.30f, 0), V(r*.95f, r*.84f, r*1.03f)), .004f); e = ss(e, cone(V(t, u, w), V(j - .0005f, -r*1.16f, -r), V(j - .0005f, -r*1.16f, r), .0013f, .0013f), .0030f); for (int c = -1; c < 2; c++) e = ss(e, cone(V(t, u, w), V(j + c*.0030f, r*1.20f, -r*.62f), V(j + c*.0030f, r*1.20f, r*.62f), .00055f, .00055f), .0014f); }
  int leather = u < -r*.28f + .0010f*sinf(t*160); put(s, e, .0055f, leather ? LEATHER : MESH);
  s->d = ss(s->d, mx(hypotf(fabsf(w) - r*.95f, u + r*.28f) - .0006f, mx(t - T, -.002f - t)), .0009f); // side seam
  { float c = t - b - f[6]*.34f; s->d = ss(s->d, mx(fabsf(c) - .0005f, fabsf(hypotf(u, w) - r*1.05f) - r*.28f), .0009f); } // fingertip seam
  // moulded guards, in two steps on the first bone and one on the second
  if (i < 4) { on(s, lens4((t - a*.38f)/(a*.17f), (u - r*.98f)/.0030f, w/(r*.66f), .0030f), RUBBER); on(s, lens4((t - a*.70f)/(a*.12f), (u - r*.95f)/.0028f, w/(r*.62f), .0028f), RUBBER); on(s, lens4((t - (a + b)*.5f)/(f[5]*.22f), (u - r*.90f)/.0024f, w/(r*.56f), .0024f), RUBBER); }
}
static void thumb(S *s, v3 p) {
  float J1 = .040f, J2 = .073f, T = .099f; fr3 q = frame(p, TP, TD); float t = q.t, u = q.u, w = q.w; float e = tip(t, u, w, -.006f, J1, .0172f, .0132f); e = su(e, tip(t, u, w, J1, J2, .0132f, .0118f), .004f); e = su(e, tip(t, u, w, J2, T - .009f, .0118f, .0098f), .003f); e = su(e, ell(V(t, u, w), V(J1, .0030f, 0), V(.0125f, .0118f, .0136f)), .004f); e = su(e, ell(V(t, u, w), V(J2 + .012f, -.0030f, 0), V(.0130f, .0092f, .0112f)), .003f); for (int c = -1; c < 2; c++) e = ss(e, cone(V(t, u, w), V(J2 + c*.0030f, .0142f, -.007f), V(J2 + c*.0030f, .0142f, .007f), .00055f, .00055f), .0014f);
  put(s, e, .0100f, u < -.0030f ? LEATHER : MESH); on(s, lens4((t - (J1 + J2)*.5f)/.0100f, (u - .0118f)/.0026f, w/.0082f, .0026f), RUBBER); s->d = ss(s->d, mx(fabsf(t - J2 - .0095f) - .0005f, fabsf(hypotf(u, w) - .0118f) - .0034f), .0009f); s->d = ss(s->d, mx(hypotf(fabsf(w) - .0112f, u + .0030f) - .0006f, mx(t - T, .010f - t)), .0009f);
}
static S glove(v3 p) {
  S s = s0(); float t = cl(-p.z/.09f, 0, 1), hw = .0302f + .0112f*t; v3 q = V(fabsf(p.x - .0005f) - hw + .0135f, fabsf(p.y + .001f) - .0152f + .0135f + .0010f*t, fabsf(p.z + .042f) - .0500f + .0135f); float e = len(V(mx(q.x, 0), mx(q.y, 0), mx(q.z, 0))) + mn(mx(q.x, mx(q.y, q.z)), 0) - .0135f;
  e = su(e, ell(p, V(-.0215f, -.0110f, -.0330f), V(.0195f, .0160f, .0330f)), .012f); e = su(e, ell(p, V(.0255f, -.0095f, -.0360f), V(.0140f, .0125f, .0360f)), .010f); e = ss(e, ell(p, V(.003f, -.0235f, -.050f), V(.017f, .0095f, .028f)), .010f);
  for (int i = 0; i < 4; i++) { e = su(e, ell(p, V(F[i][0], F[i][1] + .0055f, F[i][2] + .003f), V(.0112f, .0098f, .0135f)), .006f); e = su(e, cone(p, V(F[i][0]*.55f, .0120f, -.030f), V(F[i][0], .0125f, -.080f), .0030f, .0034f), .006f); } // knuckles and tendons
  e = ss(e, cone(p, V(-.030f, -.0245f, -.066f), V(.030f, -.0235f, -.080f), .0011f, .0011f), .003f); e = ss(e, cone(p, V(-.008f, -.0262f, -.020f), V(-.012f, -.0240f, -.070f), .0010f, .0010f), .003f); // creases of the palm
  put(&s, e, 0, p.y < -.0045f + .0015f*sinf(p.z*90) ? LEATHER : MESH); for (int i = 0; i < 4; i++) finger(&s, p, i); thumb(&s, p);
  // knuckle guard: four pods on one saddle
  { float y = p.y - .0180f + p.x*p.x*3.0f, z = p.z + .0835f - p.x*p.x*3.2f; float g = lens4(p.x/.0400f, y/.0034f, z/.0150f, .0034f); put(&s, g, .0015f, RUBBER); for (int i = 0; i < 4; i++) { v3 c = V(p.x - F[i][0]*.98f, y - .0030f, z + .0005f); float k = lens4(c.x/.0088f, c.y/.0046f, c.z/.0125f, .0046f); k = ss(k, mx(fabsf(c.z + .0030f) - .0005f, .0022f - c.y), .0010f); on(&s, k, RUBBER); } }
  // back of the hand: a padded panel with ribs, and piping round it
  { float y = p.y - .0156f + p.x*p.x*2.2f; for (int i = 0; i < 4; i++) { float z = p.z + .0260f + i*.0098f, w = .0190f + i*.0018f; on(&s, lens4((p.x - .001f)/w, y/.0020f, z/.0032f, .0020f), RUBBER); } }
  // wrist: elastic band, strap with a pull tab
  { float rr = hypotf(p.x, (p.y + .001f)*1.36f), b = band(rr - .0290f, p.z - .004f, .0240f, .0030f, .0012f);  put(&s, b, .0050f, STRAP); put(&s, rr - .0296f + 9*(fabsf(p.z - .006f) > .021f), 0, STRAP); float st_ = band(rr - .0318f, p.z - .0050f, .0112f, .0026f, .0009f); on(&s, st_, STRAP); v3 c = V(p.x - .0040f, p.y - .0236f + p.x*p.x*9, p.z - .0050f); on(&s, bx(c, V(.0170f, .0014f, .0096f), .0010f), RUBBER); on(&s, bx(V(c.x - .0190f, c.y, c.z), V(.0070f, .0010f, .0070f), .0008f), STRAP); }
  return s;
}
// the sleeve hangs on the forearm: long twisting folds, bunched up behind the cuff
static S sleeve(v3 p) {
  S s = s0(); float t = cl((p.z - .02f)/.30f, 0, 1), a = atan2f(p.y, p.x), rr = hypotf(p.x*(1 - .05f*t), (p.y + .001f)*1.10f), R = .0355f + .0170f*st(0, .75f, t) + .0020f*sinf(a + .6f); float z = p.z;
  float f = .0046f*expf(-powf((z - .066f)/.030f, 2))*ridge(z*150 + sinf(a*2 + .4f)*1.9f + sinf(a*3 + z*40)*.7f) + .0056f*expf(-powf((z - .150f)/.060f, 2))*ridge(z*62 + a + sinf(a*2 + 2)*1.5f + sinf(z*50 + a)*.6f) + .0060f*expf(-powf((z - .270f)/.070f, 2))*ridge(z*74 - a + sinf(a*2 + 1)*1.6f) + .0022f*ridge(z*34 + a*2 + sinf(z*38 + a)*1.4f) + .0012f*ridge(z*190 + sinf(a*3)*2 + a*2)*st(.04f, .10f, z);
  float e = mx(rr - R - f, mx(.0245f - z, z - .334f)); e = mx(e, -mx(rr - R + .0040f, z - .036f)); put(&s, e, 0, CLOTH);
  { float c = band(rr - .0352f, z - .0330f, .0100f, .0034f, .0012f); put(&s, c, .0030f, CLOTH); v3 k = V(p.x - .0385f, p.y - .003f, z - .0330f); on(&s, bx(V(k.x + k.y*k.y*9, k.y, k.z), V(.0016f, .0150f, .0082f), .0012f), STRAP); } // cuff and its tab
  s.d *= .86f; s.n *= .86f; return s;
}
static S one(v3 p, int w) { return w ? sleeve(p) : glove(p); }
IN float weave(float u, float v, float f) { float a = sinf(u*f), b = sinf(v*f); return a*b*.6f + sinf((u + v)*f)*.4f; }
IN float stitch(float d, float along) { return -.00035f*(1 - st(.0002f, .0010f, fabsf(d))) + .00042f*(1 - st(.0002f, .0006f, fabsf(d)))*(1 - st(.0009f, .0012f, fabsf(fmodf(along + 1, .0030f) - .0015f))); }
static float relief(v3 p, int m) {
  float n = fbm(mul(p, 170)); switch (m) {
    case CLOTH: { float a = atan2f(p.y, p.x)*.046f, g = 1 - st(.0003f, .0007f, fabsf(fmodf(p.z + 9, .0076f) - .0038f)), h = 1 - st(.0003f, .0007f, fabsf(fmodf(a + 9, .0076f) - .0038f)); float sm = fabsf(p.z - .0245f) < .02f ? stitch(p.z - .0405f, a) + stitch(p.z - .0262f, a) : 0, ln = p.y < 0 ? stitch(p.x - .0040f, p.z) : 0; return .000085f*weave(a, p.z, 4200) + .00010f*mx(g, h) + .00040f*(n - .5f) + sm + ln; }
    case MESH: return .000120f*(sinf(p.x*3400)*sinf(p.z*3400 + 1.57f*(float)((int)floorf(p.x*3400/3.14159f) & 1))) + .00020f*(n - .5f);
    case LEATHER: { float c = ns(mul(p, 1500)), d = ns(mul(p, 640)); return -.00016f*st(.35f, .0f, fabsf(c - .5f)*2)*.8f + .00016f*(c - .5f) + .00024f*(d - .5f) - .0004f*st(.80f, .9f, ns(V(p.x*260, p.y*60, p.z*90))); }
    case RUBBER: return .00006f*(ns(mul(p, 2600)) - .5f) + .00010f*(n - .5f);
    case STRAP: return .00012f*weave(atan2f(p.y, p.x)*.032f, p.z, 3300) + .00014f*(n - .5f); } return 0; }
#define SIZE .22f
#define LOOK_TONE { .30f, .24f, .17f, .22f, 1, .5f, .2f, 1 }
#define LOOK_GLOSS { .05f, .18f, .28f, .08f, .05f, .1f, .1f, 0 }
#include "calls.h"
// how far each point is from every finger's bones: used for the joints
void chains(const float *P, long n, float *D) { for (long i = 0; i < n; i++) { v3 p = V(P[i*3], P[i*3+1], P[i*3+2]); for (int k = 0; k < 5; k++) { fr3 q; float r, T; if (k < 4) { v3 d = V(sinf(F[k][3]), 0, -cosf(F[k][3])); q = frame(p, V(F[k][0], F[k][1], F[k][2]), d); r = F[k][7]; T = F[k][4] + F[k][5] + F[k][6]; } else { q = frame(p, TP, TD); r = .0135f; T = .099f; } D[i*10 + k*2] = q.t; D[i*10 + k*2 + 1] = (hypotf(q.u*.8f, q.w) + mx(0, q.t - T))/r; } } }
